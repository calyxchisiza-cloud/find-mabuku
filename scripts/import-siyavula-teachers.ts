import "dotenv/config";
import https from "node:https";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

function httpGetBuffer(url: string, timeoutMs: number, redirects = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36" } },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location && redirects < 3) {
          response.resume();
          resolve(httpGetBuffer(new URL(response.headers.location, url).toString(), timeoutMs, redirects + 1));
          return;
        }
        if (status !== 200) {
          response.resume();
          reject(new Error(`download failed (${status})`));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks)));
        response.on("error", reject);
      },
    );
    request.setTimeout(timeoutMs, () => request.destroy(new Error("download timed out")));
    request.on("error", reject);
  });
}

type Record = {
  path: string;
  title: string;
  resourceType: "textbook" | "teacher_guide";
  form: string;
  subject: string;
};

const records: Record[] = [
  { path: "/downloads/books/maths/Gr7A_Mathematics_Learner_Eng.pdf", title: "Siyavula Mathematics Grade 7 — Part A", resourceType: "textbook", form: "Form 1", subject: "Mathematics" },
  { path: "/downloads/books/maths/Gr7B_Mathematics_Learner_Eng.pdf", title: "Siyavula Mathematics Grade 7 — Part B", resourceType: "textbook", form: "Form 1", subject: "Mathematics" },
  { path: "/downloads/books/maths/Gr10_Mathematics_Teacher_Eng.pdf", title: "Siyavula Mathematics Grade 10 — Teacher Guide", resourceType: "teacher_guide", form: "Form 3", subject: "Mathematics" },
  { path: "/downloads/books/maths/Gr11_Mathematics_Teacher_Eng.pdf", title: "Siyavula Mathematics Grade 11 — Teacher Guide", resourceType: "teacher_guide", form: "Form 4", subject: "Mathematics" },
  { path: "/downloads/books/maths/Gr12_Maths_Teacher_Eng.pdf", title: "Siyavula Mathematics Grade 12 — Teacher Guide", resourceType: "teacher_guide", form: "Form 4", subject: "Mathematics" },
  { path: "/downloads/books/maths-lit/Gr10_MathsLit_Teacher_Eng.pdf", title: "Siyavula Mathematical Literacy Grade 10 — Teacher Guide", resourceType: "teacher_guide", form: "Form 3", subject: "Mathematics" },
  { path: "/downloads/books/science/Gr10_PhysicalSciences_Teacher_Eng.pdf", title: "Siyavula Physical Sciences Grade 10 — Teacher Guide", resourceType: "teacher_guide", form: "Form 3", subject: "Physics & Chemistry" },
  { path: "/downloads/books/science/Gr11_PhysicalSciences_Teacher_Eng.pdf", title: "Siyavula Physical Sciences Grade 11 — Teacher Guide", resourceType: "teacher_guide", form: "Form 4", subject: "Physics & Chemistry" },
  { path: "/downloads/books/science/Gr12_PhysicalSciences_Teacher_Eng.pdf", title: "Siyavula Physical Sciences Grade 12 — Teacher Guide", resourceType: "teacher_guide", form: "Form 4", subject: "Physics & Chemistry" },
  { path: "/downloads/books/life-science/Gr10_LifeSciences_Teacher_Eng.pdf", title: "Siyavula Life Sciences Grade 10 — Teacher Guide", resourceType: "teacher_guide", form: "Form 3", subject: "Biology" },
];

const page = await (await fetch("https://www.siyavula.com/read", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
const licenceByPath = new Map<string, string>();
for (const match of page.matchAll(/href="(\/downloads\/books\/[^"]+_Eng\.pdf)">([^<]+)</g)) {
  const label = match[2].match(/\((CC-BY[^)]*)\)/i)?.[1];
  if (label) licenceByPath.set(match[1], label.replace(/CC-BY/i, "CC BY"));
}

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ title: educationalResources.title }).from(educationalResources);
const existingTitles = new Set(existing.map((row) => row.title.trim().toLowerCase()));

let imported = 0;
let skipped = 0;
let failed = 0;
for (const record of records) {
  if (existingTitles.has(record.title.toLowerCase())) {
    skipped += 1;
    console.log(`SKIP  ${record.title} — already in library`);
    continue;
  }
  try {
    const file = await httpGetBuffer(`https://www.siyavula.com${record.path}`, 120_000);
    if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("not a PDF");
    const licence = licenceByPath.get(record.path) ?? "CC BY";
    const storageName = `resources/siyavula-${record.path.split("/").pop()!.toLowerCase()}`;
    const stored = await storagePutPublic(storageName, file, "application/pdf");
    await createEducationalResource({
      title: record.title,
      resourceType: record.resourceType,
      curriculum: "Siyavula / South African CAPS (supplementary)",
      qualification: "Secondary school",
      form: record.form,
      subject: record.subject,
      publisher: "Siyavula Education",
      year: null,
      description: `Open ${record.resourceType === "teacher_guide" ? "teacher guide" : "learner book"} (${licence}) from Siyavula, covering the CAPS syllabus that maps closely to the Malawi curriculum. © Siyavula Education; redistributed unmodified with attribution.`,
      sourceUrl: `https://www.siyavula.com${record.path}`,
      sourceLabel: `Siyavula official PDF (${licence})`,
      storageKey: stored.key,
      rightsStatus: "permission_cleared",
      status: "published",
    });
    imported += 1;
    console.log(`OK    ${record.title} — ${(file.length / 1024 / 1024).toFixed(1)} MB (${licence})`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
  }
}
console.log(`\nDone. Imported ${imported}, skipped ${skipped}, failed ${failed}.`);
process.exit(failed > 0 ? 1 : 0);
