import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { accessBlocks, educationalResources, libraryEvents, papers, userDevices, users } from "../drizzle/schema.js";
import { getDb } from "./db.js";
import { parseUserAgent } from "./_core/requestMeta.js";

const TOUCH_INTERVAL_MS = 10 * 60_000;
const lastTouch = new Map<string, number>();

export async function touchUserDevice(input: { userId: number; deviceId: string; ip?: string | null; ua?: string | null }) {
  if (!input.deviceId) return;
  const key = `${input.userId}:${input.deviceId}`;
  const now = Date.now();
  if (now - (lastTouch.get(key) ?? 0) < TOUCH_INTERVAL_MS) return;
  if (lastTouch.size > 5_000) lastTouch.clear();
  lastTouch.set(key, now);

  const db = await getDb();
  if (!db) return;
  const info = parseUserAgent(input.ua ?? "");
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

export async function listUserDevices(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(userDevices).where(eq(userDevices.userId, userId)).orderBy(desc(userDevices.lastSeen));
}

export type DeviceActivityRow = {
  id: number;
  itemType: "paper" | "resource";
  itemId: number;
  kind: "view" | "download";
  title: string;
  createdAt: Date;
};

export async function listDeviceActivity(userId: number, deviceId: string, limit = 100): Promise<DeviceActivityRow[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ id: libraryEvents.id, itemType: libraryEvents.itemType, itemId: libraryEvents.itemId, kind: libraryEvents.kind, createdAt: libraryEvents.createdAt })
    .from(libraryEvents)
    .where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.deviceId, deviceId)))
    .orderBy(desc(libraryEvents.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));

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
  return rows.map((row) => ({
    ...row,
    title: titles.get(`${row.itemType}:${row.itemId}`) ?? `Removed ${row.itemType}`,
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

// Device rows and their activity age out after 90 days. Manual blocks are kept
// until an admin removes them, because a block is a deliberate decision.
export async function purgeTrackingData(retentionDays = 90) {
  const db = await getDb();
  if (!db) return { events: 0, devices: 0 };
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const [eventsResult] = await db.delete(libraryEvents).where(lt(libraryEvents.createdAt, cutoff));
  const [devicesResult] = await db.delete(userDevices).where(lt(userDevices.lastSeen, cutoff));
  return {
    events: Number((eventsResult as { affectedRows?: number } | undefined)?.affectedRows ?? 0),
    devices: Number((devicesResult as { affectedRows?: number } | undefined)?.affectedRows ?? 0),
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
