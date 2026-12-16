// Bulk-uploads every paper from the local archive directly to public storage
// and links each file to its catalogue record in the papers table.
//
// Files are uploaded as "user_owned" (you are the platform owner uploading
// your own curated collection). Each paper becomes immediately visible in the
// public catalog and in-app reader.
//
// Usage:
//   npx tsx scripts/upload-papers-direct.ts <catalogue.json> <archiveRoot> [--dry-run] [--limit=N] [--skip=N]
//
// Options:
//   --dry-run    Print the plan without uploading anything.
//   --limit=N    Stop after uploading N files (useful for testing batches).
//   --skip=N     Skip the first N records (resume after a partial run).

import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { papers, type InsertPaper } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith("--"));
const DRY = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit="));
const skipArg = args.find((a) => a.startsWith("--skip="));
const LIMIT = limitArg ? Number(limitArg.split("=")[1]) : Infinity;
const SKIP = skipArg ? Number(skipArg.split("=")[1]) : 0;

const cataloguePath = positional[0];
const archiveRoot = positional[1];
if (!cataloguePath || !archiveRoot) {
  console.error("Usage: npx tsx scripts/upload-papers-direct.ts <catalogue.json> <archiveRoot> [--dry-run] [--limit=N]");
  process.exit(2);
}

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "paper";
}

type CatalogueRecord = {
  externalId: string;
  title: string;
  qualification: "JCE" | "MSCE";
  form: string;
  subject: string;
  year: number | null;
  paperType: InsertPaper["paperType"];
  description: string;
  sourceUrl: string | null;
  sourceLabel: string;
  originalPath: string | null;
  bytes: number | null;
  sha256: string | null;
  pages: number | null;
  sourceCreatedAt: string | null;
};

const catalogue = JSON.parse(await readFile(cataloguePath, "utf8")) as { records: CatalogueRecord[] };
const allRecords = catalogue.records;

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not configured or unreachable");

// Build a map of sourceUrl → existing paper row for fast lookup
const existingPapers = await db.select({
  id: papers.id,
  sourceUrl: papers.sourceUrl,
  storageKey: papers.storageKey,
  rightsStatus: papers.rightsStatus,
  status: papers.status,
}).from(papers);

const bySourceUrl = new Map(existingPapers.map((p) => [p.sourceUrl, p]));

// Filter to records that have a local file path and need uploading
const needsUpload = allRecords
  .filter((r) => {
    if (!r.originalPath) return false;
    const existing = r.sourceUrl ? bySourceUrl.get(r.sourceUrl) : undefined;
    // Skip if already has a public file attached
    if (existing?.storageKey && !existing.storageKey.startsWith("private/")) return false;
    return true;
  });

const selected = needsUpload.slice(SKIP, SKIP + LIMIT);
const totalBytes = selected.reduce((s, r) => s + (r.bytes ?? 0), 0);

console.log(`Catalogue records:    ${allRecords.length}`);
console.log(`Need upload:          ${needsUpload.length}`);
console.log(`Skipping first:       ${SKIP}`);
console.log(`This batch:           ${selected.length} (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`);
console.log(`Already have a file:  ${allRecords.length - needsUpload.length}`);
console.log("");

if (DRY) {
  for (const r of selected.slice(0, 10)) {
    const existing = r.sourceUrl ? bySourceUrl.get(r.sourceUrl) : undefined;
    console.log(`PLAN  [${existing ? "UPDATE" : "INSERT"}]  ${r.qualification} ${r.form} | ${r.subject} | ${r.year ?? "-"} | ${r.title}`);
  }
  if (selected.length > 10) console.log(`...and ${selected.length - 10} more`);
  console.log("\nDry run complete — nothing uploaded.");
  process.exit(0);
}

let uploaded = 0;
let updated = 0;
let inserted = 0;
let skipped = 0;
let failed = 0;
let totalMB = 0;
const failures: string[] = [];

for (const record of selected) {
  if (!record.originalPath) { skipped++; continue; }

  const filePath = path.join(archiveRoot, record.originalPath);
  if (!existsSync(filePath)) {
    console.log(`SKIP  ${record.title} — file not found: ${filePath}`);
    skipped++;
    continue;
  }

  let buffer: Buffer;
  try {
    const info = await stat(filePath);
    if (info.size === 0) throw new Error("file is empty");
    buffer = await readFile(filePath);
  } catch (error) {
    const note = error instanceof Error ? error.message : String(error);
    console.log(`SKIP  ${record.title} — ${note}`);
    skipped++;
    continue;
  }

  // Verify SHA-256 if available
  if (record.sha256) {
    const actual = createHash("sha256").update(buffer).digest("hex");
    if (actual !== record.sha256) {
      console.log(`WARN  ${record.title} — hash mismatch (continuing anyway)`);
    }
  }

  const ext = path.extname(record.originalPath).slice(1).toLowerCase() || "pdf";
  const contentType = MIME[ext] ?? "application/octet-stream";
  const slug = slugify(record.title);
  const storageKey = `papers/msce-library/${record.externalId}/${slug}.${ext}`;

  try {
    const stored = await storagePutPublic(storageKey, buffer, contentType);
    const existing = record.sourceUrl ? bySourceUrl.get(record.sourceUrl) : undefined;

    if (existing) {
      await db.update(papers).set({
        storageKey: stored.key,
        rightsStatus: "user_owned",
        status: "published",
        pageCount: record.pages ?? existing.pageCount ?? null,
      }).where(eq(papers.id, existing.id));
      updated++;
    } else {
      await db.insert(papers).values({
        title: record.title,
        qualification: record.qualification,
        form: record.form,
        subject: record.subject,
        year: record.year,
        paperType: record.paperType,
        description: record.description,
        sourceUrl: record.sourceUrl,
        sourceLabel: record.sourceLabel,
        storageKey: stored.key,
        rightsStatus: "user_owned",
        status: "published",
        uploaderUserId: null,
        pageCount: record.pages ?? null,
        createdAt: record.sourceCreatedAt ? new Date(record.sourceCreatedAt) : new Date(),
      });
      inserted++;
    }

    uploaded++;
    totalMB += buffer.byteLength / 1024 / 1024;
    const mb = (buffer.byteLength / 1024 / 1024).toFixed(1);
    const action = existing ? "UPDATE" : "INSERT";
    console.log(`OK    [${action}] ${record.title} → ${stored.key} (${mb} MB) [${uploaded}/${selected.length}]`);
  } catch (error) {
    failed++;
    const note = error instanceof Error ? error.message : String(error);
    failures.push(`${record.title}: ${note}`);
    console.error(`FAIL  ${record.title} — ${note}`);
  }
}

console.log(`\n${"─".repeat(60)}`);
console.log(`Uploaded:  ${uploaded}  (${totalMB.toFixed(1)} MB)`);
console.log(`Updated DB records:  ${updated}`);
console.log(`Inserted DB records: ${inserted}`);
console.log(`Skipped (no file):   ${skipped}`);
console.log(`Failed:              ${failed}`);
if (failures.length > 0) {
  console.log("\nFailures:");
  for (const f of failures.slice(0, 20)) console.log(`  - ${f}`);
}
process.exit(failed > 0 ? 1 : 0);
