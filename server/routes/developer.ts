// Part of the tRPC app router; composed in server/routers.ts.
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc.js";
import { createDeveloperKey, createWebhook, getDeveloperOverview, listRecentDeliveries, removeWebhook, revokeDeveloperKey, saveDeveloperAccount, updateWebhook } from "../developers.js";
import { developerEventSchema } from "./shared.js";

export const developerRoutes = {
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
};
