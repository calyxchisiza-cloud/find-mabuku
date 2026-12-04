import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { InsertAiRun, InsertEducationalResource, InsertPaper, InsertPaperSubmission, InsertResourceSubmission, InsertUser, aiRuns, educationalResources, paperSubmissions, papers, resourceSubmissions, savedItems, users } from "../drizzle/schema.js";
import { ENV } from './_core/env.js';
import { storagePutPublic, storageRead } from "./storage.js";

const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sql = typeof query === "string" ? query : (query as { sql?: unknown } | null)?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}

function createDb(uri: string) {
  const pool = mysql.createPool({ uri, connectionLimit: 10, maxIdle: 5, idleTimeout: IDLE_TIMEOUT_MS });
  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try { return await run(...args); }
      catch (error) { if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error; return run(...args); }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }
  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = createDb(process.env.DATABASE_URL); }
    catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  for (const field of ["name", "email", "loginMethod"] as const) {
    if (user[field] !== undefined) { values[field] = user[field] ?? null; updateSet[field] = user[field] ?? null; }
  }
  if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
  if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
  else if (user.email && ENV.ownerEmail && user.email.toLowerCase() === ENV.ownerEmail.toLowerCase()) { values.role = "admin"; updateSet.role = "admin"; }
  values.lastSignedIn ??= new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

// Rights statuses that permit a hosted file to appear in the public catalog.
// "link_only" records stay internal provenance, matching the delivery checklist.
const PUBLIC_RIGHTS_STATUSES = ["permission_cleared", "user_owned", "public_domain"] as const;

export async function listPublishedPapers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(papers).where(and(eq(papers.status, "published"), inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey))).orderBy(desc(papers.year), papers.qualification, papers.form, papers.subject);
}

export async function listPublishedResources() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(educationalResources).where(and(eq(educationalResources.status, "published"), inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(educationalResources.storageKey))).orderBy(desc(educationalResources.createdAt));
}

export async function listAllPapers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(papers).orderBy(desc(papers.createdAt));
}

export async function listAllResources() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(educationalResources).orderBy(desc(educationalResources.createdAt));
}

export async function setPaperStatus(id: number, status: "draft" | "published") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(papers).where(eq(papers.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Paper not found");
  if (status === "published" && !item.storageKey) throw new Error("Add a hosted file before publishing this paper.");
  await db.update(papers).set({ status }).where(eq(papers.id, id));
  return { ...item, status };
}

export async function setResourceStatus(id: number, status: "draft" | "published") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(educationalResources).where(eq(educationalResources.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Resource not found");
  if (status === "published" && !item.storageKey) throw new Error("Add a hosted file before publishing this resource.");
  await db.update(educationalResources).set({ status }).where(eq(educationalResources.id, id));
  return { ...item, status };
}

export async function createPaper(input: InsertPaper) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(papers).values(input);
  return Number(result[0].insertId);
}

export async function createEducationalResource(input: InsertEducationalResource) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(educationalResources).values(input);
  return Number(result[0].insertId);
}

export async function createSubmission(input: InsertPaperSubmission) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(paperSubmissions).values(input);
  return Number(result[0].insertId);
}

export async function listSubmissions() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(paperSubmissions).orderBy(desc(paperSubmissions.createdAt));
}

export async function moderateSubmission(id: number, status: "approved" | "rejected", moderationNote: string | null, reviewerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const submission = await db.select().from(paperSubmissions).where(eq(paperSubmissions.id, id)).limit(1);
  const item = submission[0];
  if (!item) return null;
  if (item.status !== "pending") return item;
  if (status === "rejected") {
    await db.update(paperSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperSubmissions.id, id));
    return item;
  }
  if (status === "approved") {
    if (!item.storageKey) {
      throw new Error("This submission has no uploaded file. Ask the learner to resubmit the file, or add it through the admin upload form, before approving.");
    }
    const file = await storageRead(item.storageKey);
    const extension = item.storageKey.toLowerCase().split(".").pop();
    const mimeType = extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : "application/pdf";
    const stored = await storagePutPublic(`papers/${Date.now()}-${item.id}.${extension || "pdf"}`, file, mimeType);
    await createPaper({ title: item.title, qualification: item.qualification, form: item.form, subject: item.subject, year: item.year, paperType: item.paperType, sourceUrl: item.sourceUrl, storageKey: stored.key, sourceLabel: "Community submission", rightsStatus: "permission_cleared", status: "published", description: item.note });
  }
  await db.update(paperSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperSubmissions.id, id));
  return item;
}

export async function listSavedItemKeys(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ itemType: savedItems.itemType, itemId: savedItems.itemId }).from(savedItems).where(eq(savedItems.userId, userId));
  return rows.map((row) => `${row.itemType}:${row.itemId}`);
}

export async function toggleSavedItem(userId: number, itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db
    .select({ id: savedItems.id })
    .from(savedItems)
    .where(and(eq(savedItems.userId, userId), eq(savedItems.itemType, itemType), eq(savedItems.itemId, itemId)))
    .limit(1);
  if (existing[0]) {
    await db.delete(savedItems).where(eq(savedItems.id, existing[0].id));
    return false;
  }
  await db.insert(savedItems).values({ userId, itemType, itemId });
  return true;
}

export async function listSavedLibrary(userId: number) {
  const db = await getDb();
  if (!db) return { resources: [], papers: [] };
  const savedResources = await db
    .select({ resource: educationalResources, savedAt: savedItems.createdAt })
    .from(savedItems)
    .innerJoin(educationalResources, eq(savedItems.itemId, educationalResources.id))
    .where(and(eq(savedItems.userId, userId), eq(savedItems.itemType, "resource")))
    .orderBy(desc(savedItems.createdAt));
  const savedPapers = await db
    .select({ paper: papers, savedAt: savedItems.createdAt })
    .from(savedItems)
    .innerJoin(papers, eq(savedItems.itemId, papers.id))
    .where(and(eq(savedItems.userId, userId), eq(savedItems.itemType, "paper")))
    .orderBy(desc(savedItems.createdAt));
  return {
    resources: savedResources.map((row) => ({ ...row.resource, savedAt: row.savedAt })),
    papers: savedPapers.map((row) => ({ ...row.paper, savedAt: row.savedAt })),
  };
}

export async function createResourceSubmission(input: InsertResourceSubmission) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(resourceSubmissions).values(input);
  return Number(result[0].insertId);
}

export async function listResourceSubmissions() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(resourceSubmissions).orderBy(desc(resourceSubmissions.createdAt));
}

export async function getResourceSubmission(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(resourceSubmissions).where(eq(resourceSubmissions.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getPaperSubmission(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(paperSubmissions).where(eq(paperSubmissions.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function listMyUploads(userId: number) {
  const db = await getDb();
  if (!db) return { books: [], papers: [] };
  const books = await db.select().from(resourceSubmissions).where(eq(resourceSubmissions.uploaderUserId, userId)).orderBy(desc(resourceSubmissions.createdAt));
  const papersRows = await db.select().from(paperSubmissions).where(eq(paperSubmissions.uploaderUserId, userId)).orderBy(desc(paperSubmissions.createdAt));
  return { books, papers: papersRows };
}

export async function moderateResourceSubmission(id: number, status: "approved" | "rejected", moderationNote: string | null, reviewerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(resourceSubmissions).where(eq(resourceSubmissions.id, id)).limit(1);
  const item = rows[0];
  if (!item) return null;
  if (item.status !== "pending") return item;
  if (status === "rejected") {
    await db.update(resourceSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(resourceSubmissions.id, id));
    return item;
  }
  if (!item.storageKey) {
    throw new Error("This submission has no uploaded file. Ask the member to resubmit the file before approving.");
  }
  const file = await storageRead(item.storageKey);
  const extension = item.storageKey.toLowerCase().split(".").pop();
  const mimeType = extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : "application/pdf";
  const stored = await storagePutPublic(`resources/${Date.now()}-${item.id}.${extension || "pdf"}`, file, mimeType);
  await createEducationalResource({
    title: item.title,
    resourceType: item.resourceType,
    curriculum: item.curriculum,
    qualification: item.qualification,
    form: item.form,
    subject: item.subject,
    publisher: item.publisher,
    year: item.year,
    description: item.description,
    sourceUrl: item.sourceUrl,
    sourceLabel: "Community submission",
    storageKey: stored.key,
    rightsStatus: "permission_cleared",
    status: "published",
    uploaderUserId: item.uploaderUserId,
  });
  await db.update(resourceSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(resourceSubmissions.id, id));
  return item;
}

export async function recordAiRun(input: InsertAiRun) {
  const db = await getDb();
  if (!db) return;
  await db.insert(aiRuns).values(input);
}

export type LibraryFileItemType = "paper" | "resource";

export async function getPublishedItemFile(itemType: LibraryFileItemType, id: number) {
  const db = await getDb();
  if (!db) return null;
  if (itemType === "paper") {
    const rows = await db
      .select({ id: papers.id, title: papers.title, storageKey: papers.storageKey })
      .from(papers)
      .where(and(eq(papers.id, id), eq(papers.status, "published"), inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey)))
      .limit(1);
    const item = rows[0];
    return item?.storageKey ? { id: item.id, title: item.title, storageKey: item.storageKey } : null;
  }
  const rows = await db
    .select({ id: educationalResources.id, title: educationalResources.title, storageKey: educationalResources.storageKey })
    .from(educationalResources)
    .where(and(eq(educationalResources.id, id), eq(educationalResources.status, "published"), inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(educationalResources.storageKey)))
    .limit(1);
  const item = rows[0];
  return item?.storageKey ? { id: item.id, title: item.title, storageKey: item.storageKey } : null;
}

export async function incrementItemCounter(itemType: LibraryFileItemType, id: number, kind: "view" | "download") {
  const db = await getDb();
  if (!db) return;
  if (itemType === "paper") {
    await db.update(papers)
      .set(kind === "view" ? { viewCount: sql`${papers.viewCount} + 1` } : { downloadCount: sql`${papers.downloadCount} + 1` })
      .where(eq(papers.id, id));
    return;
  }
  await db.update(educationalResources)
    .set(kind === "view" ? { viewCount: sql`${educationalResources.viewCount} + 1` } : { downloadCount: sql`${educationalResources.downloadCount} + 1` })
    .where(eq(educationalResources.id, id));
}
