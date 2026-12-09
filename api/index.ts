import { readFileSync } from "node:fs";
import path from "node:path";
import { createApiApp } from "../server/_core/api.js";
import { buildItemBody, buildItemMeta, injectBody, injectMeta } from "../server/_core/itemSeo.js";
import { buildProgrammePageHtml, getProgrammePage, listProgrammePageIds } from "../server/_core/programmeSeo.js";
import { getPublishedItemSeo } from "../server/db.js";

const app = createApiApp();

const indexPath = path.join(process.cwd(), "dist/public/index.html");
const ITEM_ROUTE = /^\/read\/(paper|resource)\/(\d+)\/?$/;
const PROGRAMME_ROUTE = /^\/programmes\/([a-z0-9-]+)\/?$/;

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

  // Programme pages are built from the live catalogue so the course page and
  // the library cannot disagree about which books belong to a programme.
  const programme = PROGRAMME_ROUTE.exec(req.path);
  if (programme) {
    try {
      const page = await getProgrammePage(programme[1]);
      if (page) {
        const availableIds = await listProgrammePageIds();
        res
          .set("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400")
          .type("html")
          .send(buildProgrammePageHtml(page, availableIds));
        return;
      }
    } catch (error) {
      console.error("[Seo] programme page failed:", error);
    }
  }

  // /read/... pages get their own title, description, canonical and JSON-LD
  // before the SPA runs, so search engines and link previews see the item.
  const item = ITEM_ROUTE.exec(req.path);
  if (item) {
    const kind = item[1] === "paper" ? "paper" : "resource";
    try {
      const row = await getPublishedItemSeo(kind, Number(item[2]));
      if (row) {
        const meta = buildItemMeta(kind, row);
        res
          .set("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400")
          .type("html")
          .send(injectBody(injectMeta(readIndex(), meta), buildItemBody(kind, row, meta)));
        return;
      }
    } catch (error) {
      console.error("[Seo] item head injection failed:", error);
    }
  }

  // Any other client route (dashboard, sign-in, an item that is no longer
  // published) must not inherit the home page's crawler shell.
  res.type("html").send(injectBody(readIndex(), ""));
});

export default app;
