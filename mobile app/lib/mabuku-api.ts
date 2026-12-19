import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import * as Auth from "@/lib/_core/auth";
import { getApiBaseUrl } from "@/constants/oauth";
import {
  categoryForResourceType,
  MABUKU_BASE_URL,
  type CatalogItem,
  type CatalogItemType,
} from "@/constants/mabuku";
import { getOfflineEntry, getOfflineItems, offlineSupported, removeOffline, saveOffline } from "@/lib/offline-library";

const DEVICE_SHELF_KEY = "mabuku.device-shelf.v1";
const DEVICE_ID_KEY = "mabuku.device-id.v1";

const DEVICE_ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

let cachedDeviceId = "";

function randomDeviceId() {
  const bytes = new Uint8Array(16);
  const cryptoObject = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoObject?.getRandomValues) {
    cryptoObject.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// A stable random identifier stored on the phone. The server uses it to group
// this phone's visits and activity in the admin device list; it is not a login.
export function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return Promise.resolve(cachedDeviceId);
  return AsyncStorage.getItem(DEVICE_ID_KEY)
    .then((stored) => {
      if (stored && DEVICE_ID_PATTERN.test(stored)) {
        cachedDeviceId = stored;
        return stored;
      }
      const fresh = randomDeviceId();
      cachedDeviceId = fresh;
      return AsyncStorage.setItem(DEVICE_ID_KEY, fresh).then(() => fresh).catch(() => fresh);
    })
    .catch(() => {
      if (!cachedDeviceId) cachedDeviceId = randomDeviceId();
      return cachedDeviceId;
    });
}

function androidConstants() {
  return (Platform.constants ?? {}) as { Model?: string; Brand?: string; Manufacturer?: string; Release?: string };
}

function deviceModel() {
  const model = (androidConstants().Model ?? "").trim();
  if (!model || /^(unknown|generic|unknown model)$/i.test(model)) return "";
  const brand = (androidConstants().Manufacturer ?? androidConstants().Brand ?? "").trim();
  const cleanBrand = brand ? brand.charAt(0).toUpperCase() + brand.slice(1).toLowerCase() : "";
  if (cleanBrand && !new RegExp(cleanBrand.replace(/[^a-zA-Z0-9]/g, ""), "i").test(model)) {
    return `${cleanBrand} ${model}`;
  }
  return model;
}

// The app's requests are not browser requests, so it describes itself. The
// server parses this into OS/model/type and never trusts a client label.
function appUserAgent() {
  if (Platform.OS === "web") return "";
  const model = deviceModel();
  const release = Platform.OS === "android"
    ? androidConstants().Release ?? String(Platform.Version ?? "")
    : String(Platform.Version ?? "");
  const platform = Platform.OS === "android" ? `Linux; Android ${release}` : `iPhone; CPU iPhone OS ${release.replace(/\./g, "_")} like Mac OS X`;
  return `FindMabukuApp/1.0 (${platform}${model ? `; ${model}` : ""}) AppleWebKit/537.36 (KHTML, like Gecko) Mobile`;
}

async function trackingHeaders() {
  const deviceId = await getDeviceId();
  const headers: Record<string, string> = { "x-device-id": deviceId };
  const model = deviceModel();
  if (model) headers["sec-ch-ua-model"] = `"${model}"`;
  const userAgent = appUserAgent();
  if (userAgent) headers["user-agent"] = userAgent;
  return headers;
}

// Warm the cache on import so reader/download URLs can include the id right away.
void getDeviceId();


function apiOrigin() {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
      return `${window.location.protocol}//${window.location.hostname}:3000`;
    }
    return getApiBaseUrl() || MABUKU_BASE_URL;
  }
  return MABUKU_BASE_URL;
}

function unwrap<T>(body: any): T {
  if (body?.error) {
    const message = body.error?.json?.message ?? body.error?.message ?? "Mabuku request failed";
    throw new Error(message);
  }
  return (body?.result?.data?.json ?? body?.result?.data ?? body) as T;
}

async function trpc<T>(procedure: string, method: "GET" | "POST", input?: unknown) {
  const url = `${apiOrigin()}/api/${Platform.OS === "web" ? "mabuku/" : ""}trpc/${procedure}${
    method === "GET" && input !== undefined ? `?input=${encodeURIComponent(JSON.stringify({ json: input }))}` : ""
  }`;
  const token = await Auth.getSessionToken();
  const tracking = await trackingHeaders();
  const response = await fetch(url, {
    method,
    headers: {
      accept: "application/json",
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...tracking,
    },
    ...(method === "POST" ? { body: JSON.stringify({ json: input ?? null }) } : {}),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.json?.message ?? body?.error?.message ?? `Mabuku returned ${response.status}`;
    const error = new Error(message) as Error & { code?: string };
    const code = body?.error?.json?.data?.code;
    error.code = code === "UNAUTHORIZED" ? "auth_required" : code ?? (response.status === 401 ? "auth_required" : undefined);
    throw error;
  }
  return unwrap<T>(body);
}

function normalizeResource(raw: any): CatalogItem {
  const resourceType = raw.resourceType ?? null;
  return {
    key: `resource:${raw.id}`,
    itemType: "resource",
    id: Number(raw.id),
    title: raw.title,
    kindLabel: resourceType === "revision_guide" ? "Revision guide" : resourceType === "syllabus" ? "Syllabus" : "Textbook",
    category: categoryForResourceType(resourceType),
    form: raw.form ?? "All levels",
    subject: raw.subject ?? "General",
    year: raw.year ?? null,
    qualification: raw.qualification ?? null,
    publisher: raw.uploaderName ?? raw.publisher ?? raw.sourceLabel ?? null,
    curriculum: raw.curriculum ?? null,
    description: raw.description ?? null,
    sourceUrl: raw.sourceUrl ?? null,
    sourceLabel: raw.sourceLabel ?? null,
    storageKey: raw.storageKey ?? null,
    rightsStatus: raw.rightsStatus ?? "permission_cleared",
    createdAt: raw.createdAt ?? "",
    resourceType,
  };
}

function normalizePaper(raw: any): CatalogItem {
  return {
    key: `paper:${raw.id}`,
    itemType: "paper",
    id: Number(raw.id),
    title: raw.title,
    kindLabel: raw.paperType === "answer_key" ? "Answer key" : raw.paperType === "mock_paper" ? "Mock paper" : "Past paper",
    category: "papers",
    form: raw.form ?? "All levels",
    subject: raw.subject ?? "General",
    year: raw.year ?? null,
    qualification: raw.qualification ?? null,
    publisher: raw.uploaderName ?? raw.sourceLabel ?? null,
    curriculum: null,
    description: raw.description ?? raw.note ?? null,
    sourceUrl: raw.sourceUrl ?? null,
    sourceLabel: raw.sourceLabel ?? null,
    storageKey: raw.storageKey ?? null,
    rightsStatus: raw.rightsStatus ?? "permission_cleared",
    createdAt: raw.createdAt ?? "",
    paperType: raw.paperType ?? null,
  };
}

export async function getCatalog(): Promise<CatalogItem[]> {
  const [papers, resources] = await Promise.all([
    trpc<any[]>("papers.list", "GET"),
    trpc<any[]>("resources.list", "GET"),
  ]);
  return [...(resources ?? []).map(normalizeResource), ...(papers ?? []).map(normalizePaper)].sort((a, b) =>
    a.title.localeCompare(b.title),
  );
}

/** Excel and Succeed / Arise — only for Mabuku Plus, and only when searching. */
export async function searchPremiumCatalog(q: string): Promise<CatalogItem[]> {
  const needle = q.trim();
  if (needle.length < 2) return [];
  try {
    const rows = await trpc<any[]>("resources.premiumSearch", "GET", { q: needle });
    return (rows ?? []).map(normalizeResource);
  } catch {
    return [];
  }
}

export type LibraryGate =
  | { status: "missing" }
  | { status: "plus_required"; title: string | null }
  | { status: "ok"; item: CatalogItem };

/** Used when a shared /read link is not on the open shelf (e.g. Plus-only books). */
export async function getLibraryGate(itemType: "paper" | "resource", itemId: number): Promise<LibraryGate> {
  const data = await trpc<{
    status: "missing" | "ok" | "plus_required";
    item?: any;
  }>("library.gate", "GET", { itemType, itemId });
  if (data.status === "missing" || !data.item) return { status: "missing" };
  if (data.status === "plus_required") return { status: "plus_required", title: data.item.title ?? null };
  const item = data.item.itemType === "paper" ? normalizePaper(data.item) : normalizeResource(data.item);
  return { status: "ok", item };
}

export function coverUrl(item: Pick<CatalogItem, "itemType" | "id">) {
  return `${MABUKU_BASE_URL}/covers/${item.itemType}-${item.id}.jpg`;
}

function withDevice(url: string) {
  if (!cachedDeviceId) return url;
  return `${url}${url.includes("?") ? "&" : "?"}device=${encodeURIComponent(cachedDeviceId)}`;
}

export function readerUrl(item: Pick<CatalogItem, "itemType" | "id" | "storageKey" | "sourceUrl">) {
  if (item.storageKey?.startsWith("public/")) {
    // Our own route streams the file (or the publisher's copy when the bucket
    // is capped) with CORS and range support, so the in-app viewer never has to
    // depend on the bucket's CORS behaviour.
    return withDevice(`${MABUKU_BASE_URL}/api/library/${item.itemType}/${item.id}/file`);
  }
  return item.sourceUrl ?? "";
}

// Downloading (offline saving) is a paid feature: this hits the gated route
// that checks the signed-in account and its subscription.
export function downloadUrlFor(item: Pick<CatalogItem, "itemType" | "id" | "storageKey" | "sourceUrl">) {
  if (item.storageKey?.startsWith("public/")) {
    return withDevice(`${MABUKU_BASE_URL}/api/library/${item.itemType}/${item.id}/download`);
  }
  return item.sourceUrl ?? "";
}

export type AccountAuthResult = {
  token?: string;
  user?: { id: number; name: string | null; email: string | null; role: string };
  subscriptionActive?: boolean;
  requiresConfirmation?: boolean;
  message?: string;
};

async function authRequest(path: "signin" | "signup", body: Record<string, unknown>): Promise<AccountAuthResult> {
  const response = await fetch(`${MABUKU_BASE_URL}/api/auth/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(await trackingHeaders()),
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as AccountAuthResult & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Sign-in could not be completed.");
  if (data.token && data.user) {
    await Auth.setSessionToken(data.token);
    await Auth.setUserInfo({
      id: data.user.id,
      openId: String(data.user.id),
      name: data.user.name,
      email: data.user.email,
      loginMethod: "supabase",
      lastSignedIn: new Date(),
    });
  }
  return data;
}

export function signInWithEmail(email: string, password: string) {
  return authRequest("signin", { email, password });
}

export function signUpWithEmail(name: string, email: string, password: string) {
  return authRequest("signup", { name, email, password });
}

export type MoneyOperator = "airtel" | "tnm";

export type SubscriptionInfo = {
  active: boolean;
  daysLeft: number;
  priceMwk: number;
  currentPeriodEnd: string | null;
};

export type WalletInfo = {
  balanceMwk: number;
  earnedMwk: number;
  spentMwk: number;
  subscription?: SubscriptionInfo;
};

export type PaymentStart = {
  chargeId: string;
  state: string;
  message?: string;
  amountMwk: number;
};

export type PaymentCheck = { status: string; message: string };

export type WalletTransaction = {
  id: number;
  kind: string;
  amountMwk: number;
  balanceAfterMwk: number;
  note: string | null;
  createdAt: string;
};

export type WithdrawalRow = {
  id: number;
  amountMwk: number;
  operatorRef: string;
  phone: string;
  status: string;
  note: string | null;
  createdAt: string;
};

export async function getAccountSummary() {
  const [subscription, wallet] = await Promise.all([
    trpc<SubscriptionInfo>("subscription.status", "GET"),
    trpc<WalletInfo>("wallet.summary", "GET"),
  ]);
  return { subscription, wallet };
}

export function startSubscriptionPayment(operator: MoneyOperator, phone: string) {
  return trpc<PaymentStart>("subscription.start", "POST", { operator, phone });
}

export function getSubscriptionPayment(chargeId: string) {
  return trpc<{ payment: PaymentCheck; subscription: SubscriptionInfo; priceMwk: number }>(
    "subscription.paymentStatus",
    "GET",
    { chargeId },
  );
}

export function startWalletTopup(amountMwk: number, operator: MoneyOperator, phone: string) {
  return trpc<PaymentStart>("wallet.topup", "POST", { amountMwk, operator, phone });
}

export function getWalletPayment(chargeId: string) {
  return trpc<{ payment: PaymentCheck; wallet: WalletInfo }>("wallet.paymentStatus", "GET", { chargeId });
}

export function requestWithdrawal(amountMwk: number, operator: MoneyOperator, phone: string) {
  return trpc<{ id: number; status: string; amountMwk: number }>("wallet.withdraw", "POST", {
    amountMwk,
    operator,
    phone,
  });
}

export function getWalletTransactions() {
  return trpc<WalletTransaction[]>("wallet.transactions", "GET");
}

export function getWalletWithdrawals() {
  return trpc<WithdrawalRow[]>("wallet.withdrawals", "GET");
}

export type MarketplaceListing = {
  id: number;
  title: string;
  itemType: "book" | "pamphlet" | "paper" | "notes" | "other";
  description: string | null;
  form: string | null;
  subject: string;
  priceMwk: number;
  sellerName: string;
  purchaseCount: number;
  purchased: boolean;
  ownedByMe: boolean;
  createdAt: string;
};

export async function getMarketplaceListings(): Promise<MarketplaceListing[]> {
  return trpc<MarketplaceListing[]>("marketplace.list", "GET", {});
}

export function marketplaceCoverUrl(id: number) {
  return `${MABUKU_BASE_URL}/api/market/${id}/cover`;
}

export function webAccountUrl(tab?: "wallet" | "subscription" | "selling") {
  return `${MABUKU_BASE_URL}/account${tab ? `?tab=${tab}` : ""}`;
}

export function webShopUrl() {
  return `${MABUKU_BASE_URL}/shop`;
}

export async function resolveDocumentUrl(url: string): Promise<string> {
  // Only /manus-storage needs resolving; API file URLs stream directly and a
  // HEAD there would make the server open the whole file for nothing.
  if (!url.includes("/manus-storage/")) return url;
  // /manus-storage answers with a 307 that carries no CORS header, so the WebView
  // cannot follow it. Native fetch can, and exposes the signed S3 URL instead.
  try {
    const head = await fetch(url, { method: "HEAD" });
    if (head.url && head.url !== url) return head.url;
  } catch {
    // Fall through to the ranged GET below.
  }
  try {
    const ranged = await fetch(url, { headers: { Range: "bytes=0-0" } });
    return ranged.url || url;
  } catch {
    return url;
  }
}

export function keyFor(itemType: CatalogItemType, id: number) {
  return `${itemType}:${id}`;
}

export function parseItemKey(key: string) {
  const [itemType, id] = key.split(":");
  if ((itemType !== "paper" && itemType !== "resource") || !id) return null;
  return { itemType, id: Number(id) } as { itemType: CatalogItemType; id: number };
}

async function getDeviceShelf(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(DEVICE_SHELF_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function setDeviceShelf(keys: string[]) {
  await AsyncStorage.setItem(DEVICE_SHELF_KEY, JSON.stringify(keys));
}

export async function getSavedKeys(): Promise<string[]> {
  // In the app a "save" is an offline copy held in private app storage.
  if (offlineSupported()) {
    const items = await getOfflineItems();
    return items.map((item) => item.key);
  }
  const token = await Auth.getSessionToken();
  if (token) {
    try {
      const result = await trpc<Array<{ itemType: CatalogItemType; itemId: number }>>("library.saved.keys", "GET");
      return result.map((entry) => keyFor(entry.itemType, entry.itemId));
    } catch {
      // Fall through to the device shelf if the account session has expired or OAuth is not configured.
    }
  }
  return getDeviceShelf();
}

export async function toggleSaved(item: CatalogItem, onProgress?: (fraction: number) => void) {
  if (offlineSupported()) {
    const existing = await getOfflineEntry(item.key);
    if (existing) {
      await removeOffline(item.key);
      return false;
    }
    await saveOffline(item, onProgress);
    return true;
  }
  const token = await Auth.getSessionToken();
  if (token) {
    const result = await trpc<{ saved: boolean }>("library.saved.toggle", "POST", {
      itemType: item.itemType,
      itemId: item.id,
    });
    return result.saved;
  }
  const current = await getDeviceShelf();
  const next = current.includes(item.key) ? current.filter((key) => key !== item.key) : [...current, item.key];
  await setDeviceShelf(next);
  return next.includes(item.key);
}

export async function submitPaper(input: {
  title: string;
  qualification: string;
  form: string;
  subject: string;
  year: number;
  paperType: string;
  sourceUrl: string;
  note: string;
  rightsConfirmed: boolean;
}) {
  return trpc<{ id: number; message: string }>("papers.submit", "POST", {
    ...input,
    fileName: "",
    mimeType: "",
    fileBase64: "",
  });
}
