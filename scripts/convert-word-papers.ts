import "dotenv/config";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, or, like } from "drizzle-orm";
import { getDb } from "../server/db";
import { papers } from "../drizzle/schema";
import { storagePutPublic, storageRead } from "../server/storage";

// Past papers uploaded as Word files (.docx / .doc) cannot be shown in the
// in-site PDF reader and get no cover. This converts them with Microsoft Word
// (best fidelity for equations and tables), uploads the PDF and points the
// paper at it. Windows only: needs Word installed.
//
//   npx tsx scripts/convert-word-papers.ts            # download, convert, upload
//   npx tsx scripts/convert-word-papers.ts --dry-run  # download + convert only

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";
const dryRun = process.argv.includes("--dry-run");
const WORK_DIR = path.resolve("imports/word-papers");

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const rows = await db
  .select({ id: papers.id, title: papers.title, storageKey: papers.storageKey })
  .from(papers)
  .where(or(like(papers.storageKey, "%.docx"), like(papers.storageKey, "%.doc")));
console.log(`${rows.length} papers stored as Word files.`);
await mkdir(WORK_DIR, { recursive: true });

// 1. Download the Word files.
for (const row of rows) {
  const ext = path.extname(row.storageKey!).toLowerCase();
  const local = path.join(WORK_DIR, `${row.id}${ext}`);
  if (await stat(local).catch(() => null)) continue;
  try {
    await writeFile(local, await storageRead(row.storageKey!));
  } catch (error) {
    console.error(`DOWNLOAD FAIL ${row.id} ${row.title}: ${(error as Error).message}`);
  }
}

// 2. Convert every Word file in the folder with Word (skips ones already done).
const ps = `
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  Get-ChildItem -LiteralPath '${WORK_DIR.replace(/'/g, "''")}' -File | Where-Object { $_.Extension -in '.docx', '.doc' } | ForEach-Object {
    $pdf = [IO.Path]::ChangeExtension($_.FullName, '.pdf')
    if (Test-Path -LiteralPath $pdf) { return }
    try {
      $doc = $word.Documents.Open($_.FullName, $false, $true, $false)
      $doc.ExportAsFixedFormat($pdf, 17)
      $doc.Close(0)
      Write-Output "converted $($_.Name)"
    } catch { Write-Output "CONVERT FAIL $($_.Name): $($_.Exception.Message)" }
  }
} finally { $word.Quit() }
`;
const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const failures = output.split(/\r?\n/).filter((line) => line.startsWith("CONVERT FAIL"));
console.log(`Word conversion finished${failures.length ? ` with ${failures.length} failures` : ""}.`);
for (const line of failures) console.log(line);

// 3. Upload the PDFs and repoint the papers.
let converted = 0;
let missing = 0;
for (const row of rows) {
  const pdfPath = path.join(WORK_DIR, `${row.id}.pdf`);
  const pdf = await readFile(pdfPath).catch(() => null);
  if (!pdf || pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    missing += 1;
    continue;
  }
  if (dryRun) {
    converted += 1;
    continue;
  }
  const base = row.storageKey!.replace(/^public\//, "").replace(/(_[0-9a-f]{8})?\.(docx|doc)$/i, "");
  const stored = await storagePutPublic(`${base}.pdf`, pdf, "application/pdf");
  await db.update(papers).set({ storageKey: stored.key }).where(eq(papers.id, row.id));
  converted += 1;
  console.log(`PDF  ${row.id} ${row.title} → ${stored.key}`);
}

console.log(`\n${dryRun ? "Dry run: ready" : "Converted"} ${converted}, not converted ${missing}. Original Word files are kept in storage.`);
process.exit(0);
