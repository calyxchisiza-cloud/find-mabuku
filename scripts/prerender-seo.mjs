// Prerenders route-specific <head> metadata for the public pages so crawlers
// see unique titles and a self-referencing canonical before JavaScript runs.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..", "dist", "public");
const site = "https://findmabuku.online";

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
    path: "/about",
    title: "About Find Mabuku — Free Malawi Study Library & Team",
    description:
      "Why Find Mabuku exists, how it stays legal with open-licensed and permission-cleared books, and the team behind it: Calyx Chisiza and Data Factory Tech Hub.",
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

// ---- Keyword hub pages ---------------------------------------------------
// Standalone static pages with real content (not the SPA shell): crawlers get
// headings, paper links and FAQ answers on the first byte.
const HUBS = [
  {
    path: "/msce-past-papers",
    groups: [{ label: "MSCE papers", qualifications: ["MSCE"], limit: 60 }],
    title: "MSCE Past Papers — Free Malawi School Certificate Exam Papers | Find Mabuku",
    description:
      "Read MSCE past papers free: Mathematics, Biology, English, Chichewa and every Malawi School Certificate subject, with each paper opening in the site reader.",
    h1: "MSCE past papers",
    lede:
      "The Malawi School Certificate of Education (MSCE) is written at the end of Form 4 under the Malawi National Examinations Board. These are the MSCE papers Find Mabuku can publish or link to — read them in the site, subject by subject, and work through them year by year.",
    links: [
      { href: "/jce-past-papers", label: "JCE past papers" },
      { href: "/maneb-past-papers", label: "All MANEB papers" },
      { href: "/library?level=secondary&category=papers", label: "Browse the paper library" },
    ],
    faq: [
      ["Are these MSCE past papers free?", "Yes. Every paper on Find Mabuku opens in the site reader for free, with no account needed to read. Downloads follow the download policy shown on the library page."],
      ["Which MSCE subjects are covered?", "The library carries Mathematics, Biology, Chemistry, Physics, English, Chichewa, Geography, History, Agriculture, Business Studies, Bible Knowledge, Social and Life Skills and more. The list above is generated from what is published."],
      ["Who sets the MSCE?", "The Malawi National Examinations Board (MANEB) sets and administers the MSCE. Find Mabuku is an independent study library and is not affiliated with MANEB."],
      ["Can I read the papers on a phone?", "Yes. Papers open in a page-by-page reader that works on phones, and the Mabuku Mobile app reads the same library."],
    ],
  },
  {
    path: "/jce-past-papers",
    groups: [{ label: "JCE papers", qualifications: ["JCE"], limit: 60 }],
    title: "JCE Past Papers — Free Malawi Junior Certificate Exam Papers | Find Mabuku",
    description:
      "Read JCE past papers free for every Junior Certificate subject in Malawi. Open a Form 2 paper in the site reader and revise by subject and year.",
    h1: "JCE past papers",
    lede:
      "The Junior Certificate of Education (JCE) is written at the end of Form 2 under the Malawi National Examinations Board. Use these papers to see how JCE questions are set for each subject, then practise against the clock.",
    links: [
      { href: "/msce-past-papers", label: "MSCE past papers" },
      { href: "/maneb-past-papers", label: "All MANEB papers" },
      { href: "/library?level=secondary&category=papers", label: "Browse the paper library" },
    ],
    faq: [
      ["Are JCE past papers free to read?", "Yes. Every JCE paper in the library opens in the site reader for free; no account is needed to read."],
      ["Which form writes the JCE?", "The JCE is written at the end of Form 2. Papers listed here are from Form 2 exam sessions."],
      ["Is the JCE still written in Malawi?", "The JCE has been part of Malawi's examination system alongside the MSCE. Find Mabuku publishes the JCE papers it holds rights to, or links to the original source."],
      ["Where can I find MSCE papers too?", "Use the MSCE past papers page, or the library filters to switch between JCE and MSCE."],
    ],
  },
  {
    path: "/maneb-past-papers",
    groups: [
      { label: "MSCE papers (Form 4)", qualifications: ["MSCE"], limit: 20 },
      { label: "JCE papers (Form 2)", qualifications: ["JCE"], limit: 20 },
    ],
    title: "MANEB Past Papers — MSCE and JCE Exam Papers, Free to Read | Find Mabuku",
    description:
      "MANEB past papers for MSCE and JCE: read Malawi exam papers free by subject and year in the site reader, then check the syllabus topics behind each question.",
    h1: "MANEB past papers",
    lede:
      "MANEB — the Malawi National Examinations Board — sets the country's school examinations, including the JCE at Form 2 and the MSCE at Form 4. This page gathers the MANEB papers Find Mabuku can publish or link to. Pick an exam below, or browse the whole paper library.",
    links: [
      { href: "/msce-past-papers", label: "MSCE past papers" },
      { href: "/jce-past-papers", label: "JCE past papers" },
      { href: "/library?level=secondary&category=papers", label: "Browse the paper library" },
    ],
    faq: [
      ["Are these official MANEB papers?", "They are past examination papers that Find Mabuku either hosts with cleared rights or links to at their original source. Find Mabuku is independent and does not speak for MANEB."],
      ["Do you have marking schemes?", "Where a marking key is part of the paper set it is listed with its own title. Not every session includes one."],
      ["Can teachers use the papers in class?", "Yes — read them in class, project them, or point learners at the subject page. Each paper has its own link you can share."],
      ["How do I find a paper by subject?", "Open the paper library and filter by Level, Subject and Year, or use search on the library page."],
    ],
  },
];

const HUB_CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f7f1e4; color: #1c2a21; font: 16px/1.65 "DM Sans", -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
  a { color: #23483a; }
  .wrap { max-width: 880px; margin: 0 auto; padding: 0 20px; }
  header.site { border-bottom: 1px solid #e3d9c6; background: #fdfaf2; }
  header.site .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-top: 14px; padding-bottom: 14px; }
  .brand { font: 600 18px/1 Georgia, "Times New Roman", serif; letter-spacing: .14em; text-transform: uppercase; color: #23483a; text-decoration: none; }
  nav a { margin-left: 18px; font-size: 13px; font-weight: 600; text-decoration: none; color: #46524a; }
  nav a:hover { color: #23483a; }
  main { padding: 44px 0 56px; }
  .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #6f7a70; margin: 0 0 10px; }
  h1 { font: 600 clamp(30px, 5vw, 44px)/1.15 Georgia, "Times New Roman", serif; margin: 0 0 14px; color: #1c2a21; }
  .lede { font-size: 17px; color: #46524a; max-width: 68ch; margin: 0 0 22px; }
  .jump { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 34px; }
  .jump a { border: 1px solid #23483a; border-radius: 999px; padding: 8px 14px; font-size: 13px; font-weight: 600; text-decoration: none; background: #fdfaf2; }
  .jump a:hover { background: #23483a; color: #f7f1e4; }
  h2 { font: 600 22px/1.3 Georgia, "Times New Roman", serif; margin: 36px 0 10px; }
  h3 { font: 600 17px/1.3 Georgia, "Times New Roman", serif; margin: 26px 0 8px; color: #23483a; }
  p { margin: 0 0 14px; }
  .muted { color: #6f7a70; font-size: 14px; }
  ul.papers { list-style: none; padding: 0; margin: 0; border-top: 1px solid #e3d9c6; }
  ul.papers li { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; justify-content: space-between; padding: 11px 0; border-bottom: 1px solid #e3d9c6; }
  ul.papers a { font-weight: 600; text-decoration: none; }
  ul.papers a:hover { text-decoration: underline; text-underline-offset: 3px; }
  ul.papers span { color: #6f7a70; font-size: 13px; }
  .faq { border: 1px solid #e3d9c6; border-radius: 14px; background: #fdfaf2; padding: 6px 20px; }
  .faq details { padding: 12px 0; border-bottom: 1px solid #ece3d2; }
  .faq details:last-child { border-bottom: 0; }
  .faq summary { cursor: pointer; font-weight: 600; }
  .faq p { margin: 8px 0 0; color: #46524a; font-size: 15px; }
  footer.site { border-top: 1px solid #e3d9c6; background: #23483a; color: #e8e2d3; margin-top: 48px; }
  footer.site .wrap { padding-top: 26px; padding-bottom: 26px; font-size: 13px; }
  footer.site a { color: #f7f1e4; }
  footer.site p { margin: 0 0 8px; }
  .credit { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #b9c7b9; }
`;

function hubJsonLd(hub, url) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: hub.title,
      description: hub.description,
      url,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: "Find Mabuku", url: `${site}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Find Mabuku", item: `${site}/` },
        { "@type": "ListItem", position: 2, name: "Library", item: `${site}/library` },
        { "@type": "ListItem", position: 3, name: hub.h1, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: hub.faq.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
}

function renderHub(hub, groups) {
  const url = `${site}${hub.path}`;
  const multi = groups.length > 1;
  const list = groups
    .map((group) => {
      const rows = group.papers;
      const body = rows.length
        ? `<ul class="papers">${rows
            .map((row) => {
              const meta = [row.subject, row.year ? String(row.year) : "", row.form ? `Form ${row.form}` : ""].filter(Boolean).join(" · ");
              return `<li><a href="/read/paper/${row.id}">${escapeHtml(row.title)}</a><span>${escapeHtml(meta)}</span></li>`;
            })
            .join("")}</ul>`
        : `<p class="muted">The paper list is being refreshed. <a href="/library?level=secondary&amp;category=papers">Open the paper library</a> to browse by subject and year.</p>`;
      return multi ? `<h3>${escapeHtml(group.label)}</h3>${body}` : body;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#23483a" />
    <title>${escapeHtml(hub.title)}</title>
    <meta name="description" content="${escapeHtml(hub.description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32x32.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Find Mabuku" />
    <meta property="og:title" content="${escapeHtml(hub.title)}" />
    <meta property="og:description" content="${escapeHtml(hub.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${site}/brand/og-image.png" />
    <meta property="og:image:alt" content="Find Mabuku — free Malawi learning library" />
    <meta property="og:locale" content="en_MW" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(hub.title)}" />
    <meta name="twitter:description" content="${escapeHtml(hub.description)}" />
    <meta name="twitter:image" content="${site}/brand/og-image.png" />
    <script type="application/ld+json">${JSON.stringify(hubJsonLd(hub, url)).replace(/</g, "\\u003c")}</script>
    <style>${HUB_CSS}</style>
  </head>
  <body>
    <header class="site">
      <div class="wrap">
        <a class="brand" href="/">Find Mabuku</a>
        <nav>
          <a href="/library">Library</a>
          <a href="/programmes">Programmes</a>
          <a href="/maneb-past-papers">MANEB papers</a>
          <a href="/about">About</a>
        </nav>
      </div>
    </header>
    <main>
      <div class="wrap">
        <p class="eyebrow">Malawi past papers</p>
        <h1>${escapeHtml(hub.h1)}</h1>
        <p class="lede">${escapeHtml(hub.lede)}</p>
        <div class="jump">${hub.links.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join("")}</div>
        <h2>Papers in the library</h2>
        ${list}
        <h2>How to use these papers</h2>
        <p>Work through a paper without notes first, then mark yourself against the syllabus topics you are studying. Group papers by subject and do one session per week so you see how questions repeat across years. Where a paper includes a marking key, read it after you finish — not before.</p>
        <p>Reading is free and needs no account. <a href="/library">Open the library</a> to filter by form, subject and year, or <a href="/ai-lab">use the AI study lab</a> to turn a chapter into practice questions.</p>
        <h2>Common questions</h2>
        <div class="faq">
          ${hub.faq.map(([question, answer]) => `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("")}
        </div>
      </div>
    </main>
    <footer class="site">
      <div class="wrap">
        <p><a href="/">Find Mabuku</a> · <a href="/library">Library</a> · <a href="/msce-past-papers">MSCE papers</a> · <a href="/jce-past-papers">JCE papers</a> · <a href="/about">About</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
        <p class="credit">Developed by Data Factory Tech Hub and Calyx Chisiza</p>
      </div>
    </footer>
  </body>
</html>
`;
}

async function loadHubPapers(qualifications, limit) {
  if (!process.env.DATABASE_URL) return [];
  const mysql = (await import("mysql2/promise")).default;
  const pool = mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 2 });
  const likes = qualifications.map((qualification) => `${qualification}%`);
  try {
    const [rows] = await pool.query(
      `SELECT id, title, subject, form, year FROM papers
        WHERE status = 'published'
          AND (${likes.map(() => "qualification LIKE ?").join(" OR ")})
          AND (
            (rightsStatus IN ('permission_cleared', 'user_owned', 'public_domain') AND storageKey IS NOT NULL)
            OR (rightsStatus = 'link_only' AND sourceUrl IS NOT NULL AND storageKey IS NULL)
          )
        ORDER BY year DESC, subject ASC, title ASC
        LIMIT ?`,
      [...likes, limit],
    );
    return rows;
  } catch (error) {
    console.warn(`[seo] hub query for ${qualifications.join("/")} failed:`, error.message);
    return [];
  } finally {
    await pool.end();
  }
}

try {
  await import("dotenv/config");
} catch {
  // no .env locally: build environments already export DATABASE_URL
}

for (const hub of HUBS) {
  const groups = [];
  for (const group of hub.groups) {
    groups.push({ label: group.label, papers: await loadHubPapers(group.qualifications, group.limit) });
  }
  const target = join(root, hub.path.slice(1), "index.html");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderHub(hub, groups));
  console.log(`[seo] hub ${hub.path} with ${groups.map((group) => group.papers.length).join(" + ")} papers`);
}

console.log(`[seo] prerendered ${pages.length} route heads and ${HUBS.length} hub pages`);
