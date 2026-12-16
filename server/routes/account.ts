// Part of the tRPC app router; composed in server/routers.ts.
import { z } from "zod";
import { COOKIE_NAME } from "../../shared/const.js";
import { getSessionCookieOptions } from "../_core/cookies.js";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc.js";
import { touchTrackedDevice, touchUserDevice } from "../devices.js";
import { getMyRating, getRatingSummary, submitRating } from "../ratings.js";
import { enforceRateLimit } from "./shared.js";

export const accountRoutes = {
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
};
