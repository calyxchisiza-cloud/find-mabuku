import type { Express, Request, Response } from "express";
import { findPublishedSourceForStorageKey } from "../db.js";
import { localStoragePath, storageDriver, storageGetSignedUrl } from "../storage.js";
import { proxySourceDocument } from "./sourceProxy.js";

export function isStorageGatewayKeyAllowed(rawKey: string, modeRaw: string | undefined): boolean {
  if (!rawKey) return false;
  let current = rawKey;
  for (let i = 0; i < 3; i++) {
    let decoded = current;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return false;
    }
    const cleaned = decoded.replace(/^\/+/, "");
    if (!cleaned || cleaned.includes("\\") || cleaned.includes("\0")) return false;
    const segs = cleaned.split("/");
    if (segs.some((seg) => !seg || seg === "." || seg === "..")) return false;
    if (segs[0].toLowerCase() === "private") return false;
    if (decoded === current) break;
    current = decoded;
  }
  const normalized = current.replace(/^\/+/, "");
  const mode = (modeRaw ?? "").trim();
  if (mode === "" || mode === "legacy_all") return true;
  if (mode === "strict_public_only") return normalized.startsWith("public/");
  return false;
}

export function registerStorageProxy(app: Express) {
  // Every PDF open hits this route. Re-signing on each request costs a function
  // invocation per range request and gives the browser/CDN a new URL every time,
  // so a signed URL is minted once and reused until shortly before it expires.
  const signedUrlCache = new Map<string, { url: string; freshUntil: number }>();
  const SIGNED_URL_TTL_SECONDS = 1800;
  const SIGNED_URL_REUSE_MS = 20 * 60_000;

  async function cachedSignedUrl(key: string): Promise<string> {
    const hit = signedUrlCache.get(key);
    if (hit && hit.freshUntil > Date.now()) return hit.url;
    if (signedUrlCache.size >= 500) {
      const now = Date.now();
      for (const [cachedKey, entry] of signedUrlCache) {
        if (entry.freshUntil <= now) signedUrlCache.delete(cachedKey);
      }
    }
    const url = await storageGetSignedUrl(key, SIGNED_URL_TTL_SECONDS);
    signedUrlCache.set(key, { url, freshUntil: Date.now() + SIGNED_URL_REUSE_MS });
    return url;
  }

  app.options("/manus-storage/*", (_req: Request, res: Response) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Headers", "Range");
    res.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.status(204).end();
  });

  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!isStorageGatewayKeyAllowed(key, process.env.MANUS_STORAGE_GATEWAY_MODE)) {
      res.set("Cache-Control", "no-store");
      res.status(404).send("Not Found");
      return;
    }

    if (storageDriver() === "local") {
      res.set("Cache-Control", "public, max-age=86400");
      res.sendFile(localStoragePath(key), (err) => {
        if (err && !res.headersSent) res.status(404).end();
      });
      return;
    }

    try {
      const url = await cachedSignedUrl(key);
      res.set("Cache-Control", "public, max-age=120, s-maxage=300, stale-while-revalidate=600");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      try {
        const fallback = await findPublishedSourceForStorageKey(key);
        // Stream the publisher's copy through our origin rather than redirecting:
        // in-app PDF viewers cannot follow a cross-origin redirect.
        if (fallback?.sourceUrl && (await proxySourceDocument(req, res, fallback.sourceUrl, "public, max-age=600, s-maxage=600"))) {
          return;
        }
      } catch (lookupError) {
        console.error("[StorageProxy] source fallback failed:", lookupError);
      }
      res.status(502).send("Storage proxy error");
    }
  });
}
