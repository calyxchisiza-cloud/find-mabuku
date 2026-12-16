// Part of the tRPC app router; composed in server/routers.ts.
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertStorageHeadroom } from "../_core/storageUsage.js";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc.js";
import { storagePutPrivate, storagePutPublic } from "../storage.js";
import { checkPayment, checkSupportPayment, createListing, getListingDetail, getSellerProfile, getSubscriptionStatus, getWalletSummary, listMyListings, listMyWithdrawals, listPublicListings, listWalletTransactions, purchaseListing, requestWithdrawal, saveSellerProfile, setListingStatus, startSubscription, startSupportDonation, startWalletTopup } from "../marketplace.js";
import { getPlanPrices } from "../settings.js";
import { quoteDiscount } from "../discounts.js";
import { DEVELOPER_EVENTS } from "../developers.js";
import { momoOperatorSchema, mwkPhoneSchema, planSchema, assertNotAdmin, decodeBase64File, safeFileName } from "./shared.js";

export const moneyRoutes = {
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
};
