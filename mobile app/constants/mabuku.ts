export const MABUKU_BASE_URL = "https://findmabuku.online";

export const MabukuColors = {
  primary: "#23483A",
  ink: "#1C2A21",
  paper: "#FAF7F0",
  cream: "#F2ECDF",
  mint: "#DBE7D7",
  sage: "#C7DAC4",
  card: "#FFFDF8",
  muted: "#6B756B",
  border: "#E4DDCD",
  accent: "#E47B3F",
  accentSoft: "#F2D2B4",
  destructive: "#B53B34",
  white: "#FFFFFF",
} as const;

export const CATEGORY_LABELS = {
  books: "Books",
  guides: "Revision guides",
  papers: "Past papers",
  syllabus: "Syllabi",
  other: "Other resources",
} as const;

export type CatalogCategory = keyof typeof CATEGORY_LABELS;
export type CatalogItemType = "paper" | "resource";

export type CatalogItem = {
  key: string;
  itemType: CatalogItemType;
  id: number;
  title: string;
  kindLabel: string;
  category: CatalogCategory;
  form: string;
  subject: string;
  year: number | null;
  qualification: string | null;
  publisher: string | null;
  curriculum: string | null;
  description: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  storageKey: string | null;
  rightsStatus: string;
  createdAt: string;
  paperType?: string | null;
  resourceType?: string | null;
};

export const FORM_FILTERS = ["All forms", "Form 1", "Form 2", "Form 3", "Form 4"];
export const YEAR_FILTERS = ["All years", "Year 1", "Year 2", "Year 3", "Year 4"];
export const STANDARD_FILTERS = ["All standards", "Standard 1", "Standard 2", "Standard 3", "Standard 4", "Standard 5", "Standard 6", "Standard 7", "Standard 8"];
export const LEVEL_FILTERS = ["All levels", "Primary school", "Secondary school", "College & university"] as const;
export const CATEGORY_FILTERS = ["All resources", ...Object.values(CATEGORY_LABELS)];

export type CatalogLevel = "primary" | "secondary" | "tertiary";

export function levelFor(item: Pick<CatalogItem, "qualification" | "form">): CatalogLevel {
  const qualification = (item.qualification ?? "").toLowerCase();
  const form = item.form ?? "";
  if (/primary|pslce/.test(qualification) || /^standards?\b/i.test(form)) return "primary";
  if (/univers|college|tertiary/.test(qualification)) return "tertiary";
  if (/^years?\b/i.test(form)) return "tertiary";
  return "secondary";
}

export function formMatchesYear(form: string | null | undefined, year: string): boolean {
  if (!form || year === "All years") return true;
  const number = year.replace("Year ", "");
  return new RegExp(`(^|\\D)${number}(\\D|$)`).test(form);
}

export function categoryForResourceType(resourceType: string | null | undefined): CatalogCategory {
  if (resourceType === "revision_guide" || resourceType === "teacher_guide") return "guides";
  if (resourceType === "syllabus") return "syllabus";
  if (["textbook", "workbook", "course_material"].includes(resourceType ?? "")) return "books";
  return "other";
}
