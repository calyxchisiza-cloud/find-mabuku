/**
 * Mirror openly licensed books to a public Hugging Face dataset, so readers
 * fetch them from Hugging Face's CDN instead of using up Backblaze's free
 * 2,500 reads a day.
 *
 *   npx tsx scripts/hf-mirror.ts stage [--from=local,supabase,b2] [--max-mb=1500]
 *       Writes imports/hf-stage/manifest.json listing files to upload. Books
 *       with a local copy in imports/gap-books are used as they are; others are
 *       downloaded into imports/hf-stage (one bucket read each).
 *   python scripts/hf-mirror-upload.py
 *       Uploads the manifest, then deletes the downloaded copies.
 *   npx tsx scripts/hf-mirror.ts link [--dry-run]
 *       Sets mirrorUrl on every book whose file is on Hugging Face at the same size.
 *
 * Only CC BY, CC BY-SA, CC BY-ND and public-domain books are mirrored, never
 * NonCommercial ones or past papers.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { educationalResources as resources } from "../drizzle/schema";
import { getDb } from "../server/db";
import { orderedBackends, storageBackendList, type StorageBackendName } from "../server/storage";

const REPO = "Calyx265/find-mabuku-books";
const STAGE_DIR = path.resolve("imports/hf-stage");
const LOCAL_DIR = path.resolve("imports/gap-books");
const OPEN_LICENCE = /\b(CC[ -]BY(?:-SA|-ND)?(?![-A-Z]*NC)[^,;)]*|public domain)/i;

const args = process.argv.slice(2);
const mode = args[0];
const option = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1];
const dryRun = args.includes("--dry-run");

export const mirrorUrlFor = (repoPath: string) =>
  `https://huggingface.co/datasets/${REPO}/resolve/main/${repoPath.split("/").map(encodeURIComponent).join("/")}`;

async function repoFiles(): Promise<Map<string, number>> {
  const files = new Map<string, number>();
  const response = await fetch(`https://huggingface.co/api/datasets/${REPO}/tree/main/books?recursive=1&expand=false`);
  if (response.status === 404) return files;
  if (!response.ok) throw new Error(`Hugging Face listing failed (${response.status})`);
  for (const entry of (await response.json()) as Array<{ type: string; path: string; size: number }>) {
    if (entry.type === "file") files.set(entry.path, entry.size);
  }
  return files;
}

async function openBooks() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is not available");
  const rows = await db
    .select({
      id: resources.id,
      title: resources.title,
      curriculum: resources.curriculum,
      description: resources.description,
      sourceUrl: resources.sourceUrl,
      storageKey: resources.storageKey,
      mirrorUrl: resources.mirrorUrl,
    })
    .from(resources)
    .where(and(eq(resources.status, "published"), isNotNull(resources.storageKey)));
  return rows.flatMap((row) => {
    const text = `${row.curriculum} ${row.description ?? ""}`;
    if (/\bNC\b|NonCommercial/i.test(text)) return [];
    const licence = text.match(OPEN_LICENCE)?.[1]?.trim();
    if (!licence) return [];
    const repoPath = `books/${row.storageKey!.split("/").pop()}`;
    return [{ ...row, storageKey: row.storageKey!, licence, repoPath }];
  });
}

async function stage() {
  const allowed = new Set((option("from") ?? "local,supabase").split(","));
  const maxBytes = Number(option("max-mb") ?? 1500) * 1024 * 1024;
  fs.mkdirSync(STAGE_DIR, { recursive: true });

  const [books, onHub] = await Promise.all([openBooks(), repoFiles()]);
  const where = new Map<string, { backend: StorageBackendName; size: number }>();
  for (const name of ["supabase", "b2"] as const) {
    for (const object of await storageBackendList(name, "public/resources/")) {
      if (!where.has(object.key)) where.set(object.key, { backend: name, size: object.size });
    }
  }
  const localFiles = fs.existsSync(LOCAL_DIR) ? fs.readdirSync(LOCAL_DIR) : [];
  const manifest: Array<{ id: number; title: string; licence: string; sourceUrl: string | null; file: string; repoPath: string; temporary: boolean }> = [];
  let stagedBytes = 0;
  let b2Capped = false;

  for (const book of books) {
    const stored = where.get(book.storageKey);
    if (!stored) {
      console.log(`MISSING  ${book.title} (${book.storageKey})`);
      continue;
    }
    if (onHub.get(book.repoPath) === stored.size) continue;

    const stem = path.basename(book.storageKey).replace(/_[0-9a-f]{6,}\.pdf$/i, "").replace(/\.pdf$/i, "");
    const local = [`${stem}.pdf`, `${stem}.small.pdf`]
      .filter((name) => localFiles.includes(name))
      .map((name) => path.join(LOCAL_DIR, name))
      .find((file) => fs.statSync(file).size === stored.size);
    const entry = { id: book.id, title: book.title, licence: book.licence, sourceUrl: book.sourceUrl, repoPath: book.repoPath };

    if (local && allowed.has("local")) {
      manifest.push({ ...entry, file: local, temporary: false });
      continue;
    }
    if (!allowed.has(stored.backend) || (stored.backend === "b2" && b2Capped)) continue;
    if (stagedBytes + stored.size > maxBytes) continue;

    const target = path.join(STAGE_DIR, path.basename(book.storageKey));
    if (!fs.existsSync(target) || fs.statSync(target).size !== stored.size) {
      const backend = orderedBackends().find((item) => item.name === stored.backend)!;
      try {
        const object = await backend.client.send(new GetObjectCommand({ Bucket: backend.bucket, Key: book.storageKey }));
        const bytes = await (object.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray();
        fs.writeFileSync(target, bytes);
      } catch (error) {
        const message = (error as Error).message ?? String(error);
        if (/cap exceeded/i.test(message)) {
          b2Capped = true;
          console.log("Backblaze daily cap reached; stopping Backblaze downloads for today.");
          continue;
        }
        console.log(`FAILED   ${book.title}: ${message}`);
        continue;
      }
    }
    stagedBytes += stored.size;
    manifest.push({ ...entry, file: target, temporary: true });
    console.log(`STAGED   ${book.title} (${(stored.size / 1048576).toFixed(1)} MB, ${stored.backend})`);
  }

  fs.writeFileSync(path.join(STAGE_DIR, "manifest.json"), JSON.stringify(manifest, null, 1));
  const remaining = books.filter((book) => !onHub.has(book.repoPath)).length - manifest.length;
  console.log(`\n${manifest.length} files ready to upload (${(stagedBytes / 1048576).toFixed(0)} MB downloaded). ${remaining} open books still to stage later.`);
}

async function link() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is not available");
  const [books, onHub] = await Promise.all([openBooks(), repoFiles()]);
  const sizes = new Map<string, number>();
  for (const name of ["supabase", "b2"] as const) {
    for (const object of await storageBackendList(name, "public/resources/")) {
      if (!sizes.has(object.key)) sizes.set(object.key, object.size);
    }
  }
  let linked = 0;
  for (const book of books) {
    const hubSize = onHub.get(book.repoPath);
    if (hubSize == null || hubSize !== sizes.get(book.storageKey)) continue;
    const url = mirrorUrlFor(book.repoPath);
    if (book.mirrorUrl === url) continue;
    if (book.mirrorUrl) {
      console.log(`KEEP     ${book.title} already mirrored at ${book.mirrorUrl}`);
      continue;
    }
    if (!dryRun) {
      await db.update(resources).set({ mirrorUrl: url }).where(and(eq(resources.id, book.id), isNull(resources.mirrorUrl)));
    }
    linked += 1;
    console.log(`LINKED   ${book.title}`);
  }
  console.log(`\n${dryRun ? "Would link" : "Linked"} ${linked} books to Hugging Face.`);
}

if (mode === "stage") await stage();
else if (mode === "link") await link();
else console.log("Usage: npx tsx scripts/hf-mirror.ts stage|link");
process.exit(0);
