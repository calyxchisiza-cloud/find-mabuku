// Part of the tRPC app router; composed in server/routers.ts.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { COOKIE_NAME } from "../../shared/const.js";
import { users } from "../../drizzle/schema.js";
import { publicAvatarUrl, sniffImage } from "../avatars.js";
import { getBookRatingSummary, getMyBookRating, submitBookRating } from "../bookRatings.js";
import { addBookComment, listBookComments, listCommentsForItems, listPublisherComments } from "../comments.js";
import { assertStorageHeadroom } from "../_core/storageUsage.js";
import { getSessionCookieOptions } from "../_core/cookies.js";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc.js";
import { getDb } from "../db.js";
import { getPublicPublisher } from "../distributors.js";
import { touchTrackedDevice, touchUserDevice } from "../devices.js";
import { getMyRating, getRatingSummary, submitRating } from "../ratings.js";
import { storagePutPublic } from "../storage.js";
import { decodeBase64File, enforceRateLimit } from "./shared.js";

export const accountRoutes = {
  auth: router({
    me: publicProcedure.query(({ ctx }) => {
      const user = ctx.user;
      if (!user) return null;
      return { ...user, avatarUrl: publicAvatarUrl(user.avatarKey) };
    }),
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
      await enforceRateLimit(ctx.req, "ratings", "RATING_RATE_LIMIT_MAX", "RATING_RATE_LIMIT_WINDOW_MS", 10, 60 * 60 * 1000);
      return submitRating({
        userId: ctx.user?.id ?? null,
        deviceId: ctx.deviceId,
        stars: input.stars,
        message: input.message ?? null,
        displayName: input.displayName ?? null,
      });
    }),
  }),
  profile: router({
    uploadAvatar: protectedProcedure.input(z.object({
      fileBase64: z.string().min(20).max(3_000_000),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "avatar", "AVATAR_RATE_LIMIT_MAX", "AVATAR_RATE_LIMIT_WINDOW_MS", 8, 60 * 60 * 1000);
      const buffer = decodeBase64File(input.fileBase64, 2 * 1024 * 1024, "profile picture");
      const image = sniffImage(buffer);
      if (!image) throw new Error("Use a JPG, PNG or WebP picture.");
      await assertStorageHeadroom(buffer.length);
      const stored = await storagePutPublic(`avatars/${ctx.user.id}-${Date.now()}.${image.ext}`, buffer, image.mime);
      const db = await getDb();
      if (!db) throw new Error("Database is not available");
      await db.update(users).set({ avatarKey: stored.key }).where(eq(users.id, ctx.user.id));
      return { avatarUrl: publicAvatarUrl(stored.key) };
    }),
  }),
  publishers: router({
    profile: publicProcedure.input(z.object({ userId: z.number().int().positive() })).query(async ({ input }) => {
      const person = await getPublicPublisher(input.userId);
      if (!person) return null;
      const comments = await listPublisherComments(person.id);
      return { ...person, comments };
    }),
  }),
  comments: router({
    list: publicProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
    })).query(({ input }) => listBookComments(input.itemType, input.itemId)),
    forItems: publicProcedure.input(z.object({
      paperIds: z.array(z.number().int().positive()).max(250).default([]),
      resourceIds: z.array(z.number().int().positive()).max(250).default([]),
    })).query(({ input }) => listCommentsForItems(input.paperIds, input.resourceIds, new Map())),
    add: publicProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
      message: z.string().min(3).max(800),
      displayName: z.string().max(60).optional(),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "comments", "COMMENT_RATE_LIMIT_MAX", "COMMENT_RATE_LIMIT_WINDOW_MS", 12, 60 * 60 * 1000);
      return addBookComment({
        itemType: input.itemType,
        itemId: input.itemId,
        userId: ctx.user?.id ?? null,
        deviceId: ctx.deviceId,
        displayName: input.displayName ?? ctx.user?.name ?? null,
        message: input.message,
      });
    }),
  }),
  bookRatings: router({
    summary: publicProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
    })).query(({ input }) => getBookRatingSummary(input.itemType, input.itemId)),
    mine: publicProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
    })).query(({ input, ctx }) => getMyBookRating({ itemType: input.itemType, itemId: input.itemId, userId: ctx.user?.id ?? null, deviceId: ctx.deviceId })),
    submit: publicProcedure.input(z.object({
      itemType: z.enum(["paper", "resource"]),
      itemId: z.number().int().positive(),
      stars: z.number().int().min(1).max(5),
    })).mutation(async ({ input, ctx }) => {
      await enforceRateLimit(ctx.req, "book-ratings", "BOOK_RATING_RATE_LIMIT_MAX", "BOOK_RATING_RATE_LIMIT_WINDOW_MS", 20, 60 * 60 * 1000);
      return submitBookRating({
        itemType: input.itemType,
        itemId: input.itemId,
        userId: ctx.user?.id ?? null,
        deviceId: ctx.deviceId,
        stars: input.stars,
      });
    }),
  }),
};
