export type FacultyId =
  | "education"
  | "humanities"
  | "business"
  | "law"
  | "computing"
  | "engineering"
  | "health"
  | "agriculture"
  | "science"
  | "arts"
  | "school"
  | "general";

export type Faculty = { id: FacultyId; label: string; blurb: string };

export const faculties: Faculty[] = [
  { id: "education", label: "Education", blurb: "Teacher education across humanities, languages, sciences, mathematics and agriculture" },
  { id: "humanities", label: "Humanities & Social Sciences", blurb: "History, languages, philosophy, sociology, psychology, politics and development" },
  { id: "business", label: "Business & Management", blurb: "Accountancy, finance, management, economics, marketing, procurement and tourism" },
  { id: "law", label: "Law", blurb: "LLB and legal studies" },
  { id: "computing", label: "Computing & IT", blurb: "Computer science, IT, software, networks, security and data science" },
  { id: "engineering", label: "Engineering", blurb: "Civil, electrical, telecom, mechanical, biomedical, mining and energy engineering" },
  { id: "health", label: "Health Sciences", blurb: "Medicine, nursing, midwifery, pharmacy, laboratory science and public health" },
  { id: "agriculture", label: "Agriculture & Environment", blurb: "Crop, animal, soil, horticulture, forestry, fisheries, food and agribusiness" },
  { id: "science", label: "Natural Sciences", blurb: "Biology, chemistry, physics, mathematics, statistics and earth science" },
  { id: "arts", label: "Arts, Media & Design", blurb: "Fine art, music, media and journalism, design and textiles" },
  { id: "school", label: "Secondary School", blurb: "Form 1–4 textbooks, revision guides and past papers" },
  { id: "general", label: "General", blurb: "Reference and uncategorised material" },
];

const facultyById = new Map(faculties.map((faculty) => [faculty.id, faculty]));

export const programmes = [
  { id: "education-humanities", label: "Education (Humanities)", faculty: "education", blurb: "BEd humanities, history and languages teaching" },
  { id: "education-languages", label: "Education (Languages)", faculty: "education", blurb: "BEd English, Chichewa and French teaching" },
  { id: "education-sciences", label: "Education (Sciences)", faculty: "education", blurb: "BEd biology, chemistry and physics teaching" },
  { id: "education-mathematics", label: "Education (Mathematics)", faculty: "education", blurb: "BEd mathematics teaching" },
  { id: "education-agriculture", label: "Education (Agriculture)", faculty: "education", blurb: "BEd agriculture teaching" },
  { id: "early-childhood", label: "Early Childhood Development", faculty: "education", blurb: "Early childhood education and development" },

  { id: "humanities", label: "Humanities", faculty: "humanities", blurb: "BA Humanities" },
  { id: "history", label: "History", faculty: "humanities", blurb: "African and world history" },
  { id: "philosophy-religion", label: "Philosophy & Religious Studies", faculty: "humanities", blurb: "Philosophy, theology and religious studies" },
  { id: "linguistics", label: "Linguistics & Chichewa", faculty: "humanities", blurb: "Linguistics, African languages and Chichewa" },
  { id: "english-literature", label: "English & Literature", faculty: "humanities", blurb: "English language and literary studies" },
  { id: "sociology", label: "Sociology", faculty: "humanities", blurb: "Sociology, social theory and population studies" },
  { id: "psychology", label: "Psychology", faculty: "humanities", blurb: "Psychology and human behaviour" },
  { id: "political-science", label: "Political Science & IR", faculty: "humanities", blurb: "Political science, government and international relations" },
  { id: "public-administration", label: "Public Administration", faculty: "humanities", blurb: "Public administration and public policy" },
  { id: "social-work", label: "Social Work", faculty: "humanities", blurb: "Social work and community practice" },
  { id: "development-studies", label: "Development Studies", faculty: "humanities", blurb: "Development studies and development economics" },
  { id: "geography", label: "Geography", faculty: "humanities", blurb: "Human and physical geography" },

  { id: "accountancy", label: "Accountancy", faculty: "business", blurb: "Accounting, auditing and taxation" },
  { id: "banking-finance", label: "Banking & Finance", faculty: "business", blurb: "Banking, finance and insurance" },
  { id: "business-administration", label: "Business Administration", faculty: "business", blurb: "Management, entrepreneurship and general business" },
  { id: "economics", label: "Economics", faculty: "business", blurb: "Economics and development economics" },
  { id: "marketing", label: "Marketing", faculty: "business", blurb: "Marketing and sales management" },
  { id: "procurement-supply", label: "Procurement & Supply", faculty: "business", blurb: "Procurement, logistics and supply chain management" },
  { id: "tourism-hospitality", label: "Tourism & Hospitality", faculty: "business", blurb: "Tourism, hospitality and event management" },

  { id: "law", label: "Law (LLB)", faculty: "law", blurb: "LLB, commercial law and Malawian statutes" },

  { id: "computer-science", label: "Computer Science", faculty: "computing", blurb: "Programming, algorithms, networking and computer science foundations" },
  { id: "information-technology", label: "Information Technology", faculty: "computing", blurb: "IT support, systems and applied computing" },
  { id: "information-systems", label: "Information Systems", faculty: "computing", blurb: "Management information systems and business computing" },
  { id: "software-engineering", label: "Software Engineering", faculty: "computing", blurb: "Software design, engineering methods and testing" },
  { id: "cybersecurity", label: "Cybersecurity", faculty: "computing", blurb: "Security, cryptography and network defence" },
  { id: "data-science", label: "Data Science", faculty: "computing", blurb: "Data science, analytics, AI and machine learning" },
  { id: "computer-engineering", label: "Computer Engineering", faculty: "computing", blurb: "Computer hardware, embedded systems and systems security" },

  { id: "civil-engineering", label: "Civil Engineering", faculty: "engineering", blurb: "Structures, materials, surveying and construction" },
  { id: "electrical-engineering", label: "Electrical & Electronics Engineering", faculty: "engineering", blurb: "Circuits, machines, power and electronics" },
  { id: "telecom-engineering", label: "Telecommunications Engineering", faculty: "engineering", blurb: "Telecommunications, signals and networks" },
  { id: "mechanical-engineering", label: "Mechanical Engineering", faculty: "engineering", blurb: "Mechanics, thermodynamics, machines and manufacturing" },
  { id: "biomedical-engineering", label: "Biomedical Engineering", faculty: "engineering", blurb: "Medical devices and biomedical systems" },
  { id: "mining-engineering", label: "Mining & Metallurgy", faculty: "engineering", blurb: "Mining, minerals, metallurgy and geological engineering" },
  { id: "agricultural-engineering", label: "Agricultural Engineering", faculty: "engineering", blurb: "Farm machinery, irrigation and food processing engineering" },
  { id: "renewable-energy", label: "Renewable Energy Engineering", faculty: "engineering", blurb: "Solar, hydro, wind and energy systems" },

  { id: "medicine", label: "Medicine & Surgery", faculty: "health", blurb: "MBBS and clinical medicine foundations" },
  { id: "nursing", label: "Nursing", faculty: "health", blurb: "Nursing practice and patient care" },
  { id: "midwifery", label: "Midwifery", faculty: "health", blurb: "Midwifery and maternal-newborn care" },
  { id: "pharmacy", label: "Pharmacy", faculty: "health", blurb: "Pharmacy, pharmacology and pharmaceutics" },
  { id: "medical-laboratory", label: "Medical Laboratory Science", faculty: "health", blurb: "Laboratory diagnostics and biomedical sciences" },
  { id: "public-health", label: "Public Health", faculty: "health", blurb: "Public and environmental health and epidemiology" },
  { id: "physiotherapy", label: "Physiotherapy", faculty: "health", blurb: "Physiotherapy and occupational therapy" },
  { id: "nutrition-dietetics", label: "Nutrition & Dietetics", faculty: "health", blurb: "Nutrition, dietetics and food science" },
  { id: "medical-imaging", label: "Medical Imaging & Radiography", faculty: "health", blurb: "Radiography, imaging and radiation science" },
  { id: "clinical-medicine", label: "Clinical Medicine", faculty: "health", blurb: "Clinical medicine, anaesthesia and clinical officer training" },
  { id: "dentistry", label: "Dentistry & Oral Health", faculty: "health", blurb: "Dentistry, dental therapy and oral hygiene" },
  { id: "optometry", label: "Optometry", faculty: "health", blurb: "Optometry and vision science" },

  { id: "crop-science", label: "Crop Science & Agronomy", faculty: "agriculture", blurb: "Agronomy, crop production and plant science" },
  { id: "animal-science", label: "Animal Science", faculty: "agriculture", blurb: "Animal production and livestock science" },
  { id: "soil-science", label: "Soil Science", faculty: "agriculture", blurb: "Soils, soil fertility and soil-water management" },
  { id: "horticulture", label: "Horticulture", faculty: "agriculture", blurb: "Horticulture and vegetable production" },
  { id: "forestry", label: "Forestry", faculty: "agriculture", blurb: "Forestry and forest resources" },
  { id: "fisheries", label: "Fisheries & Aquaculture", faculty: "agriculture", blurb: "Fisheries, aquaculture and aquatic resources" },
  { id: "environmental-science", label: "Environmental Science", faculty: "agriculture", blurb: "Environmental science, natural resources and conservation" },
  { id: "food-science", label: "Food Science & Technology", faculty: "agriculture", blurb: "Food science, processing and technology" },
  { id: "agribusiness", label: "Agribusiness & Agricultural Economics", faculty: "agriculture", blurb: "Agribusiness, agricultural economics and extension" },

  { id: "biology", label: "Biology", faculty: "science", blurb: "Biology, botany, zoology and microbiology" },
  { id: "chemistry", label: "Chemistry", faculty: "science", blurb: "Chemistry, industrial chemistry and biochemistry" },
  { id: "physics", label: "Physics", faculty: "science", blurb: "Physics, applied physics and astronomy" },
  { id: "mathematics", label: "Mathematics", faculty: "science", blurb: "Pure and applied mathematics" },
  { id: "statistics", label: "Statistics", faculty: "science", blurb: "Statistics, biostatistics and demography" },
  { id: "earth-science", label: "Earth Science & Geology", faculty: "science", blurb: "Geology, earth science and environmental geoscience" },

  { id: "fine-art", label: "Fine Art", faculty: "arts", blurb: "Fine art, visual arts, theatre and drama" },
  { id: "music", label: "Music", faculty: "arts", blurb: "Music and musicology" },
  { id: "media-journalism", label: "Media & Journalism", faculty: "arts", blurb: "Media, journalism and communication" },
  { id: "design", label: "Design & Textiles", faculty: "arts", blurb: "Design, graphic design, fashion and textiles" },

  { id: "school", label: "Secondary School (Form 1–4)", faculty: "school", blurb: "MSCE and JCE textbooks, revision guides and past papers" },
  { id: "general", label: "General & Reference", faculty: "general", blurb: "Reference and uncategorised material" },
] as const;

export type ProgrammeId = (typeof programmes)[number]["id"];

const programmeById = new Map<string, (typeof programmes)[number]>(programmes.map((programme) => [programme.id, programme]));

export function programmeLabel(id: ProgrammeId | string) {
  return programmeById.get(id)?.label ?? "General & Reference";
}

export function programmeFaculty(id: ProgrammeId | string): FacultyId {
  return (programmeById.get(id)?.faculty ?? "general") as FacultyId;
}

export function facultyLabel(id: FacultyId | string) {
  return facultyById.get(id as FacultyId)?.label ?? "General";
}

export function programmesForFaculty(faculty: FacultyId) {
  return programmes.filter((programme) => programme.faculty === faculty);
}

function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[().'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const programmeByLabel = new Map(programmes.map((programme) => [normalise(programme.label), programme.id as ProgrammeId]));

export function isTertiaryItem(input: { qualification?: string | null; form?: string }) {
  const qualification = (input.qualification ?? "").toLowerCase();
  if (/universit|college|tertiary|diploma|degree/.test(qualification)) return true;
  return /^years?\s*\d/i.test(input.form ?? "");
}

export function isSecondaryItem(input: { qualification?: string | null; form?: string }) {
  const qualification = (input.qualification ?? "").toLowerCase();
  if (/secondary|jce|msce/.test(qualification)) return true;
  return /^forms?\s*\d/i.test(input.form ?? "");
}

const exact: Record<string, ProgrammeId> = {
  education: "education-humanities",
  "education humanities": "education-humanities",
  humanities: "humanities",
  "education languages": "education-languages",
  "english education": "education-languages",
  "education sciences": "education-sciences",
  "science education": "education-sciences",
  "education mathematics": "education-mathematics",
  "mathematics education": "education-mathematics",
  "education agriculture": "education-agriculture",
  "agricultural education": "education-agriculture",
  "early childhood development": "early-childhood",
  "early childhood education": "early-childhood",

  history: "history",
  philosophy: "philosophy-religion",
  "religious studies": "philosophy-religion",
  "theology and religious studies": "philosophy-religion",
  theology: "philosophy-religion",
  linguistics: "linguistics",
  chichewa: "linguistics",
  french: "linguistics",
  "african languages": "linguistics",
  english: "english-literature",
  literature: "english-literature",
  "english literature": "english-literature",
  sociology: "sociology",
  "population studies": "sociology",
  psychology: "psychology",
  government: "political-science",
  "political science": "political-science",
  "international relations": "political-science",
  "public administration": "public-administration",
  "social work": "social-work",
  "development studies": "development-studies",
  geography: "geography",

  accountancy: "accountancy",
  accounting: "accountancy",
  auditing: "accountancy",
  taxation: "accountancy",
  "banking and finance": "banking-finance",
  banking: "banking-finance",
  finance: "banking-finance",
  insurance: "banking-finance",
  "business administration": "business-administration",
  "business studies": "business-administration",
  "business management": "business-administration",
  management: "business-administration",
  entrepreneurship: "business-administration",
  economics: "economics",
  "development economics": "economics",
  marketing: "marketing",
  procurement: "procurement-supply",
  "procurement and supply": "procurement-supply",
  "supply chain management": "procurement-supply",
  logistics: "procurement-supply",
  tourism: "tourism-hospitality",
  "tourism and hospitality": "tourism-hospitality",
  "hospitality management": "tourism-hospitality",

  law: "law",
  llb: "law",
  "business law": "law",
  "commercial law": "law",

  "computer science": "computer-science",
  computing: "computer-science",
  programming: "computer-science",
  networking: "computer-science",
  "computer networking": "computer-science",
  "information technology": "information-technology",
  ict: "information-technology",
  "information systems": "information-systems",
  "management information systems": "information-systems",
  "business information systems": "information-systems",
  "software engineering": "software-engineering",
  cybersecurity: "cybersecurity",
  "cyber security": "cybersecurity",
  "network security": "cybersecurity",
  "information security": "cybersecurity",
  "data science": "data-science",
  "data analytics": "data-science",
  "artificial intelligence": "data-science",
  "machine learning": "data-science",
  "computer engineering": "computer-engineering",
  "computer systems": "computer-engineering",
  "computer systems and security": "computer-engineering",
  electronics: "electrical-engineering",

  "civil engineering": "civil-engineering",
  "construction engineering": "civil-engineering",
  "quantity surveying": "civil-engineering",
  "land surveying": "civil-engineering",
  architecture: "civil-engineering",
  "urban planning": "civil-engineering",
  "real estate": "civil-engineering",
  "electrical engineering": "electrical-engineering",
  "electrical and electronics engineering": "electrical-engineering",
  "electronics engineering": "electrical-engineering",
  telecommunications: "telecom-engineering",
  "telecommunications engineering": "telecom-engineering",
  "telecom engineering": "telecom-engineering",
  "mechanical engineering": "mechanical-engineering",
  "industrial engineering": "mechanical-engineering",
  "automobile engineering": "mechanical-engineering",
  "biomedical engineering": "biomedical-engineering",
  "mining engineering": "mining-engineering",
  metallurgy: "mining-engineering",
  "metallurgical engineering": "mining-engineering",
  "geological engineering": "mining-engineering",
  "mineral processing": "mining-engineering",
  "agricultural engineering": "agricultural-engineering",
  "irrigation engineering": "agricultural-engineering",
  "renewable energy": "renewable-energy",
  "renewable energy engineering": "renewable-energy",
  "energy engineering": "renewable-energy",
  "energy systems": "renewable-energy",

  medicine: "medicine",
  "medicine and surgery": "medicine",
  mbbs: "medicine",
  surgery: "medicine",
  anatomy: "medicine",
  "anatomy and physiology": "medicine",
  physiology: "medicine",
  nursing: "nursing",
  "nursing and midwifery": "nursing",
  midwifery: "midwifery",
  pharmacy: "pharmacy",
  pharmacology: "pharmacy",
  pharmaceutics: "pharmacy",
  "pharmaceutical sciences": "pharmacy",
  "medical laboratory science": "medical-laboratory",
  "medical laboratory sciences": "medical-laboratory",
  "medical laboratory technology": "medical-laboratory",
  "biomedical sciences": "medical-laboratory",
  "medical microbiology": "medical-laboratory",
  haematology: "medical-laboratory",
  "public health": "public-health",
  "environmental health": "public-health",
  epidemiology: "public-health",
  "community health": "public-health",
  physiotherapy: "physiotherapy",
  "occupational therapy": "physiotherapy",
  nutrition: "nutrition-dietetics",
  dietetics: "nutrition-dietetics",
  "nutrition and dietetics": "nutrition-dietetics",
  "food and nutrition": "nutrition-dietetics",
  "medical imaging": "medical-imaging",
  radiography: "medical-imaging",
  radiology: "medical-imaging",
  "clinical medicine": "clinical-medicine",
  anaesthesia: "clinical-medicine",
  anesthesia: "clinical-medicine",
  dentistry: "dentistry",
  "dental therapy": "dentistry",
  "oral health": "dentistry",
  "oral hygiene": "dentistry",
  optometry: "optometry",

  agriculture: "crop-science",
  "agricultural science": "crop-science",
  agronomy: "crop-science",
  "crop science": "crop-science",
  "crop production": "crop-science",
  "plant science": "crop-science",
  "plant pathology": "crop-science",
  irrigation: "crop-science",
  "animal science": "animal-science",
  "animal production": "animal-science",
  "livestock science": "animal-science",
  "soil science": "soil-science",
  "soil and water": "soil-science",
  horticulture: "horticulture",
  floriculture: "horticulture",
  forestry: "forestry",
  "forest resources": "forestry",
  fisheries: "fisheries",
  aquaculture: "fisheries",
  "fisheries and aquaculture": "fisheries",
  "environmental science": "environmental-science",
  "natural resources": "environmental-science",
  conservation: "environmental-science",
  wildlife: "environmental-science",
  "food science": "food-science",
  "food technology": "food-science",
  "food science and technology": "food-science",
  agribusiness: "agribusiness",
  "agricultural economics": "agribusiness",
  "agricultural extension": "agribusiness",

  biology: "biology",
  botany: "biology",
  zoology: "biology",
  "biological sciences": "biology",
  microbiology: "biology",
  chemistry: "chemistry",
  "industrial chemistry": "chemistry",
  "analytical chemistry": "chemistry",
  biochemistry: "chemistry",
  physics: "physics",
  "applied physics": "physics",
  astronomy: "physics",
  astrophysics: "physics",
  mathematics: "mathematics",
  "applied mathematics": "mathematics",
  "additional mathematics": "mathematics",
  "pure mathematics": "mathematics",
  "mathematical sciences": "mathematics",
  statistics: "statistics",
  "applied statistics": "statistics",
  "business statistics": "statistics",
  biostatistics: "statistics",
  demography: "statistics",
  geology: "earth-science",
  "earth science": "earth-science",
  "environmental geoscience": "earth-science",

  "creative arts": "fine-art",
  art: "fine-art",
  "fine art": "fine-art",
  "visual arts": "fine-art",
  theatre: "fine-art",
  drama: "fine-art",
  music: "music",
  musicology: "music",
  media: "media-journalism",
  journalism: "media-journalism",
  "media and communication": "media-journalism",
  "communication studies": "media-journalism",
  "mass communication": "media-journalism",
  communication: "media-journalism",
  design: "design",
  "graphic design": "design",
  "fashion design": "design",
  "clothing and textiles": "design",
  "textile design": "design",
  "home economics": "design",

  "study skills": "school",
  "examination syllabus": "school",
  syllabus: "school",
};

const rules: Array<[RegExp, ProgrammeId]> = [
  [/midwif/, "midwifery"],
  [/medical laboratory|medical lab|haematolog|histopath/, "medical-laboratory"],
  [/pharmac|pharmaceut/, "pharmacy"],
  [/dentist|dental|oral health/, "dentistry"],
  [/optometr/, "optometry"],
  [/radiograph|medical imaging|radiology/, "medical-imaging"],
  [/physiotherap|occupational therap/, "physiotherapy"],
  [/nutrition|dietetic/, "nutrition-dietetics"],
  [/public health|epidemiolog|environmental health/, "public-health"],
  [/nurs/, "nursing"],
  [/medicine|medical|anatomy|physiolog|clinical|surgery/, "medicine"],
  [/business law|commercial law|llb|\blaw\b|legal|jurisprud/, "law"],
  [/computer engineering|computer systems/, "computer-engineering"],
  [/cyber|information security|network security/, "cybersecurity"],
  [/data science|data analytics|machine learning|artificial intelligence/, "data-science"],
  [/software engineering/, "software-engineering"],
  [/information system/, "information-systems"],
  [/information technology|\bict\b/, "information-technology"],
  [/computer|computing|programming|network|informatic/, "computer-science"],
  [/telecom/, "telecom-engineering"],
  [/agricultural engineering|irrigation engineering/, "agricultural-engineering"],
  [/biomedical engineering/, "biomedical-engineering"],
  [/mining|metallurg|geological engineering|mineral/, "mining-engineering"],
  [/renewable|energy engineering|energy systems/, "renewable-energy"],
  [/civil engineering|construction|quantity surveying|land surveying|architecture|urban planning/, "civil-engineering"],
  [/mechanical|industrial engineering|automobile/, "mechanical-engineering"],
  [/electrical|electronic/, "electrical-engineering"],
  [/engineer/, "civil-engineering"],
  [/agribusiness|agricultural econom|agricultural extension/, "agribusiness"],
  [/agronom|crop|plant science|plant pathology/, "crop-science"],
  [/animal science|animal production|livestock/, "animal-science"],
  [/soil/, "soil-science"],
  [/horticultur/, "horticulture"],
  [/forest/, "forestry"],
  [/fisher|aquacultur/, "fisheries"],
  [/food science|food technology/, "food-science"],
  [/environment|natural resource|conservation|wildlife/, "environmental-science"],
  [/agric/, "crop-science"],
  [/account|audit|taxation/, "accountancy"],
  [/banking|finance|insurance/, "banking-finance"],
  [/procurement|supply chain|logistics/, "procurement-supply"],
  [/tourism|hospitality/, "tourism-hospitality"],
  [/marketing/, "marketing"],
  [/econom/, "economics"],
  [/business|management|entrepreneur|commerce/, "business-administration"],
  [/statistic|biostatistic|demograph/, "statistics"],
  [/math/, "mathematics"],
  [/chemistr/, "chemistry"],
  [/physic|astronom|astrophysic/, "physics"],
  [/biolog|botan|zoolog|microbiolog/, "biology"],
  [/geolog|earth science/, "earth-science"],
  [/geograph/, "geography"],
  [/social work|community development/, "social-work"],
  [/development studies|development econom/, "development-studies"],
  [/public administration|public policy/, "public-administration"],
  [/political|government|international relations/, "political-science"],
  [/sociolog|population/, "sociology"],
  [/psycholog/, "psychology"],
  [/chichewa|linguist|african language|french/, "linguistics"],
  [/english|literature/, "english-literature"],
  [/journalis|media|communication/, "media-journalism"],
  [/music/, "music"],
  [/fine art|visual art|creative art|theatre|drama|\bart\b/, "fine-art"],
  [/design|textile|fashion|clothing/, "design"],
  [/philosoph|religio|theolog|bible|moral/, "philosophy-religion"],
  [/history/, "history"],
  [/educat|teaching|pedagog/, "education-humanities"],
  [/syllab|exam|study skill/, "school"],
];

export function programmeForSubject(subject: string): ProgrammeId {
  const key = normalise(subject);
  if (!key) return "general";
  return programmeByLabel.get(key) ?? exact[key] ?? rules.find(([pattern]) => pattern.test(key))?.[1] ?? "general";
}

export function programmeForItem(input: { subject: string; qualification?: string | null; form?: string }): ProgrammeId {
  if (isSecondaryItem(input)) return "school";
  const fromQualification = programmeByLabel.get(normalise(input.qualification ?? ""));
  if (fromQualification && fromQualification !== "school") return fromQualification;
  if (isTertiaryItem(input)) return programmeForSubject(input.subject);
  return programmeForSubject(input.subject);
}

export function programmeParams(input: { subject: string; qualification?: string | null; form?: string }) {
  const programme = programmeForItem(input);
  const faculty = programmeFaculty(programme);
  return { programme, programmeLabel: programmeLabel(programme), faculty, facultyLabel: facultyLabel(faculty) };
}
