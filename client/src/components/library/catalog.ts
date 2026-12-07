import { useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { departmentForSubject, departmentLabel, type DepartmentId } from "./departments";

export type ItemType = "paper" | "resource";
export type CategoryId = "all" | "papers" | "books" | "guides" | "syllabus" | "other";

export type Category = { id: CategoryId; label: string; blurb: string };

export const categories: Category[] = [
  { id: "all", label: "All resources", blurb: "Everything in the library" },
  { id: "papers", label: "Past papers", blurb: "Question papers, answer keys and marking schemes" },
  { id: "books", label: "Books", blurb: "Textbooks, workbooks and course material" },
  { id: "guides", label: "Revision guides", blurb: "Revision and teacher guides" },
  { id: "syllabus", label: "Syllabi", blurb: "Official curriculum documents" },
  { id: "other", label: "Other resources", blurb: "Dictionaries and remaining study material" },
];

export type FormId = "Form 1" | "Form 2" | "Form 3" | "Form 4";

export type FormSection = { id: FormId; label: string; blurb: string };

export const formSections: FormSection[] = [
  { id: "Form 1", label: "Form 1", blurb: "Junior secondary starter material" },
  { id: "Form 2", label: "Form 2", blurb: "JCE preparation year" },
  { id: "Form 3", label: "Form 3", blurb: "Upper secondary foundations" },
  { id: "Form 4", label: "Form 4", blurb: "MSCE final year" },
];

export type LevelId = "all" | "secondary" | "tertiary";

export type Level = { id: LevelId; label: string; blurb: string };

export const levels: Level[] = [
  { id: "all", label: "All levels", blurb: "Secondary and tertiary" },
  { id: "secondary", label: "Secondary school", blurb: "Form 1–4, JCE and MSCE" },
  { id: "tertiary", label: "College & university", blurb: "Certificate, diploma and degree programmes" },
];

const TERTIARY_PATTERN = /universit|college|tertiary|diploma|degree|year\s*[1-6]/i;

export function isTertiary(item: Pick<LibraryItem, "qualification" | "form">) {
  return TERTIARY_PATTERN.test(`${item.qualification ?? ""} ${item.form}`);
}

export function levelMatches(item: Pick<LibraryItem, "qualification" | "form">, level: LevelId) {
  if (level === "all") return true;
  return level === "tertiary" ? isTertiary(item) : !isTertiary(item);
}

// Items are tagged with a single form or a range ("Forms 1–4"), so a Form 2
// selection must also match range-tagged material.
export function formMatches(itemForm: string, selected: string) {
  if (!selected || selected === "All forms") return true;
  if (itemForm === selected) return true;
  const selectedNumber = Number(selected.replace(/\D/g, ""));
  if (!selectedNumber) return false;
  const range = itemForm.match(/(\d)\s*[–-]\s*(\d)/);
  if (!range) return false;
  return selectedNumber >= Number(range[1]) && selectedNumber <= Number(range[2]);
}

export const paperTypeLabels: Record<string, string> = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock paper",
  study_notes: "Study notes",
};

export const resourceTypeLabels: Record<string, string> = {
  textbook: "Textbook",
  workbook: "Workbook",
  revision_guide: "Revision guide",
  teacher_guide: "Teacher guide",
  dictionary: "Dictionary",
  syllabus: "Syllabus",
  course_material: "Course material",
  other: "Other resource",
};

export type LibraryItem = {
  key: string;
  itemType: ItemType;
  id: number;
  title: string;
  kindLabel: string;
  category: CategoryId;
  form: string;
  subject: string;
  department: DepartmentId;
  departmentLabel: string;
  year: number | null;
  qualification: string | null;
  publisher: string | null;
  curriculum: string | null;
  description: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  storageKey: string | null;
  rightsStatus: string;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
};

export const itemKey = (itemType: ItemType, id: number) => `${itemType}:${id}` as const;

function categoryForResource(resourceType: string): CategoryId {
  if (["textbook", "workbook", "course_material"].includes(resourceType)) return "books";
  if (["revision_guide", "teacher_guide"].includes(resourceType)) return "guides";
  if (resourceType === "syllabus") return "syllabus";
  return "other";
}

export function readerUrl(item: LibraryItem) {
  return item.storageKey?.startsWith("public/") ? `/api/library/${item.itemType}/${item.id}/file` : item.sourceUrl ?? "";
}

export function downloadUrl(item: LibraryItem) {
  return item.storageKey?.startsWith("public/") ? `/api/library/${item.itemType}/${item.id}/download` : null;
}

export function hostedIsPdf(item: LibraryItem) {
  return Boolean(item.storageKey?.startsWith("public/") && item.storageKey.toLowerCase().endsWith(".pdf"));
}

export function formatCount(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function coverUrl(item: LibraryItem) {
  return `/covers/${item.itemType}-${item.id}.jpg`;
}

export function searchHaystack(item: LibraryItem) {
  return [item.title, item.subject, item.departmentLabel, item.form, item.year ?? "", item.kindLabel, item.qualification ?? "", item.publisher ?? "", item.curriculum ?? "", item.sourceLabel ?? ""]
    .join(" ")
    .toLowerCase();
}

export function useLibraryCatalog() {
  const catalogOptions = { retry: false, staleTime: 5 * 60_000, gcTime: 30 * 60_000 } as const;
  const papersQuery = trpc.papers.list.useQuery(undefined, catalogOptions);
  const resourcesQuery = trpc.resources.list.useQuery(undefined, catalogOptions);

  const items = useMemo<LibraryItem[]>(() => {
    const papers = (papersQuery.data ?? []).map(paperToItem);
    const resources = (resourcesQuery.data ?? []).map(resourceToItem);
    return [...papers, ...resources];
  }, [papersQuery.data, resourcesQuery.data]);

  return {
    items,
    isLoading: papersQuery.isLoading || resourcesQuery.isLoading,
    error: papersQuery.error ?? resourcesQuery.error ?? null,
  };
}

export function coverTone(item: LibraryItem) {
  if (item.category === "books") {
    const tones = ["cover-green", "cover-clay", "cover-slate", "cover-ink"];
    let hash = 0;
    for (const char of item.key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return tones[hash % tones.length];
  }
  switch (item.category) {
    case "papers":
      return "cover-ink";
    case "guides":
      return "cover-ochre";
    case "syllabus":
      return "cover-sage";
    default:
      return "cover-slate";
  }
}

type PaperRow = {
  id: number;
  title: string;
  paperType: string;
  form: string;
  subject: string;
  year: number | null;
  qualification: string;
  description: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  storageKey: string | null;
  rightsStatus: string;
  viewCount: number;
  downloadCount: number;
  createdAt: Date | string;
};

type ResourceRow = {
  id: number;
  title: string;
  resourceType: string;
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
  viewCount: number;
  downloadCount: number;
  createdAt: Date | string;
};

export function paperToItem(paper: PaperRow): LibraryItem {
  return {
    key: itemKey("paper", paper.id),
    itemType: "paper",
    id: paper.id,
    title: paper.title,
    kindLabel: paperTypeLabels[paper.paperType] ?? "Past paper",
    category: "papers",
    form: paper.form,
    subject: paper.subject,
    department: departmentForSubject(paper.subject),
    departmentLabel: departmentLabel(departmentForSubject(paper.subject)),
    year: paper.year,
    qualification: paper.qualification,
    publisher: null,
    curriculum: null,
    description: paper.description,
    sourceUrl: paper.sourceUrl,
    sourceLabel: paper.sourceLabel,
    storageKey: paper.storageKey,
    rightsStatus: paper.rightsStatus,
    viewCount: paper.viewCount,
    downloadCount: paper.downloadCount,
    createdAt: String(paper.createdAt),
  };
}

export function resourceToItem(resource: ResourceRow): LibraryItem {
  return {
    key: itemKey("resource", resource.id),
    itemType: "resource",
    id: resource.id,
    title: resource.title,
    kindLabel: resourceTypeLabels[resource.resourceType] ?? "Resource",
    category: categoryForResource(resource.resourceType),
    form: resource.form,
    subject: resource.subject,
    department: departmentForSubject(resource.subject),
    departmentLabel: departmentLabel(departmentForSubject(resource.subject)),
    year: resource.year,
    qualification: resource.qualification,
    publisher: resource.publisher,
    curriculum: resource.curriculum,
    description: resource.description,
    sourceUrl: resource.sourceUrl,
    sourceLabel: resource.sourceLabel,
    storageKey: resource.storageKey,
    rightsStatus: resource.rightsStatus,
    viewCount: resource.viewCount,
    downloadCount: resource.downloadCount,
    createdAt: String(resource.createdAt),
  };
}

export function initials(title: string) {
  return title
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}
