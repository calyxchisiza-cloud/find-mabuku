import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDb } from "../server/db";
import { papers } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

type Plan = {
  file: string;
  title: string;
  qualification: string;
  form: string;
};

// 2023 end-of-term Computer Studies papers, converted from Word to PDF with
// mammoth + headless Chrome (see imports/past-papers-src).
const PLANS: Plan[] = [
  { file: "f1.pdf", title: "2023 St Andrews Form 1 End of Term 1 — Computer Studies", qualification: "JCE", form: "Form 1" },
  { file: "f2.pdf", title: "2023 St Andrews Form 2 End of Term 1 — Computer Studies", qualification: "JCE", form: "Form 2" },
  { file: "f3.pdf", title: "2023 St Andrews Form 3 End of Term 1 — Computer Studies", qualification: "MSCE", form: "Form 3" },
  { file: "f4.pdf", title: "2023 St Andrews Form 4 End of Term 1 — Computer Studies", qualification: "MSCE", form: "Form 4" },
];

const SRC_DIR = path.resolve(process.cwd(), "imports/past-papers-src");

const db = await getDb();
if (!db) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const existing = await db.select({ title: papers.title }).from(papers);
const titles = new Set(existing.map((row) => row.title));

let imported = 0;
let skipped = 0;

for (const plan of PLANS) {
  if (titles.has(plan.title)) {
    console.log(`SKIP  ${plan.title} — already in papers`);
    skipped += 1;
    continue;
  }

  const file = await readFile(path.join(SRC_DIR, plan.file));
  const slug = plan.file.replace(/\.pdf$/, "");
  const stored = await storagePutPublic(`papers/converted/2023-st-andrews-${slug}.pdf`, file, "application/pdf");

  await db.insert(papers).values({
    title: plan.title,
    qualification: plan.qualification,
    form: plan.form,
    subject: "Computer Studies",
    year: 2023,
    paperType: "question_paper",
    description: `St Andrews CCAP Mission Secondary School ${plan.form} end-of-term one Computer Studies examination, 2023. Converted from the school's Word document.`,
    sourceUrl: null,
    sourceLabel: "St Andrews CCAP Mission Secondary School (local archive)",
    storageKey: stored.key,
    rightsStatus: "user_owned",
    status: "published",
    pageCount: null,
    uploaderUserId: null,
  });
  titles.add(plan.title);
  imported += 1;
  console.log(`OK    ${plan.title} -> ${stored.key}`);
}

console.log(`\nImported ${imported}, skipped ${skipped}.`);
process.exit(0);
