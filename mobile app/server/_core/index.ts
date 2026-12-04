import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { createCorsMiddleware } from "./cors";
import { clearLegacySessionCookie } from "./cookies";

const MABUKU_BASE_URL = "https://find-mabuku.vercel.app";

async function proxyMabuku(req: express.Request, res: express.Response) {
  const requestedPath = String(req.params[0] ?? "").replace(/^\//, "");
  const target = `${MABUKU_BASE_URL}/api/trpc/${requestedPath}${req.originalUrl.includes("?") ? `?${req.originalUrl.split("?")[1]}` : ""}`;
  const headers: Record<string, string> = { accept: "application/json" };
  if (req.headers.authorization) headers.authorization = req.headers.authorization;
  if (req.method === "POST") headers["content-type"] = "application/json";

  const upstream = await fetch(target, {
    method: req.method,
    headers,
    ...(req.method === "POST" ? { body: JSON.stringify(req.body ?? {}) } : {}),
  });
  const contentType = upstream.headers.get("content-type") ?? "application/json";
  res.status(upstream.status).setHeader("content-type", contentType).send(await upstream.text());
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  app.use(createCorsMiddleware());
  app.use(clearLegacySessionCookie());

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  registerStorageProxy(app);
  registerOAuthRoutes(app);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.all("/api/mabuku/trpc/*", (req, res) => {
    proxyMabuku(req, res).catch((error) => {
      console.error("[mabuku-proxy] failed", error);
      res.status(502).json({ error: "Unable to reach the Mabuku catalog" });
    });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  const port = parseInt(process.env.PORT || "3000");
  server.listen(port, "0.0.0.0", () => {
    console.log(`[api] server listening on ${port}`);
  });
}

startServer().catch(() => {
  console.error("[api] server failed to start");
});
