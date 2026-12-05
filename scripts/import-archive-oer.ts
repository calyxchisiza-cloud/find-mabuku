import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createEducationalResource, getDb } from "../server/db";
import { educationalResources } from "../drizzle/schema";
import { storagePutPublic } from "../server/storage";

process.env.STORAGE_PRIMARY = process.env.STORAGE_PRIMARY || "b2";

const ARCHIVE_DIR = path.resolve("imports/malawi-university/malawi_university_open_books/files");
const CONVERTED_DIR = path.resolve("imports/malawi-university/converted");

type HostedRecord = {
  title: string;
  filePath: string;
  storageName: string;
  subject: string;
  form: string;
  qualification: string;
  resourceType: "textbook" | "teacher_guide" | "course_material";
  curriculum: string;
  publisher: string;
  year: number | null;
  sourceUrl: string;
  sourceLabel: string;
  description: string;
};

type LinkedRecord = {
  title: string;
  subject: string;
  form: string;
  qualification: string;
  resourceType: "textbook" | "course_material";
  curriculum: string;
  publisher: string;
  year: number | null;
  sourceUrl: string;
  sourceLabel: string;
  description: string;
};

// Only CC BY / CC BY-SA / public-domain works are hosted. The licence for each
// was read from the book's own copyright page or the publisher's official record.
const hosted: HostedRecord[] = [
  {
    title: "Introduction to Business",
    filePath: path.join(ARCHIVE_DIR, "03_Introduction_to_Business.pdf"),
    storageName: "resources/Introduction_to_Business_OpenStax.pdf",
    subject: "Business studies",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "OpenStax (CC BY 4.0)",
    publisher: "OpenStax (Rice University)",
    year: 2018,
    sourceUrl: "https://openstax.org/details/books/introduction-business",
    sourceLabel: "OpenStax book page (CC BY 4.0)",
    description:
      "OpenStax introduction to business covering business ownership, management, marketing, operations, finance and ethics. Hosted unmodified from the official PDF, whose copyright page states CC BY 4.0; © Rice University / OpenStax.",
  },
  {
    title: "Creating People-centred Schools: Introducing the Module",
    filePath: path.join(ARCHIVE_DIR, "52_Creating_People_centred_Schools_School_Organization_and_Change_in_South_Africa.pdf"),
    storageName: "resources/Creating_People_centred_Schools_Module_1.pdf",
    subject: "Education",
    form: "Years 2–4",
    qualification: "University",
    resourceType: "teacher_guide",
    curriculum: "SAIDE (CC BY 3.0)",
    publisher: "SAIDE / Oxford University Press",
    year: 2010,
    sourceUrl: "https://oerafrica.org/system/files/2024-01/section-one-introducing-module_0.pdf",
    sourceLabel: "OER Africa official PDF (CC BY 3.0)",
    description:
      "Introducing module of the SAIDE Teacher Education Series on school organisation and change in South Africa, for teacher education and school-leadership courses. Hosted unmodified; the book states it is released under CC BY 3.0; © SAIDE.",
  },
  {
    title: "Introduction to Microeconomics",
    filePath: path.join(CONVERTED_DIR, "46_Introduction_to_Microeconomics.pdf"),
    storageName: "resources/Introduction_to_Microeconomics_OER_Africa.pdf",
    subject: "Economics",
    form: "Year 1",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OER Africa (CC BY 4.0)",
    publisher: "Makerere University / OER Africa",
    year: null,
    sourceUrl: "https://www.oerafrica.org/resource/introduction-microeconomics",
    sourceLabel: "OER Africa courseware (CC BY 4.0)",
    description:
      "OER Africa microeconomics courseware from Makerere University covering demand, supply, elasticity and consumer choice. Converted from the official DOCX to PDF without altering the content; licensed CC BY 4.0.",
  },
  {
    title: "Introduction to Cloud Computing",
    filePath: path.join(CONVERTED_DIR, "47_Introduction_to_Cloud_Computing.pdf"),
    storageName: "resources/Introduction_to_Cloud_Computing_OER_Africa.pdf",
    subject: "Computer science",
    form: "Year 2",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OER Africa (CC BY 4.0)",
    publisher: "Strathmore University / OER Africa",
    year: null,
    sourceUrl: "https://www.oerafrica.org/resource/introduction-cloud-computing-strathmore-university-kenya",
    sourceLabel: "OER Africa courseware (CC BY 4.0)",
    description:
      "OER Africa cloud-computing courseware from Strathmore University covering service models, deployment, virtualisation and cloud security. Converted from the official DOCX to PDF without altering the content; licensed CC BY 4.0.",
  },
];

const linked: LinkedRecord[] = [
  // OpenStax NonCommercial titles: link only because the site carries advertising.
  {
    title: "Principles of Economics 3e",
    subject: "Economics",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "OpenStax (CC BY-NC-SA 4.0, source-linked)",
    publisher: "OpenStax (Rice University)",
    year: 2022,
    sourceUrl: "https://openstax.org/details/books/principles-economics-3e",
    sourceLabel: "OpenStax book page (CC BY-NC-SA 4.0)",
    description: "Third edition of OpenStax's principles of economics text. Source-linked: the NonCommercial licence does not allow us to host it alongside advertising.",
  },
  {
    title: "Introduction to Sociology 3e",
    subject: "Sociology",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "OpenStax (CC BY-NC-SA 4.0, source-linked)",
    publisher: "OpenStax (Rice University)",
    year: 2021,
    sourceUrl: "https://openstax.org/details/books/introduction-sociology-3e",
    sourceLabel: "OpenStax book page (CC BY-NC-SA 4.0)",
    description: "Third edition of OpenStax's introduction to sociology. Source-linked: the NonCommercial licence does not allow us to host it alongside advertising.",
  },
  {
    title: "Psychology 2e",
    subject: "Psychology",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "OpenStax (CC BY-NC-SA 4.0, source-linked)",
    publisher: "OpenStax (Rice University)",
    year: 2020,
    sourceUrl: "https://openstax.org/details/books/psychology-2e",
    sourceLabel: "OpenStax book page (CC BY-NC-SA 4.0)",
    description: "Second edition of OpenStax's introduction to psychology. Source-linked: the NonCommercial licence does not allow us to host it alongside advertising.",
  },
  {
    title: "An Introduction to Nutrition (Zimmerman)",
    subject: "Nutrition",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "LibreTexts (CC BY-NC-SA 3.0, source-linked)",
    publisher: "LibreTexts",
    year: null,
    sourceUrl: "https://med.libretexts.org/Bookshelves/Nutrition/An_Introduction_to_Nutrition_(Zimmerman)",
    sourceLabel: "LibreTexts book page (CC BY-NC-SA 3.0)",
    description: "Open nutrition textbook covering nutrients, digestion, energy balance and diet planning. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Introduction to Environmental Science (Zehnder et al.)",
    subject: "Environmental science",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "GALILEO / LibreTexts (CC BY-NC-SA 4.0, source-linked)",
    publisher: "GALILEO Open Learning Materials",
    year: null,
    sourceUrl: "https://eng.libretexts.org/Bookshelves/Environmental_Engineering_(Sustainability_and_Conservation)/Book%3A_Introduction_to_Environmental_Science_(Zehnder_et_al.)",
    sourceLabel: "LibreTexts book page (CC BY-NC-SA 4.0)",
    description: "Environmental science text covering ecosystems, resources, pollution and sustainability. Source-linked under its NonCommercial licence.",
  },
  {
    title: "The Art and Science of Teaching Agriculture: Four Keys to Dynamic Learning",
    subject: "Agriculture",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "Virginia Tech / OER Commons (CC BY-NC 4.0, source-linked)",
    publisher: "Virginia Tech Publishing",
    year: 2023,
    sourceUrl: "https://oercommons.org/browse?batch_size=20&sort_by=title&view_mode=summary&f.general_subject=agriculture&f.material_types=textbook",
    sourceLabel: "OER Commons agriculture textbooks (CC BY-NC 4.0)",
    description: "Agriculture teaching text for pre-service and in-service teachers. Source-linked under its NonCommercial licence.",
  },
  // BCcampus CC BY titles that are read online at the publisher.
  {
    title: "Clinical Procedures for Safer Patient Care",
    subject: "Nursing",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/clinicalskills/",
    sourceLabel: "BCcampus book page (CC BY 4.0)",
    description: "Clinical skills textbook covering patient assessment, infection control and safe procedures. CC BY 4.0; read the complete online edition at BCcampus.",
  },
  {
    title: "Fundamentals of Nursing Pharmacology – 1st Canadian Edition",
    subject: "Pharmacology",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/nursingpharmacology/",
    sourceLabel: "BCcampus book page (CC BY 4.0)",
    description: "Nursing pharmacology text adapted for Canadian practice, covering drug classes and safe administration. CC BY 4.0; read the complete online edition at BCcampus.",
  },
  {
    title: "Introduction to Sociology – 3rd Canadian Edition",
    subject: "Sociology",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/introductiontosociology3rdedition/",
    sourceLabel: "BCcampus book page (CC BY)",
    description: "Canadian adaptation of an open sociology textbook covering culture, inequality and institutions. CC BY; read the complete online edition at BCcampus.",
  },
  {
    title: "Concepts of Biology – 1st Canadian Edition",
    subject: "Biology",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/biology/",
    sourceLabel: "BCcampus book page (CC BY)",
    description: "Open biology text covering cells, genetics, evolution and ecology. CC BY; read the complete online edition at BCcampus.",
  },
  {
    title: "Business/Technical Mathematics",
    subject: "Mathematics",
    form: "Year 1",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/businesstechnicalmath/",
    sourceLabel: "BCcampus book page (CC BY 4.0)",
    description: "Applied mathematics for business and technical programmes, from algebra to finance and statistics. CC BY 4.0; read the complete online edition at BCcampus.",
  },
  {
    title: "Introduction to Tourism and Hospitality in BC",
    subject: "Tourism",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/introtourism/",
    sourceLabel: "BCcampus book page (CC BY 4.0)",
    description: "Tourism and hospitality text covering the industry, operations, marketing and sustainability. CC BY 4.0; read the complete online edition at BCcampus.",
  },
  {
    title: "Teaching in a Digital Age: Guidelines for Designing Teaching and Learning",
    subject: "Education",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY-NC 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/teachinginadigitalage/",
    sourceLabel: "BCcampus book page (CC BY-NC 4.0)",
    description: "Guidance on designing teaching and learning for digital environments. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Research Methods in Psychology – 2nd Canadian Edition",
    subject: "Psychology",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "BCcampus (CC BY-NC-SA 4.0, source-linked)",
    publisher: "BCcampus",
    year: null,
    sourceUrl: "https://opentextbc.ca/researchmethods/",
    sourceLabel: "BCcampus book page (CC BY-NC-SA 4.0)",
    description: "Research methods text covering design, measurement, ethics and statistics in psychology. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Genetics, Agriculture, and Biotechnology",
    subject: "Agriculture",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "Iowa State University / OER Commons (CC BY-NC-SA, source-linked)",
    publisher: "Iowa State University",
    year: 2021,
    sourceUrl: "https://oercommons.org/courses/genetics-agriculture-and-biotechnology",
    sourceLabel: "OER Commons record (CC BY-NC-SA)",
    description: "Genetics and biotechnology text for agriculture programmes. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Law for Entrepreneurs",
    subject: "Business law",
    form: "Year 2",
    qualification: "University",
    resourceType: "textbook",
    curriculum: "Saylor Foundation (source-linked)",
    publisher: "Saylor Foundation",
    year: 2012,
    sourceUrl: "https://oercommons.org/courses/law-for-entrepreneurs",
    sourceLabel: "OER Commons record",
    description: "Business law text for entrepreneurs. Repository records disagree on the exact Creative Commons variant, so this title stays source-linked.",
  },
  // OpenLearn short courses (NonCommercial) for Education, Business, Computing and Environment.
  {
    title: "The science of nutrition and healthy eating",
    subject: "Nutrition",
    form: "Year 1",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/health-sports-psychology/health/the-science-nutrition-and-healthy-eating/content-section-overview",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on nutrition science and healthy eating. Source-linked under its NonCommercial licence.",
  },
  {
    title: "An introduction to software development",
    subject: "Computer science",
    form: "Year 1",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/science-maths-technology/an-introduction-software-development/content-section-0?intro=1",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course introducing software development. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Entrepreneurship – from ideas to reality",
    subject: "Business studies",
    form: "Year 2",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/money-business/entrepreneurship-ideas-reality/content-section-overview",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on turning business ideas into reality. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Take your teaching online",
    subject: "Education",
    form: "Year 2",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/education-development/education/take-your-teaching-online/content-section-overview",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on moving teaching online. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Exploring economics: the secret life of t-shirts",
    subject: "Economics",
    form: "Year 1",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/society-politics-law/exploring-economics-the-secret-life-t-shirts/content-section-0",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course using the t-shirt supply chain to introduce economics. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Geography in education: exploring a definition",
    subject: "Education",
    form: "Year 1",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/education-development/geography-education-exploring-definition/content-section-0?intro=1",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on what geography means in education. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Risk management",
    subject: "Business studies",
    form: "Year 2",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/money-business/risk-management/content-section-0",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on identifying and managing organisational risk. Source-linked under its NonCommercial licence.",
  },
  {
    title: "Introducing environmental decision making",
    subject: "Environmental science",
    form: "Year 2",
    qualification: "University",
    resourceType: "course_material",
    curriculum: "OpenLearn, The Open University (CC BY-NC-SA 4.0, source-linked)",
    publisher: "The Open University",
    year: null,
    sourceUrl: "https://www.open.edu/openlearn/nature-environment/introducing-environmental-decision-making/content-section-0",
    sourceLabel: "OpenLearn course page (CC BY-NC-SA 4.0)",
    description: "Short OpenLearn course on environmental decision making. Source-linked under its NonCommercial licence.",
  },
];

async function main() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL is not available");
  const existing = await db.select({ id: educationalResources.id, title: educationalResources.title }).from(educationalResources);
  const existingTitles = new Set(existing.map((item) => item.title));

  let imported = 0;
  let skipped = 0;
  let failed = 0;

  console.log(`Hosting ${hosted.length} CC BY titles and source-linking ${linked.length} titles.\n`);

  for (const record of hosted) {
    if (existingTitles.has(record.title)) {
      skipped += 1;
      console.log(`SKIP  ${record.title} — already in library`);
      continue;
    }
    try {
      console.log(`UPLOAD ${record.title}`);
      const file = await readFile(record.filePath);
      if (file.subarray(0, 5).toString("latin1") !== "%PDF-") {
        throw new Error("Local file is not a PDF");
      }
      const stored = await storagePutPublic(record.storageName, file, "application/pdf");
      await createEducationalResource({
        title: record.title,
        resourceType: record.resourceType,
        curriculum: record.curriculum,
        qualification: record.qualification,
        form: record.form,
        subject: record.subject,
        publisher: record.publisher,
        year: record.year,
        description: record.description,
        sourceUrl: record.sourceUrl,
        sourceLabel: record.sourceLabel,
        storageKey: stored.key,
        rightsStatus: "permission_cleared",
        status: "published",
      });
      existingTitles.add(record.title);
      imported += 1;
      console.log(`  HOSTED ${record.title} as ${stored.key} (${(file.length / 1024 / 1024).toFixed(1)} MB)`);
    } catch (error) {
      failed += 1;
      console.error(`  FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  for (const record of linked) {
    if (existingTitles.has(record.title)) {
      skipped += 1;
      console.log(`SKIP  ${record.title} — already in library`);
      continue;
    }
    try {
      await createEducationalResource({
        title: record.title,
        resourceType: record.resourceType,
        curriculum: record.curriculum,
        qualification: record.qualification,
        form: record.form,
        subject: record.subject,
        publisher: record.publisher,
        year: record.year,
        description: record.description,
        sourceUrl: record.sourceUrl,
        sourceLabel: record.sourceLabel,
        storageKey: null,
        rightsStatus: "link_only",
        status: "draft",
      });
      existingTitles.add(record.title);
      imported += 1;
      console.log(`LINK  ${record.title} → ${record.sourceUrl}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL  ${record.title} — ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\nDone. Imported ${imported}, skipped ${skipped}, failed ${failed}.`);
  process.exit(failed > 0 ? 1 : 0);
}

void main();
