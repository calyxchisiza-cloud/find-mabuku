// Preconfigured storage helpers for Manus WebDev templates (V2 dual-space: public/ vs private/)
// Uploads via Forge Server presigned URL to S3 (PUT direct).
// - Public assets: use storagePutPublic() -> stored under public/..., rendered via /manus-storage/public/...
// - Private assets: use storagePutPrivate() -> stored under private/... (never exposed via /manus-storage/*);
//   persist only the object key in DB and issue short-lived signed URLs via storageGetSignedUrl(key, 300)
//   after authenticating & authorizing the end-user in your backend.

import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ENV } from "./_core/env.js";

interface R2Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function r2Config(): R2Config | null {
  if (!ENV.r2Endpoint || !ENV.r2AccessKeyId || !ENV.r2SecretAccessKey || !ENV.r2Bucket) {
    return null;
  }
  return {
    endpoint: ENV.r2Endpoint,
    accessKeyId: ENV.r2AccessKeyId,
    secretAccessKey: ENV.r2SecretAccessKey,
    bucket: ENV.r2Bucket,
  };
}

let r2: S3Client | null = null;

export function r2Client(): S3Client | null {
  const config = r2Config();
  if (!config) return null;
  if (!r2) {
    r2 = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return r2;
}

interface S3Config {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function supabaseS3Config(): S3Config | null {
  if (
    !ENV.supabaseS3Endpoint ||
    !ENV.supabaseS3AccessKeyId ||
    !ENV.supabaseS3SecretAccessKey ||
    !ENV.supabaseS3Bucket
  ) {
    return null;
  }
  return {
    endpoint: ENV.supabaseS3Endpoint,
    region: ENV.supabaseS3Region || "us-east-1",
    accessKeyId: ENV.supabaseS3AccessKeyId,
    secretAccessKey: ENV.supabaseS3SecretAccessKey,
    bucket: ENV.supabaseS3Bucket,
  };
}

let supabaseS3: S3Client | null = null;

export function supabaseS3Client(): S3Client | null {
  const config = supabaseS3Config();
  if (!config) return null;
  if (!supabaseS3) {
    supabaseS3 = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return supabaseS3;
}

function activeS3(): { client: S3Client; bucket: string } | null {
  const supabaseConfig = supabaseS3Config();
  const supabaseClient = supabaseS3Client();
  if (supabaseConfig && supabaseClient) {
    return { client: supabaseClient, bucket: supabaseConfig.bucket };
  }
  const config = r2Config();
  const client = r2Client();
  if (config && client) return { client, bucket: config.bucket };
  return null;
}

export type StorageDriver = "local" | "s3" | "r2" | "manus";

export function storageDriver(): StorageDriver {
  const forced = (process.env.STORAGE_DRIVER ?? "").trim().toLowerCase();
  if (forced === "local" || forced === "s3" || forced === "r2" || forced === "manus") return forced;
  if (supabaseS3Config()) return "s3";
  if (r2Config()) return "r2";
  if (ENV.forgeApiUrl && ENV.forgeApiKey) return "manus";
  return "local";
}

const LOCAL_STORAGE_DIR = path.resolve(process.env.LOCAL_STORAGE_DIR ?? "storage");

export function localStoragePath(key: string): string {
  const normalized = key.replace(/^\/+/, "");
  const full = path.resolve(LOCAL_STORAGE_DIR, normalized);
  if (!full.startsWith(LOCAL_STORAGE_DIR + path.sep)) {
    throw new Error("Storage key escapes the local storage directory");
  }
  return full;
}

function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;

  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set MANUS_API_URL and MANUS_API_KEY",
    );
  }

  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function ensureSpacePrefix(relKey: string, prefix: "public/" | "private/"): string {
  const normalized = normalizeKey(relKey);
  if (normalized.startsWith(prefix)) return normalized;
  if (normalized.startsWith("public/") || normalized.startsWith("private/")) {
    throw new Error(`Storage key "${normalized}" conflicts with target space "${prefix}"`);
  }
  return `${prefix}${normalized}`;
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

/**
 * @deprecated Prefer `storagePutPublic()` for publicly deliverable assets or
 * `storagePutPrivate()` for access-controlled files. Bare keys without a
 * `public/` prefix return `404` on `/manus-storage/*` under `strict_public_only`
 * and remain publicly reachable under `legacy_all`.
 */
export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const key = appendHashSuffix(normalizeKey(relKey));

  if (storageDriver() === "local") {
    const full = localStoragePath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, typeof data === "string" ? data : Buffer.from(data));
    return { key, url: `/manus-storage/${key}` };
  }

  const s3 = activeS3();

  if (s3) {
    await (s3.client as any).send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
      }),
    );
    return { key, url: `/manus-storage/${key}` };
  }

  const { forgeUrl, forgeKey } = getForgeConfig();

  // 1. Get presigned PUT URL from Forge
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);

  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` },
  });

  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }

  const { url: s3Url } = (await presignResp.json()) as { url: string };
  if (!s3Url) throw new Error("Forge returned empty presign URL");

  // 2. PUT file directly to S3
  const blob =
    typeof data === "string"
      ? new Blob([data], { type: contentType })
      : new Blob([data as any], { type: contentType });

  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }

  return { key, url: `/manus-storage/${key}` };
}

/**
 * Upload a publicly deliverable asset under `public/`.
 * Returns `{ key, url }` where `url` is `/manus-storage/public/...`.
 */
export async function storagePutPublic(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  return storagePut(ensureSpacePrefix(relKey, "public/"), data, contentType);
}

/**
 * Upload an access-controlled private file under `private/`.
 * Returns `{ key }` only — `/manus-storage/private/*` is permanently blocked (404).
 * Store `key` in your DB and issue short-lived URLs via `storageGetSignedUrl(key, 300)`
 * after authorizing the requesting user in your backend.
 */
export async function storagePutPrivate(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string }> {
  const { key } = await storagePut(ensureSpacePrefix(relKey, "private/"), data, contentType);
  return { key };
}

/**
 * @deprecated Prefer rendering `/manus-storage/public/...` returned by
 * `storagePutPublic()` for public assets, or issuing a short-lived URL via
 * `storageGetSignedUrl(key, 300)` after backend authorization for `private/` files.
 */
export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `/manus-storage/${key}` };
}

/**
 * Issue a temporary signed CDN download URL via Forge.
 * `expiresSeconds` is clamped to Forge's valid range `[60, 3600]` seconds when provided.
 */
export async function storageGetSignedUrl(
  relKey: string,
  expiresSeconds?: number,
): Promise<string> {
  const key = normalizeKey(relKey);
  if (storageDriver() === "local") return `/manus-storage/${key}`;

  const clamped =
    typeof expiresSeconds === "number" && Number.isFinite(expiresSeconds) && expiresSeconds > 0
      ? Math.min(3600, Math.max(60, Math.floor(expiresSeconds)))
      : undefined;

  const s3 = activeS3();
  if (s3) {
    return getSignedUrl(s3.client, new GetObjectCommand({ Bucket: s3.bucket, Key: key }), {
      expiresIn: clamped ?? 300,
    });
  }

  const { forgeUrl, forgeKey } = getForgeConfig();
  const getUrl = new URL("v1/storage/presign/get", forgeUrl + "/");
  getUrl.searchParams.set("path", key);
  if (clamped !== undefined) {
    getUrl.searchParams.set("expires", String(clamped));
  }

  const resp = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` },
  });

  if (!resp.ok) {
    const msg = await resp.text().catch(() => resp.statusText);
    throw new Error(`Storage signed URL failed (${resp.status}): ${msg}`);
  }

  const { url } = (await resp.json()) as { url: string };
  if (!url) throw new Error("Storage did not return a download URL");
  return url;
}

/**
 * Read an object's bytes regardless of the active driver. Used when the server
 * copies an upload (for example, approving a quarantined submission).
 */
export async function storageRead(relKey: string): Promise<Buffer> {
  const key = normalizeKey(relKey);

  if (storageDriver() === "local") {
    return readFile(localStoragePath(key));
  }

  const s3 = activeS3();
  if (s3) {
    const command = new GetObjectCommand({ Bucket: s3.bucket, Key: key });
    const object = await (s3.client as any).send(command);
    if (!object.Body) throw new Error(`Storage object ${key} has no body`);
    return Buffer.from(await object.Body.transformToByteArray());
  }

  const response = await fetch(await storageGetSignedUrl(key, 300));
  if (!response.ok) throw new Error(`Storage read failed (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

export type StorageObject = { key: string; size: number; lastModified: Date | null };

async function walkLocal(dir: string, prefix: string): Promise<StorageObject[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(entries.map(async (entry): Promise<StorageObject[]> => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkLocal(full, `${prefix}${entry.name}/`);
    const size = await stat(full).then((info) => info.size).catch(() => 0);
    return [{ key: `${prefix}${entry.name}`, size, lastModified: null }];
  }));
  return nested.flat();
}

/** List stored objects under a prefix (used by backups and storage reports). */
export async function storageList(prefix: string): Promise<StorageObject[]> {
  const normalized = normalizeKey(prefix);
  if (storageDriver() === "local") {
    return walkLocal(localStoragePath(normalized), normalized);
  }
  const s3 = activeS3();
  if (!s3) return [];
  const objects: StorageObject[] = [];
  let token: string | undefined;
  do {
    const page = await (s3.client as any).send(new ListObjectsV2Command({
      Bucket: s3.bucket,
      Prefix: normalized,
      ContinuationToken: token,
      MaxKeys: 1000,
    })) as { Contents?: Array<{ Key?: string; Size?: number; LastModified?: Date }>; NextContinuationToken?: string; IsTruncated?: boolean };
    for (const entry of page.Contents ?? []) {
      if (!entry.Key) continue;
      objects.push({ key: entry.Key, size: entry.Size ?? 0, lastModified: entry.LastModified ?? null });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

export async function storageDelete(relKey: string): Promise<void> {
  const key = normalizeKey(relKey);
  if (storageDriver() === "local") {
    await unlink(localStoragePath(key)).catch(() => undefined);
    return;
  }
  const s3 = activeS3();
  if (!s3) return;
  await (s3.client as any).send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
}

