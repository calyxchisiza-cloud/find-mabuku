// Corrects form labels that were blanket-tagged "Forms 1–4".
// Evidence for each change is noted alongside the row.
import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";

const fixes = [
  // PDF p1: "2025 Junior Certificate Examination Chief Examiner's Report"
  { id: 30027, title: "Chief Examiner's Report 2025", form: "Forms 1–2" },
  // PDF p1: "Malawi School Certificate of Education Mock Examination" (MSCE)
  { id: 30090, title: "Mock Past Paper 2025", form: "Forms 3–4" },
  // PDF p1: "intended for senior students... MSCE Level"
  { id: 30091, title: "Noel Making", form: "Forms 3–4" },
  // PDF text: "MSCE literature and language (Macbeth)"
  { id: 30096, title: "Pamphlet for Macbeth", form: "Forms 3–4" },
  // Original upload description: "Notes for agriculture by Kayembe form 3"
  { id: 30052, title: "Notes for Agriculture by Kayembe", form: "Form 3" },
  // Original upload description: "mathhs by motto — 3 and 4 notes"
  { id: 30059, title: "Mathematics by Motto", form: "Forms 3–4" },
];

const apply = process.argv.includes("--apply");
const db = await getDb();
if (!db) throw new Error("Database is not available");

for (const fix of fixes) {
  const rows = await db
    .select({ id: educationalResources.id, title: educationalResources.title, form: educationalResources.form })
    .from(educationalResources)
    .where(eq(educationalResources.id, fix.id))
    .limit(1);
  const row = rows[0];
  if (!row) {
    console.log(`[missing] ${fix.id} ${fix.title}`);
    continue;
  }
  if (row.title !== fix.title) {
    console.log(`[skip] ${fix.id} title mismatch: DB "${row.title}" vs expected "${fix.title}"`);
    continue;
  }
  if (!/1\s*[–-]\s*4/.test(row.form)) {
    console.log(`[skip] ${fix.id} ${row.title}: form already "${row.form}"`);
    continue;
  }
  if (!apply) {
    console.log(`[plan] ${fix.id} ${row.title}: "${row.form}" -> "${fix.form}"`);
    continue;
  }
  await db.update(educationalResources).set({ form: fix.form }).where(and(eq(educationalResources.id, fix.id), eq(educationalResources.title, fix.title)));
  console.log(`[done] ${fix.id} ${row.title}: "${row.form}" -> "${fix.form}"`);
}

process.exit(0);
