import { backendUsage, orderedBackends, storageDriver, storageFullMessage, uploadTargets } from "../storage.js";

// Free tiers: Supabase 1 GiB, Backblaze B2 10 GiB. Limits come from the storage backends.
const FALLBACK_LIMIT_BYTES = 1024 * 1024 * 1024;

export function storageLimitBytes() {
  const backends = orderedBackends();
  if (backends.length === 0) {
    const configured = Number(process.env.STORAGE_LIMIT_BYTES);
    return Number.isFinite(configured) && configured > 0 ? configured : FALLBACK_LIMIT_BYTES;
  }
  return backends.reduce((total, backend) => total + backend.limitBytes, 0);
}

export async function getStorageUsage(force = false) {
  const backends = orderedBackends();
  let bytes = 0;
  let objects = 0;
  for (const backend of backends) {
    try {
      const usage = await backendUsage(backend, force);
      bytes += usage.bytes;
      objects += usage.objects;
    } catch (error) {
      console.error(`[Storage] usage check for ${backend.name} failed:`, error);
    }
  }
  return { at: Date.now(), bytes, objects };
}

/** Refuse new uploads only when no configured backend can take the file. Local dev is exempt. */
export async function assertStorageHeadroom(incomingBytes: number) {
  if (storageDriver() === "local") return;
  const targets = await uploadTargets(incomingBytes);
  if (targets.length === 0) throw new Error(storageFullMessage());
}
