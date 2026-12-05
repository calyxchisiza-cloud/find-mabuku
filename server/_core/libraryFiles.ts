import type { Express, Request, Response } from "express";
import { getPublishedItemFile, incrementItemCounter, recordLibraryEvent, type LibraryFileItemType } from "../db.js";
import { storageOpen } from "../storage.js";
import { getSubscriptionStatus, subscriptionPriceMwk } from "../marketplace.js";
import { sdk } from "./sdk.js";
import { proxySourceDocument } from "./sourceProxy.js";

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
  return null;
}

function downloadName(title: string, key: string) {
  const extension = key.toLowerCase().split(".").pop() ?? "pdf";
  const base = title.replace(/[^a-zA-Z0-9._ -]/g, "").trim().slice(0, 120) || "find-mabuku-document";
  return `${base}.${extension}`;
}

// Mirrors live on a CDN that already supports Range and CORS, so a redirect
// keeps the serverless function out of the transfer path. That is what makes a
// 120 MB textbook open on a slow connection instead of timing out.
function serveMirror(res: Response, mirrorUrl: string, cacheControl: string) {
  res.set("Cache-Control", cacheControl);
  res.set("Access-Control-Allow-Origin", "*");
  res.redirect(307, mirrorUrl);
}

function corsPreflight(_req: Request, res: Response) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "Range");
  res.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.status(204).end();
}

export function registerLibraryFileRoutes(app: Express) {
  app.options("/api/library/:itemType/:id/file", corsPreflight);
  app.options("/api/library/:itemType/:id/download", corsPreflight);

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
    if (item.mirrorUrl) {
      serveMirror(res, item.mirrorUrl, "public, max-age=300");
      return;
    }
    try {
      const opened = await storageOpen(item.storageKey, req.headers.range);
      const type = contentTypeForKey(item.storageKey) ?? opened.contentType ?? "application/octet-stream";
      res.status(opened.contentRange ? 206 : 200);
      res.set("Content-Type", type);
      res.set("Cache-Control", "public, max-age=3600");
      res.set("Accept-Ranges", "bytes");
      res.set("Content-Disposition", "inline");
      res.set("Access-Control-Allow-Origin", "*");
      res.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
      if (opened.contentRange) res.set("Content-Range", opened.contentRange);
      if (opened.contentLength != null) res.set("Content-Length", String(opened.contentLength));
      if (opened.etag) res.set("ETag", opened.etag);
      opened.body.on("error", (error) => {
        console.error("[LibraryFiles] stream failed:", error);
        res.destroy(error);
      });
      opened.body.pipe(res);
    } catch (error) {
      console.error("[LibraryFiles] read failed:", error);
      if (item.sourceUrl && (await proxySourceDocument(req, res, item.sourceUrl))) return;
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
    if (item.mirrorUrl) {
      serveMirror(res, item.mirrorUrl, "private, max-age=0");
      res.on("finish", () => {
        void (async () => {
          await incrementItemCounter(target.itemType, target.id, "download");
          await recordLibraryEvent({ userId: user?.id ?? null, itemType: target.itemType, itemId: target.id, kind: "download" });
        })().catch((error) => console.error("[LibraryFiles] counter failed:", error));
      });
      return;
    }
    try {
      const opened = await storageOpen(item.storageKey);
      const fileName = downloadName(item.title, item.storageKey);
      res.set("Content-Type", contentTypeForKey(item.storageKey) ?? opened.contentType ?? "application/octet-stream");
      res.set("Content-Disposition", `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
      if (opened.contentLength != null) res.set("Content-Length", String(opened.contentLength));
      res.set("Cache-Control", "private, max-age=0");
      opened.body.on("error", (error) => {
        console.error("[LibraryFiles] download stream failed:", error);
        res.destroy(error);
      });
      opened.body.pipe(res);
      res.on("finish", () => {
        void (async () => {
          await incrementItemCounter(target.itemType, target.id, "download");
          await recordLibraryEvent({ userId: user?.id ?? null, itemType: target.itemType, itemId: target.id, kind: "download" });
        })().catch((error) => console.error("[LibraryFiles] counter failed:", error));
      });
    } catch (error) {
      console.error("[LibraryFiles] download failed:", error);
      if (item.sourceUrl && (await proxySourceDocument(req, res, item.sourceUrl, "private, no-store"))) return;
      res.status(502).json({ error: "The document could not be downloaded. Please try again." });
    }
  });
}
