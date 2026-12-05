import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { appSettings, educationalResources, emailOutbox, newsSubscriptions, papers } from "../drizzle/schema.js";
import { getDb } from "./db.js";
import { ENV } from "./_core/env.js";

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

function itemLevel(form: string | null | undefined, qualification: string | null | undefined): NewsLevel {
  const text = `${form ?? ""} ${qualification ?? ""}`.toLowerCase();
  if (/university|college|tertiary|semester|\byear\s?[1-6]\b/.test(text)) return "tertiary";
  if (/form|grade|secondary|jce|msce|primary/.test(text)) return "secondary";
  return "all";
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
  const subs = await db.select().from(newsSubscriptions).where(eq(newsSubscriptions.active, true)).limit(500);
  if (subs.length === 0) return { queued: 0 };
  const level = itemLevel(input.form, input.qualification);
  const subject = input.subject.trim().toLowerCase();
  const link = input.itemType === "paper" ? `https://find-mabuku.vercel.app/library?category=papers` : `https://find-mabuku.vercel.app/library?category=books`;
  const subjectLine = `New ${input.itemType === "paper" ? "past paper" : "book"} on Find Mabuku: ${input.title}`.slice(0, 250);
  const targets = subs.filter((sub) => {
    if (sub.level !== "all" && level !== "all" && sub.level !== level) return false;
    const wanted = parseSubjects(sub.subjects).map((entry) => entry.toLowerCase());
    return wanted.length === 0 || wanted.includes(subject);
  });
  if (targets.length === 0) return { queued: 0 };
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
    "You receive this because you asked for library alerts on Find Mabuku. Turn alerts off from your dashboard at any time.",
  ].join("\n");
  await db.insert(emailOutbox).values(targets.map((sub) => ({
    toEmail: sub.email,
    subject: subjectLine,
    body,
    kind: "new_item",
    itemType: input.itemType,
    itemId: input.itemId,
  })));
  return { queued: targets.length };
}

export async function queueItemAlertById(itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) return { queued: 0 };
  if (itemType === "paper") {
    const [row] = await db.select().from(papers).where(eq(papers.id, itemId)).limit(1);
    if (!row) return { queued: 0 };
    return queueNewItemAlert({ itemType, itemId, title: row.title, subject: row.subject, form: row.form, qualification: row.qualification });
  }
  const [row] = await db.select().from(educationalResources).where(eq(educationalResources.id, itemId)).limit(1);
  if (!row) return { queued: 0 };
  return queueNewItemAlert({ itemType, itemId, title: row.title, subject: row.subject, form: row.form, qualification: row.qualification });
}

export async function getEmailStatus() {
  const db = await getDb();
  if (!db) return { pending: 0, sent: 0, failed: 0, configured: Boolean(ENV.resendApiKey) };
  const rows = await db.select({ status: emailOutbox.status, count: sql<number>`count(*)` }).from(emailOutbox).groupBy(emailOutbox.status);
  const counts = { pending: 0, sent: 0, failed: 0 } as Record<string, number>;
  for (const row of rows) counts[row.status] = Number(row.count);
  return { ...counts, configured: Boolean(ENV.resendApiKey) };
}

export async function listEmailOutbox(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(Math.min(300, Math.max(1, limit)));
}

export async function sendPendingEmails(batchSize = 25) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (!ENV.resendApiKey) {
    return { configured: false, sent: 0, failed: 0, message: "Add RESEND_API_KEY (free tier at resend.com) and a verified sender to deliver queued alert emails." };
  }
  const pending = await db.select().from(emailOutbox).where(eq(emailOutbox.status, "pending")).orderBy(emailOutbox.createdAt).limit(Math.min(100, Math.max(1, batchSize)));
  let sent = 0;
  let failed = 0;
  for (const mail of pending) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${ENV.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: ENV.mailFrom, to: [mail.toEmail], subject: mail.subject, text: mail.body }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error((await response.text()).slice(0, 300) || `HTTP ${response.status}`);
      await db.update(emailOutbox).set({ status: "sent", sentAt: new Date(), error: null }).where(eq(emailOutbox.id, mail.id));
      sent += 1;
    } catch (error) {
      await db.update(emailOutbox).set({ status: "failed", error: (error instanceof Error ? error.message : "Send failed").slice(0, 500) }).where(eq(emailOutbox.id, mail.id));
      failed += 1;
    }
  }
  return { configured: true, sent, failed, message: `Sent ${sent} alert email${sent === 1 ? "" : "s"}${failed ? `, ${failed} failed` : ""}.` };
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
