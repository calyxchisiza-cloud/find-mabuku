import { and, desc, eq, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { InsertAiRun, InsertEducationalResource, InsertPaper, InsertPaperStaging, InsertPaperSubmission, InsertResourceSubmission, InsertUser, aiRuns, educationalResources, libraryEvents, marketplaceListings, newsSubscriptions, paperStaging, paperSubmissions, papers, readingProgress, resourceSubmissions, savedAiWork, savedItems, subscriptions, userDevices, users } from "../drizzle/schema.js";
import { ENV } from './_core/env.js';
import { storagePutPublic, storageRead, storageDelete, storageList } from "./storage.js";
import { attachUploaderNames, nextCatalogDistributor } from "./distributors.js";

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

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0];
}

// Rights statuses that permit a hosted file to appear in the public catalog.
// "link_only" records stay internal provenance, matching the delivery checklist.
const PUBLIC_RIGHTS_STATUSES = ["permission_cleared", "user_owned", "public_domain"] as const;

export async function listPublishedPapers() {
  const db = await getDb();
  if (!db) return [];
  // Papers are public either as a file we host under cleared rights, or as a
  // catalogue record that links to the original source when we hold no rights.
  return db
    .select()
    .from(papers)
    .where(and(
      eq(papers.status, "published"),
      or(
        and(inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey)),
        and(eq(papers.rightsStatus, "link_only"), isNotNull(papers.sourceUrl), isNull(papers.storageKey)),
      ),
    ))
    .orderBy(desc(papers.year), papers.qualification, papers.form, papers.subject)
    .then((rows) => attachUploaderNames(rows));
}

export async function listPublishedResources() {
  const db = await getDb();
  if (!db) return [];
  // Only hosted files are public: catalogue entries without a copy we serve
  // are not shown at all. Plus-search books (Excel and Succeed / Arise) stay
  // out of the open shelf — subscribers find them only via search.
  const rows = await db
    .select()
    .from(educationalResources)
    .where(and(
      eq(educationalResources.status, "published"),
      eq(educationalResources.catalogAccess, "public"),
      or(
        and(inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(educationalResources.storageKey)),
        and(eq(educationalResources.rightsStatus, "link_only"), isNotNull(educationalResources.sourceUrl), isNull(educationalResources.storageKey)),
      ),
    ))
    .orderBy(desc(educationalResources.createdAt));
  return attachUploaderNames(rows);
}

/** Mabuku Plus only: premium series that appear when the learner searches. */
export async function listPlusSearchResources(query: string) {
  const db = await getDb();
  if (!db) return [];
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const rows = await db
    .select()
    .from(educationalResources)
    .where(and(
      eq(educationalResources.status, "published"),
      eq(educationalResources.catalogAccess, "plus_search"),
      inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]),
      isNotNull(educationalResources.storageKey),
    ))
    .orderBy(desc(educationalResources.createdAt));
  const named = await attachUploaderNames(rows);
  return named.filter((row) => {
    const haystack = [row.title, row.subject, row.form, row.publisher ?? "", row.uploaderName ?? "", row.sourceLabel ?? "", row.qualification ?? "", row.description ?? ""]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export async function resourceRequiresPlus(id: number) {
  const db = await getDb();
  if (!db) return false;
  const [row] = await db
    .select({ catalogAccess: educationalResources.catalogAccess })
    .from(educationalResources)
    .where(eq(educationalResources.id, id))
    .limit(1);
  return row?.catalogAccess === "plus_search";
}

/** Metadata for direct /read links — includes Plus-only books so we can show a subscribe gate. */
export async function getPublishedItemMeta(itemType: "paper" | "resource", id: number) {
  const db = await getDb();
  if (!db) return null;
  if (itemType === "paper") {
    const [row] = await db
      .select({
        id: papers.id,
        title: papers.title,
        subject: papers.subject,
        form: papers.form,
        year: papers.year,
        qualification: papers.qualification,
        description: papers.description,
        storageKey: papers.storageKey,
        sourceUrl: papers.sourceUrl,
        sourceLabel: papers.sourceLabel,
        rightsStatus: papers.rightsStatus,
        viewCount: papers.viewCount,
        downloadCount: papers.downloadCount,
        createdAt: papers.createdAt,
        paperType: papers.paperType,
        uploaderUserId: papers.uploaderUserId,
      })
      .from(papers)
      .where(and(
        eq(papers.id, id),
        eq(papers.status, "published"),
        or(
          and(inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey)),
          and(eq(papers.rightsStatus, "link_only"), isNotNull(papers.sourceUrl), isNull(papers.storageKey)),
        ),
      ))
      .limit(1);
    if (!row) return null;
    const [named] = await attachUploaderNames([row]);
    return { ...named, itemType: "paper" as const, catalogAccess: "public" as const, resourceType: null as string | null, publisher: null as string | null, curriculum: null as string | null };
  }
  const [row] = await db
    .select({
      id: educationalResources.id,
      title: educationalResources.title,
      subject: educationalResources.subject,
      form: educationalResources.form,
      year: educationalResources.year,
      qualification: educationalResources.qualification,
      description: educationalResources.description,
      storageKey: educationalResources.storageKey,
      sourceUrl: educationalResources.sourceUrl,
      sourceLabel: educationalResources.sourceLabel,
      rightsStatus: educationalResources.rightsStatus,
      viewCount: educationalResources.viewCount,
      downloadCount: educationalResources.downloadCount,
      createdAt: educationalResources.createdAt,
      resourceType: educationalResources.resourceType,
      publisher: educationalResources.publisher,
      curriculum: educationalResources.curriculum,
      catalogAccess: educationalResources.catalogAccess,
      uploaderUserId: educationalResources.uploaderUserId,
    })
    .from(educationalResources)
    .where(and(
      eq(educationalResources.id, id),
      eq(educationalResources.status, "published"),
      or(
        and(inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(educationalResources.storageKey)),
        and(eq(educationalResources.rightsStatus, "link_only"), isNotNull(educationalResources.sourceUrl)),
      ),
    ))
    .limit(1);
  if (!row) return null;
  const [named] = await attachUploaderNames([row]);
  return { ...named, itemType: "resource" as const, paperType: null as string | null };
}

// Single-row lookup for server-rendered <head> tags on /read/... routes.
export async function getPublishedItemSeo(itemType: "paper" | "resource", id: number) {
  const db = await getDb();
  if (!db) return null;
  if (itemType === "paper") {
    const rows = await db
      .select({
        id: papers.id,
        title: papers.title,
        subject: papers.subject,
        form: papers.form,
        year: papers.year,
        qualification: papers.qualification,
        description: papers.description,
      })
      .from(papers)
      .where(and(
        eq(papers.id, id),
        eq(papers.status, "published"),
        or(
          and(inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey)),
          and(eq(papers.rightsStatus, "link_only"), isNotNull(papers.sourceUrl), isNull(papers.storageKey)),
        ),
      ))
      .limit(1);
    return rows[0] ?? null;
  }
  const rows = await db
    .select({
      id: educationalResources.id,
      title: educationalResources.title,
      subject: educationalResources.subject,
      form: educationalResources.form,
      description: educationalResources.description,
      resourceType: educationalResources.resourceType,
      curriculum: educationalResources.curriculum,
    })
    .from(educationalResources)
    .where(and(
      eq(educationalResources.id, id),
      eq(educationalResources.status, "published"),
      eq(educationalResources.catalogAccess, "public"),
      inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]),
      isNotNull(educationalResources.storageKey),
    ))
    .limit(1);
  return rows[0] ?? null;
}

// Used by the storage proxy when a hosted copy cannot be served (for example
// when the overflow bucket's daily download cap is reached): the reader is
// redirected to the item's official source instead of a dead 502.
export async function findPublishedSourceForStorageKey(storageKey: string) {
  const db = await getDb();
  if (!db) return null;
  const [resource] = await db
    .select({ sourceUrl: educationalResources.sourceUrl })
    .from(educationalResources)
    .where(and(eq(educationalResources.storageKey, storageKey), eq(educationalResources.status, "published")))
    .limit(1);
  if (resource?.sourceUrl) return resource;
  const [paper] = await db
    .select({ sourceUrl: papers.sourceUrl })
    .from(papers)
    .where(and(eq(papers.storageKey, storageKey), eq(papers.status, "published")))
    .limit(1);
  return paper ?? null;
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
  if (status === "published" && !item.storageKey && !item.sourceUrl) throw new Error("Add a hosted file or a source link before publishing this paper.");
  await db.update(papers).set({ status }).where(eq(papers.id, id));
  return { ...item, status, previousStatus: item.status };
}

export async function setResourceStatus(id: number, status: "draft" | "published") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(educationalResources).where(eq(educationalResources.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Resource not found");
  if (status === "published" && !item.storageKey) throw new Error("Upload and host the file before publishing this resource.");
  await db.update(educationalResources).set({ status }).where(eq(educationalResources.id, id));
  return { ...item, status, previousStatus: item.status };
}

export async function createPaper(input: InsertPaper) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const uploaderUserId = input.uploaderUserId ?? await nextCatalogDistributor("paper");
  const result = await db.insert(papers).values({ ...input, uploaderUserId });
  return Number(result[0].insertId);
}

export async function createEducationalResource(input: InsertEducationalResource) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const uploaderUserId = input.uploaderUserId ?? await nextCatalogDistributor("book");
  const result = await db.insert(educationalResources).values({ ...input, uploaderUserId });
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
  if (item.status !== "pending") return { ...item, createdPaperId: null };
  if (status === "rejected") {
    await db.update(paperSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperSubmissions.id, id));
    return { ...item, createdPaperId: null };
  }
  let createdPaperId: number | null = null;
  if (status === "approved") {
    if (!item.storageKey) {
      throw new Error("This submission has no uploaded file. Ask the learner to resubmit the file, or add it through the admin upload form, before approving.");
    }
    const file = await storageRead(item.storageKey);
    const extension = item.storageKey.toLowerCase().split(".").pop();
    const mimeType = extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : "application/pdf";
    const stored = await storagePutPublic(`papers/${Date.now()}-${item.id}.${extension || "pdf"}`, file, mimeType);
    createdPaperId = await createPaper({ title: item.title, qualification: item.qualification, form: item.form, subject: item.subject, year: item.year, paperType: item.paperType, sourceUrl: item.sourceUrl, storageKey: stored.key, sourceLabel: "Community submission", rightsStatus: "permission_cleared", status: "published", description: item.note, uploaderUserId: item.uploaderUserId });
  }
  await db.update(paperSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperSubmissions.id, id));
  return { ...item, createdPaperId };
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

// --- Automatic book check ----------------------------------------------------

export type AutoReviewStatus = "queued" | "validating" | "approved" | "rejected" | "needs_review";

/** Record the engine's progress while a book is still waiting or being scanned. */
export async function setAutoReviewProgress(id: number, values: { status: "queued" | "validating"; engineId?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(resourceSubmissions)
    .set({ autoReviewStatus: values.status, ...(values.engineId ? { autoReviewId: values.engineId } : {}) })
    .where(and(eq(resourceSubmissions.id, id), or(isNull(resourceSubmissions.autoReviewStatus), inArray(resourceSubmissions.autoReviewStatus, ["queued", "validating"]))));
}

/**
 * Store the engine's final verdict exactly once. The callback and the author's status
 * polling can both arrive with the same verdict; only the caller that gets `true` may
 * act on it (publish or reject), so a book is never published twice.
 */
export async function claimAutoReviewDecision(id: number, status: "approved" | "rejected" | "needs_review", checksJson: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(resourceSubmissions)
    .set({ autoReviewStatus: status, autoReviewChecks: checksJson })
    .where(and(eq(resourceSubmissions.id, id), inArray(resourceSubmissions.autoReviewStatus, ["queued", "validating"])));
  return Number((result[0] as { affectedRows?: number } | undefined)?.affectedRows ?? 0) === 1;
}

/** An automatic approval could not be published (e.g. storage error): hand the book to a moderator. */
export async function markAutoReviewForModerator(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(resourceSubmissions).set({ autoReviewStatus: "needs_review" }).where(eq(resourceSubmissions.id, id));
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

/** reviewerId is null when the automatic book check made the decision. */
export async function moderateResourceSubmission(id: number, status: "approved" | "rejected", moderationNote: string | null, reviewerId: number | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(resourceSubmissions).where(eq(resourceSubmissions.id, id)).limit(1);
  const item = rows[0];
  if (!item) return null;
  if (item.status !== "pending") return { ...item, createdResourceId: null };
  if (status === "rejected") {
    await db.update(resourceSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(resourceSubmissions.id, id));
    return { ...item, createdResourceId: null };
  }
  if (!item.storageKey) {
    throw new Error("This submission has no uploaded file. Ask the member to resubmit the file before approving.");
  }
  const priceMwk = item.priceMwk && item.priceMwk >= 500 ? item.priceMwk : null;
  if (priceMwk) {
    if (!item.uploaderUserId) throw new Error("A paid book needs a signed-in publisher before it can be listed for sale.");
    const file = await storageRead(item.storageKey);
    if (file.subarray(0, 5).toString("utf8") !== "%PDF-") throw new Error("Only PDF files can be sold.");
    const { createListing, getSellerProfile, saveSellerProfile } = await import("./marketplace.js");
    const seller = await getUserById(item.uploaderUserId);
    const existing = await getSellerProfile(item.uploaderUserId);
    if (!existing) {
      await saveSellerProfile(item.uploaderUserId, { displayName: seller?.name?.trim() || item.submitterLabel || "Find Mabuku seller" });
    }
    const listing = await createListing({
      sellerUserId: item.uploaderUserId,
      title: item.title,
      itemType: item.resourceType === "textbook" || item.resourceType === "workbook" ? "book" : "other",
      description: item.description,
      qualification: item.qualification,
      form: item.form,
      subject: item.subject,
      priceMwk,
      storageKey: item.storageKey,
      fileName: `${item.title}.pdf`,
      mimeType: "application/pdf",
      rightsDeclaration: true,
    });
    await db.update(resourceSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date(), listingId: listing.id }).where(eq(resourceSubmissions.id, id));
    return { ...item, createdResourceId: null, listingId: listing.id };
  }
  const file = await storageRead(item.storageKey);
  const extension = item.storageKey.toLowerCase().split(".").pop();
  const mimeType = extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : "application/pdf";
  const stored = await storagePutPublic(`resources/${Date.now()}-${item.id}.${extension || "pdf"}`, file, mimeType);
  const createdResourceId = await createEducationalResource({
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
  await db.update(resourceSubmissions).set({ status, moderationNote, reviewedBy: reviewerId, reviewedAt: new Date(), publishedResourceId: createdResourceId }).where(eq(resourceSubmissions.id, id));
  return { ...item, createdResourceId };
}

// --- Private rights staging -------------------------------------------------
// Documents whose redistribution rights are unconfirmed live under storage keys
// starting "private/". Nothing here is reachable from a public route: staging
// rows are a separate table, and only `approveStagingRecord` promotes a file to
// a public key after an admin confirms permission.

export async function getStagedExternalIds(): Promise<Set<string>> {
  const db = await getDb();
  if (!db) return new Set();
  const rows = await db.select({ externalId: paperStaging.externalId }).from(paperStaging);
  return new Set(rows.map((row) => row.externalId));
}

export async function createStagingRecord(input: InsertPaperStaging) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(paperStaging).values(input);
  return Number(result[0].insertId);
}

export async function stagingCounts() {
  const db = await getDb();
  if (!db) return { staged: 0, approved: 0, rejected: 0, bytesStaged: 0 };
  const rows = await db
    .select({ status: paperStaging.status, total: sql<number>`count(*)`, bytes: sql<number>`coalesce(sum(${paperStaging.bytes}), 0)` })
    .from(paperStaging)
    .groupBy(paperStaging.status);
  const counts = { staged: 0, approved: 0, rejected: 0, bytesStaged: 0 };
  for (const row of rows) {
    if (row.status === "staged") counts.staged = Number(row.total);
    if (row.status === "approved") counts.approved = Number(row.total);
    if (row.status === "rejected") counts.rejected = Number(row.total);
    counts.bytesStaged += Number(row.bytes);
  }
  return counts;
}

export async function listStaging(status?: "staged" | "approved" | "rejected") {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(paperStaging);
  const rows = status ? await query.where(eq(paperStaging.status, status)).orderBy(desc(paperStaging.createdAt)) : await query.orderBy(desc(paperStaging.createdAt));
  return rows;
}

export async function getStagingRecord(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(paperStaging).where(eq(paperStaging.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findPaperBySourceUrl(sourceUrl: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(papers).where(eq(papers.sourceUrl, sourceUrl)).limit(1);
  return rows[0] ?? null;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function fileExtension(key: string): string {
  return key.toLowerCase().split(".").pop() ?? "pdf";
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "paper";
}

/**
 * Promote a staged file to public storage and attach it to its catalogue record.
 * Only call after an admin has confirmed the redistribution right.
 */
export async function approveStagingRecord(id: number, reviewerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const item = await getStagingRecord(id);
  if (!item) throw new Error("Staged file not found");
  if (item.status === "approved") throw new Error("This file is already approved");
  if (!item.storageKey.startsWith("private/")) throw new Error("Staged file is not in private storage");

  const file = await storageRead(item.storageKey);
  const extension = fileExtension(item.storageKey);
  const stored = await storagePutPublic(
    `papers/msce-library/${slugify(item.title)}-${item.id}.${extension}`,
    file,
    MIME_BY_EXTENSION[extension] ?? "application/octet-stream",
  );

  let paperId = item.paperId ?? null;
  const existing = item.sourceUrl ? await findPaperBySourceUrl(item.sourceUrl) : null;
  if (existing) {
    await db.update(papers).set({
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
      pageCount: item.pages ?? existing.pageCount,
    }).where(eq(papers.id, existing.id));
    paperId = existing.id;
  } else if (!paperId) {
    paperId = await createPaper({
      title: item.title,
      qualification: item.qualification,
      form: item.form,
      subject: item.subject,
      year: item.year,
      paperType: item.paperType,
      description: item.description,
      sourceUrl: item.sourceUrl,
      sourceLabel: item.sourceLabel,
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
      pageCount: item.pages,
    });
  }

  await db.update(paperStaging).set({ status: "approved", paperId, reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperStaging.id, id));
  return { paperId, storageKey: stored.key, title: item.title };
}

export async function rejectStagingRecord(id: number, reviewerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const item = await getStagingRecord(id);
  if (!item) throw new Error("Staged file not found");
  // The private copy is kept: it documents what was reviewed and can be deleted
  // later without touching any public record.
  await db.update(paperStaging).set({ status: "rejected", reviewedBy: reviewerId, reviewedAt: new Date() }).where(eq(paperStaging.id, id));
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
      .select({ id: papers.id, title: papers.title, storageKey: papers.storageKey, sourceUrl: papers.sourceUrl, mirrorUrl: papers.mirrorUrl })
      .from(papers)
      .where(and(eq(papers.id, id), eq(papers.status, "published"), inArray(papers.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(papers.storageKey)))
      .limit(1);
    const item = rows[0];
    return item?.storageKey
      ? { id: item.id, title: item.title, storageKey: item.storageKey, sourceUrl: item.sourceUrl, mirrorUrl: item.mirrorUrl, resourceType: null, catalogAccess: "public" as const }
      : null;
  }
  const rows = await db
    .select({
      id: educationalResources.id,
      title: educationalResources.title,
      storageKey: educationalResources.storageKey,
      sourceUrl: educationalResources.sourceUrl,
      mirrorUrl: educationalResources.mirrorUrl,
      resourceType: educationalResources.resourceType,
      catalogAccess: educationalResources.catalogAccess,
    })
    .from(educationalResources)
    .where(and(eq(educationalResources.id, id), eq(educationalResources.status, "published"), inArray(educationalResources.rightsStatus, [...PUBLIC_RIGHTS_STATUSES]), isNotNull(educationalResources.storageKey)))
    .limit(1);
  const item = rows[0];
  return item?.storageKey
    ? {
        id: item.id,
        title: item.title,
        storageKey: item.storageKey,
        sourceUrl: item.sourceUrl,
        mirrorUrl: item.mirrorUrl,
        resourceType: item.resourceType,
        catalogAccess: item.catalogAccess ?? "public",
      }
    : null;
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

export async function recordLibraryEvent(input: { userId?: number | null; itemType: LibraryFileItemType; itemId: number; kind: "view" | "download"; deviceId?: string | null; ip?: string | null }) {
  const db = await getDb();
  if (!db) return;
  const deviceId = input.deviceId?.slice(0, 64) || null;
  await db.insert(libraryEvents).values({
    userId: input.userId ?? null,
    itemType: input.itemType,
    itemId: input.itemId,
    kind: input.kind,
    deviceId,
    ip: input.ip?.slice(0, 64) || null,
  });
  if (deviceId && input.userId) {
    await db.update(userDevices)
      .set({ eventCount: sql`${userDevices.eventCount} + 1` })
      .where(and(eq(userDevices.userId, input.userId), eq(userDevices.deviceId, deviceId)));
  }
}

export async function getUserDownloadUsage(userId: number, since: Date, itemType: LibraryFileItemType, itemId: number) {
  const db = await getDb();
  if (!db) return { used: 0, alreadyDownloaded: false };
  const [countRow] = await db
    .select({ total: sql<number>`count(distinct concat(${libraryEvents.itemType}, ':', ${libraryEvents.itemId}))` })
    .from(libraryEvents)
    .where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.kind, "download"), gte(libraryEvents.createdAt, since)));
  const [itemRow] = await db
    .select({ id: libraryEvents.id })
    .from(libraryEvents)
    .where(and(
      eq(libraryEvents.userId, userId),
      eq(libraryEvents.kind, "download"),
      eq(libraryEvents.itemType, itemType),
      eq(libraryEvents.itemId, itemId),
      gte(libraryEvents.createdAt, since),
    ))
    .limit(1);
  return { used: Number(countRow?.total ?? 0), alreadyDownloaded: Boolean(itemRow) };
}

export async function saveReadingProgress(userId: number, itemType: LibraryFileItemType, itemId: number, page: number, totalPages: number) {
  const db = await getDb();
  if (!db) return;
  const safePage = Math.max(1, Math.min(Math.round(page), Math.max(1, Math.round(totalPages))));
  const safeTotal = Math.max(1, Math.round(totalPages));
  await db.insert(readingProgress)
    .values({ userId, itemType, itemId, page: safePage, totalPages: safeTotal })
    .onDuplicateKeyUpdate({ set: { page: safePage, totalPages: safeTotal } });
}

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;

function dayKey(date: Date) {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function buildDailySeries(rows: Array<{ day: string; kind: string; total: number }>) {
  const byDay = new Map<string, { views: number; downloads: number }>();
  for (const row of rows) {
    const entry = byDay.get(row.day) ?? { views: 0, downloads: 0 };
    if (row.kind === "view") entry.views += Number(row.total);
    else entry.downloads += Number(row.total);
    byDay.set(row.day, entry);
  }
  const series: Array<{ day: string; label: string; views: number; downloads: number }> = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = dayKey(date);
    const entry = byDay.get(key) ?? { views: 0, downloads: 0 };
    series.push({ day: key, label: date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), ...entry });
  }
  return series;
}

async function dailyEventRows(db: Db, userId?: number) {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 13);
  const where = userId === undefined
    ? gte(libraryEvents.createdAt, since)
    : and(gte(libraryEvents.createdAt, since), eq(libraryEvents.userId, userId));
  // Aggregate in JS: TiDB rejects unqualified SELECT expressions against a qualified GROUP BY.
  const rows = await db.select({ createdAt: libraryEvents.createdAt, kind: libraryEvents.kind })
    .from(libraryEvents).where(where);
  const totals = new Map<string, { day: string; kind: string; total: number }>();
  for (const row of rows) {
    const day = dayKey(row.createdAt);
    const key = `${day}|${row.kind}`;
    const entry = totals.get(key) ?? { day, kind: row.kind, total: 0 };
    entry.total += 1;
    totals.set(key, entry);
  }
  return [...totals.values()];
}

type ItemRef = { itemType: "paper" | "resource"; itemId: number };

async function resolveItemTitles(db: Db, refs: ItemRef[]) {
  const paperIds = [...new Set(refs.filter((ref) => ref.itemType === "paper").map((ref) => ref.itemId))];
  const resourceIds = [...new Set(refs.filter((ref) => ref.itemType === "resource").map((ref) => ref.itemId))];
  const map = new Map<string, { title: string; subject: string | null; form: string | null }>();
  if (paperIds.length) {
    const rows = await db.select({ id: papers.id, title: papers.title, subject: papers.subject, form: papers.form }).from(papers).where(inArray(papers.id, paperIds));
    for (const row of rows) map.set(`paper:${row.id}`, { title: row.title, subject: row.subject, form: row.form });
  }
  if (resourceIds.length) {
    const rows = await db.select({ id: educationalResources.id, title: educationalResources.title, subject: educationalResources.subject, form: educationalResources.form }).from(educationalResources).where(inArray(educationalResources.id, resourceIds));
    for (const row of rows) map.set(`resource:${row.id}`, { title: row.title, subject: row.subject, form: row.form });
  }
  return map;
}

export async function getUserDashboard(userId: number) {
  const db = await getDb();
  if (!db) {
    return {
      totals: { booksRead: 0, downloads: 0, saved: 0, aiSaved: 0, uploads: 0, inProgress: 0 },
      daily: buildDailySeries([]),
      continueReading: [],
      booksOpened: [],
      recent: [],
    };
  }
  const [viewAgg] = await db.select({ count: sql<number>`count(distinct concat(${libraryEvents.itemType}, ':', ${libraryEvents.itemId}))` })
    .from(libraryEvents).where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.kind, "view")));
  const [downloadAgg] = await db.select({ count: sql<number>`count(*)` })
    .from(libraryEvents).where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.kind, "download")));
  const [savedAgg] = await db.select({ count: sql<number>`count(*)` }).from(savedItems).where(eq(savedItems.userId, userId));
  const [aiAgg] = await db.select({ count: sql<number>`count(*)` }).from(savedAiWork).where(eq(savedAiWork.userId, userId));
  const [progressAgg] = await db.select({ count: sql<number>`count(*)` }).from(readingProgress)
    .where(and(eq(readingProgress.userId, userId), sql`${readingProgress.page} < ${readingProgress.totalPages}`));
  const [paperUploadAgg] = await db.select({ count: sql<number>`count(*)` }).from(paperSubmissions).where(eq(paperSubmissions.uploaderUserId, userId));
  const [bookUploadAgg] = await db.select({ count: sql<number>`count(*)` }).from(resourceSubmissions).where(eq(resourceSubmissions.uploaderUserId, userId));

  const daily = buildDailySeries(await dailyEventRows(db, userId));

  const progressRows = await db.select().from(readingProgress).where(eq(readingProgress.userId, userId)).orderBy(desc(readingProgress.updatedAt)).limit(40);
  const recentRows = await db.select().from(libraryEvents).where(eq(libraryEvents.userId, userId)).orderBy(desc(libraryEvents.createdAt)).limit(12);
  const viewRows = await db.select({
    itemType: libraryEvents.itemType,
    itemId: libraryEvents.itemId,
    createdAt: libraryEvents.createdAt,
  }).from(libraryEvents).where(and(eq(libraryEvents.userId, userId), eq(libraryEvents.kind, "view"))).orderBy(desc(libraryEvents.createdAt)).limit(400);
  const openedSeen = new Set<string>();
  const openedRows: Array<{ itemType: "paper" | "resource"; itemId: number; viewedAt: Date }> = [];
  for (const row of viewRows) {
    const key = `${row.itemType}:${row.itemId}`;
    if (openedSeen.has(key)) continue;
    openedSeen.add(key);
    openedRows.push({ itemType: row.itemType, itemId: row.itemId, viewedAt: row.createdAt });
    if (openedRows.length >= 40) break;
  }
  const titles = await resolveItemTitles(db, [
    ...progressRows.map((row) => ({ itemType: row.itemType, itemId: row.itemId })),
    ...recentRows.map((row) => ({ itemType: row.itemType, itemId: row.itemId })),
    ...openedRows.map((row) => ({ itemType: row.itemType, itemId: row.itemId })),
  ]);

  return {
    totals: {
      booksRead: Number(viewAgg?.count ?? 0),
      downloads: Number(downloadAgg?.count ?? 0),
      saved: Number(savedAgg?.count ?? 0),
      aiSaved: Number(aiAgg?.count ?? 0),
      uploads: Number(paperUploadAgg?.count ?? 0) + Number(bookUploadAgg?.count ?? 0),
      inProgress: Number(progressAgg?.count ?? 0),
    },
    daily,
    continueReading: progressRows.map((row) => {
      const meta = titles.get(`${row.itemType}:${row.itemId}`);
      return {
        itemType: row.itemType,
        itemId: row.itemId,
        title: meta?.title ?? "Library item",
        subject: meta?.subject ?? null,
        form: meta?.form ?? null,
        page: row.page,
        totalPages: row.totalPages,
        percent: Math.round((Math.min(row.page, row.totalPages) / Math.max(1, row.totalPages)) * 100),
        updatedAt: row.updatedAt,
      };
    }),
    booksOpened: openedRows.map((row) => {
      const meta = titles.get(`${row.itemType}:${row.itemId}`);
      return {
        itemType: row.itemType,
        itemId: row.itemId,
        title: meta?.title ?? "Library item",
        subject: meta?.subject ?? null,
        form: meta?.form ?? null,
        viewedAt: row.viewedAt,
      };
    }),
    recent: recentRows.map((row) => {
      const meta = titles.get(`${row.itemType}:${row.itemId}`);
      return {
        itemType: row.itemType,
        itemId: row.itemId,
        title: meta?.title ?? "Library item",
        kind: row.kind,
        createdAt: row.createdAt,
      };
    }),
  };
}

export async function getAdminAnalytics() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [paperAgg] = await db.select({
    total: sql<number>`count(*)`,
    published: sql<number>`coalesce(sum(case when ${papers.status} = 'published' then 1 else 0 end), 0)`,
    views: sql<number>`coalesce(sum(${papers.viewCount}), 0)`,
    downloads: sql<number>`coalesce(sum(${papers.downloadCount}), 0)`,
  }).from(papers);
  const [resourceAgg] = await db.select({
    total: sql<number>`count(*)`,
    published: sql<number>`coalesce(sum(case when ${educationalResources.status} = 'published' then 1 else 0 end), 0)`,
    views: sql<number>`coalesce(sum(${educationalResources.viewCount}), 0)`,
    downloads: sql<number>`coalesce(sum(${educationalResources.downloadCount}), 0)`,
  }).from(educationalResources);
  const [userAgg] = await db.select({
    total: sql<number>`count(*)`,
    admins: sql<number>`coalesce(sum(case when ${users.role} = 'admin' then 1 else 0 end), 0)`,
    newThisWeek: sql<number>`coalesce(sum(case when ${users.createdAt} >= date_sub(now(), interval 7 day) then 1 else 0 end), 0)`,
  }).from(users);
  const [paperQueue] = await db.select({ pending: sql<number>`coalesce(sum(case when ${paperSubmissions.status} = 'pending' then 1 else 0 end), 0)`, total: sql<number>`count(*)` }).from(paperSubmissions);
  const [bookQueue] = await db.select({ pending: sql<number>`coalesce(sum(case when ${resourceSubmissions.status} = 'pending' then 1 else 0 end), 0)`, total: sql<number>`count(*)` }).from(resourceSubmissions);
  const [aiAgg] = await db.select({ total: sql<number>`count(*)`, failed: sql<number>`coalesce(sum(case when ${aiRuns.status} = 'failed' then 1 else 0 end), 0)` }).from(aiRuns);
  const [todayAgg] = await db.select({
    views: sql<number>`coalesce(sum(case when ${libraryEvents.kind} = 'view' then 1 else 0 end), 0)`,
    downloads: sql<number>`coalesce(sum(case when ${libraryEvents.kind} = 'download' then 1 else 0 end), 0)`,
  }).from(libraryEvents).where(gte(libraryEvents.createdAt, sql`date_sub(now(), interval 1 day)`));

  const topPapers = await db.select({ id: papers.id, title: papers.title, subject: papers.subject, form: papers.form, views: papers.viewCount, downloads: papers.downloadCount })
    .from(papers).orderBy(desc(sql`${papers.viewCount} + ${papers.downloadCount}`)).limit(5);
  const topResources = await db.select({ id: educationalResources.id, title: educationalResources.title, subject: educationalResources.subject, form: educationalResources.form, views: educationalResources.viewCount, downloads: educationalResources.downloadCount })
    .from(educationalResources).orderBy(desc(sql`${educationalResources.viewCount} + ${educationalResources.downloadCount}`)).limit(5);
  const topItems = [
    ...topPapers.map((row) => ({ ...row, itemType: "paper" as const })),
    ...topResources.map((row) => ({ ...row, itemType: "resource" as const })),
  ].sort((a, b) => (b.views + b.downloads) - (a.views + a.downloads)).slice(0, 6);

  const recentUsers = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt, lastSignedIn: users.lastSignedIn })
    .from(users).orderBy(desc(users.createdAt)).limit(6);

  return {
    library: {
      papers: { total: Number(paperAgg?.total ?? 0), published: Number(paperAgg?.published ?? 0), views: Number(paperAgg?.views ?? 0), downloads: Number(paperAgg?.downloads ?? 0) },
      resources: { total: Number(resourceAgg?.total ?? 0), published: Number(resourceAgg?.published ?? 0), views: Number(resourceAgg?.views ?? 0), downloads: Number(resourceAgg?.downloads ?? 0) },
    },
    users: { total: Number(userAgg?.total ?? 0), admins: Number(userAgg?.admins ?? 0), newThisWeek: Number(userAgg?.newThisWeek ?? 0) },
    submissions: { papersPending: Number(paperQueue?.pending ?? 0), papersTotal: Number(paperQueue?.total ?? 0), booksPending: Number(bookQueue?.pending ?? 0), booksTotal: Number(bookQueue?.total ?? 0) },
    ai: { runs: Number(aiAgg?.total ?? 0), failed: Number(aiAgg?.failed ?? 0) },
    today: { views: Number(todayAgg?.views ?? 0), downloads: Number(todayAgg?.downloads ?? 0) },
    daily: buildDailySeries(await dailyEventRows(db)),
    topItems,
    recentUsers,
  };
}

export async function listUsersWithStats() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ user: users, subscriptionEnd: subscriptions.currentPeriodEnd })
    .from(users)
    .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
    .orderBy(desc(users.createdAt))
    .limit(500);
  const savedCounts = await db.select({ userId: savedItems.userId, total: sql<number>`count(*)` }).from(savedItems).groupBy(savedItems.userId);
  const readCounts = await db.select({ userId: libraryEvents.userId, total: sql<number>`count(distinct concat(${libraryEvents.itemType}, ':', ${libraryEvents.itemId}))` })
    .from(libraryEvents).where(and(isNotNull(libraryEvents.userId), eq(libraryEvents.kind, "view"))).groupBy(libraryEvents.userId);
  const savedMap = new Map(savedCounts.map((row) => [row.userId, Number(row.total)]));
  const readMap = new Map(readCounts.map((row) => [row.userId, Number(row.total)]));
  const deviceRows = await db.select({
    userId: userDevices.userId,
    label: userDevices.label,
    deviceType: userDevices.deviceType,
    lastSeen: userDevices.lastSeen,
  }).from(userDevices).orderBy(desc(userDevices.lastSeen));
  const deviceMap = new Map<number, Array<{ label: string | null; deviceType: string | null; lastSeen: Date }>>();
  for (const row of deviceRows) {
    const list = deviceMap.get(row.userId) ?? [];
    list.push({ label: row.label, deviceType: row.deviceType, lastSeen: row.lastSeen });
    deviceMap.set(row.userId, list);
  }
  // Accounts seen only before device capture began have no device row, but their
  // read/download events are dated, so surface those dates in the table.
  const idsWithoutDevices = rows.map(({ user }) => user.id).filter((id) => (deviceMap.get(id)?.length ?? 0) === 0);
  const visitMap = new Map<number, Date[]>();
  if (idsWithoutDevices.length > 0) {
    const visitRows = await db.select({ userId: libraryEvents.userId, createdAt: libraryEvents.createdAt })
      .from(libraryEvents)
      .where(and(inArray(libraryEvents.userId, idsWithoutDevices), isNotNull(libraryEvents.createdAt)))
      .orderBy(desc(libraryEvents.createdAt))
      .limit(4000);
    for (const row of visitRows) {
      if (row.userId === null) continue;
      const list = visitMap.get(row.userId) ?? [];
      list.push(row.createdAt);
      visitMap.set(row.userId, list);
    }
  }
  return rows.map(({ user: row, subscriptionEnd }) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    adsDisabled: row.adsDisabled,
    disabled: row.disabled,
    subscriptionActive: Boolean(subscriptionEnd && subscriptionEnd.getTime() > Date.now()),
    subscriptionEnd,
    createdAt: row.createdAt,
    lastSignedIn: row.lastSignedIn,
    savedCount: savedMap.get(row.id) ?? 0,
    readCount: readMap.get(row.id) ?? 0,
    deviceCount: deviceMap.get(row.id)?.length ?? 0,
    devices: deviceMap.get(row.id) ?? [],
    visitDates: visitMap.get(row.id) ?? [],
  }));
}

export async function setUserDisabled(id: number, disabled: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  const target = rows[0];
  if (!target) throw new Error("User not found");
  if (disabled && ENV.ownerEmail && target.email?.toLowerCase() === ENV.ownerEmail.toLowerCase()) {
    throw new Error("The owner account cannot be disabled.");
  }
  await db.update(users).set({ disabled }).where(eq(users.id, id));
  return { id, disabled };
}

export async function setUserAdsDisabled(id: number, adsDisabled: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set({ adsDisabled }).where(eq(users.id, id));
  return { id, adsDisabled };
}

// Removes the learner's personal rows. Financial records (orders, payments,
// withdrawals) are kept for accounting, but their listings are unlisted.
export async function removeUserPersonalData(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await Promise.all([
    db.delete(savedItems).where(eq(savedItems.userId, id)),
    db.delete(readingProgress).where(eq(readingProgress.userId, id)),
    db.delete(savedAiWork).where(eq(savedAiWork.userId, id)),
    db.delete(newsSubscriptions).where(eq(newsSubscriptions.userId, id)),
    // Device rows outlive the 90-day purge, so deleting the account must erase them.
    db.delete(userDevices).where(eq(userDevices.userId, id)),
  ]);
  await db.update(marketplaceListings).set({ status: "unlisted" }).where(eq(marketplaceListings.sellerUserId, id));
  return { id };
}

export async function purgeUserData(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await removeUserPersonalData(id);
  await db.delete(users).where(eq(users.id, id));
  return { id };
}

// When the Supabase admin key is not configured we cannot delete the login
// identity, so keep a blocked placeholder row to stop it signing in again.
export async function anonymizeUser(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await removeUserPersonalData(id);
  await db.update(users).set({ disabled: true, name: "Deleted account", email: null, adsDisabled: true }).where(eq(users.id, id));
  return { id };
}

export async function setUserRole(id: number, role: "user" | "admin") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  const target = rows[0];
  if (!target) throw new Error("User not found");
  if (role === "user" && ENV.ownerEmail && target.email?.toLowerCase() === ENV.ownerEmail.toLowerCase()) {
    throw new Error("The owner account must stay an admin.");
  }
  await db.update(users).set({ role }).where(eq(users.id, id));
  return { id, role };
}

export async function updateUserProfile(userId: number, input: { name: string; bio?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const name = input.name.trim().slice(0, 120);
  if (!name) throw new Error("Please enter your name.");
  const bio = input.bio === undefined ? undefined : (input.bio?.trim().slice(0, 500) || null);
  await db.update(users).set({ name, ...(bio !== undefined ? { bio } : {}) }).where(eq(users.id, userId));
  return { id: userId, name, bio: bio === undefined ? null : bio };
}

function compact<T extends Record<string, unknown>>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

export type PaperEditable = Partial<Pick<InsertPaper, "title" | "subject" | "form" | "year" | "qualification" | "description" | "rightsStatus" | "status" | "sourceUrl" | "paperType">>;
export type ResourceEditable = Partial<Pick<InsertEducationalResource, "title" | "subject" | "form" | "year" | "qualification" | "description" | "rightsStatus" | "status" | "sourceUrl" | "resourceType" | "publisher">>;

export async function updatePaperRecord(id: number, patch: PaperEditable) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(papers).where(eq(papers.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Paper not found");
  if ((patch.status ?? item.status) === "published" && !item.storageKey) throw new Error("Add a hosted file before publishing this paper.");
  await db.update(papers).set(compact(patch)).where(eq(papers.id, id));
  return { ...item, ...patch };
}

export async function updateResourceRecord(id: number, patch: ResourceEditable) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(educationalResources).where(eq(educationalResources.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Resource not found");
  if ((patch.status ?? item.status) === "published" && !item.storageKey) throw new Error("Upload and host the file before publishing this resource.");
  await db.update(educationalResources).set(compact(patch)).where(eq(educationalResources.id, id));
  return { ...item, ...patch };
}

async function removeItemReferences(itemType: LibraryFileItemType, id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(savedItems).where(and(eq(savedItems.itemType, itemType), eq(savedItems.itemId, id)));
  await db.delete(libraryEvents).where(and(eq(libraryEvents.itemType, itemType), eq(libraryEvents.itemId, id)));
  await db.delete(readingProgress).where(and(eq(readingProgress.itemType, itemType), eq(readingProgress.itemId, id)));
}

export async function deletePaperRecord(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(papers).where(eq(papers.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Paper not found");
  await removeItemReferences("paper", id);
  await db.delete(papers).where(eq(papers.id, id));
  if (item.storageKey?.startsWith("public/")) await storageDelete(item.storageKey).catch(() => undefined);
  return { id };
}

export async function deleteResourceRecord(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(educationalResources).where(eq(educationalResources.id, id)).limit(1);
  const item = rows[0];
  if (!item) throw new Error("Resource not found");
  await removeItemReferences("resource", id);
  await db.delete(educationalResources).where(eq(educationalResources.id, id));
  if (item.storageKey?.startsWith("public/")) await storageDelete(item.storageKey).catch(() => undefined);
  return { id };
}

export async function listBackups() {
  const objects = await storageList("private/backups/");
  return objects
    .sort((a, b) => b.key.localeCompare(a.key))
    .map((object) => ({ key: object.key, name: object.key.split("/").pop() ?? object.key, bytes: object.size, lastModified: object.lastModified }));
}

export type SavedAiKind = "study_pack" | "predict_questions" | "scan_paper";

function parsePayload(raw: string): unknown {
  try { return JSON.parse(raw); } catch { return null; }
}

export async function saveAiWorkToLibrary(userId: number, input: { kind: SavedAiKind; title: string; qualification?: string | null; form?: string | null; subject?: string | null; payload: unknown }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const title = input.title.trim().slice(0, 255) || "AI study pack";
  const result = await db.insert(savedAiWork).values({
    userId,
    kind: input.kind,
    title,
    qualification: input.qualification ?? null,
    form: input.form ?? null,
    subject: input.subject ?? null,
    payloadJson: JSON.stringify(input.payload),
  });
  return { id: Number(result[0].insertId), title };
}

export async function listSavedAiWork(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(savedAiWork).where(eq(savedAiWork.userId, userId)).orderBy(desc(savedAiWork.createdAt)).limit(100);
  return rows.map((row) => ({ ...row, payload: parsePayload(row.payloadJson) }));
}

export async function deleteSavedAiWork(userId: number, id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(savedAiWork).where(and(eq(savedAiWork.id, id), eq(savedAiWork.userId, userId)));
  return { ok: true } as const;
}
