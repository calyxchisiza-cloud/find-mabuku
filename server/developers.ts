import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { apiRequests, developerAccounts, developerKeys, developerWebhooks, resourceSubmissions, subscriptions, users, webhookDeliveries } from "../drizzle/schema.js";
import { getDb } from "./db.js";

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export const DEVELOPER_EVENTS = [
  "item.published",
  "item.updated",
  "item.removed",
  "upload.received",
  "upload.published",
] as const;

export type DeveloperEvent = (typeof DEVELOPER_EVENTS)[number];

export const DEVELOPER_QUOTAS = {
  requestsPerMonth: 10_000,
  uploadsPerMonth: 50,
  activeKeys: 5,
  webhooks: 5,
};

function dbOrThrow(db: Db | null): Db {
  if (!db) throw new Error("The database is not available right now.");
  return db;
}

function monthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

function newSecret(prefix: string) {
  return `${prefix}${randomBytes(24).toString("hex")}`;
}

export async function getDeveloperAccount(userId: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(developerAccounts).where(eq(developerAccounts.userId, userId));
  return row ?? null;
}

export async function saveDeveloperAccount(userId: number, input: {
  orgName: string;
  orgType: "school" | "college" | "university" | "company" | "other";
  contactName?: string | null;
  contactPhone?: string | null;
  website?: string | null;
  useCase?: string | null;
}) {
  const db = dbOrThrow(await getDb());
  const values = {
    orgName: input.orgName.trim().slice(0, 160),
    orgType: input.orgType,
    contactName: input.contactName?.trim().slice(0, 120) || null,
    contactPhone: input.contactPhone?.trim().slice(0, 32) || null,
    website: input.website?.trim().slice(0, 255) || null,
    useCase: input.useCase?.trim().slice(0, 4000) || null,
  };
  if (values.orgName.length < 2) throw new Error("Enter the school or organisation name.");
  await db.insert(developerAccounts).values({ userId, ...values })
    .onDuplicateKeyUpdate({ set: values });
  return getDeveloperAccount(userId);
}

async function developerPlanStatus(userId: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  const active = Boolean(row && row.currentPeriodEnd.getTime() > Date.now());
  return { active, plan: row?.plan ?? "plus", currentPeriodEnd: row?.currentPeriodEnd ?? null };
}

export async function getDeveloperAccess(userId: number) {
  const [account, plan] = await Promise.all([getDeveloperAccount(userId), developerPlanStatus(userId)]);
  const reasons: string[] = [];
  if (!account) reasons.push("Save your school or organisation details first.");
  else if (account.status === "suspended") reasons.push("Developer access for this account is suspended.");
  if (!plan.active || plan.plan !== "developer") reasons.push("The developer package needs an active MK 15,000 plan.");
  return { account, plan, allowed: reasons.length === 0, reasons };
}

export async function createDeveloperKey(userId: number, label: string) {
  const access = await getDeveloperAccess(userId);
  if (!access.allowed) throw new Error(access.reasons[0]);
  const db = dbOrThrow(await getDb());
  const [count] = await db
    .select({ count: sql<number>`count(*)` })
    .from(developerKeys)
    .where(and(eq(developerKeys.userId, userId), sql`${developerKeys.revokedAt} is null`));
  if (Number(count?.count ?? 0) >= DEVELOPER_QUOTAS.activeKeys) {
    throw new Error(`Revoke an old key first. Each developer account can keep ${DEVELOPER_QUOTAS.activeKeys} active keys.`);
  }
  const publicId = newSecret("fm_pk_").slice(0, 42);
  const secret = newSecret("fm_sk_");
  await db.insert(developerKeys).values({
    userId,
    label: label.trim().slice(0, 120) || "Default key",
    publicId,
    secretHash: hashSecret(secret),
    lastFour: secret.slice(-4),
  });
  return { publicKey: publicId, secretKey: secret };
}

export async function listDeveloperKeys(userId: number) {
  const db = dbOrThrow(await getDb());
  return db
    .select({
      id: developerKeys.id,
      label: developerKeys.label,
      publicId: developerKeys.publicId,
      lastFour: developerKeys.lastFour,
      lastUsedAt: developerKeys.lastUsedAt,
      revokedAt: developerKeys.revokedAt,
      createdAt: developerKeys.createdAt,
    })
    .from(developerKeys)
    .where(eq(developerKeys.userId, userId))
    .orderBy(desc(developerKeys.createdAt));
}

export async function revokeDeveloperKey(userId: number, id: number) {
  const db = dbOrThrow(await getDb());
  await db
    .update(developerKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(developerKeys.id, id), eq(developerKeys.userId, userId)));
  return { id };
}

export type ApiKeyContext = {
  user: { id: number; name: string | null; email: string | null; disabled: boolean };
  keyId: number;
};

export async function authenticateApiKey(token: string | undefined | null): Promise<ApiKeyContext | null> {
  if (!token || !token.startsWith("fm_sk_")) return null;
  const db = dbOrThrow(await getDb());
  const [row] = await db
    .select({ key: developerKeys, user: users })
    .from(developerKeys)
    .innerJoin(users, eq(users.id, developerKeys.userId))
    .where(and(eq(developerKeys.secretHash, hashSecret(token)), sql`${developerKeys.revokedAt} is null`))
    .limit(1);
  if (!row || row.user.disabled) return null;
  const access = await getDeveloperAccess(row.user.id);
  if (!access.allowed) return null;
  db.update(developerKeys).set({ lastUsedAt: new Date() }).where(eq(developerKeys.id, row.key.id)).catch(() => undefined);
  return { user: { id: row.user.id, name: row.user.name, email: row.user.email, disabled: row.user.disabled }, keyId: row.key.id };
}

export async function getApiUsage(userId: number) {
  const db = dbOrThrow(await getDb());
  const since = monthStart();
  const [requests] = await db
    .select({ count: sql<number>`count(*)` })
    .from(apiRequests)
    .where(and(eq(apiRequests.userId, userId), gte(apiRequests.createdAt, since)));
  const [uploads] = await db
    .select({ count: sql<number>`count(*)` })
    .from(resourceSubmissions)
    .where(and(eq(resourceSubmissions.uploaderUserId, userId), gte(resourceSubmissions.createdAt, since)));
  return {
    month: since.toISOString().slice(0, 7),
    requests: Number(requests?.count ?? 0),
    requestLimit: DEVELOPER_QUOTAS.requestsPerMonth,
    uploads: Number(uploads?.count ?? 0),
    uploadLimit: DEVELOPER_QUOTAS.uploadsPerMonth,
  };
}

export async function logApiRequest(userId: number, keyId: number, method: string, path: string, statusCode: number) {
  const db = dbOrThrow(await getDb());
  await db.insert(apiRequests).values({ userId, keyId, method: method.slice(0, 8), path: path.slice(0, 200), statusCode });
}

export async function checkRequestQuota(userId: number) {
  const usage = await getApiUsage(userId);
  if (usage.requests >= usage.requestLimit) {
    throw new Error(`Monthly API limit reached (${usage.requestLimit.toLocaleString()} requests). Upgrade or wait for the next month.`);
  }
  return usage;
}

export async function checkUploadQuota(userId: number) {
  const usage = await getApiUsage(userId);
  if (usage.uploads >= usage.uploadLimit) {
    throw new Error(`Monthly upload limit reached (${usage.uploadLimit} uploads).`);
  }
  return usage;
}

export async function createWebhook(userId: number, input: { url: string; events: string[] }) {
  const access = await getDeveloperAccess(userId);
  if (!access.allowed) throw new Error(access.reasons[0]);
  let parsed: URL;
  try { parsed = new URL(input.url); } catch { throw new Error("Enter a valid webhook URL."); }
  if (parsed.protocol !== "https:") throw new Error("Webhook URLs must use https.");
  const events = input.events.filter((event): event is DeveloperEvent => (DEVELOPER_EVENTS as readonly string[]).includes(event));
  if (events.length === 0) throw new Error("Choose at least one event.");
  const db = dbOrThrow(await getDb());
  const [count] = await db
    .select({ count: sql<number>`count(*)` })
    .from(developerWebhooks)
    .where(and(eq(developerWebhooks.userId, userId), eq(developerWebhooks.active, true)));
  if (Number(count?.count ?? 0) >= DEVELOPER_QUOTAS.webhooks) throw new Error(`Each account can run ${DEVELOPER_QUOTAS.webhooks} webhooks.`);
  const secret = newSecret("whsec_");
  const [result] = await db.insert(developerWebhooks).values({ userId, url: parsed.toString(), secret, events: JSON.stringify(events) });
  return { id: Number(result.insertId), secret, events };
}

export async function listWebhooks(userId: number) {
  const db = dbOrThrow(await getDb());
  const rows = await db.select().from(developerWebhooks).where(eq(developerWebhooks.userId, userId)).orderBy(desc(developerWebhooks.createdAt));
  return rows.map(({ secret, ...row }) => ({ ...row, secretLastFour: secret.slice(-4), events: parseEvents(row.events) }));
}

export async function updateWebhook(userId: number, id: number, input: { active?: boolean; events?: string[] }) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(developerWebhooks).where(and(eq(developerWebhooks.id, id), eq(developerWebhooks.userId, userId)));
  if (!row) throw new Error("Webhook not found.");
  const events = input.events
    ? input.events.filter((event): event is DeveloperEvent => (DEVELOPER_EVENTS as readonly string[]).includes(event))
    : parseEvents(row.events);
  await db.update(developerWebhooks).set({
    active: input.active ?? row.active,
    events: JSON.stringify(events.length ? events : DEVELOPER_EVENTS),
  }).where(eq(developerWebhooks.id, id));
  return { id };
}

export async function removeWebhook(userId: number, id: number) {
  const db = dbOrThrow(await getDb());
  await db.delete(developerWebhooks).where(and(eq(developerWebhooks.id, id), eq(developerWebhooks.userId, userId)));
  return { id };
}

function parseEvents(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

export async function dispatchWebhookEvent(userId: number, event: DeveloperEvent, data: Record<string, unknown>) {
  const db = dbOrThrow(await getDb());
  const hooks = await db.select().from(developerWebhooks).where(and(eq(developerWebhooks.userId, userId), eq(developerWebhooks.active, true)));
  const targets = hooks.filter((hook) => {
    const events = parseEvents(hook.events);
    return events.length === 0 || events.includes(event);
  });
  if (targets.length === 0) return { queued: 0 };
  const payload = JSON.stringify({ event, sentAt: new Date().toISOString(), data });
  const inserted: number[] = [];
  for (const hook of targets) {
    const [result] = await db.insert(webhookDeliveries).values({ webhookId: hook.id, userId, event, payloadJson: payload, status: "pending" });
    inserted.push(Number(result.insertId));
  }
  await Promise.allSettled(inserted.map((id) => deliverWebhook(id)));
  return { queued: inserted.length };
}

// Catalog events fan out to every active developer account whose developer
// plan is still running. Each account only receives events for its own
// webhooks.
export async function dispatchCatalogEvent(event: DeveloperEvent, data: Record<string, unknown>) {
  const db = dbOrThrow(await getDb());
  const rows = await db
    .select({ userId: developerAccounts.userId })
    .from(developerAccounts)
    .innerJoin(subscriptions, eq(subscriptions.userId, developerAccounts.userId))
    .where(and(
      eq(developerAccounts.status, "active"),
      eq(subscriptions.plan, "developer"),
      sql`${subscriptions.currentPeriodEnd} > NOW()`,
    ));
  let queued = 0;
  for (const row of rows) {
    const result = await dispatchWebhookEvent(row.userId, event, data).catch(() => ({ queued: 0 }));
    queued += result.queued;
  }
  return { queued };
}

export function signWebhookPayload(secret: string, timestamp: string | number, payload: string) {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex")}`;
}

async function deliverWebhook(deliveryId: number) {
  const db = dbOrThrow(await getDb());
  const [delivery] = await db.select().from(webhookDeliveries).where(eq(webhookDeliveries.id, deliveryId));
  if (!delivery || delivery.status === "delivered") return;
  const [hook] = await db.select().from(developerWebhooks).where(eq(developerWebhooks.id, delivery.webhookId));
  if (!hook || !hook.active) {
    await db.update(webhookDeliveries).set({ status: "failed", lastError: "Webhook is disabled." }).where(eq(webhookDeliveries.id, deliveryId));
    return;
  }
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = signWebhookPayload(hook.secret, timestamp, delivery.payloadJson);
  const attempts = delivery.attempts + 1;
  try {
    const response = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Mabuku-Event": delivery.event,
        "X-Mabuku-Timestamp": timestamp,
        "X-Mabuku-Signature": signature,
      },
      body: delivery.payloadJson,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      await db.update(webhookDeliveries).set({ status: "delivered", attempts, responseStatus: response.status, deliveredAt: new Date(), lastError: null, nextAttemptAt: null }).where(eq(webhookDeliveries.id, deliveryId));
      return;
    }
    throw new Error(`Endpoint returned ${response.status}.`);
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Delivery failed").slice(0, 500);
    const delays = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000, 6 * 3_600_000];
    const finalFailure = attempts > delays.length;
    await db.update(webhookDeliveries).set({
      attempts,
      status: finalFailure ? "failed" : "pending",
      lastError: message,
      nextAttemptAt: finalFailure ? null : new Date(Date.now() + delays[attempts - 1]),
    }).where(eq(webhookDeliveries.id, deliveryId));
  }
}

export async function processPendingWebhookDeliveries(limit = 20) {
  const db = dbOrThrow(await getDb());
  const rows = await db
    .select({ id: webhookDeliveries.id })
    .from(webhookDeliveries)
    .where(and(eq(webhookDeliveries.status, "pending"), sql`(${webhookDeliveries.nextAttemptAt} is null or ${webhookDeliveries.nextAttemptAt} <= NOW())`))
    .orderBy(webhookDeliveries.createdAt)
    .limit(Math.min(100, Math.max(1, limit)));
  for (const row of rows) {
    await deliverWebhook(row.id).catch(() => undefined);
  }
  return { processed: rows.length };
}

export async function listRecentDeliveries(userId: number, limit = 20) {
  const db = dbOrThrow(await getDb());
  return db
    .select({
      id: webhookDeliveries.id,
      event: webhookDeliveries.event,
      status: webhookDeliveries.status,
      attempts: webhookDeliveries.attempts,
      responseStatus: webhookDeliveries.responseStatus,
      lastError: webhookDeliveries.lastError,
      createdAt: webhookDeliveries.createdAt,
      deliveredAt: webhookDeliveries.deliveredAt,
      url: developerWebhooks.url,
    })
    .from(webhookDeliveries)
    .leftJoin(developerWebhooks, eq(developerWebhooks.id, webhookDeliveries.webhookId))
    .where(eq(webhookDeliveries.userId, userId))
    .orderBy(desc(webhookDeliveries.createdAt))
    .limit(Math.min(100, Math.max(1, limit)));
}

export async function listDevelopersForAdmin() {
  const db = dbOrThrow(await getDb());
  const rows = await db
    .select({
      account: developerAccounts,
      userName: users.name,
      userEmail: users.email,
      plan: subscriptions.plan,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
    })
    .from(developerAccounts)
    .leftJoin(users, eq(users.id, developerAccounts.userId))
    .leftJoin(subscriptions, eq(subscriptions.userId, developerAccounts.userId))
    .orderBy(desc(developerAccounts.createdAt))
    .limit(200);
  const keyCounts = await db
    .select({ userId: developerKeys.userId, count: sql<number>`count(*)` })
    .from(developerKeys)
    .where(sql`${developerKeys.revokedAt} is null`)
    .groupBy(developerKeys.userId);
  const counts = new Map(keyCounts.map((row) => [row.userId, Number(row.count)]));
  const since = monthStart();
  const requestCounts = await db
    .select({ userId: apiRequests.userId, count: sql<number>`count(*)` })
    .from(apiRequests)
    .where(gte(apiRequests.createdAt, since))
    .groupBy(apiRequests.userId);
  const requests = new Map(requestCounts.map((row) => [row.userId, Number(row.count)]));
  return rows.map((row) => ({
    ...row,
    activeKeys: counts.get(row.account.userId) ?? 0,
    requestsThisMonth: requests.get(row.account.userId) ?? 0,
  }));
}

export async function setDeveloperStatus(adminId: number, userId: number, status: "active" | "suspended") {
  const db = dbOrThrow(await getDb());
  await db.update(developerAccounts).set({ status }).where(eq(developerAccounts.userId, userId));
  console.log(`[developers] admin ${adminId} set ${userId} to ${status}`);
  return { userId, status };
}

export async function getDeveloperOverview(userId: number) {
  const [access, keys, hooks, usage, deliveries] = await Promise.all([
    getDeveloperAccess(userId),
    listDeveloperKeys(userId),
    listWebhooks(userId),
    getApiUsage(userId),
    listRecentDeliveries(userId, 10),
  ]);
  return { ...access, keys, webhooks: hooks, usage, deliveries };
}
