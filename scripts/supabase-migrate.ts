import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { supabaseS3Client, storageGetSignedUrl } from "../server/storage";

const root = path.resolve(process.env.LOCAL_STORAGE_DIR ?? "storage");
const client = supabaseS3Client();
const bucket = process.env.SUPABASE_S3_BUCKET;

if (!client || !bucket) {
  console.error("Supabase storage is not configured. Run pnpm supabase:setup first.");
  process.exit(1);
}

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : Promise.resolve([full]);
    }),
  );
  return files.flat();
}

const files = await walk(root).catch(() => [] as string[]);
if (files.length === 0) {
  console.error(`No files found under ${root}. Run pnpm import:local first.`);
  process.exit(1);
}

let uploaded = 0;
let bytes = 0;
let firstKey = "";

for (const full of files) {
  const key = path.relative(root, full).split(path.sep).join("/");
  const body = await readFile(full);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream",
    }),
  );
  uploaded += 1;
  bytes += body.byteLength;
  if (!firstKey) firstKey = key;
  console.log(`  ${key} (${body.byteLength} bytes)`);
}

console.log(`Uploaded ${uploaded} files (${(bytes / 1024 / 1024).toFixed(1)} MB) to Supabase bucket "${bucket}".`);

const signed = await storageGetSignedUrl(firstKey, 300);
const response = await fetch(signed);
console.log(`Verify ${firstKey}: ${response.status} ${response.headers.get("content-type") ?? ""}`);
process.exit(response.ok ? 0 : 1);
