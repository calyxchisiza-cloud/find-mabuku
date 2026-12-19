import { and, eq, inArray, sql } from "drizzle-orm";
import { educationalResources, papers, users } from "../drizzle/schema.js";
import { publicAvatarUrl } from "./avatars.js";
import { getDb } from "./db.js";

/** House distributors. Future admin/AI catalogue uploads rotate among these accounts. */
export const BOOK_DISTRIBUTOR_EMAILS = [
  "guala7031@gmail.com",
  "cvlyx@proton.me",
  "chisizah180@gmail.com",
] as const;

export const PAPER_DISTRIBUTOR_EMAILS = [
  "zonse1260@gmail.com",
  "guala7031@gmail.com",
] as const;

export const ALL_DISTRIBUTOR_EMAILS = Array.from(new Set([...BOOK_DISTRIBUTOR_EMAILS, ...PAPER_DISTRIBUTOR_EMAILS]));

type Kind = "book" | "paper";

async function distributorIds(kind: Kind) {
  const db = await getDb();
  if (!db) return [] as Array<{ id: number; email: string | null; name: string | null }>;
  const emails = kind === "paper" ? [...PAPER_DISTRIBUTOR_EMAILS] : [...BOOK_DISTRIBUTOR_EMAILS];
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(inArray(users.email, emails));
  const byEmail = new Map(rows.map((row) => [(row.email ?? "").toLowerCase(), row]));
  return emails.map((email) => byEmail.get(email)).filter((row): row is NonNullable<typeof row> => Boolean(row));
}

/** Pick the house distributor with the fewest published items of this kind. */
export async function nextCatalogDistributor(kind: Kind): Promise<number | null> {
  const db = await getDb();
  const people = await distributorIds(kind);
  if (!db || people.length === 0) return people[0]?.id ?? null;
  const ids = people.map((person) => person.id);
  const counts = new Map(ids.map((id) => [id, 0]));
  if (kind === "paper") {
    const rows = await db
      .select({ userId: papers.uploaderUserId, n: sql<number>`count(*)` })
      .from(papers)
      .where(and(eq(papers.status, "published"), inArray(papers.uploaderUserId, ids)))
      .groupBy(papers.uploaderUserId);
    for (const row of rows) if (row.userId) counts.set(row.userId, Number(row.n) || 0);
  } else {
    const rows = await db
      .select({ userId: educationalResources.uploaderUserId, n: sql<number>`count(*)` })
      .from(educationalResources)
      .where(and(eq(educationalResources.status, "published"), inArray(educationalResources.uploaderUserId, ids)))
      .groupBy(educationalResources.uploaderUserId);
    for (const row of rows) if (row.userId) counts.set(row.userId, Number(row.n) || 0);
  }
  return [...people].sort((a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) || a.id - b.id)[0]?.id ?? null;
}

export async function attachUploaderNames<T extends { uploaderUserId?: number | null }>(rows: T[]) {
  const db = await getDb();
  const ids = Array.from(new Set(rows.map((row) => row.uploaderUserId).filter((id): id is number => Number.isInteger(id) && Number(id) > 0)));
  const names = new Map<number, string>();
  const avatars = new Map<number, string | null>();
  if (db && ids.length) {
    const people = await db.select({ id: users.id, name: users.name, avatarKey: users.avatarKey }).from(users).where(inArray(users.id, ids));
    for (const person of people) {
      const label = person.name?.trim();
      if (label) names.set(person.id, label);
      avatars.set(person.id, publicAvatarUrl(person.avatarKey));
    }
  }
  return rows.map((row) => ({
    ...row,
    uploaderName: row.uploaderUserId ? names.get(row.uploaderUserId) ?? null : null,
    uploaderAvatarUrl: row.uploaderUserId ? avatars.get(row.uploaderUserId) ?? null : null,
  }));
}

export async function getPublicPublisher(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const [person] = await db
    .select({ id: users.id, name: users.name, avatarKey: users.avatarKey, bio: users.bio, disabled: users.disabled })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!person || person.disabled) return null;
  return {
    id: person.id,
    name: person.name?.trim() || "Mabuku publisher",
    avatarUrl: publicAvatarUrl(person.avatarKey),
    bio: person.bio?.trim() || null,
  };
}
