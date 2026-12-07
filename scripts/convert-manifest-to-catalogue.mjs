// Converts the MSCE_JCE_Papers manifest.json (from msceandjcelibrary.com)
// directly into the paper-catalogue.json format expected by import-msce-library.ts
// Bypasses the full audit (which requires `unzip` on Linux) and uses manifest
// metadata + SHA-256 checksums that were verified at download time.
//
// Usage: node scripts/convert-manifest-to-catalogue.mjs <manifest.json> <outDir>

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const [, , manifestPath, outDirArg] = process.argv;
if (!manifestPath) {
  console.error("Usage: node scripts/convert-manifest-to-catalogue.mjs <manifest.json> <outDir>");
  process.exit(1);
}
const outDir = outDirArg ?? path.dirname(manifestPath);

const SUBJECT_RENAMES = new Map([["Social Affairs", "Social and Life Skills"]]);

function classifyPaperType(title) {
  const t = (title ?? "").toLowerCase();
  if (/\bmarking\s*scheme|\bms\b|marking guide/.test(t)) return "marking_scheme";
  if (/answer\s*(key|sheet)/.test(t)) return "answer_key";
  if (/\bmock\b/.test(t)) return "mock_paper";
  if (/notes?|pamphlet|book|guide|syllabus/.test(t)) return "study_notes";
  return "question_paper";
}

function tidyTitle(raw) {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .replace(/\bJce\b|\bJCE\b/g, "JCE")
    .replace(/\bMsce\b|\bMSCE\b/g, "MSCE")
    .replace(/\bManeb\b|\bMANEB\b/g, "MANEB")
    .replace(/\s*-\s*-\s*/g, " – ")
    .trim()
    .slice(0, 255);
}

const PAPER_TYPE_LABELS = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock examination paper",
  study_notes: "Study notes",
};

function descriptionFor(qualification, subject, year, paperType) {
  const kind = PAPER_TYPE_LABELS[paperType] ?? "Examination paper";
  const when = year ? `${year} ` : "";
  const mock = paperType === "mock_paper" ? " School mock, not a national examination." : "";
  return `${when}${qualification} ${subject} ${kind.toLowerCase()}.${mock} Catalogue record only — the original library hosts the file and controls access. Find Mabuku does not host, edit or endorse this paper.`.replace(/\s+/g, " ").trim();
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const rows = Array.isArray(manifest) ? manifest : manifest.items ?? [];

const seenSource = new Set();
const records = [];
let skippedPremium = 0;
let skippedDuplicate = 0;

for (const row of rows) {
  if (row.is_premium) { skippedPremium++; continue; }
  if (row.download_status !== "downloaded") continue;
  const sourceUrl = row.source_page ?? null;
  if (!sourceUrl) continue;
  if (seenSource.has(sourceUrl)) { skippedDuplicate++; continue; }
  seenSource.add(sourceUrl);

  const qualification = row.level === "JCE" || row.level === "MSCE" ? row.level : "MSCE";
  const form = row.form ?? (qualification === "JCE" ? "Form 2" : "Form 4");
  const subject = SUBJECT_RENAMES.get(row.subject_name) ?? row.subject_name ?? "General";
  const year = Number.isInteger(Number(row.year)) && Number(row.year) >= 1950 ? Number(row.year) : null;
  const paperType = classifyPaperType(row.title);

  records.push({
    externalId: row.id,
    title: tidyTitle(row.title),
    qualification,
    form,
    subject,
    year,
    paperType,
    description: descriptionFor(qualification, subject, year, paperType),
    sourceUrl,
    sourceLabel: "MSCE & JCE Library",
    rightsStatus: "link_only",
    status: "published",
    availability: "source_link",
    originalPath: row.local_path ?? null,
    sourceCreatedAt: row.created_at ?? null,
    pages: null,
    bytes: row.file_size ?? null,
    sha256: row.sha256 ?? null,
    auditFlags: [],
  });
}

records.sort((a, b) =>
  (b.year ?? 0) - (a.year ?? 0) ||
  a.qualification.localeCompare(b.qualification) ||
  a.subject.localeCompare(b.subject) ||
  a.title.localeCompare(b.title)
);

const stats = {
  generatedAt: new Date().toISOString(),
  source: "MSCE & JCE Library (msceandjcelibrary.com)",
  rights: "link_only — metadata and original source links only; no files hosted",
  total: rows.length,
  imported: records.length,
  skippedPremium,
  skippedDuplicate,
  byLevel: records.reduce((acc, r) => ((acc[r.qualification] = (acc[r.qualification] ?? 0) + 1), acc), {}),
  byPaperType: records.reduce((acc, r) => ((acc[r.paperType] = (acc[r.paperType] ?? 0) + 1), acc), {}),
  bySubject: records.reduce((acc, r) => ((acc[r.subject] = (acc[r.subject] ?? 0) + 1), acc), {}),
  years: [...new Set(records.map((r) => r.year).filter(Boolean))].sort((a, b) => a - b),
};

await mkdir(outDir, { recursive: true });
const outPath = path.join(outDir, "paper-catalogue.json");
await writeFile(outPath, JSON.stringify({ stats, records }, null, 2));

console.log(`\n✅ Catalogue written to ${outPath}`);
console.log(`   Total in manifest: ${rows.length}`);
console.log(`   Records ready:     ${records.length}`);
console.log(`   Skipped premium:   ${skippedPremium}`);
console.log(`   Skipped duplicate: ${skippedDuplicate}`);
console.log(`   By level: ${JSON.stringify(stats.byLevel)}`);
console.log(`   By type:  ${JSON.stringify(stats.byPaperType)}`);
console.log(`   Years:    ${stats.years.join(", ")}`);
