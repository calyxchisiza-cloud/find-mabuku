import type { Express } from "express";
import { listPublishedPapers, listPublishedResources } from "../db.js";

const DEFAULT_SITE = "https://findmabuku.online";

function siteBase() {
  return (process.env.SITE_URL || DEFAULT_SITE).replace(/\/+$/, "");
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function urlEntry(loc: string, lastmod?: string, changefreq?: string) {
  const parts = [`    <loc>${escapeXml(loc)}</loc>`];
  if (lastmod) parts.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
  if (changefreq) parts.push(`    <changefreq>${changefreq}</changefreq>`);
  return `  <url>\n${parts.join("\n")}\n  </url>`;
}

export function registerSeoRoutes(app: Express) {
  app.get("/sitemap.xml", async (_req, res) => {
    const base = siteBase();
    const staticPages = ["/", "/library", "/programmes", "/msce-past-papers", "/jce-past-papers", "/maneb-past-papers", "/about", "/ai-lab", "/how-it-works", "/developers", "/privacy", "/terms"].map((path) => urlEntry(`${base}${path}`, undefined, "weekly"));
    let itemEntries: string[] = [];
    try {
      const [papers, resources] = await Promise.all([listPublishedPapers(), listPublishedResources()]);
      itemEntries = [
        ...papers.map((paper) => urlEntry(`${base}/read/paper/${paper.id}`, new Date(paper.updatedAt).toISOString().slice(0, 10), "monthly")),
        ...resources.map((resource) => urlEntry(`${base}/read/resource/${resource.id}`, new Date(resource.updatedAt).toISOString().slice(0, 10), "monthly")),
      ];
    } catch (error) {
      console.error("[Seo] sitemap item listing failed:", error);
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticPages, ...itemEntries].join("\n")}\n</urlset>\n`;
    res.set("Cache-Control", "public, max-age=3600").type("application/xml").send(xml);
  });
}
