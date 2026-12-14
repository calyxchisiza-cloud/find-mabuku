import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const DEFAULT_BASE = "https://api.paychangu.com";

export const MOMO_OPERATORS = {
  airtel: { refId: "20be6c20-adeb-4b5b-a7ba-0769820df4fb", label: "Airtel Money" },
  tnm: { refId: "27494cb5-ba9e-437f-a114-4e7a7686bcca", label: "TNM Mpamba" },
  chango: { refId: "550c35a2-86aa-4590-9931-8f23e664cee9", label: "Changu Wallet" },
} as const;

export type OperatorKey = keyof typeof MOMO_OPERATORS;

export function isOperatorKey(value: string): value is OperatorKey {
  return Object.prototype.hasOwnProperty.call(MOMO_OPERATORS, value);
}

function baseUrl() {
  return (process.env.PAYCHANGU_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "");
}

function secretKey() {
  const key = process.env.PAYCHANGU_SECRET_KEY;
  if (!key) throw new Error("Payments are not configured yet. Ask the owner to add the PayChangu keys.");
  return key;
}

async function paychanguRequest(path: string, init: RequestInit) {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${secretKey()}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const raw = body?.message ?? body?.error ?? body?.data ?? null;
    const message =
      typeof raw === "string"
        ? raw
        : raw && typeof raw === "object"
          ? JSON.stringify(raw)
          : `PayChangu returned ${response.status}. Please try again.`;
    throw new Error(message.slice(0, 400));
  }
  return body;
}

/** Returns the 9-digit local Malawi mobile (e.g. 991234567). PayChangu's
 * mobile-money initialize endpoint expects nine digits, not 265… */
export function normalizePhone(raw: string) {
  const digits = raw.replace(/[^\d]/g, "").replace(/^265/, "");
  const local = digits.replace(/^0+/, "");
  if (!/^[89]\d{8}$/.test(local)) throw new Error("Enter a valid Malawi mobile number, for example 0991234567.");
  return local;
}

/** Legacy 265… form kept for display / receipts if needed. */
export function normalizePhoneInternational(raw: string) {
  return `265${normalizePhone(raw)}`;
}

export type ChargeStatus = "pending" | "success" | "failed";

export type ChargeState = {
  state: ChargeStatus;
  message: string;
  providerRef: string | null;
  raw: unknown;
};

function readStatus(body: any): ChargeState {
  const data = body?.data ?? {};
  const rawStatus = String(data?.status ?? body?.status ?? "").toLowerCase();
  const providerRef = data?.trans_id != null ? String(data.trans_id) : data?.ref_id != null ? String(data.ref_id) : null;
  const message = body?.message ? String(body.message) : "";
  if (["success", "successful", "completed", "paid"].includes(rawStatus)) {
    return { state: "success", message: message || "Payment received.", providerRef, raw: body };
  }
  if (["failed", "cancelled", "canceled", "expired", "declined"].includes(rawStatus)) {
    return { state: "failed", message: message || "The payment was not completed.", providerRef, raw: body };
  }
  return { state: "pending", message: message || "Waiting for the payment to be approved.", providerRef, raw: body };
}

export async function initiateMobileMoneyCharge(input: {
  chargeId: string;
  amountMwk: number;
  operator: OperatorKey;
  phone: string;
  email?: string | null;
  name?: string | null;
}) {
  const [firstName, ...rest] = (input.name ?? "").trim().split(/\s+/);
  const body = await paychanguRequest("/mobile-money/payments/initialize", {
    method: "POST",
    body: JSON.stringify({
      mobile: normalizePhone(input.phone),
      mobile_money_operator_ref_id: MOMO_OPERATORS[input.operator].refId,
      amount: String(Math.round(input.amountMwk)),
      charge_id: input.chargeId,
      ...(input.email ? { email: input.email } : {}),
      ...(firstName ? { first_name: firstName } : {}),
      ...(rest.length ? { last_name: rest.join(" ") } : {}),
    }),
  });
  return readStatus(body);
}

export async function verifyMobileMoneyCharge(chargeId: string) {
  const body = await paychanguRequest(`/mobile-money/payments/${encodeURIComponent(chargeId)}/verify`, {
    method: "GET",
  });
  return readStatus(body);
}

export async function initiateMobileMoneyPayout(input: {
  chargeId: string;
  amountMwk: number;
  operator: OperatorKey;
  phone: string;
  email?: string | null;
  name?: string | null;
}) {
  const [firstName, ...rest] = (input.name ?? "").trim().split(/\s+/);
  const body = await paychanguRequest("/mobile-money/payouts/initialize", {
    method: "POST",
    body: JSON.stringify({
      mobile: normalizePhone(input.phone),
      mobile_money_operator_ref_id: MOMO_OPERATORS[input.operator].refId,
      amount: String(Math.round(input.amountMwk)),
      charge_id: input.chargeId,
      ...(input.email ? { email: input.email } : {}),
      ...(firstName ? { first_name: firstName } : {}),
      ...(rest.length ? { last_name: rest.join(" ") } : {}),
    }),
  });
  return readStatus(body);
}

export function verifyWebhookSignature(rawBody: Buffer, signature: string | undefined) {
  const secret = process.env.PAYCHANGU_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const given = signature.trim().toLowerCase();
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(given, "utf8"));
  } catch {
    return false;
  }
}

export function newChargeId(prefix: string, userId: number) {
  return `${prefix}-${userId}-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`.slice(0, 64);
}
