// Bulk-approves all staged papers in the paperStaging table.
//
// For each staged record:
//   - If the matched paper in `papers` already has a public storageKey
//     (uploaded directly earlier): skip the re-upload, just mark approved.
//   - Otherwise: copy the file from private storage to public and update the
//     papers record exactly like the normal approveStagingRecord flow.
//
// Usage: npx tsx scripts/bulk-approve-staged.ts [--dry-run] [--limit=N]

import "dotenv/config";
import { eq, and, isNull } from "drizzle-orm";
import { getDb, findPaperBySourceUrl } from "../server/db";
import { paperStaging, papers, type InsertPaper } from "../drizzle/schema";
import { storagePutPublic, storageRead } from "../server/storage";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit="));
const LIMIT = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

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

// Load all staged records
const stagedAll = await db.select().from(paperStaging).where(eq(paperStaging.status, "staged"));
const selected = stagedAll.slice(0, LIMIT);

const totalBytes = selected.reduce((s, r) => s + (r.bytes ?? 0), 0);
console.log(`Staged records total:  ${stagedAll.length}`);
console.log(`This batch:            ${selected.length} (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`);

if (DRY) {
  for (const r of selected.slice(0, 10)) {
    console.log(`PLAN  ${r.qualification} | ${r.form} | ${r.subject} | ${r.year ?? "-"} | ${r.title}`);
  }
  if (selected.length > 10) console.log(`...and ${selected.length - 10} more`);
  console.log("\nDry run — nothing changed.");
  process.exit(0);
}

let approved = 0;
let skipped = 0; // already has public file, just mark approved
let uploaded = 0;
let failed = 0;
const failures: string[] = [];

for (const item of selected) {
  try {
    // Find or look up the paper record by sourceUrl
    const existing = item.sourceUrl ? await findPaperBySourceUrl(item.sourceUrl) : null;

    // If the paper already has a public storageKey, skip re-uploading
    const alreadyPublic = existing?.storageKey && !existing.storageKey.startsWith("private/");

    let storageKey: string;
    let paperId = item.paperId ?? null;

    if (alreadyPublic && existing) {
      // Paper already has a public file — just reuse it, no upload needed
      storageKey = existing.storageKey!;
      paperId = existing.id;
      skipped++;
    } else {
      // Need to copy from private → public storage
      if (!item.storageKey.startsWith("private/")) {
        throw new Error(`Expected private/ key but got: ${item.storageKey}`);
      }

      const file = await storageRead(item.storageKey);
      const extension = fileExtension(item.storageKey);
      const contentType = MIME[extension] ?? "application/octet-stream";
      const slug = slugify(item.title);
      const stored = await storagePutPublic(
        `papers/msce-library/${item.externalId}/${slug}.${extension}`,
        file,
        contentType
      );
      storageKey = stored.key;
      uploaded++;

      if (existing) {
        // Update existing paper with the new public file
        await db.update(papers).set({
          storageKey,
          rightsStatus: "permission_cleared",
          status: "published",
          pageCount: item.pages ?? existing.pageCount ?? null,
        }).where(eq(papers.id, existing.id));
        paperId = existing.id;
      } else if (!paperId) {
        // Create a new paper record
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
          storageKey,
          rightsStatus: "permission_cleared",
          status: "published",
          uploaderUserId: null,
          pageCount: item.pages ?? null,
        });
        paperId = Number(inserted[0].insertId);
      }
    }

    // Mark staging record as approved
    await db.update(paperStaging).set({
      status: "approved",
      paperId,
      reviewedBy: null,
      reviewedAt: new Date(),
    }).where(eq(paperStaging.id, item.id));

    approved++;
    const action = alreadyPublic ? "SKIP_UPLOAD" : "UPLOADED";
    if (approved % 50 === 0 || approved <= 5) {
      console.log(`OK [${action}] [${approved}/${selected.length}] ${item.title.slice(0, 60)}`);
    }
  } catch (error) {
    failed++;
    const note = error instanceof Error ? error.message : String(error);
    failures.push(`${item.title}: ${note}`);
    console.error(`FAIL  ${item.title} — ${note}`);
  }
}

console.log(`\n${"─".repeat(60)}`);
console.log(`Approved total:     ${approved}`);
console.log(`  Already had file: ${skipped} (no re-upload needed)`);
console.log(`  Uploaded new:     ${uploaded}`);
console.log(`Failed:             ${failed}`);
if (failures.length > 0) {
  console.log("\nFailures:");
  for (const f of failures.slice(0, 20)) console.log(`  - ${f}`);
}
process.exit(failed > 0 ? 1 : 0);
