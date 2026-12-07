// Copy the audited archive into private staging storage.
//
// Rights are unconfirmed, so every file lands under a `private/` key via
// storagePutPrivate() and its metadata goes to the paperStaging table. Nothing
// here touches public papers, and no public route can serve a `private/` key.
// Approval happens later, per document, in the admin console.
//
// Usage: npx tsx scripts/stage-paper-archive.ts <paper-catalogue.json> <archiveRoot> [--dry-run] [--limit=N]

import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { createStagingRecord, getStagedExternalIds } from "../server/db";
import { storagePutPrivate } from "../server/storage";

type CatalogueRecord = {
  externalId: string;
  title: string;
  qualification: string;
  form: string;
  subject: string;
  year: number | null;
  paperType: "question_paper" | "answer_key" | "marking_scheme" | "mock_paper" | "study_notes";
  description: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  originalPath: string;
  pages: number | null;
  bytes: number;
  sha256: string;
};

const args = process.argv.slice(2);
const positional = args.filter((arg) => !arg.startsWith("--"));
const DRY = args.includes("--dry-run");
const limitArg = args.find((arg) => arg.startsWith("--limit="));
const LIMIT = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

const cataloguePath = positional[0];
const archiveRoot = positional[1];
if (!cataloguePath || !archiveRoot) {
  console.error("Usage: npx tsx scripts/stage-paper-archive.ts <paper-catalogue.json> <archiveRoot> [--dry-run] [--limit=N]");
  process.exit(2);
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const catalogue = JSON.parse(await readFile(cataloguePath, "utf8")) as { records: CatalogueRecord[] };
const records = catalogue.records;
const already = await getStagedExternalIds();
const pending = records.filter((record) => !already.has(record.externalId));
const selected = pending.slice(0, LIMIT);

const totalBytes = selected.reduce((sum, record) => sum + record.bytes, 0);
console.log(`Catalogue: ${records.length} records; already staged: ${already.size}; to stage now: ${selected.length} (${(totalBytes / 1048576).toFixed(1)} MB)`);

if (DRY) {
  for (const record of selected) {
    console.log(`PLAN  ${record.qualification} | ${record.title} | ${record.form} | ${record.year ?? "-"} | ${record.originalPath}`);
  }
  process.exit(0);
}

let staged = 0;
let skipped = 0;
let failed = 0;
let bytes = 0;
const failures: string[] = [];

for (const record of selected) {
  const source = path.join(archiveRoot, record.originalPath);
  let buffer: Buffer;
  try {
    const info = await stat(source);
    if (info.size === 0) throw new Error("file is empty");
    buffer = await readFile(source);
  } catch (error) {
    skipped += 1;
    const note = error instanceof Error ? error.message : String(error);
    console.log(`SKIP  ${record.title} — ${note}`);
    continue;
  }

  const actualSha = createHash("sha256").update(buffer).digest("hex");
  const shaMismatch = actualSha !== record.sha256;
  const sizeMismatch = buffer.byteLength !== record.bytes;
  if (shaMismatch || sizeMismatch) {
    console.log(`WARN  ${record.title} — ${shaMismatch ? "hash" : "size"} differs from audit (audited ${record.bytes} B, found ${buffer.byteLength} B)`);
  }

  const extension = path.extname(record.originalPath).slice(1).toLowerCase() || "pdf";
  const fileName = path.basename(record.originalPath);
  const key = `papers/staging/${record.externalId}/${fileName}`;

  try {
    const stored = await storagePutPrivate(key, buffer, MIME_BY_EXTENSION[extension] ?? "application/octet-stream");
    await createStagingRecord({
      externalId: record.externalId,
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
      sha256: actualSha,
      bytes: buffer.byteLength,
      pages: record.pages,
      originalPath: record.originalPath,
      status: "staged",
    });
    staged += 1;
    bytes += buffer.byteLength;
    console.log(`OK    ${record.title} -> ${stored.key} (${(buffer.byteLength / 1048576).toFixed(1)} MB)`);
  } catch (error) {
    failed += 1;
    const note = error instanceof Error ? error.message : String(error);
    failures.push(`${record.title}: ${note}`);
    console.error(`FAIL  ${record.title} — ${note}`);
  }
}

console.log(`\nStaged ${staged}, skipped ${skipped}, failed ${failed}. Uploaded ${(bytes / 1048576).toFixed(1)} MB.`);
if (failures.length > 0) {
  console.log("Failures:");
  for (const failure of failures.slice(0, 20)) console.log(`  - ${failure}`);
}
process.exit(failed > 0 ? 1 : 0);
