// Lists records tagged "Forms 1–4" with evidence of the real form(s) from the
// PDF text, so the labels can be corrected from the source rather than guessed.
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { listAllPapers, listAllResources } from "../server/db";
import { supabaseS3Client } from "../server/storage";

type Row = { itemType: "paper" | "resource"; id: number; title: string; subject: string; form: string; storageKey: string | null };

const client = supabaseS3Client();
const bucket = process.env.SUPABASE_S3_BUCKET;
if (!client || !bucket) throw new Error("Supabase S3 is not configured");

const [papers, resources] = await Promise.all([listAllPapers(), listAllResources()]);
const rows: Row[] = [
  ...papers.map((row) => ({ itemType: "paper" as const, id: row.id, title: row.title, subject: row.subject, form: row.form, storageKey: row.storageKey })),
  ...resources.map((row) => ({ itemType: "resource" as const, id: row.id, title: row.title, subject: row.subject, form: row.form, storageKey: row.storageKey })),
].filter((row) => /1\s*[–-]\s*4/.test(row.form));

const only = process.env.AUDIT_ONLY?.split(",").map((value) => value.trim()).filter(Boolean);
const rowsToScan = only?.length ? rows.filter((row) => only.includes(`${row.itemType}-${row.id}`)) : rows;
const maxPages = Number(process.env.AUDIT_PAGES ?? 25);

async function pageText(bytes: Buffer, pages: number) {
  const task = getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true });
  const doc = await task.promise;
  const parts: string[] = [];
  try {
    for (let index = 1; index <= Math.min(pages, doc.numPages); index += 1) {
      const page = await doc.getPage(index);
      const content = await page.getTextContent();
      parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
    }
  } finally {
    await task.destroy();
  }
  return parts.join("\n").replace(/\s+/g, " ").trim();
}

function detect(text: string) {
  const hits: string[] = [];
  const upper = text.toUpperCase();
  const explicit = upper.match(/\bFORM\s+(?:ONE|TWO|THREE|FOUR|[1-4])\b/g);
  if (explicit) {
    const counts = new Map<string, number>();
    for (const hit of explicit) counts.set(hit, (counts.get(hit) ?? 0) + 1);
    hits.push(...Array.from(counts.entries()).map(([hit, count]) => `${hit}×${count}`));
  }
  const jce = (upper.match(/\bJCE\b|JUNIOR CERTIFICATE|JUNIOR SECONDARY/g) ?? []).length;
  const msce = (upper.match(/\bMSCE\b|MALAWI SCHOOL CERTIFICATE|SENIOR SECONDARY/g) ?? []).length;
  if (jce) hits.push(`JCE×${jce}→1–2`);
  if (msce) hits.push(`MSCE×${msce}→3–4`);
  return hits;
}

const report: string[] = [];
for (const row of rowsToScan) {
  const head = `\n=== ${row.itemType}-${row.id} | ${row.title} | subject=${row.subject} | form=${row.form}`;
  if (!row.storageKey) {
    console.log(`${head}\n(no hosted file)`);
    report.push(`${head}\n(no hosted file)`);
    continue;
  }
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: row.storageKey }));
    const bytes = Buffer.from(await object.Body!.transformToByteArray());
    const text = await pageText(bytes, maxPages);
    const hits = detect(text);
    console.log(`${head}\nHITS: ${hits.join(" | ") || "none"}\nTEXT: ${text.slice(0, 400)}`);
    report.push(`${head}\nHITS: ${hits.join(" | ") || "none"}\nTEXT: ${text.slice(0, 1200)}`);
  } catch (error) {
    console.log(`${head}\nFAILED: ${error instanceof Error ? error.message : error}`);
  }
}

await writeFile(".tmp-forms.txt", report.join("\n"));
console.log(`\n${rows.length} records audited → .tmp-forms.txt`);
process.exit(0);
