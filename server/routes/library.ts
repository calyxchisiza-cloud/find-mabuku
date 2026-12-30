// Part of the tRPC app router; composed in server/routers.ts.
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertStorageHeadroom } from "../_core/storageUsage.js";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc.js";
import { createResourceSubmission, createSubmission, getResourceSubmission, setAutoReviewProgress, deleteSavedAiWork, getPublishedItemFile, getPublishedItemMeta, getUserDashboard, incrementItemCounter, listMyUploads, listPlusSearchResources, listPublishedPapers, listPublishedResources, listSavedAiWork, listSavedItemKeys, listSavedLibrary, recordLibraryEvent, saveAiWorkToLibrary, saveReadingProgress, toggleSavedItem, updateUserProfile } from "../db.js";
import { storagePutPrivate } from "../storage.js";
import { getSubscriptionStatus } from "../marketplace.js";
import { getAdsDecision, getNewsSubscriptionForUser, saveNewsSubscription, unsubscribeNews } from "../settings.js";
import { touchTrackedDevice, touchUserDevice } from "../devices.js";
import { paperTypeSchema, qualificationSchema, enforceRateLimit, assertFileMatchesType, safeFileName } from "./shared.js";
import { assertBookPlacement } from "../catalogPlacement.js";
import { applyEngineVerdict, bookEngineEnabled, fetchEngineStatus, isFinalReview, sendBookToEngine, wakeBookEngine, type EngineCheck } from "../bookReview.js";

const MIN_DESCRIPTION_WORDS = 15;
const wordCount = (text: string | undefined | null) => (text ?? "").trim().split(/\s+/).filter(Boolean).length;

export const libraryRoutes = {
  papers: router({
    list: publicProcedure.query(async () => {
      return listPublishedPapers();
    }),
    submit: publicProcedure.input(z.object({
      title: z.string().min(3).max(255),
      qualification: qualificationSchema,
      form: z.string().min(1).max(32),
      subject: z.string().min(2).max(120),
      year: z.number().int().min(1950).max(2100),
      paperType: paperTypeSchema,
      sourceUrl: z.string().url().max(1000).optional().or(z.literal("")),
      note: z.string().max(5000).optional(),
      rightsConfirmed: z.boolean(),
      fileName: z.string().max(255).optional(),
      mimeType: z.string().max(100).optional(),
      fileBase64: z.string().max(45_000_000).optional(),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "submit", "SUBMIT_RATE_LIMIT_MAX", "SUBMIT_RATE_LIMIT_WINDOW_MS", 5, 60 * 60 * 1000);
      if (!input.rightsConfirmed) throw new Error("Please confirm that you have permission to share this file.");
      if (!input.fileBase64 && !input.sourceUrl) throw new Error("Add a file or a link to the original source so a moderator can verify it.");
      assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
      let storageKey: string | undefined;
      if (input.fileBase64) {
        const mime = input.mimeType ?? "application/pdf";
        if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) throw new Error("Only PDF, JPG, and PNG files are accepted.");
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        assertFileMatchesType(buffer, mime);
        await assertStorageHeadroom(buffer.length);
        const stored = await storagePutPrivate(`submissions/${Date.now()}-${safeFileName(input.fileName ?? "paper", "paper")}`, buffer, mime);
        storageKey = stored.key;
      }
      const id = await createSubmission({ title: input.title, qualification: input.qualification, form: input.form, subject: input.subject, year: input.year, paperType: input.paperType, sourceUrl: input.sourceUrl || null, storageKey: storageKey ?? null, note: input.note ?? null, submitterLabel: "Anonymous learner", uploaderUserId: null, status: "pending" });
      return { id, message: "Thanks — your paper is in the moderation queue." };
    }),
  }),
  resources: router({
    list: publicProcedure.query(async () => listPublishedResources()),
    /** Excel and Succeed / Arise — Mabuku Plus subscribers only, and only when searching. */
    premiumSearch: publicProcedure.input(z.object({ q: z.string().min(2).max(120) })).query(async ({ input, ctx }) => {
      if (!ctx.user) return [];
      if (ctx.user.role === "admin") return listPlusSearchResources(input.q);
      const status = await getSubscriptionStatus(ctx.user.id).catch(() => null);
      if (!status?.active) return [];
      return listPlusSearchResources(input.q);
    }),
  }),
  library: router({
    /** Direct link gate: tells the reader whether a book is missing or needs Mabuku Plus. */
    gate: publicProcedure.input(z.object({ itemType: z.enum(["paper", "resource"]), itemId: z.number().int().positive() })).query(async ({ input, ctx }) => {
      const meta = await getPublishedItemMeta(input.itemType, input.itemId);
      if (!meta) return { status: "missing" as const };
      const plusOnly = meta.catalogAccess === "plus_search";
      let allowed = !plusOnly;
      if (plusOnly) {
        if (ctx.user?.role === "admin") allowed = true;
        else if (ctx.user) {
          const status = await getSubscriptionStatus(ctx.user.id).catch(() => null);
          allowed = Boolean(status?.active);
        }
      }
      return {
        status: allowed ? "ok" as const : "plus_required" as const,
        item: {
          id: meta.id,
          itemType: meta.itemType,
          title: meta.title,
          subject: meta.subject,
          form: meta.form,
          year: meta.year,
          qualification: meta.qualification,
          description: meta.description,
          storageKey: meta.storageKey,
          sourceUrl: meta.sourceUrl,
          sourceLabel: meta.sourceLabel,
          rightsStatus: meta.rightsStatus,
          viewCount: meta.viewCount,
          downloadCount: meta.downloadCount,
          createdAt: meta.createdAt,
          paperType: meta.paperType,
          resourceType: meta.resourceType,
          publisher: meta.publisher,
          curriculum: meta.curriculum,
          catalogAccess: meta.catalogAccess,
          uploaderName: "uploaderName" in meta ? meta.uploaderName : null,
          uploaderUserId: "uploaderUserId" in meta ? meta.uploaderUserId : null,
          uploaderAvatarUrl: "uploaderAvatarUrl" in meta ? meta.uploaderAvatarUrl : null,
        },
      };
    }),
    recordView: publicProcedure.input(z.object({ itemType: z.enum(["paper", "resource"]), itemId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const item = await getPublishedItemFile(input.itemType, input.itemId);
      if (item) {
        if (ctx.user) {
          await touchUserDevice({ userId: ctx.user.id, deviceId: ctx.deviceId, ip: ctx.ip, ua: ctx.userAgent, model: ctx.deviceModel }).catch(() => undefined);
        }
        await incrementItemCounter(input.itemType, input.itemId, "view");
        await recordLibraryEvent({ userId: ctx.user?.id ?? null, itemType: input.itemType, itemId: input.itemId, kind: "view", deviceId: ctx.deviceId, ip: ctx.ip }).catch(() => undefined);
        await touchTrackedDevice({ deviceId: ctx.deviceId, ip: ctx.ip, ua: ctx.userAgent, model: ctx.deviceModel, events: 1 }).catch(() => undefined);
      }
      return { ok: Boolean(item) } as const;
    }),
    saveProgress: protectedProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
      page: z.number().int().min(1).max(100_000),
      totalPages: z.number().int().min(1).max(100_000),
    })).mutation(async ({ input, ctx }) => {
      await saveReadingProgress(ctx.user.id, input.itemType, input.itemId, input.page, input.totalPages);
      return { ok: true } as const;
    }),
    saved: router({
      list: protectedProcedure.query(({ ctx }) => listSavedLibrary(ctx.user.id)),
      keys: protectedProcedure.query(({ ctx }) => listSavedItemKeys(ctx.user.id)),
      toggle: protectedProcedure.input(z.object({ itemType: z.enum(["paper", "resource"]), itemId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const saved = await toggleSavedItem(ctx.user.id, input.itemType, input.itemId);
        return { saved } as const;
      }),
    }),
  }),
  dashboard: router({
    summary: protectedProcedure.query(({ ctx }) => getUserDashboard(ctx.user.id)),
    updateProfile: protectedProcedure.input(z.object({ name: z.string().min(1).max(120), bio: z.string().max(500).nullable().optional() })).mutation(({ input, ctx }) => updateUserProfile(ctx.user.id, { name: input.name, bio: input.bio })),
  }),
  ads: router({
    status: publicProcedure.query(async ({ ctx }) => {
      const subscription = ctx.user ? await getSubscriptionStatus(ctx.user.id).catch(() => null) : null;
      return getAdsDecision(ctx.user, Boolean(subscription?.active));
    }),
  }),
  news: router({
    mine: protectedProcedure.query(({ ctx }) => getNewsSubscriptionForUser(ctx.user.id)),
    save: protectedProcedure.input(z.object({
      level: z.enum(["secondary", "tertiary", "all"]),
      form: z.string().max(64).optional(),
      program: z.string().max(120).optional(),
      subjects: z.array(z.string().max(80)).max(12).default([]),
    })).mutation(async ({ input, ctx }) => {
      if (!ctx.user.email) throw new TRPCError({ code: "BAD_REQUEST", message: "Add an email to your account before subscribing to alerts." });
      return saveNewsSubscription({ email: ctx.user.email, userId: ctx.user.id, ...input });
    }),
    unsubscribe: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user.email) return { active: false } as const;
      return unsubscribeNews(ctx.user.email);
    }),
    subscribe: publicProcedure.input(z.object({
      email: z.string().email().max(320),
      level: z.enum(["secondary", "tertiary", "all"]).default("all"),
      form: z.string().max(64).optional(),
      program: z.string().max(120).optional(),
      subjects: z.array(z.string().max(80)).max(12).default([]),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "news", "NEWS_RATE_LIMIT_MAX", "NEWS_RATE_LIMIT_WINDOW_MS", 10, 60 * 60 * 1000);
      return saveNewsSubscription({ ...input, userId: ctx.user?.id ?? null });
    }),
  }),
  aiWork: router({
    list: protectedProcedure.query(({ ctx }) => listSavedAiWork(ctx.user.id)),
    save: protectedProcedure.input(z.object({
      kind: z.enum(["study_pack", "predict_questions", "scan_paper"]),
      title: z.string().min(1).max(255),
      qualification: z.string().max(120).optional(),
      form: z.string().max(32).optional(),
      subject: z.string().max(120).optional(),
      payload: z.unknown(),
    })).mutation(({ input, ctx }) => {
      if (JSON.stringify(input.payload ?? null).length > 400_000) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "This result is too large to save. Try a smaller practice pack." });
      return saveAiWorkToLibrary(ctx.user.id, input);
    }),
    remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => deleteSavedAiWork(ctx.user.id, input.id)),
  }),
  submissions: router({
    mine: protectedProcedure.query(({ ctx }) => listMyUploads(ctx.user.id)),
    createBook: protectedProcedure.input(z.object({
      title: z.string().min(3).max(255),
      resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]),
      curriculum: z.string().max(120).default("Malawi curriculum"),
      qualification: z.string().min(2).max(120),
      form: z.string().min(1).max(32),
      subject: z.string().min(2).max(120),
      year: z.number().int().min(1900).max(2100),
      description: z.string().max(5000).optional(),
      author: z.string().max(255).optional(),
      sourceUrl: z.string().url().max(1000).optional().or(z.literal("")),
      listingMode: z.enum(["free", "sale"]).default("free"),
      priceMwk: z.number().int().min(500).max(200_000).optional(),
      rightsConfirmed: z.boolean(),
      fileName: z.string().max(255).optional(),
      mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]).optional(),
      fileBase64: z.string().max(45_000_000).optional(),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "submit", "SUBMIT_RATE_LIMIT_MAX", "SUBMIT_RATE_LIMIT_WINDOW_MS", 5, 60 * 60 * 1000);
      if (!input.rightsConfirmed) throw new Error("Please confirm that you have permission to share this file.");
      if (!input.fileBase64 && !input.sourceUrl) throw new Error("Add a file or a link to the original source so a moderator can verify it.");
      assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
      const isPdfUpload = Boolean(input.fileBase64) && (input.mimeType ?? "application/pdf") === "application/pdf";
      if (isPdfUpload && wordCount(input.description) < MIN_DESCRIPTION_WORDS) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Describe what is inside the book in at least ${MIN_DESCRIPTION_WORDS} words. It is checked against the book's text.` });
      }
      if (input.listingMode === "sale") {
        if (!input.fileBase64) throw new Error("A book for sale needs a PDF file.");
        if ((input.mimeType ?? "application/pdf") !== "application/pdf") throw new Error("Only PDF files can be sold.");
        if (!input.priceMwk) throw new Error("Choose a price between MK 500 and MK 200,000.");
      }
      let storageKey: string | null = null;
      let pdfBuffer: Buffer | null = null;
      if (input.fileBase64) {
        const mime = input.mimeType ?? "application/pdf";
        if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) throw new Error("Only PDF, JPG, and PNG files are accepted.");
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        assertFileMatchesType(buffer, mime);
        await assertStorageHeadroom(buffer.length);
        const safeName = (input.fileName ?? "book").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "book";
        const stored = await storagePutPrivate(`submissions/book-${Date.now()}-${safeName}`, buffer, mime);
        storageKey = stored.key;
        if (mime === "application/pdf") pdfBuffer = buffer;
      }
      const id = await createResourceSubmission({
        title: input.title,
        resourceType: input.resourceType,
        curriculum: input.curriculum,
        qualification: input.qualification ?? null,
        form: input.form,
        subject: input.subject,
        publisher: ctx.user.name?.trim() || null,
        year: input.year ?? null,
        description: input.description ?? null,
        author: input.author?.trim() || null,
        sourceUrl: input.sourceUrl || null,
        storageKey,
        submitterLabel: ctx.user.name?.trim() || "Community member",
        uploaderUserId: ctx.user.id,
        priceMwk: input.listingMode === "sale" ? input.priceMwk ?? null : null,
        status: "pending",
      });
      // New PDF books get the automatic check. Older uploads, links and images keep the
      // manual queue. If the engine can't be reached, the book stays in the manual queue.
      let autoReview = false;
      if (pdfBuffer && ctx.user.email && bookEngineEnabled()) {
        try {
          const view = await sendBookToEngine({
            submissionId: id,
            file: pdfBuffer,
            fileName: input.fileName ?? "book.pdf",
            title: input.title,
            author: input.author?.trim() || null,
            description: input.description ?? null,
            email: ctx.user.email,
            name: ctx.user.name ?? null,
          });
          await setAutoReviewProgress(id, { status: "queued", engineId: view.id });
          autoReview = true;
        } catch (error) {
          console.warn("[BookReview] engine unavailable, using manual moderation:", error instanceof Error ? error.message : error);
        }
      }
      if (autoReview) return { id, autoReview, message: "Your book is being checked now." };
      return { id, autoReview, message: input.listingMode === "sale" ? "Your book is in the moderation queue. After approval it will appear for sale." : "Your book is in the moderation queue." };
    }),
    // Called when the upload form opens, so the engine is awake by the time the book is sent.
    wakeReviewEngine: protectedProcedure.mutation(async () => {
      await wakeBookEngine();
      return { ok: true };
    }),
    // Polled by the uploader's screen while the automatic check runs.
    reviewStatus: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input, ctx }) => {
      let row = await getResourceSubmission(input.id);
      if (!row || row.uploaderUserId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Upload not found." });
      let position: number | null = null;
      let liveChecks: EngineCheck[] | null = null;
      if (row.autoReviewId && !isFinalReview(row.autoReviewStatus) && bookEngineEnabled()) {
        try {
          const view = await fetchEngineStatus(row.autoReviewId);
          position = typeof view.position === "number" ? view.position : null;
          liveChecks = view.checks ?? null;
          await applyEngineVerdict(row.id, view);
          row = (await getResourceSubmission(input.id)) ?? row;
        } catch (error) {
          console.warn("[BookReview] status check failed:", error instanceof Error ? error.message : error);
        }
      }
      let checks: EngineCheck[] = [];
      try {
        checks = row.autoReviewChecks ? (JSON.parse(row.autoReviewChecks) as EngineCheck[]) : liveChecks ?? [];
      } catch {
        checks = [];
      }
      return {
        status: row.status,
        autoReviewStatus: row.autoReviewStatus,
        position,
        checks,
        moderationNote: row.moderationNote,
        publishedResourceId: row.publishedResourceId,
        listingId: row.listingId,
      };
    }),
  }),
};
