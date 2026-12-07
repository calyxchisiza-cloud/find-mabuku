import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";
import { programmeLabel, programmes, type ProgrammeId } from "../client/src/components/library/programmes";
import { coverForPdf, designedCover } from "./cover-art";

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const CACHE_DIR = path.resolve("imports/programme-books");
const COVER_DIR = path.resolve("client/public/covers");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const CONCURRENCY = Number(process.env.IMPORT_CONCURRENCY ?? 2);

type ManifestBook = {
  programme: ProgrammeId;
  title: string;
  publisher: string;
  pdfUrl: string;
  sourcePage?: string;
  licence: string;
  year?: number;
  description?: string;
  form?: string;
};

const manifestPath = path.resolve(process.argv[2] ?? "scripts/programme-books.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as ManifestBook[];
const validProgrammes = new Set(programmes.map((programme) => programme.id));
const invalid = manifest.filter((book) => !validProgrammes.has(book.programme));
if (invalid.length) throw new Error(`Unknown programme ids: ${invalid.map((book) => book.programme).join(", ")}`);

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 72);
}

function stripTags(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&#\d+;/g, "'").replace(/\s+/g, " ").trim();
}

async function download(url: string, cacheName: string, referer?: string): Promise<Buffer> {
  await mkdir(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, cacheName);
  const cached = await readFile(cachePath).catch(() => null);
  if (cached?.subarray(0, 5).toString("latin1") === "%PDF-") {
    console.log(`  cached ${cacheName} (${(cached.length / 1048576).toFixed(1)} MB)`);
    return cached;
  }
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/pdf,text/html;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          ...(referer ? { Referer: referer } : {}),
        },
        redirect: "follow",
        signal: AbortSignal.timeout(300_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const file = Buffer.from(await response.arrayBuffer());
      if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error(`not a PDF (${file.length} bytes)`);
      await writeFile(cachePath, file);
      console.log(`  saved  ${cacheName} (${(file.length / 1048576).toFixed(1)} MB)`);
      return file;
    } catch (error) {
      lastError = error;
      console.log(`  retry ${attempt}/3 ${cacheName}: ${error instanceof Error ? error.message : error}`);
      await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 5000 : 15000));
    }
  }
  throw lastError;
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");

const existing = await db
  .select({ id: educationalResources.id, title: educationalResources.title, storageKey: educationalResources.storageKey, sourceUrl: educationalResources.sourceUrl, status: educationalResources.status })
  .from(educationalResources);
const byTitle = new Map(existing.map((row) => [row.title.trim().toLowerCase(), row]));
const existingKeys = new Set(existing.map((row) => (row.storageKey ?? "").toLowerCase()));
const existingSources = new Set(existing.map((row) => (row.sourceUrl ?? "").toLowerCase()));

const queue = manifest.filter((book) => {
  const key = `resources/programme-${book.programme}-${slug(book.title)}.pdf`.toLowerCase();
  if (existingKeys.has(key)) return false;
  if (existingSources.has(book.pdfUrl.toLowerCase())) return false;
  const row = byTitle.get(book.title.trim().toLowerCase());
  if (row?.status === "published" && row.storageKey) return false;
  return true;
});
console.log(`${manifest.length} books in manifest, ${queue.length} to import, ${manifest.length - queue.length} already hosted or duplicated.\n`);

let imported = 0;
let adopted = 0;
let scanned = 0;
let designed = 0;
let failed = 0;
let totalBytes = 0;
const failures: string[] = [];

async function importBook(book: ManifestBook) {
  const storageName = `resources/programme-${book.programme}-${slug(book.title)}.pdf`;
  console.log(`FETCH ${book.title} [${book.programme}]`);
  const file = await download(book.pdfUrl, `${book.programme}-${slug(book.title)}.pdf`, book.sourcePage);
  const stored = await storagePutPublic(storageName, file, "application/pdf");
  const description = (book.description ?? `${book.title}, published by ${book.publisher}. Hosted unmodified under ${book.licence}.`).slice(0, 500);
  const fields = {
    title: book.title,
    resourceType: "textbook" as const,
    curriculum: `${book.publisher} (${book.licence})`,
    qualification: "University",
    form: book.form ?? "Year 1",
    subject: programmeLabel(book.programme),
    publisher: book.publisher,
    year: book.year ?? null,
    description,
    sourceUrl: book.pdfUrl,
    sourceLabel: `${book.publisher} (${book.licence})`,
    storageKey: stored.key,
    rightsStatus: "permission_cleared" as const,
    status: "published" as const,
  };
  const row = byTitle.get(book.title.trim().toLowerCase());
  let id: number;
  if (row && !row.storageKey) {
    await db.update(educationalResources).set(fields).where(eq(educationalResources.id, row.id));
    id = row.id;
    adopted += 1;
  } else if (row && row.storageKey) {
    console.log(`  skip  ${book.title} (already hosted as resource ${row.id})`);
    return;
  } else {
    id = await createEducationalResource(fields);
  }
  let cover: Buffer;
  let isScan = false;
  try {
    const rendered = await coverForPdf(file, { itemType: "resource", id, title: book.title, subject: programmeLabel(book.programme), label: book.form ?? "Year 1" });
    cover = rendered.jpg;
    isScan = rendered.scanned;
  } catch {
    cover = designedCover({ itemType: "resource", id, title: book.title, subject: programmeLabel(book.programme), label: book.form ?? "Year 1" });
  }
  await mkdir(COVER_DIR, { recursive: true });
  await writeFile(path.join(COVER_DIR, `resource-${id}.jpg`), cover);
  if (isScan) scanned += 1;
  else designed += 1;
  imported += 1;
  totalBytes += file.length;
  existingKeys.add(stored.key.toLowerCase());
  existingSources.add(book.pdfUrl.toLowerCase());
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
console.log(`\nImported ${imported} books (${adopted} adopted drafts; ${scanned} scanned covers, ${designed} designed), ${failed} failed, ${(totalBytes / 1048576).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(0)}s`);
if (failures.length) console.log(`Failures:\n${failures.join("\n")}`);
const published = await db.select({ n: sql<number>`count(*)` }).from(educationalResources).where(eq(educationalResources.status, "published"));
console.log(`Published resources now: ${published[0].n}`);
process.exit(failed ? 1 : 0);
