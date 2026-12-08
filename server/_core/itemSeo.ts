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
  };

  return { title: pageTitle, description: pageDescription, canonical, jsonLd };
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

  return out.replace("</head>", `  <script type="application/ld+json">${ld}</script>\n  </head>`);
}
