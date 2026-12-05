import type { Express, Request } from "express";
import { eq } from "drizzle-orm";
import { getDb } from "../db.js";
import { marketplaceListings } from "../../drizzle/schema.js";
import { getListingFileAccess } from "../marketplace.js";
import { storageRead } from "../storage.js";
import { sdk } from "./sdk.js";

function contentTypeFor(listing: { mimeType: string; storageKey: string }) {
  if (listing.mimeType) return listing.mimeType;
  const lower = listing.storageKey.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

function downloadName(title: string, key: string) {
  const extension = key.toLowerCase().split(".").pop() ?? "pdf";
  const base = title.replace(/[^a-zA-Z0-9._ -]/g, "").trim().slice(0, 120) || "find-mabuku-document";
  return `${base}.${extension}`;
}

function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  let start = rawStart ? Number(rawStart) : size - Number(rawEnd);
  let end = rawStart && rawEnd ? Number(rawEnd) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  start = Math.max(0, start);
  end = Math.min(size - 1, end);
  if (start > end) return null;
  return { start, end };
}

async function requireUser(req: Request) {
  try {
    return await sdk.authenticateRequest(req as Parameters<typeof sdk.authenticateRequest>[0]);
  } catch {
    return null;
  }
}

function parseId(req: Request) {
  const id = Number((req.params as Record<string, string>).id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function registerMarketplaceFileRoutes(app: Express) {
  app.get("/api/market/:id/cover", async (req, res) => {
    const id = parseId(req);
    if (!id) {
      res.status(400).json({ error: "Unknown listing." });
      return;
    }
    const user = await requireUser(req);
    const db = await getDb();
    if (!db) {
      res.status(503).json({ error: "Storage is unavailable." });
      return;
    }
    const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, id));
    if (!listing?.coverStorageKey) {
      res.status(404).end();
      return;
    }
    const visible = listing.status === "published" || user?.role === "admin" || user?.id === listing.sellerUserId;
    if (!visible) {
      res.status(404).end();
      return;
    }
    try {
      const buffer = await storageRead(listing.coverStorageKey);
      const lower = listing.coverStorageKey.toLowerCase();
      res.set("Content-Type", lower.endsWith(".png") ? "image/png" : "image/jpeg");
      res.set("Cache-Control", "public, max-age=86400");
      res.set("Content-Length", String(buffer.length));
      res.end(buffer);
    } catch (error) {
      console.error("[MarketplaceFiles] cover read failed:", error);
      res.status(404).end();
    }
  });

  app.get("/api/market/:id/file", async (req, res) => {
    const id = parseId(req);
    const user = await requireUser(req);
    if (!id) {
      res.status(400).json({ error: "Unknown listing." });
      return;
    }
    if (!user) {
      res.status(401).json({ error: "Sign in to open this file.", code: "auth_required" });
      return;
    }
    const listing = await getListingFileAccess(id, user.id, user.role === "admin");
    if (!listing) {
      res.status(403).json({ error: "Buy this book to read the full file.", code: "purchase_required" });
      return;
    }
    try {
      const buffer = await storageRead(listing.storageKey);
      const range = parseRange(req.headers.range, buffer.length);
      res.set("Content-Type", contentTypeFor(listing));
      res.set("Cache-Control", "private, max-age=300");
      res.set("Accept-Ranges", "bytes");
      res.set("Content-Disposition", "inline");
      if (range) {
        res.status(206);
        res.set("Content-Range", `bytes ${range.start}-${range.end}/${buffer.length}`);
        res.set("Content-Length", String(range.end - range.start + 1));
        res.end(buffer.subarray(range.start, range.end + 1));
        return;
      }
      res.set("Content-Length", String(buffer.length));
      res.end(buffer);
    } catch (error) {
      console.error("[MarketplaceFiles] read failed:", error);
      res.status(502).json({ error: "The document could not be loaded. Please try again." });
    }
  });

  app.get("/api/market/:id/download", async (req, res) => {
    const id = parseId(req);
    const user = await requireUser(req);
    if (!id) {
      res.status(400).json({ error: "Unknown listing." });
      return;
    }
    if (!user) {
      res.status(401).json({ error: "Sign in to download this file.", code: "auth_required" });
      return;
    }
    const listing = await getListingFileAccess(id, user.id, user.role === "admin");
    if (!listing) {
      res.status(403).json({ error: "Buy this book to download it.", code: "purchase_required" });
      return;
    }
    try {
      const buffer = await storageRead(listing.storageKey);
      const fileName = downloadName(listing.title, listing.storageKey);
      res.set("Content-Type", contentTypeFor(listing));
      res.set("Content-Disposition", `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      res.set("Content-Length", String(buffer.length));
      res.set("Cache-Control", "private, max-age=0");
      res.end(buffer);
    } catch (error) {
      console.error("[MarketplaceFiles] download failed:", error);
      res.status(502).json({ error: "The document could not be downloaded. Please try again." });
    }
  });
}
