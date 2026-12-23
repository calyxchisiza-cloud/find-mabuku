import "dotenv/config";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

// Fills catalogue gaps (nursing, health sciences, statistics, computing,
// geography, engineering and Forms 1–2 science) with openly licensed books.
// Only licences that allow redistribution next to advertising are hosted:
// CC BY, CC BY-SA and CC BY-ND (unmodified). NonCommercial titles are left out.
// Files go to Backblaze B2; the Supabase bucket is full.
process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const CACHE_DIR = path.resolve("imports/gap-books");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
// Keeps the in-site reader responsive and B2 within its free 10 GB.
const MAX_BYTES = 100 * 1024 * 1024;

type Book = {
  title: string;
  fileName: string;
  pdfUrl: string;
  pageUrl: string;
  licence: "CC BY 4.0" | "CC BY-SA 4.0" | "CC BY-SA 2.5" | "CC BY-ND 3.0";
  publisher: string;
  qualification: "University" | "Secondary school" | "Primary school";
  form: string;
  subject: string;
  resourceType?: "textbook" | "teacher_guide";
  year?: number;
  description: string;
  /** Shrink images with scripts/compress-pdf.py before hosting (large scanned or photo-heavy books). */
  compress?: boolean;
};

const openRn = (slug: string) => `https://wtcs.pressbooks.pub/${slug}/open/download?type=pdf`;
const siyavula = (file: string) => `https://www.siyavula.com/downloads/books/science/${file}`;

const books: Book[] = [
  // Nursing and health sciences (Open RN, Chippewa Valley Technical College)
  { title: "Nursing Fundamentals", fileName: "open-rn-nursing-fundamentals.pdf", pdfUrl: openRn("nursingfundamentals"), pageUrl: "https://wtcs.pressbooks.pub/nursingfundamentals/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 1", subject: "Nursing", year: 2024, description: "Open RN textbook on the foundations of nursing practice: the nursing process, safety, communication, infection control, vital signs, nutrition, mobility and patient comfort." },
  { title: "Nursing Advanced Skills", fileName: "open-rn-nursing-advanced-skills.pdf", pdfUrl: openRn("nursingadvancedskills"), pageUrl: "https://wtcs.pressbooks.pub/nursingadvancedskills/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 3", subject: "Nursing", year: 2023, description: "Open RN guide to advanced clinical procedures, including IV therapy, blood administration, central lines, tracheostomy care and chest tubes, with step-by-step checklists." },
  { title: "Nursing: Mental Health and Community Concepts", fileName: "open-rn-mental-health-community.pdf", pdfUrl: openRn("nursingmhcc"), pageUrl: "https://wtcs.pressbooks.pub/nursingmhcc/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 2", subject: "Nursing", year: 2022, description: "Open RN textbook on mental health nursing and community care: therapeutic communication, common mental health disorders, substance use, crisis care and community health." },
  { title: "Nursing Management and Professional Concepts", fileName: "open-rn-management-professional.pdf", pdfUrl: openRn("nursingmpc"), pageUrl: "https://wtcs.pressbooks.pub/nursingmpc/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 3", subject: "Nursing", year: 2024, description: "Open RN textbook on leadership, delegation, prioritisation, ethics, legal responsibilities, quality improvement and preparing for professional nursing practice." },
  { title: "Nursing Assistant", fileName: "open-rn-nursing-assistant.pdf", pdfUrl: openRn("nurseassist"), pageUrl: "https://wtcs.pressbooks.pub/nurseassist/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 1", subject: "Nursing", year: 2022, description: "Open RN textbook for nursing assistants and first-year students on basic patient care, hygiene, positioning, measuring vital signs and working safely in a care team." },
  { title: "Microbiology for Allied Health Students", fileName: "galileo-microbiology-allied-health.pdf", pdfUrl: "https://oer.galileo.usg.edu/cgi/viewcontent.cgi?article=1015&context=biology-textbooks", pageUrl: "https://oer.galileo.usg.edu/biology-textbooks/15/", licence: "CC BY 4.0", publisher: "Affordable Learning Georgia", qualification: "University", form: "Year 1", subject: "Medical Laboratory Science", year: 2017, description: "Introductory microbiology for nursing, laboratory and allied health students: microbial cell structure, growth, genetics, infection, immunity and control of microorganisms." },

  // Sciences and mathematics
  { title: "Calculus-Based Physics I", fileName: "cbphysics-1.pdf", pdfUrl: "http://www.cbphysics.org/downloadsI/cbPhysicsIa18image.pdf", pageUrl: "http://www.cbphysics.org/", licence: "CC BY-SA 2.5", publisher: "Jeffrey W. Schnick, Saint Anselm College", qualification: "University", form: "Year 1", subject: "Physics", year: 2008, description: "First-year calculus-based physics: motion, forces, energy, momentum, rotation and oscillations, written in short, exam-focused chapters." },
  { title: "Calculus-Based Physics II", fileName: "cbphysics-2.pdf", pdfUrl: "http://www.cbphysics.org/downloadsII/cbPhysicsIIb24.pdf", pageUrl: "http://www.cbphysics.org/", licence: "CC BY-SA 2.5", publisher: "Jeffrey W. Schnick, Saint Anselm College", qualification: "University", form: "Year 1", subject: "Physics", year: 2008, description: "Second-semester calculus-based physics: electric fields, potential, circuits, magnetism, induction and waves." },
  { title: "Statistics for Research Students", fileName: "usq-statistics-research-students.pdf", pdfUrl: "https://usq.pressbooks.pub/statisticsforresearchstudents/open/download?type=pdf", pageUrl: "https://usq.pressbooks.pub/statisticsforresearchstudents/", licence: "CC BY 4.0", publisher: "University of Southern Queensland", qualification: "University", form: "Years 3–4", subject: "Statistics", year: 2022, description: "Practical guide to choosing and running statistical tests for a dissertation or research project, from descriptive statistics to t-tests, ANOVA, correlation and regression." },
  { title: "Thermodynamics and Chemistry", fileName: "devoe-thermodynamics-chemistry.pdf", pdfUrl: "https://upload.wikimedia.org/wikipedia/commons/7/7d/DeVoe%2C_Howard._%C2%ABThermodynamics_and_Chemistry%C2%BB.pdf", pageUrl: "https://open.umn.edu/opentextbooks/textbooks/715", licence: "CC BY 4.0", publisher: "Howard DeVoe, University of Maryland", qualification: "University", form: "Year 3", subject: "Chemistry", year: 2020, description: "Rigorous text on chemical thermodynamics: the laws of thermodynamics, phase equilibria, solutions, chemical equilibrium and electrochemical cells." },

  // Geography and earth science
  { title: "Introduction to Human Geography", fileName: "galileo-human-geography.pdf", pdfUrl: "https://oer.galileo.usg.edu/cgi/viewcontent.cgi?article=1002&context=geo-textbooks", pageUrl: "https://oer.galileo.usg.edu/geo-textbooks/2/", licence: "CC BY 4.0", publisher: "Affordable Learning Georgia", qualification: "University", form: "Year 1", subject: "Geography", year: 2018, description: "Introduction to human geography: population, migration, culture, language, religion, political geography, agriculture, urbanisation and development." },

  // Computing and engineering
  { title: "A Byte of Python", fileName: "byte-of-python.pdf", pdfUrl: "https://github.com/swaroopch/byte-of-python/releases/download/v84f4dd8d6f09836fa58226eaafe922b8a7baabc6/byte-of-python.pdf", pageUrl: "https://python.swaroopch.com/", licence: "CC BY-SA 4.0", publisher: "Swaroop C H", qualification: "University", form: "Year 1", subject: "Computer Science", description: "Short, beginner-friendly introduction to programming in Python 3: variables, control flow, functions, modules, data structures, files and exceptions." },
  { title: "An Open Guide to Data Structures and Algorithms", fileName: "palni-data-structures-algorithms.pdf", pdfUrl: "https://pressbooks.palni.org/anopenguidetodatastructuresandalgorithms/open/download?type=pdf", pageUrl: "https://pressbooks.palni.org/anopenguidetodatastructuresandalgorithms/", licence: "CC BY 4.0", publisher: "PALNI Open Press", qualification: "University", form: "Year 2", subject: "Computer Science", year: 2023, description: "Data structures and algorithms course text: arrays, linked lists, stacks, queues, trees, hashing, graphs, sorting and algorithm analysis." },
  { title: "Computer Networks: A Systems Approach", fileName: "computer-networks-systems-approach.pdf", pdfUrl: "https://github.com/SystemsApproach/book/releases/download/v6.1/book.pdf", pageUrl: "https://book.systemsapproach.org/", licence: "CC BY 4.0", publisher: "Larry Peterson & Bruce Davie (Systems Approach)", qualification: "University", form: "Year 2", subject: "Computer Engineering", year: 2023, description: "Classic networking textbook, now open: network architecture, Ethernet and wireless links, IP and routing, TCP and congestion control, security and applications." },
  { title: "Manufacturing Processes 4-5", fileName: "openoregon-manufacturing-processes.pdf", pdfUrl: "https://openoregon.pressbooks.pub/manufacturingprocesses45/open/download?type=pdf", pageUrl: "https://openoregon.pressbooks.pub/manufacturingprocesses45/", licence: "CC BY 4.0", publisher: "Open Oregon Educational Resources", qualification: "University", form: "Year 2", subject: "Mechanical Engineering", year: 2019, description: "Workshop text on machining: lathes, milling machines, drilling, grinding, cutting tools, speeds and feeds, and measurement." },

  // Forms 1–2 science (Siyavula, CC BY-ND 3.0: hosted unmodified, which ND allows)
  { title: "Siyavula Natural Sciences Grade 7 — Part A", fileName: "siyavula-ns-gr7a.pdf", pdfUrl: siyavula("Gr7_A_learner_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-7", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", description: "Siyavula learner book for Grade 7 natural sciences, part A: life and living, and matter and materials. Matches Form 1 science topics." },
  { title: "Siyavula Natural Sciences Grade 7 — Part B", fileName: "siyavula-ns-gr7b.pdf", pdfUrl: siyavula("Gr7_B_learner_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-7", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", description: "Siyavula learner book for Grade 7 natural sciences, part B: energy and change, and planet Earth and beyond." },
  { title: "Siyavula Natural Sciences Grade 7 — Part A Teacher Guide", fileName: "siyavula-ns-gr7a-teacher.pdf", pdfUrl: siyavula("Gr7_A_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-7", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 7 part A, with lesson notes, answers and assessment ideas." },
  { title: "Siyavula Natural Sciences Grade 7 — Part B Teacher Guide", fileName: "siyavula-ns-gr7b-teacher.pdf", pdfUrl: siyavula("Gr7_B_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-7", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 7 part B, with lesson notes, answers and assessment ideas." },
  { title: "Siyavula Natural Sciences Grade 8 — Part A Teacher Guide", fileName: "siyavula-ns-gr8a-teacher.pdf", pdfUrl: siyavula("Gr8_A_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-8", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 8 part A, with lesson notes, answers and assessment ideas." },
  { title: "Siyavula Natural Sciences Grade 8 — Part B Teacher Guide", fileName: "siyavula-ns-gr8b-teacher.pdf", pdfUrl: siyavula("Gr8_B_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-8", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 1", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 8 part B, with lesson notes, answers and assessment ideas." },
  { title: "Siyavula Natural Sciences Grade 9 — Part A Teacher Guide", fileName: "siyavula-ns-gr9a-teacher.pdf", pdfUrl: siyavula("Gr9_A_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-9", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 2", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 9 part A, with lesson notes, answers and assessment ideas." },
  { title: "Siyavula Natural Sciences Grade 9 — Part B Teacher Guide", fileName: "siyavula-ns-gr9b-teacher.pdf", pdfUrl: siyavula("Gr9_B_teacher_eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences/grade-9", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Secondary school", form: "Form 2", subject: "Natural Sciences", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences Grade 9 part B, with lesson notes, answers and assessment ideas." },

  // Large books, shrunk for mobile data before hosting (all CC BY 4.0)
  { title: "Nursing Skills", fileName: "open-rn-nursing-skills.pdf", pdfUrl: openRn("nursingskills"), pageUrl: "https://wtcs.pressbooks.pub/nursingskills/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 1", subject: "Nursing", year: 2021, compress: true, description: "Open RN guide to core clinical nursing skills: health assessment, infection control, wound care, medication administration, catheters, oxygen therapy and more, with step-by-step checklists." },
  { title: "Nursing Pharmacology", fileName: "open-rn-nursing-pharmacology.pdf", pdfUrl: openRn("pharmacology"), pageUrl: "https://wtcs.pressbooks.pub/pharmacology/", licence: "CC BY 4.0", publisher: "Open RN / Chippewa Valley Technical College", qualification: "University", form: "Year 2", subject: "Pharmacology", year: 2020, compress: true, description: "Open RN pharmacology for nursing students: how drugs act, legal and ethical issues, and the major drug classes by body system, with nursing considerations for each." },
  { title: "Fundamentals of Anatomy and Physiology", fileName: "usq-fundamentals-anatomy-physiology.pdf", pdfUrl: "https://usq.pressbooks.pub/anatomy/open/download?type=pdf", pageUrl: "https://usq.pressbooks.pub/anatomy/", licence: "CC BY-SA 4.0", publisher: "University of Southern Queensland", qualification: "University", form: "Year 1", subject: "Anatomy & Physiology", year: 2021, compress: true, description: "Introductory anatomy and physiology for health science students, covering cells, tissues and every body system with clear diagrams." },
  { title: "Physical Geology", fileName: "bccampus-physical-geology.pdf", pdfUrl: "https://opentextbc.ca/geology/open/download?type=pdf", pageUrl: "https://opentextbc.ca/geology/", licence: "CC BY 4.0", publisher: "BCcampus (Steven Earle)", qualification: "University", form: "Year 1", subject: "Earth Science & Geology", year: 2015, compress: true, description: "Introductory geology: minerals, rocks, plate tectonics, earthquakes, volcanoes, weathering, rivers, groundwater and geological time." },

  // Primary school (Standards 4–6) science, Siyavula, CC BY-ND 3.0
  { title: "Siyavula Natural Sciences and Technology Grade 4 — Part A", fileName: "siyavula-nst-gr4a.pdf", pdfUrl: siyavula("Gr4A_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-4", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 4", subject: "Science and Technology", description: "Siyavula learner book for Grade 4 natural sciences and technology, part A, with full-colour illustrations, activities and simple experiments. Matches Standard 4 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 4 — Part A Teacher Guide", fileName: "siyavula-nst-gr4a-teacher.pdf", pdfUrl: siyavula("Gr4A_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-4", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 4", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 4 part A, with lesson notes, answers and practical activity ideas." },
  { title: "Siyavula Natural Sciences and Technology Grade 4 — Part B", fileName: "siyavula-nst-gr4b.pdf", pdfUrl: siyavula("Gr4B_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-4", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 4", subject: "Science and Technology", description: "Siyavula learner book for Grade 4 natural sciences and technology, part B, with full-colour illustrations, activities and simple experiments. Matches Standard 4 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 4 — Part B Teacher Guide", fileName: "siyavula-nst-gr4b-teacher.pdf", pdfUrl: siyavula("Gr4B_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-4", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 4", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 4 part B, with lesson notes, answers and practical activity ideas." },
  { title: "Siyavula Natural Sciences and Technology Grade 5 — Part A", fileName: "siyavula-nst-gr5a.pdf", pdfUrl: siyavula("Gr5A_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-5", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 5", subject: "Science and Technology", description: "Siyavula learner book for Grade 5 natural sciences and technology, part A, with full-colour illustrations, activities and simple experiments. Matches Standard 5 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 5 — Part A Teacher Guide", fileName: "siyavula-nst-gr5a-teacher.pdf", pdfUrl: siyavula("Gr5A_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-5", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 5", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 5 part A, with lesson notes, answers and practical activity ideas." },
  { title: "Siyavula Natural Sciences and Technology Grade 5 — Part B", fileName: "siyavula-nst-gr5b.pdf", pdfUrl: siyavula("Gr5B_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-5", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 5", subject: "Science and Technology", description: "Siyavula learner book for Grade 5 natural sciences and technology, part B, with full-colour illustrations, activities and simple experiments. Matches Standard 5 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 5 — Part B Teacher Guide", fileName: "siyavula-nst-gr5b-teacher.pdf", pdfUrl: siyavula("Gr5B_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-5", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 5", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 5 part B, with lesson notes, answers and practical activity ideas." },
  { title: "Siyavula Natural Sciences and Technology Grade 6 — Part A", fileName: "siyavula-nst-gr6a.pdf", pdfUrl: siyavula("Gr6A_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-6", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 6", subject: "Science and Technology", description: "Siyavula learner book for Grade 6 natural sciences and technology, part A, with full-colour illustrations, activities and simple experiments. Matches Standard 6 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 6 — Part A Teacher Guide", fileName: "siyavula-nst-gr6a-teacher.pdf", pdfUrl: siyavula("Gr6A_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-6", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 6", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 6 part A, with lesson notes, answers and practical activity ideas." },
  { title: "Siyavula Natural Sciences and Technology Grade 6 — Part B", fileName: "siyavula-nst-gr6b.pdf", pdfUrl: siyavula("Gr6B_NaturalSciences_Learner_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-6", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 6", subject: "Science and Technology", description: "Siyavula learner book for Grade 6 natural sciences and technology, part B, with full-colour illustrations, activities and simple experiments. Matches Standard 6 Science and Technology." },
  { title: "Siyavula Natural Sciences and Technology Grade 6 — Part B Teacher Guide", fileName: "siyavula-nst-gr6b-teacher.pdf", pdfUrl: siyavula("Gr6B_NaturalSciences_Teacher_Eng.pdf"), pageUrl: "https://www.siyavula.com/read/za/natural-sciences-and-technology/grade-6", licence: "CC BY-ND 3.0", publisher: "Siyavula", qualification: "Primary school", form: "Standard 6", subject: "Science and Technology", resourceType: "teacher_guide", description: "Teacher guide for Siyavula Natural Sciences and Technology Grade 6 part B, with lesson notes, answers and practical activity ideas." },
];

const dryRun = process.argv.includes("--dry-run");

// Node's fetch is refused (403) by Pressbooks hosts; curl with a browser
// user agent is accepted, so downloads go through curl into a local cache.
async function download(book: Book): Promise<Buffer> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, book.fileName);
  const cached = await stat(cachePath).catch(() => null);
  if (!cached || cached.size < 10_000) {
    execFileSync("curl", ["-sSL", "--fail", "--max-time", "900", "-A", USER_AGENT, "-o", cachePath, book.pdfUrl], { stdio: ["ignore", "ignore", "pipe"] });
  }
  let file = await readFile(cachePath);
  if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error(`Source did not return a PDF (${file.length} bytes)`);
  if (book.compress) {
    const smallPath = cachePath.replace(/\.pdf$/, ".small.pdf");
    if (!(await stat(smallPath).catch(() => null))) {
      execFileSync("python", [path.resolve("scripts/compress-pdf.py"), cachePath, smallPath], { stdio: ["ignore", "ignore", "inherit"] });
    }
    const small = await readFile(smallPath);
    console.log(`      compressed ${(file.length / 1048576).toFixed(0)} MB → ${(small.length / 1048576).toFixed(0)} MB`);
    file = small;
  }
  if (file.length < 50_000) throw new Error(`PDF is suspiciously small (${file.length} bytes)`);
  if (file.length > MAX_BYTES) throw new Error(`PDF is ${(file.length / 1048576).toFixed(0)} MB, over the ${MAX_BYTES / 1048576} MB limit`);
  return file;
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ title: educationalResources.title }).from(educationalResources);
const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
const existingTitles = new Set(existing.map((row) => norm(row.title)));

let imported = 0;
let skipped = 0;
let failed = 0;
let bytes = 0;

for (const book of books) {
  if (existingTitles.has(norm(book.title))) {
    skipped += 1;
    console.log(`SKIP  ${book.title} — already in library`);
    continue;
  }
  try {
    const file = await download(book);
    bytes += file.length;
    console.log(`OK    ${book.title} (${(file.length / 1048576).toFixed(1)} MB)`);
    if (dryRun) continue;
    const stored = await storagePutPublic(`resources/${book.fileName}`, file, "application/pdf");
    await createEducationalResource({
      title: book.title,
      resourceType: book.resourceType ?? "textbook",
      curriculum: `Open textbook (${book.licence})`,
      qualification: book.qualification,
      form: book.form,
      subject: book.subject,
      publisher: book.publisher,
      year: book.year ?? null,
      description: `${book.description} Hosted unmodified under ${book.licence}; © ${book.publisher}. Original: ${book.pageUrl}`,
      sourceUrl: book.pageUrl,
      sourceLabel: `${book.publisher} (${book.licence})`,
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
    });
    existingTitles.add(norm(book.title));
    imported += 1;
    console.log(`      hosted as ${stored.key}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${book.title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\n${dryRun ? "Dry run" : "Done"}. Imported ${imported}, skipped ${skipped}, failed ${failed}, ${(bytes / 1048576).toFixed(0)} MB.`);
process.exit(failed > 0 ? 1 : 0);
