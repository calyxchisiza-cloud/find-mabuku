// Turns the archive audit into a normalised, importable catalogue.
// Every record is metadata-only: rights stay "link_only" until written
// permission is obtained, so no file is ever copied into the platform.
//
// Usage: node scripts/build-paper-catalogue.mjs <audit-report.json> <outDir> [manifest.json]

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const [, , reportPath, outDirArg, manifestPath] = process.argv;
if (!reportPath) {
  console.error("Usage: node scripts/build-paper-catalogue.mjs <audit-report.json> [outDir] [manifest.json]");
  process.exit(1);
}
const outDir = outDirArg ?? path.dirname(reportPath);
const manifestRows = manifestPath ? JSON.parse(await readFile(manifestPath, "utf8")) : [];
const createdAtBySourceId = new Map(manifestRows.map((row) => [row.id, row.created_at ?? null]));

// The source site files "Social and Life Skills" under "Social Affairs";
// the Malawi curriculum name is used everywhere else in this catalogue.
const SUBJECT_RENAMES = new Map([["Social Affairs", "Social and Life Skills"]]);

// Used only to repair rows the audit flagged as subject_not_in_text, and only
// when a subject is unmistakably named in the document title.
const SUBJECT_TOKENS = [
  [/additional math/i, "Additional Mathematics"],
  [/mathematics|maths|\bmath\b/i, "Mathematics"],
  [/computer/i, "Computer Studies"],
  [/biology/i, "Biology"],
  [/chemistry/i, "Chemistry"],
  [/physics/i, "Physics"],
  [/geography|geog\b/i, "Geography"],
  [/history/i, "History"],
  [/agriculture|agri\b/i, "Agriculture"],
  [/chichewa/i, "Chichewa"],
  [/english/i, "English"],
  [/bible knowledge|\bbk\b/i, "Bible Knowledge"],
  [/social (and )?life|social studies/i, "Social and Life Skills"],
  [/home economics/i, "Home Economics"],
  [/french/i, "French"],
  [/business studies/i, "Business Studies"],
  [/technical drawing/i, "Technical Drawing"],
  [/woodwork/i, "Woodwork"],
  [/metalwork/i, "Metalwork"],
  [/clothing|textiles/i, "Clothing and Textiles"],
];

const PAPER_TYPE_LABELS = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock examination paper",
  study_notes: "Study notes",
};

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

function qualificationFor(level) {
  return level === "JCE" || level === "MSCE" ? level : "MSCE";
}

function formFor(record) {
  const level = qualificationFor(record.level);
  if (record.form === "Form 1" || record.form === "Form 3") return record.form;
  return level === "JCE" ? "Form 2" : "Form 4";
}

function yearFor(record) {
  const year = Number(record.year);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : null;
}

function descriptionFor(record, subject, year) {
  const kind = PAPER_TYPE_LABELS[record.paperType] ?? "Examination paper";
  const when = year ? `${year} ` : "";
  const mock = record.paperType === "mock_paper" ? " School mock, not a national examination." : "";
  return `${when}${qualificationFor(record.level)} ${subject} ${kind.toLowerCase()}.${mock} Catalogue record only — the original library hosts the file and controls access. Find Mabuku does not host, edit or endorse this paper.`.replace(/\s+/g, " ").trim();
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const report = JSON.parse(await readFile(reportPath, "utf8"));
const results = Array.isArray(report.results) ? report.results : [];

const seenSource = new Set();
const records = [];
const dropped = { duplicateCopy: [], unreadable: [], repeatedSource: [] };

for (const item of results) {
  const issues = Array.isArray(item.issues) ? item.issues : [];
  const unreadable = issues.some((issue) => String(issue).startsWith("unreadable:"));
  if (unreadable) {
    dropped.unreadable.push({ id: item.id, title: item.title, localPath: item.localPath });
    continue;
  }
  const duplicate = issues.some((issue) => String(issue).startsWith("duplicate_of:"));
  if (duplicate) {
    dropped.duplicateCopy.push({ id: item.id, title: item.title, localPath: item.localPath });
    continue;
  }
  const sourceUrl = item.sourcePage ?? null;
  if (!sourceUrl) continue;
  if (seenSource.has(sourceUrl)) {
    dropped.repeatedSource.push({ id: item.id, title: item.title });
    continue;
  }
  seenSource.add(sourceUrl);

  const subject = SUBJECT_RENAMES.get(item.subject) ?? item.subject ?? "General";
  const year = yearFor(item);
  const auditFlags = issues.filter((issue) => !String(issue).startsWith("duplicate_of:"));
  let finalSubject = subject;
  let subjectCorrectedFrom = null;
  if (auditFlags.includes("subject_not_in_text")) {
    const match = SUBJECT_TOKENS.find(([pattern]) => pattern.test(item.title));
    if (match && match[1] !== subject) {
      finalSubject = match[1];
      subjectCorrectedFrom = subject;
    }
  }

  records.push({
    externalId: item.id,
    title: tidyTitle(item.title),
    qualification: qualificationFor(item.level),
    form: formFor(item),
    subject: finalSubject,
    subjectCorrectedFrom,
    year,
    paperType: item.paperType ?? "question_paper",
    description: descriptionFor({ ...item, level: qualificationFor(item.level) }, finalSubject, year),
    sourceUrl,
    sourceLabel: "MSCE & JCE Library",
    rightsStatus: "link_only",
    status: "published",
    availability: "source_link",
    originalPath: item.localPath ?? null,
    sourceCreatedAt: createdAtBySourceId.get(item.id) ?? null,
    pages: item.pages ?? null,
    bytes: item.bytes ?? null,
    sha256: item.sha256 ?? null,
    auditFlags,
  });
}

records.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.qualification.localeCompare(b.qualification) || a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title));

const stats = {
  generatedAt: new Date().toISOString(),
  source: "MSCE & JCE Library (msceandjcelibrary.com)",
  rights: "link_only — metadata and original source links only; no files hosted",
  inspected: results.length,
  imported: records.length,
  dropped,
  byLevel: records.reduce((acc, row) => ((acc[row.qualification] = (acc[row.qualification] ?? 0) + 1), acc), {}),
  byPaperType: records.reduce((acc, row) => ((acc[row.paperType] = (acc[row.paperType] ?? 0) + 1), acc), {}),
  bySubject: records.reduce((acc, row) => ((acc[row.subject] = (acc[row.subject] ?? 0) + 1), acc), {}),
  years: [...new Set(records.map((row) => row.year).filter(Boolean))].sort((a, b) => a - b),
  flaggedForReview: records.filter((row) => row.auditFlags.length > 0).length,
  subjectCorrected: records.filter((row) => row.subjectCorrectedFrom).map((row) => ({ title: row.title, from: row.subjectCorrectedFrom, to: row.subject })),
};

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "paper-catalogue.json"), JSON.stringify({ stats, records }, null, 2));

const header = ["externalId", "title", "qualification", "form", "subject", "subjectCorrectedFrom", "year", "paperType", "sourceUrl", "sourceLabel", "rightsStatus", "availability", "pages", "bytes", "auditFlags"];
const lines = [header.join(",")];
for (const row of records) {
  lines.push([
    row.externalId,
    row.title,
    row.qualification,
    row.form,
    row.subject,
    row.subjectCorrectedFrom ?? "",
    row.year ?? "",
    row.paperType,
    row.sourceUrl,
    row.sourceLabel,
    row.rightsStatus,
    row.availability,
    row.pages ?? "",
    row.bytes ?? "",
    row.auditFlags.join(" | "),
  ].map(csvCell).join(","));
}
await writeFile(path.join(outDir, "paper-catalogue.csv"), `${lines.join("\n")}\n`);

console.log(`Catalogue written to ${path.join(outDir, "paper-catalogue.json")}`);
console.log(`Records: ${records.length} of ${results.length} inspected`);
console.log(`Excluded — duplicate copies: ${dropped.duplicateCopy.length}, unreadable: ${dropped.unreadable.length}, repeated source link: ${dropped.repeatedSource.length}`);
console.log(`By level: ${JSON.stringify(stats.byLevel)}`);
console.log(`By type: ${JSON.stringify(stats.byPaperType)}`);
console.log(`Flagged (mislabels / no text layer): ${stats.flaggedForReview}`);
