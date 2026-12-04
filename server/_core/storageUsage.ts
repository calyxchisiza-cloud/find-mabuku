import { storageDriver, storageList } from "../storage.js";

// Supabase's free bucket is 1 GiB; the dashboard reports MiB usage.
const DEFAULT_LIMIT_BYTES = 1024 * 1024 * 1024;
const CACHE_MS = 60_000;

let cache: { at: number; bytes: number; objects: number } | null = null;

export function storageLimitBytes() {
  const configured = Number(process.env.STORAGE_LIMIT_BYTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_LIMIT_BYTES;
}

export async function getStorageUsage(force = false) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache;
  const objects = await storageList("");
  const bytes = objects.reduce((total, object) => total + object.size, 0);
  cache = { at: Date.now(), bytes, objects: objects.length };
  return cache;
}

/** Refuse new uploads before the bucket runs out of room. Local dev is exempt. */
export async function assertStorageHeadroom(incomingBytes: number) {
  if (storageDriver() === "local") return;
  const limit = storageLimitBytes();
  const usage = await getStorageUsage(true);
  if (usage.bytes + incomingBytes > limit) {
    const freeMb = Math.max(0, limit - usage.bytes) / 1024 / 1024;
    throw new Error(`Library storage is almost full (${freeMb.toFixed(0)} MB free). This upload was paused — free space or upgrade the storage plan to continue.`);
  }
}
