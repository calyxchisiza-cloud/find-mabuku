// Schemas and guards shared by the tRPC route files in this folder.
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { clientIp, consumeShared, limitFromEnv } from "../_core/rateLimit.js";
import { dispatchCatalogEvent } from "../developers.js";

export const paperTypeSchema = z.enum(["question_paper", "answer_key", "marking_scheme", "mock_paper", "study_notes"]);
export const qualificationSchema = z.string().min(1).max(120);
export const momoOperatorSchema = z.enum(["airtel", "tnm", "chango"]);
export const mwkPhoneSchema = z.string().min(9).max(16);
export const planSchema = z.enum(["plus", "developer"]);
export const developerEventSchema = z.enum(["item.published", "item.updated", "item.removed", "upload.received", "upload.published"]);
export const discountInputSchema = z.object({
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

export function discountInput(input: z.infer<typeof discountInputSchema>) {
  return {
    ...input,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
  };
}

export function notifyCatalog(event: "item.published" | "item.updated" | "item.removed", itemType: "paper" | "resource", id: number, title: string) {
  return dispatchCatalogEvent(event, { itemType, itemId: id, title, fileUrl: `/api/v1/items/${itemType}/${id}/file` }).catch((error) =>
    console.warn("[Webhooks] catalog event:", error instanceof Error ? error.message : error),
  );
}

export function assertNotAdmin(user: { role: string }) {
  if (user.role === "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Admin accounts cannot buy, sell, top up, withdraw or subscribe. Use a normal account for those actions." });
}

export function decodeBase64File(value: string, maxBytes: number, label: string) {
  const buffer = Buffer.from(value, "base64");
  if (buffer.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: `Add a ${label}.` });
  if (buffer.length > maxBytes) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: `The ${label} must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.` });
  return buffer;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Check a file's first bytes against the type the browser claimed, so an HTML
 * or script file renamed to .pdf is refused. PDF allows bytes before the
 * header (the spec permits up to 1 KB of leading junk).
 */
export function fileMatchesType(buffer: Buffer, mime: string): boolean {
  if (mime === "application/pdf") return buffer.subarray(0, 1024).includes("%PDF-");
  if (mime === "image/jpeg") return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === "image/png") return buffer.subarray(0, 8).equals(PNG_SIGNATURE);
  return false;
}

export function assertFileMatchesType(buffer: Buffer, mime: string) {
  if (!fileMatchesType(buffer, mime)) {
    const kind = mime === "application/pdf" ? "PDF" : mime === "image/png" ? "PNG picture" : "JPG picture";
    throw new TRPCError({ code: "BAD_REQUEST", message: `This file is not a real ${kind}. Export it again, then upload it.` });
  }
}

export function safeFileName(name: string, fallback: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-180) || fallback;
}

export async function enforceRateLimit(
  req: Parameters<typeof clientIp>[0],
  key: string,
  maxEnv: string,
  windowEnv: string,
  fallbackLimit: number,
  fallbackWindowMs: number,
) {
  const allowed = await consumeShared(`${key}:${clientIp(req)}`, { limit: limitFromEnv(maxEnv, fallbackLimit), windowMs: limitFromEnv(windowEnv, fallbackWindowMs) });
  if (!allowed) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many requests. Please wait a while and try again." });
}

/**
 * AI calls cost money per request, so on top of the per-IP limit there is a
 * per-account limit (an account cannot dodge it by switching networks) and a
 * site-wide daily ceiling that caps the worst-case bill.
 */
export async function enforceAiLimits(ctx: { req: Parameters<typeof clientIp>[0]; user?: { id: number; role?: string } | null }) {
  if (ctx.user?.role === "admin") return;
  await enforceRateLimit(ctx.req, "ai", "AI_RATE_LIMIT_MAX", "AI_RATE_LIMIT_WINDOW_MS", 30, 10 * 60 * 1000);
  if (ctx.user) {
    const perUser = await consumeShared(`ai-user:${ctx.user.id}`, { limit: limitFromEnv("AI_USER_DAILY_MAX", 60), windowMs: 24 * 60 * 60 * 1000 });
    if (!perUser) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "You have reached today's AI limit. Please try again tomorrow." });
  }
  const global = await consumeShared("ai-global", { limit: limitFromEnv("AI_GLOBAL_DAILY_MAX", 3000), windowMs: 24 * 60 * 60 * 1000 });
  if (!global) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "The AI study tools are very busy today. Please try again tomorrow." });
}
