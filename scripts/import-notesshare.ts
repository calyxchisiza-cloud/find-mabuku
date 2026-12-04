import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { createEducationalResource, createPaper, getDb } from "../server/db";
import { educationalResources, papers } from "../drizzle/schema";
import { storagePutPublic, supabaseS3Client } from "../server/storage";

const DRY = process.argv.includes("--dry-run");
const MAX_OBJECT_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_BYTES = 1000 * 1024 * 1024;

type ManifestRow = { id: number; title: string; type: string; subject: string; file: string; bytes: number; hash: string; ok: boolean; note?: string };

const rows = (JSON.parse(await readFile("imports/notesshare/manifest.json", "utf8")) as ManifestRow[]).filter((row) => row.ok);
const unique = new Map<string, ManifestRow>();
for (const row of rows) if (!unique.has(row.hash)) unique.set(row.hash, row);

const SKIP_BOOK_IDS = new Set([275, 146]); // high-resolution scans of books that already have smaller copies
const SKIP_NOTE_IDS = new Set([204, 169, 140, 187, 220, 112, 142]); // large notes skipped for the free-tier storage cap
const EXTRA_IDS = new Set([179, 226]);

const selected = [...unique.values()].filter((row) => {
  if (row.type === "book") return !SKIP_BOOK_IDS.has(row.id);
  if (row.type === "papers") return /2026/.test(row.title);
  if (row.type === "notes") return !SKIP_NOTE_IDS.has(row.id);
  return EXTRA_IDS.has(row.id);
});

const SUBJECTS: Array<[RegExp, string]> = [
  [/additional mathematics/i, "Additional Mathematics"],
  [/mathematics|maths|mathd|math\b/i, "Mathematics"],
  [/computer/i, "Computer Studies"],
  [/biology|\bbio\b/i, "Biology"],
  [/chemistry/i, "Chemistry"],
  [/physics/i, "Physics"],
  [/geography/i, "Geography"],
  [/history/i, "History"],
  [/agriculture/i, "Agriculture"],
  [/chichewa/i, "Chichewa"],
  [/english/i, "English"],
  [/bible knowledge|\bbk\b/i, "Bible Knowledge"],
  [/social and life skills|social skills|social and life skils|life skills/i, "Social and Life Skills"],
  [/home economics/i, "Home Economics"],
  [/syllabus/i, "Examination syllabus"],
];

function subjectFrom(title: string, fallback: string) {
  for (const [pattern, subject] of SUBJECTS) if (pattern.test(title) || pattern.test(fallback)) return subject;
  return fallback;
}

const ACRONYMS = new Set(["MSCE", "JCE", "MANEB", "JCE.", "II", "III", "IV", "I", "BK", "ECZ"]);
const SMALL = new Set(["and", "of", "in", "for", "the", "with", "by", "to", "a"]);

function titleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((word, index) => {
      const bare = word.replace(/[^A-Za-z0-9.]/g, "");
      if (!bare) return word;
      if (ACRONYMS.has(bare.toUpperCase()) && bare.length <= 5) return word.toUpperCase();
      if (/\d/.test(word)) return word.toUpperCase();
      const lower = word.toLowerCase();
      if (index > 0 && SMALL.has(lower)) return lower;
      return lower.replace(/\b[a-z]/g, (char) => char.toUpperCase());
    })
    .join(" ")
    .replace(/'S\b/g, "'s");
}

function cleanTitle(raw: string, subject: string) {
  let value = raw
    .replace(/&amp;/gi, "&")
    .replace(/\bAArise\b/gi, "Arise")
    .replace(/\bexec+el and succe?ed\b/gi, "Excel and Succeed")
    .replace(/\bexcel and succe?ed\b/gi, "Excel and Succeed")
    .replace(/\bIMANEB\b/gi, "MANEB")
    .replace(/\bmathd\b/gi, "Mathematics")
    .replace(/\bmathhs\b/gi, "Mathematics")
    .replace(/\bmaths\b/gi, "Mathematics")
    .replace(/\bbio\b/gi, "Biology")
    .replace(/\bhistorty\b/gi, "History")
    .replace(/\bgeo\b/gi, "Geography")
    .replace(/\bBK\b/g, "Bible Knowledge")
    .replace(/\s*-\s*-\s*/g, " — ")
    .replace(/\s*-\s*/g, " — ")
    .replace(/\bpaper\s+l\b/gi, "Paper I")
    .replace(/\s+/g, " ")
    .trim();
  value = titleCase(value);
  value = value
    .replace(/^Excel and Succeed Book (\d)$/i, `Excel and Succeed ${subject} Book $1`)
    .replace(/^(.+?) Book (\d) Excel$/i, "Excel and Succeed $1 Book $2")
    .replace(/^Excel (\w+) Book (\d)$/i, "Excel and Succeed $1 Book $2");
  if (!value) value = `${subject} resource`;
  return value.slice(0, 255);
}

function formFrom(title: string) {
  const match = title.match(/(?:form|book)\s*([1-4])/i);
  if (match) return `Form ${match[1]}`;
  if (/msce/i.test(title)) return "Form 4";
  if (/\bjce\b/i.test(title)) return "Form 2";
  if (/the pearl/i.test(title)) return "Forms 3–4";
  return "Forms 1–4";
}

function qualificationFor(title: string, type: string) {
  if (/msce/i.test(title)) return "MSCE";
  if (/\bjce\b/i.test(title)) return "JCE";
  if (type === "book" || type === "notes") return "Secondary school";
  return "Secondary school";
}

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "file";
const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existingResources = await db.select({ title: educationalResources.title }).from(educationalResources);
const existingPapers = await db.select({ title: papers.title }).from(papers);
const existingTitles = new Set([...existingResources, ...existingPapers].map((row) => norm(row.title)));

const client = supabaseS3Client();
const bucket = process.env.SUPABASE_S3_BUCKET;
if (!client || !bucket) throw new Error("Supabase storage is not configured");
let usedBytes = 0;
let token: string | undefined;
do {
  const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token, MaxKeys: 1000 }));
  for (const object of page.Contents ?? []) usedBytes += object.Size ?? 0;
  token = page.IsTruncated ? page.NextContinuationToken : undefined;
} while (token);

console.log(`Storage used: ${(usedBytes / 1048576).toFixed(1)} MB of 1000 MB cap`);
console.log(`Selected: ${selected.length} files, ${(selected.reduce((sum, row) => sum + row.bytes, 0) / 1048576).toFixed(1)} MB`);
if (usedBytes + selected.reduce((sum, row) => sum + row.bytes, 0) > MAX_TOTAL_BYTES) {
  console.warn("WARNING: selection would exceed the 1000 MB budget");
}

let imported = 0;
let skipped = 0;
let failed = 0;
let uploadedBytes = 0;

for (const row of selected) {
  const isPaper = row.type === "papers";
  const subject = subjectFrom(row.title, row.subject.split(",")[0].trim());
  const title = cleanTitle(row.title, subject);
  const yearMatch = row.title.match(/\b(19|20)\d{2}\b/);
  if (existingTitles.has(norm(title))) {
    skipped += 1;
    console.log(`SKIP  ${title} — already in library`);
    continue;
  }
  if (row.bytes > MAX_OBJECT_BYTES) {
    skipped += 1;
    console.log(`SKIP  ${title} — ${(row.bytes / 1048576).toFixed(1)} MB exceeds the 50 MB object cap`);
    continue;
  }
  if (usedBytes + uploadedBytes + row.bytes > MAX_TOTAL_BYTES) {
    skipped += 1;
    console.log(`SKIP  ${title} — would exceed the storage budget`);
    continue;
  }

  const buffer = await readFile(path.join("imports/notesshare/files", row.file));
  const start = buffer.indexOf("%PDF-");
  const pdf = start > 0 ? buffer.subarray(start) : buffer;
  if (start < 0) {
    skipped += 1;
    console.log(`SKIP  ${title} — not a valid PDF`);
    continue;
  }

  if (DRY) {
    uploadedBytes += pdf.byteLength;
    imported += 1;
    console.log(`PLAN  ${isPaper ? "PAPER   " : "RESOURCE"} | ${title} | ${subject} | ${formFrom(title)} | ${yearMatch?.[0] ?? "-"} | ${(pdf.byteLength / 1048576).toFixed(1)} MB`);
    continue;
  }

  try {
    const key = isPaper
      ? `papers/notesshare/${yearMatch?.[0] ?? "undated"}/${slug(title)}-${row.id}.pdf`
      : `resources/notesshare/${slug(title)}-${row.id}.pdf`;
    const stored = await storagePutPublic(key, pdf, "application/pdf");
    const sourceUrl = `https://notesshare.bishopauneau.ac.mw/download?type=notes&download=${encodeURIComponent(row.file)}&note_id=${row.id}`;
    if (isPaper) {
      await createPaper({
        title,
        qualification: qualificationFor(title, row.type),
        form: formFrom(title),
        subject,
        year: yearMatch ? Number(yearMatch[0]) : null,
        paperType: "question_paper",
        description: `${yearMatch?.[0] ?? ""} ${qualificationFor(title, row.type)} ${subject} question paper, shared from NotesShare (Bishop Auneau) with permission.`.replace(/\s+/g, " ").trim(),
        sourceUrl,
        sourceLabel: "NotesShare — Bishop Auneau (with permission)",
        storageKey: stored.key,
        rightsStatus: "permission_cleared",
        status: "published",
        uploaderUserId: null,
      });
    } else {
      const isNotes = row.type === "notes" || row.type === "other";
      await createEducationalResource({
        title,
        resourceType: isNotes ? (/syllabus/i.test(title) ? "syllabus" : "revision_guide") : "textbook",
        curriculum: "Malawi curriculum",
        qualification: qualificationFor(title, row.type),
        form: formFrom(title),
        subject,
        publisher: null,
        year: yearMatch ? Number(yearMatch[0]) : null,
        description: `${isNotes ? "Study notes" : "Textbook"} for ${subject}, shared from NotesShare (Bishop Auneau) with permission.`.replace(/\s+/g, " ").trim(),
        sourceUrl,
        sourceLabel: "NotesShare — Bishop Auneau (with permission)",
        storageKey: stored.key,
        rightsStatus: "permission_cleared",
        status: "published",
        uploaderUserId: null,
      });
    }
    existingTitles.add(norm(title));
    imported += 1;
    uploadedBytes += pdf.byteLength;
    console.log(`OK    ${title} -> ${stored.key} (${(pdf.byteLength / 1048576).toFixed(1)} MB)`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\n${DRY ? "Planned" : "Done."} imported ${imported}, skipped ${skipped}, failed ${failed}. Uploaded ${(uploadedBytes / 1048576).toFixed(1)} MB.`);
process.exit(failed > 0 ? 1 : 0);
