import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { applyEngineVerdict, externalIdFor, rejectionNote, submissionIdFromExternal, verifyEngineSignature, type EngineView, type VerdictDeps } from "./bookReview.js";

const checks: EngineView["checks"] = [
  { id: "readable", label: "Book text can be read", status: "pass", message: "6,000 words." },
  { id: "author", label: "Author name appears in the book", status: "fail", message: "“Jonathan Pierce” does not appear in the book." },
  { id: "description", label: "Description matches the content", status: "review", message: "Partly matches." },
];

function fakeDeps() {
  const state = { autoReviewStatus: "queued" as string, published: 0, moderated: [] as string[] };
  const deps: VerdictDeps = {
    setProgress: vi.fn(async (_id, values) => { state.autoReviewStatus = values.status; }),
    // Same contract as the SQL: only flips from queued/validating, once.
    claim: vi.fn(async (_id, status) => {
      if (state.autoReviewStatus !== "queued" && state.autoReviewStatus !== "validating") return false;
      state.autoReviewStatus = status;
      return true;
    }),
    moderate: vi.fn(async (_id, status) => {
      state.moderated.push(status);
      return { title: "Book", createdResourceId: status === "approved" ? 77 : null };
    }),
    markForModerator: vi.fn(async () => { state.autoReviewStatus = "needs_review"; }),
    afterPublished: vi.fn(async () => { state.published++; }),
  };
  return { state, deps };
}

const view = (status: EngineView["status"]): EngineView => ({ id: "e1", external_id: externalIdFor(5), status, checks });

describe("book review engine integration", () => {
  it("maps submission ids to engine external ids and back", () => {
    expect(submissionIdFromExternal(externalIdFor(42))).toBe(42);
    expect(submissionIdFromExternal("resource-42")).toBeNull();
    expect(submissionIdFromExternal("fm-resource-abc")).toBeNull();
    expect(submissionIdFromExternal(undefined)).toBeNull();
  });

  it("accepts only correctly signed callbacks", () => {
    const body = Buffer.from(JSON.stringify({ event: "submission.decided" }));
    const sig = "sha256=" + crypto.createHmac("sha256", "secret").update(body).digest("hex");
    expect(verifyEngineSignature(body, sig, "secret")).toBe(true);
    expect(verifyEngineSignature(body, sig, "other")).toBe(false);
    expect(verifyEngineSignature(Buffer.from("tampered"), sig, "secret")).toBe(false);
    expect(verifyEngineSignature(body, undefined, "secret")).toBe(false);
    expect(verifyEngineSignature(body, sig, "")).toBe(false);
  });

  it("publishes an approved book exactly once even if callback and polling race", async () => {
    const { state, deps } = fakeDeps();
    const results = await Promise.all([applyEngineVerdict(5, view("approved"), deps), applyEngineVerdict(5, view("approved"), deps)]);
    expect(results.sort()).toEqual(["already", "applied"]);
    expect(state.moderated).toEqual(["approved"]);
    expect(state.published).toBe(1);
    expect(deps.moderate).toHaveBeenCalledWith(5, "approved", expect.any(String), null);
  });

  it("rejects with the failed checks as the note", async () => {
    const { state, deps } = fakeDeps();
    await applyEngineVerdict(5, view("rejected"), deps);
    expect(state.moderated).toEqual(["rejected"]);
    const note = (deps.moderate as ReturnType<typeof vi.fn>).mock.calls[0][2] as string;
    expect(note).toContain("Jonathan Pierce");
    expect(note).not.toContain("Partly matches");
    expect(rejectionNote(checks).length).toBeLessThanOrEqual(2000);
  });

  it("leaves needs_review books for a moderator", async () => {
    const { state, deps } = fakeDeps();
    expect(await applyEngineVerdict(5, view("needs_review"), deps)).toBe("applied");
    expect(state.moderated).toEqual([]);
    expect(state.autoReviewStatus).toBe("needs_review");
  });

  it("records progress without deciding", async () => {
    const { state, deps } = fakeDeps();
    expect(await applyEngineVerdict(5, view("validating"), deps)).toBe("progress");
    expect(state.autoReviewStatus).toBe("validating");
    expect(deps.moderate).not.toHaveBeenCalled();
  });

  it("hands the book to a moderator if publishing fails", async () => {
    const { state, deps } = fakeDeps();
    deps.moderate = vi.fn(async () => { throw new Error("storage down"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await applyEngineVerdict(5, view("approved"), deps);
    expect(state.autoReviewStatus).toBe("needs_review");
    expect(deps.markForModerator).toHaveBeenCalledWith(5);
  });
});
