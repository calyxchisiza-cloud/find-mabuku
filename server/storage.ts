// Preconfigured storage helpers for Manus WebDev templates (V2 dual-space: public/ vs private/)
// Uploads via Forge Server presigned URL to S3 (PUT direct).
// - Public assets: use storagePutPublic() -> stored under public/..., rendered via /manus-storage/public/...
// - Private assets: use storagePutPrivate() -> stored under private/... (never exposed via /manus-storage/*);
//   persist only the object key in DB and issue short-lived signed URLs via storageGetSignedUrl(key, 300)
//   after authenticating & authorizing the end-user in your backend.

import { createReadStream } from "node:fs";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client, UploadPartCommand } from "@aws-sdk/client-s3";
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

export type StorageBackendName = "supabase" | "b2" | "r2";

export interface StorageBackend {
  name: StorageBackendName;
  client: S3Client;
  bucket: string;
  limitBytes: number;
  maxObjectBytes: number;
}

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

function envBytes(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

interface B2Config {
  endpoint: string;
  region: string;
  keyId: string;
  applicationKey: string;
  bucket: string;
}

export function b2Config(): B2Config | null {
  if (!ENV.b2Endpoint || !ENV.b2KeyId || !ENV.b2ApplicationKey || !ENV.b2Bucket) return null;
  return {
    endpoint: ENV.b2Endpoint,
    region: ENV.b2Region || "us-west-004",
    keyId: ENV.b2KeyId,
    applicationKey: ENV.b2ApplicationKey,
    bucket: ENV.b2Bucket,
  };
}

let b2: S3Client | null = null;

export function b2Client(): S3Client | null {
  const config = b2Config();
  if (!config) return null;
  if (!b2) {
    b2 = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: config.keyId,
        secretAccessKey: config.applicationKey,
      },
    });
  }
  return b2;
}

function supabaseBackend(): StorageBackend | null {
  const config = supabaseS3Config();
  const client = supabaseS3Client();
  if (!config || !client) return null;
  return {
    name: "supabase",
    client,
    bucket: config.bucket,
    limitBytes: envBytes("STORAGE_LIMIT_BYTES", GIB),
    maxObjectBytes: envBytes("SUPABASE_S3_MAX_OBJECT_BYTES", 50 * MIB),
  };
}

function b2Backend(): StorageBackend | null {
  const config = b2Config();
  const client = b2Client();
  if (!config || !client) return null;
  return {
    name: "b2",
    client,
    bucket: config.bucket,
    limitBytes: envBytes("B2_LIMIT_BYTES", 10 * GIB),
    maxObjectBytes: Infinity,
  };
}

function r2Backend(): StorageBackend | null {
  const config = r2Config();
  const client = r2Client();
  if (!config || !client) return null;
  return {
    name: "r2",
    client,
    bucket: config.bucket,
    limitBytes: envBytes("R2_LIMIT_BYTES", 10 * GIB),
    maxObjectBytes: Infinity,
  };
}

/** Configured backends in write-preference order. `STORAGE_PRIMARY` = supabase (default), b2 or r2. */
export function orderedBackends(): StorageBackend[] {
  const preferred = (process.env.STORAGE_PRIMARY ?? "supabase").trim().toLowerCase();
  const supabase = supabaseBackend();
  const backblaze = b2Backend();
  const r2Store = r2Backend();
  // r2: Cloudflare R2 first (10 GB free, no download fees) — the planned home
  // once Backblaze nears its free 10 GB; existing files stay readable anywhere.
  const order = preferred === "r2" ? [r2Store, backblaze, supabase] : preferred === "b2" ? [backblaze, supabase, r2Store] : [supabase, backblaze, r2Store];
  return order.filter((backend): backend is StorageBackend => backend !== null);
}

export async function storageBackendList(name: StorageBackendName, prefix = ""): Promise<StorageObject[]> {
  const backend = orderedBackends().find((entry) => entry.name === name);
  if (!backend) return [];
  const objects: StorageObject[] = [];
  let token: string | undefined;
  do {
    const page = (await backend.client.send(
      new ListObjectsV2Command({
        Bucket: backend.bucket,
        Prefix: prefix || undefined,
        ContinuationToken: token,
        MaxKeys: 1000,
      }),
    )) as {
      Contents?: Array<{ Key?: string; Size?: number; LastModified?: Date }>;
      NextContinuationToken?: string;
      IsTruncated?: boolean;
    };
    for (const entry of page.Contents ?? []) {
      if (!entry.Key) continue;
      objects.push({ key: entry.Key, size: entry.Size ?? 0, lastModified: entry.LastModified ?? null });
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return objects;
}

const backendUsageCache = new Map<StorageBackendName, { at: number; bytes: number; objects: number }>();
const BACKEND_USAGE_TTL_MS = 60_000;

export async function backendUsage(backend: StorageBackend, force = false): Promise<{ bytes: number; objects: number }> {
  const cached = backendUsageCache.get(backend.name);
  if (!force && cached && Date.now() - cached.at < BACKEND_USAGE_TTL_MS) return cached;
  const listed = await storageBackendList(backend.name);
  const usage = { at: Date.now(), bytes: listed.reduce((total, object) => total + object.size, 0), objects: listed.length };
  backendUsageCache.set(backend.name, usage);
  return { bytes: usage.bytes, objects: usage.objects };
}

export function invalidateBackendUsage(name?: StorageBackendName) {
  if (name) backendUsageCache.delete(name);
  else backendUsageCache.clear();
}

/** Backends that can accept an upload of this size right now, most preferred first. */
export async function uploadTargets(bytes: number): Promise<StorageBackend[]> {
  const targets: StorageBackend[] = [];
  for (const backend of orderedBackends()) {
    if (bytes > backend.maxObjectBytes) continue;
    try {
      const usage = await backendUsage(backend);
      if (usage.bytes + bytes <= backend.limitBytes) targets.push(backend);
    } catch (error) {
      console.error(`[Storage] skipping ${backend.name}: usage check failed:`, error);
    }
  }
  return targets;
}

export function storageFullMessage(): string {
  return "Library storage is full on every free bucket. Compress the PDF, publish a source link instead of hosting the file, or attach the other free bucket (Backblaze B2 or Cloudflare R2) — no paid storage is required.";
}

function isNotFoundError(error: unknown): boolean {
  const err = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    err?.name === "NoSuchKey" ||
    err?.name === "NotFound" ||
    err?.Code === "NoSuchKey" ||
    err?.$metadata?.httpStatusCode === 404
  );
}

// Backblaze answers reads with 403 "cap exceeded" (not 404) once the free daily
// Class B allowance is spent, including for objects that exist. Surface that as
// a plain message instead of a raw SDK error.
export const STORAGE_CAP_MESSAGE =
  "Overflow storage has reached its free daily download cap. It resets automatically — try again later.";

function isCapExceededError(error: unknown): boolean {
  const err = error as { message?: string; $metadata?: { httpStatusCode?: number } };
  return err?.$metadata?.httpStatusCode === 403 && /cap exceeded/i.test(err?.message ?? "");
}

export type StorageDriver = "local" | "s3" | "r2" | "manus";

export function storageDriver(): StorageDriver {
  const forced = (process.env.STORAGE_DRIVER ?? "").trim().toLowerCase();
  if (forced === "local" || forced === "s3" || forced === "r2" || forced === "manus") return forced;
  if (orderedBackends().length > 0) return "s3";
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
const MULTIPART_THRESHOLD = 16 * MIB;
const MULTIPART_PART_SIZE = 8 * MIB;
const MULTIPART_CONCURRENCY = 6;

/**
 * Large files go up as parallel multipart parts. A single PUT to a distant
 * bucket rides one TCP connection and stalls far below the link speed (a
 * 40 MB PDF took minutes from Malawi to B2 us-west); several parts in flight
 * use the available bandwidth.
 */
async function putObject(client: S3Client, bucket: string, key: string, data: Buffer | Uint8Array | string, contentType: string) {
  const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (body.length < MULTIPART_THRESHOLD) {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
    return;
  }
  const { UploadId } = await client.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: contentType }));
  if (!UploadId) throw new Error("Storage did not start a multipart upload");
  const partCount = Math.ceil(body.length / MULTIPART_PART_SIZE);
  const parts: { ETag: string; PartNumber: number }[] = new Array(partCount);
  let next = 0;
  try {
    const worker = async () => {
      while (next < partCount) {
        const index = next++;
        const chunk = body.subarray(index * MULTIPART_PART_SIZE, Math.min(body.length, (index + 1) * MULTIPART_PART_SIZE));
        let attempt = 0;
        for (;;) {
          try {
            const result = await client.send(new UploadPartCommand({ Bucket: bucket, Key: key, UploadId, PartNumber: index + 1, Body: chunk }));
            parts[index] = { ETag: result.ETag ?? "", PartNumber: index + 1 };
            break;
          } catch (error) {
            if (++attempt >= 3) throw error;
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(MULTIPART_CONCURRENCY, partCount) }, worker));
    await client.send(new CompleteMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId, MultipartUpload: { Parts: parts } }));
  } catch (error) {
    await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId })).catch(() => undefined);
    throw error;
  }
}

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

  const bytes = typeof data === "string" ? Buffer.byteLength(data) : data.byteLength;
  const targets = storageDriver() === "local" ? [] : await uploadTargets(bytes);

  if (targets.length > 0) {
    let lastError: unknown;
    for (const backend of targets) {
      try {
        await putObject(backend.client, backend.bucket, key, data, contentType);
        // Count the new object in the cached total rather than re-listing the
        // whole bucket (thousands of objects) after every upload.
        const cached = backendUsageCache.get(backend.name);
        if (cached) backendUsageCache.set(backend.name, { ...cached, bytes: cached.bytes + bytes, objects: cached.objects + 1 });
        return { key, url: `/manus-storage/${key}` };
      } catch (error) {
        lastError = error;
        console.error(`[Storage] upload to ${backend.name} failed, trying next backend:`, error);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(storageFullMessage());
  }

  if (storageDriver() !== "local" && orderedBackends().length > 0) {
    throw new Error(storageFullMessage());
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

  const backends = orderedBackends();
  if (backends.length > 0) {
    for (const backend of backends) {
      try {
        await backend.client.send(new HeadObjectCommand({ Bucket: backend.bucket, Key: key }));
        return getSignedUrl(backend.client, new GetObjectCommand({ Bucket: backend.bucket, Key: key }), {
          expiresIn: clamped ?? 300,
        });
      } catch (error) {
        if (isNotFoundError(error)) continue;
        if (isCapExceededError(error)) throw new Error(STORAGE_CAP_MESSAGE);
        throw error;
      }
    }
    throw new Error(`Storage object ${key} was not found in any configured bucket`);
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
/** Size in bytes of a stored object, or null when it cannot be found. */
export async function storageSize(relKey: string): Promise<number | null> {
  const key = normalizeKey(relKey);
  if (storageDriver() === "local") {
    const info = await stat(localStoragePath(key)).catch(() => null);
    return info ? info.size : null;
  }
  for (const backend of orderedBackends()) {
    try {
      const head = await backend.client.send(new HeadObjectCommand({ Bucket: backend.bucket, Key: key }));
      return head.ContentLength ?? null;
    } catch {
      // Supabase answers 403 (not 404) for keys it does not hold, so any
      // failure here just means "try the next bucket".
      continue;
    }
  }
  return null;
}

export async function storageRead(relKey: string): Promise<Buffer> {
  const key = normalizeKey(relKey);

  if (storageDriver() === "local") {
    return readFile(localStoragePath(key));
  }

  const backends = orderedBackends();
  if (backends.length > 0) {
    for (const backend of backends) {
      try {
        const object = await backend.client.send(new GetObjectCommand({ Bucket: backend.bucket, Key: key }));
        if (!object.Body) throw new Error(`Storage object ${key} has no body`);
        return Buffer.from(await (object.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray());
      } catch (error) {
        if (isNotFoundError(error)) continue;
        if (isCapExceededError(error)) throw new Error(STORAGE_CAP_MESSAGE);
        throw error;
      }
    }
    throw new Error(`Storage object ${key} was not found in any configured bucket`);
  }

  const response = await fetch(await storageGetSignedUrl(key, 300));
  if (!response.ok) throw new Error(`Storage read failed (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

export interface OpenedStorageObject {
  body: Readable;
  contentLength?: number;
  contentType?: string;
  etag?: string;
  contentRange?: string;
}

/**
 * Open an object as a readable stream instead of buffering it. Used by the
 * document viewer so a large PDF starts rendering before it has fully
 * downloaded. `range` is forwarded to the bucket when it looks like a valid
 * HTTP byte range.
 */
export async function storageOpen(relKey: string, range?: string): Promise<OpenedStorageObject> {
  const key = normalizeKey(relKey);

  if (storageDriver() === "local") {
    const full = localStoragePath(key);
    const info = await stat(full);
    return { body: createReadStream(full), contentLength: info.size };
  }

  const backends = orderedBackends();
  if (backends.length > 0) {
    let lastError: unknown = null;
    for (const backend of backends) {
      try {
        const object = await backend.client.send(
          new GetObjectCommand({
            Bucket: backend.bucket,
            Key: key,
            Range: range,
          }),
        );
        if (!object.Body) throw new Error(`Storage object ${key} has no body`);
        return {
          body: object.Body as Readable,
          contentLength: object.ContentLength,
          contentType: object.ContentType,
          etag: object.ETag,
          contentRange: object.ContentRange,
        };
      } catch (error) {
        if (isNotFoundError(error)) {
          lastError = error;
          continue;
        }
        if (isCapExceededError(error)) throw new Error(STORAGE_CAP_MESSAGE);
        throw error;
      }
    }
    throw lastError ?? new Error(`Storage object ${key} was not found in any configured bucket`);
  }

  const response = await fetch(await storageGetSignedUrl(key, 300));
  if (!response.ok || !response.body) throw new Error(`Storage read failed (${response.status})`);
  return {
    body: Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    contentLength: Number(response.headers.get("content-length")) || undefined,
    contentType: response.headers.get("content-type") ?? undefined,
  };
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
  const seen = new Set<string>();
  const objects: StorageObject[] = [];
  for (const backend of orderedBackends()) {
    let listed: StorageObject[];
    try {
      listed = await storageBackendList(backend.name, normalized);
    } catch (error) {
      console.error(`[Storage] listing ${backend.name} failed:`, error);
      continue;
    }
    for (const object of listed) {
      if (seen.has(object.key)) continue;
      seen.add(object.key);
      objects.push(object);
    }
  }
  return objects;
}

export async function storageDelete(relKey: string): Promise<void> {
  const key = normalizeKey(relKey);
  if (storageDriver() === "local") {
    await unlink(localStoragePath(key)).catch(() => undefined);
    return;
  }
  for (const backend of orderedBackends()) {
    try {
      await backend.client.send(new DeleteObjectCommand({ Bucket: backend.bucket, Key: key }));
      invalidateBackendUsage(backend.name);
    } catch (error) {
      if (!isNotFoundError(error)) throw error;
    }
  }
}

