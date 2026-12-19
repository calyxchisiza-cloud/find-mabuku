import { and, eq, sql } from "drizzle-orm";
import { bookRatings, educationalResources, papers } from "../drizzle/schema.js";
import { getDb } from "./db.js";

async function assertPublishedItem(itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (itemType === "paper") {
    const [row] = await db.select({ id: papers.id }).from(papers).where(and(eq(papers.id, itemId), eq(papers.status, "published"))).limit(1);
    if (!row) throw new Error("This book is not on the shelf.");
    return;
  }
  const [row] = await db.select({ id: educationalResources.id }).from(educationalResources).where(and(eq(educationalResources.id, itemId), eq(educationalResources.status, "published"))).limit(1);
  if (!row) throw new Error("This book is not on the shelf.");
}

export async function getBookRatingSummary(itemType: "paper" | "resource", itemId: number) {
  const db = await getDb();
  if (!db) return { count: 0, average: 0 };
  const [row] = await db
    .select({ count: sql<number>`count(*)`, sum: sql<number>`coalesce(sum(${bookRatings.stars}), 0)` })
    .from(bookRatings)
    .where(and(eq(bookRatings.itemType, itemType), eq(bookRatings.itemId, itemId)));
  const count = Number(row?.count ?? 0);
  const sum = Number(row?.sum ?? 0);
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0 };
}

export async function getMyBookRating(input: { itemType: "paper" | "resource"; itemId: number; userId: number | null; deviceId: string | null }) {
  const db = await getDb();
  if (!db) return null;
  if (input.userId) {
    const [row] = await db.select({ stars: bookRatings.stars }).from(bookRatings).where(and(eq(bookRatings.itemType, input.itemType), eq(bookRatings.itemId, input.itemId), eq(bookRatings.userId, input.userId))).limit(1);
    if (row) return row;
  }
  if (!input.deviceId) return null;
  const [row] = await db.select({ stars: bookRatings.stars }).from(bookRatings).where(and(eq(bookRatings.itemType, input.itemType), eq(bookRatings.itemId, input.itemId), eq(bookRatings.deviceId, input.deviceId))).limit(1);
  return row ?? null;
}

export async function submitBookRating(input: {
  itemType: "paper" | "resource";
  itemId: number;
  userId: number | null;
  deviceId: string | null;
  stars: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (!input.deviceId) throw new Error("This browser could not be identified. Refresh and try again.");
  if (input.stars < 1 || input.stars > 5) throw new Error("Choose a rating from 1 to 5 stars.");
  await assertPublishedItem(input.itemType, input.itemId);

  const existing = await getMyBookRating(input);
  if (existing) {
    if (input.userId) {
      await db.update(bookRatings).set({ stars: input.stars, deviceId: input.deviceId }).where(and(eq(bookRatings.itemType, input.itemType), eq(bookRatings.itemId, input.itemId), eq(bookRatings.userId, input.userId)));
    } else {
      await db.update(bookRatings).set({ stars: input.stars }).where(and(eq(bookRatings.itemType, input.itemType), eq(bookRatings.itemId, input.itemId), eq(bookRatings.deviceId, input.deviceId)));
    }
  } else {
    await db.insert(bookRatings).values({
      itemType: input.itemType,
      itemId: input.itemId,
      userId: input.userId,
      deviceId: input.deviceId.slice(0, 64),
      stars: input.stars,
    });
  }
  return getBookRatingSummary(input.itemType, input.itemId);
}
