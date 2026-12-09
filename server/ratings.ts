import { desc, eq, isNotNull, or, sql } from "drizzle-orm";
import { ratings, trackedDevices, users } from "../drizzle/schema.js";
import { getDb } from "./db.js";

const MESSAGE_LIMIT = 500;
const NAME_LIMIT = 60;

export type PublicRating = {
  id: number;
  stars: number;
  message: string | null;
  name: string;
  createdAt: Date;
};

export type RatingSummary = {
  count: number;
  average: number;
  distribution: Array<{ stars: number; count: number }>;
  recent: PublicRating[];
};

function publicName(displayName: string | null, hasAccount: boolean) {
  const clean = displayName?.trim();
  if (clean) return clean.slice(0, NAME_LIMIT);
  return hasAccount ? "Verified learner" : "Guest learner";
}

// Public-facing view: star totals plus the latest comments. Account emails and
// ids never leave the server; only an optional display name does.
export async function getRatingSummary(recentLimit = 12): Promise<RatingSummary> {
  const db = await getDb();
  if (!db) return { count: 0, average: 0, distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0 })), recent: [] };

  const [totals] = await db
    .select({ count: sql<number>`count(*)`, sum: sql<number>`coalesce(sum(${ratings.stars}), 0)` })
    .from(ratings);
  const count = Number(totals?.count ?? 0);
  const sum = Number(totals?.sum ?? 0);

  const buckets = await db
    .select({ stars: ratings.stars, total: sql<number>`count(*)` })
    .from(ratings)
    .groupBy(ratings.stars);
  const byStar = new Map(buckets.map((row) => [Number(row.stars), Number(row.total)]));

  const recentRows = await db
    .select({
      id: ratings.id,
      stars: ratings.stars,
      message: ratings.message,
      displayName: ratings.displayName,
      userId: ratings.userId,
      createdAt: ratings.createdAt,
    })
    .from(ratings)
    .where(isNotNull(ratings.message))
    .orderBy(desc(ratings.createdAt))
    .limit(Math.min(Math.max(recentLimit, 1), 50));

  return {
    count,
    average: count ? Math.round((sum / count) * 10) / 10 : 0,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: byStar.get(stars) ?? 0 })),
    recent: recentRows.map((row) => ({
      id: row.id,
      stars: Number(row.stars),
      message: row.message?.trim() ? row.message.trim() : null,
      name: publicName(row.displayName, row.userId != null),
      createdAt: row.createdAt,
    })),
  };
}

export type MyRating = {
  id: number;
  stars: number;
  message: string | null;
  displayName: string | null;
  createdAt: Date;
};

export async function getMyRating(input: { userId: number | null; deviceId: string }): Promise<MyRating | null> {
  const db = await getDb();
  if (!db) return null;
  const conditions = [];
  if (input.userId) conditions.push(eq(ratings.userId, input.userId));
  if (input.deviceId) conditions.push(eq(ratings.deviceId, input.deviceId));
  if (!conditions.length) return null;
  const [row] = await db
    .select({ id: ratings.id, stars: ratings.stars, message: ratings.message, displayName: ratings.displayName, createdAt: ratings.createdAt })
    .from(ratings)
    .where(or(...conditions))
    .limit(1);
  return row ? { ...row, stars: Number(row.stars) } : null;
}

export async function submitRating(input: {
  userId: number | null;
  deviceId: string;
  stars: number;
  message?: string | null;
  displayName?: string | null;
}) {
  const deviceId = input.deviceId.slice(0, 64);
  if (!deviceId) throw new Error("We could not identify this device. Refresh the page and try again.");
  const stars = Math.round(input.stars);
  if (stars < 1 || stars > 5) throw new Error("Choose a rating from 1 to 5 stars.");

  const db = await getDb();
  if (!db) throw new Error("Ratings are not available right now. Please try again later.");

  const existingConditions = [eq(ratings.deviceId, deviceId)];
  if (input.userId) existingConditions.push(eq(ratings.userId, input.userId));
  const [existing] = await db.select({ id: ratings.id }).from(ratings).where(or(...existingConditions)).limit(1);
  if (existing) throw new Error("This device or account has already rated Mabuku. Thank you!");

  const message = input.message?.trim().slice(0, MESSAGE_LIMIT) || null;
  const displayName = input.displayName?.trim().slice(0, NAME_LIMIT) || null;
  try {
    await db.insert(ratings).values({ userId: input.userId, deviceId, stars, message, displayName });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "ER_DUP_ENTRY") {
      throw new Error("This device or account has already rated Mabuku. Thank you!");
    }
    throw error;
  }
  return { ok: true } as const;
}

export type AdminRatingRow = {
  id: number;
  stars: number;
  message: string | null;
  displayName: string | null;
  deviceId: string;
  createdAt: Date;
  accountId: number | null;
  accountName: string | null;
  accountEmail: string | null;
  deviceLabel: string | null;
};

export async function listRatingsForAdmin(limit = 300) {
  const db = await getDb();
  if (!db) return { summary: await getRatingSummary(), items: [] as AdminRatingRow[], accounts: 0, guests: 0 };
  const rows = await db
    .select({
      id: ratings.id,
      stars: ratings.stars,
      message: ratings.message,
      displayName: ratings.displayName,
      deviceId: ratings.deviceId,
      createdAt: ratings.createdAt,
      accountId: users.id,
      accountName: users.name,
      accountEmail: users.email,
      deviceLabel: trackedDevices.label,
    })
    .from(ratings)
    .leftJoin(users, eq(users.id, ratings.userId))
    .leftJoin(trackedDevices, eq(trackedDevices.deviceId, ratings.deviceId))
    .orderBy(desc(ratings.createdAt))
    .limit(Math.min(Math.max(limit, 1), 500));
  const [identity] = await db.select({ accounts: sql<number>`count(${ratings.userId})` }).from(ratings);
  const summary = await getRatingSummary();
  const accounts = Number(identity?.accounts ?? 0);
  return {
    summary,
    items: rows.map((row) => ({ ...row, stars: Number(row.stars) })) as AdminRatingRow[],
    accounts,
    guests: Math.max(0, summary.count - accounts),
  };
}

export async function removeRating(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(ratings).where(eq(ratings.id, id));
  return { ok: true } as const;
}
