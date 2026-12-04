export const MABUKU_BASE_URL = "https://find-mabuku.vercel.app";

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
export const CATEGORY_FILTERS = ["All resources", ...Object.values(CATEGORY_LABELS)];

export function categoryForResourceType(resourceType: string | null | undefined): CatalogCategory {
  if (resourceType === "revision_guide" || resourceType === "teacher_guide") return "guides";
  if (resourceType === "syllabus") return "syllabus";
  if (["textbook", "workbook", "course_material"].includes(resourceType ?? "")) return "books";
  return "other";
}
