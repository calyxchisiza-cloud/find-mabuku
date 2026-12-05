import type { Express, Request } from "express";
import { verifyWebhookSignature } from "../paychangu.js";
import { handleWebhookCharge } from "../marketplace.js";

export function registerPaymentRoutes(app: Express) {
  app.post("/api/payments/webhook", async (req, res) => {
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header("signature") ?? undefined;
    if (!raw || !verifyWebhookSignature(raw, signature)) {
      res.status(401).json({ error: "Invalid webhook signature." });
      return;
    }
    let body: any;
    try {
      body = JSON.parse(raw.toString("utf8"));
    } catch {
      res.status(400).json({ error: "Invalid webhook payload." });
      return;
    }
    const chargeId = String(body?.charge_id ?? body?.data?.charge_id ?? body?.charge?.charge_id ?? "");
    if (!chargeId) {
      res.json({ ok: true, ignored: true });
      return;
    }
    try {
      await handleWebhookCharge(chargeId);
      res.json({ ok: true });
    } catch (error) {
      console.error("[Payments] webhook settlement failed:", error instanceof Error ? error.message : error);
      res.status(502).json({ error: "Could not verify the payment." });
    }
  });
}
