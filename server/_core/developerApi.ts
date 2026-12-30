import type { Express, Request, Response } from "express";
import { z } from "zod";
import { getPublishedItemFile, listPublishedPapers, listPublishedResources } from "../db.js";
import { createResourceSubmission } from "../db.js";
import { storageOpen, storagePutPrivate } from "../storage.js";
import { assertStorageHeadroom } from "./storageUsage.js";
import { safeDocumentType } from "./sourceProxy.js";
import { fileMatchesType } from "../routes/shared.js";
import {
  checkRequestQuota,
  checkUploadQuota,
  dispatchWebhookEvent,
  getApiUsage,
  getDeveloperAccess,
  logApiRequest,
  authenticateApiKey,
  type ApiKeyContext,
} from "../developers.js";

function cors(res: Response) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Range");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
}

function fail(res: Response, status: number, code: string, message: string) {
  cors(res);
  res.status(status).json({ error: { code, message } });
}

async function requireKey(req: Request, res: Response): Promise<ApiKeyContext | null> {
  cors(res);
  const header = req.headers.authorization ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  const context = await authenticateApiKey(token).catch(() => null);
  if (!context) {
    fail(res, 401, "unauthorized", "Send a valid secret key as a Bearer token. Create one in your dashboard under Developer tools.");
    return null;
  }
  try {
    await checkRequestQuota(context.user.id);
  } catch (error) {
    fail(res, 429, "quota_exceeded", error instanceof Error ? error.message : "Monthly API limit reached.");
    return null;
  }
  res.on("finish", () => {
    void logApiRequest(context.user.id, context.keyId, req.method, req.originalUrl.split("?")[0] ?? req.path, res.statusCode).catch((error) =>
      console.warn("[DeveloperAPI] usage log:", error instanceof Error ? error.message : error),
    );
  });
  return context;
}

function contentTypeForKey(key: string) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return null;
}

type PaperRow = Awaited<ReturnType<typeof listPublishedPapers>>[number];
type ResourceRow = Awaited<ReturnType<typeof listPublishedResources>>[number];

function publicPaper(row: PaperRow) {
  return {
    type: "paper" as const,
    id: row.id,
    title: row.title,
    subject: row.subject,
    form: row.form,
    qualification: row.qualification,
    year: row.year,
    paperType: row.paperType,
    description: row.description,
    rightsStatus: row.rightsStatus,
    sourceUrl: row.sourceUrl,
    viewCount: row.viewCount,
    downloadCount: row.downloadCount,
    updatedAt: row.updatedAt,
    fileUrl: `/api/v1/items/paper/${row.id}/file`,
  };
}

function publicResource(row: ResourceRow) {
  return {
    type: "resource" as const,
    id: row.id,
    title: row.title,
    subject: row.subject,
    form: row.form,
    qualification: row.qualification,
    resourceType: row.resourceType,
    curriculum: row.curriculum,
    publisher: row.publisher,
    year: row.year,
    description: row.description,
    rightsStatus: row.rightsStatus,
    sourceUrl: row.sourceUrl,
    viewCount: row.viewCount,
    downloadCount: row.downloadCount,
    updatedAt: row.updatedAt,
    fileUrl: `/api/v1/items/resource/${row.id}/file`,
  };
}

function matchesFilters(item: { title: string; subject: string; form: string; qualification: string | null }, filters: { subject?: string; form?: string; qualification?: string; q?: string }) {
  if (filters.subject && item.subject.toLowerCase() !== filters.subject.toLowerCase()) return false;
  if (filters.form && item.form.toLowerCase() !== filters.form.toLowerCase()) return false;
  if (filters.qualification && (item.qualification ?? "").toLowerCase() !== filters.qualification.toLowerCase()) return false;
  if (filters.q) {
    const needle = filters.q.toLowerCase();
    const haystack = `${item.title} ${item.subject} ${item.form} ${item.qualification ?? ""}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

const uploadSchema = z.object({
  title: z.string().min(3).max(255),
  resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]),
  curriculum: z.string().max(120).default("Malawi curriculum"),
  qualification: z.string().max(120).optional(),
  form: z.string().min(1).max(32),
  subject: z.string().min(2).max(120),
  publisher: z.string().max(255).optional(),
  year: z.number().int().min(1900).max(2100).optional(),
  description: z.string().max(5000).optional(),
  sourceUrl: z.string().url().max(1000).optional(),
  rightsStatus: z.enum(["permission_cleared", "user_owned", "public_domain"]),
  rightsConfirmed: z.literal(true),
  fileName: z.string().max(255).optional(),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]).optional(),
  fileBase64: z.string().max(45_000_000).optional(),
});

function parsePaging(req: Request) {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  return { limit, offset };
}

export function registerDeveloperApiRoutes(app: Express) {
  app.options("/api/v1/*", (_req, res) => {
    cors(res);
    res.status(204).end();
  });

  app.get("/api/v1/me", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    const [access, usage] = await Promise.all([getDeveloperAccess(auth.user.id), getApiUsage(auth.user.id)]);
    res.json({
      user: { id: auth.user.id, name: auth.user.name, email: auth.user.email },
      organisation: access.account
        ? {
            name: access.account.orgName,
            type: access.account.orgType,
            status: access.account.status,
            website: access.account.website,
          }
        : null,
      plan: access.plan,
      usage,
    });
  });

  app.get("/api/v1/usage", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    res.json(await getApiUsage(auth.user.id));
  });

  app.get("/api/v1/catalog", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    const type = typeof req.query.type === "string" ? req.query.type : "all";
    const filters = {
      subject: typeof req.query.subject === "string" ? req.query.subject : undefined,
      form: typeof req.query.form === "string" ? req.query.form : undefined,
      qualification: typeof req.query.qualification === "string" ? req.query.qualification : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
    };
    const [papers, resources] = await Promise.all([
      type === "resources" ? [] : listPublishedPapers(),
      type === "papers" ? [] : listPublishedResources(),
    ]);
    const items = [
      ...papers.map(publicPaper),
      ...resources.map(publicResource),
    ].filter((item) => matchesFilters(item, filters));
    const { limit, offset } = parsePaging(req);
    res.json({
      total: items.length,
      limit,
      offset,
      items: items.slice(offset, offset + limit),
    });
  });

  app.get("/api/v1/items/:type/:id", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    const rawType = req.params.type;
    const id = Number(req.params.id);
    if ((rawType !== "paper" && rawType !== "resource") || !Number.isInteger(id) || id <= 0) {
      fail(res, 400, "bad_request", "Use /api/v1/items/paper/:id or /api/v1/items/resource/:id.");
      return;
    }
    if (rawType === "paper") {
      const rows = await listPublishedPapers();
      const row = rows.find((item) => item.id === id);
      if (!row) return fail(res, 404, "not_found", "That paper is not published.");
      return res.json(publicPaper(row));
    }
    const rows = await listPublishedResources();
    const row = rows.find((item) => item.id === id);
    if (!row) return fail(res, 404, "not_found", "That book is not published.");
    res.json(publicResource(row));
  });

  app.get("/api/v1/items/:type/:id/file", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    const rawType = req.params.type;
    const id = Number(req.params.id);
    if ((rawType !== "paper" && rawType !== "resource") || !Number.isInteger(id) || id <= 0) {
      fail(res, 400, "bad_request", "Use /api/v1/items/paper/:id/file or /api/v1/items/resource/:id/file.");
      return;
    }
    const item = await getPublishedItemFile(rawType, id);
    if (!item) return fail(res, 404, "not_found", "That document is not available for download.");
    if (item.mirrorUrl) {
      res.set("Cache-Control", "public, max-age=300");
      res.redirect(307, item.mirrorUrl);
      return;
    }
    try {
      const opened = await storageOpen(item.storageKey, req.headers.range);
      res.status(opened.contentRange ? 206 : 200);
      res.set("Content-Type", safeDocumentType(contentTypeForKey(item.storageKey) ?? opened.contentType) ?? "application/octet-stream");
      res.set("Cache-Control", "public, max-age=3600");
      res.set("Accept-Ranges", "bytes");
      res.set("Content-Disposition", "inline");
      if (opened.contentRange) res.set("Content-Range", opened.contentRange);
      if (opened.contentLength != null) res.set("Content-Length", String(opened.contentLength));
      if (opened.etag) res.set("ETag", opened.etag);
      opened.body.on("error", (error) => {
        console.error("[DeveloperAPI] stream failed:", error);
        res.destroy(error);
      });
      opened.body.pipe(res);
    } catch (error) {
      console.error("[DeveloperAPI] read failed:", error);
      fail(res, 502, "storage_error", "The document could not be loaded. Try again.");
    }
  });

  app.post("/api/v1/uploads", async (req, res) => {
    const auth = await requireKey(req, res);
    if (!auth) return;
    let parsed: z.infer<typeof uploadSchema>;
    try {
      parsed = uploadSchema.parse(req.body ?? {});
    } catch (error) {
      const message = error instanceof z.ZodError ? error.issues[0]?.message ?? "Check the upload fields." : "Check the upload fields.";
      fail(res, 400, "bad_request", message);
      return;
    }
    if (!parsed.fileBase64 && !parsed.sourceUrl) {
      fail(res, 400, "bad_request", "Add a file (fileBase64) or a link to the original source.");
      return;
    }
    try {
      await checkUploadQuota(auth.user.id);
    } catch (error) {
      fail(res, 429, "quota_exceeded", error instanceof Error ? error.message : "Monthly upload limit reached.");
      return;
    }
    try {
      let storageKey: string | null = null;
      if (parsed.fileBase64) {
        const mime = parsed.mimeType ?? "application/pdf";
        const buffer = Buffer.from(parsed.fileBase64, "base64");
        if (buffer.length === 0) throw new Error("The attached file is empty.");
        if (buffer.length > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        if (!fileMatchesType(buffer, mime)) throw new Error("The attached file does not match its mimeType.");
        await assertStorageHeadroom(buffer.length);
        const safeName = (parsed.fileName ?? "book").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "book";
        const stored = await storagePutPrivate(`submissions/developer-${auth.user.id}-${Date.now()}-${safeName}`, buffer, mime);
        storageKey = stored.key;
      }
      const access = await getDeveloperAccess(auth.user.id);
      const id = await createResourceSubmission({
        title: parsed.title,
        resourceType: parsed.resourceType,
        curriculum: parsed.curriculum,
        qualification: parsed.qualification ?? null,
        form: parsed.form,
        subject: parsed.subject,
        publisher: parsed.publisher ?? null,
        year: parsed.year ?? null,
        description: parsed.description ?? null,
        sourceUrl: parsed.sourceUrl ?? null,
        storageKey,
        submitterLabel: access.account?.orgName ?? auth.user.name ?? "Developer",
        uploaderUserId: auth.user.id,
        status: "pending",
      });
      await dispatchWebhookEvent(auth.user.id, "upload.received", {
        submissionId: id,
        title: parsed.title,
        subject: parsed.subject,
        form: parsed.form,
        rightsStatus: parsed.rightsStatus,
        hosted: Boolean(storageKey),
      }).catch(() => undefined);
      res.status(202).json({
        id,
        status: "pending",
        message: "Upload received. A moderator will review it before it appears in the catalog.",
      });
    } catch (error) {
      fail(res, 400, "upload_failed", error instanceof Error ? error.message : "The upload could not be saved.");
    }
  });
}
