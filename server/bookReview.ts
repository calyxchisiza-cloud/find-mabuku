// Automatic book check. New PDF book uploads are sent to the book-review-engine
// (a separate Python service), which reads the text and checks the title,
// author, description and file before deciding:
//   approved     -> published exactly as if a moderator had pressed Approve
//   rejected     -> marked rejected, with the reasons as the moderator note
//   needs_review -> stays pending in the admin queue, with the flagged checks
// The engine emails the uploader itself (Resend). Decisions reach us two ways,
// whichever comes first: the engine's signed callback, and the uploader's page
// polling `submissions.reviewStatus`. `claimAutoReviewDecision` makes sure only
// one of them acts.
//
// With BOOK_ENGINE_URL / BOOK_ENGINE_KEY unset, or the engine unreachable,
// uploads go to the manual moderation queue as before.
import crypto from "node:crypto";
import type { AutoReviewStatus } from "./db.js";

export type EngineCheck = { id: string; label: string; status: "pass" | "warn" | "review" | "fail"; message: string };
export type EngineView = {
  id: string;
  external_id?: string | null;
  status: AutoReviewStatus;
  checks: EngineCheck[];
  position?: number;
};

const config = {
  get url() { return (process.env.BOOK_ENGINE_URL ?? "").trim().replace(/\/+$/, ""); },
  get key() { return process.env.BOOK_ENGINE_KEY ?? ""; },
  get callbackSecret() { return process.env.BOOK_ENGINE_CALLBACK_SECRET ?? ""; },
};

export function bookEngineEnabled() {
  return Boolean(config.url && config.key);
}

const EXTERNAL_PREFIX = "fm-resource-";
export const externalIdFor = (submissionId: number) => `${EXTERNAL_PREFIX}${submissionId}`;
export function submissionIdFromExternal(externalId: unknown): number | null {
  if (typeof externalId !== "string" || !externalId.startsWith(EXTERNAL_PREFIX)) return null;
  const id = Number(externalId.slice(EXTERNAL_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export const isFinalReview = (status: string | null | undefined): status is "approved" | "rejected" | "needs_review" =>
  status === "approved" || status === "rejected" || status === "needs_review";

export async function sendBookToEngine(input: {
  submissionId: number;
  file: Buffer;
  fileName: string;
  title: string;
  author: string | null;
  description: string | null;
  email: string;
  name: string | null;
}): Promise<EngineView> {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(input.file)], { type: "application/pdf" }), input.fileName || "book.pdf");
  form.set("title", input.title);
  form.set("description", input.description ?? "");
  form.set("author", input.author ?? "");
  form.set("submitter_email", input.email);
  form.set("submitter_name", input.name ?? "");
  form.set("external_id", externalIdFor(input.submissionId));
  const response = await fetch(`${config.url}/v1/submissions`, {
    method: "POST",
    headers: { "X-Engine-Key": config.key },
    body: form,
    // A sleeping engine (Render free plan) takes up to ~50 s to wake; the function limit is 60 s.
    signal: AbortSignal.timeout(50_000),
  });
  if (!response.ok) throw new Error(`Book check engine returned ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return (await response.json()) as EngineView;
}

/** Start waking a sleeping engine while the uploader is still filling in the form. */
export async function wakeBookEngine() {
  if (!bookEngineEnabled()) return;
  await fetch(`${config.url}/health`, { signal: AbortSignal.timeout(3_000) }).catch(() => {});
}

export async function fetchEngineStatus(engineId: string): Promise<EngineView> {
  const response = await fetch(`${config.url}/v1/submissions/${encodeURIComponent(engineId)}`, {
    headers: { "X-Engine-Key": config.key },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Book check engine returned ${response.status}`);
  return (await response.json()) as EngineView;
}

/** The engine signs each callback body with HMAC-SHA256: `X-Engine-Signature: sha256=<hex>`. */
export function verifyEngineSignature(rawBody: Buffer | undefined, header: string | undefined, secret = config.callbackSecret) {
  if (!secret || !rawBody || !header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Short checks list kept on the submission (no engine-internal details). */
export function compactChecks(checks: EngineCheck[]) {
  return (checks ?? []).map(({ id, label, status, message }) => ({ id, label, status, message }));
}

export function rejectionNote(checks: EngineCheck[]) {
  const problems = compactChecks(checks).filter((check) => check.status === "fail");
  const lines = problems.map((check) => `• ${check.label}: ${check.message}`);
  const note = `Automatic check found problems. Fix them and upload the book again.\n${lines.join("\n")}`;
  return note.length > 2000 ? `${note.slice(0, 1997)}…` : note;
}

type ModerationResult = { createdResourceId?: number | null; title: string } | null;

export type VerdictDeps = {
  setProgress: (id: number, values: { status: "queued" | "validating"; engineId?: string }) => Promise<void>;
  claim: (id: number, status: "approved" | "rejected" | "needs_review", checksJson: string) => Promise<boolean>;
  moderate: (id: number, status: "approved" | "rejected", note: string | null, reviewerId: number | null) => Promise<ModerationResult>;
  markForModerator: (id: number) => Promise<void>;
  afterPublished: (resourceId: number, title: string) => Promise<void>;
};

async function defaultDeps(): Promise<VerdictDeps> {
  const db = await import("./db.js");
  const { queueItemAlertById } = await import("./settings.js");
  const { notifyCatalog } = await import("./routes/shared.js");
  return {
    setProgress: db.setAutoReviewProgress,
    claim: db.claimAutoReviewDecision,
    moderate: db.moderateResourceSubmission,
    markForModerator: db.markAutoReviewForModerator,
    afterPublished: async (resourceId, title) => {
      await queueItemAlertById("resource", resourceId).catch((error) => console.warn("[Alerts] auto-approved book", error instanceof Error ? error.message : error));
      await notifyCatalog("item.published", "resource", resourceId, title);
    },
  };
}

/**
 * Apply an engine status to a submission. Safe to call any number of times with the
 * same verdict (callback, polling, retries): only the first final verdict acts.
 */
export async function applyEngineVerdict(submissionId: number, view: EngineView, deps?: VerdictDeps): Promise<"progress" | "applied" | "already"> {
  const d = deps ?? (await defaultDeps());
  if (!isFinalReview(view.status)) {
    await d.setProgress(submissionId, { status: view.status === "validating" ? "validating" : "queued" });
    return "progress";
  }
  const won = await d.claim(submissionId, view.status, JSON.stringify(compactChecks(view.checks)));
  if (!won) return "already";
  if (view.status === "needs_review") return "applied";
  try {
    if (view.status === "rejected") {
      await d.moderate(submissionId, "rejected", rejectionNote(view.checks), null);
    } else {
      const result = await d.moderate(submissionId, "approved", "Passed the automatic book check.", null);
      if (result?.createdResourceId) await d.afterPublished(result.createdResourceId, result.title);
    }
  } catch (error) {
    // e.g. storage was briefly unavailable. Don't lose the book: a moderator finishes it.
    console.error(`[BookReview] could not apply ${view.status} to submission ${submissionId}:`, error instanceof Error ? error.message : error);
    await d.markForModerator(submissionId);
  }
  return "applied";
}
