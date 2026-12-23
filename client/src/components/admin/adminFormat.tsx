import { Wallet } from "lucide-react";

export type CategoryAccess = "inherit" | "free" | "plus";
export type DownloadForm = {
  mode: "free" | "limited" | "plus";
  guestLimit: number;
  memberLimit: number;
  categories: Record<"papers" | "books" | "guides" | "syllabus" | "other", CategoryAccess>;
};

export const downloadCategoryLabels: Array<[keyof DownloadForm["categories"], string]> = [
  ["papers", "Past papers"],
  ["books", "Books"],
  ["guides", "Revision guides"],
  ["syllabus", "Syllabi"],
  ["other", "Other resources"],
];

export type PaperItem = {
  id: number; title: string; subject: string; form: string; year: number | null; qualification: string;
  description: string | null; sourceUrl: string | null; rightsStatus: string; status: string; paperType: string;
  storageKey: string | null; createdAt: Date | string; viewCount: number; downloadCount: number;
};
export type ResourceItem = {
  id: number; title: string; subject: string; form: string; year: number | null; qualification: string | null;
  description: string | null; sourceUrl: string | null; rightsStatus: string; status: string; resourceType: string; publisher: string | null;
  storageKey: string | null; createdAt: Date | string; viewCount: number; downloadCount: number;
};
export type Row = { kind: "paper"; item: PaperItem } | { kind: "resource"; item: ResourceItem };

export const paperTypeLabels: Record<string, string> = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock paper",
  study_notes: "Study notes",
};

export const rightsOptions = ["permission_cleared", "user_owned", "public_domain", "link_only", "pending_review", "rejected"] as const;
export const statusOptions = ["published", "draft", "pending", "rejected"] as const;

export const defaultUpload = {
  title: "",
  qualification: "Secondary school",
  form: "Form 2",
  subject: "",
  year: "2024",
  level: "secondary" as "primary" | "secondary" | "university",
  programme: "computer-science",
  paperType: "question_paper",
  sourceUrl: "",
  sourceLabel: "",
  description: "",
  rightsStatus: "permission_cleared" as "permission_cleared" | "user_owned" | "public_domain",
};

export const defaultResource = {
  title: "",
  resourceType: "textbook" as "textbook" | "workbook" | "revision_guide" | "teacher_guide" | "dictionary" | "syllabus" | "course_material" | "other",
  curriculum: "Malawi curriculum",
  qualification: "Secondary school",
  form: "Form 1",
  subject: "",
  publisher: "",
  year: "2024",
  level: "secondary" as "primary" | "secondary" | "university",
  programme: "computer-science",
  sourceUrl: "",
  sourceLabel: "",
  description: "",
  rightsStatus: "permission_cleared" as "permission_cleared" | "user_owned" | "public_domain",
  listingMode: "free" as "free" | "sale",
  priceMwk: "1500",
  linkOnly: false,
};

export const resourceForms = ["Form 1", "Form 2", "Form 3", "Form 4", "Grade 7", "All levels"];

export function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function formatDate(value: Date | string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function visitDayLabels(visitDates: Array<Date | string> | undefined, lastSignedIn: Date | string | null) {
  const times = [...(visitDates ?? []).map((value) => new Date(value).getTime()), ...(lastSignedIn ? [new Date(lastSignedIn).getTime()] : [])]
    .filter((time) => Number.isFinite(time))
    .sort((a, b) => b - a);
  const seen = new Set<string>();
  const days: string[] = [];
  for (const time of times) {
    const date = new Date(time);
    const key = date.toDateString();
    if (seen.has(key)) continue;
    seen.add(key);
    days.push(date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    if (days.length === 4) break;
  }
  return days;
}

export function mwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-GB")}`;
}

export function moneyBadge(status: string) {
  const style = status === "paid" || status === "success" ? "bg-green/10 text-green"
    : status === "requested" || status === "processing" || status === "pending" ? "bg-yellow/20 text-[#8b641c]"
    : status === "failed" || status === "rejected" ? "bg-red-50 text-red-600" : "bg-paper text-muted";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${style}`}>{status.replace(/_/g, " ")}</span>;
}

export const paymentPurposeLabels: Record<string, string> = {
  wallet_topup: "Wallet deposit",
  subscription: "Subscription",
  support: "Support gift",
};

export function paymentActorName(item: { name?: string | null; note?: string | null; phone?: string | null; purpose?: string }) {
  if (item.name && item.name.trim()) return item.name;
  if (item.purpose === "support" && item.note?.includes("@")) return item.note.trim();
  if (item.purpose === "support" && item.phone) return item.phone;
  return "Guest";
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function statusBadge(status: string) {
  const style = status === "published" ? "bg-green/10 text-green" : status === "pending" ? "bg-yellow/20 text-[#8b641c]" : status === "rejected" ? "bg-red-50 text-red-600" : "bg-paper text-muted";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${style}`}>{status}</span>;
}
