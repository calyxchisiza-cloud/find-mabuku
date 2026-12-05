import "dotenv/config";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { and, eq, isNull, sql } from "drizzle-orm";

async function main() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is not available");
  const before = await db.select({ n: sql<number>`count(*)` }).from(educationalResources).where(and(eq(educationalResources.rightsStatus, "link_only"), isNull(educationalResources.storageKey), eq(educationalResources.status, "published")));
  await db.update(educationalResources).set({ status: "draft" }).where(and(eq(educationalResources.rightsStatus, "link_only"), isNull(educationalResources.storageKey), eq(educationalResources.status, "published")));
  console.log(`Unpublished ${before[0].n} source-only records (no hosted file).`);
  process.exit(0);
}

void main();
