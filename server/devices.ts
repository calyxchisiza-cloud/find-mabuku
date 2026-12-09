import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import { accessBlocks, educationalResources, libraryEvents, papers, trackedDevices, userDevices, users } from "../drizzle/schema.js";
import { getDb } from "./db.js";
import { parseUserAgent } from "./_core/requestMeta.js";

const TOUCH_INTERVAL_MS = 10 * 60_000;
const lastTouch = new Map<string, number>();

// Devices are registered in memory first and flushed to the database at most
// once every ten minutes per device, so browsing does not write on every call.
const REGISTER_INTERVAL_MS = 10 * 60_000;
type PendingDevice = { at: number; events: number; ip: string | null; ua: string | null; model: string | null };
const pendingDevices = new Map<string, PendingDevice>();

// A caller can invent a fresh device id on every request, so cap how many new
// devices one address can introduce per hour. Shared networks (a school lab)
// still fit comfortably; a flood trying to bloat the table does not.
const NEW_DEVICES_PER_IP_HOUR = 200;
const newDeviceCounters = new Map<string, { count: number; resetAt: number }>();

function allowNewDevice(ip: string | null) {
  if (!ip) return true;
  const now = Date.now();
  const entry = newDeviceCounters.get(ip);
  if (!entry || now >= entry.resetAt) {
    if (newDeviceCounters.size > 5_000) newDeviceCounters.clear();
    newDeviceCounters.set(ip, { count: 1, resetAt: now + 3_600_000 });
    return true;
  }
  if (entry.count >= NEW_DEVICES_PER_IP_HOUR) return false;
  entry.count += 1;
  return true;
}

async function flushTrackedDevice(deviceId: string) {
  const entry = pendingDevices.get(deviceId);
  if (!entry) return;
  pendingDevices.delete(deviceId);
  const db = await getDb();
  if (!db) return;
  const info = parseUserAgent(entry.ua ?? "", entry.model ?? "");
  await db.insert(trackedDevices)
    .values({
      deviceId,
      label: info.label,
      deviceType: info.deviceType,
      browser: info.browser,
      os: info.os,
      firstIp: entry.ip,
      lastIp: entry.ip,
      eventCount: entry.events,
    })
    .onDuplicateKeyUpdate({
      set: {
        label: sql`coalesce(${info.label}, ${trackedDevices.label})`,
        deviceType: sql`coalesce(${info.deviceType}, ${trackedDevices.deviceType})`,
        browser: sql`coalesce(${info.browser}, ${trackedDevices.browser})`,
        os: sql`coalesce(${info.os}, ${trackedDevices.os})`,
        lastIp: sql`coalesce(${entry.ip}, ${trackedDevices.lastIp})`,
        eventCount: sql`${trackedDevices.eventCount} + ${entry.events}`,
        lastSeen: new Date(),
      },
    });
  // Keep a zeroed marker so the next calls in this window are throttled instead
  // of looking like a first sighting and writing on every request.
  pendingDevices.set(deviceId, { at: Date.now(), events: 0, ip: entry.ip, ua: entry.ua, model: entry.model });
}

// Records any browser that reached the server, signed in or not. events counts
// library views/downloads so the registry can show how busy a device was.
export async function touchTrackedDevice(input: { deviceId?: string | null; ip?: string | null; ua?: string | null; model?: string | null; events?: number }) {
  const deviceId = input.deviceId?.slice(0, 64);
  if (!deviceId) return;
  const now = Date.now();
  const events = input.events ?? 0;
  const existing = pendingDevices.get(deviceId);
  if (!existing) {
    if (!allowNewDevice(input.ip || null)) return;
    if (pendingDevices.size > 20_000) pendingDevices.clear();
    pendingDevices.set(deviceId, { at: now, events, ip: input.ip || null, ua: input.ua || null, model: input.model || null });
    await flushTrackedDevice(deviceId).catch(() => undefined);
    return;
  }
  existing.events += events;
  if (input.ip) existing.ip = input.ip;
  if (input.ua) existing.ua = input.ua;
  if (input.model) existing.model = input.model;
  if (now - existing.at >= REGISTER_INTERVAL_MS) {
    await flushTrackedDevice(deviceId).catch(() => undefined);
  }
}

export async function touchUserDevice(input: { userId: number; deviceId: string; ip?: string | null; ua?: string | null; model?: string | null }) {
  if (!input.deviceId) return;
  const key = `${input.userId}:${input.deviceId}`;
  const now = Date.now();
  if (now - (lastTouch.get(key) ?? 0) < TOUCH_INTERVAL_MS) return;
  if (lastTouch.size > 5_000) lastTouch.clear();
  lastTouch.set(key, now);

  const db = await getDb();
  if (!db) return;
  const info = parseUserAgent(input.ua ?? "", input.model ?? "");
  const ip = input.ip || null;
  await db.insert(userDevices)
    .values({
      userId: input.userId,
      deviceId: input.deviceId,
      label: info.label,
      deviceType: info.deviceType,
      browser: info.browser,
      os: info.os,
      firstIp: ip,
      lastIp: ip,
    })
    .onDuplicateKeyUpdate({
      set: {
        label: info.label,
        deviceType: info.deviceType,
        browser: info.browser,
        os: info.os,
        lastIp: ip,
        lastSeen: new Date(),
      },
    });
}

export type UserDeviceRow = typeof userDevices.$inferSelect & {
  accessCount: number;
  lastActivityAt: Date | null;
};

// Every device ever linked to the account, with how much it read and the last
// time it did so. These rows are kept until the account is deleted, so a device
// from months ago still shows with its first and last recorded access dates.
export async function listUserDevices(userId: number): Promise<UserDeviceRow[]> {
  const db = await getDb();
  if (!db) return [];
  const devices = await db.select().from(userDevices).where(eq(userDevices.userId, userId)).orderBy(desc(userDevices.lastSeen));
  if (!devices.length) return [];
  const counts = await db.select({
    deviceId: libraryEvents.deviceId,
    total: sql<number>`count(*)`,
    lastAt: sql<Date | null>`max(${libraryEvents.createdAt})`,
  })
    .from(libraryEvents)
    .where(and(eq(libraryEvents.userId, userId), isNotNull(libraryEvents.deviceId), ne(libraryEvents.deviceId, "")))
    .groupBy(libraryEvents.deviceId);
  const byDevice = new Map(counts.filter((row) => row.deviceId).map((row) => [row.deviceId as string, row]));
  return devices.map((device) => {
    const row = byDevice.get(device.deviceId);
    return {
      ...device,
      accessCount: Number(row?.total ?? 0),
      lastActivityAt: row?.lastAt ? new Date(row.lastAt) : null,
    };
  });
}

export type UserAccessHistory = {
  lastSignedIn: Date | null;
  firstEventAt: Date | null;
  devices: UserDeviceRow[];
  // Reads and downloads recorded before this browser had a device id. There is
  // no device to name, but the dates still prove when the account visited.
  earlyEvents: { id: number; kind: "view" | "download"; createdAt: Date }[];
};

export async function listUserAccessHistory(userId: number): Promise<UserAccessHistory> {
  const db = await getDb();
  if (!db) return { lastSignedIn: null, firstEventAt: null, devices: [], earlyEvents: [] };
  const [account] = await db.select({ lastSignedIn: users.lastSignedIn }).from(users).where(eq(users.id, userId)).limit(1);
  const devices = await listUserDevices(userId);
  const earlyEvents = await db.select({ id: libraryEvents.id, kind: libraryEvents.kind, createdAt: libraryEvents.createdAt })
    .from(libraryEvents)
    .where(and(eq(libraryEvents.userId, userId), or(isNull(libraryEvents.deviceId), eq(libraryEvents.deviceId, ""))))
    .orderBy(desc(libraryEvents.createdAt))
    .limit(400);
  const [span] = await db.select({ firstAt: sql<Date | null>`min(${libraryEvents.createdAt})` })
    .from(libraryEvents)
    .where(eq(libraryEvents.userId, userId));
  return {
    lastSignedIn: account?.lastSignedIn ?? null,
    firstEventAt: span?.firstAt ? new Date(span.firstAt) : null,
    devices,
    earlyEvents,
  };
}

export type DeviceActivityRow = {
  id: number;
  itemType: "paper" | "resource";
  itemId: number;
  kind: "view" | "download";
  title: string;
  createdAt: Date;
  accountId?: number | null;
  accountEmail?: string | null;
  accountName?: string | null;
};

async function attachTitles<T extends { itemType: "paper" | "resource"; itemId: number }>(rows: T[]): Promise<Array<T & { title: string }>> {
  const db = await getDb();
  if (!db) return rows.map((row) => ({ ...row, title: `Removed ${row.itemType}` }));
  const paperIds = [...new Set(rows.filter((row) => row.itemType === "paper").map((row) => row.itemId))];
  const resourceIds = [...new Set(rows.filter((row) => row.itemType === "resource").map((row) => row.itemId))];
  const titles = new Map<string, string>();
  if (paperIds.length) {
    const list = await db.select({ id: papers.id, title: papers.title }).from(papers).where(inArray(papers.id, paperIds));
    for (const item of list) titles.set(`paper:${item.id}`, item.title);
  }
  if (resourceIds.length) {
    const list = await db.select({ id: educationalResources.id, title: educationalResources.title }).from(educationalResources).where(inArray(educationalResources.id, resourceIds));
    for (const item of list) titles.set(`resource:${item.id}`, item.title);
  }
  return rows.map((row) => ({ ...row, title: titles.get(`${row.itemType}:${row.itemId}`) ?? `Removed ${row.itemType}` }));
}

export async function listDeviceActivity(userId: number, deviceId: string, limit = 100): Promise<DeviceActivityRow[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ id: libraryEvents.id, itemType: libraryEvents.itemType, itemId: libraryEvents.itemId, kind: libraryEvents.kind, createdAt: libraryEvents.createdAt })
    .from(libraryEvents)
    .where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.deviceId, deviceId)))
    .orderBy(desc(libraryEvents.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));
  return attachTitles(rows);
}

// Activity for a device across every account (and guests) that used it.
export async function listDeviceActivityAll(deviceId: string, limit = 100): Promise<DeviceActivityRow[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: libraryEvents.id,
      itemType: libraryEvents.itemType,
      itemId: libraryEvents.itemId,
      kind: libraryEvents.kind,
      createdAt: libraryEvents.createdAt,
      accountId: users.id,
      accountEmail: users.email,
      accountName: users.name,
    })
    .from(libraryEvents)
    .leftJoin(users, eq(users.id, libraryEvents.userId))
    .where(eq(libraryEvents.deviceId, deviceId))
    .orderBy(desc(libraryEvents.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));
  return attachTitles(rows);
}

export type DeviceAccountRow = { id: number; name: string | null; email: string | null; lastSeen: Date };
export type TrackedDeviceRow = {
  deviceId: string;
  label: string | null;
  deviceType: string | null;
  browser: string | null;
  os: string | null;
  firstIp: string | null;
  lastIp: string | null;
  firstSeen: Date;
  lastSeen: Date;
  eventCount: number;
  guestEvents: number;
  accounts: DeviceAccountRow[];
};

// Every device that has touched the site, newest first, with the accounts that
// signed in on it. Guest-only devices return an empty accounts list.
export async function listAllDevices(limit = 300): Promise<TrackedDeviceRow[]> {
  const db = await getDb();
  if (!db) return [];
  const devices = await db.select().from(trackedDevices).orderBy(desc(trackedDevices.lastSeen)).limit(Math.min(Math.max(limit, 1), 500));
  if (!devices.length) return [];
  const ids = devices.map((device) => device.deviceId);
  const [links, counts] = await Promise.all([
    db.select({
      deviceId: userDevices.deviceId,
      id: users.id,
      name: users.name,
      email: users.email,
      lastSeen: userDevices.lastSeen,
    })
      .from(userDevices)
      .innerJoin(users, eq(users.id, userDevices.userId))
      .where(inArray(userDevices.deviceId, ids)),
    db.select({
      deviceId: libraryEvents.deviceId,
      userId: libraryEvents.userId,
      total: sql<number>`count(*)`,
    })
      .from(libraryEvents)
      .where(inArray(libraryEvents.deviceId, ids))
      .groupBy(libraryEvents.deviceId, libraryEvents.userId),
  ]);

  const accountsByDevice = new Map<string, DeviceAccountRow[]>();
  for (const link of links) {
    if (!link.deviceId) continue;
    const list = accountsByDevice.get(link.deviceId) ?? [];
    list.push({ id: link.id, name: link.name, email: link.email, lastSeen: link.lastSeen });
    accountsByDevice.set(link.deviceId, list);
  }
  const totals = new Map<string, number>();
  const guests = new Map<string, number>();
  for (const row of counts) {
    if (!row.deviceId) continue;
    const total = Number(row.total);
    totals.set(row.deviceId, (totals.get(row.deviceId) ?? 0) + total);
    if (row.userId == null) guests.set(row.deviceId, (guests.get(row.deviceId) ?? 0) + total);
  }

  return devices.map((device) => ({
    deviceId: device.deviceId,
    label: device.label,
    deviceType: device.deviceType,
    browser: device.browser,
    os: device.os,
    firstIp: device.firstIp,
    lastIp: device.lastIp,
    firstSeen: device.firstSeen,
    lastSeen: device.lastSeen,
    eventCount: totals.get(device.deviceId) ?? device.eventCount,
    guestEvents: guests.get(device.deviceId) ?? 0,
    accounts: (accountsByDevice.get(device.deviceId) ?? []).sort((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime()),
  }));
}

export async function listAccessBlocks() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: accessBlocks.id,
      kind: accessBlocks.kind,
      value: accessBlocks.value,
      reason: accessBlocks.reason,
      createdAt: accessBlocks.createdAt,
      creatorName: users.name,
      creatorEmail: users.email,
    })
    .from(accessBlocks)
    .leftJoin(users, eq(users.id, accessBlocks.createdBy))
    .orderBy(desc(accessBlocks.createdAt));
}

export async function createAccessBlock(input: { kind: "user" | "device" | "ip"; value: string; reason?: string | null; createdBy: number }) {
  const value = input.value.trim();
  if (!value) throw new Error("Enter a device, IP address or account to block.");
  if (input.kind === "user" && !/^\d+$/.test(value)) throw new Error("A user block needs a numeric account id.");
  if (input.kind === "device" && !/^[a-zA-Z0-9-]{8,64}$/.test(value)) throw new Error("That device id does not look valid.");
  if (input.kind === "ip" && value.length > 64) throw new Error("That IP address is too long.");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(accessBlocks)
    .values({ kind: input.kind, value, reason: input.reason?.slice(0, 255) ?? null, createdBy: input.createdBy })
    .onDuplicateKeyUpdate({ set: { reason: input.reason?.slice(0, 255) ?? null, createdBy: input.createdBy } });
  invalidateBlockCache();
  return { ok: true } as const;
}

export async function removeAccessBlock(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(accessBlocks).where(eq(accessBlocks.id, id));
  invalidateBlockCache();
  return { ok: true } as const;
}

type BlockCache = { at: number; userIds: Set<number>; deviceIds: Set<string>; ips: Set<string> };
let blockCache: BlockCache | null = null;
const BLOCK_TTL_MS = 60_000;

export function invalidateBlockCache() {
  blockCache = null;
}

async function loadBlocks(): Promise<BlockCache> {
  if (blockCache && Date.now() - blockCache.at < BLOCK_TTL_MS) return blockCache;
  const next: BlockCache = { at: Date.now(), userIds: new Set(), deviceIds: new Set(), ips: new Set() };
  const db = await getDb();
  if (db) {
    const rows = await db.select({ kind: accessBlocks.kind, value: accessBlocks.value }).from(accessBlocks);
    for (const row of rows) {
      if (row.kind === "user") {
        const id = Number(row.value);
        if (Number.isInteger(id)) next.userIds.add(id);
      } else if (row.kind === "device") next.deviceIds.add(row.value);
      else next.ips.add(row.value);
    }
  }
  blockCache = next;
  return next;
}

export async function isAccessBlocked(input: { userId?: number | null; deviceId?: string | null; ip?: string | null }) {
  try {
    const blocks = await loadBlocks();
    if (input.userId && blocks.userIds.has(input.userId)) return true;
    if (input.deviceId && blocks.deviceIds.has(input.deviceId)) return true;
    if (input.ip && blocks.ips.has(input.ip)) return true;
  } catch (error) {
    console.warn("[Devices] block check failed:", error instanceof Error ? error.message : error);
  }
  return false;
}

// Lets hot paths skip an auth lookup when no account-level blocks exist.
export async function hasUserBlocks() {
  try {
    return (await loadBlocks()).userIds.size > 0;
  } catch {
    return false;
  }
}

// Read events and anonymous device rows age out after 90 days. Device rows
// linked to an account are kept until that account is deleted, so an admin can
// always see every device the account used and when it reached the site.
// Manual blocks are kept until an admin removes them, because a block is a
// deliberate decision.
export async function purgeTrackingData(retentionDays = 90) {
  const db = await getDb();
  if (!db) return { events: 0, trackedDevices: 0 };
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const [eventsResult] = await db.delete(libraryEvents).where(lt(libraryEvents.createdAt, cutoff));
  const [trackedResult] = await db.delete(trackedDevices).where(lt(trackedDevices.lastSeen, cutoff));
  return {
    events: Number((eventsResult as { affectedRows?: number } | undefined)?.affectedRows ?? 0),
    trackedDevices: Number((trackedResult as { affectedRows?: number } | undefined)?.affectedRows ?? 0),
  };
}

export async function deviceCountsByUser() {
  const db = await getDb();
  if (!db) return new Map<number, number>();
  const rows = await db
    .select({ userId: userDevices.userId, total: sql<number>`count(*)` })
    .from(userDevices)
    .groupBy(userDevices.userId);
  return new Map(rows.map((row) => [row.userId, Number(row.total)]));
}
