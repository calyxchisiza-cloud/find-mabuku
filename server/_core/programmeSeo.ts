// Programme pages (/programmes/<id>) are built from the same catalogue and the
// same subject→programme mapping the app uses, so a course page can never drift
// from what the library actually shows. Served by api/index.ts with CDN caching.
import { faculties, facultyLabel, programmeForItem, programmes } from "../../client/src/components/library/programmes.js";
import { listPublishedPapers, listPublishedResources } from "../db.js";

const SITE = "https://findmabuku.online";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_ITEMS = 3;
const MAX_RESOURCES = 60;
const MAX_PAPERS = 24;

type Row = Record<string, unknown>;

type ProgrammeCatalogue = Map<string, { resources: Row[]; papers: Row[] }>;

let cache: { at: number; data: ProgrammeCatalogue } | null = null;

async function loadCatalogue(): Promise<ProgrammeCatalogue> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.data;
  const [resources, papers] = await Promise.all([listPublishedResources(), listPublishedPapers()]);
  const data: ProgrammeCatalogue = new Map();
  const add = (row: Row, key: "resources" | "papers") => {
    const programme = programmeForItem({
      subject: String(row.subject ?? ""),
      qualification: row.qualification ? String(row.qualification) : null,
      form: String(row.form ?? ""),
    });
    const entry = data.get(programme) ?? { resources: [], papers: [] };
    entry[key].push(row);
    data.set(programme, entry);
  };
  for (const row of resources as Row[]) add(row, "resources");
  for (const row of papers as Row[]) add(row, "papers");
  cache = { at: Date.now(), data };
  return data;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function subjectList(entry: { resources: Row[]; papers: Row[] }) {
  const seen = new Set<string>();
  for (const row of [...entry.resources, ...entry.papers]) {
    const subject = text(row.subject);
    if (subject) seen.add(subject);
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

export type ProgrammePage = {
  id: string;
  label: string;
  faculty: string;
  blurb: string;
  resources: Row[];
  papers: Row[];
  subjects: string[];
};

function toPage(id: string, entry: { resources: Row[]; papers: Row[] }): ProgrammePage | null {
  const definition = programmes.find((programme) => programme.id === id);
  if (!definition) return null;
  const subjects = subjectList(entry);
  if (entry.resources.length + entry.papers.length < MIN_ITEMS) return null;
  return {
    id,
    label: definition.label,
    faculty: definition.faculty,
    blurb: definition.blurb,
    resources: entry.resources,
    papers: entry.papers,
    subjects,
  };
}

export async function getProgrammePage(id: string): Promise<ProgrammePage | null> {
  const data = await loadCatalogue();
  const entry = data.get(id);
  return entry ? toPage(id, entry) : null;
}

export async function listProgrammePageIds(): Promise<string[]> {
  const data = await loadCatalogue();
  return [...data.entries()]
    .filter(([id, entry]) => toPage(id, entry) !== null)
    .map(([id]) => id)
    .sort();
}

const PROGRAMME_CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f7f1e4; color: #1c2a21; font: 16px/1.65 "DM Sans", -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
  a { color: #23483a; }
  .wrap { max-width: 880px; margin: 0 auto; padding: 0 20px; }
  header.site { border-bottom: 1px solid #e3d9c6; background: #fdfaf2; }
  header.site .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-top: 14px; padding-bottom: 14px; }
  .brand { font: 600 18px/1 Georgia, "Times New Roman", serif; letter-spacing: .14em; text-transform: uppercase; color: #23483a; text-decoration: none; }
  nav a { margin-left: 18px; font-size: 13px; font-weight: 600; text-decoration: none; color: #46524a; }
  main { padding: 44px 0 56px; }
  .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #6f7a70; margin: 0 0 10px; }
  h1 { font: 600 clamp(30px, 5vw, 44px)/1.15 Georgia, "Times New Roman", serif; margin: 0 0 14px; }
  .lede { font-size: 17px; color: #46524a; max-width: 68ch; margin: 0 0 22px; }
  .jump { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 30px; }
  .jump a { border: 1px solid #23483a; border-radius: 999px; padding: 8px 14px; font-size: 13px; font-weight: 600; text-decoration: none; background: #fdfaf2; }
  h2 { font: 600 22px/1.3 Georgia, "Times New Roman", serif; margin: 34px 0 10px; }
  ul.papers { list-style: none; padding: 0; margin: 0; border-top: 1px solid #e3d9c6; }
  ul.papers li { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; justify-content: space-between; padding: 11px 0; border-bottom: 1px solid #e3d9c6; }
  ul.papers a { font-weight: 600; text-decoration: none; }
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

function listRows(rows: Row[], kind: "paper" | "resource", includeForm: boolean) {
  return rows
    .map((row) => {
      const detail = [includeForm && text(row.form) ? `Form ${text(row.form)}` : "", text(row.qualification), row.year ? String(row.year) : "", text(row.publisher)]
        .filter(Boolean)
        .join(" · ");
      return `<li><a href="/read/${kind}/${Number(row.id)}">${escapeHtml(text(row.title))}</a><span>${escapeHtml(detail)}</span></li>`;
    })
    .join("");
}

export function buildProgrammePageHtml(page: ProgrammePage, availableIds: string[]): string {
  const url = `${SITE}/programmes/${page.id}`;
  const faculty = facultyLabel(page.faculty);
  const total = page.resources.length + page.papers.length;
  const title = `${page.label} Books — Free Malawi Course Library | Find Mabuku`;
  const description = `Read free ${page.label} books on Find Mabuku: ${total} titles${page.subjects.length ? ` across ${page.subjects.slice(0, 5).join(", ")}` : ""}, each opening in the site reader.`;
  const available = new Set(availableIds);
  const siblings = programmes
    .filter((programme) => programme.faculty === page.faculty && programme.id !== page.id && available.has(programme.id))
    .map((programme) => `<a href="/programmes/${programme.id}">${escapeHtml(programme.label)}</a>`)
    .join("");
  const facultyLinks = faculties
    .map((entry) => `<a href="/programmes#faculty-${entry.id}">${escapeHtml(entry.label)}</a>`)
    .join("");
  const resources = page.resources.slice(0, MAX_RESOURCES);
  const papers = page.papers.slice(0, MAX_PAPERS);
  const faq: Array<[string, string]> = [
    [`Are ${page.label} books free?`, "Yes. Every book on this page opens in the site reader for free and needs no account. Downloads follow the download policy shown on the library page."],
    [
      `Which subjects does ${page.label} cover?`,
      page.subjects.length
        ? `${page.subjects.slice(0, 10).join(", ")}${page.subjects.length > 10 ? " and more" : ""}. The list is generated from the books currently published in the library.`
        : "The library is still gathering titles for this programme. Browse the whole library to see what is available now.",
    ],
    ["Can I read these books on a phone?", "Yes. The reader works on phones, and the Mabuku app reads the same library and can keep titles for offline study."],
  ];
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url,
      inLanguage: "en",
      about: { "@type": "Thing", name: `${page.label} books` },
      isPartOf: { "@type": "WebSite", name: "Find Mabuku", url: `${SITE}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Find Mabuku", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Programmes", item: `${SITE}/programmes` },
        { "@type": "ListItem", position: 3, name: `${page.label} books`, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#23483a" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32x32.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Find Mabuku" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${SITE}/brand/og-image.png" />
    <meta property="og:image:alt" content="Find Mabuku — free Malawi learning library" />
    <meta property="og:locale" content="en_MW" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${SITE}/brand/og-image.png" />
    <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
    <style>${PROGRAMME_CSS}</style>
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
        <p class="eyebrow">${escapeHtml(faculty)} · Programme</p>
        <h1>${escapeHtml(page.label)} books</h1>
        <p class="lede">${escapeHtml(page.blurb)}. These are the ${total} free titles Find Mabuku holds for this programme${page.subjects.length ? `, covering ${page.subjects.slice(0, 6).join(", ")}` : ""} — open any book in the site reader.</p>
        <div class="jump">
          <a href="/programmes">All programmes</a>
          <a href="/library">Browse the library</a>
          <a href="/msce-past-papers">MSCE past papers</a>
        </div>
        ${resources.length ? `<h2>Books for ${escapeHtml(page.label)}</h2>\n        <ul class="papers">${listRows(resources, "resource", false)}</ul>` : ""}
        ${papers.length ? `<h2>Papers in this programme</h2>\n        <ul class="papers">${listRows(papers, "paper", true)}</ul>\n        <p class="lede">Papers also live on the exam hubs: <a href="/msce-past-papers">MSCE past papers</a> and <a href="/jce-past-papers">JCE past papers</a>.</p>` : ""}
        <h2>Common questions</h2>
        <div class="faq">
          ${faq.map(([question, answer]) => `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("")}
        </div>
        <h2>Faculties</h2>
        <div class="jump">${facultyLinks}</div>
        ${siblings ? `<h2>Other ${escapeHtml(faculty)} programmes</h2>\n        <div class="jump">${siblings}</div>` : ""}
      </div>
    </main>
    <footer class="site">
      <div class="wrap">
        <p><a href="/">Find Mabuku</a> · <a href="/library">Library</a> · <a href="/programmes">Programmes</a> · <a href="/msce-past-papers">MSCE papers</a> · <a href="/jce-past-papers">JCE papers</a> · <a href="/about">About</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
        <p class="credit">Developed by Data Factory Tech Hub and Calyx Chisiza</p>
      </div>
    </footer>
  </body>
</html>
`;
}
