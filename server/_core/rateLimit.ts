import type { Request } from "express";

type Bucket = number[];

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = { limit: number; windowMs: number };

function firstHeader(req: Pick<Request, "headers">, name: string): string {
  const value = req.headers[name];
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").split(",")[0].trim();
}

/**
 * The caller's IP. Vercel sets x-vercel-forwarded-for / x-real-ip itself and
 * overwrites whatever the client sent, so those are trusted first. The
 * client-controlled x-forwarded-for is only a fallback for other hosts.
 */
export function clientIp(req: Pick<Request, "headers" | "ip"> & { socket?: { remoteAddress?: string } }): string {
  const ip =
    firstHeader(req, "x-vercel-forwarded-for") ||
    firstHeader(req, "x-real-ip") ||
    firstHeader(req, "x-forwarded-for") ||
    req.ip ||
    req.socket?.remoteAddress ||
    "unknown";
  return ip.replace(/^::ffff:/i, "").slice(0, 64);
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

// ---------------------------------------------------------------------------
// Shared limiter. On Vercel every function instance has its own memory, so the
// in-memory buckets above only limit one warm instance. consumeShared keeps a
// fixed-window counter in MySQL (table rateLimitHits) that every instance sees.
// If the database is unreachable or the table is missing it falls back to the
// in-memory limiter rather than blocking or opening everything up.

let sharedDisabledUntil = 0;

async function consumeInDb(key: string, { limit, windowMs }: RateLimitOptions): Promise<boolean> {
  const { getDb } = await import("../db.js");
  const { sql } = await import("drizzle-orm");
  const db = await getDb();
  if (!db) throw new Error("no database");
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const bucketKey = key.slice(0, 191);
  // LAST_INSERT_ID(expr) makes the new count come back in insertId in the same
  // round trip. A fresh insert reports insertId 0, which means this is hit #1.
  const result = (await db.execute(
    sql`INSERT INTO rateLimitHits (bucketKey, windowStart, hits, expiresAt)
        VALUES (${bucketKey}, ${windowStart}, 1, ${windowStart + windowMs})
        ON DUPLICATE KEY UPDATE hits = LAST_INSERT_ID(hits + 1)`,
  )) as unknown as [{ insertId?: number }];
  const hits = Number(result?.[0]?.insertId) || 1;
  if (Math.random() < 0.01) {
    void db.execute(sql`DELETE FROM rateLimitHits WHERE expiresAt < ${now} LIMIT 5000`).catch(() => undefined);
  }
  return hits <= limit;
}

export async function consumeShared(key: string, options: RateLimitOptions): Promise<boolean> {
  if (options.limit <= 0) return true;
  const useDb = !process.env.VITEST && process.env.NODE_ENV !== "test" && Date.now() >= sharedDisabledUntil;
  if (useDb) {
    try {
      return await consumeInDb(key, options);
    } catch (error) {
      // Back off for a minute so a missing table does not add a failing query to every request.
      sharedDisabledUntil = Date.now() + 60_000;
      console.warn("[RateLimit] shared store unavailable, using in-memory limits:", error instanceof Error ? error.message : error);
    }
  }
  return consume(key, options);
}
