// Prerenders route-specific <head> metadata for the public pages so crawlers
// see unique titles and a self-referencing canonical before JavaScript runs.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..", "dist", "public");
const site = "https://find-mabuku.vercel.app";

const pages = [
  {
    path: "/",
    title: "Free Malawi Textbooks, Past Papers & Revision Notes — Find Mabuku",
    description:
      "Read free Malawi school textbooks, past papers, syllabi and revision guides for Form 1–4. Search the library, read in the site, and save books to study offline.",
  },
  {
    path: "/library",
    title: "Library — Free Textbooks, Past Papers & Syllabi for Malawi | Find Mabuku",
    description:
      "Browse free Malawi resources for Form 1–4: past papers, textbooks, revision guides and syllabi. Filter by form and subject, then read in the site.",
  },
  {
    path: "/programmes",
    title: "Programmes & Courses in Malawi — Books by Course | Find Mabuku",
    description:
      "Browse free textbooks by university and college programme in Malawi: Education, Computing, Engineering, Health, Law, Business, Agriculture, Sciences and more. Pick your course and read the books set for it.",
  },
  {
    path: "/ai-lab",
    title: "AI Study Lab — Practice Questions from Your Books | Find Mabuku",
    description:
      "Turn the Malawi textbooks you read into original practice questions, quizzes and study plans. Free AI study aids for Form 1–4 — not leaked exam papers or mark schemes.",
  },
  {
    path: "/shop",
    title: "Mabuku Shop — Buy and Sell Textbooks, Pamphlets & Papers | Find Mabuku",
    description:
      "Buy study material from Malawian teachers and students, or sell your own book, pamphlet or paper. Pay with Airtel Money or TNM Mpamba. Sellers keep 90% of every sale.",
  },
  {
    path: "/developers",
    title: "Developers — Library API, API Explorer, SDKs & Webhooks | Find Mabuku",
    description:
      "Integrate the Find Mabuku catalogue into your school, college or system: API reference, a live API explorer, Node/PHP/Python helpers, OpenAPI spec, uploads, signed webhooks and usage limits. MK 15,000 a month.",
  },
  {
    path: "/how-it-works",
    title: "How Find Mabuku Works — Free Library, Rights Review & AI Policy",
    description:
      "How Malawi's free learning library works: rights-reviewed books, in-site reading, saving and sharing, contributing material, and the AI study lab policy.",
  },
  {
    path: "/privacy",
    title: "Privacy Policy — Find Mabuku",
    description:
      "What Find Mabuku collects, why, and the choices you have over accounts, saved books, uploads, AI study activity and advertising.",
  },
  {
    path: "/terms",
    title: "Terms & Conditions — Find Mabuku",
    description:
      "The rules for using Find Mabuku: free reading, Mabuku Plus subscriptions, wallet payments, selling with 90% commission, uploads, ads and acceptable use.",
  },
];

const template = readFileSync(join(root, "index.html"), "utf8");

const escapeHtml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function render(page) {
  const url = `${site}${page.path === "/" ? "/" : page.path}`;
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${escapeHtml(page.description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(page.title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${escapeHtml(page.description)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`);

  const head = `<link rel="canonical" href="${url}" />\n    <meta property="og:url" content="${url}" />`;
  html = html.replace(/(<meta property="og:description"[^>]*\/>)/, `$1\n    ${head}`);
  return html;
}

for (const page of pages) {
  if (page.path === "/") {
    writeFileSync(join(root, "index.html"), render(page));
    continue;
  }
  const target = join(root, page.path.slice(1), "index.html");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, render(page));
}

console.log(`[seo] prerendered ${pages.length} route heads`);
