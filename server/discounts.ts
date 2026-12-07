import { and, desc, eq, sql } from "drizzle-orm";
import { discountCodes, discountRedemptions, users } from "../drizzle/schema.js";
import { getDb } from "./db.js";

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Queryable = Db | Tx;

export type DiscountPurpose = "subscription" | "marketplace";

export type DiscountQuote = {
  codeId: number;
  code: string;
  label: string;
  amountMwk: number;
  discountMwk: number;
  finalMwk: number;
};

export type DiscountCodeInput = {
  code: string;
  kind: "percent" | "fixed";
  value: number;
  appliesTo: "subscription" | "marketplace" | "all";
  minSpendMwk?: number;
  maxUses?: number | null;
  maxUsesPerUser?: number;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  note?: string | null;
};

function dbOrThrow(db: Db | null): Db {
  if (!db) throw new Error("The database is not available right now.");
  return db;
}

export function normalizeDiscountCode(raw: string) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
}

function discountAmountFor(code: { kind: "percent" | "fixed"; value: number }, amountMwk: number) {
  const raw = code.kind === "percent" ? Math.floor((amountMwk * code.value) / 100) : code.value;
  return Math.max(0, Math.min(amountMwk, Math.round(raw)));
}

// Pure helper shared by quoting and reservation so both always agree.
export function applyDiscount(code: { kind: "percent" | "fixed"; value: number }, amountMwk: number) {
  const amount = Math.max(0, Math.round(amountMwk));
  const discountMwk = discountAmountFor(code, amount);
  return { amountMwk: amount, discountMwk, finalMwk: amount - discountMwk };
}

function labelFor(code: { kind: "percent" | "fixed"; value: number }) {
  return code.kind === "percent" ? `${code.value}% off` : `MK ${code.value.toLocaleString()} off`;
}

async function findCode(db: Queryable, normalized: string, lock = false) {
  const query = db.select().from(discountCodes).where(eq(discountCodes.code, normalized));
  const rows = lock ? await query.for("update") : await query;
  return rows[0] ?? null;
}

async function validateAgainstUsage(db: Queryable, code: typeof discountCodes.$inferSelect, userId: number) {
  const now = Date.now();
  if (!code.active) throw new Error("That code is no longer active.");
  if (code.startsAt && code.startsAt.getTime() > now) throw new Error("That code is not active yet.");
  if (code.expiresAt && code.expiresAt.getTime() < now) throw new Error("That code has expired.");
  if (code.maxUses !== null && code.usedCount >= code.maxUses) throw new Error("That code has been fully used.");
  if (code.maxUsesPerUser > 0) {
    const [mine] = await db
      .select({ count: sql<number>`count(*)` })
      .from(discountRedemptions)
      .where(and(eq(discountRedemptions.codeId, code.id), eq(discountRedemptions.userId, userId)));
    if (Number(mine?.count ?? 0) >= code.maxUsesPerUser) throw new Error("You have already used that code.");
  }
}

function assertPurpose(code: { appliesTo: string }, purpose: DiscountPurpose) {
  if (code.appliesTo !== "all" && code.appliesTo !== purpose) {
    throw new Error(purpose === "subscription" ? "That code only works in the shop." : "That code only works on subscriptions.");
  }
}

export async function quoteDiscount(input: { code: string; userId: number; purpose: DiscountPurpose; amountMwk: number }): Promise<DiscountQuote | null> {
  const normalized = normalizeDiscountCode(input.code);
  if (!normalized) return null;
  const db = dbOrThrow(await getDb());
  const code = await findCode(db, normalized);
  if (!code) throw new Error("That discount code was not found.");
  assertPurpose(code, input.purpose);
  await validateAgainstUsage(db, code, input.userId);
  const { amountMwk, discountMwk, finalMwk } = applyDiscount(code, input.amountMwk);
  if (amountMwk < code.minSpendMwk) {
    throw new Error(`That code needs an order of at least MK ${code.minSpendMwk.toLocaleString()}.`);
  }
  if (discountMwk <= 0) throw new Error("That code would not reduce this price.");
  return {
    codeId: code.id,
    code: code.code,
    label: labelFor(code),
    amountMwk,
    discountMwk,
    finalMwk,
  };
}

export async function reserveDiscount(tx: Tx, input: { code: string; userId: number; purpose: DiscountPurpose; amountMwk: number; reference: string }): Promise<DiscountQuote> {
  const normalized = normalizeDiscountCode(input.code);
  if (!normalized) throw new Error("Enter a discount code.");
  const code = await findCode(tx, normalized, true);
  if (!code) throw new Error("That discount code was not found.");
  assertPurpose(code, input.purpose);
  await validateAgainstUsage(tx, code, input.userId);
  const { amountMwk, discountMwk, finalMwk } = applyDiscount(code, input.amountMwk);
  if (amountMwk < code.minSpendMwk) {
    throw new Error(`That code needs an order of at least MK ${code.minSpendMwk.toLocaleString()}.`);
  }
  if (discountMwk <= 0) throw new Error("That code would not reduce this price.");
  await tx.update(discountCodes).set({ usedCount: sql`${discountCodes.usedCount} + 1` }).where(eq(discountCodes.id, code.id));
  await tx.insert(discountRedemptions).values({
    codeId: code.id,
    userId: input.userId,
    purpose: input.purpose,
    reference: input.reference.slice(0, 128),
    amountOffMwk: discountMwk,
  });
  return {
    codeId: code.id,
    code: code.code,
    label: labelFor(code),
    amountMwk,
    discountMwk,
    finalMwk: amountMwk - discountMwk,
  };
}

export async function releaseDiscount(reference: string, purpose: DiscountPurpose) {
  const db = dbOrThrow(await getDb());
  await db.transaction(async (tx) => {
    const [redemption] = await tx
      .select()
      .from(discountRedemptions)
      .where(and(eq(discountRedemptions.reference, reference.slice(0, 128)), eq(discountRedemptions.purpose, purpose)))
      .for("update");
    if (!redemption) return;
    await tx.delete(discountRedemptions).where(eq(discountRedemptions.id, redemption.id));
    await tx
      .update(discountCodes)
      .set({ usedCount: sql`greatest(${discountCodes.usedCount} - 1, 0)` })
      .where(eq(discountCodes.id, redemption.codeId));
  });
}

export async function listDiscountCodes() {
  const db = dbOrThrow(await getDb());
  return db.select().from(discountCodes).orderBy(desc(discountCodes.createdAt)).limit(200);
}

export async function listRecentRedemptions(limit = 30) {
  const db = dbOrThrow(await getDb());
  return db
    .select({
      id: discountRedemptions.id,
      code: discountCodes.code,
      kind: discountCodes.kind,
      value: discountCodes.value,
      purpose: discountRedemptions.purpose,
      amountOffMwk: discountRedemptions.amountOffMwk,
      reference: discountRedemptions.reference,
      createdAt: discountRedemptions.createdAt,
      userName: users.name,
      userEmail: users.email,
    })
    .from(discountRedemptions)
    .leftJoin(discountCodes, eq(discountCodes.id, discountRedemptions.codeId))
    .leftJoin(users, eq(users.id, discountRedemptions.userId))
    .orderBy(desc(discountRedemptions.createdAt))
    .limit(Math.min(200, Math.max(1, limit)));
}

function normalizeInput(input: DiscountCodeInput) {
  const code = normalizeDiscountCode(input.code);
  if (code.length < 3) throw new Error("Codes need at least 3 letters or numbers.");
  if (input.kind === "percent" && (input.value < 1 || input.value > 100)) throw new Error("Percent discounts must be between 1 and 100.");
  if (input.kind === "fixed" && (input.value < 100 || input.value > 1_000_000)) throw new Error("Fixed discounts must be between MK 100 and MK 1,000,000.");
  const minSpendMwk = Math.max(0, Math.min(1_000_000, Math.round(input.minSpendMwk ?? 0)));
  const maxUses = input.maxUses === null || input.maxUses === undefined ? null : Math.max(1, Math.min(100_000, Math.round(input.maxUses)));
  const maxUsesPerUser = Math.max(1, Math.min(100, Math.round(input.maxUsesPerUser ?? 1)));
  const startsAt = input.startsAt ?? null;
  const expiresAt = input.expiresAt ?? null;
  if (startsAt && expiresAt && startsAt.getTime() >= expiresAt.getTime()) throw new Error("The end date must be after the start date.");
  return {
    code,
    kind: input.kind,
    value: Math.round(input.value),
    appliesTo: input.appliesTo,
    minSpendMwk,
    maxUses,
    maxUsesPerUser,
    startsAt,
    expiresAt,
    note: input.note?.trim().slice(0, 255) || null,
  };
}

export async function createDiscountCode(input: DiscountCodeInput, adminId: number) {
  const db = dbOrThrow(await getDb());
  const values = normalizeInput(input);
  const [existing] = await db.select({ id: discountCodes.id }).from(discountCodes).where(eq(discountCodes.code, values.code));
  if (existing) throw new Error("A code with that name already exists.");
  const [result] = await db.insert(discountCodes).values({ ...values, active: true, createdBy: adminId });
  return { id: Number(result.insertId) };
}

export async function updateDiscountCode(id: number, input: DiscountCodeInput) {
  const db = dbOrThrow(await getDb());
  const values = normalizeInput(input);
  const [existing] = await db.select({ id: discountCodes.id }).from(discountCodes).where(eq(discountCodes.code, values.code));
  if (existing && existing.id !== id) throw new Error("Another code already uses that name.");
  await db.update(discountCodes).set(values).where(eq(discountCodes.id, id));
  return { id };
}

export async function setDiscountActive(id: number, active: boolean) {
  const db = dbOrThrow(await getDb());
  await db.update(discountCodes).set({ active }).where(eq(discountCodes.id, id));
  return { id, active };
}

export async function removeDiscountCode(id: number) {
  const db = dbOrThrow(await getDb());
  const [row] = await db.select({ usedCount: discountCodes.usedCount }).from(discountCodes).where(eq(discountCodes.id, id));
  if (!row) return { id };
  if (row.usedCount > 0) throw new Error("This code has redemptions, so switch it off instead of deleting it.");
  await db.delete(discountCodes).where(eq(discountCodes.id, id));
  return { id };
}
