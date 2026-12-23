import { useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { deviceQuery } from "@/lib/device";
import { programmeParams, type FacultyId, type ProgrammeId } from "./programmes";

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

export type LevelId = "all" | "primary" | "secondary" | "tertiary";

export type Level = { id: LevelId; label: string; blurb: string };

export const levels: Level[] = [
  { id: "all", label: "All levels", blurb: "Primary, secondary and tertiary" },
  { id: "primary", label: "Primary school", blurb: "Standard 1–8 and PSLCE" },
  { id: "secondary", label: "Secondary school", blurb: "Form 1–4, JCE and MSCE" },
  { id: "tertiary", label: "College & university", blurb: "Certificate, diploma and degree programmes" },
];

const TERTIARY_PATTERN = /universit|college|tertiary|diploma|degree|year\s*[1-6]/i;

export function isTertiary(item: Pick<LibraryItem, "qualification" | "form">) {
  return TERTIARY_PATTERN.test(`${item.qualification ?? ""} ${item.form}`);
}

const PRIMARY_PATTERN = /primary|pslce|standards?\s*[1-8]/i;

export function isPrimary(item: Pick<LibraryItem, "qualification" | "form">) {
  return PRIMARY_PATTERN.test(`${item.qualification ?? ""} ${item.form}`);
}

export const primaryStandards = ["Standard 1", "Standard 2", "Standard 3", "Standard 4", "Standard 5", "Standard 6", "Standard 7", "Standard 8"];

export function levelMatches(item: Pick<LibraryItem, "qualification" | "form">, level: LevelId) {
  if (level === "all") return true;
  if (level === "primary") return isPrimary(item);
  if (level === "tertiary") return isTertiary(item);
  return !isTertiary(item) && !isPrimary(item);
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
  programme: ProgrammeId;
  programmeLabel: string;
  faculty: FacultyId;
  facultyLabel: string;
  year: number | null;
  qualification: string | null;
  publisher: string | null;
  uploaderName?: string | null;
  uploaderUserId?: number | null;
  uploaderAvatarUrl?: string | null;
  curriculum: string | null;
  description: string | null;
  sourceUrl: string | null;
  sourceLabel: string | null;
  storageKey: string | null;
  rightsStatus: string;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
  priceMwk?: number | null;
  listingId?: number | null;
  sellerName?: string | null;
  sellerUserId?: number | null;
  purchased?: boolean;
  ownedByMe?: boolean;
  coverSrc?: string | null;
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
  if (!item.storageKey?.startsWith("public/")) return null;
  const device = deviceQuery();
  return `/api/library/${item.itemType}/${item.id}/download${device ? `?${device}` : ""}`;
}

export function hostedIsPdf(item: LibraryItem) {
  return Boolean(item.storageKey?.startsWith("public/") && item.storageKey.toLowerCase().endsWith(".pdf"));
}

export function formatCount(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function coverUrl(item: Pick<LibraryItem, "itemType" | "id" | "coverSrc">) {
  return item.coverSrc ?? `/covers/${item.itemType}-${item.id}.jpg`;
}

export function cleanSourceName(label: string | null | undefined) {
  if (!label) return null;
  let value = label.trim();
  if (!value) return null;
  if (/^(community submission|admin upload)$/i.test(value)) return null;
  if (/^notesshare\b/i.test(value)) return "NotesShare";
  if (/\bopenstax\b/i.test(value)) return "OpenStax";
  if (/\bwikibooks\b/i.test(value)) return "Wikibooks";
  if (/\bsiyavula\b/i.test(value)) return "Siyavula";
  if (/\bbccampus\b/i.test(value)) return "BCcampus";
  value = value.replace(/\s*\([^)]*\)\s*$/g, "").trim();
  value = value.replace(/\s+(pdfs?|official(?:\s+pdf)?|book page|open education)$/i, "").trim();
  return value.slice(0, 80) || null;
}

/** Person who published the book first; website/source next; imprint last. */
export function displayPublisher(row: { uploaderName?: string | null; sellerName?: string | null; sourceLabel?: string | null; publisher?: string | null }) {
  return row.uploaderName?.trim() || row.sellerName?.trim() || cleanSourceName(row.sourceLabel) || row.publisher?.trim() || "Find Mabuku";
}

export function publisherMatches(item: LibraryItem, needle: string) {
  const wanted = needle.trim().toLowerCase();
  if (!wanted) return true;
  const labels = [item.publisher, item.uploaderName, item.sellerName, item.sourceLabel, cleanSourceName(item.sourceLabel)]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase());
  return labels.some((value) => value === wanted || value.includes(wanted));
}

export type PublisherCard = {
  name: string;
  kind: "person" | "source";
  userId?: number | null;
  avatarUrl?: string | null;
  itemCount: number;
  views: number;
  downloads: number;
  sales: number;
  score: number;
};

export function publisherHref(item: Pick<LibraryItem, "uploaderUserId" | "sellerUserId" | "publisher" | "uploaderName" | "sellerName" | "sourceLabel">) {
  const userId = item.uploaderUserId ?? item.sellerUserId;
  if (userId) return `/publishers/u/${userId}`;
  const source = cleanSourceName(item.sourceLabel);
  if (source) return `/publishers/c/${encodeURIComponent(source)}`;
  const name = item.publisher?.trim() || item.uploaderName?.trim() || item.sellerName?.trim();
  return name ? `/publishers/c/${encodeURIComponent(name)}` : "/publishers";
}

export function publisherCardHref(card: Pick<PublisherCard, "kind" | "name" | "userId">) {
  if (card.kind === "person" && card.userId) return `/publishers/u/${card.userId}`;
  return `/publishers/c/${encodeURIComponent(card.name)}`;
}

export function collectionMatches(item: LibraryItem, name: string) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return false;
  const labels = [cleanSourceName(item.sourceLabel), item.publisher, item.uploaderName, item.sellerName]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase());
  return labels.includes(wanted);
}

export function rankPublishers(items: LibraryItem[]): PublisherCard[] {
  const map = new Map<string, PublisherCard>();
  const bump = (name: string, kind: PublisherCard["kind"], item: LibraryItem, userId?: number | null, avatarUrl?: string | null) => {
    const key = kind === "person" && userId ? `person:${userId}` : `${kind}:${name.toLowerCase()}`;
    const current = map.get(key) ?? { name, kind, userId: userId ?? null, avatarUrl: avatarUrl ?? null, itemCount: 0, views: 0, downloads: 0, sales: 0, score: 0 };
    if (!current.avatarUrl && avatarUrl) current.avatarUrl = avatarUrl;
    current.itemCount += 1;
    current.views += item.viewCount || 0;
    current.downloads += item.downloadCount || 0;
    current.sales += item.priceMwk != null ? item.downloadCount || 0 : 0;
    current.score = current.views + current.downloads * 3 + current.sales * 8 + current.itemCount;
    map.set(key, current);
  };
  for (const item of items) {
    const person = item.uploaderName?.trim() || item.sellerName?.trim();
    const userId = item.uploaderUserId ?? item.sellerUserId ?? null;
    if (person) bump(person, "person", item, userId, item.uploaderAvatarUrl);
    const source = cleanSourceName(item.sourceLabel);
    if (source) bump(source, "source", item);
    if (!person && !source && item.publisher?.trim()) bump(item.publisher.trim(), "source", item);
  }
  return Array.from(map.values()).sort((a, b) => b.score - a.score || b.itemCount - a.itemCount || a.name.localeCompare(b.name));
}

export function searchHaystack(item: LibraryItem) {
  return [item.title, item.subject, item.programmeLabel, item.facultyLabel, item.form, item.year ?? "", item.kindLabel, item.qualification ?? "", item.publisher ?? "", item.uploaderName ?? "", item.sellerName ?? "", item.curriculum ?? "", item.sourceLabel ?? ""]
    .join(" ")
    .toLowerCase();
}

export function useLibraryCatalog() {
  const catalogOptions = { retry: 1, retryDelay: 800, staleTime: 5 * 60_000, gcTime: 30 * 60_000 } as const;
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

type ListingRow = {
  id: number;
  title: string;
  itemType: string;
  description: string | null;
  subject: string;
  qualification: string | null;
  form: string | null;
  priceMwk: number;
  sellerName: string;
  purchaseCount: number;
  purchased: boolean;
  ownedByMe: boolean;
  createdAt: Date | string;
  sellerUserId?: number;
  sellerAvatarUrl?: string | null;
};

function listingToItem(listing: ListingRow): LibraryItem {
  return {
    key: `listing:${listing.id}`,
    itemType: "resource",
    id: listing.id,
    title: listing.title,
    kindLabel: "For sale",
    category: listing.itemType === "paper" ? "papers" : listing.itemType === "book" ? "books" : "other",
    form: listing.form ?? "All levels",
    subject: listing.subject,
    ...programmeParams({ subject: listing.subject, qualification: listing.qualification, form: listing.form ?? "" }),
    year: null,
    qualification: listing.qualification,
    publisher: listing.sellerName,
    uploaderName: listing.sellerName,
    uploaderUserId: listing.sellerUserId ?? null,
    uploaderAvatarUrl: listing.sellerAvatarUrl ?? null,
    sellerUserId: listing.sellerUserId ?? null,
    curriculum: null,
    description: listing.description,
    sourceUrl: null,
    sourceLabel: null,
    storageKey: null,
    rightsStatus: "user_owned",
    viewCount: 0,
    downloadCount: listing.purchaseCount,
    createdAt: String(listing.createdAt),
    priceMwk: listing.priceMwk,
    listingId: listing.id,
    sellerName: listing.sellerName,
    purchased: listing.purchased,
    ownedByMe: listing.ownedByMe,
    coverSrc: `/api/market/${listing.id}/cover`,
  };
}

// Books that people sell appear inside the library shelves alongside the free
// catalogue; buying uses the existing wallet / mobile-money flow.
export function useMarketplaceItems() {
  const query = trpc.marketplace.list.useQuery({ limit: 60 }, { retry: false, staleTime: 60_000, gcTime: 30 * 60_000 });
  const items = useMemo(() => ((query.data ?? []) as ListingRow[]).map(listingToItem), [query.data]);
  return { items, isLoading: query.isLoading };
}

export function coverTone(item: LibraryItem) {  if (item.category === "books") {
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
  uploaderName?: string | null;
  uploaderUserId?: number | null;
  uploaderAvatarUrl?: string | null;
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
  uploaderName?: string | null;
  uploaderUserId?: number | null;
  uploaderAvatarUrl?: string | null;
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
    ...programmeParams(paper),
    year: paper.year,
    qualification: paper.qualification,
    publisher: displayPublisher(paper),
    uploaderName: paper.uploaderName ?? null,
    uploaderUserId: paper.uploaderUserId ?? null,
    uploaderAvatarUrl: paper.uploaderAvatarUrl ?? null,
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
    ...programmeParams(resource),
    year: resource.year,
    qualification: resource.qualification,
    publisher: displayPublisher(resource),
    uploaderName: resource.uploaderName ?? null,
    uploaderUserId: resource.uploaderUserId ?? null,
    uploaderAvatarUrl: resource.uploaderAvatarUrl ?? null,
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

// ── Marking schemes ────────────────────────────────────────────────────────
// A question or mock paper is paired with a marking scheme / answer key of the
// same subject, exam and year, and the same paper number when both titles
// name one ("Paper 1", "Paper I", "P2").

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };

export function paperNumber(title: string): number | null {
  const match = title.toLowerCase().match(/\b(?:paper|p)\s*([1-4]|iv|iii|ii|i)\b/);
  if (!match) return null;
  return ROMAN[match[1]] ?? Number(match[1]);
}

const ANSWER_LABELS = new Set([paperTypeLabels.marking_scheme, paperTypeLabels.answer_key]);
const exam = (value: string | null | undefined) => (/msce/i.test(value ?? "") ? "msce" : /jce/i.test(value ?? "") ? "jce" : (value ?? "").toLowerCase());

export function isAnswerItem(item: Pick<LibraryItem, "category" | "kindLabel">) {
  return item.category === "papers" && ANSWER_LABELS.has(item.kindLabel);
}

export function answersFor(item: LibraryItem, items: LibraryItem[]) {
  if (item.category !== "papers" || isAnswerItem(item)) return [];
  const number = paperNumber(item.title);
  return items.filter((entry) => {
    if (!isAnswerItem(entry) || entry.key === item.key) return false;
    if (entry.subject.trim().toLowerCase() !== item.subject.trim().toLowerCase()) return false;
    if (exam(entry.qualification) !== exam(item.qualification)) return false;
    if (item.year && entry.year && item.year !== entry.year) return false;
    const entryNumber = paperNumber(entry.title);
    return !number || !entryNumber || number === entryNumber;
  });
}

