import type { Express } from "express";
import { findPublishedSourceForStorageKey } from "../db.js";
import { localStoragePath, storageDriver, storageGetSignedUrl } from "../storage.js";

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
      const url = await storageGetSignedUrl(key, 300);
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      try {
        const fallback = await findPublishedSourceForStorageKey(key);
        if (fallback?.sourceUrl && /^https?:\/\//i.test(fallback.sourceUrl)) {
          res.set("Cache-Control", "no-store");
          res.redirect(302, fallback.sourceUrl);
          return;
        }
      } catch (lookupError) {
        console.error("[StorageProxy] source fallback failed:", lookupError);
      }
      res.status(502).send("Storage proxy error");
    }
  });
}
