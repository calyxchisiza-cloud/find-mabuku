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
    path: "/support",
    title: "Support Find Mabuku — Buy the Library a Coffee",
    description:
      "Help keep Find Mabuku free for Malawi's learners. Give any amount with Airtel Money or TNM Mpamba through PayChangu.",
  },
  {
    path: "/donate",
    title: "Donate to Find Mabuku — Support Free Learning in Malawi",
    description:
      "Donate any amount to keep Find Mabuku online. Pay with Airtel Money or TNM Mpamba. Reading stays free for every learner.",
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

// ---- Body shells for the SPA routes --------------------------------------
// The client is a createRoot app, so anything inside #root is replaced when
// React mounts. Writing real headings, copy and links there means crawlers see
// a complete page on the first byte instead of an empty shell, and a visitor
// sees the brand before the JS bundle finishes.
const SHELL_MARKER = "<!--seo-body:start--><!--seo-body:end-->";

const SHELL_CSS = `
.seo-shell{min-height:100vh;background:#f7f1e4;color:#1c2a21;font:16px/1.65 "DM Sans",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;}
.seo-shell,.seo-shell *{box-sizing:border-box;}
.seo-shell .seo-wrap{max-width:920px;margin:0 auto;padding:0 20px;}
.seo-shell .seo-bar{border-bottom:1px solid #e3d9c6;background:#fdfaf2;}
.seo-shell .seo-bar .seo-wrap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding-top:14px;padding-bottom:14px;}
.seo-shell .seo-brand{font:600 18px/1 Georgia,"Times New Roman",serif;letter-spacing:.14em;text-transform:uppercase;color:#23483a;text-decoration:none;}
.seo-shell nav a{margin-left:18px;font-size:13px;font-weight:600;text-decoration:none;color:#46524a;}
.seo-shell main{padding:44px 0 56px;}
.seo-shell .seo-eyebrow{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#6f7a70;margin:0 0 10px;}
.seo-shell h1{font:600 clamp(30px,5vw,44px)/1.15 Georgia,"Times New Roman",serif;margin:0 0 14px;color:#1c2a21;}
.seo-shell .seo-lede{font-size:17px;color:#46524a;max-width:68ch;margin:0 0 22px;}
.seo-shell .seo-links{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 30px;}
.seo-shell .seo-links a{border:1px solid #23483a;border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;text-decoration:none;background:#fdfaf2;color:#23483a;}
.seo-shell .seo-links a:hover{background:#23483a;color:#f7f1e4;}
.seo-shell h2{font:600 22px/1.3 Georgia,"Times New Roman",serif;margin:32px 0 10px;}
.seo-shell p{margin:0 0 14px;}
.seo-shell footer{border-top:1px solid #e3d9c6;background:#23483a;color:#e8e2d3;margin-top:40px;}
.seo-shell footer .seo-wrap{padding-top:22px;padding-bottom:22px;font-size:13px;}
.seo-shell footer a{color:#f7f1e4;}
.seo-shell .seo-credit{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#b9c7b9;margin:8px 0 0;}
`;

const SHELLS = {
  "/": {
    eyebrow: "Free Malawi study library",
    h1: "Free textbooks, past papers and revision notes for Malawi",
    lede:
      "Find Mabuku is a free study library for Malawian learners. Read Form 1–4 textbooks, MSCE and JCE past papers, syllabi and revision notes in the site or in the Mabuku app — no account needed to read.",
    links: [
      ["/library", "Browse the library"],
      ["/msce-past-papers", "MSCE past papers"],
      ["/jce-past-papers", "JCE past papers"],
      ["/form-1-textbooks", "Form 1 textbooks"],
      ["/form-2-textbooks", "Form 2 textbooks"],
      ["/form-3-textbooks", "Form 3 textbooks"],
      ["/form-4-textbooks", "Form 4 textbooks"],
      ["/programmes", "Programme books"],
      ["/ai-lab", "AI study lab"],
    ],
    sections: [
      [
        "Past papers by level",
        "The MSCE is written at the end of Form 4 and the JCE at the end of Form 2, both set by the Malawi National Examinations Board. Every paper Find Mabuku can publish or link to opens in the site reader, grouped by subject and year.",
      ],
      [
        "Textbooks by form",
        "The library carries textbooks, revision guides and syllabi for Form 1 through Form 4, plus open-licensed university books grouped by the programme they are set for.",
      ],
      [
        "Read free, keep what matters",
        "Reading is free and needs no account. Sign in to save a book, keep your place in the reader, or save a title for offline study in the Mabuku app.",
      ],
    ],
  },
  "/library": {
    eyebrow: "The library",
    h1: "Everything you need to study.",
    lede:
      "Browse free Malawi textbooks, past papers, syllabi and revision guides for Form 1–4. Filter by form, subject and level, then open any title in the site reader.",
    links: [
      ["/form-1-textbooks", "Form 1 textbooks"],
      ["/form-2-textbooks", "Form 2 textbooks"],
      ["/form-3-textbooks", "Form 3 textbooks"],
      ["/form-4-textbooks", "Form 4 textbooks"],
      ["/msce-past-papers", "MSCE past papers"],
      ["/jce-past-papers", "JCE past papers"],
      ["/programmes", "Programme books"],
    ],
    sections: [
      [
        "Filter by form and subject",
        "The library is organised the way the school year is: pick a form, then a subject, then whether you want a textbook, a paper or a revision guide. Every record shows its form, subject, publisher and year.",
      ],
      [
        "Reading, saving and offline study",
        "Papers and books open in a page-by-page reader that works on a phone. Signed-in learners can save titles and keep their place; the Mabuku app reads the same catalogue offline.",
      ],
    ],
  },
  "/programmes": {
    eyebrow: "University and college",
    h1: "Books for the course you actually study.",
    lede:
      "Browse free textbooks by university and college programme in Malawi — Education, Computing, Engineering, Health, Law, Business, Agriculture, Sciences and more. Pick a course and read the books set for it.",
    links: [
      ["/library", "Browse every book"],
      ["/textbooks/mathematics", "Mathematics books"],
      ["/textbooks/biology", "Biology books"],
      ["/textbooks/chemistry", "Chemistry books"],
      ["/textbooks/physics", "Physics books"],
      ["/about", "About the library"],
    ],
    sections: [
      [
        "Mapped to the course, not just the subject",
        "Each programme groups the open-licensed and permission-cleared books that cover its core subjects, so a student in Nursing, Law or Computer Science starts from the reading list for their course rather than a general shelf.",
      ],
      [
        "Free to read, legal to share",
        "Every book on Find Mabuku is hosted with cleared rights or published under an open licence. Reading is free, and the same catalogue is available in the Mabuku app.",
      ],
    ],
  },
  "/about": {
    eyebrow: "About Find Mabuku",
    h1: "A free library built for Malawi's learners.",
    lede:
      "Find Mabuku exists to put readable, legal study material in front of every Malawian learner — open-licensed books, permission-cleared textbooks and past papers, and clear guidance on what is free to use.",
    links: [
      ["/library", "Browse the library"],
      ["/how-it-works", "How it works"],
      ["/terms", "Terms"],
    ],
    sections: [
      [
        "Built by Data Factory Tech Hub",
        "Find Mabuku is developed by Data Factory Tech Hub together with Calyx Chisiza, and is independent of the Malawi National Examinations Board and of any publisher whose books appear in the library.",
      ],
      [
        "Rights first",
        "A title is only published when it is openly licensed, in the public domain, or cleared with the rights holder. Where a paper can only be linked, the catalogue points to the original source instead of copying the file.",
      ],
    ],
  },
  "/support": {
    eyebrow: "Support",
    h1: "Keep the library free.",
    lede:
      "Reading stays free. If Find Mabuku has helped you revise, a small gift helps pay for hosting, past papers and the app — any amount you can manage with Airtel Money or TNM Mpamba.",
    links: [
      ["/support", "Give now"],
      ["/library", "Browse the library"],
      ["/about", "About Find Mabuku"],
    ],
    sections: [
      [
        "How to give",
        "Open this page on your phone, choose an amount, pick Airtel Money or TNM Mpamba, enter your number and approve the PayChangu prompt. No account is required.",
      ],
      [
        "Share this link",
        "Send https://findmabuku.online/support to anyone who wants to contribute. The same page also lives at /donate.",
      ],
    ],
  },
  "/donate": {
    eyebrow: "Donate",
    h1: "Support Find Mabuku.",
    lede:
      "Donate any amount to keep Malawi's free learning library online. Pay with Airtel Money or TNM Mpamba — this is a gift, not a subscription.",
    links: [
      ["/support", "Open the support form"],
      ["/library", "Browse the library"],
    ],
    sections: [
      [
        "What your gift pays for",
        "Hosting, storage for past papers and books, and keeping the website and app available to learners across Malawi.",
      ],
    ],
  },
  "/ai-lab": {
    eyebrow: "AI study lab",
    h1: "Practise with a coach, not a cheat sheet.",
    lede:
      "Turn the Malawi textbooks you read into original practice questions, quizzes and study plans. The AI study lab is a free revision aid for Form 1–4 learners — not leaked exam papers or mark schemes.",
    links: [
      ["/library", "Browse the library"],
      ["/msce-past-papers", "MSCE past papers"],
      ["/jce-past-papers", "JCE past papers"],
    ],
    sections: [
      [
        "How it helps",
        "Pick a chapter or topic you have read, and the lab writes fresh questions in the style of the syllabus so you can test yourself before an exam. Answers come with an explanation, so a wrong answer becomes a revision note.",
      ],
      [
        "What it will not do",
        "The lab does not reproduce live exam papers or mark schemes, and it does not replace reading the set text. It is a practice tool for material already in the library.",
      ],
    ],
  },
  "/how-it-works": {
    eyebrow: "How Find Mabuku works",
    h1: "A library you can trust, and a shelf you can grow.",
    lede:
      "How Malawi's free learning library works: rights-reviewed books, in-site reading, saving and sharing, contributing material, and the AI study lab policy.",
    links: [
      ["/library", "Browse the library"],
      ["/about", "About the library"],
      ["/developers", "Developers"],
    ],
    sections: [
      [
        "Every title is reviewed",
        "Books are added from open licences (Creative Commons and public domain) or with the rights holder's permission. Each record keeps its source, licence and rights status so a reader can see why a title is available.",
      ],
      [
        "Reading, saving and sharing",
        "Open a book or paper in the reader, save it to your account, or share a link. Downloads follow the policy shown on the page, and learners can save titles for offline study in the Mabuku app.",
      ],
    ],
  },
  "/developers": {
    eyebrow: "Developers",
    h1: "Put the Mabuku library inside your own system.",
    lede:
      "Integrate the Find Mabuku catalogue into your school, college or system: API reference, a live API explorer, Node/PHP/Python helpers, OpenAPI spec, uploads, signed webhooks and usage limits.",
    links: [
      ["/library", "Browse the library"],
      ["/about", "About the library"],
      ["/terms", "Terms"],
    ],
    sections: [
      [
        "One catalogue, many clients",
        "The same library that powers the website and the Mabuku app is available through a REST API, so a school portal, library kiosk or study app can search the catalogue, open a book and receive updates through webhooks.",
      ],
      [
        "Built for low bandwidth",
        "Responses are paginated and sized for slow connections, with direct links to the hosted files so a client can stream a book rather than download the whole catalogue.",
      ],
    ],
  },
  "/privacy": {
    eyebrow: "Privacy",
    h1: "Privacy policy",
    lede:
      "What Find Mabuku collects, why, and the choices you have over accounts, saved books, uploads, AI study activity and advertising.",
    links: [
      ["/terms", "Terms & conditions"],
      ["/about", "About the library"],
    ],
    sections: [],
  },
  "/terms": {
    eyebrow: "Terms",
    h1: "Terms & conditions",
    lede:
      "The rules for using Find Mabuku: free reading, Mabuku Plus subscriptions, wallet payments, selling with 90% commission, uploads, ads and acceptable use.",
    links: [
      ["/privacy", "Privacy policy"],
      ["/about", "About the library"],
    ],
    sections: [],
  },
};

function renderShell(shell) {
  const links = shell.links.map(([href, label]) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join("");
  const sections = shell.sections
    .map(([heading, copy]) => `<h2>${escapeHtml(heading)}</h2>\n        <p>${escapeHtml(copy)}</p>`)
    .join("\n        ");
  return `<!--seo-body:start-->
      <style>${SHELL_CSS}</style>
      <div class="seo-shell">
        <header class="seo-bar">
          <div class="seo-wrap">
            <a class="seo-brand" href="/">Find Mabuku</a>
            <nav>
              <a href="/library">Library</a>
              <a href="/programmes">Programmes</a>
              <a href="/maneb-past-papers">MANEB papers</a>
              <a href="/about">About</a>
            </nav>
          </div>
        </header>
        <main>
          <div class="seo-wrap">
            <p class="seo-eyebrow">${escapeHtml(shell.eyebrow)}</p>
            <h1>${escapeHtml(shell.h1)}</h1>
            <p class="seo-lede">${escapeHtml(shell.lede)}</p>
            <div class="seo-links">${links}</div>
            ${sections}
          </div>
        </main>
        <footer>
          <div class="seo-wrap">
            <p><a href="/">Find Mabuku</a> · <a href="/library">Library</a> · <a href="/msce-past-papers">MSCE papers</a> · <a href="/jce-past-papers">JCE papers</a> · <a href="/about">About</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
            <p class="seo-credit">Developed by Data Factory Tech Hub and Calyx Chisiza</p>
          </div>
        </footer>
      </div>
      <!--seo-body:end-->`;
}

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

  const shell = SHELLS[page.path];
  if (shell) {
    const block = renderShell(shell);
    html = html.includes(SHELL_MARKER)
      ? html.replace(SHELL_MARKER, block)
      : html.replace('<div id="root"></div>', `<div id="root">${block}</div>`);
  }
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

// ---- Subject pages -------------------------------------------------------
// One static page per exam subject ("/msce-past-papers/mathematics") so each
// long-tail query ("MSCE mathematics past papers") has its own crawlable page
// with the real paper list. Subjects with fewer papers than this stay only on
// the level hub to avoid thin pages.
const SUBJECT_MIN_PAPERS = 5;

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SUBJECT_NOTES = {
  Mathematics: "The papers test algebra, geometry, trigonometry, statistics and probability. Work each question by hand before checking the marking key so the method, not just the answer, is what you learn.",
  "Additional Mathematics": "This paper extends the core syllabus into calculus, matrices, vectors and harder algebra, so it rewards steady practice with multi-step problems.",
  English: "English papers combine comprehension, summary writing, language use and composition. Time each section in practice, because running out of time on the composition is where most marks are lost.",
  Chichewa: "Chichewa papers cover comprehension, galamala (grammar), idioms and composition. Read the set passages closely and practise writing in the expected register.",
  Biology: "Biology papers mix multiple-choice, structured and essay questions on cells, genetics, ecology, reproduction and human biology. Learn the labelled diagrams that recur every year.",
  Chemistry: "Chemistry papers test reactions, moles and calculations, organic chemistry and practical skills. Write balanced equations from memory until they are automatic.",
  Physics: "Physics papers cover mechanics, electricity, waves, heat and modern physics. Most marks come from showing the formula, the substitution and the unit, so practise full workings.",
  Geography: "Geography papers combine physical, human and map-work questions. Practise reading maps and interpreting climate and population data before the essay sections.",
  History: "History papers ask for source work and essays on Malawi, African and world history. Plan each essay around dates, causes and consequences rather than retelling the story.",
  Agriculture: "Agriculture papers cover crop and animal production, farm management and practical questions. Link every answer back to a real farm situation in Malawi.",
  "Business Studies": "Business Studies papers cover business ownership, accounting, marketing and economics. Practise the calculations and the definitions that come up in every session.",
  "Bible Knowledge": "Bible Knowledge papers test the set texts, themes and characters. Quote the passages accurately and answer the question asked, not a summary of the book.",
  "Social and Life Skills": "Social and Life Skills papers ask about health, citizenship, relationships and everyday decisions. Use the examples from the syllabus rather than general knowledge.",
  French: "French papers test listening, reading, grammar and writing. Build vocabulary and practise the written response under time.",
  "Computer Studies": "Computer Studies papers cover hardware, software, data, networks and problem solving. Learn the terms precisely and practise tracing algorithms by hand.",
  "Home Economics": "Home Economics papers cover food and nutrition, clothing, home management and practical skills. Use specific examples from the syllabus in the long answers.",
};

function subjectNote(subject) {
  return SUBJECT_NOTES[subject] || `The papers follow the Malawi syllabus for ${subject}, so the questions repeat in style from year to year.`;
}

async function loadLevelPapers(level, limit = 5000) {
  if (!process.env.DATABASE_URL) return [];
  const mysql = (await import("mysql2/promise")).default;
  const pool = mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 2 });
  try {
    const [rows] = await pool.query(
      `SELECT id, title, subject, form, year, qualification FROM papers
        WHERE status = 'published'
          AND qualification LIKE ?
          AND subject IS NOT NULL AND subject <> ''
          AND (
            (rightsStatus IN ('permission_cleared', 'user_owned', 'public_domain') AND storageKey IS NOT NULL)
            OR (rightsStatus = 'link_only' AND sourceUrl IS NOT NULL AND storageKey IS NULL)
          )
        ORDER BY year DESC, subject ASC, title ASC
        LIMIT ?`,
      [`${level}%`, limit],
    );
    return rows;
  } catch (error) {
    console.warn(`[seo] subject query for ${level} failed:`, error.message);
    return [];
  } finally {
    await pool.end();
  }
}

async function buildSubjectPages(level) {
  const papers = await loadLevelPapers(level);
  const bySubject = new Map();
  for (const paper of papers) {
    const subject = String(paper.subject || "").trim();
    if (!subject) continue;
    const rows = bySubject.get(subject) ?? [];
    rows.push(paper);
    bySubject.set(subject, rows);
  }
  const pages = [];
  for (const [subject, rows] of [...bySubject.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
    if (rows.length < SUBJECT_MIN_PAPERS) continue;
    const years = rows.map((row) => Number(row.year)).filter((year) => Number.isFinite(year) && year > 1900);
    pages.push({
      level,
      subject,
      slug: slugify(subject),
      papers: rows,
      count: rows.length,
      firstYear: years.length ? Math.min(...years) : null,
      lastYear: years.length ? Math.max(...years) : null,
    });
  }
  return pages;
}

const LEVEL_PATH = { MSCE: "/msce-past-papers", JCE: "/jce-past-papers" };
const LEVEL_FORM = { MSCE: "4", JCE: "2" };

function subjectPageMeta(page) {
  const level = page.level;
  const years = page.firstYear && page.lastYear ? (page.firstYear === page.lastYear ? `${page.firstYear}` : `${page.firstYear}–${page.lastYear}`) : "";
  return {
    title: `${level} ${page.subject} Past Papers — Free Malawi Exam Papers | Find Mabuku`,
    description:
      `Read ${level} ${page.subject} past papers free on Find Mabuku: ${page.count} ${level} papers${years ? ` from ${years}` : ""}, each opening in the site reader. Work through them year by year.`,
    h1: `${level} ${page.subject} past papers`,
    path: `${LEVEL_PATH[level]}/${page.slug}`,
  };
}

function subjectJsonLd(page, meta, url) {
  const years = page.firstYear && page.lastYear ? (page.firstYear === page.lastYear ? `${page.firstYear}` : `${page.firstYear}–${page.lastYear}`) : "";
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: meta.title,
      description: meta.description,
      url,
      inLanguage: "en",
      about: { "@type": "Thing", name: `${page.subject} past papers` },
      educationalLevel: `Form ${LEVEL_FORM[page.level]}`,
      isPartOf: { "@type": "WebSite", name: "Find Mabuku", url: `${site}/` },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Find Mabuku", item: `${site}/` },
        { "@type": "ListItem", position: 2, name: `${page.level} past papers`, item: `${site}${LEVEL_PATH[page.level]}` },
        { "@type": "ListItem", position: 3, name: meta.h1, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: subjectFaq(page, years).map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
}

function subjectFaq(page, years) {
  return [
    [
      `Are these ${page.level} ${page.subject} past papers free?`,
      "Yes. Every paper on this page opens in the site reader for free and needs no account. Downloads follow the download policy shown on the library page.",
    ],
    [
      `Which ${page.subject} papers are covered?`,
      years
        ? `The papers above run from ${years}. The list is generated from what is published in the Find Mabuku library, so it grows as more papers are cleared.`
        : "The list above is generated from what is published in the Find Mabuku library, so it grows as more papers are cleared.",
    ],
    [
      `Where can I find ${page.level} papers for other subjects?`,
      `Open the ${page.level} past papers page to move between subjects, or use the library to filter by level, year and subject.`,
    ],
  ];
}

function renderSubjectPage(page, siblings, counterpart) {
  const meta = subjectPageMeta(page);
  const url = `${site}${meta.path}`;
  const years = page.firstYear && page.lastYear ? (page.firstYear === page.lastYear ? `${page.firstYear}` : `${page.firstYear}–${page.lastYear}`) : "";
  const siblingLinks = siblings
    .filter((sibling) => sibling.slug !== page.slug)
    .map((sibling) => `<a href="${LEVEL_PATH[sibling.level]}/${sibling.slug}">${escapeHtml(sibling.subject)}</a>`)
    .join("");
  const jump = [
    { href: LEVEL_PATH[page.level], label: `All ${page.level} past papers` },
    counterpart ? { href: `${LEVEL_PATH[counterpart.level]}/${counterpart.slug}`, label: `${counterpart.level} ${page.subject} papers` } : null,
    { href: `/library?level=secondary&subject=${encodeURIComponent(page.subject)}`, label: `Library: ${page.subject}` },
    { href: "/ai-lab", label: "AI study lab" },
  ].filter(Boolean);
  const rows = page.papers
    .map((row) => {
      const detail = [row.year ? String(row.year) : "", row.form ? `Form ${row.form}` : "", row.qualification].filter(Boolean).join(" · ");
      return `<li><a href="/read/paper/${row.id}">${escapeHtml(row.title)}</a><span>${escapeHtml(detail)}</span></li>`;
    })
    .join("");
  const faq = subjectFaq(page, years);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#23483a" />
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32x32.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Find Mabuku" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${site}/brand/og-image.png" />
    <meta property="og:image:alt" content="Find Mabuku — free Malawi learning library" />
    <meta property="og:locale" content="en_MW" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    <meta name="twitter:image" content="${site}/brand/og-image.png" />
    <script type="application/ld+json">${JSON.stringify(subjectJsonLd(page, meta, url)).replace(/</g, "\\u003c")}</script>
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
        <p class="eyebrow">${page.level} · Form ${LEVEL_FORM[page.level]}</p>
        <h1>${escapeHtml(meta.h1)}</h1>
        <p class="lede">${escapeHtml(page.subject)} is examined at the end of Form ${LEVEL_FORM[page.level]} in Malawi. Below are the ${page.count} ${page.level} ${escapeHtml(page.subject)} papers Find Mabuku can publish or link to${years ? ` (${years})` : ""} — open any paper in the site reader and work through it year by year.</p>
        <p class="lede">${escapeHtml(subjectNote(page.subject))}</p>
        <div class="jump">${jump.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join("")}</div>
        <h2>${escapeHtml(meta.h1)}</h2>
        <ul class="papers">${rows}</ul>
        <h2>How to revise ${escapeHtml(page.subject)}</h2>
        <p>Sit one paper in the time allowed without notes, then mark it against the syllabus topics you are studying and keep a list of every question where you lost marks. Repeat that paper a month later — the second attempt shows what actually stuck. Reading is free and needs no account.</p>
        <h2>Common questions</h2>
        <div class="faq">
          ${faq.map(([question, answer]) => `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("")}
        </div>
        <h2>Other ${page.level} subjects</h2>
        <div class="jump">${siblingLinks}</div>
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

// ---- Textbook pages ------------------------------------------------------
// Form 1–4 pages and per-subject book pages, built from the same hosted,
// rights-cleared resources the library serves. Subjects need this many hosted
// books before they get their own page; the others stay in the library filter.
const TEXTBOOK_MIN_RESOURCES = 8;

function formNumbers(value) {
  const text = String(value || "").toLowerCase().replace(/[–—]/g, "-");
  const match = /forms?\s*([1-4])(?:\s*(?:-|to|&|and)\s*([1-4]))?/.exec(text);
  if (!match) return [];
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  const numbers = [];
  for (let n = Math.min(start, end); n <= Math.max(start, end); n += 1) numbers.push(n);
  return numbers;
}

async function loadResources() {
  if (!process.env.DATABASE_URL) return [];
  const mysql = (await import("mysql2/promise")).default;
  const pool = mysql.createPool({ uri: process.env.DATABASE_URL, connectionLimit: 2 });
  try {
    const [rows] = await pool.query(
      `SELECT id, title, subject, form, qualification, resourceType, publisher, year
        FROM educationalResources
        WHERE status = 'published'
          AND rightsStatus IN ('permission_cleared', 'user_owned', 'public_domain')
          AND storageKey IS NOT NULL
        ORDER BY subject ASC, title ASC
        LIMIT 5000`,
    );
    return rows;
  } catch (error) {
    console.warn("[seo] resource query failed:", error.message);
    return [];
  } finally {
    await pool.end();
  }
}

const FORM_NOTES = {
  1: "Form 1 opens the four-year MSCE cycle. Use these books alongside your class notes to build the basics in each subject, then practise with JCE-style questions at the end of Form 2.",
  2: "Form 2 ends with the Junior Certificate of Education. These books cover the JCE syllabus, so work through the chapters for each subject before moving on to the JCE papers.",
  3: "Form 3 begins the MSCE syllabus proper. Read a chapter, then answer the end-of-chapter questions without notes — that is the habit that carries into Form 4.",
  4: "Form 4 ends with the MSCE. Use these books to revise the full syllabus, and sit MSCE past papers under timed conditions once each topic is covered.",
};

function textbookMeta(data) {
  return {
    title: data.title,
    description: data.description,
    h1: data.h1,
    path: data.path,
  };
}

function textbookJsonLd(data, url) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: data.title,
      description: data.description,
      url,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: "Find Mabuku", url: `${site}/` },
      ...(data.form ? { educationalLevel: `Form ${data.form}` } : {}),
      ...(data.subject ? { about: { "@type": "Thing", name: data.subject } } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Find Mabuku", item: `${site}/` },
        { "@type": "ListItem", position: 2, name: "Library", item: `${site}/library` },
        { "@type": "ListItem", position: 3, name: data.h1, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: data.faq.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
}

function renderTextbookPage(data) {
  const meta = textbookMeta(data);
  const url = `${site}${meta.path}`;
  const groups = data.groups
    .map((group) => {
      const rows = group.items
        .map((item) => `<li><a href="/read/resource/${item.id}">${escapeHtml(item.title)}</a><span>${escapeHtml(item.detail)}</span></li>`)
        .join("");
      return `${group.label ? `<h3>${escapeHtml(group.label)}</h3>` : ""}<ul class="papers">${rows}</ul>`;
    })
    .join("");
  const siblings = data.siblings.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join("");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#23483a" />
    <title>${escapeHtml(meta.title)}</title>
    <meta name="description" content="${escapeHtml(meta.description)}" />
    <link rel="canonical" href="${url}" />
    <link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32x32.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Find Mabuku" />
    <meta property="og:title" content="${escapeHtml(meta.title)}" />
    <meta property="og:description" content="${escapeHtml(meta.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${site}/brand/og-image.png" />
    <meta property="og:image:alt" content="Find Mabuku — free Malawi learning library" />
    <meta property="og:locale" content="en_MW" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />
    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />
    <meta name="twitter:image" content="${site}/brand/og-image.png" />
    <script type="application/ld+json">${JSON.stringify(textbookJsonLd(data, url)).replace(/</g, "\\u003c")}</script>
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
        <p class="eyebrow">${escapeHtml(data.eyebrow)}</p>
        <h1>${escapeHtml(meta.h1)}</h1>
        <p class="lede">${escapeHtml(data.lede)}</p>
        <p class="lede">${escapeHtml(data.note)}</p>
        <div class="jump">${data.links.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join("")}</div>
        <h2>${escapeHtml(data.listHeading)}</h2>
        ${groups}
        <h2>Common questions</h2>
        <div class="faq">
          ${data.faq.map(([question, answer]) => `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("")}
        </div>
        <h2>${escapeHtml(data.siblingsHeading)}</h2>
        <div class="jump">${siblings}</div>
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

function detailFor(row, { includeForm }) {
  const parts = [];
  if (includeForm) {
    const numbers = formNumbers(row.form || row.qualification);
    if (numbers.length === 1) parts.push(`Form ${numbers[0]}`);
    else if (numbers.length > 1) parts.push(`Forms ${numbers[0]}–${numbers[numbers.length - 1]}`);
  }
  if (row.resourceType) parts.push(String(row.resourceType).replace(/_/g, " "));
  if (row.publisher) parts.push(row.publisher);
  if (row.year) parts.push(String(row.year));
  return parts.join(" · ");
}

function buildFormPages(resources, subjectLinks) {
  const pages = [];
  for (let form = 1; form <= 4; form += 1) {
    const rows = resources.filter((row) => formNumbers(row.form || row.qualification).includes(form));
    if (!rows.length) continue;
    const bySubject = new Map();
    for (const row of rows) {
      const subject = String(row.subject || "").trim() || "General";
      const list = bySubject.get(subject) ?? [];
      list.push(row);
      bySubject.set(subject, list);
    }
    const subjects = [...bySubject.keys()].sort((a, b) => a.localeCompare(b));
    pages.push({
      form,
      path: `/form-${form}-textbooks`,
      title: `Form ${form} Textbooks — Free Malawi School Books | Find Mabuku`,
      description: `Read free Form ${form} textbooks, revision guides and syllabi for Malawi. ${rows.length} books across ${subjects.length} subjects, each opening in the site reader.`,
      h1: `Form ${form} textbooks`,
      eyebrow: `Form ${form} · Secondary school`,
      lede: `These are the ${rows.length} Form ${form} books and study guides Find Mabuku can publish — textbooks, revision notes and syllabi across ${subjects.length} subjects, each opening in the site reader.`,
      note: FORM_NOTES[form],
      listHeading: `Form ${form} books by subject`,
      groups: subjects.map((subject) => ({
        label: subject,
        items: bySubject.get(subject).map((row) => ({ id: row.id, title: row.title, detail: detailFor(row, { includeForm: false }) })),
      })),
      faq: [
        [`Are these Form ${form} textbooks free?`, "Yes. Every book on this page opens in the site reader for free and needs no account. Downloads follow the download policy shown on the library page."],
        [`Which Form ${form} subjects are covered?`, `${subjects.join(", ")}. The list is generated from what is published in the Find Mabuku library, so it grows as more books are cleared.`],
        ["Can I read on a phone or offline?", "Yes. The reader works on phones, and signed-in learners can use the Mabuku app to save titles for offline study."],
      ],
      links: [
        { href: "/library", label: "Browse the whole library" },
        { href: "/msce-past-papers", label: "MSCE past papers" },
        { href: "/jce-past-papers", label: "JCE past papers" },
        ...subjectLinks,
      ],
      siblings: [1, 2, 3, 4]
        .filter((other) => other !== form)
        .map((other) => ({ href: `/form-${other}-textbooks`, label: `Form ${other} textbooks` }))
        .concat([
          { href: "/maneb-past-papers", label: "MANEB past papers" },
          { href: "/programmes", label: "University programme books" },
        ]),
      siblingsHeading: "Other forms and papers",
    });
  }
  return pages;
}

function buildSubjectBookPages(resources) {
  const bySlug = new Map();
  for (const row of resources) {
    const subject = String(row.subject || "").trim();
    if (!subject) continue;
    const slug = slugify(subject);
    if (!slug) continue;
    const entry = bySlug.get(slug) ?? { subject, slug, rows: [] };
    entry.rows.push(row);
    bySlug.set(slug, entry);
  }
  const pages = [];
  for (const entry of bySlug.values()) {
    if (entry.rows.length < TEXTBOOK_MIN_RESOURCES) continue;
    const forms = new Set();
    for (const row of entry.rows) formNumbers(row.form || row.qualification).forEach((form) => forms.add(form));
    const formList = [...forms].sort((a, b) => a - b);
    const note =
      SUBJECT_NOTES[entry.subject] ||
      `These books follow the Malawi ${entry.subject} syllabus, so they sit alongside the ${entry.subject} past papers in the library.`;
    pages.push({
      subject: entry.subject,
      path: `/textbooks/${entry.slug}`,
      title: `${entry.subject} Textbooks — Free Malawi Books | Find Mabuku`,
      description: `Read ${entry.rows.length} free ${entry.subject} books for Malawi${formList.length ? `, for Form ${formList.join(", ")}` : ""}. Textbooks and study guides, each opening in the site reader.`,
      h1: `${entry.subject} textbooks`,
      eyebrow: `${entry.subject} · Malawi school and college`,
      lede: `The ${entry.rows.length} ${entry.subject} books on Find Mabuku${formList.length ? ` cover Form ${formList.join(", ")}` : ""} — textbooks, revision guides and syllabi that open straight in the site reader.`,
      note,
      listHeading: `${entry.subject} books in the library`,
      groups: [
        {
          label: "",
          items: entry.rows.map((row) => ({ id: row.id, title: row.title, detail: detailFor(row, { includeForm: true }) })),
        },
      ],
      faq: [
        [`Are these ${entry.subject} books free?`, "Yes. Every book on this page opens in the site reader for free and needs no account."],
        ["What levels are these books for?", formList.length ? `The books on this page are tagged for Form ${formList.join(", ")}. The library filter shows the level of every title.` : "The books are tagged by level and form in the library, where you can filter them."],
        [`Where are the ${entry.subject} past papers?`, `Open the MSCE or JCE past papers page and choose ${entry.subject}. Papers and books sit side by side in the library.`],
      ],
      links: [
        { href: "/library", label: "Browse the whole library" },
        { href: "/msce-past-papers", label: "MSCE past papers" },
        { href: "/jce-past-papers", label: "JCE past papers" },
        { href: "/programmes", label: "Programme books" },
      ],
      siblings: [],
      siblingsHeading: "Other subjects",
    });
  }
  pages.sort((a, b) => a.subject.localeCompare(b.subject));
  return pages;
}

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

function renderHub(hub, groups, subjects = []) {
  const url = `${site}${hub.path}`;
  const multi = groups.length > 1;
  const subjectLinks = subjects
    .map((subject) => `<a href="${LEVEL_PATH[subject.level]}/${subject.slug}">${escapeHtml(subject.subject)}</a>`)
    .join("");
  const subjectSection = subjectLinks
    ? `<h2>Browse ${groups.length > 1 ? "" : `${hub.h1.replace(" past papers", "")} `}by subject</h2>\n        <div class="jump">${subjectLinks}</div>`
    : "";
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
        ${subjectSection}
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

const subjectPages = { MSCE: await buildSubjectPages("MSCE"), JCE: await buildSubjectPages("JCE") };
const hubLevel = { "/msce-past-papers": "MSCE", "/jce-past-papers": "JCE" };

for (const hub of HUBS) {
  const groups = [];
  for (const group of hub.groups) {
    groups.push({ label: group.label, papers: await loadHubPapers(group.qualifications, group.limit) });
  }
  const target = join(root, hub.path.slice(1), "index.html");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderHub(hub, groups, subjectPages[hubLevel[hub.path]] ?? []));
  console.log(`[seo] hub ${hub.path} with ${groups.map((group) => group.papers.length).join(" + ")} papers`);
}

for (const level of ["MSCE", "JCE"]) {
  const counterparts = subjectPages[level === "MSCE" ? "JCE" : "MSCE"];
  for (const page of subjectPages[level]) {
    const counterpart = counterparts.find((other) => other.subject === page.subject) ?? null;
    const target = join(root, LEVEL_PATH[level].slice(1), page.slug, "index.html");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, renderSubjectPage(page, subjectPages[level], counterpart));
  }
  console.log(`[seo] ${level}: ${subjectPages[level].length} subject pages`);
}

const resources = await loadResources();
const textbookPages = buildSubjectBookPages(resources);
for (const page of textbookPages) {
  page.siblings = textbookPages
    .filter((other) => other.path !== page.path)
    .map((other) => ({ href: other.path, label: `${other.subject} textbooks` }));
  const target = join(root, page.path.slice(1), "index.html");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderTextbookPage(page));
}
console.log(`[seo] ${textbookPages.length} subject textbook pages from ${resources.length} resources`);

const formPages = buildFormPages(
  resources,
  textbookPages.map((page) => ({ href: page.path, label: `${page.subject} textbooks` })),
);
for (const page of formPages) {
  const target = join(root, page.path.slice(1), "index.html");
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, renderTextbookPage(page));
}
console.log(`[seo] ${formPages.length} form textbook pages`);

console.log(`[seo] prerendered ${pages.length} route heads, ${HUBS.length} hub pages, ${subjectPages.MSCE.length + subjectPages.JCE.length} subject paper pages, ${textbookPages.length} subject book pages and ${formPages.length} form pages`);
