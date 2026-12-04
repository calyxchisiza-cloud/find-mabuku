import type { Request } from "express";

type Bucket = number[];

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = { limit: number; windowMs: number };

export function clientIp(req: Pick<Request, "headers" | "ip"> & { headers: Record<string, string | string[] | undefined> }): string {
  const forwarded = req.headers["x-forwarded-for"];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return first?.split(",")[0]?.trim() || req.ip || "unknown";
}

// A limit of 0 (or less) disables the check, so operators can opt out via env.
export function consume(key: string, { limit, windowMs }: RateLimitOptions): boolean {
  if (limit <= 0) return true;
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (buckets.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 10_000) {
    for (const [bucketKey, timestamps] of buckets) {
      if (!timestamps.some((timestamp) => timestamp > cutoff)) buckets.delete(bucketKey);
    }
  }
  return true;
}

export function limitFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function resetRateLimits(): void {
  buckets.clear();
}
