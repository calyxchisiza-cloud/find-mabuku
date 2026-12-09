// Server-rendered <head> tags for /read/... pages. The SPA sets the same tags
// once React hydrates, but crawlers and link previews see these first because
// Vercel serves this injected HTML for any item route.
export const SITE_URL = "https://findmabuku.online";

type SeoRow = Record<string, unknown>;

export type ItemMeta = {
  title: string;
  description: string;
  canonical: string;
  jsonLd: Record<string, unknown>;
  breadcrumb: Record<string, unknown>;
};

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildItemMeta(kind: "paper" | "resource", row: SeoRow): ItemMeta {
  const id = Number(row.id);
  const title = text(row.title) || "Find Mabuku library item";
  const subject = text(row.subject);
  const form = text(row.form);
  const year = row.year ? String(row.year) : "";
  const qualification = text(row.qualification);
  const resourceType = text(row.resourceType);
  const description = text(row.description);

  const canonical = `${SITE_URL}/read/${kind}/${id}`;
  let pageTitle: string;
  let pageDescription: string;

  if (kind === "paper") {
    const exam = qualification ? [qualification, year].filter(Boolean).join(" ") : "";
    pageTitle = `${title} — ${exam ? `${exam} past paper` : "Malawi past paper"} | Find Mabuku`;
    pageDescription =
      description ||
      `Read ${title}${exam ? ` (${exam})` : ""} free on Find Mabuku.${subject ? ` ${subject} past paper` : " Malawi past paper"}${form && !exam ? ` for Form ${form}` : ""}, with the whole paper in the site reader.`;
  } else {
    const label = (resourceType || "book").replace(/_/g, " ");
    pageTitle = `${title} — Free ${label} | Find Mabuku`;
    pageDescription =
      description ||
      `Read ${title} free on Find Mabuku.${subject ? ` ${subject}` : ""}${form ? ` · Form ${form}` : ""} — part of Malawi's free learning library.`;
  }

  const level = qualification.startsWith("MSCE") ? "MSCE" : qualification.startsWith("JCE") ? "JCE" : "";
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: title,
    description: pageDescription,
    url: canonical,
    inLanguage: "en",
    isAccessibleForFree: true,
    provider: { "@type": "Organization", name: "Find Mabuku", url: `${SITE_URL}/` },
    ...(subject ? { about: subject } : {}),
    ...(kind === "paper" ? { learningResourceType: "exam paper" } : {}),
    ...(form ? { educationalLevel: /^\d+$/.test(form) ? `Form ${form}` : form } : {}),
    ...(kind === "paper" && level
      ? {
          isPartOf: {
            "@type": "CollectionPage",
            name: `${level} past papers`,
            url: `${SITE_URL}/${level === "MSCE" ? "msce" : "jce"}-past-papers`,
          },
        }
      : { isPartOf: { "@type": "CollectionPage", name: "Find Mabuku library", url: `${SITE_URL}/library` } }),
  };

  const levelHub = kind === "paper" && level ? `${SITE_URL}/${level === "MSCE" ? "msce" : "jce"}-past-papers` : "";
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Find Mabuku", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Library", item: `${SITE_URL}/library` },
      ...(levelHub ? [{ "@type": "ListItem", position: 3, name: `${level} past papers`, item: levelHub }] : []),
      { "@type": "ListItem", position: levelHub ? 4 : 3, name: title, item: canonical },
    ],
  };

  return { title: pageTitle, description: pageDescription, canonical, jsonLd, breadcrumb };
}

// A crawler that does not run JavaScript should still find a heading, the
// subject and a way back into the library on an item page, so the SPA shell is
// filled in server-side. React replaces the block when it mounts.
const BODY_MARKER = /<!--seo-body:start-->[\s\S]*?<!--seo-body:end-->/;

export function injectBody(html: string, body: string): string {
  if (!BODY_MARKER.test(html)) return html;
  const block = body ? `<!--seo-body:start-->\n${body}\n      <!--seo-body:end-->` : "";
  return html.replace(BODY_MARKER, block);
}

export function buildItemBody(kind: "paper" | "resource", row: SeoRow, meta: ItemMeta): string {
  const title = escapeHtml(text(row.title) || "Find Mabuku library item");
  const subject = escapeHtml(text(row.subject));
  const form = escapeHtml(text(row.form));
  const year = escapeHtml(row.year ? String(row.year) : "");
  const qualification = escapeHtml(text(row.qualification));
  const publisher = escapeHtml(text(row.publisher));
  const kindLabel = kind === "paper" ? "Past paper" : "Textbook";
  const metaLine = [subject, qualification, form, year, publisher].filter(Boolean).join(" · ");
  const level = qualification.startsWith("MSCE") ? "MSCE" : qualification.startsWith("JCE") ? "JCE" : "";
  const hub = level ? `<a href="/${level === "MSCE" ? "msce" : "jce"}-past-papers">${level} past papers</a>` : "";
  const description = escapeHtml(meta.description);

  return `      <style>
        .seo-item{min-height:100vh;background:#f7f1e4;color:#1c2a21;font:16px/1.65 "DM Sans",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;}
        .seo-item *{box-sizing:border-box;}
        .seo-item .wrap{max-width:860px;margin:0 auto;padding:0 20px;}
        .seo-item .bar{border-bottom:1px solid #e3d9c6;background:#fdfaf2;}
        .seo-item .bar .wrap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px 20px;}
        .seo-item .brand{font:600 18px/1 Georgia,serif;letter-spacing:.14em;text-transform:uppercase;color:#23483a;text-decoration:none;}
        .seo-item nav a{margin-left:18px;font-size:13px;font-weight:600;text-decoration:none;color:#46524a;}
        .seo-item main{padding:40px 0 52px;}
        .seo-item .crumb{font-size:13px;color:#6f7a70;margin:0 0 14px;}
        .seo-item .crumb a{color:#23483a;}
        .seo-item h1{font:600 clamp(26px,4vw,38px)/1.2 Georgia,serif;margin:0 0 12px;}
        .seo-item .meta{color:#6f7a70;font-size:14px;margin:0 0 18px;}
        .seo-item p{max-width:68ch;color:#46524a;}
        .seo-item .links{display:flex;flex-wrap:wrap;gap:10px;margin:26px 0 0;}
        .seo-item .links a{border:1px solid #23483a;border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;text-decoration:none;background:#fdfaf2;color:#23483a;}
      </style>
      <div class="seo-item">
        <header class="bar"><div class="wrap"><a class="brand" href="/">Find Mabuku</a><nav><a href="/library">Library</a><a href="/programmes">Programmes</a><a href="/about">About</a></nav></div></header>
        <main><div class="wrap">
          <p class="crumb"><a href="/">Home</a> / <a href="/library">Library</a>${hub ? ` / ${hub}` : ""} / ${title}</p>
          <p class="meta">${kindLabel}${metaLine ? ` · ${metaLine}` : ""}</p>
          <h1>${title}</h1>
          <p>${description}</p>
          <div class="links">
            <a href="${escapeHtml(meta.canonical)}">Open in the reader</a>
            <a href="/library">Browse the library</a>
            ${hub}
          </div>
        </div></main>
        <footer><div class="wrap"><p style="font-size:12px;color:#6f7a70;padding:18px 0;border-top:1px solid #e3d9c6;">Developed by Data Factory Tech Hub and Calyx Chisiza</p></div></footer>
      </div>`;
}

export function injectMeta(html: string, meta: ItemMeta): string {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const url = escapeHtml(meta.canonical);
  const ld = JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c");

  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${d}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${t}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${d}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${t}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${d}" />`);

  const urlTag = `<meta property="og:url" content="${url}" />`;
  const canonicalTag = `<link rel="canonical" href="${url}" />`;

  out = /<meta property="og:url" content="[^"]*"\s*\/?>/.test(out)
    ? out.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, urlTag)
    : out.replace(/<meta property="og:description"[^>]*\/>/, (match) => `${match}\n    ${urlTag}`);

  out = /<link rel="canonical" href="[^"]*"\s*\/?>/.test(out)
    ? out.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, canonicalTag)
    : out.replace(/<meta property="og:url"[^>]*\/>/, (match) => `${match}\n    ${canonicalTag}`);

  const crumbs = JSON.stringify(meta.breadcrumb).replace(/</g, "\\u003c");
  return out.replace(
    "</head>",
    `  <script type="application/ld+json">${ld}</script>\n  <script type="application/ld+json">${crumbs}</script>\n  </head>`,
  );
}
