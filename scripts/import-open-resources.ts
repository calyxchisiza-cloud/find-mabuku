import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

// Supabase Storage on the free tier rejects objects above 50 MB.
const MAX_BYTES = 50 * 1024 * 1024;

const records = [
  {
    title: "Malawi National Education Standards",
    resourceType: "teacher_guide" as const,
    curriculum: "Malawi national education standards",
    qualification: null,
    form: "Forms 1–4",
    subject: "Education standards",
    publisher: "National Planning Commission, Malawi",
    year: 2020,
    sourceUrl: "https://npc.mw/wp-content/uploads/2020/07/NATIONAL-EDUCATION-STANDARS.pdf",
    sourceLabel: "National Planning Commission official PDF",
    fileName: "malawi-national-education-standards.pdf",
    description: "Real hosted official education-standards PDF covering learning materials, textbooks, teacher guides and curriculum resources.",
  },
  {
    title: "OpenStax Student Getting Started Guide",
    resourceType: "course_material" as const,
    curriculum: "OpenStax / open educational resource",
    qualification: null,
    form: "All levels",
    subject: "Study skills",
    publisher: "OpenStax",
    year: 2020,
    sourceUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/student_getting_started_guide.pdf",
    sourceLabel: "OpenStax official PDF",
    fileName: "openstax-student-getting-started-guide.pdf",
    description: "Real hosted OpenStax study guide. OpenStax materials are distributed under their stated Creative Commons terms.",
  },
  {
    title: "Siyavula Mathematics Grade 10",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 3",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr10_Mathematics_Learner_Eng_v11.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-mathematics-grade-10.pdf",
    description: "Open mathematics learner book (CC BY 3.0), covering the CAPS Grade 10 syllabus that maps closely to Malawi Form 3. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematics Grade 11",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 4",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr11_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-mathematics-grade-11.pdf",
    description: "Open mathematics learner book (CC BY 3.0) for Grade 11, a useful reference for MSCE Form 4 candidates. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematics Grade 12",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 4",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr12_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-mathematics-grade-12.pdf",
    description: "Open mathematics learner book (CC BY 3.0) for the final secondary year, covering calculus, functions, trigonometry and statistics. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Physical Sciences Grade 10",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 3",
    subject: "Physics & Chemistry",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr10_PhysicalSciences_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-physical-sciences-grade-10.pdf",
    description: "Open Physical Sciences learner book (CC BY 3.0) combining physics and chemistry topics for Grade 10. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Physical Sciences Grade 11",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 4",
    subject: "Physics & Chemistry",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr11_PhysicalSciences_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-physical-sciences-grade-11.pdf",
    description: "Open Physical Sciences learner book (CC BY 3.0) covering mechanics, waves, electricity and chemical change. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Physical Sciences Grade 12",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 4",
    subject: "Physics & Chemistry",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr12_PhysicalSciences_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-physical-sciences-grade-12.pdf",
    description: "Open Physical Sciences learner book (CC BY 3.0) for the final secondary year, including organic chemistry and electrodynamics. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Life Sciences Grade 10",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 3",
    subject: "Biology",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/life-science/Gr10_LifeSciences_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-life-sciences-grade-10.pdf",
    description: "Open Life Sciences learner book (CC BY 3.0) covering cells, human biology, ecology and biodiversity, supporting the Malawi Biology syllabus. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematical Literacy Grade 10",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 3",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths-lit/Gr10_MathsLit_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY 3.0)",
    fileName: "siyavula-mathematical-literacy-grade-10.pdf",
    description: "Open Mathematical Literacy learner book (CC BY 3.0) focused on everyday quantitative skills, measurement and data handling. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Writing for Success",
    resourceType: "textbook" as const,
    curriculum: "Open educational resource (University of Minnesota)",
    qualification: "Secondary school",
    form: "Forms 1–4",
    subject: "English",
    publisher: "University of Minnesota Libraries",
    year: null,
    sourceUrl: "https://open.lib.umn.edu/writingforsuccess/open/download?type=pdf",
    sourceLabel: "University of Minnesota open textbook (CC BY-NC-SA 4.0)",
    fileName: "writing-for-success.pdf",
    description: "Open textbook (CC BY-NC-SA 4.0) on grammar, sentence structure and academic writing, useful for English composition practice. © University of Minnesota.",
  },
  {
    title: "Siyavula Mathematics Grade 8 — Part A",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 1",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr8A_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY-ND)",
    fileName: "siyavula-mathematics-grade-8a.pdf",
    description: "Open Mathematics learner book, Part A (CC BY-ND), covering the first half of the Grade 8 syllabus that supports Malawi Form 1. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematics Grade 8 — Part B",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 1",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr8B_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY-ND)",
    fileName: "siyavula-mathematics-grade-8b.pdf",
    description: "Open Mathematics learner book, Part B (CC BY-ND), completing the Grade 8 syllabus that supports Malawi Form 1. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematics Grade 9 — Part A",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 2",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr9A_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY-ND)",
    fileName: "siyavula-mathematics-grade-9a.pdf",
    description: "Open Mathematics learner book, Part A (CC BY-ND), covering the first half of the Grade 9 syllabus that supports Malawi Form 2 and JCE preparation. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Mathematics Grade 9 — Part B",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 2",
    subject: "Mathematics",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/maths/Gr9B_Mathematics_Learner_Eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY-ND)",
    fileName: "siyavula-mathematics-grade-9b.pdf",
    description: "Open Mathematics learner book, Part B (CC BY-ND), completing the Grade 9 syllabus that supports Malawi Form 2 and JCE preparation. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Natural Sciences Grade 8 — Part A",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 1",
    subject: "Natural Sciences",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr8_A_learner_eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY)",
    fileName: "siyavula-natural-sciences-grade-8a.pdf",
    description: "Open Natural Sciences learner book, Part A (CC BY), covering life, matter and energy topics from the Grade 8 syllabus that support Malawi Form 1 science. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Natural Sciences Grade 8 — Part B",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 1",
    subject: "Natural Sciences",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr8_B_learner_eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY)",
    fileName: "siyavula-natural-sciences-grade-8b.pdf",
    description: "Open Natural Sciences learner book, Part B (CC BY), completing the Grade 8 syllabus that supports Malawi Form 1 science. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Natural Sciences Grade 9 — Part A",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 2",
    subject: "Natural Sciences",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr9_A_learner_eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY)",
    fileName: "siyavula-natural-sciences-grade-9a.pdf",
    description: "Open Natural Sciences learner book, Part A (CC BY), covering the first half of the Grade 9 syllabus that supports Malawi Form 2 and JCE science. © Siyavula Education; redistributed unmodified with attribution.",
  },
  {
    title: "Siyavula Natural Sciences Grade 9 — Part B",
    resourceType: "textbook" as const,
    curriculum: "Siyavula / South African CAPS (supplementary)",
    qualification: "Secondary school",
    form: "Form 2",
    subject: "Natural Sciences",
    publisher: "Siyavula Education",
    year: null,
    sourceUrl: "https://www.siyavula.com/downloads/books/science/Gr9_B_learner_eng.pdf",
    sourceLabel: "Siyavula official PDF (CC BY)",
    fileName: "siyavula-natural-sciences-grade-9b.pdf",
    description: "Open Natural Sciences learner book, Part B (CC BY), completing the Grade 9 syllabus that supports Malawi Form 2 and JCE science. © Siyavula Education; redistributed unmodified with attribution.",
  },
];

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ id: educationalResources.id, title: educationalResources.title }).from(educationalResources);
let imported = 0;
let skipped = 0;
let failed = 0;

for (const record of records) {
  if (existing.some((item) => item.title === record.title)) {
    skipped += 1;
    console.log(`SKIP  ${record.title} — already in library`);
    continue;
  }
  try {
    const cached = await readFile(path.resolve("imports/open-oer", record.fileName)).catch(() => null);
    let file: Buffer;
    if (cached) {
      console.log(`Using cached ${record.fileName}`);
      file = cached;
    } else {
      const response = await fetch(record.sourceUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" },
      });
      if (!response.ok) throw new Error(`Download failed (${response.status})`);
      file = Buffer.from(await response.arrayBuffer());
    }
    if (file.subarray(0, 5).toString("latin1") !== "%PDF-") {
      throw new Error(`Source did not return a PDF (got ${file.length} bytes)`);
    }
    if (file.length > MAX_BYTES) {
      throw new Error(`${(file.length / 1024 / 1024).toFixed(1)} MB is above the 50 MB Supabase free-tier object limit`);
    }
    const stored = await storagePutPublic(`resources/${record.fileName}`, file, "application/pdf");
    await createEducationalResource({ title: record.title, resourceType: record.resourceType, curriculum: record.curriculum, qualification: record.qualification, form: record.form, subject: record.subject, publisher: record.publisher, year: record.year, description: record.description, sourceUrl: record.sourceUrl, sourceLabel: record.sourceLabel, storageKey: stored.key, rightsStatus: "permission_cleared", status: "published" });
    imported += 1;
    console.log(`Imported ${record.title} as ${stored.key} (${(file.length / 1024 / 1024).toFixed(1)} MB)`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\nDone. Imported ${imported}, skipped ${skipped}, failed ${failed}.`);
process.exit(failed > 0 ? 1 : 0);
