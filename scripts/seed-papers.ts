import "dotenv/config";
import { getDb } from "../server/db";
import { papers } from "../drizzle/schema";

const records = [
  { title: "JCE Mathematics 2024 — source library", qualification: "JCE" as const, form: "Form 2", subject: "Mathematics", year: 2024, paperType: "question_paper" as const, description: "Source-linked paper record. Open the original library page to view the paper under its own access rules.", sourceUrl: "https://msceandjcelibrary.com/past-papers/jce/mathematics", sourceLabel: "MSCE & JCE Library", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "JCE English — source library", qualification: "JCE" as const, form: "Form 2", subject: "English", year: 2024, paperType: "question_paper" as const, description: "Source-linked paper record for the JCE English collection.", sourceUrl: "https://msceandjcelibrary.com/past-papers/jce/english", sourceLabel: "MSCE & JCE Library", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "JCE Form 1 resource index", qualification: "JCE" as const, form: "Form 1", subject: "Multiple subjects", year: 2024, paperType: "study_notes" as const, description: "Browse the source repository and choose an available Form 1 resource.", sourceUrl: "https://filokin.com/pdfs", sourceLabel: "FiloKin", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "JCE Form 3 resource index", qualification: "JCE" as const, form: "Form 3", subject: "Multiple subjects", year: 2024, paperType: "study_notes" as const, description: "Browse the source repository and choose an available Form 3 resource.", sourceUrl: "https://easylinksmw.com/", sourceLabel: "EasyLinks", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "MSCE Mathematics 2024 — resource index", qualification: "MSCE" as const, form: "Form 4", subject: "Mathematics", year: 2024, paperType: "question_paper" as const, description: "Source-linked MSCE resource record. Open the original page before downloading.", sourceUrl: "https://kizitochikuni.com/pdfs", sourceLabel: "Kizito Chikuni", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "MSCE Biology 2024 — resource index", qualification: "MSCE" as const, form: "Form 4", subject: "Biology", year: 2024, paperType: "question_paper" as const, description: "Source-linked MSCE resource record from a Malawi educational repository.", sourceUrl: "https://filokin.com/pdfs", sourceLabel: "FiloKin", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "MSCE Form 3 resource index", qualification: "MSCE" as const, form: "Form 3", subject: "Multiple subjects", year: 2024, paperType: "study_notes" as const, description: "Browse source-linked resources for Form 3 revision.", sourceUrl: "https://easylinksmw.com/", sourceLabel: "EasyLinks", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "MSCE Form 1 resource index", qualification: "MSCE" as const, form: "Form 1", subject: "Multiple subjects", year: 2024, paperType: "study_notes" as const, description: "Browse source-linked resources for Form 1 revision.", sourceUrl: "https://kizitochikuni.com/pdfs", sourceLabel: "Kizito Chikuni", rightsStatus: "link_only" as const, status: "published" as const },
];

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ id: papers.id }).from(papers).limit(1);
if (existing.length === 0) {
  await db.insert(papers).values(records);
  console.log(`Seeded ${records.length} source-linked paper records.`);
} else {
  console.log("Papers already exist; no seed rows inserted.");
}
