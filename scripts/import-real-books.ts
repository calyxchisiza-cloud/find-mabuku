import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, like, sql } from "drizzle-orm";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";
import { coverForPdf, designedCover } from "./cover-art";

// New books go straight to B2 so Supabase keeps headroom for small uploads.
process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const CACHE_DIR = path.resolve("imports/real-books");
const COVER_DIR = path.resolve("client/public/covers");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const CONCURRENCY = 2;

type Book = {
  title: string;
  subject: string;
  form: string;
  qualification: string;
  resourceType: "textbook" | "teacher_guide";
  pdfUrl: string;
  cacheName: string;
  storageName: string;
  sourceLabel: string;
  curriculum: string;
  publisher: string;
  year?: number | null;
  description: string;
};

const openStax: Array<{ slug: string; subject: string; form: string }> = [
  { slug: "algebra-and-trigonometry", subject: "Mathematics", form: "Year 1" },
  { slug: "american-government-3e", subject: "Government", form: "Year 1" },
  { slug: "anatomy-and-physiology", subject: "Anatomy & Physiology", form: "Year 1" },
  { slug: "astronomy", subject: "Astronomy", form: "Year 1" },
  { slug: "biology", subject: "Biology", form: "Year 1" },
  { slug: "chemistry", subject: "Chemistry", form: "Year 1" },
  { slug: "chemistry-atoms-first", subject: "Chemistry", form: "Year 1" },
  { slug: "college-algebra-corequisite-support", subject: "Mathematics", form: "Year 1" },
  { slug: "college-physics", subject: "Physics", form: "Year 1" },
  { slug: "elementary-algebra", subject: "Mathematics", form: "Year 1" },
  { slug: "intermediate-algebra", subject: "Mathematics", form: "Year 1" },
  { slug: "prealgebra", subject: "Mathematics", form: "Year 1" },
  { slug: "precalculus", subject: "Mathematics", form: "Year 1" },
];

function stripTags(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&#\d+;/g, "'").replace(/\s+/g, " ").trim();
}

async function download(url: string, cacheName: string): Promise<Buffer> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, cacheName);
  const cached = await readFile(cachePath).catch(() => null);
  if (cached) {
    console.log(`  cached ${cacheName} (${(cached.length / 1048576).toFixed(1)} MB)`);
    return cached;
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(300_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const file = Buffer.from(await response.arrayBuffer());
      if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error(`not a PDF (${file.length} bytes)`);
      await writeFile(cachePath, file);
      console.log(`  saved  ${cacheName} (${(file.length / 1048576).toFixed(1)} MB)`);
      return file;
    } catch (error) {
      lastError = error;
      console.log(`  retry ${attempt}/3 ${cacheName}: ${error instanceof Error ? error.message : error}`);
      await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
    }
  }
  throw lastError;
}

async function openStaxBook(slug: string, subject: string, form: string): Promise<Book> {
  const response = await fetch(`https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&slug=${slug}&fields=title,pdf_url,description,publish_date`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`OpenStax metadata HTTP ${response.status}`);
  const book = (await response.json()).items?.[0];
  if (!book?.pdf_url) throw new Error("OpenStax entry has no PDF");
  const description = stripTags(book.description ?? "").slice(0, 420);
  return {
    title: book.title,
    subject,
    form,
    qualification: "University",
    resourceType: "textbook",
    pdfUrl: book.pdf_url,
    cacheName: `openstax-${slug}.pdf`,
    storageName: `resources/openstax-${slug}.pdf`,
    sourceLabel: "OpenStax official PDF (CC BY 4.0)",
    curriculum: "OpenStax (CC BY 4.0)",
    publisher: "OpenStax (Rice University)",
    year: book.publish_date ? Number(String(book.publish_date).slice(0, 4)) : null,
    description: `${description} Hosted unmodified (CC BY 4.0); © Rice University / OpenStax.`,
  };
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");

const removed = await db
  .update(educationalResources)
  .set({ status: "draft" })
  .where(and(like(educationalResources.sourceLabel, "Wikibooks PDF%"), eq(educationalResources.status, "published")));
console.log(`Wikibooks items removed from the catalogue: ${removed[0].affectedRows ?? 0}`);

const existing = await db
  .select({ id: educationalResources.id, title: educationalResources.title, storageKey: educationalResources.storageKey, status: educationalResources.status })
  .from(educationalResources);
const byTitle = new Map(existing.map((row) => [row.title.trim().toLowerCase(), row]));
const existingKeys = new Set(existing.map((row) => (row.storageKey ?? "").toLowerCase()));

const books: Book[] = [];
for (const entry of openStax) books.push(await openStaxBook(entry.slug, entry.subject, entry.form));

// A title already hosted and published is done. A title that exists as a
// link-only draft is adopted in place so the catalogue keeps one row per book.
const queue = books.filter((book) => {
  const row = byTitle.get(book.title.trim().toLowerCase());
  if (row?.status === "published" && row.storageKey) return false;
  return !existingKeys.has(book.storageName.toLowerCase());
});
console.log(`${books.length} real books selected, ${queue.length} to import, ${books.length - queue.length} already hosted.\n`);

let imported = 0;
let adopted = 0;
let scanned = 0;
let designed = 0;
let failed = 0;
let totalBytes = 0;
const failures: string[] = [];

async function importBook(book: Book) {
  console.log(`FETCH ${book.title}`);
  const file = await download(book.pdfUrl, book.cacheName);
  const stored = await storagePutPublic(book.storageName, file, "application/pdf");
  const fields = {
    title: book.title,
    resourceType: book.resourceType,
    curriculum: book.curriculum,
    qualification: book.qualification,
    form: book.form,
    subject: book.subject,
    publisher: book.publisher,
    year: book.year ?? null,
    description: book.description,
    sourceUrl: book.pdfUrl,
    sourceLabel: book.sourceLabel,
    storageKey: stored.key,
    rightsStatus: "permission_cleared" as const,
    status: "published" as const,
  };
  const row = byTitle.get(book.title.trim().toLowerCase());
  let id: number;
  if (row) {
    await db.update(educationalResources).set(fields).where(eq(educationalResources.id, row.id));
    id = row.id;
    adopted += 1;
  } else {
    id = await createEducationalResource(fields);
  }
  let cover: Buffer;
  let isScan = false;
  try {
    const rendered = await coverForPdf(file, { itemType: "resource", id, title: book.title, subject: book.subject, label: book.form });
    cover = rendered.jpg;
    isScan = rendered.scanned;
  } catch {
    cover = designedCover({ itemType: "resource", id, title: book.title, subject: book.subject, label: book.form });
  }
  await mkdir(COVER_DIR, { recursive: true });
  await writeFile(path.join(COVER_DIR, `resource-${id}.jpg`), cover);
  if (isScan) scanned += 1;
  else designed += 1;
  imported += 1;
  totalBytes += file.length;
  existingKeys.add(stored.key.toLowerCase());
  console.log(`  HOSTED resource ${id}${row ? " (adopted link-only draft)" : ""} — ${(file.length / 1048576).toFixed(1)} MB — ${stored.key} — cover ${isScan ? "scanned" : "designed"}`);
}

async function worker() {
  for (;;) {
    const book = queue.shift();
    if (!book) return;
    try {
      await importBook(book);
    } catch (error) {
      failed += 1;
      failures.push(`${book.title}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(`  FAIL ${book.title}: ${error instanceof Error ? error.message : error}`);
    }
  }
}

const started = Date.now();
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
console.log(`\nImported ${imported} real books (${adopted} adopted drafts; ${scanned} scanned covers, ${designed} designed), ${failed} failed, ${(totalBytes / 1048576).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(0)}s`);
if (failures.length) console.log(`Failures:\n${failures.join("\n")}`);
const published = await db.select({ n: sql<number>`count(*)` }).from(educationalResources).where(eq(educationalResources.status, "published"));
console.log(`Published resources now: ${published[0].n}`);
process.exit(failed ? 1 : 0);
