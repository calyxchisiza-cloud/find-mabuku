import type { Express, Request, Response } from "express";
import { getPublishedItemFile, incrementItemCounter, recordLibraryEvent, type LibraryFileItemType } from "../db.js";
import { storageOpen, storageSize, STORAGE_CAP_MESSAGE } from "../storage.js";
import { getSubscriptionStatus, subscriptionPriceMwk } from "../marketplace.js";
import { getDownloadPolicy } from "../settings.js";
import { evaluateDownload, readGuestDownloadKeys, writeGuestDownloadKeys, type DownloadAccess } from "../downloads.js";
import { sdk } from "./sdk.js";
import { proxySourceDocument, safeDocumentType } from "./sourceProxy.js";
import { clientIp, readDeviceId, readDeviceModel, userAgentOf } from "./requestMeta.js";
import { BLOCKED_MESSAGE } from "./trpc.js";
import { hasUserBlocks, isAccessBlocked, touchTrackedDevice, touchUserDevice } from "../devices.js";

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

function isStorageCapError(error: unknown) {
  return error instanceof Error && error.message === STORAGE_CAP_MESSAGE;
}

async function resolveViewer(req: Request) {
  try {
    return await sdk.authenticateRequest(req as Parameters<typeof sdk.authenticateRequest>[0]);
  } catch {
    return null;
  }
}

async function isRequestBlocked(req: Request, knownUser?: { id: number; role: string } | null) {
  const deviceId = readDeviceId(req);
  const ip = clientIp(req);
  const user = knownUser === undefined && (await hasUserBlocks()) ? await resolveViewer(req) : knownUser;
  if (user?.role === "admin") return false;
  return isAccessBlocked({ userId: user?.id ?? null, deviceId, ip });
}

function sendBlocked(res: Response) {
  res.status(403).json({ error: BLOCKED_MESSAGE, code: "blocked" });
}

async function viewerHasPlus(req: Request, knownUser?: { id: number; role: string } | null) {
  const user = knownUser ?? (await resolveViewer(req));
  if (!user) return { user: null, ok: false };
  if (user.role === "admin") return { user, ok: true };
  const subscription = await getSubscriptionStatus(user.id).catch(() => null);
  return { user, ok: Boolean(subscription?.active) };
}

/** Excel and Succeed / Arise stay behind Mabuku Plus even for direct file URLs. */
async function assertPremiumCatalogAccess(
  req: Request,
  res: Response,
  item: { catalogAccess?: string | null },
) {
  if (item.catalogAccess !== "plus_search") return true;
  const { ok } = await viewerHasPlus(req);
  if (ok) return true;
  res.status(403).json({
    error: "This book is included with Mabuku Plus. Subscribe, then search for it in the library.",
    code: "plus_required",
  });
  return false;
}

async function resolveDownloadAccess(req: Request, itemType: LibraryFileItemType, id: number, resourceType?: string | null) {  const policy = await getDownloadPolicy();
  const user = await resolveViewer(req);
  let subscriber = false;
  if (user && user.role !== "admin") {
    const subscription = await getSubscriptionStatus(user.id).catch(() => null);
    subscriber = Boolean(subscription?.active);
  }
  const access = await evaluateDownload({ req, policy, itemType, itemId: id, resourceType, user, subscriber });
  return { user, access, policy };
}

function accessMessage(access: DownloadAccess, memberLimit: number, priceMwk: number) {
  if (access.code === "signin_required") {
    return `You have used your ${access.limit ?? 0} free downloads. Sign in to get ${memberLimit} more, or get Mabuku Plus for unlimited downloads.`;
  }
  if (access.code === "subscription_required") {
    return access.reason === "member_limit"
      ? `You have used your ${access.limit ?? 0} free downloads. Mabuku Plus unlocks unlimited downloads and removes ads.`
      : `Downloads of this title need Mabuku Plus — MK ${priceMwk.toLocaleString("en-US")} a month. It also removes ads.`;
  }
  return "This download is not available right now.";
}

const fileSizeCache = new Map<string, number | null>();

export function registerLibraryFileRoutes(app: Express) {
  app.options("/api/library/:itemType/:id/file", corsPreflight);
  app.options("/api/library/:itemType/:id/download", corsPreflight);
  app.options("/api/library/:itemType/:id/access", corsPreflight);

  app.get("/api/library/download-policy", async (req, res) => {
    const policy = await getDownloadPolicy().catch(() => null);
    if (!policy) {
      res.status(503).json({ error: "The download policy could not be loaded." });
      return;
    }
    res.set("Cache-Control", "no-store, private");
    res.set("Access-Control-Allow-Origin", "*");
    res.json({
      mode: policy.mode,
      guestLimit: policy.guestLimit,
      memberLimit: policy.memberLimit,
      categories: policy.categories,
      guestUsed: readGuestDownloadKeys(req).length,
      priceMwk: await subscriptionPriceMwk(),
    });
  });

  app.get("/api/library/:itemType/:id/access", async (req, res) => {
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
    if (!(await assertPremiumCatalogAccess(req, res, item))) return;
    const { user, access, policy } = await resolveDownloadAccess(req, target.itemType, target.id, item.resourceType);
    if (await isRequestBlocked(req, user)) {
      sendBlocked(res);
      return;
    }
    const priceMwk = await subscriptionPriceMwk();
    res.set("Cache-Control", "no-store, private");
    res.set("Access-Control-Allow-Origin", "*");
    res.json({
      allowed: access.allowed,
      code: access.code,
      reason: access.reason,
      category: access.category,
      limit: access.limit,
      used: access.used,
      guest: access.guest,
      guestLimit: policy.guestLimit,
      memberLimit: policy.memberLimit,
      priceMwk,
      message: access.allowed ? null : accessMessage(access, policy.memberLimit, priceMwk),
    });
  });

  // File size before opening, so readers on mobile data can decide first.
  app.get("/api/library/:itemType/:id/size", async (req, res) => {
    const target = parseTarget(req);
    if (!target) {
      res.status(400).json({ error: "Unknown library item." });
      return;
    }
    const cacheKey = `${target.itemType}:${target.id}`;
    let bytes = fileSizeCache.get(cacheKey);
    if (bytes === undefined) {
      const item = await getPublishedItemFile(target.itemType, target.id);
      if (!item?.storageKey) {
        res.status(404).json({ error: "This document is not available." });
        return;
      }
      bytes = await storageSize(item.storageKey).catch(() => null);
      if (fileSizeCache.size > 5000) fileSizeCache.clear();
      fileSizeCache.set(cacheKey, bytes);
    }
    res.set("Cache-Control", "public, max-age=86400");
    res.set("Access-Control-Allow-Origin", "*");
    res.json({ bytes });
  });

  app.get("/api/library/:itemType/:id/file", async (req, res) => {
    const target = parseTarget(req);
    if (!target) {
      res.status(400).json({ error: "Unknown library item." });
      return;
    }
    if (await isRequestBlocked(req)) {
      sendBlocked(res);
      return;
    }
    const item = await getPublishedItemFile(target.itemType, target.id);
    if (!item) {
      res.status(404).json({ error: "This document is not available." });
      return;
    }
    if (!(await assertPremiumCatalogAccess(req, res, item))) return;
    if (item.mirrorUrl) {
      serveMirror(res, item.mirrorUrl, "public, max-age=300");
      return;
    }
    try {
      const opened = await storageOpen(item.storageKey, req.headers.range);
      const type = safeDocumentType(contentTypeForKey(item.storageKey) ?? opened.contentType) ?? "application/octet-stream";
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
      if (isStorageCapError(error)) {
        res.status(503).json({ error: STORAGE_CAP_MESSAGE, code: "storage_cap" });
        return;
      }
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
    if (!(await assertPremiumCatalogAccess(req, res, item))) return;
    const { user, access, policy } = await resolveDownloadAccess(req, target.itemType, target.id, item.resourceType);
    if (await isRequestBlocked(req, user)) {
      sendBlocked(res);
      return;
    }
    if (!access.allowed) {
      const status = access.code === "subscription_required" ? 402 : 403;
      const priceMwk = await subscriptionPriceMwk();
      res.status(status).json({
        error: accessMessage(access, policy.memberLimit, priceMwk),
        code: access.code,
        reason: access.reason,
        limit: access.limit,
        used: access.used,
        priceMwk,
      });
      return;
    }
    const itemKey = `${target.itemType}:${target.id}`;
    const deviceId = readDeviceId(req);
    const ip = clientIp(req);
    const model = readDeviceModel(req);
    if (user && deviceId) {
      await touchUserDevice({ userId: user.id, deviceId, ip, ua: userAgentOf(req), model }).catch(() => undefined);
    }
    // Guests are only tracked while limits are on, so switching limits on later
    // starts everyone with a clean count.
    if (!user && policy.mode === "limited" && !access.guestKeys.includes(itemKey)) {
      writeGuestDownloadKeys(res, [...access.guestKeys, itemKey]);
    }
    if (item.mirrorUrl) {
      serveMirror(res, item.mirrorUrl, "private, max-age=0");
      res.on("finish", () => {
        void (async () => {
          await incrementItemCounter(target.itemType, target.id, "download");
          await recordLibraryEvent({ userId: user?.id ?? null, itemType: target.itemType, itemId: target.id, kind: "download", deviceId, ip });
          await touchTrackedDevice({ deviceId, ip, ua: userAgentOf(req), model, events: 1 });
        })().catch((error) => console.error("[LibraryFiles] counter failed:", error));
      });
      return;
    }
    try {
      const opened = await storageOpen(item.storageKey);
      const fileName = downloadName(item.title, item.storageKey);
      res.set("Content-Type", safeDocumentType(contentTypeForKey(item.storageKey) ?? opened.contentType) ?? "application/octet-stream");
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
          await recordLibraryEvent({ userId: user?.id ?? null, itemType: target.itemType, itemId: target.id, kind: "download", deviceId, ip });
          await touchTrackedDevice({ deviceId, ip, ua: userAgentOf(req), model, events: 1 });
        })().catch((error) => console.error("[LibraryFiles] counter failed:", error));
      });
    } catch (error) {
      console.error("[LibraryFiles] download failed:", error);
      if (isStorageCapError(error)) {
        res.status(503).json({ error: STORAGE_CAP_MESSAGE, code: "storage_cap" });
        return;
      }
      if (item.sourceUrl && (await proxySourceDocument(req, res, item.sourceUrl, "private, no-store"))) return;
      res.status(502).json({ error: "The document could not be downloaded. Please try again." });
    }
  });
}
