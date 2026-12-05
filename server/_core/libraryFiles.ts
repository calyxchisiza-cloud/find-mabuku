import type { Express, Request } from "express";
import { getPublishedItemFile, incrementItemCounter, recordLibraryEvent, type LibraryFileItemType } from "../db.js";
import { storageRead } from "../storage.js";
import { getSubscriptionStatus, subscriptionPriceMwk } from "../marketplace.js";
import { sdk } from "./sdk.js";

function parseTarget(req: Request): { itemType: LibraryFileItemType; id: number } | null {
  const rawType = (req.params as Record<string, string>).itemType;
  const rawId = (req.params as Record<string, string>).id;
  if (rawType !== "paper" && rawType !== "resource") return null;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return { itemType: rawType, id };
}

function contentTypeForKey(key: string) {
  const lower = key.toLowerCase();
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

export function registerLibraryFileRoutes(app: Express) {
  app.get("/api/library/:itemType/:id/file", async (req, res) => {
    const target = parseTarget(req);
    if (!target) {
      res.status(400).json({ error: "Unknown library item." });
      return;
    }
    const item = await getPublishedItemFile(target.itemType, target.id);
    if (!item) {
      res.status(404).json({ error: "This document is not available." });
      return;
    }
    try {
      const buffer = await storageRead(item.storageKey);
      const type = contentTypeForKey(item.storageKey);
      const range = parseRange(req.headers.range, buffer.length);
      res.set("Content-Type", type);
      res.set("Cache-Control", "public, max-age=3600");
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
      console.error("[LibraryFiles] read failed:", error);
      res.status(502).json({ error: "The document could not be loaded. Please try again." });
    }
  });

  app.get("/api/library/:itemType/:id/download", async (req, res) => {
    const target = parseTarget(req);
    if (!target) {
      res.status(400).json({ error: "Unknown library item." });
      return;
    }
    const item = await getPublishedItemFile(target.itemType, target.id);
    if (!item) {
      res.status(404).json({ error: "This document is not available." });
      return;
    }
    let user = null;
    try {
      user = await sdk.authenticateRequest(req as Parameters<typeof sdk.authenticateRequest>[0]);
    } catch {
      user = null;
    }
    if (!user) {
      res.status(401).json({ error: "Sign in to download books.", code: "auth_required" });
      return;
    }
    if (user.role !== "admin") {
      const subscription = await getSubscriptionStatus(user.id);
      if (!subscription.active) {
        res.status(402).json({
          error: `Downloads need a Find Mabuku subscription — MK ${subscriptionPriceMwk().toLocaleString("en-US")} a month. It also removes ads.`,
          code: "subscription_required",
          priceMwk: subscriptionPriceMwk(),
        });
        return;
      }
    }
    try {
      const buffer = await storageRead(item.storageKey);
      const fileName = downloadName(item.title, item.storageKey);
      res.set("Content-Type", contentTypeForKey(item.storageKey));
      res.set("Content-Disposition", `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      res.set("Content-Length", String(buffer.length));
      res.set("Cache-Control", "private, max-age=0");
      res.end(buffer);
      void (async () => {
        await incrementItemCounter(target.itemType, target.id, "download");
        await recordLibraryEvent({ userId: user?.id ?? null, itemType: target.itemType, itemId: target.id, kind: "download" });
      })().catch((error) => console.error("[LibraryFiles] counter failed:", error));
    } catch (error) {
      console.error("[LibraryFiles] download failed:", error);
      res.status(502).json({ error: "The document could not be downloaded. Please try again." });
    }
  });
}
