import { and, desc, eq, ne } from "drizzle-orm";
import { educationalResources, marketplaceListings, papers, resourceSubmissions } from "../drizzle/schema.js";
import { deletePaperRecord, deleteResourceRecord, getDb, setPaperStatus, setResourceStatus } from "./db.js";
import { storageDelete } from "./storage.js";

export type ManagedKind = "resource" | "paper" | "listing" | "bookSubmission";

export type ManagedItem = {
  kind: ManagedKind;
  id: number;
  title: string;
  form: string | null;
  subject: string | null;
  status: "pending" | "approved" | "rejected" | "published" | "archived";
  live: boolean;
  archived: boolean;
  createdAt: Date;
};

async function dbOrThrow() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db;
}

async function findLiveBook(userId: number, submission: typeof resourceSubmissions.$inferSelect) {
  const db = await dbOrThrow();
  if (submission.listingId) {
    const [listing] = await db.select().from(marketplaceListings).where(and(eq(marketplaceListings.id, submission.listingId), eq(marketplaceListings.sellerUserId, userId))).limit(1);
    if (listing && listing.status !== "removed") return { kind: "listing" as const, listing };
  }
  if (submission.publishedResourceId) {
    const [resource] = await db.select().from(educationalResources).where(and(eq(educationalResources.id, submission.publishedResourceId), eq(educationalResources.uploaderUserId, userId))).limit(1);
    if (resource) return { kind: "resource" as const, resource };
  }
  if (submission.priceMwk && submission.priceMwk >= 500) {
    const listings = await db.select().from(marketplaceListings).where(and(eq(marketplaceListings.sellerUserId, userId), eq(marketplaceListings.title, submission.title), ne(marketplaceListings.status, "removed"))).orderBy(desc(marketplaceListings.createdAt)).limit(5);
    const listing = listings[0];
    if (listing) return { kind: "listing" as const, listing };
  }
  const resources = await db.select().from(educationalResources).where(and(eq(educationalResources.uploaderUserId, userId), eq(educationalResources.title, submission.title))).orderBy(desc(educationalResources.createdAt)).limit(5);
  const resource = resources.find((row) => row.sourceLabel === "Community submission") ?? resources[0];
  if (resource) return { kind: "resource" as const, resource };
  return null;
}

export async function listManagedCatalog(userId: number): Promise<ManagedItem[]> {
  const db = await dbOrThrow();
  const [resources, paperRows, listings, submissions] = await Promise.all([
    db.select().from(educationalResources).where(eq(educationalResources.uploaderUserId, userId)).orderBy(desc(educationalResources.createdAt)),
    db.select().from(papers).where(eq(papers.uploaderUserId, userId)).orderBy(desc(papers.createdAt)),
    db.select().from(marketplaceListings).where(and(eq(marketplaceListings.sellerUserId, userId), ne(marketplaceListings.status, "removed"))).orderBy(desc(marketplaceListings.createdAt)),
    db.select().from(resourceSubmissions).where(eq(resourceSubmissions.uploaderUserId, userId)).orderBy(desc(resourceSubmissions.createdAt)),
  ]);

  const items: ManagedItem[] = [];
  for (const submission of submissions) {
    if (submission.status === "approved") continue;
    items.push({
      kind: "bookSubmission",
      id: submission.id,
      title: submission.title,
      form: submission.form,
      subject: submission.subject,
      status: submission.status,
      live: false,
      archived: false,
      createdAt: submission.createdAt,
    });
  }
  for (const resource of resources) {
    items.push({
      kind: "resource",
      id: resource.id,
      title: resource.title,
      form: resource.form,
      subject: resource.subject,
      status: resource.status === "published" ? "published" : "archived",
      live: resource.status === "published",
      archived: resource.status !== "published",
      createdAt: resource.createdAt,
    });
  }
  for (const paper of paperRows) {
    items.push({
      kind: "paper",
      id: paper.id,
      title: paper.title,
      form: paper.form,
      subject: paper.subject,
      status: paper.status === "published" ? "published" : "archived",
      live: paper.status === "published",
      archived: paper.status !== "published",
      createdAt: paper.createdAt,
    });
  }
  for (const listing of listings) {
    items.push({
      kind: "listing",
      id: listing.id,
      title: listing.title,
      form: listing.form,
      subject: listing.subject,
      status: listing.status === "published" ? "published" : "archived",
      live: listing.status === "published",
      archived: listing.status !== "published",
      createdAt: listing.createdAt,
    });
  }
  return items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

async function requireOwned(userId: number, kind: ManagedKind, id: number) {
  const db = await dbOrThrow();
  if (kind === "resource") {
    const [row] = await db.select().from(educationalResources).where(eq(educationalResources.id, id)).limit(1);
    if (!row || row.uploaderUserId !== userId) throw new Error("That book is not on your publisher shelf.");
    return row;
  }
  if (kind === "paper") {
    const [row] = await db.select().from(papers).where(eq(papers.id, id)).limit(1);
    if (!row || row.uploaderUserId !== userId) throw new Error("That paper is not on your publisher shelf.");
    return row;
  }
  if (kind === "listing") {
    const [row] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id)).limit(1);
    if (!row || row.sellerUserId !== userId || row.status === "removed") throw new Error("That listing is not yours.");
    return row;
  }
  const [row] = await db.select().from(resourceSubmissions).where(eq(resourceSubmissions.id, id)).limit(1);
  if (!row || row.uploaderUserId !== userId) throw new Error("That submission is not yours.");
  return row;
}

export async function archiveManagedItem(userId: number, kind: ManagedKind, id: number) {
  const db = await dbOrThrow();
  if (kind === "bookSubmission") {
    const submission = await requireOwned(userId, kind, id) as typeof resourceSubmissions.$inferSelect;
    if (submission.status !== "approved") throw new Error("Only an approved book can be archived.");
    const live = await findLiveBook(userId, submission);
    if (!live) throw new Error("This book is no longer in the library.");
    return archiveManagedItem(userId, live.kind, live.kind === "listing" ? live.listing.id : live.resource.id);
  }
  await requireOwned(userId, kind, id);
  if (kind === "resource") await setResourceStatus(id, "draft");
  else if (kind === "paper") await setPaperStatus(id, "draft");
  else await db.update(marketplaceListings).set({ status: "unlisted" }).where(eq(marketplaceListings.id, id));
  return { ok: true as const, archived: true as const };
}

export async function restoreManagedItem(userId: number, kind: ManagedKind, id: number) {
  const db = await dbOrThrow();
  if (kind === "bookSubmission") throw new Error("Restore the live book from your shelf.");
  await requireOwned(userId, kind, id);
  if (kind === "resource") await setResourceStatus(id, "published");
  else if (kind === "paper") await setPaperStatus(id, "published");
  else await db.update(marketplaceListings).set({ status: "published" }).where(eq(marketplaceListings.id, id));
  return { ok: true as const, archived: false as const };
}

export async function deleteManagedItem(userId: number, kind: ManagedKind, id: number) {
  const db = await dbOrThrow();
  if (kind === "bookSubmission") {
    const submission = await requireOwned(userId, kind, id) as typeof resourceSubmissions.$inferSelect;
    if (submission.status === "approved") {
      const live = await findLiveBook(userId, submission);
      if (live) await deleteManagedItem(userId, live.kind, live.kind === "listing" ? live.listing.id : live.resource.id);
    }
    await db.delete(resourceSubmissions).where(eq(resourceSubmissions.id, id));
    if (submission.storageKey) await storageDelete(submission.storageKey).catch(() => undefined);
    return { ok: true as const, deleted: true as const };
  }
  const owned = await requireOwned(userId, kind, id);
  if (kind === "resource") {
    await deleteResourceRecord(id);
    await db.update(resourceSubmissions).set({ publishedResourceId: null }).where(and(eq(resourceSubmissions.uploaderUserId, userId), eq(resourceSubmissions.publishedResourceId, id)));
  } else if (kind === "paper") {
    await deletePaperRecord(id);
  } else {
    const listing = owned as typeof marketplaceListings.$inferSelect;
    if (listing.purchaseCount > 0) {
      await db.update(marketplaceListings).set({ status: "unlisted" }).where(eq(marketplaceListings.id, id));
      return { ok: true as const, deleted: false as const, archived: true as const, message: "Buyers keep access, so this sold book was archived instead of deleted." };
    }
    await db.update(marketplaceListings).set({ status: "removed" }).where(eq(marketplaceListings.id, id));
    await db.update(resourceSubmissions).set({ listingId: null }).where(and(eq(resourceSubmissions.uploaderUserId, userId), eq(resourceSubmissions.listingId, id)));
  }
  return { ok: true as const, deleted: true as const };
}
