import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";
import { eq } from "drizzle-orm";

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const PDF_DIR = path.resolve("imports/malawi-university/bccampus");

type Record = {
  id: number;
  file: string;
  storageName: string;
  description: string;
};

// CC BY 4.0 books, downloaded from the official BCcampus PDF export.
const records: Record[] = [
  {
    id: 120016,
    file: "introtourism.pdf",
    storageName: "resources/Introduction_to_Tourism_and_Hospitality_in_BC.pdf",
    description: "Tourism and hospitality text covering the industry, operations, marketing and sustainability. Hosted from the official BCcampus PDF (CC BY 4.0); © BCcampus.",
  },
  {
    id: 120011,
    file: "clinicalskills.pdf",
    storageName: "resources/Clinical_Procedures_for_Safer_Patient_Care.pdf",
    description: "Clinical skills textbook covering patient assessment, infection control and safe procedures. Hosted from the official BCcampus PDF (CC BY 4.0); © BCcampus.",
  },
  {
    id: 120015,
    file: "businesstechnicalmath.pdf",
    storageName: "resources/Business_Technical_Mathematics.pdf",
    description: "Applied mathematics for business and technical programmes, from algebra to finance and statistics. Hosted from the official BCcampus PDF (CC BY 4.0); © BCcampus.",
  },
  {
    id: 120014,
    file: "biology.pdf",
    storageName: "resources/Concepts_of_Biology_Canadian_Edition.pdf",
    description: "Open biology text covering cells, genetics, evolution and ecology. Hosted from the official BCcampus PDF (CC BY); © BCcampus.",
  },
  {
    id: 120013,
    file: "introductiontosociology3rdedition.pdf",
    storageName: "resources/Introduction_to_Sociology_3rd_Canadian_Edition.pdf",
    description: "Canadian adaptation of an open sociology textbook covering culture, inequality and institutions. Hosted from the official BCcampus PDF (CC BY); © BCcampus.",
  },
  {
    id: 120012,
    file: "nursingpharmacology.pdf",
    storageName: "resources/Fundamentals_of_Nursing_Pharmacology_Canadian_Edition.pdf",
    description: "Nursing pharmacology text adapted for Canadian practice, covering drug classes and safe administration. Hosted from the official BCcampus PDF (CC BY 4.0); © BCcampus.",
  },
];

async function main() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is not available");

  let done = 0;
  let failed = 0;
  for (const record of records) {
    try {
      const file = await readFile(path.join(PDF_DIR, record.file));
      if (file.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("not a PDF");
      const stored = await storagePutPublic(record.storageName, file, "application/pdf");
      await db.update(educationalResources).set({
        storageKey: stored.key,
        rightsStatus: "permission_cleared",
        curriculum: record.description.includes("CC BY 4.0") ? "BCcampus (CC BY 4.0)" : "BCcampus (CC BY)",
        description: record.description,
        status: "published",
      }).where(eq(educationalResources.id, record.id));
      done += 1;
      console.log(`HOSTED ${record.id} ${record.file} (${(file.length / 1024 / 1024).toFixed(1)} MB) as ${stored.key}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${record.id} ${record.file}: ${error instanceof Error ? error.message : error}`);
    }
  }
  console.log(`\nDone. Hosted ${done}, failed ${failed}.`);
  process.exit(failed ? 1 : 0);
}

void main();
