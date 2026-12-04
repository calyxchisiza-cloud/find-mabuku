import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

type ResourceType =
  | "textbook"
  | "workbook"
  | "revision_guide"
  | "teacher_guide"
  | "dictionary"
  | "syllabus"
  | "course_material"
  | "other";

type RightsStatus = "permission_cleared" | "user_owned" | "public_domain";

interface Plan {
  title: string;
  resourceType: ResourceType;
  form: string;
  subject: string;
  year: number | null;
  publisher: string | null;
  description: string;
  sourceLabel: string;
}

const IMPORTS_DIR = path.resolve(process.cwd(), "imports");
const MAX_BYTES = 60 * 1024 * 1024;
const CLEARED_RIGHTS: RightsStatus[] = ["permission_cleared", "user_owned", "public_domain"];

const rightsStatus = (process.env.IMPORT_RIGHTS_STATUS ?? "user_owned") as RightsStatus;
if (!CLEARED_RIGHTS.includes(rightsStatus)) {
  throw new Error(
    `IMPORT_RIGHTS_STATUS must be one of ${CLEARED_RIGHTS.join(", ")} so imported files can appear in the public library.`,
  );
}

const SMALL_WORDS = new Set(["and", "of", "the", "for", "a", "an", "in", "to", "on", "with"]);
const SUBJECT_ALIASES: Record<string, string> = {
  BK: "Bible Knowledge",
  CHEMIISTRY: "Chemistry",
  LIFESKILLS: "Life Skills",
};

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function subjectFromStem(stem: string): string {
  const raw = stem.replace(/\s*\(.*?\)\s*/g, " ").replace(/[_-]+/g, " ").trim().toUpperCase();
  return SUBJECT_ALIASES[raw] ?? titleCase(raw);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function chiefExaminerPlan(relPath: string, examName: "MSCE" | "JCE", form: string): Plan {
  const subject = subjectFromStem(path.basename(relPath, ".pdf"));
  return {
    title: `${examName} 2026 Chief Examiner's Report — ${subject}`,
    resourceType: "revision_guide",
    form,
    subject,
    year: 2026,
    publisher: "MANEB",
    description: `Chief examiners' report for the 2026 ${examName} ${subject} examination. Explains how examiners assessed candidates and where marks were commonly lost.`,
    sourceLabel: "2026 chief examiners' report (local archive)",
  };
}

const STANDALONE_PLANS: Record<string, Plan> = {
  "EXAM_SYLLABUS.pdf": {
    title: "Malawi Secondary School Examination Syllabus",
    resourceType: "syllabus",
    form: "Forms 1–4",
    subject: "Examination syllabus",
    year: null,
    publisher: "MANEB",
    description: "Examination syllabus covering the secondary school assessment scope for Forms 1–4.",
    sourceLabel: "Examination syllabus (local archive)",
  },
  "F1-computer studies QUESTION PAPER.pdf": {
    title: "Form 1 Computer Studies Question Paper",
    resourceType: "course_material",
    form: "Form 1",
    subject: "Computer Studies",
    year: null,
    publisher: null,
    description: "Form 1 Computer Studies question paper from the local archive. Use it for practice and revision.",
    sourceLabel: "Form 1 question paper (local archive)",
  },
  "FORM 3 END OF TERM I COMPUTER.pdf": {
    title: "Form 3 Computer Studies End of Term I Paper",
    resourceType: "course_material",
    form: "Form 3",
    subject: "Computer Studies",
    year: null,
    publisher: null,
    description: "Form 3 Computer Studies end of Term I paper from the local archive. Use it for practice and revision.",
    sourceLabel: "Form 3 end of term paper (local archive)",
  },
  "Malawi Form 2 Student Guide Excel.pdf": {
    title: "Malawi Form 2 Student Guide — Excel",
    resourceType: "textbook",
    form: "Form 2",
    subject: "Computer Studies",
    year: null,
    publisher: null,
    description: "Form 2 student guide covering spreadsheet (Excel) work from the local archive.",
    sourceLabel: "Form 2 student guide (local archive)",
  },
  "Pamphlet for computer F2.pdf": {
    title: "Form 2 Computer Studies Pamphlet",
    resourceType: "course_material",
    form: "Form 2",
    subject: "Computer Studies",
    year: null,
    publisher: "Charles Chidule",
    description: "Complete Form 2 Computer Studies pamphlet from the local archive.",
    sourceLabel: "Form 2 computer studies pamphlet (local archive)",
  },
};

const NEW_BOOK_PLANS: Record<string, Plan> = {
  "Agriculture Excel book 3.pdf": {
    title: "Agriculture Form 3 — Excel Book 3",
    resourceType: "textbook",
    form: "Form 3",
    subject: "Agriculture",
    year: null,
    publisher: null,
    description: "Form 3 Agriculture textbook from the local archive, covering the Form 3 Agriculture syllabus.",
    sourceLabel: "Form 3 Agriculture textbook (local archive)",
  },
  "agriculture form 3 kayembe.pdf": {
    title: "Agriculture Form 3 — Kayembe",
    resourceType: "textbook",
    form: "Form 3",
    subject: "Agriculture",
    year: null,
    publisher: null,
    description: "Form 3 Agriculture book from the local archive.",
    sourceLabel: "Form 3 Agriculture book (local archive)",
  },
  "CHICHEWA_GALAMALA.pdf": {
    title: "Chichewa Galamala",
    resourceType: "revision_guide",
    form: "Forms 1–4",
    subject: "Chichewa",
    year: null,
    publisher: null,
    description: "Chichewa grammar guide from the local archive, useful for language revision across forms.",
    sourceLabel: "Chichewa grammar guide (local archive)",
  },
  "English Literature JCE Notes.pdf": {
    title: "JCE English Literature Notes",
    resourceType: "revision_guide",
    form: "Form 2",
    subject: "English",
    year: null,
    publisher: null,
    description: "JCE English Literature revision notes from the local archive.",
    sourceLabel: "JCE English Literature notes (local archive)",
  },
  "MATHEMATICS_QUESTIONS_AND_MODEL_ANSWERS.pdf": {
    title: "Mathematics Questions and Model Answers",
    resourceType: "course_material",
    form: "Forms 1–4",
    subject: "Mathematics",
    year: null,
    publisher: null,
    description: "Mathematics practice questions with model answers from the local archive.",
    sourceLabel: "Mathematics questions and answers (local archive)",
  },
  "MATHS MANEB QUESTIONS.pdf": {
    title: "MANEB Mathematics Questions",
    resourceType: "course_material",
    form: "Form 4",
    subject: "Mathematics",
    year: null,
    publisher: "MANEB",
    description: "MANEB Mathematics examination questions from the local archive, for exam practice.",
    sourceLabel: "MANEB Mathematics questions (local archive)",
  },
  "MSCE GEOGRAPHY FORM 3.pdf": {
    title: "MSCE Geography Form 3",
    resourceType: "course_material",
    form: "Form 3",
    subject: "Geography",
    year: null,
    publisher: null,
    description: "MSCE Geography material for Form 3 from the local archive.",
    sourceLabel: "MSCE Geography Form 3 (local archive)",
  },
  "MSCE GEOGRAPHY FORM 4.pdf": {
    title: "MSCE Geography Form 4",
    resourceType: "course_material",
    form: "Form 4",
    subject: "Geography",
    year: null,
    publisher: null,
    description: "MSCE Geography material for Form 4 from the local archive.",
    sourceLabel: "MSCE Geography Form 4 (local archive)",
  },
  "PHYSICAL_&_HUMAN_GEOGRAPHY.pdf": {
    title: "Physical and Human Geography",
    resourceType: "revision_guide",
    form: "Forms 3–4",
    subject: "Geography",
    year: null,
    publisher: null,
    description: "Physical and human geography revision guide from the local archive.",
    sourceLabel: "Geography revision guide (local archive)",
  },
  "human geography notes(new sylabus).pdf": {
    title: "Human Geography Notes (New Syllabus)",
    resourceType: "revision_guide",
    form: "Forms 3–4",
    subject: "Geography",
    year: null,
    publisher: null,
    description: "Human geography notes aligned to the new syllabus, from the local archive.",
    sourceLabel: "Human geography notes (local archive)",
  },
  "2023_MARANATHA_MOCK__MATHS_P1.pdf": {
    title: "2023 Maranatha Mock Mathematics Paper 1",
    resourceType: "course_material",
    form: "Form 4",
    subject: "Mathematics",
    year: 2023,
    publisher: null,
    description: "2023 Maranatha mock Mathematics Paper 1 from the local archive.",
    sourceLabel: "2023 mock Mathematics paper (local archive)",
  },
};

function classify(relPath: string): Plan | null {
  const normalized = relPath.split(path.sep).join("/");
  if (normalized.startsWith("msce-2026-chief-examiners/")) {
    return chiefExaminerPlan(relPath, "MSCE", "Form 4");
  }
  if (normalized.startsWith("jce-2026-chief-examiners/")) {
    return chiefExaminerPlan(relPath, "JCE", "Form 2");
  }
  if (normalized.startsWith("secondary-standalone/")) {
    return STANDALONE_PLANS[path.basename(relPath)] ?? null;
  }
  if (normalized.startsWith("new-books/")) {
    return NEW_BOOK_PLANS[path.basename(relPath)] ?? null;
  }
  return null;
}

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".pdf")) files.push(full);
  }
  return files;
}

const db = await getDb();
const dryRun = process.env.IMPORT_DRY_RUN === "true";

if (dryRun && !db) console.warn("Dry run: no database connection, duplicate titles will not be detected.");

if (!dryRun) {
  if (!db) {
    console.error("DATABASE_URL is not set. Copy .env.example to .env and fill in the platform values, then rerun.");
    process.exit(1);
  }
}

const existing = db
  ? await db.select({ title: educationalResources.title }).from(educationalResources)
  : [];
const existingTitles = new Set(existing.map((row) => row.title));

const files = await walk(IMPORTS_DIR);
console.log(`Found ${files.length} PDF file(s) under ${IMPORTS_DIR}`);

let imported = 0;
let skipped = 0;
let failed = 0;

for (const fullPath of files) {
  const relPath = path.relative(IMPORTS_DIR, fullPath);
  const plan = classify(relPath);

  if (!plan) {
    console.warn(`SKIP  ${relPath} — no classification rule`);
    skipped += 1;
    continue;
  }
  if (existingTitles.has(plan.title)) {
    console.log(`SKIP  ${plan.title} — already in library`);
    skipped += 1;
    continue;
  }
  if (dryRun) {
    imported += 1;
    console.log(`PLAN  ${plan.title} [${plan.resourceType} · ${plan.form} · ${plan.subject}]`);
    continue;
  }

  try {
    const file = await readFile(fullPath);
    if (file.length > MAX_BYTES) {
      throw new Error(`File is ${(file.length / 1024 / 1024).toFixed(1)} MB, above the 60 MB import limit`);
    }

    const key = `resources/${slugify(path.dirname(relPath))}/${slugify(path.basename(relPath, ".pdf"))}.pdf`;
    const stored = await storagePutPublic(key, file, "application/pdf");
    await createEducationalResource({
      title: plan.title,
      resourceType: plan.resourceType,
      curriculum: "Malawi curriculum",
      qualification: "Secondary school",
      form: plan.form,
      subject: plan.subject,
      publisher: plan.publisher,
      year: plan.year,
      description: plan.description,
      sourceUrl: null,
      sourceLabel: plan.sourceLabel,
      storageKey: stored.key,
      rightsStatus,
      status: "published",
      uploaderUserId: null,
    });
    existingTitles.add(plan.title);
    imported += 1;
    console.log(`OK    ${plan.title} -> ${stored.key}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${relPath} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (dryRun) {
  console.log(`\nDry run: ${imported} file(s) ready to import, ${skipped} skipped.`);
} else {
  console.log(`\nImported ${imported}, skipped ${skipped}, failed ${failed}. Rights status: ${rightsStatus}.`);
  if (rightsStatus === "user_owned") {
    console.log("Imported as user-owned files. Confirm you have the right to distribute them publicly.");
  }
}
process.exit(failed > 0 ? 1 : 0);
