import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { invokeLLM } from "./_core/llm.js";
import { clientIp, consume, limitFromEnv } from "./_core/rateLimit.js";
import { createDatabaseBackup } from "./_core/backup.js";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import { assertStorageHeadroom, getStorageUsage, storageLimitBytes } from "./_core/storageUsage.js";
import { systemRouter } from "./_core/systemRouter.js";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import { approveStagingRecord, createEducationalResource, createPaper, createResourceSubmission, createSubmission, deletePaperRecord, deleteResourceRecord, deleteSavedAiWork, getAdminAnalytics, getPaperSubmission, getPublishedItemFile, getPublishedItemMeta, getResourceSubmission, getStagingRecord, getUserById, getUserDashboard, incrementItemCounter, listAllPapers, listAllResources, listBackups, listMyUploads, listPlusSearchResources, listPublishedPapers, listPublishedResources, listResourceSubmissions, listSavedAiWork, listSavedItemKeys, listSavedLibrary, listStaging, listSubmissions, listUsersWithStats, moderateResourceSubmission, moderateSubmission, recordAiRun, recordLibraryEvent, rejectStagingRecord, saveAiWorkToLibrary, saveReadingProgress, setPaperStatus, setResourceStatus, setUserAdsDisabled, setUserDisabled, setUserRole, stagingCounts, toggleSavedItem, updatePaperRecord, updateResourceRecord, updateUserProfile } from "./db.js";
import { storageGetSignedUrl, storagePutPrivate, storagePutPublic } from "./storage.js";
import { adminListAllListings, adminMoneyOverview, adminRemoveListing, approveWithdrawal, checkPayment, checkSupportPayment, createListing, getListingDetail, getSellerProfile, getSubscriptionStatus, getWalletSummary, listMyListings, listMyWithdrawals, listPublicListings, listWalletTransactions, purchaseListing, rejectWithdrawal, requestWithdrawal, saveSellerProfile, setListingStatus, startSubscription, startSupportDonation, startWalletTopup } from "./marketplace.js";
import { adsMode, clearEmailOutbox, getAdsDecision, getDownloadPolicy, getEmailStatus, getNewsSubscriptionForUser, getPlanPrices, listEmailOutbox, listNewsSubscriptions, queueAdminEmail, queueItemAlertById, removeNewsSubscription, saveNewsSubscription, sendPendingEmails, setAdsMode, setDownloadPolicy, setPlanPrices, unsubscribeNews } from "./settings.js";
import { createDiscountCode, listDiscountCodes, listRecentRedemptions, quoteDiscount, removeDiscountCode, setDiscountActive, updateDiscountCode } from "./discounts.js";
import { DEVELOPER_EVENTS, createDeveloperKey, createWebhook, dispatchCatalogEvent, getDeveloperOverview, listDevelopersForAdmin, listRecentDeliveries, removeWebhook, revokeDeveloperKey, saveDeveloperAccount, setDeveloperStatus, updateWebhook } from "./developers.js";
import { createUserAccount, deleteUserAccount } from "./adminUsers.js";
import { createAccessBlock, listAccessBlocks, listAllDevices, listDeviceActivity, listDeviceActivityAll, listUserAccessHistory, listUserDevices, removeAccessBlock, touchTrackedDevice, touchUserDevice } from "./devices.js";
import { getMyRating, getRatingSummary, listRatingsForAdmin, removeRating, submitRating } from "./ratings.js";
import { sendAccountPausedEmail, sendAccountResumedEmail, sendTestEmail } from "./email.js";

const paperTypeSchema = z.enum(["question_paper", "answer_key", "marking_scheme", "mock_paper", "study_notes"]);
const qualificationSchema = z.string().min(1).max(120);
const momoOperatorSchema = z.enum(["airtel", "tnm", "chango"]);
const mwkPhoneSchema = z.string().min(9).max(16);
const planSchema = z.enum(["plus", "developer"]);
const developerEventSchema = z.enum(["item.published", "item.updated", "item.removed", "upload.received", "upload.published"]);
const discountInputSchema = z.object({
  code: z.string().min(3).max(32),
  kind: z.enum(["percent", "fixed"]),
  value: z.number().int().min(1).max(1_000_000),
  appliesTo: z.enum(["subscription", "marketplace", "all"]).default("all"),
  minSpendMwk: z.number().int().min(0).max(1_000_000).default(0),
  maxUses: z.number().int().min(1).max(100_000).nullable().optional(),
  maxUsesPerUser: z.number().int().min(1).max(100).default(1),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  note: z.string().max(255).nullable().optional(),
});

function discountInput(input: z.infer<typeof discountInputSchema>) {
  return {
    ...input,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
  };
}

function notifyCatalog(event: "item.published" | "item.updated" | "item.removed", itemType: "paper" | "resource", id: number, title: string) {
  return dispatchCatalogEvent(event, { itemType, itemId: id, title, fileUrl: `/api/v1/items/${itemType}/${id}/file` }).catch((error) =>
    console.warn("[Webhooks] catalog event:", error instanceof Error ? error.message : error),
  );
}

function assertNotAdmin(user: { role: string }) {
  if (user.role === "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Admin accounts cannot buy, sell, top up, withdraw or subscribe. Use a normal account for those actions." });
}

function decodeBase64File(value: string, maxBytes: number, label: string) {
  const buffer = Buffer.from(value, "base64");
  if (buffer.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: `Add a ${label}.` });
  if (buffer.length > maxBytes) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: `The ${label} must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.` });
  return buffer;
}

function safeFileName(name: string, fallback: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || fallback;
}

const studyPackSchema = {
  name: "study_pack",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      focusAreas: { type: "array", items: { type: "string" } },
      studyPlan: { type: "array", items: { type: "string" } },
      questions: { type: "array", items: { type: "object", additionalProperties: false, properties: { question: { type: "string" }, answer: { type: "string" }, explanation: { type: "string" }, difficulty: { type: "string" } }, required: ["question", "answer", "explanation", "difficulty"] } },
      disclaimer: { type: "string" },
    },
    required: ["focusAreas", "studyPlan", "questions", "disclaimer"],
  },
} as const;

const predictionSchema = {
  name: "question_prediction",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      topics: { type: "array", items: { type: "object", additionalProperties: false, properties: { topic: { type: "string" }, whyItMatters: { type: "string" }, practiceQuestion: { type: "string" } }, required: ["topic", "whyItMatters", "practiceQuestion"] } },
      disclaimer: { type: "string" },
    },
    required: ["topics", "disclaimer"],
  },
} as const;

const scanSchema = {
  name: "paper_scan",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      summary: { type: "string" },
      extractedText: { type: "string" },
      detectedTopics: { type: "array", items: { type: "string" } },
      suggestedQuestions: { type: "array", items: { type: "object", additionalProperties: false, properties: { question: { type: "string" }, answer: { type: "string" } }, required: ["question", "answer"] } },
      confidenceNote: { type: "string" },
    },
    required: ["summary", "extractedText", "detectedTopics", "suggestedQuestions", "confidenceNote"],
  },
} as const;

function getResultText(result: Awaited<ReturnType<typeof invokeLLM>>) {
  return result.choices[0]?.message.content ?? "";
}

function parseJsonResult<T>(result: Awaited<ReturnType<typeof invokeLLM>>): T {
  const raw = getResultText(result).trim();
  const text = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(text) as T; }
  catch { throw new Error("The AI returned an unreadable result. Please try again."); }
}

async function recordAiFailure(
  kind: "study_pack" | "predict_questions" | "scan_paper",
  input: { subject?: string; form?: string; inputSummary?: string | null },
  error: unknown,
  userId: number | null,
) {
  const message = error instanceof Error ? error.message : "AI request failed";
  await recordAiRun({ kind, subject: input.subject ?? null, form: input.form ?? null, inputSummary: input.inputSummary ?? null, resultJson: JSON.stringify({ error: message }), status: "failed", createdBy: userId });
}

function enforceRateLimit(
  req: Parameters<typeof clientIp>[0],
  key: string,
  maxEnv: string,
  windowEnv: string,
  fallbackLimit: number,
  fallbackWindowMs: number,
) {
  const allowed = consume(`${key}:${clientIp(req)}`, { limit: limitFromEnv(maxEnv, fallbackLimit), windowMs: limitFromEnv(windowEnv, fallbackWindowMs) });
  if (!allowed) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many requests. Please wait a while and try again." });
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      ctx.res.clearCookie("fm_sub", { path: "/" });
      return { success: true } as const;
    }),
  }),

  devices: router({
    touch: protectedProcedure.mutation(async ({ ctx }) => {
      await Promise.all([
        touchUserDevice({ userId: ctx.user.id, deviceId: ctx.deviceId, ip: ctx.ip, ua: ctx.userAgent, model: ctx.deviceModel }),
        touchTrackedDevice({ deviceId: ctx.deviceId, ip: ctx.ip, ua: ctx.userAgent, model: ctx.deviceModel }),
      ]);
      return { ok: Boolean(ctx.deviceId) } as const;
    }),
  }),

  ratings: router({
    summary: publicProcedure.query(() => getRatingSummary()),
    mine: publicProcedure.query(({ ctx }) => getMyRating({ userId: ctx.user?.id ?? null, deviceId: ctx.deviceId })),
    submit: publicProcedure.input(z.object({
      stars: z.number().int().min(1).max(5),
      message: z.string().max(500).optional(),
      displayName: z.string().max(60).optional(),
    })).mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx.req, "ratings", "RATING_RATE_LIMIT_MAX", "RATING_RATE_LIMIT_WINDOW_MS", 10, 60 * 60 * 1000);
      return submitRating({
        userId: ctx.user?.id ?? null,
        deviceId: ctx.deviceId,
        stars: input.stars,
        message: input.message ?? null,
        displayName: input.displayName ?? null,
      });
    }),
  }),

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
      enforceRateLimit(ctx.req, "submit", "SUBMIT_RATE_LIMIT_MAX", "SUBMIT_RATE_LIMIT_WINDOW_MS", 5, 60 * 60 * 1000);
      if (!input.rightsConfirmed) throw new Error("Please confirm that you have permission to share this file.");
      if (!input.fileBase64 && !input.sourceUrl) throw new Error("Add a file or a link to the original source so a moderator can verify it.");
      let storageKey: string | undefined;
      if (input.fileBase64) {
        const mime = input.mimeType ?? "application/pdf";
        if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) throw new Error("Only PDF, JPG, and PNG files are accepted.");
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(buffer.length);
        const stored = await storagePutPrivate(`submissions/${Date.now()}-${input.fileName ?? "paper"}`, buffer, mime);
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
    updateProfile: protectedProcedure.input(z.object({ name: z.string().min(1).max(120) })).mutation(({ input, ctx }) => updateUserProfile(ctx.user.id, { name: input.name })),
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
      enforceRateLimit(ctx.req, "news", "NEWS_RATE_LIMIT_MAX", "NEWS_RATE_LIMIT_WINDOW_MS", 10, 60 * 60 * 1000);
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
      qualification: z.string().max(120).optional(),
      form: z.string().min(1).max(32),
      subject: z.string().min(2).max(120),
      publisher: z.string().max(255).optional(),
      year: z.number().int().min(1900).max(2100).optional(),
      description: z.string().max(5000).optional(),
      sourceUrl: z.string().url().max(1000).optional().or(z.literal("")),
      rightsConfirmed: z.boolean(),
      fileName: z.string().max(255).optional(),
      mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]).optional(),
      fileBase64: z.string().max(45_000_000).optional(),
    })).mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx.req, "submit", "SUBMIT_RATE_LIMIT_MAX", "SUBMIT_RATE_LIMIT_WINDOW_MS", 5, 60 * 60 * 1000);
      if (!input.rightsConfirmed) throw new Error("Please confirm that you have permission to share this file.");
      if (!input.fileBase64 && !input.sourceUrl) throw new Error("Add a file or a link to the original source so a moderator can verify it.");
      let storageKey: string | null = null;
      if (input.fileBase64) {
        const mime = input.mimeType ?? "application/pdf";
        if (!["application/pdf", "image/jpeg", "image/png"].includes(mime)) throw new Error("Only PDF, JPG, and PNG files are accepted.");
        const buffer = Buffer.from(input.fileBase64, "base64");
        if (buffer.length > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(buffer.length);
        const safeName = (input.fileName ?? "book").replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "book";
        const stored = await storagePutPrivate(`submissions/book-${Date.now()}-${safeName}`, buffer, mime);
        storageKey = stored.key;
      }
      const id = await createResourceSubmission({
        title: input.title,
        resourceType: input.resourceType,
        curriculum: input.curriculum,
        qualification: input.qualification ?? null,
        form: input.form,
        subject: input.subject,
        publisher: input.publisher ?? null,
        year: input.year ?? null,
        description: input.description ?? null,
        sourceUrl: input.sourceUrl || null,
        storageKey,
        submitterLabel: ctx.user.name?.trim() || "Community member",
        uploaderUserId: ctx.user.id,
        status: "pending",
      });
      return { id, message: "Your book is in the moderation queue." };
    }),
  }),

  ai: router({
    studyPack: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), topic: z.string().max(200).optional(), questionCount: z.number().int().min(3).max(10).default(5) })).mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx.req, "ai", "AI_RATE_LIMIT_MAX", "AI_RATE_LIMIT_WINDOW_MS", 30, 10 * 60 * 1000);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 2400, messages: [{ role: "system", content: "You are a careful Malawi education study coach. Create original practice material aligned to the requested sector, curriculum and form. Never claim to know unreleased exam questions. Do not reproduce copyrighted paper text verbatim. Give concise answers and explanations, and state that the content is a study aid." }, { role: "user", content: `Create ${input.questionCount} original practice questions for ${input.qualification}, ${input.form}, ${input.subject}${input.topic ? `, focusing on ${input.topic}` : ""}. Include a short study plan and focus areas.` }], response_format: { type: "json_schema", json_schema: studyPackSchema } });
        const data = parseJsonResult<{ focusAreas: string[]; studyPlan: string[]; questions: Array<{ question: string; answer: string; explanation: string; difficulty: string }>; disclaimer: string }>(result);
        await recordAiRun({ kind: "study_pack", subject: input.subject, form: input.form, inputSummary: input.topic ?? null, resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("study_pack", { subject: input.subject, form: input.form, inputSummary: input.topic ?? null }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
    predictQuestions: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), evidence: z.string().min(30).max(12000) })).mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx.req, "ai", "AI_RATE_LIMIT_MAX", "AI_RATE_LIMIT_WINDOW_MS", 30, 10 * 60 * 1000);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 1800, messages: [{ role: "system", content: "You are an exam-pattern study analyst. Based only on the user-provided topic evidence, identify likely areas to practise. Do not claim certainty, leak unreleased exams, or reproduce source papers. Return original practice prompts and a clear uncertainty disclaimer." }, { role: "user", content: `For ${input.qualification}, ${input.form}, ${input.subject}, analyze these learner-provided notes or past-paper topic observations:\n\n${input.evidence}` }], response_format: { type: "json_schema", json_schema: predictionSchema } });
        const data = parseJsonResult<{ topics: Array<{ topic: string; whyItMatters: string; practiceQuestion: string }>; disclaimer: string }>(result);
        await recordAiRun({ kind: "predict_questions", subject: input.subject, form: input.form, inputSummary: input.evidence.slice(0, 1000), resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("predict_questions", { subject: input.subject, form: input.form, inputSummary: input.evidence.slice(0, 1000) }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
    scanPaper: publicProcedure.input(z.object({ qualification: z.string().min(1).max(120), form: z.string().min(1), subject: z.string().min(2), imageDataUrl: z.string().startsWith("data:image/").max(8_000_000) })).mutation(async ({ input, ctx }) => {
      enforceRateLimit(ctx.req, "ai", "AI_RATE_LIMIT_MAX", "AI_RATE_LIMIT_WINDOW_MS", 30, 10 * 60 * 1000);
      try {
        const result = await invokeLLM({ model: "gemini-3.8-flash", maxTokens: 2200, messages: [{ role: "system", content: "You analyze an uploaded study-paper image for a Malawi learner. Transcribe only what is legible, summarize the page, identify topics, and create original practice questions. Do not claim the output is an official answer key. Mark uncertainty where the scan is unclear." }, { role: "user", content: [{ type: "text", text: `Analyze this ${input.qualification} ${input.form} ${input.subject} study-paper image.` }, { type: "image_url", image_url: { url: input.imageDataUrl, detail: "auto" } }] }], response_format: { type: "json_schema", json_schema: scanSchema } });
        const data = parseJsonResult<{ summary: string; extractedText: string; detectedTopics: string[]; suggestedQuestions: Array<{ question: string; answer: string }>; confidenceNote: string }>(result);
        await recordAiRun({ kind: "scan_paper", subject: input.subject, form: input.form, inputSummary: data.summary, resultJson: JSON.stringify(data), status: "completed", createdBy: ctx.user?.id ?? null });
        return data;
      } catch (error) {
        await recordAiFailure("scan_paper", { subject: input.subject, form: input.form, inputSummary: null }, error, ctx.user?.id ?? null);
        throw error;
      }
    }),
  }),

  marketplace: router({
    list: publicProcedure.input(z.object({
      subject: z.string().max(120).optional(),
      itemType: z.enum(["book", "pamphlet", "paper", "notes", "other"]).optional(),
      query: z.string().max(120).optional(),
      limit: z.number().int().min(1).max(60).optional(),
      offset: z.number().int().min(0).max(5000).optional(),
    }).optional()).query(({ input, ctx }) => listPublicListings({ ...(input ?? {}), userId: ctx.user?.id ?? null })),
    detail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input, ctx }) => {
      const listing = await getListingDetail(input.id, ctx.user?.id ?? null);
      if (!listing) throw new TRPCError({ code: "NOT_FOUND", message: "This listing does not exist." });
      return listing;
    }),
    sellerProfile: protectedProcedure.query(({ ctx }) => getSellerProfile(ctx.user.id)),
    saveSellerProfile: protectedProcedure.input(z.object({
      displayName: z.string().min(2).max(120),
      bio: z.string().max(500).optional(),
      phone: mwkPhoneSchema.optional(),
      operator: momoOperatorSchema.optional(),
      payoutPhone: mwkPhoneSchema.optional(),
    })).mutation(({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      return saveSellerProfile(ctx.user.id, input);
    }),
    create: protectedProcedure.input(z.object({
      title: z.string().min(3).max(255),
      itemType: z.enum(["book", "pamphlet", "paper", "notes", "other"]),
      description: z.string().max(5000).optional(),
      qualification: z.string().max(120).optional(),
      form: z.string().max(32).optional(),
      subject: z.string().min(2).max(120),
      priceMwk: z.number().int().min(500).max(200_000),
      rightsConfirmed: z.literal(true),
      fileName: z.string().max(255),
      fileBase64: z.string().max(45_000_000),
      coverBase64: z.string().max(4_000_000).optional(),
    })).mutation(async ({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      const pdf = decodeBase64File(input.fileBase64, 30 * 1024 * 1024, "PDF file");
      if (pdf.subarray(0, 5).toString("utf8") !== "%PDF-") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only PDF files can be sold right now." });
      }
      await assertStorageHeadroom(pdf.length);
      const profile = await getSellerProfile(ctx.user.id);
      if (!profile) await saveSellerProfile(ctx.user.id, { displayName: ctx.user.name?.trim() || "Find Mabuku seller" });

      const stored = await storagePutPrivate(
        `market/${ctx.user.id}/${Date.now()}-${safeFileName(input.fileName, "listing.pdf")}`,
        pdf,
        "application/pdf",
      );
      let coverStorageKey: string | null = null;
      if (input.coverBase64) {
        const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/s.exec(input.coverBase64);
        if (!match) throw new TRPCError({ code: "BAD_REQUEST", message: "Cover images must be JPG or PNG." });
        const cover = decodeBase64File(match[2], 2 * 1024 * 1024, "cover image");
        const extension = match[1] === "image/png" ? "png" : "jpg";
        const storedCover = await storagePutPublic(`market-covers/${ctx.user.id}-${Date.now()}.${extension}`, cover, match[1]);
        coverStorageKey = storedCover.key;
      }
      return createListing({
        sellerUserId: ctx.user.id,
        title: input.title,
        itemType: input.itemType,
        description: input.description,
        qualification: input.qualification,
        form: input.form,
        subject: input.subject,
        priceMwk: input.priceMwk,
        storageKey: stored.key,
        coverStorageKey,
        fileName: input.fileName,
        mimeType: "application/pdf",
        rightsDeclaration: input.rightsConfirmed,
      });
    }),
    purchase: protectedProcedure.input(z.object({ id: z.number().int().positive(), code: z.string().max(32).optional() })).mutation(async ({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      try {
        return await purchaseListing(ctx.user.id, input.id, input.code);
      } catch (error) {
        if ((error as { code?: string }).code === "INSUFFICIENT_FUNDS") {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Your wallet balance is too low. Top up your wallet first." });
        }
        throw error;
      }
    }),
    quote: protectedProcedure.input(z.object({ id: z.number().int().positive(), code: z.string().min(1).max(32) })).query(async ({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      const listing = await getListingDetail(input.id, ctx.user.id);
      if (!listing) throw new TRPCError({ code: "NOT_FOUND", message: "This listing does not exist." });
      return quoteDiscount({ code: input.code, userId: ctx.user.id, purpose: "marketplace", amountMwk: listing.priceMwk });
    }),
    mine: protectedProcedure.query(async ({ ctx }) => {
      const [listings, profile] = await Promise.all([listMyListings(ctx.user.id), getSellerProfile(ctx.user.id)]);
      return { listings, profile };
    }),
    setStatus: protectedProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["published", "unlisted"]) })).mutation(({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      return setListingStatus(ctx.user.id, input.id, input.status);
    }),
  }),

  wallet: router({
    summary: protectedProcedure.query(({ ctx }) => getWalletSummary(ctx.user.id)),
    transactions: protectedProcedure.query(({ ctx }) => listWalletTransactions(ctx.user.id)),
    topup: protectedProcedure.input(z.object({ amountMwk: z.number().int().min(500).max(500_000), operator: momoOperatorSchema, phone: mwkPhoneSchema })).mutation(({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      return startWalletTopup(ctx.user, input);
    }),
    paymentStatus: protectedProcedure.input(z.object({ chargeId: z.string().min(4).max(64) })).query(async ({ input, ctx }) => {
      const payment = await checkPayment(input.chargeId, ctx.user.id);
      const wallet = await getWalletSummary(ctx.user.id);
      return { payment, wallet };
    }),
    withdraw: protectedProcedure.input(z.object({ amountMwk: z.number().int().min(5000).max(500_000), operator: momoOperatorSchema, phone: mwkPhoneSchema })).mutation(({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      return requestWithdrawal(ctx.user, input);
    }),
    withdrawals: protectedProcedure.query(({ ctx }) => listMyWithdrawals(ctx.user.id)),
  }),

  subscription: router({
    plans: publicProcedure.query(async () => {
      const prices = await getPlanPrices();
      return {
        prices,
        events: DEVELOPER_EVENTS,
        plans: [
          {
            key: "plus" as const,
            name: "Mabuku Plus",
            priceMwk: prices.plus,
            tagline: "Read and download without limits.",
            features: ["Unlimited downloads", "No adverts anywhere", "Every past paper and textbook", "Works on web and the app"],
          },
          {
            key: "developer" as const,
            name: "Developer & institution",
            priceMwk: prices.developer,
            tagline: "Bring the library into your own systems.",
            features: [
              "Everything in Mabuku Plus",
              "Secret API keys and a public catalog feed",
              "Upload books into the moderation queue",
              "Signed webhooks when the catalog changes",
              "10,000 API calls and 50 uploads a month",
            ],
          },
        ],
      };
    }),
    status: protectedProcedure.query(async ({ ctx }) => {
      const [status, prices] = await Promise.all([getSubscriptionStatus(ctx.user.id), getPlanPrices()]);
      return { ...status, prices };
    }),
    quote: protectedProcedure.input(z.object({ plan: planSchema, code: z.string().min(1).max(32) })).query(async ({ input, ctx }) => {
      const prices = await getPlanPrices();
      return quoteDiscount({ code: input.code, userId: ctx.user.id, purpose: "subscription", amountMwk: prices[input.plan] });
    }),
    start: protectedProcedure.input(z.object({ operator: momoOperatorSchema, phone: mwkPhoneSchema, plan: planSchema.default("plus"), code: z.string().max(32).optional() })).mutation(({ input, ctx }) => {
      assertNotAdmin(ctx.user);
      return startSubscription(ctx.user, input);
    }),
    paymentStatus: protectedProcedure.input(z.object({ chargeId: z.string().min(4).max(64) })).query(async ({ input, ctx }) => {
      const payment = await checkPayment(input.chargeId, ctx.user.id);
      const status = await getSubscriptionStatus(ctx.user.id);
      return { payment, subscription: status, priceMwk: status.priceMwk };
    }),
  }),

  support: router({
    start: publicProcedure.input(z.object({
      amountMwk: z.number().int().min(200).max(500_000),
      operator: momoOperatorSchema,
      phone: mwkPhoneSchema,
      email: z.union([z.string().email().max(320), z.literal("")]).optional(),
    })).mutation(async ({ input, ctx }) => {
      try {
        return await startSupportDonation(ctx.user ?? null, {
          amountMwk: input.amountMwk,
          operator: input.operator,
          phone: input.phone,
          email: input.email || undefined,
        });
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Support payment could not be started." });
      }
    }),
    paymentStatus: publicProcedure.input(z.object({ chargeId: z.string().min(4).max(64) })).query(async ({ input }) => {
      try {
        return await checkSupportPayment(input.chargeId);
      } catch (error) {
        throw new TRPCError({ code: "NOT_FOUND", message: error instanceof Error ? error.message : "Support payment not found." });
      }
    }),
  }),

  developer: router({
    overview: protectedProcedure.query(({ ctx }) => getDeveloperOverview(ctx.user.id)),
    saveProfile: protectedProcedure.input(z.object({
      orgName: z.string().min(2).max(160),
      orgType: z.enum(["school", "college", "university", "company", "other"]),
      contactName: z.string().max(120).optional(),
      contactPhone: z.string().max(32).optional(),
      website: z.string().url().max(255).optional().or(z.literal("")),
      useCase: z.string().max(4000).optional(),
    })).mutation(({ input, ctx }) => saveDeveloperAccount(ctx.user.id, { ...input, website: input.website || null })),
    createKey: protectedProcedure.input(z.object({ label: z.string().min(1).max(120) })).mutation(({ input, ctx }) => createDeveloperKey(ctx.user.id, input.label)),
    revokeKey: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => revokeDeveloperKey(ctx.user.id, input.id)),
    createWebhook: protectedProcedure.input(z.object({ url: z.string().url().max(500), events: z.array(developerEventSchema).min(1).max(10) })).mutation(({ input, ctx }) => createWebhook(ctx.user.id, input)),
    updateWebhook: protectedProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean().optional(), events: z.array(developerEventSchema).optional() })).mutation(({ input, ctx }) => updateWebhook(ctx.user.id, input.id, input)),
    removeWebhook: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => removeWebhook(ctx.user.id, input.id)),
    deliveries: protectedProcedure.input(z.object({ limit: z.number().int().min(1).max(100).default(20) }).optional()).query(({ input, ctx }) => listRecentDeliveries(ctx.user.id, input?.limit ?? 20)),
  }),

  admin: router({
    analytics: adminProcedure.query(() => getAdminAnalytics()),
    money: adminProcedure.query(() => adminMoneyOverview()),
    withdrawals: router({
      approve: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => approveWithdrawal(input.id, ctx.user.id)),
      reject: adminProcedure.input(z.object({ id: z.number().int().positive(), note: z.string().max(250).optional() })).mutation(({ input, ctx }) => rejectWithdrawal(input.id, ctx.user.id, input.note)),
    }),
    listings: router({
      list: adminProcedure.query(() => adminListAllListings()),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => adminRemoveListing(input.id, ctx.user.id)),
    }),
    users: router({
      list: adminProcedure.query(() => listUsersWithStats()),
      setRole: adminProcedure.input(z.object({ id: z.number().int().positive(), role: z.enum(["user", "admin"]) })).mutation(({ input }) => setUserRole(input.id, input.role)),
      create: adminProcedure.input(z.object({ name: z.string().min(1).max(120), email: z.string().email().max(320), password: z.string().min(8).max(200) })).mutation(({ input }) => createUserAccount(input)),
      setDisabled: adminProcedure.input(z.object({ id: z.number().int().positive(), disabled: z.boolean() })).mutation(async ({ input, ctx }) => {
        if (input.disabled && input.id === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot disable the account you are signed in with." });
        const result = await setUserDisabled(input.id, input.disabled);
        const target = await getUserById(input.id);
        if (target?.email) {
          const send = input.disabled ? sendAccountPausedEmail : sendAccountResumedEmail;
          await send({ email: target.email, name: target.name }).catch((error) =>
            console.warn("[Email] account state:", error instanceof Error ? error.message : error),
          );
        }
        return result;
      }),
      setAdsDisabled: adminProcedure.input(z.object({ id: z.number().int().positive(), adsDisabled: z.boolean() })).mutation(({ input }) => setUserAdsDisabled(input.id, input.adsDisabled)),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => deleteUserAccount(ctx.user.id, input.id)),
    }),
    devices: router({
      all: adminProcedure.query(() => listAllDevices()),
      list: adminProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ input }) => listUserDevices(input.userId)),
      history: adminProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ input }) => listUserAccessHistory(input.userId)),
      activity: adminProcedure.input(z.object({
        userId: z.number().int().positive(),
        deviceId: z.string().min(8).max(64),
        limit: z.number().int().min(1).max(200).default(100),
      })).query(({ input }) => listDeviceActivity(input.userId, input.deviceId, input.limit)),
      deviceActivity: adminProcedure.input(z.object({
        deviceId: z.string().min(8).max(64),
        limit: z.number().int().min(1).max(200).default(100),
      })).query(({ input }) => listDeviceActivityAll(input.deviceId, input.limit)),
      blocks: adminProcedure.query(() => listAccessBlocks()),
      block: adminProcedure.input(z.object({
        kind: z.enum(["user", "device", "ip"]),
        value: z.string().min(1).max(64),
        reason: z.string().max(255).optional(),
      })).mutation(({ input, ctx }) => createAccessBlock({ ...input, createdBy: ctx.user.id })),
      unblock: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => removeAccessBlock(input.id)),
    }),
    ratings: router({
      list: adminProcedure.query(() => listRatingsForAdmin()),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => removeRating(input.id)),
    }),
    settings: router({
      get: adminProcedure.query(async () => {
        const mode = await adsMode();
        return { adsMode: mode, adsEnabled: mode !== "none", downloads: await getDownloadPolicy(), email: await getEmailStatus(), plans: await getPlanPrices() };
      }),
      setAdsMode: adminProcedure.input(z.object({ mode: z.enum(["many", "few", "none"]) })).mutation(({ input }) => setAdsMode(input.mode)),
      setPlans: adminProcedure.input(z.object({ plus: z.number().int().min(500).max(200_000), developer: z.number().int().min(500).max(200_000) })).mutation(({ input }) => setPlanPrices(input)),
      setDownloads: adminProcedure.input(z.object({
        mode: z.enum(["free", "limited", "plus"]),
        guestLimit: z.number().int().min(0).max(100),
        memberLimit: z.number().int().min(0).max(100),
        categories: z.object({
          papers: z.enum(["inherit", "free", "plus"]),
          books: z.enum(["inherit", "free", "plus"]),
          guides: z.enum(["inherit", "free", "plus"]),
          syllabus: z.enum(["inherit", "free", "plus"]),
          other: z.enum(["inherit", "free", "plus"]),
        }),
      })).mutation(({ input }) => setDownloadPolicy(input)),
    }),
    news: router({
      list: adminProcedure.query(() => listNewsSubscriptions()),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => removeNewsSubscription(input.id)),
    }),
    discounts: router({
      list: adminProcedure.query(async () => {
        const [codes, redemptions] = await Promise.all([listDiscountCodes(), listRecentRedemptions(50)]);
        return { codes, redemptions };
      }),
      create: adminProcedure.input(discountInputSchema).mutation(({ input, ctx }) => createDiscountCode(discountInput(input), ctx.user.id)),
      update: adminProcedure.input(discountInputSchema.extend({ id: z.number().int().positive() })).mutation(({ input }) => {
        const { id, ...rest } = input;
        return updateDiscountCode(id, discountInput(rest));
      }),
      setActive: adminProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean() })).mutation(({ input }) => setDiscountActive(input.id, input.active)),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input }) => removeDiscountCode(input.id)),
    }),
    developers: router({
      list: adminProcedure.query(() => listDevelopersForAdmin()),
      setStatus: adminProcedure.input(z.object({ userId: z.number().int().positive(), status: z.enum(["active", "suspended"]) })).mutation(({ input, ctx }) => setDeveloperStatus(ctx.user.id, input.userId, input.status)),
    }),
    email: router({
      status: adminProcedure.query(() => getEmailStatus()),
      outbox: adminProcedure.input(z.object({ limit: z.number().int().min(1).max(300).default(100) }).optional()).query(({ input }) => listEmailOutbox(input?.limit ?? 100)),
      send: adminProcedure.mutation(() => sendPendingEmails()),
      clear: adminProcedure.mutation(() => clearEmailOutbox()),
      compose: adminProcedure.input(z.object({
        subject: z.string().min(3).max(250),
        body: z.string().min(3).max(20_000),
        kind: z.enum(["admin", "promo"]).default("admin"),
        audience: z.enum(["all", "plus", "specific"]).default("all"),
        emails: z.array(z.string().email().max(320)).max(500).default([]),
        userIds: z.array(z.number().int().positive()).max(500).default([]),
      })).mutation(async ({ input }) => {
        if (input.audience === "specific" && input.emails.length === 0 && input.userIds.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Add at least one email address or user id for a specific send." });
        }
        try {
          return await queueAdminEmail(input);
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Could not queue the email." });
        }
      }),
      test: adminProcedure.mutation(async ({ ctx }) => {
        if (!ctx.user.email) throw new TRPCError({ code: "BAD_REQUEST", message: "Your admin account has no email address." });
        const result = await sendTestEmail(ctx.user.email);
        return { ...result, to: ctx.user.email };
      }),
    }),
    backups: router({
      list: adminProcedure.query(() => listBackups()),
      run: adminProcedure.mutation(async () => {
        const result = await createDatabaseBackup();
        return { key: result.key, bytes: result.bytes, counts: result.counts };
      }),
    }),
    storage: adminProcedure.query(async () => {
      const usage = await getStorageUsage(true);
      const limit = storageLimitBytes();
      return { bytes: usage.bytes, objects: usage.objects, limit, percent: Math.min(100, Math.round((usage.bytes / limit) * 100)) };
    }),
    submissions: router({
      list: adminProcedure.query(() => listSubmissions()),
      fileUrl: adminProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
        const item = await getPaperSubmission(input.id);
        if (!item?.storageKey) throw new TRPCError({ code: "NOT_FOUND", message: "No file attached to this submission." });
        return storageGetSignedUrl(item.storageKey, 600);
      }),
      moderate: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["approved", "rejected"]), moderationNote: z.string().max(2000).optional() })).mutation(async ({ input, ctx }) => {
        const result = await moderateSubmission(input.id, input.status, input.moderationNote ?? null, ctx.user.id);
        if (result?.createdPaperId) {
          await queueItemAlertById("paper", result.createdPaperId).catch((error) => console.warn("[Alerts] approved paper", error instanceof Error ? error.message : error));
          await notifyCatalog("item.published", "paper", result.createdPaperId, result.title);
        }
        return result;
      }),
    }),
    resourceSubmissions: router({
      list: adminProcedure.query(() => listResourceSubmissions()),
      fileUrl: adminProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
        const item = await getResourceSubmission(input.id);
        if (!item?.storageKey) throw new TRPCError({ code: "NOT_FOUND", message: "No file attached to this submission." });
        return storageGetSignedUrl(item.storageKey, 600);
      }),
      moderate: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["approved", "rejected"]), moderationNote: z.string().max(2000).optional() })).mutation(async ({ input, ctx }) => {
        const result = await moderateResourceSubmission(input.id, input.status, input.moderationNote ?? null, ctx.user.id);
        if (result?.createdResourceId) {
          await queueItemAlertById("resource", result.createdResourceId).catch((error) => console.warn("[Alerts] approved book", error instanceof Error ? error.message : error));
          await notifyCatalog("item.published", "resource", result.createdResourceId, result.title);
        }
        return result;
      }),
    }),
    papers: router({
      list: adminProcedure.query(() => listAllPapers()),
      setStatus: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["draft", "published"]) })).mutation(async ({ input }) => {
        const result = await setPaperStatus(input.id, input.status);
        if (input.status === "published" && result.previousStatus !== "published") {
          await queueItemAlertById("paper", input.id).catch((error) => console.warn("[Alerts] paper", error instanceof Error ? error.message : error));
          await notifyCatalog("item.published", "paper", input.id, result.title);
        } else if (input.status === "draft" && result.previousStatus === "published") {
          await notifyCatalog("item.removed", "paper", input.id, result.title);
        }
        return result;
      }),
      update: adminProcedure.input(z.object({
        id: z.number().int().positive(),
        title: z.string().min(3).max(255).optional(),
        subject: z.string().min(2).max(120).optional(),
        form: z.string().min(1).max(32).optional(),
        year: z.number().int().min(1950).max(2100).nullable().optional(),
        qualification: qualificationSchema.optional(),
        description: z.string().max(5000).nullable().optional(),
        rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]).optional(),
        status: z.enum(["draft", "published", "pending", "rejected"]).optional(),
        sourceUrl: z.string().url().max(1000).nullable().optional().or(z.literal("")),
        paperType: paperTypeSchema.optional(),
      })).mutation(async ({ input }) => {
        const { id, sourceUrl, ...rest } = input;
        const result = await updatePaperRecord(id, { ...rest, ...(sourceUrl !== undefined ? { sourceUrl: sourceUrl || null } : {}) });
        const title = input.title ?? (await listAllPapers()).find((entry) => entry.id === id)?.title ?? "";
        await notifyCatalog("item.updated", "paper", id, title);
        return result;
      }),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
        const title = (await listAllPapers()).find((entry) => entry.id === input.id)?.title ?? "";
        const result = await deletePaperRecord(input.id);
        await notifyCatalog("item.removed", "paper", input.id, title);
        return result;
      }),
      create: adminProcedure.input(z.object({ title: z.string().min(3), qualification: qualificationSchema, form: z.string(), subject: z.string(), year: z.number().int(), paperType: paperTypeSchema, sourceUrl: z.string().url().optional(), sourceLabel: z.string().optional(), storageKey: z.string().optional(), rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]), status: z.enum(["draft", "published", "pending", "rejected"]), description: z.string().optional() })).mutation(({ input, ctx }) => createPaper({ ...input, uploaderUserId: ctx.user.id, sourceUrl: input.sourceUrl ?? null, sourceLabel: input.sourceLabel ?? null, storageKey: input.storageKey ?? null, description: input.description ?? null })),
      upload: adminProcedure.input(z.object({ title: z.string().min(3).max(255), qualification: qualificationSchema, form: z.string().min(1).max(32), subject: z.string().min(2).max(120), year: z.number().int().min(1950).max(2100), paperType: paperTypeSchema, sourceUrl: z.string().url().max(1000).optional().or(z.literal("")), sourceLabel: z.string().max(255).optional(), description: z.string().max(5000).optional(), rightsStatus: z.enum(["permission_cleared", "user_owned", "public_domain"]), fileName: z.string().max(255), mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]), fileBase64: z.string().max(45_000_000) })).mutation(async ({ input, ctx }) => {
        if (Buffer.byteLength(input.fileBase64, "base64") > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(Buffer.byteLength(input.fileBase64, "base64"));
        const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "paper";
        const stored = await storagePutPublic(`papers/${Date.now()}-${safeName}`, Buffer.from(input.fileBase64, "base64"), input.mimeType);
        const id = await createPaper({ title: input.title, qualification: input.qualification, form: input.form, subject: input.subject, year: input.year, paperType: input.paperType, sourceUrl: input.sourceUrl || null, sourceLabel: input.sourceLabel || "Admin upload", storageKey: stored.key, rightsStatus: input.rightsStatus, status: "published", description: input.description || null, uploaderUserId: ctx.user.id });
        await queueItemAlertById("paper", id).catch((error) => console.warn("[Alerts] paper upload", error instanceof Error ? error.message : error));
        await notifyCatalog("item.published", "paper", id, input.title);
        return id;
      }),
    }),
    staging: router({
      // Private rights-verification holding area. Files stay under `private/`
      // keys and are unreachable from every public route until an admin
      // approves them here.
      list: adminProcedure.input(z.object({ status: z.enum(["staged", "approved", "rejected"]).optional(), limit: z.number().int().min(1).max(1000).default(200) }).optional()).query(async ({ input }) => {
        const [counts, rows] = await Promise.all([stagingCounts(), listStaging(input?.status ?? "staged")]);
        return { counts, items: rows.slice(0, input?.limit ?? 200), total: rows.length };
      }),
      fileUrl: adminProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
        const item = await getStagingRecord(input.id);
        if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Staged file not found." });
        return storageGetSignedUrl(item.storageKey, 600);
      }),
      approve: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
        const result = await approveStagingRecord(input.id, ctx.user.id);
        if (result.paperId) {
          await queueItemAlertById("paper", result.paperId).catch((error) => console.warn("[Alerts] staged paper", error instanceof Error ? error.message : error));
          await notifyCatalog("item.published", "paper", result.paperId, result.title);
        }
        return result;
      }),
      reject: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(({ input, ctx }) => rejectStagingRecord(input.id, ctx.user.id)),
    }),
    resources: router({
      create: adminProcedure.input(z.object({ title: z.string().min(3).max(255), resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]), curriculum: z.string().max(120).default("Malawi curriculum"), qualification: qualificationSchema.nullable().optional(), form: z.string().min(1).max(32), subject: z.string().min(2).max(120), publisher: z.string().max(255).optional(), year: z.number().int().min(1900).max(2100).nullable().optional(), sourceUrl: z.string().url().max(1000).optional().or(z.literal("")), sourceLabel: z.string().max(255).optional(), description: z.string().max(5000).optional(), rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain"]), storageKey: z.string().max(512).optional() })).mutation(async ({ input, ctx }) => {
        const id = await createEducationalResource({ ...input, qualification: input.qualification ?? null, year: input.year ?? null, sourceUrl: input.sourceUrl || null, sourceLabel: input.sourceLabel || null, description: input.description || null, storageKey: input.storageKey || null, status: "published", uploaderUserId: ctx.user.id });
        await notifyCatalog("item.published", "resource", id, input.title);
        return id;
      }),
      list: adminProcedure.query(() => listAllResources()),
      setStatus: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["draft", "published"]) })).mutation(async ({ input }) => {
        const result = await setResourceStatus(input.id, input.status);
        if (input.status === "published" && result.previousStatus !== "published") {
          await queueItemAlertById("resource", input.id).catch((error) => console.warn("[Alerts] resource", error instanceof Error ? error.message : error));
          await notifyCatalog("item.published", "resource", input.id, result.title);
        } else if (input.status === "draft" && result.previousStatus === "published") {
          await notifyCatalog("item.removed", "resource", input.id, result.title);
        }
        return result;
      }),
      update: adminProcedure.input(z.object({
        id: z.number().int().positive(),
        title: z.string().min(3).max(255).optional(),
        subject: z.string().min(2).max(120).optional(),
        form: z.string().min(1).max(32).optional(),
        year: z.number().int().min(1900).max(2100).nullable().optional(),
        qualification: z.string().max(120).nullable().optional(),
        description: z.string().max(5000).nullable().optional(),
        rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]).optional(),
        status: z.enum(["draft", "published", "pending", "rejected"]).optional(),
        sourceUrl: z.string().url().max(1000).nullable().optional().or(z.literal("")),
        resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]).optional(),
        publisher: z.string().max(255).nullable().optional(),
      })).mutation(async ({ input }) => {
        const { id, sourceUrl, ...rest } = input;
        const result = await updateResourceRecord(id, { ...rest, ...(sourceUrl !== undefined ? { sourceUrl: sourceUrl || null } : {}) });
        const title = input.title ?? (await listAllResources()).find((entry) => entry.id === id)?.title ?? "";
        await notifyCatalog("item.updated", "resource", id, title);
        return result;
      }),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
        const title = (await listAllResources()).find((entry) => entry.id === input.id)?.title ?? "";
        const result = await deleteResourceRecord(input.id);
        await notifyCatalog("item.removed", "resource", input.id, title);
        return result;
      }),
      upload: adminProcedure.input(z.object({
        title: z.string().min(3).max(255),
        resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]),
        curriculum: z.string().max(120).default("Malawi curriculum"),
        qualification: qualificationSchema.nullable().optional(),
        form: z.string().min(1).max(32),
        subject: z.string().min(2).max(120),
        publisher: z.string().max(255).optional(),
        year: z.number().int().min(1900).max(2100).nullable().optional(),
        sourceUrl: z.string().url().max(1000).optional().or(z.literal("")),
        sourceLabel: z.string().max(255).optional(),
        description: z.string().max(5000).optional(),
        rightsStatus: z.enum(["permission_cleared", "user_owned", "public_domain"]),
        fileName: z.string().max(255),
        mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
        fileBase64: z.string().max(45_000_000),
      })).mutation(async ({ input, ctx }) => {
        if (Buffer.byteLength(input.fileBase64, "base64") > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(Buffer.byteLength(input.fileBase64, "base64"));
        const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "resource";
        const stored = await storagePutPublic(`resources/${Date.now()}-${safeName}`, Buffer.from(input.fileBase64, "base64"), input.mimeType);
        const id = await createEducationalResource({
          title: input.title,
          resourceType: input.resourceType,
          curriculum: input.curriculum,
          qualification: input.qualification ?? null,
          form: input.form,
          subject: input.subject,
          publisher: input.publisher || null,
          year: input.year ?? null,
          sourceUrl: input.sourceUrl || null,
          sourceLabel: input.sourceLabel || "Admin upload",
          description: input.description || null,
          storageKey: stored.key,
          rightsStatus: input.rightsStatus,
          status: "published",
          uploaderUserId: ctx.user.id,
        });
        await queueItemAlertById("resource", id).catch((error) => console.warn("[Alerts] resource upload", error instanceof Error ? error.message : error));
        await notifyCatalog("item.published", "resource", id, input.title);
        return id;
      }),
    }),
  }),
});

export type AppRouter = typeof appRouter;
