import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

// New tertiary books go straight to Backblaze B2 so the Supabase bucket keeps
// its remaining headroom for small secondary-school uploads.
process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const CACHE_DIR = path.resolve("imports/open-oer");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

type HostedRecord = {
  title: string;
  slug: string;
  subject: string;
  form: string;
  qualification: string;
  fileName: string;
  pdfUrl: string;
  description?: string;
};

type LinkedRecord = {
  title: string;
  slug: string;
  subject: string;
  form: string;
  qualification: string;
  licence: "CC BY 4.0" | "CC BY-NC-SA 4.0";
  description?: string;
};

// CC BY titles are safe to host even with advertising on the site.
const hosted: HostedRecord[] = [
  {
    title: "Physics",
    slug: "physics",
    subject: "Physics",
    form: "Forms 3–4",
    qualification: "Secondary school",
    fileName: "openstax-physics.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/Physics_-_WEB.pdf",
    description: "OpenStax high-school physics textbook covering mechanics, waves, electricity, magnetism and modern physics. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Statistics",
    slug: "statistics",
    subject: "Mathematics",
    form: "Forms 3–4",
    qualification: "Secondary school",
    fileName: "openstax-statistics.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/high-school-statistics_-_WEB.pdf",
    description: "OpenStax high-school statistics textbook on data collection, probability and inference, a useful bridge to MSCE mathematics and university statistics. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "College Algebra",
    slug: "college-algebra",
    subject: "Mathematics",
    form: "Year 1",
    qualification: "University",
    fileName: "openstax-college-algebra.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/CollegeAlgebra-OP.pdf",
    description: "OpenStax foundation mathematics text on functions, equations, sequences and series for first-year college and university students. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Introductory Statistics",
    slug: "introductory-statistics",
    subject: "Statistics",
    form: "Years 1–2",
    qualification: "University",
    fileName: "openstax-introductory-statistics.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/IntroductoryStatistics-OP_i6tAI7e.pdf",
    description: "OpenStax introductory statistics textbook covering descriptive statistics, probability distributions, hypothesis testing and regression. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Introductory Business Statistics",
    slug: "introductory-business-statistics",
    subject: "Business statistics",
    form: "Years 1–2",
    qualification: "University",
    fileName: "openstax-introductory-business-statistics.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/IntroductoryBusinessStatistics-OP.pdf",
    description: "OpenStax statistics text written around business and economics examples, including sampling, confidence intervals and decision making. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Principles of Microeconomics 2e",
    slug: "principles-microeconomics-2e",
    subject: "Economics",
    form: "Year 1",
    qualification: "University",
    fileName: "openstax-microeconomics-2e.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/Microeconomics2e-OP.pdf",
    description: "OpenStax microeconomics textbook covering markets, elasticity, firm behaviour, competition and labour economics. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Principles of Macroeconomics 2e",
    slug: "principles-macroeconomics-2e",
    subject: "Economics",
    form: "Year 1",
    qualification: "University",
    fileName: "openstax-macroeconomics-2e.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/Macroeconomics2e-OP_WRQqkIv.pdf",
    description: "OpenStax macroeconomics textbook on national income, inflation, unemployment, monetary policy and economic growth. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Principles of Economics 2e",
    slug: "principles-economics-2e",
    subject: "Economics",
    form: "Years 1–2",
    qualification: "University",
    fileName: "openstax-economics-2e.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/Economics2e-OP_s2jF42u.pdf",
    description: "OpenStax combined economics textbook covering both microeconomics and macroeconomics in one volume. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Introduction to Intellectual Property",
    slug: "introduction-intellectual-property",
    subject: "Business law",
    form: "Year 3",
    qualification: "University",
    fileName: "openstax-intellectual-property.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/introduction-intellectual-property_-_WEB.pdf",
    description: "OpenStax text on patents, trademarks, copyright and trade secrets for business, law and entrepreneurship students. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Psychology",
    slug: "psychology",
    subject: "Psychology",
    form: "Year 1",
    qualification: "University",
    fileName: "openstax-psychology.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/Psychology-OP.pdf",
    description: "OpenStax introduction to psychology covering research methods, learning, memory, development, personality and mental health. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
  {
    title: "Introduction to Sociology 2e",
    slug: "introduction-sociology-2e",
    subject: "Sociology",
    form: "Year 1",
    qualification: "University",
    fileName: "openstax-sociology-2e.pdf",
    pdfUrl: "https://assets.openstax.org/oscms-prodcms/media/documents/IntroductionToSociology2e-OP_tbTLqMj.pdf",
    description: "OpenStax sociology textbook on culture, socialisation, inequality, institutions and social change. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.",
  },
];

// NonCommercial titles stay source-linked: the site carries advertising, which
// the NC clause does not allow us to pair with a hosted copy.
const linked: LinkedRecord[] = [
  // STEM foundation
  { title: "Precalculus 2e", slug: "precalculus-2e", subject: "Mathematics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Algebra and Trigonometry 2e", slug: "algebra-and-trigonometry-2e", subject: "Mathematics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Elementary Algebra 2e", slug: "elementary-algebra-2e", subject: "Mathematics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Intermediate Algebra 2e", slug: "intermediate-algebra-2e", subject: "Mathematics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Calculus Volume 1", slug: "calculus-volume-1", subject: "Mathematics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Calculus Volume 2", slug: "calculus-volume-2", subject: "Mathematics", form: "Years 1–2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Calculus Volume 3", slug: "calculus-volume-3", subject: "Mathematics", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "University Physics Volume 1", slug: "university-physics-volume-1", subject: "Physics", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "University Physics Volume 2", slug: "university-physics-volume-2", subject: "Physics", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "University Physics Volume 3", slug: "university-physics-volume-3", subject: "Physics", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "College Physics", slug: "college-physics", subject: "Physics", form: "Year 1", qualification: "University", licence: "CC BY 4.0", description: "Algebra-based college physics textbook. Source-linked because the PDF is over 250 MB — read it on the OpenStax site." },
  { title: "Chemistry 2e", slug: "chemistry-2e", subject: "Chemistry", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Chemistry: Atoms First 2e", slug: "chemistry-atoms-first-2e", subject: "Chemistry", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Organic Chemistry", slug: "organic-chemistry", subject: "Chemistry", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Biology 2e", slug: "biology-2e", subject: "Biology", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Concepts of Biology", slug: "concepts-biology", subject: "Biology", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Microbiology", slug: "microbiology", subject: "Biology", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Astronomy", slug: "astronomy", subject: "Physics", form: "Year 1", qualification: "University", licence: "CC BY 4.0", description: "OpenStax astronomy textbook. Source-linked because the PDF is over 150 MB — read it on the OpenStax site." },
  // Health & nursing
  { title: "Anatomy and Physiology 2e", slug: "anatomy-and-physiology-2e", subject: "Anatomy & Physiology", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Fundamentals of Nursing", slug: "fundamentals-nursing", subject: "Nursing", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Clinical Nursing Skills", slug: "clinical-nursing-skills", subject: "Nursing", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Medical-Surgical Nursing", slug: "medical-surgical-nursing", subject: "Nursing", form: "Year 3", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Maternal-Newborn Nursing", slug: "maternal-newborn-nursing", subject: "Nursing", form: "Year 3", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Pharmacology", slug: "pharmacology", subject: "Pharmacology", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Population Health", slug: "population-health", subject: "Public health", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Psychiatric-Mental Health Nursing", slug: "psychiatric-mental-health", subject: "Nursing", form: "Year 3", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  // Business & accounting
  { title: "Introduction to Business 2e", slug: "introduction-business-2e", subject: "Business studies", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Principles of Management", slug: "principles-management", subject: "Management", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Principles of Marketing", slug: "principles-marketing", subject: "Marketing", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Business Ethics", slug: "business-ethics", subject: "Business studies", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Organizational Behavior", slug: "organizational-behavior", subject: "Management", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Entrepreneurship", slug: "entrepreneurship", subject: "Business studies", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Business Law I Essentials 2e", slug: "business-law-i-essentials-2e", subject: "Business law", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Principles of Financial Accounting", slug: "principles-financial-accounting", subject: "Accounting", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Principles of Managerial Accounting", slug: "principles-managerial-accounting", subject: "Accounting", form: "Year 2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Introductory Business Statistics 2e", slug: "introductory-business-statistics-2e", subject: "Business statistics", form: "Years 1–2", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  // Computing & education
  { title: "Introduction to Computer Science", slug: "introduction-computer-science", subject: "Computer science", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  { title: "Foundations of Information Systems", slug: "foundations-information-systems", subject: "Information systems", form: "Year 1", qualification: "University", licence: "CC BY-NC-SA 4.0" },
  // Social sciences
  { title: "American Government 3e", slug: "american-government-3e", subject: "Government", form: "Year 1", qualification: "University", licence: "CC BY 4.0", description: "OpenStax government text used as a comparative politics reference. Source-linked because the PDF is over 140 MB." },
];

function detailsUrl(slug: string) {
  return `https://openstax.org/details/books/${slug}`;
}

async function downloadPdf(record: HostedRecord): Promise<Buffer> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, record.fileName);
  const cached = await readFile(cachePath).catch(() => null);
  if (cached) {
    console.log(`  cached  ${record.fileName} (${(cached.length / 1024 / 1024).toFixed(1)} MB)`);
    return cached;
  }
  const response = await fetch(record.pdfUrl, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(300_000),
  });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const file = Buffer.from(await response.arrayBuffer());
  if (file.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new Error(`Source did not return a PDF (${file.length} bytes)`);
  }
  await writeFile(cachePath, file);
  console.log(`  saved   ${record.fileName} (${(file.length / 1024 / 1024).toFixed(1)} MB)`);
  return file;
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ id: educationalResources.id, title: educationalResources.title }).from(educationalResources);
const existingTitles = new Set(existing.map((item) => item.title));

let imported = 0;
let skipped = 0;
let failed = 0;

console.log(`Hosting ${hosted.length} CC BY titles and source-linking ${linked.length} titles.\n`);

for (const record of hosted) {
  if (existingTitles.has(record.title)) {
    skipped += 1;
    console.log(`SKIP  ${record.title} — already in library`);
    continue;
  }
  try {
    console.log(`FETCH ${record.title}`);
    const file = await downloadPdf(record);
    const stored = await storagePutPublic(`resources/${record.fileName}`, file, "application/pdf");
    await createEducationalResource({
      title: record.title,
      resourceType: "textbook",
      curriculum: "OpenStax (CC BY 4.0)",
      qualification: record.qualification,
      form: record.form,
      subject: record.subject,
      publisher: "OpenStax (Rice University)",
      year: null,
      description: record.description ?? `OpenStax open textbook for ${record.subject}. Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.`,
      sourceUrl: record.pdfUrl,
      sourceLabel: "OpenStax official PDF (CC BY 4.0)",
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
    });
    existingTitles.add(record.title);
    imported += 1;
    console.log(`  HOSTED ${record.title} as ${stored.key}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

for (const record of linked) {
  if (existingTitles.has(record.title)) {
    skipped += 1;
    console.log(`SKIP  ${record.title} — already in library`);
    continue;
  }
  try {
    const hostingNote = record.licence === "CC BY-NC-SA 4.0"
      ? "Source-linked: the NonCommercial licence does not allow us to host it alongside advertising."
      : "Source-linked because the file is too large for the in-site reader.";
    await createEducationalResource({
      title: record.title,
      resourceType: "textbook",
      curriculum: `OpenStax (${record.licence}, source-linked)`,
      qualification: record.qualification,
      form: record.form,
      subject: record.subject,
      publisher: "OpenStax (Rice University)",
      year: null,
      description: record.description
        ?? `${record.title} is an OpenStax open textbook for ${record.subject}. ${hostingNote} © Rice University / OpenStax.`,
      sourceUrl: detailsUrl(record.slug),
      sourceLabel: `OpenStax book page (${record.licence})`,
      storageKey: null,
      rightsStatus: "link_only",
      status: "draft",
    });
    existingTitles.add(record.title);
    imported += 1;
    console.log(`LINK  ${record.title} → ${detailsUrl(record.slug)}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\nDone. Imported ${imported}, skipped ${skipped}, failed ${failed}.`);
process.exit(failed > 0 ? 1 : 0);
