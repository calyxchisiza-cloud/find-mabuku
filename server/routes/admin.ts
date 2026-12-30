// Part of the tRPC app router; composed in server/routers.ts.
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createDatabaseBackup } from "../_core/backup.js";
import { assertStorageHeadroom, getStorageUsage, storageLimitBytes } from "../_core/storageUsage.js";
import { hfMirrorUsage } from "../_core/hfMirror.js";
import { adminProcedure, router } from "../_core/trpc.js";
import { approveStagingRecord, createEducationalResource, createPaper, deletePaperRecord, deleteResourceRecord, getAdminAnalytics, getPaperSubmission, getResourceSubmission, getStagingRecord, getUserById, listAllPapers, listAllResources, listBackups, listResourceSubmissions, listStaging, listSubmissions, listUsersWithStats, moderateResourceSubmission, moderateSubmission, rejectStagingRecord, setPaperStatus, setResourceStatus, setUserAdsDisabled, setUserDisabled, setUserRole, stagingCounts, updatePaperRecord, updateResourceRecord } from "../db.js";
import { storageGetSignedUrl, storagePutPrivate, storagePutPublic } from "../storage.js";
import { adminListAllListings, adminMoneyOverview, adminRemoveListing, approveWithdrawal, createListing, getSellerProfile, rejectWithdrawal, saveSellerProfile } from "../marketplace.js";
import { nextCatalogDistributor } from "../distributors.js";
import { assertBookPlacement } from "../catalogPlacement.js";
import { adsMode, clearEmailOutbox, getDownloadPolicy, getEmailStatus, getPlanPrices, listEmailOutbox, listNewsSubscriptions, queueAdminEmail, queueItemAlertById, removeNewsSubscription, sendPendingEmails, setAdsMode, setDownloadPolicy, setPlanPrices } from "../settings.js";
import { createDiscountCode, listDiscountCodes, listRecentRedemptions, removeDiscountCode, setDiscountActive, updateDiscountCode } from "../discounts.js";
import { listDevelopersForAdmin, setDeveloperStatus } from "../developers.js";
import { createUserAccount, deleteUserAccount } from "../adminUsers.js";
import { createAccessBlock, listAccessBlocks, listAllDevices, listDeviceActivity, listDeviceActivityAll, listUserAccessHistory, listUserDevices, removeAccessBlock } from "../devices.js";
import { listRatingsForAdmin, removeRating } from "../ratings.js";
import { sendAccountPausedEmail, sendAccountResumedEmail, sendBookDecisionEmail, sendTestEmail } from "../email.js";
import { paperTypeSchema, qualificationSchema, discountInputSchema, discountInput, notifyCatalog, assertFileMatchesType } from "./shared.js";

export const adminRoutes = {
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
      const [usage, mirror] = await Promise.all([getStorageUsage(true), hfMirrorUsage()]);
      const limit = storageLimitBytes();
      return {
        bytes: usage.bytes,
        objects: usage.objects,
        limit,
        percent: Math.min(100, Math.round((usage.bytes / limit) * 100)),
        backends: usage.backends.map((backend) => ({ ...backend, percent: Math.min(100, Math.round((backend.bytes / backend.limit) * 100)) })),
        mirror,
      };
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
        if (result?.status === "pending" && result.uploaderUserId) {
          const publisher = await getUserById(result.uploaderUserId);
          if (publisher?.email) {
            const listingId = "listingId" in result ? result.listingId : null;
            const liveUrl = result.createdResourceId
              ? `https://findmabuku.online/read/resource/${result.createdResourceId}`
              : listingId
                ? `https://findmabuku.online/library?listing=${listingId}`
                : null;
            await sendBookDecisionEmail(
              { email: publisher.email, name: publisher.name },
              { title: result.title, approved: input.status === "approved", note: input.moderationNote ?? null, liveUrl },
            ).catch((error) => console.warn("[Email] book decision", error instanceof Error ? error.message : error));
          }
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
      create: adminProcedure.input(z.object({ title: z.string().min(3), qualification: qualificationSchema, form: z.string(), subject: z.string(), year: z.number().int(), paperType: paperTypeSchema, sourceUrl: z.string().url().optional(), sourceLabel: z.string().optional(), storageKey: z.string().optional(), rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain", "pending_review", "rejected"]), status: z.enum(["draft", "published", "pending", "rejected"]), description: z.string().optional() })).mutation(async ({ input }) => {
        assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
        return createPaper({ ...input, uploaderUserId: await nextCatalogDistributor("paper"), sourceUrl: input.sourceUrl ?? null, sourceLabel: input.sourceLabel ?? null, storageKey: input.storageKey ?? null, description: input.description ?? null });
      }),
      upload: adminProcedure.input(z.object({ title: z.string().min(3).max(255), qualification: qualificationSchema, form: z.string().min(1).max(32), subject: z.string().min(2).max(120), year: z.number().int().min(1950).max(2100), paperType: paperTypeSchema, sourceUrl: z.string().url().max(1000).optional().or(z.literal("")), sourceLabel: z.string().max(255).optional(), description: z.string().max(5000).optional(), rightsStatus: z.enum(["permission_cleared", "user_owned", "public_domain"]), fileName: z.string().max(255), mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]), fileBase64: z.string().max(45_000_000) })).mutation(async ({ input, ctx }) => {
        assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
        if (Buffer.byteLength(input.fileBase64, "base64") > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(Buffer.byteLength(input.fileBase64, "base64"));
        const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "paper";
        const paperFile = Buffer.from(input.fileBase64, "base64");
        assertFileMatchesType(paperFile, input.mimeType);
        const stored = await storagePutPublic(`papers/${Date.now()}-${safeName}`, paperFile, input.mimeType);
        const id = await createPaper({ title: input.title, qualification: input.qualification, form: input.form, subject: input.subject, year: input.year, paperType: input.paperType, sourceUrl: input.sourceUrl || null, sourceLabel: input.sourceLabel || "Admin upload", storageKey: stored.key, rightsStatus: input.rightsStatus, status: "published", description: input.description || null, uploaderUserId: await nextCatalogDistributor("paper") });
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
      create: adminProcedure.input(z.object({ title: z.string().min(3).max(255), resourceType: z.enum(["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"]), curriculum: z.string().max(120).default("Malawi curriculum"), qualification: qualificationSchema.nullable().optional(), form: z.string().min(1).max(32), subject: z.string().min(2).max(120), year: z.number().int().min(1900).max(2100).nullable().optional(), sourceUrl: z.string().url().max(1000).optional().or(z.literal("")), sourceLabel: z.string().max(255).optional(), description: z.string().max(5000).optional(), rightsStatus: z.enum(["link_only", "permission_cleared", "user_owned", "public_domain"]), storageKey: z.string().max(512).optional() })).mutation(async ({ input, ctx }) => {
        assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
        const distributorId = await nextCatalogDistributor("book");
        const publisherName = (distributorId ? (await getUserById(distributorId))?.name : null)?.trim() || ctx.user.name?.trim() || null;
        const id = await createEducationalResource({ ...input, publisher: publisherName, qualification: input.qualification ?? null, year: input.year ?? null, sourceUrl: input.sourceUrl || null, sourceLabel: input.sourceLabel || null, description: input.description || null, storageKey: input.storageKey || null, status: "published", uploaderUserId: distributorId });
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
        year: z.number().int().min(1900).max(2100).nullable().optional(),
        sourceUrl: z.string().url().max(1000).optional().or(z.literal("")),
        sourceLabel: z.string().max(255).optional(),
        description: z.string().max(5000).optional(),
        rightsStatus: z.enum(["permission_cleared", "user_owned", "public_domain"]),
        fileName: z.string().max(255),
        mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
        fileBase64: z.string().max(45_000_000),
        listingMode: z.enum(["free", "sale"]).default("free"),
        priceMwk: z.number().int().min(500).max(200_000).optional(),
      })).mutation(async ({ input, ctx }) => {
        assertBookPlacement({ qualification: input.qualification, form: input.form, subject: input.subject, year: input.year });
        if (Buffer.byteLength(input.fileBase64, "base64") > 30 * 1024 * 1024) throw new Error("Files must be 30 MB or smaller.");
        await assertStorageHeadroom(Buffer.byteLength(input.fileBase64, "base64"));
        const distributorId = await nextCatalogDistributor("book");
        if (input.listingMode === "sale") {
          if (input.mimeType !== "application/pdf") throw new Error("Only PDF files can be sold.");
          if (!input.priceMwk) throw new Error("Choose a price between MK 500 and MK 200,000.");
          if (!distributorId) throw new Error("Add a house distributor account before listing a book for sale.");
          const pdf = Buffer.from(input.fileBase64, "base64");
          if (pdf.subarray(0, 5).toString("utf8") !== "%PDF-") throw new Error("Only PDF files can be sold.");
          const seller = await getUserById(distributorId);
          if (!(await getSellerProfile(distributorId))) {
            await saveSellerProfile(distributorId, { displayName: seller?.name?.trim() || "Find Mabuku seller" });
          }
          const stored = await storagePutPrivate(`market/${distributorId}/${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "book.pdf"}`, pdf, "application/pdf");
          const listing = await createListing({
            sellerUserId: distributorId,
            title: input.title,
            itemType: input.resourceType === "textbook" || input.resourceType === "workbook" ? "book" : "other",
            description: input.description || null,
            qualification: input.qualification ?? null,
            form: input.form,
            subject: input.subject,
            priceMwk: input.priceMwk,
            storageKey: stored.key,
            fileName: input.fileName,
            mimeType: "application/pdf",
            rightsDeclaration: true,
          });
          return listing;
        }
        const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || "resource";
        const resourceFile = Buffer.from(input.fileBase64, "base64");
        assertFileMatchesType(resourceFile, input.mimeType);
        const stored = await storagePutPublic(`resources/${Date.now()}-${safeName}`, resourceFile, input.mimeType);
        const id = await createEducationalResource({
          title: input.title,
          resourceType: input.resourceType,
          curriculum: input.curriculum,
          qualification: input.qualification ?? null,
          form: input.form,
          subject: input.subject,
          publisher: (distributorId ? (await getUserById(distributorId))?.name : null)?.trim() || ctx.user.name?.trim() || null,
          year: input.year ?? null,
          sourceUrl: input.sourceUrl || null,
          sourceLabel: input.sourceLabel || "Admin upload",
          description: input.description || null,
          storageKey: stored.key,
          rightsStatus: input.rightsStatus,
          status: "published",
          uploaderUserId: distributorId,
        });
        await queueItemAlertById("resource", id).catch((error) => console.warn("[Alerts] resource upload", error instanceof Error ? error.message : error));
        await notifyCatalog("item.published", "resource", id, input.title);
        return id;
      }),
    }),
  }),
};
