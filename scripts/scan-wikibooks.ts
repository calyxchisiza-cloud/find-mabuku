import "dotenv/config";
import { writeFile } from "node:fs/promises";

const UA = "FindMabuku/1.0 (educational library; calyxchisiza@gmail.com)";

async function api(base: string, params: Record<string, string>) {
  const url = new URL(base);
  for (const [key, value] of Object.entries({ ...params, format: "json", formatversion: "2" })) url.searchParams.set(key, value);
  const response = await fetch(url, { headers: { "User-Agent": UA } });
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.json();
}

const members: Array<{ title: string }> = [];
let cmcontinue: string | undefined;
do {
  const page = await api("https://en.wikibooks.org/w/api.php", {
    action: "query",
    list: "categorymembers",
    cmtitle: "Category:Books with PDF version",
    cmnamespace: "0",
    cmlimit: "500",
    ...(cmcontinue ? { cmcontinue } : {}),
  });
  members.push(...page.query.categorymembers);
  cmcontinue = page.continue?.cmcontinue;
} while (cmcontinue);
console.log(`category members: ${members.length}`);

type PageInfo = { title: string; content: string; categories: string[]; images: string[] };
const pages: PageInfo[] = [];

for (let i = 0; i < members.length; i += 40) {
  const batch = members.slice(i, i + 40).map((m) => m.title);
  if (i % 120 === 0) console.log(`fetching wikitext ${i}/${members.length}`);
  const data = await api("https://en.wikibooks.org/w/api.php", {
    action: "query",
    prop: "revisions|categories|images",
    rvprop: "content",
    rvslots: "main",
    cllimit: "max",
    imlimit: "max",
    titles: batch.join("|"),
    redirects: "1",
  });
  for (const page of data.query.pages ?? []) {
    if (page.missing) continue;
    pages.push({
      title: page.title,
      content: page.revisions?.[0]?.slots?.main?.content ?? "",
      categories: (page.categories ?? []).map((c: { title: string }) => c.title.replace(/^Category:/, "")),
      images: (page.images ?? []).map((image: { title: string }) => image.title.replace(/^File:/, "")),
    });
  }
}

type Candidate = {
  title: string;
  subject: string;
  categories: string[];
  file: string | null;
  url: string | null;
  size: number | null;
  license: string | null;
};

const candidates: Candidate[] = [];
const fileNames = new Set<string>();

for (const page of pages) {
  const template = page.content.match(/\{\{\s*PDF version\s*\|\s*([^}|\n]+)/i);
  const fromTemplate = template?.[1]?.trim().replace(/^File:/i, "");
  const pdfImages = page.images.filter((image) => /\.pdf$/i.test(image));
  const file = fromTemplate ?? pdfImages[0] ?? `${page.title}.pdf`;
  fileNames.add(file);
  candidates.push({
    title: page.title,
    subject: "",
    categories: page.categories,
    file,
    url: null,
    size: null,
    license: null,
  });
}

console.log(`candidates: ${candidates.length}, distinct files: ${fileNames.size}`);

const info = new Map<string, { url: string; size: number; license: string }>();

async function resolve(base: string, names: string[]) {
  for (let i = 0; i < names.length; i += 40) {
    const batch = names.slice(i, i + 40);
    const data = await api(base, {
      action: "query",
      prop: "imageinfo",
      iiprop: "url|size|extmetadata",
      titles: batch.map((name) => `File:${name}`).join("|"),
    });
    for (const page of data.query.pages ?? []) {
      const image = page.imageinfo?.[0];
      if (!image) continue;
      const name = page.title.replace(/^File:/, "");
      const short = image.extmetadata?.LicenseShortName?.value ?? image.extmetadata?.UsageTerms?.value ?? "unknown";
      info.set(name, { url: image.url, size: image.size ?? 0, license: short });
    }
  }
}

const allFiles = [...fileNames];
await resolve("https://commons.wikimedia.org/w/api.php", allFiles);
const missing = allFiles.filter((name) => !info.has(name));
if (missing.length) await resolve("https://en.wikibooks.org/w/api.php", missing);

const SUBJECTS: Array<[RegExp, string]> = [
  [/mathematic|calculus|algebra|geometry|statistic|probability|analysis/i, "Mathematics"],
  [/physic|mechanic|electric|optic|thermodynam/i, "Physics"],
  [/chemistr|biochem/i, "Chemistry"],
  [/biolog|botany|zoolog|anatom|physiolog|genetic|ecolog|microbio/i, "Biology"],
  [/comput|programming|software|algorithm|network|internet|data|database|linux|java|python|c\+\+|ada|perl|php|ruby|haskell|lisp/i, "Computing"],
  [/econom|business|account|financ|management|marketing/i, "Business & Economics"],
  [/geograph|history|politic|civic|sociolog|psycholog|philosoph|ethic|law|education/i, "Humanities & Social Sciences"],
  [/language|english|french|spanish|german|arabic|chinese|japanese|linguistic|writing|grammar/i, "Languages & Writing"],
  [/engineer|electronic|electric|mechanic|construction|technical|design/i, "Engineering & Technology"],
  [/medic|nurs|health|pharmac|dent|surg/i, "Health & Medicine"],
  [/agri|food|environment|earth|climate/i, "Agriculture & Environment"],
  [/art|music|theat|film|photo|game/i, "Arts & Media"],
];

for (const candidate of candidates) {
  const haystack = `${candidate.title} ${candidate.categories.join(" ")}`;
  candidate.subject = SUBJECTS.find(([pattern]) => pattern.test(haystack))?.[1] ?? "General studies";
  const found = info.get(candidate.file!) ?? info.get(candidate.title + ".pdf");
  if (found) {
    candidate.url = found.url;
    candidate.size = found.size;
    candidate.license = found.license;
  }
}

await writeFile("scripts/wikibooks-pdfs.json", JSON.stringify(candidates, null, 1));

const withFile = candidates.filter((c) => c.url);
const allowed = withFile.filter((c) => c.license && !/NC|NonCommercial/i.test(c.license));
const totalMb = allowed.reduce((sum, c) => sum + (c.size ?? 0), 0) / 1024 / 1024;
console.log(`\nresolved ${withFile.length}/${candidates.length}; commercially usable ${allowed.length}; ${totalMb.toFixed(0)} MB`);
const byLicense = new Map<string, number>();
for (const c of withFile) byLicense.set(c.license!, (byLicense.get(c.license!) ?? 0) + 1);
for (const [license, count] of [...byLicense].sort((a, b) => b[1] - a[1])) console.log(`${count}  ${license}`);
console.log("\nsample resolved:");
for (const c of allowed.sort((a, b) => (b.size ?? 0) - (a.size ?? 0)).slice(0, 12)) {
  console.log(`${((c.size ?? 0) / 1024 / 1024).toFixed(1).padStart(6)} MB  ${c.license}  ${c.subject}  ${c.title}`);
}
process.exit(0);
