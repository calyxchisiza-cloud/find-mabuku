import "dotenv/config";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { programmes, programmeForItem, programmesForFaculty } from "../client/src/components/library/programmes";

const db = await getDb();
if (!db) throw new Error("no db");

const rows = await db
  .select({ title: educationalResources.title, subject: educationalResources.subject, qualification: educationalResources.qualification, form: educationalResources.form })
  .from(educationalResources)
  .where(and(eq(educationalResources.status, "published"), isNotNull(educationalResources.storageKey)));

const counts = new Map<string, number>();
for (const row of rows) {
  const id = programmeForItem({ subject: row.subject, qualification: row.qualification, form: row.form });
  counts.set(id, (counts.get(id) ?? 0) + 1);
}

const primary = programmes.filter((p) => !p.secondary);
const empty = primary.filter((p) => !counts.get(p.id));
console.log(`hosted published resources: ${rows.length}`);
console.log(`programmes: ${primary.length}, with books: ${primary.length - empty.length}, empty: ${empty.length}`);
console.log(`empty: ${empty.map((p) => p.label).join(" | ")}`);
for (const f of [...new Set(primary.map((p) => p.faculty))]) {
  const list = programmesForFaculty(f).filter((p) => !p.secondary);
  const filled = list.filter((p) => counts.get(p.id)).length;
  console.log(`${f}: ${filled}/${list.length}`);
}
console.log(`crop-science=${counts.get("crop-science")} optometry=${counts.get("optometry")}`);
process.exit(0);
