import { and, desc, eq, inArray, or } from "drizzle-orm";
import { bookComments, educationalResources, papers, users } from "../drizzle/schema.js";
import { publicAvatarUrl } from "./avatars.js";
import { getDb } from "./db.js";

const MESSAGE_LIMIT = 800;
const NAME_LIMIT = 60;

function publicName(displayName: string | null, accountName: string | null, hasAccount: boolean) {
  const chosen = displayName?.trim() || accountName?.trim();
  if (chosen) return chosen.slice(0, NAME_LIMIT);
  return hasAccount ? "Mabuku learner" : "Guest learner";
}

export async function listBookComments(itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: bookComments.id,
      message: bookComments.message,
      displayName: bookComments.displayName,
      userId: bookComments.userId,
      createdAt: bookComments.createdAt,
      accountName: users.name,
      avatarKey: users.avatarKey,
    })
    .from(bookComments)
    .leftJoin(users, eq(users.id, bookComments.userId))
    .where(and(eq(bookComments.itemType, itemType), eq(bookComments.itemId, itemId)))
    .orderBy(desc(bookComments.createdAt))
    .limit(80);
  return rows.map((row) => ({
    id: row.id,
    message: row.message,
    name: publicName(row.displayName, row.accountName, row.userId != null),
    avatarUrl: publicAvatarUrl(row.avatarKey),
    createdAt: row.createdAt,
  }));
}

export async function addBookComment(input: {
  itemType: "paper" | "resource";
  itemId: number;
  userId: number | null;
  deviceId: string | null;
  displayName?: string | null;
  message: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const message = input.message.trim().slice(0, MESSAGE_LIMIT);
  if (message.length < 3) throw new Error("Write a short comment about this book.");
  if (input.itemType === "paper") {
    const [row] = await db.select({ id: papers.id }).from(papers).where(and(eq(papers.id, input.itemId), eq(papers.status, "published"))).limit(1);
    if (!row) throw new Error("This book is not on the shelf.");
  } else {
    const [row] = await db.select({ id: educationalResources.id }).from(educationalResources).where(and(eq(educationalResources.id, input.itemId), eq(educationalResources.status, "published"))).limit(1);
    if (!row) throw new Error("This book is not on the shelf.");
  }
  const result = await db.insert(bookComments).values({
    itemType: input.itemType,
    itemId: input.itemId,
    userId: input.userId,
    deviceId: input.deviceId?.slice(0, 64) || null,
    displayName: input.displayName?.trim().slice(0, NAME_LIMIT) || null,
    message,
  });
  return { id: Number(result[0].insertId) };
}

export async function listCommentsForItems(paperIds: number[], resourceIds: number[], titles: Map<string, string>, limit = 40) {
  const db = await getDb();
  if (!db) return [];
  const papersSafe = paperIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, 250);
  const resourcesSafe = resourceIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, 250);
  if (!papersSafe.length && !resourcesSafe.length) return [];

  const paperClause = papersSafe.length ? and(eq(bookComments.itemType, "paper"), inArray(bookComments.itemId, papersSafe)) : undefined;
  const resourceClause = resourcesSafe.length ? and(eq(bookComments.itemType, "resource"), inArray(bookComments.itemId, resourcesSafe)) : undefined;
  const where = paperClause && resourceClause ? or(paperClause, resourceClause) : paperClause ?? resourceClause;

  const rows = await db
    .select({
      id: bookComments.id,
      itemType: bookComments.itemType,
      itemId: bookComments.itemId,
      message: bookComments.message,
      displayName: bookComments.displayName,
      userId: bookComments.userId,
      createdAt: bookComments.createdAt,
      accountName: users.name,
      avatarKey: users.avatarKey,
    })
    .from(bookComments)
    .leftJoin(users, eq(users.id, bookComments.userId))
    .where(where)
    .orderBy(desc(bookComments.createdAt))
    .limit(Math.min(Math.max(limit, 1), 80));

  return rows.map((row) => ({
    id: row.id,
    itemType: row.itemType,
    itemId: row.itemId,
    itemTitle: titles.get(`${row.itemType}:${row.itemId}`) ?? "Book",
    message: row.message,
    name: publicName(row.displayName, row.accountName, row.userId != null),
    avatarUrl: publicAvatarUrl(row.avatarKey),
    createdAt: row.createdAt,
  }));
}

export async function listPublisherComments(userId: number, limit = 40) {
  const db = await getDb();
  if (!db) return [];
  const [paperRows, resourceRows] = await Promise.all([
    db.select({ id: papers.id, title: papers.title }).from(papers).where(and(eq(papers.uploaderUserId, userId), eq(papers.status, "published"))),
    db.select({ id: educationalResources.id, title: educationalResources.title }).from(educationalResources).where(and(eq(educationalResources.uploaderUserId, userId), eq(educationalResources.status, "published"))),
  ]);
  const titles = new Map<string, string>();
  for (const row of paperRows) titles.set(`paper:${row.id}`, row.title);
  for (const row of resourceRows) titles.set(`resource:${row.id}`, row.title);
  return listCommentsForItems(paperRows.map((row) => row.id), resourceRows.map((row) => row.id), titles, limit);
}
