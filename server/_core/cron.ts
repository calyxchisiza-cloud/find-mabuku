import type { Express } from "express";
import { createDatabaseBackup } from "./backup.js";

export function registerCronRoutes(app: Express) {
  app.get("/api/cron/backup", async (req, res) => {
    const secret = (process.env.CRON_SECRET ?? "").trim();
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "").trim();
    const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
    if (!secret || (bearer !== secret && token !== secret)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const result = await createDatabaseBackup();
      console.log("[Backup] created", result.key, `${result.bytes} bytes`);
      res.json({ ok: true, ...result });
    } catch (error) {
      console.error("[Backup] failed:", error);
      res.status(500).json({ ok: false, error: error instanceof Error ? error.message : "Backup failed" });
    }
  });
}
