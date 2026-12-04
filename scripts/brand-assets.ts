// Recolors the supplied orange brand art into the site palette and exports
// the header mark, favicons and web manifest.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";

const srcDir = ".tmp-brand";
const outDir = path.join("client", "public", "brand");
const GREEN = "#23483a";
const GREEN_LIGHT = "#3f7a5f";
const SAGE = "#c7dac4";
const MINT = "#dbe7d7";
const CREAM = "#faf7f0";
const CREAM_DEEP = "#f2ecdf";
const INK = "#1c2a21";

type Ramp = { from: [number, number, number]; to: [number, number, number] };

const hex = (value: string): [number, number, number] => {
  const v = value.replace("#", "");
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};

const rampColor = (ramp: Ramp, lightness: number) => {
  const t = Math.min(1, Math.max(0, lightness));
  return ramp.from.map((c, i) => Math.round(c + (ramp.to[i] - c) * t)) as [number, number, number];
};

function rgbToHsl(r: number, g: number, b: number) {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
  else if (max === gg) h = ((bb - rr) / d + 2) * 60;
  else h = ((rr - gg) / d + 4) * 60;
  return { h, s, l };
}

type Theme = { orange: Ramp; yellow: Ramp; dark: [number, number, number]; white?: [number, number, number] };

const themes: Record<"green" | "cream" | "light", Theme> = {
  green: { orange: { from: hex(GREEN), to: hex(GREEN_LIGHT) }, yellow: { from: hex("#8fae93"), to: hex(SAGE) }, dark: hex(INK) },
  cream: { orange: { from: hex(CREAM_DEEP), to: hex(CREAM) }, yellow: { from: hex("#a9c4a7"), to: hex(MINT) }, dark: hex(INK) },
  // For the green footer: cream artwork, with the white "Mabuku" lettering
  // swapped to green because its ribbon becomes cream.
  light: { orange: { from: hex(MINT), to: hex(CREAM) }, yellow: { from: hex("#9dbb9d"), to: hex(SAGE) }, dark: hex(CREAM), white: hex(GREEN) },
};

async function recolor(image: Image, theme: Theme) {
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, image.width, image.height);
  const data = frame.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    let next: [number, number, number] | null = null;
    if (l > 0.82) {
      next = theme.white ?? [255, 255, 255];
    } else if (s > 0.2 && h >= 8 && h < 34) {
      next = rampColor(theme.orange, (l - 0.35) / 0.3);
    } else if (s > 0.2 && h >= 34 && h <= 62) {
      next = rampColor(theme.yellow, (l - 0.4) / 0.35);
    } else if (s < 0.18 && l < 0.35) {
      next = theme.dark;
    }
    if (next) {
      data[i] = next[0];
      data[i + 1] = next[1];
      data[i + 2] = next[2];
    }
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

// Crops the transparent margin so the lockup can sit flush in the header/footer.
function trim(canvas: ReturnType<typeof createCanvas>, pad = 0.02) {
  const ctx = canvas.getContext("2d");
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (data[(y * canvas.width + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return canvas;
  const padX = Math.round((maxX - minX) * pad);
  const padY = Math.round((maxY - minY) * pad);
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  const width = Math.min(canvas.width - x, maxX - minX + 1 + padX * 2);
  const height = Math.min(canvas.height - y, maxY - minY + 1 + padY * 2);
  const out = createCanvas(width, height);
  out.getContext("2d").drawImage(canvas, x, y, width, height, 0, 0, width, height);
  return out;
}

function roundedSquare(icon: Image, size: number, inset = 0.16) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  const radius = size * 0.22;
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, radius);
  ctx.fill();
  const inner = size * (1 - inset * 2);
  const offset = (size - inner) / 2;
  ctx.drawImage(icon, offset, offset, inner, inner);
  return canvas;
}

await mkdir(outDir, { recursive: true });

const logo = await loadImage(await readFile(path.join(srcDir, "find-mabuku-logo-orange-transparent.png")));
const icon = await loadImage(await readFile(path.join(srcDir, "find-mabuku-icon.png")));

const greenLogo = trim(await recolor(logo, themes.green));
await writeFile(path.join(outDir, "find-mabuku-logo.png"), greenLogo.toBuffer("image/png"));

const lightLogo = trim(await recolor(logo, themes.light));
await writeFile(path.join(outDir, "find-mabuku-logo-light.png"), lightLogo.toBuffer("image/png"));

const creamIcon = await recolor(icon, themes.cream);
const greenIcon = await recolor(icon, themes.green);
const iconCanvas = createCanvas(512, 512);
iconCanvas.getContext("2d").drawImage(creamIcon, 0, 0, 512, 512);
await writeFile(path.join(outDir, "find-mabuku-mark.png"), iconCanvas.toBuffer("image/png"));

for (const size of [16, 32, 48, 180, 192, 512]) {
  const sheet = roundedSquare(creamIcon, size);
  const name = size === 180 ? "apple-touch-icon.png" : `favicon-${size}x${size}.png`;
  await writeFile(path.join(outDir, name), sheet.toBuffer("image/png"));
}

// Small standalone green mark for light surfaces.
const onLight = createCanvas(256, 256);
onLight.getContext("2d").drawImage(greenIcon, 0, 0, 256, 256);
await writeFile(path.join(outDir, "find-mabuku-mark-green.png"), onLight.toBuffer("image/png"));

await writeFile(
  path.join("client", "public", "site.webmanifest"),
  JSON.stringify(
    {
      name: "Find Mabuku — Malawi Learning Library",
      short_name: "Find Mabuku",
      description: "Free Malawi learning library: textbooks, revision guides, syllabi and past papers.",
      start_url: "/",
      display: "standalone",
      background_color: CREAM,
      theme_color: GREEN,
      icons: [
        { src: "/brand/favicon-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "/brand/favicon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    },
    null,
    2,
  ),
);

console.log("Brand assets written to", outDir);
