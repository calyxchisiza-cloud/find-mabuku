import "dotenv/config";
import { closeSync, openSync, unlinkSync, writeSync } from "node:fs";
import { readFile } from "node:fs/promises";
import https from "node:https";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { backendUsage, orderedBackends, storagePutPublic } from "../server/storage";

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const LOCK_PATH = path.resolve("scripts/.tmp-wikibooks.lock");
let lockFd: number;
try {
  lockFd = openSync(LOCK_PATH, "wx");
  writeSync(lockFd, String(process.pid));
} catch {
  console.error(`Another Wikibooks import is already running (${LOCK_PATH}). Delete the lock file if that process is gone.`);
  process.exit(1);
}
let released = false;
function releaseLock() {
  if (released) return;
  released = true;
  try {
    closeSync(lockFd);
  } catch {}
  try {
    unlinkSync(LOCK_PATH);
  } catch {}
}
process.on("exit", releaseLock);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

function httpGetBuffer(url: string, timeoutMs: number, redirects = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { headers: { "User-Agent": "FindMabuku/1.0 (educational library; calyxchisiza@gmail.com)" } },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location && redirects < 3) {
          response.resume();
          const next = new URL(response.headers.location, url).toString();
          resolve(httpGetBuffer(next, timeoutMs, redirects + 1));
          return;
        }
        if (status !== 200) {
          response.resume();
          reject(new Error(`download failed (${status})`));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks)));
        response.on("error", reject);
      },
    );
    request.setTimeout(timeoutMs, () => request.destroy(new Error("download timed out")));
    request.on("error", reject);
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const GIB = 1024 * 1024 * 1024;

type Candidate = {
  title: string;
  subject: string;
  categories: string[];
  file: string;
  url: string | null;
  size: number | null;
  license: string | null;
};

const EXCLUDE = new Set([
  "Accordion",
  "Basic Book Design",
  "Coaching Youth Middle Distance Runners",
  "Find Employment",
  "Lucid Dreaming",
  "Muggles' Guide to Harry Potter",
  "Na'vi/English–Na'vi dictionary/Print version",
  "Spanish by Choice/SpanishPod newbie lesson A0001",
  "Using Wikibooks",
]);

const SUBJECTS: Array<[RegExp, string]> = [
  [/history|archaeolog|historic/i, "History & Humanities"],
  [/medic|health|nurs|pharmac|dent|surg|psychiatr|patholog/i, "Health & Medicine"],
  [/biolog|life sciences|cell biology|botany|zoolog|anatom|physiolog|genetic|ecolog|microbio|neuroscience/i, "Biology"],
  [/chemistr|biochem/i, "Chemistry"],
  [/engineer|robotic|electronic|transportation/i, "Engineering & Technology"],
  [/physic|relativit|quantum|mechanic|optic|thermodynam|acoustic|electromagnet/i, "Physics"],
  [/mathemat|calculus|algebra|geometry|statistic|probability|logic/i, "Mathematics"],
  [/computer|computing|programming|software|algorithm|network|internet|data|database|linux|java|python|c\+\+|ada|perl|php|ruby|haskell|lisp|blender|3d|sql/i, "Computing & Technology"],
  [/econom|business|account|financ|management|marketing|commerce/i, "Business & Economics"],
  [/politic|civic|sociolog|psycholog|philosoph|ethic|law|education|cognit|instruct|rhetoric|anthropolog/i, "Humanities & Social Sciences"],
  [/language|english|french|spanish|german|dutch|arabic|chinese|japanese|linguistic|writing|grammar|literature/i, "Languages & Writing"],
  [/agri|food|environment|earth|climate|geolog|nuclear/i, "Agriculture & Environment"],
  [/art|music|theat|film|photo|game/i, "Arts & Media"],
];

function subjectFor(title: string, categories: string[]) {
  const taxonomy = categories.filter((category) => /^(Subject|Shelf):/.test(category)).join(" ");
  const fromTaxonomy = SUBJECTS.find(([pattern]) => pattern.test(taxonomy))?.[1];
  if (fromTaxonomy) return fromTaxonomy;
  return SUBJECTS.find(([pattern]) => pattern.test(title))?.[1] ?? "General studies";
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const raw = JSON.parse(await readFile(path.resolve("scripts/wikibooks-pdfs.json"), "utf8")) as Candidate[];

const seenUrls = new Set<string>();
const seenTitles = new Set<string>();
const picks: Candidate[] = [];
for (const candidate of raw) {
  if (EXCLUDE.has(candidate.title)) continue;
  if (!candidate.url) continue;
  if (!candidate.license || /NC|NonCommercial/i.test(candidate.license)) continue;
  if ((candidate.size ?? 0) > 80 * 1024 * 1024) continue;
  const baseTitle = candidate.title.split("/")[0].trim().toLowerCase();
  if (/printable version/i.test(candidate.title) && raw.some((other) => other.title.toLowerCase() === baseTitle && other.url)) continue;
  if (seenUrls.has(candidate.url) || seenTitles.has(baseTitle)) continue;
  seenUrls.add(candidate.url);
  seenTitles.add(baseTitle);
  picks.push(candidate);
}

const limit = Number(process.argv[2] ?? "");
if (Number.isFinite(limit) && limit > 0) picks.length = Math.min(picks.length, limit);
console.log(`Ready to import ${picks.length} Wikibooks PDFs (${(picks.reduce((sum, c) => sum + (c.size ?? 0), 0) / 1024 / 1024).toFixed(0)} MB).`);

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db
  .select({ title: educationalResources.title, sourceUrl: educationalResources.sourceUrl })
  .from(educationalResources);
const existingTitles = new Set(existing.map((row) => row.title.trim().toLowerCase()));
const existingSources = new Set(existing.map((row) => (row.sourceUrl ?? "").trim().toLowerCase()));

const b2 = orderedBackends().find((backend) => backend.name === "b2");
if (!b2) throw new Error("Back2 storage is not configured");
const usage = await backendUsage(b2, true);
const reserve = 1.5 * GIB;
if (b2.limitBytes - usage.bytes < reserve) throw new Error("Not enough B2 headroom to start the import");

let imported = 0;
let skipped = 0;
let failed = 0;
let bytes = 0;

for (const candidate of picks) {
  const title = candidate.title.split("/")[0].trim();
  const sourceUrl = `https://en.wikibooks.org/wiki/${encodeURIComponent(candidate.title.replace(/ /g, "_"))}`;
  if (existingTitles.has(title.toLowerCase()) || existingSources.has(sourceUrl.toLowerCase())) {
    skipped += 1;
    console.log(`SKIP  ${title} — already in library`);
    continue;
  }
  const remaining = b2.limitBytes - (usage.bytes + bytes);
  if (remaining < reserve + (candidate.size ?? 0)) {
    console.log(`STOP  storage reserve reached at ${title}`);
    break;
  }
  try {
    console.log(`GET   ${title}`);
    let file: Buffer;
    try {
      file = await httpGetBuffer(candidate.url!, 120_000);
    } catch {
      await sleep(4_000);
      file = await httpGetBuffer(candidate.url!, 120_000);
    }
    if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error(`not a PDF (${file.length} bytes)`);
    if (file.length > 200 * 1024 * 1024) throw new Error(`too large (${(file.length / 1024 / 1024).toFixed(0)} MB)`);

    const subject = subjectFor(title, candidate.categories);
    const secondary = /high school|secondary|gcse|a-level/i.test(`${title} ${candidate.categories.join(" ")}`);
    const storageName = `resources/wikibooks/${slugify(title)}.pdf`;
    const stored = await storagePutPublic(storageName, file, "application/pdf");

    const licence = candidate.license!;
    const description = `Open textbook from Wikibooks covering ${subject.toLowerCase()}. Licensed ${licence}; © Wikibooks contributors, hosted unmodified with attribution. Source page: ${sourceUrl}`;
    await createEducationalResource({
      title,
      resourceType: "textbook",
      curriculum: `Wikibooks (${licence})`,
      qualification: secondary ? "Secondary school" : "College & university",
      form: secondary ? "Forms 3–4" : "Tertiary",
      subject,
      publisher: "Wikibooks contributors",
      year: null,
      description,
      sourceUrl,
      sourceLabel: `Wikibooks PDF (${licence})`,
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
    });

    imported += 1;
    bytes += file.length;
    console.log(`OK    ${title} — ${(file.length / 1024 / 1024).toFixed(1)} MB — ${subject}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${title} — ${error instanceof Error ? error.message : String(error)}`);
  }
  await sleep(1_500);
}

console.log(`\nDone. Imported ${imported}, skipped ${skipped}, failed ${failed}, ${(bytes / 1024 / 1024).toFixed(0)} MB added.`);
process.exit(failed > 0 ? 1 : 0);
