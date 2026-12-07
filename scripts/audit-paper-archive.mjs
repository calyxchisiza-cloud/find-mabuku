// Audits an extracted past-paper archive before any catalogue import.
// Usage: node scripts/audit-paper-archive.mjs <archiveRoot> <manifest.json> [outDir]
// Checks: file presence, SHA-256, PDF/DOCX integrity, page counts, duplicate
// hashes/titles, and whether the subject/level on the label is visible in the
// document text. Writes audit-report.json and audit-issues.csv. It never
// uploads or modifies the archive.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// pdf.js can emit late rejections from internal workers on malformed files;
// record them instead of aborting the whole audit.
const lateRejections = [];
process.on("unhandledRejection", (reason) => {
  lateRejections.push(String(reason?.message ?? reason).slice(0, 200));
});

const archiveRoot = path.resolve(process.argv[2] ?? "");
const manifestPath = path.resolve(process.argv[3] ?? "");
const outDir = path.resolve(process.argv[4] ?? archiveRoot);
if (!fs.existsSync(archiveRoot)) throw new Error(`Archive root not found: ${archiveRoot}`);
if (!fs.existsSync(manifestPath)) throw new Error(`Manifest not found: ${manifestPath}`);

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const records = Array.isArray(manifest) ? manifest : manifest.items ?? [];

const SUBJECT_TOKENS = {
  agriculture: ["agricultur"],
  "bible knowledge": ["bible"],
  biology: ["biolog"],
  "business studies": ["business"],
  chemistry: ["chemistr", "chemistry"],
  chichewa: ["chichewa"],
  english: ["english"],
  french: ["french"],
  geography: ["geograph"],
  history: ["histor"],
  "home economics": ["home econ"],
  mathematics: ["mathemat", "maths", "math "],
  "physical science": ["physical science"],
  physics: ["physic"],
  "religious studies": ["religio"],
  "social affairs": ["social"],
  "social studies": ["social"],
  "social and life skills": ["social"],
  "social affairs and life skills": ["social"],
  "life skills": ["life skill", "social"],
  "technical drawing": ["technical drawing", "drawing"],
  "computer studies": ["computer"],
  "information technology": ["computer", "information technology"],
  accounting: ["account"],
  economics: ["econom"],
  woodwork: ["woodwork", "wood work"],
  metalwork: ["metalwork", "metal work"],
  "food and nutrition": ["nutrition", "food"],
  "textiles and design": ["textile", "design"],
  music: ["music"],
  art: ["art "],
};

function classifyPaperType(title) {
  const t = title.toLowerCase();
  if (/\bmarking\s*scheme|\bms\b|marking guide/.test(t)) return "marking_scheme";
  if (/answer\s*(key|sheet)/.test(t)) return "answer_key";
  if (/\bmock\b/.test(t)) return "mock_paper";
  if (/notes?|pamphlet|book|guide|syllabus/.test(t)) return "study_notes";
  return "question_paper";
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function normaliseTitle(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function docxText(file) {
  try {
    const xml = execFileSync("unzip", ["-p", file, "word/document.xml"], { encoding: "utf8", maxBuffer: 24 * 1024 * 1024 });
    return xml
      .replace(/<w:p[ >]/g, "\n<w:p ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  } catch (error) {
    return { error: String(error.message ?? error) };
  }
}

function docxHealthy(file) {
  const head = fs.readFileSync(file, { encoding: null }).subarray(0, 2).toString();
  if (head !== "PK") return { ok: false, reason: "missing ZIP signature" };
  try {
    execFileSync("unzip", ["-tqq", file], { stdio: "pipe" });
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: `zip test failed: ${String(error.message ?? error).slice(0, 160)}` };
  }
}

async function inspectPdf(file) {
  const buffer = fs.readFileSync(file);
  const head = buffer.subarray(0, 5).toString();
  const tail = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("latin1");
  const base = { headerOk: head === "%PDF-", eofOk: /%%EOF\s*$/.test(tail) };
  let pdf;
  try {
    const opening = getDocument({ data: new Uint8Array(buffer), useWorkerFetch: false, isEvalSupported: false, verbosity: 0 }).promise;
    opening.catch(() => undefined);
    pdf = await Promise.race([
      opening,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out after 30s")), 30_000)),
    ]);
    let text = "";
    for (const pageNumber of [1, 2].slice(0, pdf.numPages)) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      text += content.items.map((item) => ("str" in item ? item.str : "")).join(" ") + "\n";
    }
    return { ...base, pages: pdf.numPages, text: text.replace(/\s+/g, " ").trim() };
  } catch (error) {
    return { ...base, pages: 0, error: String(error.message ?? error).slice(0, 200) };
  } finally {
    try { await pdf?.destroy(); } catch { /* ignore destroy races */ }
  }
}

function textForFile(file, ext) {
  if (ext === "pdf") return inspectPdf(file);
  if (ext === "docx") {
    const health = docxHealthy(file);
    if (!health.ok) return { pages: null, error: health.reason };
    const text = docxText(file);
    if (typeof text !== "string") return { pages: null, error: text.error };
    return { pages: null, text };
  }
  if (ext === "doc") return { pages: null, text: "", note: "legacy .doc not inspected" };
  return { pages: null, text: "", note: `unhandled type .${ext}` };
}

const results = [];
const seenHashes = new Map();
const seenTitles = new Map();
let processed = 0;

for (const record of records) {
  const local = record.local_path;
  const file = path.join(archiveRoot, local);
  const item = {
    id: record.id,
    title: record.title,
    level: record.level,
    form: record.form,
    subject: record.subject_name,
    year: record.year,
    paperType: classifyPaperType(record.title ?? ""),
    localPath: local,
    sourcePage: record.source_page,
    premium: Boolean(record.is_premium),
  };
  const issues = [];

  if (!fs.existsSync(file)) {
    item.issue = "missing_file";
    issues.push("missing_file");
    results.push({ ...item, issues });
    continue;
  }

  const actualSize = fs.statSync(file).size;
  item.bytes = actualSize;
  if (Number(record.file_size) && Number(record.file_size) !== actualSize) issues.push("size_mismatch");

  const actualHash = sha256(file);
  item.sha256 = actualHash;
  if (record.sha256 && record.sha256 !== actualHash) issues.push("hash_mismatch");
  if (seenHashes.has(actualHash)) issues.push(`duplicate_of:${seenHashes.get(actualHash)}`);
  else seenHashes.set(actualHash, record.id);

  const titleKey = normaliseTitle(record.title ?? "");
  if (seenTitles.has(titleKey)) issues.push(`same_title_as:${seenTitles.get(titleKey)}`);
  else seenTitles.set(titleKey, record.id);

  const ext = path.extname(local).slice(1).toLowerCase();
  item.ext = ext;
  const inspection = await textForFile(file, ext);
  item.pages = inspection.pages;
  if (inspection.error) issues.push(`unreadable:${inspection.error}`);
  else {
    if (ext === "pdf" && !inspection.headerOk) issues.push("pdf_header_invalid");
    if (ext === "pdf" && !inspection.eofOk) issues.push("pdf_no_eof");
    if (ext === "pdf" && inspection.pages === 0) issues.push("pdf_zero_pages");
    const text = (inspection.text ?? "").toLowerCase();
    if (text.length > 40) {
      const tokens = SUBJECT_TOKENS[(record.subject_name ?? "").toLowerCase()] ?? [];
      if (tokens.length && !tokens.some((token) => text.includes(token))) issues.push("subject_not_in_text");
      const titleYears = String(record.title ?? "").match(/\b(19|20)\d{2}\b/g) ?? [];
      if (titleYears.length && !titleYears.some((year) => text.includes(year))) issues.push("title_year_not_in_text");
      if (item.paperType === "mock_paper" && !/\bmock\b/.test(text)) issues.push("mock_not_in_text");
    } else if (ext === "pdf") {
      issues.push("no_extractable_text");
    }
  }

  item.issues = issues;
  results.push(item);
  processed += 1;
  if (processed % 50 === 0) console.log(`Inspected ${processed}/${records.length}…`);
}

const byHash = new Map();
const byTitle = new Map();
for (const row of results) {
  if (row.sha256) byHash.set(row.sha256, [...(byHash.get(row.sha256) ?? []), row.id]);
  const titleKey = normaliseTitle(row.title ?? "");
  byTitle.set(titleKey, [...(byTitle.get(titleKey) ?? []), row.id]);
}

const summary = {
  inspected: results.length,
  uniqueByHash: byHash.size,
  exactDuplicates: [...byHash.values()].filter((ids) => ids.length > 1).length,
  sameTitleGroups: [...byTitle.values()].filter((ids) => ids.length > 1).length,
  unreadable: results.filter((row) => row.issues.some((issue) => issue.startsWith("unreadable"))).length,
  missing: results.filter((row) => row.issue === "missing_file").length,
  hashMismatches: results.filter((row) => row.issues.includes("hash_mismatch")).length,
  sizeMismatches: results.filter((row) => row.issues.includes("size_mismatch")).length,
  subjectNotInText: results.filter((row) => row.issues.includes("subject_not_in_text")).length,
  yearNotInText: results.filter((row) => row.issues.includes("title_year_not_in_text")).length,
  mockNotInText: results.filter((row) => row.issues.includes("mock_not_in_text")).length,
  noText: results.filter((row) => row.issues.includes("no_extractable_text")).length,
  byExt: countBy(results, "ext"),
  byLevel: countBy(results, "level"),
  byPaperType: countBy(results, "paperType"),
  years: [...new Set(results.map((row) => row.year))].sort(),
  lateRejections,
};

function countBy(rows, key) {
  return rows.reduce((acc, row) => {
    const value = row[key] ?? "(none)";
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "audit-report.json"), JSON.stringify({ summary, results }, null, 1));

const issueRows = results.filter((row) => row.issues.length);
const csvHeader = ["id", "title", "level", "form", "subject", "year", "paperType", "ext", "pages", "issues"];
const csvEscape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const csv = [csvHeader.join(","), ...issueRows.map((row) => csvHeader.map((key) => csvEscape(key === "issues" ? row.issues.join("; ") : row[key])).join(","))].join("\n");
fs.writeFileSync(path.join(outDir, "audit-issues.csv"), csv);

console.log(JSON.stringify(summary, null, 1));
console.log(`\nWrote ${outDir}\\audit-report.json and audit-issues.csv`);
