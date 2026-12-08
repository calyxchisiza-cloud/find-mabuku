import { createCanvas, loadImage } from "@napi-rs/canvas";
import { pdf } from "pdf-to-img";

export type CoverJob = { itemType: "paper" | "resource"; id: number; title: string; subject: string; label: string };

const TONES = ["#1d4633", "#7a3f2a", "#2f3f55", "#232019"];

export function toneFor(key: string) {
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
export function designedCover(job: CoverJob): Buffer {
  const canvas = createCanvas(640, 960);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = toneFor(`${job.itemType}-${job.id}`);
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

export async function coverStats(jpg: Buffer) {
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
  return { inkRatio: ink / total, colorRatio: color / total };
}

export async function isRichCover(jpg: Buffer) {
  const { inkRatio, colorRatio } = await coverStats(jpg);
  return inkRatio >= 0.55 || (inkRatio >= 0.12 && colorRatio >= 0.03);
}

// Scans page 1 and falls back to a designed cover when it is blank enough to
// look broken. `scanned` is false when the designed cover was used. Papers
// pass a low `minInk` because an exam's first page is its title page — a
// header and a few question lines are enough to identify the paper.
export async function coverForPdf(bytes: Buffer, job: CoverJob, scale = 0.8, minInk = 0): Promise<{ jpg: Buffer; scanned: boolean }> {
  const doc = await pdf(bytes, { scale, format: "jpg" });
  try {
    const jpg = await doc.getPage(1);
    if (await isRichCover(jpg)) return { jpg, scanned: true };
    if (minInk > 0) {
      const { inkRatio, colorRatio } = await coverStats(jpg);
      if (inkRatio >= minInk || colorRatio >= 0.02) return { jpg, scanned: true };
    }
    return { jpg: designedCover(job), scanned: false };
  } finally {
    await doc.destroy();
  }
}
