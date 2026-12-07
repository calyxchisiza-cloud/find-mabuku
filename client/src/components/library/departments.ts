export type DepartmentId =
  | "all"
  | "education-humanities"
  | "languages"
  | "social-sciences"
  | "business"
  | "law"
  | "maths"
  | "sciences"
  | "agriculture"
  | "health"
  | "nursing"
  | "computing"
  | "engineering"
  | "applied-arts"
  | "exams"
  | "general";

export type Department = { id: DepartmentId; label: string; blurb: string };

export const departments: Department[] = [
  { id: "all", label: "All departments", blurb: "Every field in the library" },
  { id: "education-humanities", label: "Education & Humanities", blurb: "Teaching, history, philosophy and religious studies" },
  { id: "languages", label: "Languages & Communication", blurb: "English, Chichewa, French, literature and media" },
  { id: "social-sciences", label: "Social Sciences", blurb: "Sociology, psychology, government, geography and development" },
  { id: "business", label: "Business & Economics", blurb: "Accounting, marketing, management, finance and economics" },
  { id: "law", label: "Law", blurb: "LLB, commercial law, human rights and the Malawi statute book" },
  { id: "maths", label: "Mathematics & Statistics", blurb: "Pure maths, applied maths and statistics" },
  { id: "sciences", label: "Natural Sciences", blurb: "Biology, chemistry, physics and astronomy" },
  { id: "agriculture", label: "Agriculture & Environment", blurb: "Crop and animal science, forestry, fisheries and environmental management" },
  { id: "health", label: "Health Sciences", blurb: "Medicine, pharmacy, laboratory science, public health and anatomy" },
  { id: "nursing", label: "Nursing & Midwifery", blurb: "Nursing practice, midwifery and community health nursing" },
  { id: "computing", label: "Computing & IT", blurb: "Computer science, programming, networking, data science and cybersecurity" },
  { id: "engineering", label: "Engineering & Technology", blurb: "Electrical, civil, mechanical and biomedical engineering, plus technical subjects" },
  { id: "applied-arts", label: "Applied Arts & Home Science", blurb: "Creative arts, clothing and textiles, and home economics" },
  { id: "exams", label: "Exams & Study Skills", blurb: "Syllabi, examination standards and study guides" },
  { id: "general", label: "General & Reference", blurb: "Everything else" },
];

const departmentById = new Map(departments.map((department) => [department.id, department]));

export function departmentLabel(id: DepartmentId) {
  return departmentById.get(id)?.label ?? departmentById.get("general")!.label;
}

function normalise(subject: string) {
  return subject
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[.'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const exact: Record<string, DepartmentId> = {
  mathematics: "maths",
  "additional mathematics": "maths",
  statistics: "maths",
  "applied statistics": "maths",
  "business statistics": "maths",
  biology: "sciences",
  chemistry: "sciences",
  physics: "sciences",
  "physics and chemistry": "sciences",
  "natural sciences": "sciences",
  astronomy: "sciences",
  "physical sciences": "sciences",
  "computer studies": "computing",
  "computer science": "computing",
  "information technology": "computing",
  ict: "computing",
  networking: "computing",
  "computer networking": "computing",
  "data science": "computing",
  "software engineering": "computing",
  "information systems": "computing",
  cybersecurity: "computing",
  "business information systems": "computing",
  economics: "business",
  "business studies": "business",
  "business administration": "business",
  accountancy: "business",
  accounting: "business",
  marketing: "business",
  management: "business",
  finance: "business",
  "banking and finance": "business",
  entrepreneurship: "business",
  tourism: "business",
  "tourism and hospitality": "business",
  "business law": "law",
  law: "law",
  english: "languages",
  chichewa: "languages",
  french: "languages",
  literature: "languages",
  linguistics: "languages",
  communication: "languages",
  "communication studies": "languages",
  sociology: "social-sciences",
  psychology: "social-sciences",
  government: "social-sciences",
  geography: "social-sciences",
  "social and life skills": "social-sciences",
  "development studies": "social-sciences",
  "political science": "social-sciences",
  "social work": "social-sciences",
  "international relations": "social-sciences",
  history: "education-humanities",
  "bible knowledge": "education-humanities",
  "religious and moral education": "education-humanities",
  "religious studies": "education-humanities",
  "theology and religious studies": "education-humanities",
  philosophy: "education-humanities",
  education: "education-humanities",
  "education standards": "education-humanities",
  "early childhood development": "education-humanities",
  agriculture: "agriculture",
  "agricultural science": "agriculture",
  "environmental science": "agriculture",
  forestry: "agriculture",
  fisheries: "agriculture",
  "natural resources": "agriculture",
  agribusiness: "agriculture",
  nursing: "nursing",
  midwifery: "nursing",
  "nursing and midwifery": "nursing",
  "anatomy and physiology": "health",
  pharmacology: "health",
  "public health": "health",
  medicine: "health",
  pharmacy: "health",
  nutrition: "health",
  physiology: "health",
  "biomedical sciences": "health",
  "medical laboratory science": "health",
  "technical drawing": "engineering",
  metalwork: "engineering",
  woodwork: "engineering",
  engineering: "engineering",
  "electrical engineering": "engineering",
  "electrical and electronics engineering": "engineering",
  "civil engineering": "engineering",
  "mechanical engineering": "engineering",
  "biomedical engineering": "engineering",
  electronics: "engineering",
  "clothing and textiles": "applied-arts",
  "home economics": "applied-arts",
  "creative arts": "applied-arts",
  art: "applied-arts",
  design: "applied-arts",
  "examination syllabus": "exams",
  syllabus: "exams",
  "study skills": "exams",
};

const rules: Array<[RegExp, DepartmentId]> = [
  [/midwif/, "nursing"],
  [/nurs/, "nursing"],
  [/law|legal|jurisprud/, "law"],
  [/medicine|medical|pharmac|anatomy|physiolog|health|dental|optometry|radiograph|epidemiolog|clinical/, "health"],
  [/engineer|electric|electronic|mechanic|civil|survey|architecture|construction|technical drawing|metalwork|woodwork/, "engineering"],
  [/computer|computing|informatic|information system|information technology|\bict\b|software|data science|network|cyber|programming|artificial intelligence/, "computing"],
  [/agric|agronom|crop|soil|animal science|livestock|forest|fisher|horticult|food science|environment|natural resource/, "agriculture"],
  [/account|business|econom|market|management|finance|banking|entrepreneur|commerce|tourism|hospitality/, "business"],
  [/statistic|math/, "maths"],
  [/physic|chemistr|biolog|science|astronom/, "sciences"],
  [/english|chichewa|french|language|literat|linguist|communication|journalis/, "languages"],
  [/sociolog|psycholog|geograph|government|politic|social|development studies|international relations/, "social-sciences"],
  [/educat|history|philosoph|religio|theolog|bible|moral/, "education-humanities"],
  [/art|design|clothing|textile|home economics|fashion/, "applied-arts"],
  [/syllab|exam|study skill/, "exams"],
];

export function departmentForSubject(subject: string): DepartmentId {
  const key = normalise(subject);
  if (!key) return "general";
  return exact[key] ?? rules.find(([pattern]) => pattern.test(key))?.[1] ?? "general";
}

export function departmentParams(subject: string) {
  const id = departmentForSubject(subject);
  return { department: id, departmentLabel: departmentLabel(id) };
}
