import "dotenv/config";
import { readFile } from "node:fs/promises";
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

type Book = {
  file: string;
  title: string;
  resourceType: ResourceType;
  form: string;
  subject: string;
  publisher: string | null;
  year: number | null;
  description: string;
};

const IMPORTS_DIR = path.resolve(process.cwd(), "imports/malawi-primary-books");
const MAX_BYTES = 60 * 1024 * 1024;
const CLEARED_RIGHTS: RightsStatus[] = ["permission_cleared", "user_owned", "public_domain"];

const rightsStatus = (process.env.IMPORT_RIGHTS_STATUS ?? "user_owned") as RightsStatus;
if (!CLEARED_RIGHTS.includes(rightsStatus)) {
  throw new Error(
    `IMPORT_RIGHTS_STATUS must be one of ${CLEARED_RIGHTS.join(", ")} so imported files can appear in the public library.`,
  );
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

const books: Book[] = [
  { file: "01_SOSA_Chichewa_book_1.pdf", title: "SOSA Chichewa Book 1", resourceType: "textbook", form: "Standard 1", subject: "Chichewa", publisher: "SOSA", year: null, description: "SOSA Chichewa learner book 1 for Malawi primary school." },
  { file: "02_Standard_5_Agriculture.pdf", title: "Standard 5 Agriculture", resourceType: "textbook", form: "Standard 5", subject: "Agriculture", publisher: null, year: null, description: "Agriculture book for Standard 5, Malawi primary school curriculum." },
  { file: "03_Standard_6_Agriculture.pdf", title: "Standard 6 Agriculture", resourceType: "textbook", form: "Standard 6", subject: "Agriculture", publisher: null, year: null, description: "Agriculture book for Standard 6, Malawi primary school curriculum." },
  { file: "04_Standard_7_Agriculture.pdf", title: "Standard 7 Agriculture", resourceType: "textbook", form: "Standard 7", subject: "Agriculture", publisher: null, year: null, description: "Agriculture book for Standard 7, Malawi primary school curriculum." },
  { file: "05_Standard_8_Agriculture.pdf", title: "Standard 8 Agriculture", resourceType: "textbook", form: "Standard 8", subject: "Agriculture", publisher: null, year: null, description: "Agriculture book for Standard 8, Malawi primary school curriculum." },
  { file: "06_Standard_5_to_8_Science_questions_and_answers.pdf", title: "Standard 5 to 8 Science Questions and Answers", resourceType: "course_material", form: "Standards 5-8", subject: "Science", publisher: null, year: null, description: "Science practice questions and answers for Standards 5 to 8, Malawi primary school." },
  { file: "07_Standard_5_Science_notes.pdf", title: "Standard 5 Science Notes", resourceType: "revision_guide", form: "Standard 5", subject: "Science", publisher: null, year: null, description: "Science revision notes for Standard 5, Malawi primary school curriculum." },
  { file: "08_Standard_6_Science_notes.pdf", title: "Standard 6 Science Notes", resourceType: "revision_guide", form: "Standard 6", subject: "Science", publisher: null, year: null, description: "Science revision notes for Standard 6, Malawi primary school curriculum." },
  { file: "09_Standard_7_Science_notes.pdf", title: "Standard 7 Science Notes", resourceType: "revision_guide", form: "Standard 7", subject: "Science", publisher: null, year: null, description: "Science revision notes for Standard 7, Malawi primary school curriculum." },
  { file: "10_Standard_8_Science_notes.pdf", title: "Standard 8 Science Notes", resourceType: "revision_guide", form: "Standard 8", subject: "Science", publisher: null, year: null, description: "Science revision notes for Standard 8, Malawi primary school curriculum." },
  { file: "11_Standard_5_Social_Studies.pdf", title: "Standard 5 Social Studies", resourceType: "textbook", form: "Standard 5", subject: "Social Studies", publisher: null, year: null, description: "Social Studies book for Standard 5, Malawi primary school curriculum." },
  { file: "12_Standard_6_Social_Studies.pdf", title: "Standard 6 Social Studies", resourceType: "textbook", form: "Standard 6", subject: "Social Studies", publisher: null, year: null, description: "Social Studies book for Standard 6, Malawi primary school curriculum." },
  { file: "13_Standard_7_Social_Studies.pdf", title: "Standard 7 Social Studies", resourceType: "textbook", form: "Standard 7", subject: "Social Studies", publisher: null, year: null, description: "Social Studies book for Standard 7, Malawi primary school curriculum." },
  { file: "14_Standard_8_Social_Studies.pdf", title: "Standard 8 Social Studies", resourceType: "textbook", form: "Standard 8", subject: "Social Studies", publisher: null, year: null, description: "Social Studies book for Standard 8, Malawi primary school curriculum." },
  { file: "15_Standard_5_Expressive_Arts.pdf", title: "Standard 5 Expressive Arts", resourceType: "textbook", form: "Standard 5", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 5, Malawi primary school curriculum." },
  { file: "16_Standard_6_Expressive_Arts.pdf", title: "Standard 6 Expressive Arts", resourceType: "textbook", form: "Standard 6", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 6, Malawi primary school curriculum." },
  { file: "17_Standard_7_Expressive_Arts_Moses_Masese_Banda.pdf", title: "Standard 7 Expressive Arts - Moses Masese Banda", resourceType: "textbook", form: "Standard 7", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 7 by Moses Masese Banda, Malawi primary school curriculum." },
  { file: "18_Standard_8_Expressive_Arts_Moses_Masese_Banda.pdf", title: "Standard 8 Expressive Arts - Moses Masese Banda", resourceType: "textbook", form: "Standard 8", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 8 by Moses Masese Banda, Malawi primary school curriculum." },
  { file: "19_Expressive_Arts_Questions_and_Answers.pdf", title: "Expressive Arts Questions and Answers", resourceType: "course_material", form: "Standards 5-8", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts practice questions and answers for Malawi primary school (Standards 5-8)." },
  { file: "20_Standard_7_Expressive_Arts_Gengies_Weston.pdf", title: "Standard 7 Expressive Arts - Gengies Weston", resourceType: "textbook", form: "Standard 7", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 7 by Gengies Weston, Malawi primary school curriculum." },
  { file: "21_Standard_8_Expressive_Arts_Lonjezo_Kaundama.pdf", title: "Standard 8 Expressive Arts - Lonjezo Kaundama", resourceType: "textbook", form: "Standard 8", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 8 by Lonjezo Kaundama, Malawi primary school curriculum." },
  { file: "22_Standard_5_Expressive_Arts_Lonjezo_Kaundama.pdf", title: "Standard 5 Expressive Arts - Lonjezo Kaundama", resourceType: "textbook", form: "Standard 5", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 5 by Lonjezo Kaundama, Malawi primary school curriculum." },
  { file: "23_Standard_6_Expressive_Arts_Chancy_Msukwa.pdf", title: "Standard 6 Expressive Arts - Chancy Msukwa", resourceType: "textbook", form: "Standard 6", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 6 by Chancy Msukwa, Malawi primary school curriculum." },
  { file: "24_Standard_8_Expressive_Arts_Chancy_Msukwa.pdf", title: "Standard 8 Expressive Arts - Chancy Msukwa", resourceType: "textbook", form: "Standard 8", subject: "Expressive Arts", publisher: null, year: null, description: "Expressive Arts book for Standard 8 by Chancy Msukwa, Malawi primary school curriculum." },
  { file: "25_Life_Skills_Questions_and_Answers.pdf", title: "Life Skills Questions and Answers", resourceType: "course_material", form: "Standards 5-8", subject: "Life Skills", publisher: null, year: null, description: "Life Skills practice questions and answers for Malawi primary school (Standards 5-8)." },
  { file: "26_Standard_5_Life_Skills.pdf", title: "Standard 5 Life Skills", resourceType: "textbook", form: "Standard 5", subject: "Life Skills", publisher: null, year: null, description: "Life Skills book for Standard 5, Malawi primary school curriculum." },
  { file: "27_Standard_6_Life_Skills.pdf", title: "Standard 6 Life Skills", resourceType: "textbook", form: "Standard 6", subject: "Life Skills", publisher: null, year: null, description: "Life Skills book for Standard 6, Malawi primary school curriculum." },
  { file: "28_Standard_7_Life_Skills.pdf", title: "Standard 7 Life Skills", resourceType: "textbook", form: "Standard 7", subject: "Life Skills", publisher: null, year: null, description: "Life Skills book for Standard 7, Malawi primary school curriculum." },
  { file: "29_Standard_8_Life_Skills.pdf", title: "Standard 8 Life Skills", resourceType: "textbook", form: "Standard 8", subject: "Life Skills", publisher: null, year: null, description: "Life Skills book for Standard 8, Malawi primary school curriculum." },
  { file: "30_Bible_Knowledge_Questions_and_Answers.pdf", title: "Bible Knowledge Questions and Answers", resourceType: "course_material", form: "Standards 5-8", subject: "Bible Knowledge", publisher: null, year: null, description: "Bible Knowledge practice questions and answers for Malawi primary school (Standards 5-8)." },
  { file: "31_Standard_5_Bible_Knowledge_notes.pdf", title: "Standard 5 Bible Knowledge Notes", resourceType: "revision_guide", form: "Standard 5", subject: "Bible Knowledge", publisher: null, year: null, description: "Bible Knowledge revision notes for Standard 5, Malawi primary school curriculum." },
  { file: "32_Standard_6_Bible_Knowledge_notes.pdf", title: "Standard 6 Bible Knowledge Notes", resourceType: "revision_guide", form: "Standard 6", subject: "Bible Knowledge", publisher: null, year: null, description: "Bible Knowledge revision notes for Standard 6, Malawi primary school curriculum." },
  { file: "33_Standard_7_Bible_Knowledge_notes.pdf", title: "Standard 7 Bible Knowledge Notes", resourceType: "revision_guide", form: "Standard 7", subject: "Bible Knowledge", publisher: null, year: null, description: "Bible Knowledge revision notes for Standard 7, Malawi primary school curriculum." },
  { file: "34_Standard_8_Bible_Knowledge_notes.pdf", title: "Standard 8 Bible Knowledge Notes", resourceType: "revision_guide", form: "Standard 8", subject: "Bible Knowledge", publisher: null, year: null, description: "Bible Knowledge revision notes for Standard 8, Malawi primary school curriculum." },
  { file: "35_Standard_5_to_8_Religious_Education_Q_and_A.pdf", title: "Standard 5 to 8 Religious Education Questions and Answers", resourceType: "course_material", form: "Standards 5-8", subject: "Religious Education", publisher: null, year: null, description: "Religious Education practice questions and answers for Standards 5 to 8, Malawi primary school." },
  { file: "36_Standard_5_Religious_Education_notes.pdf", title: "Standard 5 Religious Education Notes", resourceType: "revision_guide", form: "Standard 5", subject: "Religious Education", publisher: null, year: null, description: "Religious Education revision notes for Standard 5, Malawi primary school curriculum." },
  { file: "37_Standard_6_Religious_Education_notes.pdf", title: "Standard 6 Religious Education Notes", resourceType: "revision_guide", form: "Standard 6", subject: "Religious Education", publisher: null, year: null, description: "Religious Education revision notes for Standard 6, Malawi primary school curriculum." },
  { file: "38_Standard_7_Religious_Education_notes.pdf", title: "Standard 7 Religious Education Notes", resourceType: "revision_guide", form: "Standard 7", subject: "Religious Education", publisher: null, year: null, description: "Religious Education revision notes for Standard 7, Malawi primary school curriculum." },
  { file: "39_Standard_8_Religious_Education_notes.pdf", title: "Standard 8 Religious Education Notes", resourceType: "revision_guide", form: "Standard 8", subject: "Religious Education", publisher: null, year: null, description: "Religious Education revision notes for Standard 8, Malawi primary school curriculum." },
  { file: "40_English_Past_Papers_2010_to_2024.pdf", title: "English Past Papers 2010 to 2024", resourceType: "course_material", form: "Standards 5-8", subject: "English", publisher: null, year: null, description: "English past papers from 2010 to 2024 for Malawi primary school (Standards 5-8)." },
];

const db = await getDb();
const dryRun = process.env.IMPORT_DRY_RUN === "true";

if (dryRun && !db) console.warn("Dry run: no database connection, duplicate titles will not be detected.");
if (!dryRun && !db) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env and fill in the platform values, then rerun.");
  process.exit(1);
}

const existing = db
  ? await db.select({ title: educationalResources.title }).from(educationalResources)
  : [];
const existingTitles = new Set(existing.map((row) => row.title));

console.log(`Found ${books.length} Malawi primary book(s) in manifest`);

let imported = 0;
let skipped = 0;
let failed = 0;

for (const book of books) {
  if (existingTitles.has(book.title)) {
    console.log(`SKIP  ${book.title} — already in library`);
    skipped += 1;
    continue;
  }
  if (dryRun) {
    imported += 1;
    console.log(`PLAN  ${book.title} [${book.resourceType} · ${book.form} · ${book.subject}]`);
    continue;
  }

  try {
    const fullPath = path.join(IMPORTS_DIR, book.file);
    const file = await readFile(fullPath);
    if (file.length > MAX_BYTES) {
      throw new Error(`File is ${(file.length / 1024 / 1024).toFixed(1)} MB, above the 60 MB import limit`);
    }

    const key = `resources/malawi-primary-books/${slugify(path.basename(book.file, ".pdf"))}.pdf`;
    const stored = await storagePutPublic(key, file, "application/pdf");
    await createEducationalResource({
      title: book.title,
      resourceType: book.resourceType,
      curriculum: "Malawi curriculum",
      qualification: "Primary school",
      form: book.form,
      subject: book.subject,
      publisher: book.publisher,
      year: book.year,
      description: book.description,
      sourceUrl: null,
      sourceLabel: "Malawi primary books (local archive)",
      storageKey: stored.key,
      rightsStatus,
      status: "published",
      uploaderUserId: null,
    });
    existingTitles.add(book.title);
    imported += 1;
    console.log(`OK    ${book.title} -> ${stored.key}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${book.file} — ${error instanceof Error ? error.message : String(error)}`);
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
