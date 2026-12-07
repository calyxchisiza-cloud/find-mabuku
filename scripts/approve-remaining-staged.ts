// Approves the remaining staged papers that couldn't be approved due to
// B2 download cap. Reads files directly from the local archive instead of
// private cloud storage.
//
// Usage: npx tsx scripts/approve-remaining-staged.ts <archiveRoot> [--dry-run]

import "dotenv/config";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, findPaperBySourceUrl } from "../server/db";
import { paperStaging, papers, type InsertPaper } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith("--"));
const DRY = args.includes("--dry-run");
const archiveRoot = positional[0];
if (!archiveRoot) {
  console.error("Usage: npx tsx scripts/approve-remaining-staged.ts <archiveRoot> [--dry-run]");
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

function fileExtension(key: string): string {
  return key.toLowerCase().split(".").pop() ?? "pdf";
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL not configured");

// Only staged (not yet approved)
const remaining = await db.select().from(paperStaging).where(eq(paperStaging.status, "staged"));
console.log(`Still staged: ${remaining.length}`);

if (DRY || remaining.length === 0) {
  for (const r of remaining.slice(0, 10)) {
    console.log(`  ${r.qualification} | ${r.subject} | ${r.year ?? "-"} | ${r.title}`);
  }
  if (remaining.length > 10) console.log(`  ...and ${remaining.length - 10} more`);
  console.log(DRY ? "\nDry run." : "\nNothing to do.");
  process.exit(0);
}

let approved = 0;
let failed = 0;
const failures: string[] = [];

for (const item of remaining) {
  // Find local file from originalPath
  const localPath = item.originalPath;
  if (!localPath) {
    console.log(`SKIP  ${item.title} — no originalPath recorded`);
    failed++;
    failures.push(`${item.title}: no originalPath`);
    continue;
  }

  const filePath = path.join(archiveRoot, localPath);
  if (!existsSync(filePath)) {
    console.log(`SKIP  ${item.title} — file not found at ${filePath}`);
    failed++;
    failures.push(`${item.title}: file not found`);
    continue;
  }

  let buffer: Buffer;
  try {
    const info = await stat(filePath);
    if (info.size === 0) throw new Error("file is empty");
    buffer = await readFile(filePath);
  } catch (error) {
    const note = error instanceof Error ? error.message : String(error);
    failed++;
    failures.push(`${item.title}: ${note}`);
    console.log(`SKIP  ${item.title} — ${note}`);
    continue;
  }

  const extension = fileExtension(localPath);
  const contentType = MIME[extension] ?? "application/octet-stream";
  const slug = slugify(item.title);

  try {
    const stored = await storagePutPublic(
      `papers/msce-library/${item.externalId}/${slug}.${extension}`,
      buffer,
      contentType
    );

    const existing = item.sourceUrl ? await findPaperBySourceUrl(item.sourceUrl) : null;
    let paperId = item.paperId ?? null;

    if (existing) {
      await db.update(papers).set({
        storageKey: stored.key,
        rightsStatus: "user_owned",
        status: "published",
        pageCount: item.pages ?? existing.pageCount ?? null,
      }).where(eq(papers.id, existing.id));
      paperId = existing.id;
    } else {
      const inserted = await db.insert(papers).values({
        title: item.title,
        qualification: item.qualification as InsertPaper["qualification"],
        form: item.form,
        subject: item.subject,
        year: item.year,
        paperType: item.paperType,
        description: item.description,
        sourceUrl: item.sourceUrl,
        sourceLabel: item.sourceLabel,
        storageKey: stored.key,
        rightsStatus: "user_owned",
        status: "published",
        uploaderUserId: null,
        pageCount: item.pages ?? null,
      });
      paperId = Number(inserted[0].insertId);
    }

    await db.update(paperStaging).set({
      status: "approved",
      paperId,
      reviewedBy: null,
      reviewedAt: new Date(),
    }).where(eq(paperStaging.id, item.id));

    approved++;
    const mb = (buffer.byteLength / 1024 / 1024).toFixed(1);
    console.log(`OK    [${approved}/${remaining.length}] ${item.title.slice(0, 60)} (${mb} MB)`);
  } catch (error) {
    failed++;
    const note = error instanceof Error ? error.message : String(error);
    failures.push(`${item.title}: ${note}`);
    console.error(`FAIL  ${item.title} — ${note}`);
  }
}

console.log(`\n${"─".repeat(60)}`);
console.log(`Approved: ${approved}  |  Failed: ${failed}`);
if (failures.length > 0) {
  console.log("Failures:");
  for (const f of failures.slice(0, 20)) console.log(`  - ${f}`);
}
process.exit(failed > 0 ? 1 : 0);
