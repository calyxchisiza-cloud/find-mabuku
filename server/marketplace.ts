import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./db.js";
import { marketplaceListings, orders, payments, sellerProfiles, subscriptions, users, walletTransactions, wallets, withdrawals } from "../drizzle/schema.js";
import {
  MOMO_OPERATORS,
  initiateMobileMoneyCharge,
  initiateMobileMoneyPayout,
  newChargeId,
  verifyMobileMoneyCharge,
  type ChargeState,
  type OperatorKey,
} from "./paychangu.js";
import {
  sendListingLive,
  sendListingRemoved,
  sendPurchaseReceipt,
  sendSaleNotice,
  sendSubscriptionReceipt,
  sendSupportThanks,
  sendTopupReceipt,
  sendWithdrawalFailed,
  sendWithdrawalRejected,
  sendWithdrawalRequested,
  sendWithdrawalUpdate,
} from "./email.js";
import { getPlanPrices, type PlanKey } from "./settings.js";
import { quoteDiscount, releaseDiscount, reserveDiscount } from "./discounts.js";

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const COMMISSION_PERCENT = Number(process.env.MARKETPLACE_COMMISSION_PERCENT ?? 10);
const SUBSCRIPTION_DAYS = 30;
const MIN_TOPUP_MWK = 500;
const MAX_TOPUP_MWK = 500_000;
const MIN_SUPPORT_MWK = 200;
const MAX_SUPPORT_MWK = 500_000;
const MIN_WITHDRAWAL_MWK = 5_000;

export async function subscriptionPriceMwk(plan: PlanKey = "plus") {
  return (await getPlanPrices())[plan];
}

export function commissionFor(priceMwk: number) {
  const percent = Number.isFinite(COMMISSION_PERCENT) ? Math.min(50, Math.max(0, COMMISSION_PERCENT)) : 10;
  return Math.round((priceMwk * percent) / 100);
}

function dbOrThrow(db: Db | null): Db {
  if (!db) throw new Error("The database is not available right now.");
  return db;
}

async function userContact(userId: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  return row?.email ? { email: row.email, name: row.name } : null;
}

function warnEmail(label: string, error: unknown) {
  console.warn(`[Email] ${label}:`, error instanceof Error ? error.message : error);
}

async function ensureWallet(tx: Tx, userId: number) {
  await tx.execute(sql`INSERT IGNORE INTO wallets (userId, balanceMwk) VALUES (${userId}, 0)`);
  const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for("update");
  if (!wallet) throw new Error("Wallet could not be created.");
  return wallet;
}

async function creditWallet(tx: Tx, userId: number, amountMwk: number, kind: "topup" | "sale" | "withdrawal_refund" | "adjustment", reference: string | null, note: string | null) {
  const wallet = await ensureWallet(tx, userId);
  const next = wallet.balanceMwk + amountMwk;
  await tx.update(wallets).set({ balanceMwk: next }).where(eq(wallets.userId, userId));
  await tx.insert(walletTransactions).values({ userId, kind, amountMwk, balanceAfterMwk: next, reference, note });
  return next;
}

async function debitWallet(tx: Tx, userId: number, amountMwk: number, kind: "purchase" | "withdrawal" | "adjustment", reference: string | null, note: string | null) {
  const wallet = await ensureWallet(tx, userId);
  if (wallet.balanceMwk < amountMwk) {
    const error = new Error("Your wallet balance is too low. Top up first.");
    (error as Error & { code?: string }).code = "INSUFFICIENT_FUNDS";
    throw error;
  }
  const next = wallet.balanceMwk - amountMwk;
  await tx.update(wallets).set({ balanceMwk: next }).where(eq(wallets.userId, userId));
  await tx.insert(walletTransactions).values({ userId, kind, amountMwk: -amountMwk, balanceAfterMwk: next, reference, note });
  return next;
}

export async function getWalletSummary(userId: number) {
  const db = dbOrThrow(await getDb());
  const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, userId));
  const subscription = await getSubscriptionStatus(userId);
  const [earned] = await db
    .select({ total: sql<number>`coalesce(sum(${orders.sellerNetMwk}), 0)` })
    .from(orders)
    .where(and(eq(orders.sellerUserId, userId), eq(orders.status, "paid")));
  const [spent] = await db
    .select({ total: sql<number>`coalesce(sum(${orders.amountMwk}), 0)` })
    .from(orders)
    .where(and(eq(orders.buyerUserId, userId), eq(orders.status, "paid")));
  return {
    balanceMwk: wallet?.balanceMwk ?? 0,
    earnedMwk: Number(earned?.total ?? 0),
    spentMwk: Number(spent?.total ?? 0),
    subscription,
  };
}

export async function listWalletTransactions(userId: number) {
  const db = dbOrThrow(await getDb());
  return db
    .select()
    .from(walletTransactions)
    .where(eq(walletTransactions.userId, userId))
    .orderBy(desc(walletTransactions.createdAt))
    .limit(60);
}

export async function getSubscriptionStatus(userId: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  const end = row?.currentPeriodEnd ?? null;
  const active = Boolean(end && end.getTime() > Date.now());
  const plan = row?.plan ?? "plus";
  return {
    active,
    plan,
    developerTools: active && plan === "developer",
    currentPeriodEnd: end,
    daysLeft: active && end ? Math.max(1, Math.ceil((end.getTime() - Date.now()) / 86_400_000)) : 0,
    priceMwk: (await getPlanPrices())[plan],
  };
}

export async function listPublicListings(input: { userId?: number | null; subject?: string; itemType?: string; query?: string; limit?: number; offset?: number }) {
  const db = dbOrThrow(await getDb());
  const filters = [eq(marketplaceListings.status, "published")];
  if (input.subject) filters.push(eq(marketplaceListings.subject, input.subject));
  if (input.itemType && ["book", "pamphlet", "paper", "notes", "other"].includes(input.itemType)) {
    filters.push(eq(marketplaceListings.itemType, input.itemType as "book" | "pamphlet" | "paper" | "notes" | "other"));
  }
  if (input.query) filters.push(sql`(${marketplaceListings.title} LIKE ${`%${input.query}%`} OR ${marketplaceListings.description} LIKE ${`%${input.query}%`})`);
  const rows = await db
    .select({
      listing: marketplaceListings,
      sellerName: users.name,
      sellerAvatarKey: users.avatarKey,
    })
    .from(marketplaceListings)
    .leftJoin(users, eq(users.id, marketplaceListings.sellerUserId))
    .where(and(...filters))
    .orderBy(desc(marketplaceListings.createdAt))
    .limit(Math.min(60, Math.max(1, input.limit ?? 30)))
    .offset(Math.max(0, input.offset ?? 0));

  const ids = rows.map((row) => row.listing.id);
  const purchased = new Set<number>();
  if (input.userId && ids.length) {
    const bought = await db
      .select({ listingId: orders.listingId })
      .from(orders)
      .where(and(eq(orders.buyerUserId, input.userId), eq(orders.status, "paid"), inArray(orders.listingId, ids)));
    for (const row of bought) purchased.add(row.listingId);
  }
  return rows.map(({ listing, sellerName, sellerAvatarKey }) => ({
    ...listing,
    sellerName: sellerName ?? "Find Mabuku seller",
    sellerAvatarUrl: sellerAvatarKey ? `/manus-storage/${sellerAvatarKey}` : null,
    storageKey: undefined,
    purchased: purchased.has(listing.id),
    ownedByMe: input.userId === listing.sellerUserId,
  }));
}

export async function getListingDetail(listingId: number, userId?: number | null) {
  const db = dbOrThrow(await getDb());
  const [row] = await db
    .select({ listing: marketplaceListings, sellerName: users.name })
    .from(marketplaceListings)
    .leftJoin(users, eq(users.id, marketplaceListings.sellerUserId))
    .where(eq(marketplaceListings.id, listingId));
  if (!row) return null;
  let purchased = false;
  if (userId) {
    const [order] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.buyerUserId, userId), eq(orders.listingId, listingId), eq(orders.status, "paid")));
    purchased = Boolean(order);
  }
  return {
    ...row.listing,
    storageKey: undefined,
    sellerName: row.sellerName ?? "Find Mabuku seller",
    purchased,
    ownedByMe: userId === row.listing.sellerUserId,
  };
}

export async function listMyListings(userId: number) {
  const db = dbOrThrow(await getDb());
  return db
    .select()
    .from(marketplaceListings)
    .where(eq(marketplaceListings.sellerUserId, userId))
    .orderBy(desc(marketplaceListings.createdAt));
}

export async function saveSellerProfile(userId: number, input: { displayName: string; bio?: string | null; phone?: string | null; operator?: string | null; payoutPhone?: string | null }) {
  const db = dbOrThrow(await getDb());
  await db
    .insert(sellerProfiles)
    .values({
      userId,
      displayName: input.displayName.trim(),
      bio: input.bio?.trim() || null,
      phone: input.phone?.trim() || null,
      payoutOperator: input.operator || null,
      payoutPhone: input.payoutPhone?.trim() || null,
    })
    .onDuplicateKeyUpdate({
      set: {
        displayName: input.displayName.trim(),
        bio: input.bio?.trim() || null,
        phone: input.phone?.trim() || null,
        payoutOperator: input.operator || null,
        payoutPhone: input.payoutPhone?.trim() || null,
      },
    });
  return getSellerProfile(userId);
}

export async function getSellerProfile(userId: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(sellerProfiles).where(eq(sellerProfiles.userId, userId));
  return row ?? null;
}

export async function createListing(input: {
  sellerUserId: number;
  title: string;
  itemType: "book" | "pamphlet" | "paper" | "notes" | "other";
  description?: string | null;
  qualification?: string | null;
  form?: string | null;
  subject: string;
  priceMwk: number;
  storageKey: string;
  coverStorageKey?: string | null;
  fileName?: string | null;
  mimeType: string;
  rightsDeclaration: boolean;
}) {
  if (!input.rightsDeclaration) throw new Error("Confirm that you own the rights to sell this file.");
  if (!Number.isInteger(input.priceMwk) || input.priceMwk < 500 || input.priceMwk > 200_000) {
    throw new Error("Choose a price between MK 500 and MK 200,000.");
  }
  const db = dbOrThrow(await getDb());
  const [result] = await db.insert(marketplaceListings).values({
    sellerUserId: input.sellerUserId,
    title: input.title.trim(),
    itemType: input.itemType,
    description: input.description?.trim() || null,
    qualification: input.qualification?.trim() || null,
    form: input.form?.trim() || null,
    subject: input.subject.trim(),
    priceMwk: input.priceMwk,
    storageKey: input.storageKey,
    coverStorageKey: input.coverStorageKey ?? null,
    fileName: input.fileName ?? null,
    mimeType: input.mimeType,
    rightsDeclaration: true,
    status: "published",
  });
  const listingId = Number(result.insertId);
  const seller = await userContact(input.sellerUserId);
  if (seller) {
    await sendListingLive(seller, { title: input.title.trim(), priceMwk: input.priceMwk, listingId }).catch((error) => warnEmail("listing live", error));
  }
  return { id: listingId };
}

export async function setListingStatus(userId: number, listingId: number, status: "published" | "unlisted") {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, listingId));
  if (!row || row.sellerUserId !== userId) throw new Error("That listing is not yours.");
  await db.update(marketplaceListings).set({ status }).where(eq(marketplaceListings.id, listingId));
  return { ok: true };
}

export async function purchaseListing(buyerUserId: number, listingId: number, discountCode?: string) {
  const db = dbOrThrow(await getDb());
  const outcome = await db.transaction(async (tx) => {
    const [listing] = await tx.select().from(marketplaceListings).where(eq(marketplaceListings.id, listingId)).for("update");
    if (!listing || listing.status !== "published") throw new Error("This listing is no longer available.");
    if (listing.sellerUserId === buyerUserId) throw new Error("You cannot buy your own listing.");

    const [existing] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.buyerUserId, buyerUserId), eq(orders.listingId, listingId), eq(orders.status, "paid")));
    if (existing) return { orderId: existing.id, alreadyPurchased: true as const };

    const discount = discountCode?.trim()
      ? await reserveDiscount(tx, {
          code: discountCode,
          userId: buyerUserId,
          purpose: "marketplace",
          amountMwk: listing.priceMwk,
          reference: `order:${listingId}:${buyerUserId}`,
        })
      : null;
    const chargedMwk = discount?.finalMwk ?? listing.priceMwk;
    const commissionMwk = commissionFor(chargedMwk);
    const sellerNetMwk = chargedMwk - commissionMwk;

    if (chargedMwk > 0) {
      await debitWallet(tx, buyerUserId, chargedMwk, "purchase", `listing:${listingId}`, listing.title);
    }
    await creditWallet(tx, listing.sellerUserId, sellerNetMwk, "sale", `listing:${listingId}`, `Sale: ${listing.title}`);

    const [result] = await tx.insert(orders).values({
      buyerUserId,
      sellerUserId: listing.sellerUserId,
      listingId,
      amountMwk: chargedMwk,
      commissionMwk,
      sellerNetMwk,
      status: "paid",
    });
    await tx
      .update(marketplaceListings)
      .set({ purchaseCount: sql`${marketplaceListings.purchaseCount} + 1` })
      .where(eq(marketplaceListings.id, listingId));

    return {
      orderId: Number(result.insertId),
      alreadyPurchased: false as const,
      title: listing.title,
      amountMwk: chargedMwk,
      discountMwk: discount?.discountMwk ?? 0,
      commissionMwk,
      sellerNetMwk,
      sellerUserId: listing.sellerUserId,
    };
  });

  if (!outcome.alreadyPurchased) {
    try {
      const [buyer, seller] = await Promise.all([userContact(buyerUserId), userContact(outcome.sellerUserId)]);
      if (buyer) {
        await sendPurchaseReceipt(buyer, {
          title: outcome.title,
          sellerName: seller?.name ?? "a Find Mabuku seller",
          amountMwk: outcome.amountMwk,
          orderId: outcome.orderId,
          listingId,
        });
      }
      if (seller) {
        await sendSaleNotice(seller, {
          title: outcome.title,
          amountMwk: outcome.amountMwk,
          netMwk: outcome.sellerNetMwk,
          commissionMwk: outcome.commissionMwk,
          listingId,
        });
      }
    } catch (error) {
      warnEmail("purchase receipts", error);
    }
  }

  return {
    orderId: outcome.orderId,
    alreadyPurchased: outcome.alreadyPurchased,
    ...(outcome.alreadyPurchased ? {} : { amountMwk: outcome.amountMwk, discountMwk: outcome.discountMwk }),
  };
}

export async function hasPurchasedListing(userId: number, listingId: number) {
  const db = dbOrThrow(await getDb());
  const [order] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.buyerUserId, userId), eq(orders.listingId, listingId), eq(orders.status, "paid")));
  return Boolean(order);
}

export async function getListingFileAccess(listingId: number, userId: number, isAdmin: boolean) {
  const db = dbOrThrow(await getDb());
  const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, listingId));
  if (!listing || listing.status === "removed") return null;
  if (isAdmin || listing.sellerUserId === userId) return listing;
  const purchased = await hasPurchasedListing(userId, listingId);
  return purchased ? listing : null;
}

async function createPayment(
  userId: number,
  purpose: "wallet_topup" | "subscription" | "support",
  amountMwk: number,
  operator: OperatorKey,
  phone: string,
  plan?: PlanKey,
  note?: string | null,
) {
  const db = dbOrThrow(await getDb());
  const prefix = purpose === "subscription" ? (plan === "developer" ? "FMD" : "FMS") : purpose === "support" ? "FMC" : "FMT";
  const chargeId = newChargeId(prefix, userId || 1);
  await db.insert(payments).values({
    userId,
    purpose,
    plan: plan ?? null,
    amountMwk,
    chargeId,
    operatorRef: operator,
    phone,
    note: note?.trim().slice(0, 320) || null,
    status: "pending",
  });
  return chargeId;
}

async function markPaymentPendingData(chargeId: string, state: ChargeState) {
  const db = dbOrThrow(await getDb());
  if (state.state === "pending") {
    await db.update(payments).set({ providerRef: state.providerRef }).where(eq(payments.chargeId, chargeId));
  }
}

async function finishFailedPayment(chargeId: string, message: string) {
  const db = dbOrThrow(await getDb());
  await db
    .update(payments)
    .set({ status: "failed", failureReason: message.slice(0, 250) })
    .where(and(eq(payments.chargeId, chargeId), eq(payments.status, "pending")));
  await releaseDiscount(chargeId, "subscription").catch(() => undefined);
}

async function extendSubscription(tx: Tx, userId: number, plan: PlanKey, paymentId: number) {
  const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.userId, userId)).for("update");
  const now = new Date();
  const from = sub && sub.currentPeriodEnd.getTime() > now.getTime() ? sub.currentPeriodEnd : now;
  const end = new Date(from.getTime() + SUBSCRIPTION_DAYS * 86_400_000);
  if (sub) {
    await tx.update(subscriptions).set({ currentPeriodEnd: end, lastPaymentId: paymentId, plan }).where(eq(subscriptions.userId, userId));
  } else {
    await tx.insert(subscriptions).values({ userId, currentPeriodEnd: end, lastPaymentId: paymentId, plan });
  }
  return end;
}

export async function settlePayment(chargeId: string, state: ChargeState) {
  const db = dbOrThrow(await getDb());
  const outcome = await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(eq(payments.chargeId, chargeId)).for("update");
    if (!payment) return { settled: false, reason: "unknown-payment" as const };
    if (payment.status === "success") return { settled: false, reason: "already-settled" as const };
    if (state.state === "failed") {
      await tx
        .update(payments)
        .set({ status: "failed", failureReason: state.message.slice(0, 250), providerRef: state.providerRef })
        .where(eq(payments.id, payment.id));
      return { settled: false, reason: "failed" as const };
    }
    if (state.state !== "success") {
      await tx.update(payments).set({ providerRef: state.providerRef }).where(eq(payments.id, payment.id));
      return { settled: false, reason: "pending" as const };
    }

    await tx
      .update(payments)
      .set({ status: "success", providerRef: state.providerRef, failureReason: null })
      .where(eq(payments.id, payment.id));

    if (payment.purpose === "wallet_topup") {
      await creditWallet(tx, payment.userId, payment.amountMwk, "topup", `payment:${payment.id}`, "Wallet top-up");
    } else if (payment.purpose === "subscription") {
      await extendSubscription(tx, payment.userId, payment.plan === "developer" ? "developer" : "plus", payment.id);
    }
    // support donations settle as success with no wallet/subscription side effects
    return { settled: true, purpose: payment.purpose, userId: payment.userId, amountMwk: payment.amountMwk };
  });

  if (!outcome.settled && outcome.reason === "failed") {
    await releaseDiscount(chargeId, "subscription").catch(() => undefined);
  }

  if (outcome.settled) {
    try {
      const [payment] = await db.select().from(payments).where(eq(payments.chargeId, chargeId)).limit(1);
      if (payment) {
        const operator = operatorLabel(payment.operatorRef ?? "mobile money");
        if (payment.purpose === "support") {
          const email = payment.note?.includes("@") ? payment.note.trim() : null;
          const contact = payment.userId > 0 ? await userContact(payment.userId) : email ? { email, name: null } : null;
          if (contact?.email) {
            await sendSupportThanks(contact, { amountMwk: payment.amountMwk, reference: chargeId });
          }
        } else {
          const contact = await userContact(payment.userId);
          if (contact) {
            if (payment.purpose === "wallet_topup") {
              const [wallet] = await db.select().from(wallets).where(eq(wallets.userId, payment.userId)).limit(1);
              await sendTopupReceipt(contact, {
                amountMwk: payment.amountMwk,
                balanceMwk: wallet?.balanceMwk ?? payment.amountMwk,
                reference: chargeId,
                operator,
                phone: payment.phone ?? "your mobile money number",
              });
            } else {
              const status = await getSubscriptionStatus(payment.userId);
              await sendSubscriptionReceipt(contact, {
                amountMwk: payment.amountMwk,
                endsOn: status.currentPeriodEnd ?? new Date(Date.now() + SUBSCRIPTION_DAYS * 86_400_000),
                operator,
                phone: payment.phone ?? "your mobile money number",
                reference: chargeId,
              });
            }
          }
        }
      }
    } catch (error) {
      warnEmail("payment receipt", error);
    }
  }

  return outcome;
}

export async function startSupportDonation(
  user: { id: number; email?: string | null; name?: string | null } | null,
  input: { amountMwk: number; operator: OperatorKey; phone: string; email?: string },
) {
  if (!Number.isInteger(input.amountMwk) || input.amountMwk < MIN_SUPPORT_MWK || input.amountMwk > MAX_SUPPORT_MWK) {
    throw new Error(`Support gifts must be between MK ${MIN_SUPPORT_MWK} and MK ${MAX_SUPPORT_MWK}.`);
  }
  const userId = user?.id ?? 0;
  const email = (input.email ?? user?.email ?? "").trim().toLowerCase().slice(0, 320) || null;
  const chargeId = await createPayment(userId, "support", input.amountMwk, input.operator, input.phone, undefined, email);
  try {
    const state = await initiateMobileMoneyCharge({
      chargeId,
      amountMwk: input.amountMwk,
      operator: input.operator,
      phone: input.phone,
      email: email ?? undefined,
      name: user?.name ?? "Find Mabuku supporter",
    });
    await markPaymentPendingData(chargeId, state);
    if (state.state === "success") await settlePayment(chargeId, state);
    if (state.state === "failed") await finishFailedPayment(chargeId, state.message);
    return { chargeId, state: state.state, message: state.message, amountMwk: input.amountMwk };
  } catch (error) {
    await finishFailedPayment(chargeId, error instanceof Error ? error.message : "The payment could not be started.");
    throw error;
  }
}

export async function checkSupportPayment(chargeId: string) {
  const db = dbOrThrow(await getDb());
  const [payment] = await db.select().from(payments).where(and(eq(payments.chargeId, chargeId), eq(payments.purpose, "support"))).limit(1);
  if (!payment) throw new Error("Support payment not found.");
  if (payment.status !== "pending") {
    return { status: payment.status, message: payment.status === "success" ? "Thank you — your support was received." : payment.failureReason || "Payment failed.", amountMwk: payment.amountMwk };
  }
  const state = await verifyMobileMoneyCharge(chargeId);
  if (state.state !== "pending") await settlePayment(chargeId, state);
  return {
    status: state.state === "success" ? "success" : state.state === "failed" ? "failed" : "pending",
    message: state.message,
    amountMwk: payment.amountMwk,
  };
}

export async function startWalletTopup(user: { id: number; email?: string | null; name?: string | null }, input: { amountMwk: number; operator: OperatorKey; phone: string }) {
  if (!Number.isInteger(input.amountMwk) || input.amountMwk < MIN_TOPUP_MWK || input.amountMwk > MAX_TOPUP_MWK) {
    throw new Error(`Top-ups must be between MK ${MIN_TOPUP_MWK} and MK ${MAX_TOPUP_MWK}.`);
  }
  const chargeId = await createPayment(user.id, "wallet_topup", input.amountMwk, input.operator, input.phone);
  try {
    const state = await initiateMobileMoneyCharge({
      chargeId,
      amountMwk: input.amountMwk,
      operator: input.operator,
      phone: input.phone,
      email: user.email,
      name: user.name,
    });
    await markPaymentPendingData(chargeId, state);
    if (state.state === "success") await settlePayment(chargeId, state);
    if (state.state === "failed") await finishFailedPayment(chargeId, state.message);
    return { chargeId, state: state.state, message: state.message, amountMwk: input.amountMwk };
  } catch (error) {
    await finishFailedPayment(chargeId, error instanceof Error ? error.message : "The payment could not be started.");
    throw error;
  }
}

export async function startSubscription(user: { id: number; email?: string | null; name?: string | null }, input: { operator: OperatorKey; phone: string; plan?: PlanKey; code?: string }) {
  const plan: PlanKey = input.plan === "developer" ? "developer" : "plus";
  const prices = await getPlanPrices();
  const listPrice = prices[plan];
  const code = input.code?.trim() ?? "";

  if (!code) {
    const chargeId = await createPayment(user.id, "subscription", listPrice, input.operator, input.phone, plan);
    try {
      const state = await initiateMobileMoneyCharge({
        chargeId,
        amountMwk: listPrice,
        operator: input.operator,
        phone: input.phone,
        email: user.email,
        name: user.name,
      });
      await markPaymentPendingData(chargeId, state);
      if (state.state === "success") await settlePayment(chargeId, state);
      if (state.state === "failed") await finishFailedPayment(chargeId, state.message);
      return { chargeId, state: state.state, message: state.message, amountMwk: listPrice, discountMwk: 0, plan };
    } catch (error) {
      await finishFailedPayment(chargeId, error instanceof Error ? error.message : "The payment could not be started.");
      throw error;
    }
  }

  await quoteDiscount({ code, userId: user.id, purpose: "subscription", amountMwk: listPrice });
  const db = dbOrThrow(await getDb());
  const chargeId = newChargeId(plan === "developer" ? "FMD" : "FMS", user.id);
  const prepared = await db.transaction(async (tx) => {
    const reserved = await reserveDiscount(tx, { code, userId: user.id, purpose: "subscription", amountMwk: listPrice, reference: chargeId });
    const [result] = await tx.insert(payments).values({
      userId: user.id,
      purpose: "subscription",
      plan,
      amountMwk: reserved.finalMwk,
      discountCodeId: reserved.codeId,
      discountMwk: reserved.discountMwk,
      chargeId,
      operatorRef: input.operator,
      phone: input.phone,
      status: reserved.finalMwk === 0 ? "success" : "pending",
    });
    let endsOn: Date | null = null;
    if (reserved.finalMwk === 0) {
      endsOn = await extendSubscription(tx, user.id, plan, Number(result.insertId));
    }
    return { reserved, endsOn };
  });

  if (prepared.reserved.finalMwk === 0) {
    try {
      const contact = user.email ? { email: user.email, name: user.name } : await userContact(user.id);
      if (contact) {
        await sendSubscriptionReceipt(contact, {
          amountMwk: 0,
          endsOn: prepared.endsOn ?? new Date(Date.now() + SUBSCRIPTION_DAYS * 86_400_000),
          operator: "Discount code",
          phone: input.phone,
          reference: chargeId,
        });
      }
    } catch (error) {
      warnEmail("discount subscription receipt", error);
    }
    return {
      chargeId,
      state: "success" as const,
      message: `${prepared.reserved.label} applied — your plan is active.`,
      amountMwk: 0,
      discountMwk: prepared.reserved.discountMwk,
      plan,
    };
  }

  try {
    const state = await initiateMobileMoneyCharge({
      chargeId,
      amountMwk: prepared.reserved.finalMwk,
      operator: input.operator,
      phone: input.phone,
      email: user.email,
      name: user.name,
    });
    await markPaymentPendingData(chargeId, state);
    if (state.state === "success") await settlePayment(chargeId, state);
    if (state.state === "failed") await finishFailedPayment(chargeId, state.message);
    return { chargeId, state: state.state, message: state.message, amountMwk: prepared.reserved.finalMwk, discountMwk: prepared.reserved.discountMwk, plan };
  } catch (error) {
    await finishFailedPayment(chargeId, error instanceof Error ? error.message : "The payment could not be started.");
    throw error;
  }
}

export async function checkPayment(chargeId: string, userId: number) {
  const db = dbOrThrow(await getDb());
  const [payment] = await db.select().from(payments).where(eq(payments.chargeId, chargeId));
  if (!payment || payment.userId !== userId) throw new Error("Payment not found.");
  if (payment.status === "success" || payment.status === "failed") {
    return { status: payment.status, message: payment.status === "success" ? "Payment received." : payment.failureReason ?? "Payment failed." };
  }
  const state = await verifyMobileMoneyCharge(chargeId);
  await markPaymentPendingData(chargeId, state);
  if (state.state !== "pending") await settlePayment(chargeId, state);
  return { status: state.state, message: state.message };
}

export async function handleWebhookCharge(chargeId: string) {
  const state = await verifyMobileMoneyCharge(chargeId);
  return settlePayment(chargeId, state);
}

export async function requestWithdrawal(user: { id: number; email?: string | null; name?: string | null }, input: { amountMwk: number; operator: OperatorKey; phone: string }) {
  if (!Number.isInteger(input.amountMwk) || input.amountMwk < MIN_WITHDRAWAL_MWK) {
    throw new Error(`Withdrawals must be at least MK ${MIN_WITHDRAWAL_MWK}.`);
  }
  const db = dbOrThrow(await getDb());
  const result = await db.transaction(async (tx) => {
    await debitWallet(tx, user.id, input.amountMwk, "withdrawal", null, "Withdrawal request");
    const [inserted] = await tx.insert(withdrawals).values({
      userId: user.id,
      amountMwk: input.amountMwk,
      operatorRef: input.operator,
      phone: input.phone,
      status: "requested",
    });
    return { id: Number(inserted.insertId), status: "requested" as const, amountMwk: input.amountMwk };
  });
  try {
    const contact = user.email ? { email: user.email, name: user.name } : await userContact(user.id);
    if (contact) {
      await sendWithdrawalRequested(contact, { amountMwk: input.amountMwk, operator: operatorLabel(input.operator), phone: input.phone });
    }
  } catch (error) {
    warnEmail("withdrawal requested", error);
  }
  return result;
}

export async function listMyWithdrawals(userId: number) {
  const db = dbOrThrow(await getDb());
  return db.select().from(withdrawals).where(eq(withdrawals.userId, userId)).orderBy(desc(withdrawals.createdAt)).limit(30);
}

/** Moves a withdrawal out of "requested" only if it is still there. Returns false if another request got it first. */
async function claimWithdrawal(
  db: Pick<Tx, "update">,
  withdrawalId: number,
  values: { status: "processing" | "rejected"; processedBy: number; note?: string },
) {
  const [result] = await db
    .update(withdrawals)
    .set(values)
    .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.status, "requested")));
  return Number((result as { affectedRows?: number } | undefined)?.affectedRows ?? 0) === 1;
}

export async function approveWithdrawal(withdrawalId: number, adminId: number) {
  const db = dbOrThrow(await getDb());
  const [withdrawal] = await db.select().from(withdrawals).where(eq(withdrawals.id, withdrawalId));
  if (!withdrawal) throw new Error("Withdrawal not found.");
  if (withdrawal.status !== "requested") throw new Error("This withdrawal has already been handled.");
  const [user] = await db.select().from(users).where(eq(users.id, withdrawal.userId));

  // Claim the withdrawal atomically: only the request that moves it out of
  // "requested" may pay it, so two admins clicking at once cannot pay twice.
  if (!(await claimWithdrawal(db, withdrawalId, { status: "processing", processedBy: adminId }))) {
    throw new Error("This withdrawal has already been handled.");
  }

  const chargeId = newChargeId("FMW", withdrawal.userId);
  try {
    const state = await initiateMobileMoneyPayout({
      chargeId,
      amountMwk: withdrawal.amountMwk,
      operator: withdrawal.operatorRef as OperatorKey,
      phone: withdrawal.phone,
      email: user?.email,
      name: user?.name,
    });
    if (state.state === "success") {
      await db
        .update(withdrawals)
        .set({ status: "paid", chargeId, providerRef: state.providerRef, note: state.message.slice(0, 250) })
        .where(eq(withdrawals.id, withdrawalId));
      if (user?.email) {
        await sendWithdrawalUpdate({ email: user.email, name: user.name }, {
          amountMwk: withdrawal.amountMwk,
          operator: operatorLabel(withdrawal.operatorRef),
          phone: withdrawal.phone,
          status: "paid",
        }).catch((error) => warnEmail("withdrawal paid", error));
      }
      return { status: "paid" as const, message: state.message };
    }
    if (state.state === "pending") {
      await db
        .update(withdrawals)
        .set({ status: "processing", chargeId, providerRef: state.providerRef, note: state.message.slice(0, 250) })
        .where(eq(withdrawals.id, withdrawalId));
      if (user?.email) {
        await sendWithdrawalUpdate({ email: user.email, name: user.name }, {
          amountMwk: withdrawal.amountMwk,
          operator: operatorLabel(withdrawal.operatorRef),
          phone: withdrawal.phone,
          status: "processing",
        }).catch((error) => warnEmail("withdrawal processing", error));
      }
      return { status: "processing" as const, message: state.message };
    }
    throw new Error(state.message || "The payout was rejected.");
  } catch (error) {
    await db.transaction(async (tx) => {
      await creditWallet(tx, withdrawal.userId, withdrawal.amountMwk, "withdrawal_refund", `withdrawal:${withdrawalId}`, "Withdrawal refund");
      await tx
        .update(withdrawals)
        .set({ status: "failed", note: (error instanceof Error ? error.message : "Payout failed").slice(0, 250) })
        .where(eq(withdrawals.id, withdrawalId));
    });
    if (user?.email) {
      await sendWithdrawalFailed({ email: user.email, name: user.name }, {
        amountMwk: withdrawal.amountMwk,
        reason: error instanceof Error ? error.message : null,
      }).catch((mailError) => warnEmail("withdrawal failed", mailError));
    }
    throw error;
  }
}

export async function rejectWithdrawal(withdrawalId: number, adminId: number, note?: string) {
  const db = dbOrThrow(await getDb());
  const [withdrawal] = await db.select().from(withdrawals).where(eq(withdrawals.id, withdrawalId));
  if (!withdrawal) throw new Error("Withdrawal not found.");
  if (withdrawal.status !== "requested") throw new Error("This withdrawal has already been handled.");
  await db.transaction(async (tx) => {
    // Same atomic claim as approval, so a reject racing an approve cannot both
    // refund the wallet and pay out.
    const claimed = await claimWithdrawal(tx, withdrawalId, { status: "rejected", processedBy: adminId, note: note?.slice(0, 250) ?? "Rejected by admin" });
    if (!claimed) throw new Error("This withdrawal has already been handled.");
    await creditWallet(tx, withdrawal.userId, withdrawal.amountMwk, "withdrawal_refund", `withdrawal:${withdrawalId}`, "Withdrawal rejected");
  });
  const contact = await userContact(withdrawal.userId);
  if (contact) {
    await sendWithdrawalRejected(contact, { amountMwk: withdrawal.amountMwk, reason: note ?? null }).catch((error) => warnEmail("withdrawal rejected", error));
  }
  return { status: "rejected" as const };
}

/** Ask PayChangu again for recent pending support gifts so approved prompts
 * show up as success in the admin totals instead of sitting on "pending". */
async function reconcilePendingSupportPayments() {
  const db = dbOrThrow(await getDb());
  const pending = await db
    .select({ chargeId: payments.chargeId })
    .from(payments)
    .where(and(eq(payments.purpose, "support"), eq(payments.status, "pending")))
    .orderBy(desc(payments.createdAt))
    .limit(20);
  await Promise.allSettled(
    pending.map(async (row) => {
      try {
        const state = await verifyMobileMoneyCharge(row.chargeId);
        if (state.state !== "pending") await settlePayment(row.chargeId, state);
      } catch {
        // Leave the row pending; the next refresh will try again.
      }
    }),
  );
}

export async function adminMoneyOverview() {
  const db = dbOrThrow(await getDb());
  await reconcilePendingSupportPayments();

  const [sales] = await db
    .select({
      gross: sql<number>`coalesce(sum(${orders.amountMwk}), 0)`,
      commission: sql<number>`coalesce(sum(${orders.commissionMwk}), 0)`,
      sellerNet: sql<number>`coalesce(sum(${orders.sellerNetMwk}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(orders)
    .where(eq(orders.status, "paid"));
  const [subs] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.purpose, "subscription"), eq(payments.status, "success")));
  const [topups] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.purpose, "wallet_topup"), eq(payments.status, "success")));
  const [supportSuccess] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.purpose, "support"), eq(payments.status, "success")));
  const [supportPending] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.purpose, "support"), eq(payments.status, "pending")));
  const [paidOut] = await db
    .select({ total: sql<number>`coalesce(sum(${withdrawals.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(withdrawals)
    .where(eq(withdrawals.status, "paid"));
  const [pendingOut] = await db
    .select({ total: sql<number>`coalesce(sum(${withdrawals.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(withdrawals)
    .where(inArray(withdrawals.status, ["requested", "processing"]));
  const [liability] = await db.select({ total: sql<number>`coalesce(sum(${wallets.balanceMwk}), 0)`, count: sql<number>`count(*)` }).from(wallets);
  const [activeSubs] = await db
    .select({ count: sql<number>`count(*)` })
    .from(subscriptions)
    .where(sql`${subscriptions.currentPeriodEnd} > NOW()`);
  const subscriptionPlans = await db
    .select({ plan: payments.plan, total: sql<number>`coalesce(sum(${payments.amountMwk}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.purpose, "subscription"), eq(payments.status, "success")))
    .groupBy(payments.plan);
  const [discountsGiven] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.discountMwk}), 0)` })
    .from(payments)
    .where(and(eq(payments.purpose, "subscription"), eq(payments.status, "success")));

  const recentOrders = await db
    .select({
      id: orders.id,
      createdAt: orders.createdAt,
      amountMwk: orders.amountMwk,
      commissionMwk: orders.commissionMwk,
      sellerNetMwk: orders.sellerNetMwk,
      title: marketplaceListings.title,
      buyerName: users.name,
    })
    .from(orders)
    .leftJoin(marketplaceListings, eq(marketplaceListings.id, orders.listingId))
    .leftJoin(users, eq(users.id, orders.buyerUserId))
    .orderBy(desc(orders.createdAt))
    .limit(20);
  const recentPayments = await db
    .select({
      id: payments.id,
      purpose: payments.purpose,
      amountMwk: payments.amountMwk,
      status: payments.status,
      createdAt: payments.createdAt,
      name: users.name,
      note: payments.note,
      phone: payments.phone,
      failureReason: payments.failureReason,
    })
    .from(payments)
    .leftJoin(users, eq(users.id, payments.userId))
    .orderBy(desc(payments.createdAt))
    .limit(30);
  const recentWithdrawals = await db
    .select({ id: withdrawals.id, amountMwk: withdrawals.amountMwk, status: withdrawals.status, phone: withdrawals.phone, operator: withdrawals.operatorRef, createdAt: withdrawals.createdAt, name: users.name })
    .from(withdrawals)
    .leftJoin(users, eq(users.id, withdrawals.userId))
    .orderBy(desc(withdrawals.createdAt))
    .limit(30);

  return {
    marketplace: {
      grossMwk: Number(sales?.gross ?? 0),
      commissionMwk: Number(sales?.commission ?? 0),
      sellerNetMwk: Number(sales?.sellerNet ?? 0),
      orderCount: Number(sales?.count ?? 0),
    },
    subscriptions: { revenueMwk: Number(subs?.total ?? 0), count: Number(subs?.count ?? 0), active: Number(activeSubs?.count ?? 0), discountsMwk: Number(discountsGiven?.total ?? 0) },
    subscriptionPlans: subscriptionPlans.map((row) => ({ plan: row.plan ?? "plus", revenueMwk: Number(row.total), count: Number(row.count) })),
    topups: { totalMwk: Number(topups?.total ?? 0), count: Number(topups?.count ?? 0) },
    support: {
      totalMwk: Number(supportSuccess?.total ?? 0),
      count: Number(supportSuccess?.count ?? 0),
      pendingMwk: Number(supportPending?.total ?? 0),
      pendingCount: Number(supportPending?.count ?? 0),
    },
    withdrawals: { paidMwk: Number(paidOut?.total ?? 0), paidCount: Number(paidOut?.count ?? 0), pendingMwk: Number(pendingOut?.total ?? 0), pendingCount: Number(pendingOut?.count ?? 0) },
    walletLiability: { totalMwk: Number(liability?.total ?? 0), accounts: Number(liability?.count ?? 0) },
    recentOrders,
    recentPayments,
    recentWithdrawals,
    operators: Object.entries(MOMO_OPERATORS).map(([key, value]) => ({ key, label: value.label })),
  };
}

export async function adminRemoveListing(listingId: number, adminId: number) {
  const db = dbOrThrow(await getDb());
  const [listing] = await db.select().from(marketplaceListings).where(eq(marketplaceListings.id, listingId));
  if (!listing) throw new Error("Listing not found.");
  await db.update(marketplaceListings).set({ status: "removed" }).where(eq(marketplaceListings.id, listingId));
  const seller = await userContact(listing.sellerUserId);
  if (seller) {
    await sendListingRemoved(seller, { title: listing.title }).catch((error) => warnEmail("listing removed", error));
  }
  console.log(`[marketplace] admin ${adminId} removed listing ${listingId}`);
  return { ok: true };
}

export async function adminListAllListings() {
  const db = dbOrThrow(await getDb());
  return db
    .select({ listing: marketplaceListings, sellerName: users.name })
    .from(marketplaceListings)
    .leftJoin(users, eq(users.id, marketplaceListings.sellerUserId))
    .orderBy(desc(marketplaceListings.createdAt))
    .limit(100);
}

export function operatorLabel(operator: string) {
  return MOMO_OPERATORS[operator as OperatorKey]?.label ?? operator;
}
