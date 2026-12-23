import "dotenv/config";
import { and, eq, isNotNull, isNull, like } from "drizzle-orm";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";

// OpenStax NonCommercial titles cannot be hosted next to advertising, but a
// catalogue card that sends readers to openstax.org is fine. This publishes
// the source-linked OpenStax drafts so students can find them by search.
const dryRun = process.argv.includes("--dry-run");
const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");

const where = and(
  eq(educationalResources.status, "draft"),
  eq(educationalResources.rightsStatus, "link_only"),
  isNull(educationalResources.storageKey),
  isNotNull(educationalResources.sourceUrl),
  like(educationalResources.sourceUrl, "https://openstax.org/%"),
);
const rows = await db.select({ id: educationalResources.id, title: educationalResources.title, subject: educationalResources.subject }).from(educationalResources).where(where);
for (const row of rows) console.log(`${dryRun ? "WOULD PUBLISH" : "PUBLISH"}  ${row.title} (${row.subject})`);
if (!dryRun && rows.length) await db.update(educationalResources).set({ status: "published" }).where(where);
console.log(`\n${dryRun ? "Dry run:" : "Published"} ${rows.length} OpenStax source-linked titles.`);
process.exit(0);
