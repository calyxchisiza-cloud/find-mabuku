import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerAuthRoutes } from "./auth.js";
import { publicPlatformScript } from "./publicConfig.js";
import { registerSeoRoutes } from "./seo.js";
import { registerCronRoutes } from "./cron.js";
import { registerLibraryFileRoutes } from "./libraryFiles.js";
import { registerStorageProxy } from "./storageProxy.js";
import { appRouter } from "../routers.js";
import { createContext } from "./context.js";

export function createApiApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  registerAuthRoutes(app);
  registerSeoRoutes(app);
  registerCronRoutes(app);
  registerStorageProxy(app);
  registerLibraryFileRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));

  return app;
}
