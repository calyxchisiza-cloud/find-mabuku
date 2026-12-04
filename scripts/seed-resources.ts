import "dotenv/config";
import { getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";

const records = [
  { title: "Malawi Curriculum Textbook Index — Form 1", resourceType: "textbook" as const, curriculum: "Malawi curriculum", qualification: null, form: "Form 1", subject: "Multiple subjects", publisher: "Source-linked education library", year: 2024, description: "A catalog record for Form 1 textbooks and learning materials available from the original source.", sourceUrl: "https://www.maneb.edu.mw/", sourceLabel: "MANEB official", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "Cambridge Lower Secondary Resources — Form 1", resourceType: "course_material" as const, curriculum: "Cambridge Lower Secondary", qualification: null, form: "Form 1", subject: "Multiple subjects", publisher: "Cambridge University Press & Assessment", year: 2024, description: "Find Cambridge-aligned learning resources through the original publisher or authorised school provider.", sourceUrl: "https://www.cambridge.org/education/", sourceLabel: "Cambridge Education", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "Malawi Curriculum Textbook Index — Form 2", resourceType: "textbook" as const, curriculum: "Malawi curriculum", qualification: "JCE" as const, form: "Form 2", subject: "Multiple subjects", publisher: "Source-linked education library", year: 2024, description: "A catalog record for Form 2 textbooks and learning materials available from the original source.", sourceUrl: "https://www.maneb.edu.mw/", sourceLabel: "MANEB official", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "Mathematics Revision Workbook — Form 3", resourceType: "workbook" as const, curriculum: "Malawi curriculum", qualification: "JCE" as const, form: "Form 3", subject: "Mathematics", publisher: "Community resource index", year: 2024, description: "Use the source link to locate the original workbook or authorised digital copy.", sourceUrl: "https://kizitochikuni.com/pdfs", sourceLabel: "Kizito Chikuni", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "Cambridge IGCSE Study Resources — Form 4", resourceType: "revision_guide" as const, curriculum: "Cambridge IGCSE", qualification: "MSCE" as const, form: "Form 4", subject: "Multiple subjects", publisher: "Cambridge University Press & Assessment", year: 2024, description: "Cambridge-aligned study-resource index. The original publisher or authorised provider controls access and reuse.", sourceUrl: "https://www.cambridge.org/education/", sourceLabel: "Cambridge Education", rightsStatus: "link_only" as const, status: "published" as const },
  { title: "Teacher Guides and Syllabi — Forms 1–4", resourceType: "teacher_guide" as const, curriculum: "Malawi curriculum", qualification: null, form: "Forms 1–4", subject: "Multiple subjects", publisher: "MANEB and education partners", year: 2024, description: "Index of teacher guides, syllabi and related curriculum resources. Open the original source before downloading.", sourceUrl: "https://www.maneb.edu.mw/downloads.html", sourceLabel: "MANEB downloads", rightsStatus: "link_only" as const, status: "published" as const },
];

const db = await getDb();
if (!db) throw new Error("DATABASE_URL is not available");
const existing = await db.select({ id: educationalResources.id }).from(educationalResources).limit(1);
if (existing.length === 0) {
  await db.insert(educationalResources).values(records);
  console.log(`Seeded ${records.length} educational resource records.`);
} else {
  console.log("Educational resources already exist; no seed rows inserted.");
}
