import type { Express, Request } from "express";
import { applyEngineVerdict, submissionIdFromExternal, verifyEngineSignature, type EngineView } from "../bookReview.js";

// The book-review-engine POSTs each decision here, signed with BOOK_ENGINE_CALLBACK_SECRET.
// A non-2xx answer makes the engine retry (2 s, 10 s, 1 min, 5 min), so errors return 5xx.
export function registerBookReviewRoutes(app: Express) {
  app.post("/api/book-review/callback", async (req, res) => {
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!verifyEngineSignature(raw, req.header("x-engine-signature") ?? undefined)) {
      res.status(401).json({ error: "Invalid signature." });
      return;
    }
    let view: EngineView | undefined;
    try {
      view = JSON.parse(raw!.toString("utf8"))?.submission;
    } catch {
      res.status(400).json({ error: "Invalid payload." });
      return;
    }
    const submissionId = submissionIdFromExternal(view?.external_id);
    if (!view || !submissionId) {
      res.json({ ok: true, ignored: true });
      return;
    }
    try {
      const outcome = await applyEngineVerdict(submissionId, view);
      res.json({ ok: true, outcome });
    } catch (error) {
      console.error("[BookReview] callback failed:", error instanceof Error ? error.message : error);
      res.status(503).json({ error: "Could not record the decision." });
    }
  });
}
