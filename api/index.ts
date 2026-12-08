import { readFileSync } from "node:fs";
import path from "node:path";
import { createApiApp } from "../server/_core/api.js";
import { buildItemMeta, injectMeta } from "../server/_core/itemSeo.js";
import { getPublishedItemSeo } from "../server/db.js";

const app = createApiApp();

const indexPath = path.join(process.cwd(), "dist/public/index.html");
const ITEM_ROUTE = /^\/read\/(paper|resource)\/(\d+)\/?$/;

let baseHtml: string | null = null;
function readIndex() {
  if (baseHtml === null) baseHtml = readFileSync(indexPath, "utf8");
  return baseHtml;
}

// Vercel serves static files (assets, covers, images, brand) from dist/public
// before applying the catch-all rewrite, so only API calls and client routes
// reach this function.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
app.use(async (req: any, res: any, next: any) => {
  if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.startsWith("/manus-storage/")) {
    next();
    return;
  }

  // /read/... pages get their own title, description, canonical and JSON-LD
  // before the SPA runs, so search engines and link previews see the item.
  const item = ITEM_ROUTE.exec(req.path);
  if (item) {
    const kind = item[1] === "paper" ? "paper" : "resource";
    try {
      const row = await getPublishedItemSeo(kind, Number(item[2]));
      if (row) {
        res
          .set("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400")
          .type("html")
          .send(injectMeta(readIndex(), buildItemMeta(kind, row)));
        return;
      }
    } catch (error) {
      console.error("[Seo] item head injection failed:", error);
    }
  }

  res.sendFile(indexPath);
});

export default app;
