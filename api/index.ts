import path from "node:path";
import type { Request, Response, NextFunction } from "express";
import { createApiApp } from "../server/_core/api.js";

const app = createApiApp();

// Vercel serves static files (assets, covers, images, brand) from dist/public
// before applying the catch-all rewrite, so only API calls and client routes
// reach this function.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.startsWith("/manus-storage/")) {
    next();
    return;
  }
  res.sendFile(path.join(process.cwd(), "dist/public/index.html"));
});

export default app;
