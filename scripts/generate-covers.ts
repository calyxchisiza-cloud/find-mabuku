import "dotenv/config";
import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { pdf } from "pdf-to-img";
import { listPublishedPapers, listPublishedResources } from "../server/db";
import { storageRead } from "../server/storage";

const force = process.argv.includes("--force");
const outDir = path.join("client", "public", "covers");
const scale = Number(process.env.COVER_SCALE ?? 0.8);
const concurrency = 4;

type Job = { itemType: "paper" | "resource"; id: number; title: string; subject: string; label: string; storageKey: string };

const [paperRows, resourceRows] = await Promise.all([listPublishedPapers(), listPublishedResources()]);
const jobs: Job[] = [
  ...paperRows.filter((row) => row.storageKey).map((row) => ({ itemType: "paper" as const, id: row.id, title: row.title, subject: row.subject, label: row.form, storageKey: row.storageKey! })),
  ...resourceRows.filter((row) => row.storageKey).map((row) => ({ itemType: "resource" as const, id: row.id, title: row.title, subject: row.subject, label: row.form, storageKey: row.storageKey! })),
];

await mkdir(outDir, { recursive: true });

const exists = async (file: string) => access(file).then(() => true, () => false);

// Typographic fallbacks look better than near-blank title pages or text-only notes pages.
async function isRichCover(jpg: Buffer) {
  const img = await loadImage(jpg);
  const canvas = createCanvas(64, 90);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, 64, 90);
  const { data } = ctx.getImageData(0, 0, 64, 90);
  let ink = 0;
  let color = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (min < 200) ink += 1;
    if (max - min > 35) color += 1;
  }
  const total = 64 * 90;
  const inkRatio = ink / total;
  const colorRatio = color / total;
  return inkRatio >= 0.55 || (inkRatio >= 0.12 && colorRatio >= 0.03);
}
let done = 0;
let skipped = 0;
let failed = 0;
let plain = 0;
let fallbacks = 0;
let totalBytes = 0;
const failures: string[] = [];

const TONES = ["#1d4633", "#7a3f2a", "#2f3f55", "#232019"];

function toneFor(key: string) {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

function wrapLines(ctx: ReturnType<ReturnType<typeof createCanvas>["getContext"]>, text: string, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Designed cover for title pages that are near-blank or files we cannot read,
// so every published item still shows artwork in the shelves.
function fallbackCover(job: Job): Buffer {
  const canvas = createCanvas(640, 960);
  const ctx = canvas.getContext("2d");
  const bg = toneFor(`${job.itemType}-${job.id}`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 960);

  ctx.strokeStyle = "rgba(255,255,255,.16)";
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 588, 908);

  const monogram = job.title.replace(/[^a-zA-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,.10)";
  ctx.font = "700 300px Georgia, 'Times New Roman', serif";
  ctx.fillText(monogram || "FM", 320, 600);

  ctx.textAlign = "left";
  ctx.fillStyle = "#efe6d4";
  ctx.font = "700 22px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("FIND MABUKU", 48, 86);
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.font = "400 17px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("Free study library · Malawi", 48, 114);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 44px Georgia, 'Times New Roman', serif";
  const lines = wrapLines(ctx, job.title, 544).slice(0, 5);
  const startY = 880 - (lines.length - 1) * 54 - 44;
  lines.forEach((line, index) => ctx.fillText(line, 48, startY + index * 54));

  ctx.fillStyle = "rgba(255,255,255,.62)";
  ctx.font = "400 20px 'Segoe UI', Arial, sans-serif";
  ctx.fillText([job.subject, job.label].filter(Boolean).join(" · ").slice(0, 60), 48, 900);

  return canvas.toBuffer("image/jpeg", 84);
}

async function renderCover(job: Job) {
  const target = path.join(outDir, `${job.itemType}-${job.id}.jpg`);
  if (!force && (await exists(target))) {
    skipped += 1;
    return;
  }

  try {
    const bytes = await storageRead(job.storageKey);
    const doc = await pdf(bytes, { scale, format: "jpg" });
    try {
      const jpg = await doc.getPage(1);
      if (await isRichCover(jpg)) {
        await writeFile(target, jpg);
        totalBytes += jpg.length;
        done += 1;
        console.log(`[${done + skipped + failed + fallbacks}/${jobs.length}] ${job.itemType}-${job.id} ${job.title.slice(0, 48)} — ${(jpg.length / 1024).toFixed(0)} KB`);
      } else {
        const fallback = fallbackCover(job);
        await writeFile(target, fallback);
        totalBytes += fallback.length;
        fallbacks += 1;
        plain += 1;
        console.log(`[plain] ${job.itemType}-${job.id} ${job.title.slice(0, 48)} — designed cover`);
      }
    } finally {
      await doc.destroy();
    }
  } catch (error) {
    const fallback = fallbackCover(job);
    await writeFile(target, fallback);
    totalBytes += fallback.length;
    fallbacks += 1;
    failed += 1;
    failures.push(`${job.itemType}-${job.id} ${job.title}: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`[fail] ${job.itemType}-${job.id} ${job.title}: ${error instanceof Error ? error.message : error} — designed cover written`);
  }
}

async function worker(queue: Job[]) {
  for (;;) {
    const job = queue.shift();
    if (!job) return;
    await renderCover(job);
  }
}

const started = Date.now();
await Promise.all(Array.from({ length: concurrency }, () => worker(jobs)));
console.log(`\nCovers: ${done} scanned, ${fallbacks} designed (${plain} plain pages), ${skipped} already present, ${failed} unreadable in ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log(`New cover bytes: ${(totalBytes / 1048576).toFixed(1)} MB`);

const coverKeys = (await readdir(outDir)).filter((file) => file.endsWith(".jpg")).map((file) => file.replace(/\.jpg$/, "")).sort();
await writeFile(
  path.join("client", "src", "components", "library", "coverKeys.ts"),
  `// Generated by scripts/generate-covers.ts — do not edit by hand.\nexport const coverKeys = new Set<string>(${JSON.stringify(coverKeys)});\n`,
);
console.log(`Manifest: ${coverKeys.length} covers in coverKeys.ts`);
if (failures.length) console.log(`Failures:\n${failures.join("\n")}`);
process.exit(failed ? 1 : 0);
