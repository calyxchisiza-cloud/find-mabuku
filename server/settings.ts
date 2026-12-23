import { and, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { appSettings, educationalResources, emailOutbox, newsSubscriptions, papers, subscriptions, users } from "../drizzle/schema.js";
import { getDb } from "./db.js";
import { ENV } from "./_core/env.js";
import { sendAdminMessage, sendLibraryAlert } from "./email.js";

export const ADS_SETTING_KEY = "ads_enabled";
export const ADS_MODE_KEY = "ads_mode";

export type AdsMode = "many" | "few" | "none";

export async function getSetting(key: string, fallback: string): Promise<string> {
  const db = await getDb();
  if (!db) return fallback;
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return row?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(appSettings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
  return { key, value };
}

export async function adsMode(): Promise<AdsMode> {
  const [mode, legacy] = await Promise.all([getSetting(ADS_MODE_KEY, ""), getSetting(ADS_SETTING_KEY, "1")]);
  if (mode === "many" || mode === "few" || mode === "none") return mode;
  return legacy === "0" ? "none" : "few";
}

export async function adsEnabled(): Promise<boolean> {
  return (await adsMode()) !== "none";
}

export async function setAdsMode(mode: AdsMode) {
  await Promise.all([setSetting(ADS_MODE_KEY, mode), setSetting(ADS_SETTING_KEY, mode === "none" ? "0" : "1")]);
  return { mode, enabled: mode !== "none" } as const;
}

export const DOWNLOAD_MODE_KEY = "download_mode";
export const DOWNLOAD_GUEST_LIMIT_KEY = "download_limit_guest";
export const DOWNLOAD_MEMBER_LIMIT_KEY = "download_limit_member";
export const DOWNLOAD_SINCE_KEY = "download_limit_since";
export const DOWNLOAD_CATEGORY_KEYS = {
  papers: "download_category_papers",
  books: "download_category_books",
  guides: "download_category_guides",
  syllabus: "download_category_syllabus",
  other: "download_category_other",
} as const;

export type DownloadMode = "free" | "limited" | "plus";
export type DownloadCategory = keyof typeof DOWNLOAD_CATEGORY_KEYS;
export type DownloadCategoryAccess = "inherit" | "free" | "plus";

export type DownloadPolicy = {
  mode: DownloadMode;
  guestLimit: number;
  memberLimit: number;
  categories: Record<DownloadCategory, DownloadCategoryAccess>;
  since: string;
};

const DOWNLOAD_MODES: DownloadMode[] = ["free", "limited", "plus"];
const CATEGORY_ACCESS: DownloadCategoryAccess[] = ["inherit", "free", "plus"];
const DOWNLOAD_CATEGORIES = Object.keys(DOWNLOAD_CATEGORY_KEYS) as DownloadCategory[];

export const DEFAULT_DOWNLOAD_POLICY: DownloadPolicy = {
  mode: "free",
  guestLimit: 2,
  memberLimit: 2,
  categories: { papers: "inherit", books: "inherit", guides: "inherit", syllabus: "inherit", other: "inherit" },
  since: new Date(0).toISOString(),
};

function clampLimit(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(100, Math.max(0, Math.round(parsed)));
}

export async function getDownloadPolicy(): Promise<DownloadPolicy> {
  const db = await getDb();
  if (!db) return { ...DEFAULT_DOWNLOAD_POLICY, categories: { ...DEFAULT_DOWNLOAD_POLICY.categories } };
  const rows = await db.select({ key: appSettings.key, value: appSettings.value }).from(appSettings)
    .where(inArray(appSettings.key, [DOWNLOAD_MODE_KEY, DOWNLOAD_GUEST_LIMIT_KEY, DOWNLOAD_MEMBER_LIMIT_KEY, DOWNLOAD_SINCE_KEY, ...Object.values(DOWNLOAD_CATEGORY_KEYS)]));
  const map = new Map(rows.map((row) => [row.key, row.value]));
  const mode = map.get(DOWNLOAD_MODE_KEY) as DownloadMode | undefined;
  const categories = {} as Record<DownloadCategory, DownloadCategoryAccess>;
  for (const category of DOWNLOAD_CATEGORIES) {
    const value = map.get(DOWNLOAD_CATEGORY_KEYS[category]) as DownloadCategoryAccess | undefined;
    categories[category] = value && CATEGORY_ACCESS.includes(value) ? value : "inherit";
  }
  const since = new Date(map.get(DOWNLOAD_SINCE_KEY) ?? "");
  return {
    mode: mode && DOWNLOAD_MODES.includes(mode) ? mode : DEFAULT_DOWNLOAD_POLICY.mode,
    guestLimit: clampLimit(map.get(DOWNLOAD_GUEST_LIMIT_KEY), DEFAULT_DOWNLOAD_POLICY.guestLimit),
    memberLimit: clampLimit(map.get(DOWNLOAD_MEMBER_LIMIT_KEY), DEFAULT_DOWNLOAD_POLICY.memberLimit),
    categories,
    since: Number.isNaN(since.getTime()) ? DEFAULT_DOWNLOAD_POLICY.since : since.toISOString(),
  };
}

export async function setDownloadPolicy(input: {
  mode: DownloadMode;
  guestLimit: number;
  memberLimit: number;
  categories: Record<DownloadCategory, DownloadCategoryAccess>;
}) {
  if (!DOWNLOAD_MODES.includes(input.mode)) throw new Error("Choose a valid download mode.");
  const previous = await getDownloadPolicy();
  const guestLimit = clampLimit(String(input.guestLimit), previous.guestLimit);
  const memberLimit = clampLimit(String(input.memberLimit), previous.memberLimit);
  const categories = { ...previous.categories };
  for (const category of DOWNLOAD_CATEGORIES) {
    const value = input.categories?.[category];
    categories[category] = value && CATEGORY_ACCESS.includes(value) ? value : "inherit";
  }
  await Promise.all([
    setSetting(DOWNLOAD_MODE_KEY, input.mode),
    setSetting(DOWNLOAD_GUEST_LIMIT_KEY, String(guestLimit)),
    setSetting(DOWNLOAD_MEMBER_LIMIT_KEY, String(memberLimit)),
    ...DOWNLOAD_CATEGORIES.map((category) => setSetting(DOWNLOAD_CATEGORY_KEYS[category], categories[category])),
  ]);
  // Count free downloads from the moment a limit starts, so old activity never
  // blocks a learner the first time the owner switches limits on.
  if (input.mode === "limited" && previous.mode !== "limited") {
    await setSetting(DOWNLOAD_SINCE_KEY, new Date().toISOString());
  }
  return getDownloadPolicy();
}

export const PLAN_PLUS_PRICE_KEY = "plan_plus_price_mwk";
export const PLAN_DEVELOPER_PRICE_KEY = "plan_developer_price_mwk";

export type PlanKey = "plus" | "developer";
export type PlanPrices = Record<PlanKey, number>;

export const DEFAULT_PLAN_PRICES: PlanPrices = { plus: 5_000, developer: 15_000 };

function clampPrice(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(200_000, Math.max(500, Math.round(parsed)));
}

export async function getPlanPrices(): Promise<PlanPrices> {
  const db = await getDb();
  if (!db) return { ...DEFAULT_PLAN_PRICES };
  const rows = await db.select({ key: appSettings.key, value: appSettings.value }).from(appSettings)
    .where(inArray(appSettings.key, [PLAN_PLUS_PRICE_KEY, PLAN_DEVELOPER_PRICE_KEY]));
  const map = new Map(rows.map((row) => [row.key, row.value]));
  return {
    plus: clampPrice(map.get(PLAN_PLUS_PRICE_KEY), DEFAULT_PLAN_PRICES.plus),
    developer: clampPrice(map.get(PLAN_DEVELOPER_PRICE_KEY), DEFAULT_PLAN_PRICES.developer),
  };
}

export async function setPlanPrices(input: PlanPrices) {
  const prices = {
    plus: clampPrice(String(input.plus), DEFAULT_PLAN_PRICES.plus),
    developer: clampPrice(String(input.developer), DEFAULT_PLAN_PRICES.developer),
  };
  await Promise.all([
    setSetting(PLAN_PLUS_PRICE_KEY, String(prices.plus)),
    setSetting(PLAN_DEVELOPER_PRICE_KEY, String(prices.developer)),
  ]);
  return prices;
}

export type NewsLevel = "secondary" | "tertiary" | "all";

function cleanSubjects(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim().slice(0, 80)).filter(Boolean))].slice(0, 12);
}

export type NewsInput = {
  email: string;
  userId?: number | null;
  level: NewsLevel;
  form?: string | null;
  program?: string | null;
  subjects?: string[];
};

export async function saveNewsSubscription(input: NewsInput) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const email = input.email.trim().toLowerCase().slice(0, 320);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
  const subjects = JSON.stringify(cleanSubjects(input.subjects));
  await db.insert(newsSubscriptions).values({
    email,
    userId: input.userId ?? null,
    level: input.level,
    form: input.form?.trim().slice(0, 64) || null,
    program: input.program?.trim().slice(0, 120) || null,
    subjects,
    active: true,
  }).onDuplicateKeyUpdate({
    set: {
      userId: input.userId ?? null,
      level: input.level,
      form: input.form?.trim().slice(0, 64) || null,
      program: input.program?.trim().slice(0, 120) || null,
      subjects,
      active: true,
    },
  });
  return getNewsSubscriptionByEmail(email);
}

export async function getNewsSubscriptionByEmail(email: string) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select().from(newsSubscriptions).where(eq(newsSubscriptions.email, email.trim().toLowerCase())).limit(1);
  return row ? { ...row, subjects: parseSubjects(row.subjects) } : null;
}

export async function getNewsSubscriptionForUser(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select().from(newsSubscriptions).where(eq(newsSubscriptions.userId, userId)).limit(1);
  return row ? { ...row, subjects: parseSubjects(row.subjects) } : null;
}

export async function unsubscribeNews(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(newsSubscriptions).set({ active: false }).where(eq(newsSubscriptions.email, email.trim().toLowerCase()));
  return { active: false };
}

export async function listNewsSubscriptions() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(newsSubscriptions).orderBy(desc(newsSubscriptions.createdAt)).limit(1000);
  return rows.map((row) => ({ ...row, subjects: parseSubjects(row.subjects) }));
}

export async function removeNewsSubscription(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(newsSubscriptions).where(eq(newsSubscriptions.id, id));
  return { id };
}

function parseSubjects(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function softMatch(haystack: string, needle: string) {
  const a = haystack.trim().toLowerCase();
  const b = needle.trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function subjectMatches(itemSubject: string, wanted: string[]) {
  if (wanted.length === 0) return true;
  return wanted.some((entry) => softMatch(itemSubject, entry));
}

function itemLevel(form: string | null | undefined, qualification: string | null | undefined): NewsLevel {
  const text = `${form ?? ""} ${qualification ?? ""}`.toLowerCase();
  if (/university|college|tertiary|semester|\byear\s?[1-6]\b/.test(text)) return "tertiary";
  if (/form|grade|secondary|jce|msce|primary/.test(text)) return "secondary";
  return "all";
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase().slice(0, 320);
}

function isValidEmail(value: string) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

export async function queueNewItemAlert(input: {
  itemType: "paper" | "resource";
  itemId: number;
  title: string;
  subject: string;
  form?: string | null;
  qualification?: string | null;
}) {
  const db = await getDb();
  if (!db) return { queued: 0 };
  const [subs, plusRows] = await Promise.all([
    db.select().from(newsSubscriptions).where(eq(newsSubscriptions.active, true)).limit(5000),
    db
      .select({ email: users.email })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(gt(subscriptions.currentPeriodEnd, new Date()), isNotNull(users.email), eq(users.disabled, false)))
      .limit(5000),
  ]);
  const level = itemLevel(input.form, input.qualification);
  const subject = input.subject.trim().toLowerCase();
  const form = (input.form ?? "").trim().toLowerCase();
  const link = input.itemType === "paper" ? "https://findmabuku.online/library?category=papers" : "https://findmabuku.online/library?category=books";
  const subjectLine = `New ${input.itemType === "paper" ? "past paper" : "book"} on Find Mabuku: ${input.title}`.slice(0, 250);

  const emails = new Set<string>();
  for (const sub of subs) {
    if (sub.level !== "all" && level !== "all" && sub.level !== level) continue;
    const wanted = parseSubjects(sub.subjects);
    if (!subjectMatches(subject, wanted)) continue;
    if (sub.form?.trim() && form && !softMatch(form, sub.form)) continue;
    const email = normalizeEmail(sub.email);
    if (isValidEmail(email)) emails.add(email);
  }
  for (const row of plusRows) {
    if (!row.email) continue;
    const email = normalizeEmail(row.email);
    if (isValidEmail(email)) emails.add(email);
  }
  if (emails.size === 0) return { queued: 0 };

  const body = [
    `Hello,`,
    "",
    `A new item was added to the Find Mabuku library:`,
    "",
    `${input.title}`,
    `${input.subject}${input.form ? ` · ${input.form}` : ""}`,
    "",
    `Read it free: ${link}`,
    "",
    "You receive this because you asked for library alerts on Find Mabuku, or you have Mabuku Plus. Turn alerts off from your dashboard at any time.",
  ].join("\n");
  await db.insert(emailOutbox).values(
    Array.from(emails).map((toEmail) => ({
      toEmail,
      subject: subjectLine,
      body,
      kind: "new_item",
      itemType: input.itemType,
      itemId: input.itemId,
    })),
  );
  return { queued: emails.size };
}

export async function queueItemAlertById(itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) return { queued: 0 };
  let result: { queued: number };
  if (itemType === "paper") {
    const [row] = await db.select().from(papers).where(eq(papers.id, itemId)).limit(1);
    if (!row) return { queued: 0 };
    result = await queueNewItemAlert({ itemType, itemId, title: row.title, subject: row.subject, form: row.form, qualification: row.qualification });
  } else {
    const [row] = await db.select().from(educationalResources).where(eq(educationalResources.id, itemId)).limit(1);
    if (!row) return { queued: 0 };
    result = await queueNewItemAlert({ itemType, itemId, title: row.title, subject: row.subject, form: row.form, qualification: row.qualification });
  }
  // Deliver right away instead of waiting for an admin to click "Send queued".
  // Awaited so serverless functions don't freeze mid-send; anything left over
  // is picked up by /api/cron/emails or the admin button.
  if (result.queued > 0 && ENV.resendApiKey) {
    await sendPendingEmails(25).catch((error) => console.warn("[Alerts] auto-send", error instanceof Error ? error.message : error));
  }
  return result;
}

/**
 * Resend's free plan allows 100 emails a day (3,000 a month). Sending stops at
 * this cap so the rest wait in the queue for the next run instead of failing.
 * Raise RESEND_DAILY_LIMIT after upgrading the Resend plan.
 */
export function emailDailyLimit() {
  const value = Number(process.env.RESEND_DAILY_LIMIT ?? 100);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 100;
}

async function emailsSentToday() {
  const db = await getDb();
  if (!db) return 0;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(emailOutbox).where(and(eq(emailOutbox.status, "sent"), gt(emailOutbox.sentAt, startOfDay)));
  return Number(row?.count ?? 0);
}

export async function getEmailStatus() {
  const db = await getDb();
  const dailyLimit = emailDailyLimit();
  if (!db) return { pending: 0, sent: 0, failed: 0, sentToday: 0, dailyLimit, configured: Boolean(ENV.resendApiKey) };
  const rows = await db.select({ status: emailOutbox.status, count: sql<number>`count(*)` }).from(emailOutbox).groupBy(emailOutbox.status);
  const counts = { pending: 0, sent: 0, failed: 0 } as Record<string, number>;
  for (const row of rows) counts[row.status] = Number(row.count);
  return { ...counts, sentToday: await emailsSentToday(), dailyLimit, configured: Boolean(ENV.resendApiKey) };
}

export async function listEmailOutbox(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(Math.min(300, Math.max(1, limit)));
}

export type EmailAudience = "all" | "plus" | "specific";
export type AdminEmailKind = "admin" | "promo";

export async function resolveAudience(audience: EmailAudience, emails: string[] = [], userIds: number[] = []) {
  const db = await getDb();
  if (!db) return [] as string[];
  const found = new Set<string>();

  if (audience === "all") {
    const rows = await db
      .select({ email: users.email })
      .from(users)
      .where(and(isNotNull(users.email), eq(users.disabled, false)))
      .limit(10_000);
    for (const row of rows) {
      if (!row.email) continue;
      const email = normalizeEmail(row.email);
      if (isValidEmail(email)) found.add(email);
    }
  } else if (audience === "plus") {
    const rows = await db
      .select({ email: users.email })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(gt(subscriptions.currentPeriodEnd, new Date()), isNotNull(users.email), eq(users.disabled, false)))
      .limit(10_000);
    for (const row of rows) {
      if (!row.email) continue;
      const email = normalizeEmail(row.email);
      if (isValidEmail(email)) found.add(email);
    }
  } else {
    for (const raw of emails) {
      const email = normalizeEmail(raw);
      if (isValidEmail(email)) found.add(email);
    }
    if (userIds.length) {
      const rows = await db
        .select({ email: users.email })
        .from(users)
        .where(and(inArray(users.id, userIds.slice(0, 500)), isNotNull(users.email), eq(users.disabled, false)));
      for (const row of rows) {
        if (!row.email) continue;
        const email = normalizeEmail(row.email);
        if (isValidEmail(email)) found.add(email);
      }
    }
  }

  return Array.from(found);
}

export async function queueAdminEmail(input: {
  subject: string;
  body: string;
  kind: AdminEmailKind;
  audience: EmailAudience;
  emails?: string[];
  userIds?: number[];
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const subject = input.subject.trim().slice(0, 250);
  const body = input.body.trim().slice(0, 20_000);
  if (subject.length < 3) throw new Error("Subject must be at least 3 characters.");
  if (body.length < 3) throw new Error("Message must be at least 3 characters.");

  const targets = await resolveAudience(input.audience, input.emails ?? [], input.userIds ?? []);
  if (targets.length === 0) throw new Error("No matching email addresses were found for that audience.");

  await db.insert(emailOutbox).values(
    targets.map((toEmail) => ({
      toEmail,
      subject,
      body,
      kind: input.kind,
      itemType: null,
      itemId: null,
    })),
  );
  return { queued: targets.length, audience: input.audience, kind: input.kind };
}

export async function sendPendingEmails(batchSize = 25) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (!ENV.resendApiKey) {
    return { configured: false, sent: 0, failed: 0, message: "Add RESEND_API_KEY (free tier at resend.com) and a verified sender to deliver queued alert emails." };
  }
  const remainingToday = emailDailyLimit() - await emailsSentToday();
  if (remainingToday <= 0) {
    return { configured: true, sent: 0, failed: 0, message: `Daily email limit reached (${emailDailyLimit()}). Queued emails will go out tomorrow.` };
  }
  const pending = await db.select().from(emailOutbox).where(eq(emailOutbox.status, "pending")).orderBy(emailOutbox.createdAt).limit(Math.min(100, remainingToday, Math.max(1, batchSize)));
  let sent = 0;
  let failed = 0;
  for (const mail of pending) {
    try {
      const kind = (mail.kind || "new_item").toLowerCase();
      const result =
        kind === "admin" || kind === "promo"
          ? await sendAdminMessage(mail.toEmail, { subject: mail.subject, text: mail.body, kind: kind as AdminEmailKind })
          : await sendLibraryAlert(mail.toEmail, {
              subject: mail.subject,
              text: mail.body,
              itemType: mail.itemType,
              itemId: mail.itemId,
            });
      if (!result.ok) throw new Error(result.error || "Send failed");
      await db.update(emailOutbox).set({ status: "sent", sentAt: new Date(), error: null }).where(eq(emailOutbox.id, mail.id));
      sent += 1;
    } catch (error) {
      await db.update(emailOutbox).set({ status: "failed", error: (error instanceof Error ? error.message : "Send failed").slice(0, 500) }).where(eq(emailOutbox.id, mail.id));
      failed += 1;
    }
  }
  return { configured: true, sent, failed, message: `Sent ${sent} email${sent === 1 ? "" : "s"}${failed ? `, ${failed} failed` : ""}.` };
}

export async function clearEmailOutbox() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(emailOutbox).where(inArray(emailOutbox.status, ["sent", "failed"]));
  return { ok: true } as const;
}

export async function getAdsDecision(user: { id: number; role: string; adsDisabled: boolean } | null, subscriptionActive: boolean) {
  const mode = await adsMode();
  if (mode === "none") return { enabled: false, adFree: true, mode, reason: "disabled_globally" as const };
  if (user?.adsDisabled) return { enabled: false, adFree: true, mode, reason: "user_setting" as const };
  if (subscriptionActive) return { enabled: false, adFree: true, mode, reason: "subscriber" as const };
  return { enabled: true, adFree: false, mode, reason: user ? "ads_on" as const : "visitor" as const };
}
