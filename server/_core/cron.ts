import type { Express, Request } from "express";
import { createDatabaseBackup } from "./backup.js";
import { processPendingWebhookDeliveries } from "../developers.js";
import { purgeTrackingData } from "../devices.js";
import { sendPendingEmails } from "../settings.js";

const TRACKING_RETENTION_DAYS = 90;

function authorized(req: Request) {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "").trim();
  const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
  return Boolean(secret) && (bearer === secret || token === secret);
}

export function registerCronRoutes(app: Express) {
  app.get("/api/cron/backup", async (req, res) => {
    if (!authorized(req)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const result = await createDatabaseBackup();
      const retention = await purgeTrackingData(TRACKING_RETENTION_DAYS).catch((error) => {
        console.warn("[Retention] purge skipped:", error instanceof Error ? error.message : error);
        return null;
      });
      console.log("[Backup] created", result.key, `${result.bytes} bytes`, retention ? `retention ${JSON.stringify(retention)}` : "");
      res.json({ ok: true, ...result, retention });
    } catch (error) {
      console.error("[Backup] failed:", error);
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Backup failed" });
    }
  });

  app.get("/api/cron/retention", async (req, res) => {
    if (!authorized(req)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const result = await purgeTrackingData(TRACKING_RETENTION_DAYS);
      res.json({ ok: true, retentionDays: TRACKING_RETENTION_DAYS, ...result });
    } catch (error) {
      console.error("[Retention] failed:", error);
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Retention purge failed" });
    }
  });

  app.get("/api/cron/emails", async (req, res) => {
    if (!authorized(req)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const result = await sendPendingEmails(100);
      res.json({ ok: true, ...result });
    } catch (error) {
      console.error("[Emails] send failed:", error);
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Email send failed" });
    }
  });

  app.get("/api/cron/webhooks", async (req, res) => {
    if (!authorized(req)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const result = await processPendingWebhookDeliveries(50);
      res.json({ ok: true, ...result });
    } catch (error) {
      console.error("[Webhooks] retry failed:", error);
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Webhook retry failed" });
    }
  });
}
