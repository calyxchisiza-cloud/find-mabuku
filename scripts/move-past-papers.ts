import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { educationalResources, papers } from "../drizzle/schema";

type Move = {
  title: string;
  qualification: string;
  form: string;
  subject: string;
  year: number | null;
  paperType: "question_paper" | "answer_key" | "marking_scheme" | "mock_paper" | "study_notes";
};

// Resource rows that are really exam papers, moved into the papers catalog so
// they appear under "Past papers" instead of being counted as books.
const MOVES: Move[] = [
  {
    title: "Form 1 Computer Studies Question Paper",
    qualification: "JCE",
    form: "Form 1",
    subject: "Computer Studies",
    year: null,
    paperType: "question_paper",
  },
  {
    title: "Form 3 Computer Studies End of Term I Paper",
    qualification: "MSCE",
    form: "Form 3",
    subject: "Computer Studies",
    year: null,
    paperType: "question_paper",
  },
  {
    title: "2023 Maranatha Mock Mathematics Paper 1",
    qualification: "MSCE",
    form: "Form 4",
    subject: "Mathematics",
    year: 2023,
    paperType: "mock_paper",
  },
  {
    title: "MANEB Mathematics Questions",
    qualification: "MSCE",
    form: "Form 4",
    subject: "Mathematics",
    year: null,
    paperType: "question_paper",
  },
  {
    title: "Mathematics Questions and Model Answers",
    qualification: "MSCE & JCE",
    form: "Forms 1–4",
    subject: "Mathematics",
    year: null,
    paperType: "answer_key",
  },
];

const db = await getDb();
if (!db) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const existingPapers = await db.select({ title: papers.title }).from(papers);
const paperTitles = new Set(existingPapers.map((row) => row.title));

let moved = 0;
let skipped = 0;

for (const move of MOVES) {
  if (paperTitles.has(move.title)) {
    console.log(`SKIP  ${move.title} — already a paper`);
    skipped += 1;
    continue;
  }

  const rows = await db.select().from(educationalResources).where(eq(educationalResources.title, move.title)).limit(1);
  const resource = rows[0];
  if (!resource) {
    console.log(`SKIP  ${move.title} — no matching resource`);
    skipped += 1;
    continue;
  }

  await db.insert(papers).values({
    title: resource.title,
    qualification: move.qualification,
    form: move.form,
    subject: move.subject,
    year: move.year,
    paperType: move.paperType,
    description: resource.description,
    sourceUrl: resource.sourceUrl,
    sourceLabel: resource.sourceLabel,
    storageKey: resource.storageKey,
    rightsStatus: resource.rightsStatus,
    status: "published",
    pageCount: null,
    uploaderUserId: resource.uploaderUserId,
  });
  await db.delete(educationalResources).where(eq(educationalResources.id, resource.id));
  paperTitles.add(move.title);
  moved += 1;
  console.log(`MOVED ${move.title} -> paper #${move.paperType}`);
}

console.log(`\nMoved ${moved}, skipped ${skipped}.`);
process.exit(0);
