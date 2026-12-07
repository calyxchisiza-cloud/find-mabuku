// Imports the normalised MSCE & JCE Library catalogue as source-linked paper
// records. Nothing is uploaded: every row stays rightsStatus "link_only" and
// points at the original library page, so the file never leaves its host.
//
// Usage: npx tsx scripts/import-msce-library.ts <paper-catalogue.json> [--dry-run]

import "dotenv/config";
import { readFileSync } from "node:fs";
import { getDb } from "../server/db";
import { papers, type InsertPaper } from "../drizzle/schema";

type CatalogueRecord = {
  externalId: string;
  title: string;
  qualification: "JCE" | "MSCE";
  form: string;
  subject: string;
  year: number | null;
  paperType: InsertPaper["paperType"];
  description: string;
  sourceUrl: string;
  sourceLabel: string;
  sourceCreatedAt: string | null;
  auditFlags: string[];
};

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const cataloguePath = args.find((arg) => !arg.startsWith("--"));
if (!cataloguePath) {
  console.error("Usage: npx tsx scripts/import-msce-library.ts <paper-catalogue.json> [--dry-run]");
  process.exit(1);
}

const { records } = JSON.parse(readFileSync(cataloguePath, "utf8")) as { records: CatalogueRecord[] };
if (!Array.isArray(records) || records.length === 0) {
  console.error("Catalogue file has no records.");
  process.exit(1);
}

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");
// Same paper re-uploaded under a new id collapses to one record, but a JCE
// and an MSCE paper (or two years) that happen to share a title do not.
const dedupeKey = (row: { title: string; qualification: string | null; subject: string; year: number | null; paperType: string | null }) =>
  [norm(row.title), row.qualification ?? "", norm(row.subject), row.year ?? "", row.paperType ?? ""].join("|");

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");

const existing = await db.select({ title: papers.title, qualification: papers.qualification, subject: papers.subject, year: papers.year, paperType: papers.paperType, sourceUrl: papers.sourceUrl }).from(papers);
const existingKeys = new Set(existing.map((row) => dedupeKey(row)));
const existingSources = new Set(existing.map((row) => row.sourceUrl).filter((url): url is string => Boolean(url)));

const fresh: InsertPaper[] = [];
let skippedTitle = 0;
let skippedSource = 0;

for (const record of records) {
  if (existingSources.has(record.sourceUrl)) {
    skippedSource += 1;
    continue;
  }
  const key = dedupeKey(record);
  if (existingKeys.has(key)) {
    skippedTitle += 1;
    continue;
  }
  existingKeys.add(key);
  existingSources.add(record.sourceUrl);
  fresh.push({
    title: record.title,
    qualification: record.qualification,
    form: record.form,
    subject: record.subject,
    year: record.year,
    paperType: record.paperType,
    description: record.description,
    sourceUrl: record.sourceUrl,
    sourceLabel: record.sourceLabel,
    storageKey: null,
    rightsStatus: "link_only",
    status: "published",
    uploaderUserId: null,
    // Keep the source library's upload date so these records sort honestly
    // instead of posing as new arrivals.
    createdAt: record.sourceCreatedAt ? new Date(record.sourceCreatedAt) : new Date("2026-03-16T00:00:00Z"),
  });
}

const flagged = fresh.filter((row) => records.find((record) => record.sourceUrl === row.sourceUrl)?.auditFlags.length).length;
console.log(`Catalogue: ${records.length} records`);
console.log(`Already present — by source link: ${skippedSource}, by title: ${skippedTitle}`);
console.log(`Ready to import: ${fresh.length} (${flagged} carry audit notes for later review)`);
console.log(`Levels: ${JSON.stringify(fresh.reduce((acc: Record<string, number>, row) => ((acc[row.qualification ?? "?"] = (acc[row.qualification ?? "?"] ?? 0) + 1), acc), {}))}`);

if (dryRun) {
  for (const row of fresh.slice(0, 5)) console.log(`PLAN  ${row.qualification} | ${row.form} | ${row.subject} | ${row.year ?? "-"} | ${row.title}`);
  console.log("Dry run complete — nothing written.");
  process.exit(0);
}

const CHUNK = 100;
let inserted = 0;
for (let index = 0; index < fresh.length; index += CHUNK) {
  await db.insert(papers).values(fresh.slice(index, index + CHUNK));
  inserted += Math.min(CHUNK, fresh.length - index);
  console.log(`Inserted ${inserted}/${fresh.length}`);
}

console.log(`Done. ${inserted} source-linked paper records added; no files uploaded.`);
process.exit(0);
