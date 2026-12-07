import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { getUserDownloadUsage } from "./db.js";
import { ENV } from "./_core/env.js";
import type { DownloadCategory, DownloadPolicy } from "./settings.js";

const GUEST_COOKIE = "fm_dl";
const GUEST_COOKIE_MAX_AGE = 15552000;
const MAX_GUEST_KEYS = 50;

function guestSecret() {
  return ENV.sessionSecret || "find-mabuku-guest-downloads";
}

function sign(data: string) {
  return createHmac("sha256", guestSecret()).update(data).digest("base64url");
}

function encodeGuestKeys(keys: string[]) {
  const data = Buffer.from(JSON.stringify(keys)).toString("base64url");
  return `${data}.${sign(data)}`;
}

function readCookie(header: string | undefined, name: string) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function readGuestDownloadKeys(req: Request): string[] {
  const raw = readCookie(req.headers.cookie, GUEST_COOKIE);
  if (!raw) return [];
  const [data, signature] = raw.split(".");
  if (!data || !signature) return [];
  const expected = sign(data);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return [];
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string" && /^(paper|resource):\d+$/.test(entry)).slice(0, MAX_GUEST_KEYS);
  } catch {
    return [];
  }
}

export function writeGuestDownloadKeys(res: Response, keys: string[]) {
  const value = encodeURIComponent(encodeGuestKeys(keys.slice(-MAX_GUEST_KEYS)));
  const secure = ENV.isProduction ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${GUEST_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${GUEST_COOKIE_MAX_AGE}${secure}`);
}

export function downloadCategoryFor(itemType: "paper" | "resource", resourceType?: string | null): DownloadCategory {
  if (itemType === "paper") return "papers";
  switch (resourceType) {
    case "textbook":
    case "workbook":
    case "course_material":
      return "books";
    case "revision_guide":
    case "teacher_guide":
      return "guides";
    case "syllabus":
      return "syllabus";
    default:
      return "other";
  }
}

export type DownloadAccessCode = "signin_required" | "subscription_required";

export type DownloadAccess = {
  allowed: boolean;
  code: DownloadAccessCode | null;
  reason: "free" | "within_limit" | "already_downloaded" | "subscriber" | "admin" | "guest_limit" | "member_limit" | "plus";
  category: DownloadCategory;
  used: number;
  limit: number | null;
  guest: boolean;
  guestKeys: string[];
};

type DecisionInput = {
  policy: DownloadPolicy;
  category: DownloadCategory;
  itemKey: string;
  isAdmin: boolean;
  signedIn: boolean;
  subscriber: boolean;
  guestKeys: string[];
  memberUsed: number;
  memberAlreadyDownloaded: boolean;
};

export function decideDownload(input: DecisionInput): DownloadAccess {
  const base = {
    category: input.category,
    guest: !input.signedIn,
    guestKeys: input.guestKeys,
  };
  const allow = (reason: DownloadAccess["reason"], used: number, limit: number | null): DownloadAccess => ({
    ...base,
    allowed: true,
    code: null,
    reason,
    used,
    limit,
  });
  const block = (code: DownloadAccessCode, reason: DownloadAccess["reason"], used: number, limit: number | null): DownloadAccess => ({
    ...base,
    allowed: false,
    code,
    reason,
    used,
    limit,
  });

  if (input.isAdmin) return allow("admin", 0, null);

  const override = input.policy.categories[input.category];
  const plusOnly = override === "plus" || (override === "inherit" && input.policy.mode === "plus");
  if (plusOnly) {
    if (input.subscriber) return allow("subscriber", 0, null);
    return block("subscription_required", "plus", 0, null);
  }

  if (input.policy.mode !== "limited") return allow("free", 0, null);
  if (input.subscriber) return allow("subscriber", 0, null);

  if (!input.signedIn) {
    const used = input.guestKeys.length;
    if (input.guestKeys.includes(input.itemKey)) return allow("already_downloaded", used, input.policy.guestLimit);
    if (used >= input.policy.guestLimit) return block("signin_required", "guest_limit", used, input.policy.guestLimit);
    return allow("within_limit", used, input.policy.guestLimit);
  }

  if (input.memberAlreadyDownloaded) return allow("already_downloaded", input.memberUsed, input.policy.memberLimit);
  if (input.memberUsed >= input.policy.memberLimit) return block("subscription_required", "member_limit", input.memberUsed, input.policy.memberLimit);
  return allow("within_limit", input.memberUsed, input.policy.memberLimit);
}

export async function evaluateDownload(input: {
  req: Request;
  policy: DownloadPolicy;
  itemType: "paper" | "resource";
  itemId: number;
  resourceType?: string | null;
  user: { id: number; role: string } | null;
  subscriber: boolean;
}): Promise<DownloadAccess> {
  const category = downloadCategoryFor(input.itemType, input.resourceType);
  const guestKeys = readGuestDownloadKeys(input.req);
  const needsUsage = Boolean(input.user) && !input.subscriber && input.policy.mode === "limited";
  const usage = needsUsage && input.user
    ? await getUserDownloadUsage(input.user.id, new Date(input.policy.since), input.itemType, input.itemId)
    : { used: 0, alreadyDownloaded: false };
  return decideDownload({
    policy: input.policy,
    category,
    itemKey: `${input.itemType}:${input.itemId}`,
    isAdmin: input.user?.role === "admin",
    signedIn: Boolean(input.user),
    subscriber: input.subscriber,
    guestKeys,
    memberUsed: usage.used,
    memberAlreadyDownloaded: usage.alreadyDownloaded,
  });
}
