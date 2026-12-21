import express from "express";
import compression from "compression";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerAuthRoutes } from "./auth.js";
import { publicPlatformScript } from "./publicConfig.js";
import { registerSeoRoutes } from "./seo.js";
import { registerCronRoutes } from "./cron.js";
import { registerLibraryFileRoutes } from "./libraryFiles.js";
import { registerDeveloperApiRoutes } from "./developerApi.js";
import { registerMarketplaceFileRoutes } from "./marketplaceFiles.js";
import { registerPaymentRoutes } from "./payments.js";
import { registerBookReviewRoutes } from "./bookReviewCallback.js";
import { registerStorageProxy } from "./storageProxy.js";
import { appRouter } from "../routers.js";
import { createContext } from "./context.js";

export function createApiApp() {
  const app = express();
  app.set("trust proxy", 1);
  // Vercel does not compress function responses, and the catalog JSON is ~180 KB raw.
  app.use(compression());
  app.use(express.json({
    limit: "50mb",
    verify: (req, _res, buf) => {
      if (req.url?.startsWith("/api/payments/webhook") || req.url?.startsWith("/api/book-review/callback")) {
        (req as typeof req & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  }));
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
  registerDeveloperApiRoutes(app);
  registerMarketplaceFileRoutes(app);
  registerPaymentRoutes(app);
  registerBookReviewRoutes(app);
  // The published catalog is identical for every visitor; let the CDN answer
  // repeat requests while it revalidates in the background.
  app.use("/api/trpc", (req, res, next) => {
    if (req.method === "GET" && /^\/(resources|papers)\.list$/.test(req.path)) {
      res.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
      // Vercel rewrites Cache-Control on function responses; this header is the
      // one its CDN honours.
      res.set("Vercel-CDN-Cache-Control", "s-maxage=60, stale-while-revalidate=300");
    }
    next();
  });
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));

  return app;
}
