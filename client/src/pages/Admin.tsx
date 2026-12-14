import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Ban, Banknote, Bell, BookOpen, Check, Code2, Coffee, DatabaseBackup, Download, Eye, ExternalLink, FileText, HardDrive, Inbox, LayoutDashboard, Loader2, LogIn, Mail, MonitorSmartphone, Pencil, RefreshCw, Send, Settings, ShieldCheck, Star, Store, TicketPercent, Trash2, Upload, UserCheck, UserPlus, Users, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { ModalShell } from "@/components/library/ModalShell";
import { DashboardShell, AppPageHeader, type ShellNavItem } from "@/components/dashboard/DashboardShell";
import { ActivityChart, ChartLegend } from "@/components/dashboard/ActivityChart";
import { BlockedAccessPanel, UserDevicesPanel } from "@/components/admin/DevicesPanel";
import { DeviceRegistryPanel } from "@/components/admin/DeviceRegistry";
import { RatingsPanel } from "@/components/admin/RatingsPanel";

type Tab = "overview" | "library" | "submissions" | "money" | "developers" | "users" | "devices" | "ratings" | "settings" | "alerts" | "backups" | "uploads";

type CategoryAccess = "inherit" | "free" | "plus";
type DownloadForm = {
  mode: "free" | "limited" | "plus";
  guestLimit: number;
  memberLimit: number;
  categories: Record<"papers" | "books" | "guides" | "syllabus" | "other", CategoryAccess>;
};

const downloadCategoryLabels: Array<[keyof DownloadForm["categories"], string]> = [
  ["papers", "Past papers"],
  ["books", "Books"],
  ["guides", "Revision guides"],
  ["syllabus", "Syllabi"],
  ["other", "Other resources"],
];

type PaperItem = {
  id: number; title: string; subject: string; form: string; year: number | null; qualification: string;
  description: string | null; sourceUrl: string | null; rightsStatus: string; status: string; paperType: string;
  storageKey: string | null; createdAt: Date | string; viewCount: number; downloadCount: number;
};
type ResourceItem = {
  id: number; title: string; subject: string; form: string; year: number | null; qualification: string | null;
  description: string | null; sourceUrl: string | null; rightsStatus: string; status: string; resourceType: string; publisher: string | null;
  storageKey: string | null; createdAt: Date | string; viewCount: number; downloadCount: number;
};
type Row = { kind: "paper"; item: PaperItem } | { kind: "resource"; item: ResourceItem };

const paperTypeLabels: Record<string, string> = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock paper",
  study_notes: "Study notes",
};

const rightsOptions = ["permission_cleared", "user_owned", "public_domain", "link_only", "pending_review", "rejected"] as const;
const statusOptions = ["published", "draft", "pending", "rejected"] as const;

const defaultUpload = {
  title: "",
  qualification: "Secondary school",
  form: "Form 2",
  subject: "",
  year: "2024",
  paperType: "question_paper",
  sourceUrl: "",
  sourceLabel: "",
  description: "",
  rightsStatus: "permission_cleared" as "permission_cleared" | "user_owned" | "public_domain",
};

const defaultResource = {
  title: "",
  resourceType: "textbook" as "textbook" | "workbook" | "revision_guide" | "teacher_guide" | "dictionary" | "syllabus" | "course_material" | "other",
  curriculum: "Malawi curriculum",
  qualification: "",
  form: "Form 1",
  subject: "",
  publisher: "",
  year: "2024",
  sourceUrl: "",
  sourceLabel: "",
  description: "",
  rightsStatus: "permission_cleared" as "permission_cleared" | "user_owned" | "public_domain",
};

const resourceForms = ["Form 1", "Form 2", "Form 3", "Form 4", "Grade 7", "All levels"];

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDate(value: Date | string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function visitDayLabels(visitDates: Array<Date | string> | undefined, lastSignedIn: Date | string | null) {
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

function mwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-GB")}`;
}

function moneyBadge(status: string) {
  const style = status === "paid" || status === "success" ? "bg-green/10 text-green"
    : status === "requested" || status === "processing" || status === "pending" ? "bg-yellow/20 text-[#8b641c]"
    : status === "failed" || status === "rejected" ? "bg-red-50 text-red-600" : "bg-paper text-muted";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${style}`}>{status.replace(/_/g, " ")}</span>;
}

const paymentPurposeLabels: Record<string, string> = {
  wallet_topup: "Wallet deposit",
  subscription: "Subscription",
  support: "Support gift",
};

function paymentActorName(item: { name?: string | null; note?: string | null; phone?: string | null; purpose?: string }) {
  if (item.name && item.name.trim()) return item.name;
  if (item.purpose === "support" && item.note?.includes("@")) return item.note.trim();
  if (item.purpose === "support" && item.phone) return item.phone;
  return "Guest";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function statusBadge(status: string) {
  const style = status === "published" ? "bg-green/10 text-green" : status === "pending" ? "bg-yellow/20 text-[#8b641c]" : status === "rejected" ? "bg-red-50 text-red-600" : "bg-paper text-muted";
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${style}`}>{status}</span>;
}

function StagingPreview({ id }: { id: number }) {
  const utils = trpc.useUtils();
  const [busy, setBusy] = useState(false);
  const openFile = async () => {
    setBusy(true);
    try {
      const url = await utils.client.admin.staging.fileUrl.query({ id });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the staged file.");
    } finally {
      setBusy(false);
    }
  };
  return <Button size="sm" variant="outline" onClick={openFile} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} Preview</Button>;
}

function AdminFileLink({ kind, id }: { kind: "paper" | "resource"; id: number }) {
  const utils = trpc.useUtils();
  const [busy, setBusy] = useState(false);
  const openFile = async () => {
    setBusy(true);
    try {
      const url = kind === "paper"
        ? await utils.client.admin.submissions.fileUrl.query({ id })
        : await utils.client.admin.resourceSubmissions.fileUrl.query({ id });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the submitted file.");
    } finally {
      setBusy(false);
    }
  };
  return <Button size="sm" variant="outline" onClick={openFile} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />} View file</Button>;
}

function EditModal({ row, onClose }: { row: Row; onClose: () => void }) {
  const utils = trpc.useUtils();
  const isPaper = row.kind === "paper";
  const [form, setForm] = useState({
    title: row.item.title,
    subject: row.item.subject,
    form: row.item.form,
    year: row.item.year ? String(row.item.year) : "",
    qualification: row.item.qualification ?? "",
    description: row.item.description ?? "",
    sourceUrl: row.item.sourceUrl ?? "",
    rightsStatus: row.item.rightsStatus,
    status: row.item.status,
    paperType: isPaper ? (row.item as PaperItem).paperType : "",
    resourceType: isPaper ? "" : (row.item as ResourceItem).resourceType,
    publisher: isPaper ? "" : ((row.item as ResourceItem).publisher ?? ""),
  });
  const paperUpdate = trpc.admin.papers.update.useMutation();
  const resourceUpdate = trpc.admin.resources.update.useMutation();

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const year = Number(form.year);
    try {
      await (isPaper
        ? paperUpdate.mutateAsync({
            id: row.item.id,
            title: form.title,
            subject: form.subject,
            form: form.form,
            year: Number.isFinite(year) && year > 0 ? year : null,
            qualification: form.qualification,
            description: form.description || null,
            sourceUrl: form.sourceUrl,
            rightsStatus: form.rightsStatus as (typeof rightsOptions)[number],
            status: form.status as (typeof statusOptions)[number],
            paperType: form.paperType as "question_paper" | "answer_key" | "marking_scheme" | "mock_paper" | "study_notes",
          })
        : resourceUpdate.mutateAsync({
            id: row.item.id,
            title: form.title,
            subject: form.subject,
            form: form.form,
            year: Number.isFinite(year) && year > 0 ? year : null,
            qualification: form.qualification || null,
            description: form.description || null,
            sourceUrl: form.sourceUrl,
            rightsStatus: form.rightsStatus as (typeof rightsOptions)[number],
            status: form.status as (typeof statusOptions)[number],
            resourceType: form.resourceType as "textbook" | "workbook" | "revision_guide" | "teacher_guide" | "dictionary" | "syllabus" | "course_material" | "other",
            publisher: form.publisher || null,
          }));
      toast.success("Record updated");
      void utils.admin.papers.list.invalidate();
      void utils.admin.resources.list.invalidate();
      void utils.admin.analytics.invalidate();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save changes.");
    }
  };

  const busy = paperUpdate.isPending || resourceUpdate.isPending;

  return (
    <ModalShell onClose={onClose} labelledBy="edit-title" maxWidth="max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div><p className="eyebrow">{isPaper ? "Edit paper" : "Edit book"}</p><h2 id="edit-title" className="mt-2 font-display text-2xl font-semibold text-ink">{row.item.title}</h2></div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close"><X size={18} /></Button>
      </div>
      <form onSubmit={save} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label className="field-label">Subject<input required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} /></label>
          <label className="field-label">Form / level<input required value={form.form} onChange={(event) => setForm({ ...form, form: event.target.value })} /></label>
          <label className="field-label">Year<input type="number" min="1900" max="2100" value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })} /></label>
          <label className="field-label">Sector / qualification<input value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })} /></label>
          {isPaper && (
            <label className="field-label">Paper type<select value={form.paperType} onChange={(event) => setForm({ ...form, paperType: event.target.value })}>{Object.entries(paperTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          )}
          {!isPaper && (
            <label className="field-label">Resource type<select value={form.resourceType} onChange={(event) => setForm({ ...form, resourceType: event.target.value })}>{["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"].map((value) => <option key={value} value={value}>{value.replace(/_/g, " ")}</option>)}</select></label>
          )}
          {!isPaper && <label className="field-label">Publisher<input value={form.publisher} onChange={(event) => setForm({ ...form, publisher: event.target.value })} /></label>}
          <label className="field-label">Rights<select value={form.rightsStatus} onChange={(event) => setForm({ ...form, rightsStatus: event.target.value })}>{rightsOptions.map((value) => <option key={value} value={value}>{value.replace(/_/g, " ")}</option>)}</select></label>
          <label className="field-label">Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{statusOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
        <label className="field-label">Source link<input type="url" value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} placeholder="https://..." /></label>
        <label className="field-label">Description<textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy} className="bg-green text-white hover:bg-green/90">{busy ? <Loader2 size={15} className="animate-spin" /> : <Pencil size={15} />} Save changes</Button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function Admin() {
  const auth = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [tab, setTab] = useState<Tab>("overview");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "paper" | "resource">("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const isAdmin = auth.user?.role === "admin";

  const analytics = trpc.admin.analytics.useQuery(undefined, { enabled: isAdmin, retry: false });
  const storage = trpc.admin.storage.useQuery(undefined, { enabled: isAdmin, retry: false });
  const ratingSummary = trpc.ratings.summary.useQuery(undefined, { enabled: isAdmin, retry: false });
  const usersQuery = trpc.admin.users.list.useQuery(undefined, { enabled: isAdmin && tab === "users", retry: false });
  const backups = trpc.admin.backups.list.useQuery(undefined, { enabled: isAdmin && tab === "backups", retry: false });
  const papersQuery = trpc.admin.papers.list.useQuery(undefined, { enabled: isAdmin && (tab === "library" || tab === "uploads" || tab === "overview"), retry: false });
  const resourcesQuery = trpc.admin.resources.list.useQuery(undefined, { enabled: isAdmin && (tab === "library" || tab === "uploads" || tab === "overview"), retry: false });
  const submissions = trpc.admin.submissions.list.useQuery(undefined, { enabled: isAdmin, retry: false });
  const bookSubmissions = trpc.admin.resourceSubmissions.list.useQuery(undefined, { enabled: isAdmin, retry: false });
  const money = trpc.admin.money.useQuery(undefined, { enabled: isAdmin && (tab === "money" || tab === "overview"), retry: false });
  const moneyListings = trpc.admin.listings.list.useQuery(undefined, { enabled: isAdmin && tab === "money", retry: false });
  const settingsQuery = trpc.admin.settings.get.useQuery(undefined, { enabled: isAdmin, retry: false });
  const newsQuery = trpc.admin.news.list.useQuery(undefined, { enabled: isAdmin && tab === "alerts", retry: false });
  const outboxQuery = trpc.admin.email.outbox.useQuery(undefined, { enabled: isAdmin && tab === "alerts", retry: false });
  const approveWithdrawal = trpc.admin.withdrawals.approve.useMutation({
    onSuccess: () => { toast.success("Withdrawal paid out"); void money.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const rejectWithdrawal = trpc.admin.withdrawals.reject.useMutation({
    onSuccess: () => { toast.success("Withdrawal rejected and refunded"); void money.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const removeListing = trpc.admin.listings.remove.useMutation({
    onSuccess: () => { toast.success("Listing removed"); void moneyListings.refetch(); void money.refetch(); },
    onError: (error) => toast.error(error.message),
  });

  const paperStatus = trpc.admin.papers.setStatus.useMutation({
    onSuccess: () => { void papersQuery.refetch(); void utils.admin.analytics.invalidate(); },
  });
  const resourceStatus = trpc.admin.resources.setStatus.useMutation({
    onSuccess: () => { void resourcesQuery.refetch(); void utils.admin.analytics.invalidate(); },
  });
  const deletePaper = trpc.admin.papers.remove.useMutation();
  const deleteResource = trpc.admin.resources.remove.useMutation();
  const setRole = trpc.admin.users.setRole.useMutation({
    onSuccess: () => { toast.success("Role updated"); void usersQuery.refetch(); void utils.admin.analytics.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const runBackup = trpc.admin.backups.run.useMutation({
    onSuccess: (result) => {
      toast.success(`Backup created (${formatBytes(result.bytes)})`);
      void backups.refetch();
      void utils.admin.storage.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const moderate = trpc.admin.submissions.moderate.useMutation({
    onSuccess: () => { toast.success("Paper decision saved"); void submissions.refetch(); void utils.admin.analytics.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const moderateBook = trpc.admin.resourceSubmissions.moderate.useMutation({
    onSuccess: () => { toast.success("Book decision saved"); void bookSubmissions.refetch(); void utils.admin.analytics.invalidate(); },
    onError: (error) => toast.error(error.message),
  });

  const [stagingStatus, setStagingStatus] = useState<"staged" | "approved" | "rejected">("staged");
  const stagingQuery = trpc.admin.staging.list.useQuery({ status: stagingStatus }, { enabled: isAdmin && tab === "library", retry: false });
  const approveStaged = trpc.admin.staging.approve.useMutation({
    onSuccess: () => {
      toast.success("Document published from staging");
      void stagingQuery.refetch();
      void papersQuery.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const rejectStaged = trpc.admin.staging.reject.useMutation({
    onSuccess: () => {
      toast.success("Document rejected — the private copy is kept for the record");
      void stagingQuery.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const [newUser, setNewUser] = useState({ name: "", email: "", password: "" });
  const [removingUser, setRemovingUser] = useState<{ id: number; label: string } | null>(null);
  const [viewingDevices, setViewingDevices] = useState<{ id: number; label: string } | null>(null);
  const createUser = trpc.admin.users.create.useMutation({
    onSuccess: (result) => {
      toast.success(result.message);
      setNewUser({ name: "", email: "", password: "" });
      void usersQuery.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const setUserDisabled = trpc.admin.users.setDisabled.useMutation({
    onSuccess: (_result, variables) => { toast.success(variables.disabled ? "Account disabled" : "Account re-enabled"); void usersQuery.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const setUserAds = trpc.admin.users.setAdsDisabled.useMutation({
    onSuccess: (_result, variables) => { toast.success(variables.adsDisabled ? "Ads hidden for this account" : "Ads restored for this account"); void usersQuery.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const removeUser = trpc.admin.users.remove.useMutation({
    onSuccess: (result) => { toast.success(result.message); setRemovingUser(null); void usersQuery.refetch(); void utils.admin.analytics.invalidate(); },
    onError: (error) => toast.error(error.message),
  });
  const setAdsMode = trpc.admin.settings.setAdsMode.useMutation({
    onSuccess: (_result, variables) => {
      toast.success(variables.mode === "none" ? "Ads are now off site-wide" : variables.mode === "many" ? "Many ads are now on site-wide" : "Few ads are now on site-wide");
      void settingsQuery.refetch();
      void utils.ads.status.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const [downloadForm, setDownloadForm] = useState<DownloadForm | null>(null);
  useEffect(() => {
    const downloads = settingsQuery.data?.downloads;
    if (!downloads) return;
    setDownloadForm({
      mode: downloads.mode,
      guestLimit: downloads.guestLimit,
      memberLimit: downloads.memberLimit,
      categories: { ...downloads.categories },
    });
  }, [settingsQuery.data?.downloads]);
  const saveDownloads = trpc.admin.settings.setDownloads.useMutation({
    onSuccess: (result) => {
      toast.success(result.mode === "free" ? "Downloads are now free for everyone" : result.mode === "limited" ? "Free downloads are now limited" : "Downloads now need Mabuku Plus");
      void settingsQuery.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const removeNews = trpc.admin.news.remove.useMutation({
    onSuccess: () => { toast.success("Subscriber removed"); void newsQuery.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const sendEmails = trpc.admin.email.send.useMutation({
    onSuccess: (result) => {
      if (!result.configured) toast.message("Email is not configured yet", { description: result.message });
      else toast.success(`Sent ${result.sent} email${result.sent === 1 ? "" : "s"}${result.failed ? `, ${result.failed} failed` : ""}`);
      void outboxQuery.refetch();
      void settingsQuery.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const clearEmails = trpc.admin.email.clear.useMutation({
    onSuccess: () => { toast.success("Email outbox cleared"); void outboxQuery.refetch(); void settingsQuery.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const sendTestEmail = trpc.admin.email.test.useMutation({
    onSuccess: (result) => {
      if (result.ok) toast.success(`Test email sent to ${result.to}`, { description: "Check the inbox and the spam folder." });
      else toast.error("Test email failed", { description: result.error ?? "Resend rejected the message." });
    },
    onError: (error) => toast.error(error.message),
  });
  const [compose, setCompose] = useState({
    subject: "",
    body: "",
    kind: "promo" as "admin" | "promo",
    audience: "all" as "all" | "plus" | "specific",
    emails: "",
  });
  const composeEmail = trpc.admin.email.compose.useMutation({
    onSuccess: (result) => {
      toast.success(`Queued ${result.queued} email${result.queued === 1 ? "" : "s"}`, {
        description: "Click Send queued to deliver the next batch.",
      });
      setCompose({ subject: "", body: "", kind: "promo", audience: "all", emails: "" });
      void outboxQuery.refetch();
      void settingsQuery.refetch();
    },
    onError: (error) => toast.error(error.message),
  });

  const [upload, setUpload] = useState(defaultUpload);
  const [resource, setResource] = useState(defaultResource);
  const fileRef = useRef<HTMLInputElement>(null);
  const resourceFileRef = useRef<HTMLInputElement>(null);
  const directUpload = trpc.admin.papers.upload.useMutation({
    onSuccess: () => {
      toast.success("Paper uploaded and published");
      setUpload(defaultUpload);
      if (fileRef.current) fileRef.current.value = "";
      void papersQuery.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const resourceUpload = trpc.admin.resources.upload.useMutation({
    onSuccess: () => {
      toast.success("Book uploaded and published");
      setResource(defaultResource);
      if (resourceFileRef.current) resourceFileRef.current.value = "";
      void resourcesQuery.refetch();
      void utils.admin.analytics.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const rows = useMemo<Row[]>(() => {
    const papers = (papersQuery.data ?? []).map((item) => ({ kind: "paper" as const, item }));
    const resources = (resourcesQuery.data ?? []).map((item) => ({ kind: "resource" as const, item }));
    return [...papers, ...resources].sort((a, b) => new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime());
  }, [papersQuery.data, resourcesQuery.data]);

  const recentUploads = useMemo(() => rows.slice(0, 8), [rows]);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const isNewUpload = (value: Date | string) => new Date(value).getTime() >= weekAgo;

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (typeFilter !== "all" && row.kind !== typeFilter) return false;
      if (!query) return true;
      return [row.item.title, row.item.subject, row.item.form, row.item.year ?? ""].join(" ").toLowerCase().includes(query);
    });
  }, [rows, search, typeFilter]);

  const pendingReviews = (analytics.data?.submissions.papersPending ?? 0) + (analytics.data?.submissions.booksPending ?? 0);
  const nav: ShellNavItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "library", label: "Library manager", icon: BookOpen },
    { id: "submissions", label: "Review queue", icon: Inbox, badge: pendingReviews || undefined },
    { id: "money", label: "Money & sales", icon: Banknote },
    { id: "developers", label: "Developers", icon: Code2 },
    { id: "users", label: "Users & roles", icon: Users },
    { id: "devices", label: "Devices", icon: MonitorSmartphone },
    { id: "ratings", label: "Ratings", icon: Star },
    { id: "alerts", label: "Alerts & email", icon: Bell },
    { id: "settings", label: "System & ads", icon: Settings },
    { id: "backups", label: "Storage & backups", icon: DatabaseBackup },
    { id: "uploads", label: "Upload material", icon: Upload },
  ];

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    await directUpload.mutateAsync({
      ...upload,
      year: Number(upload.year),
      paperType: upload.paperType as "question_paper" | "answer_key" | "marking_scheme" | "mock_paper" | "study_notes",
      sourceUrl: upload.sourceUrl,
      fileName: file.name,
      mimeType: file.type as "application/pdf" | "image/jpeg" | "image/png",
      fileBase64: dataUrl.split(",")[1] ?? "",
    });
  };

  const handleResourceUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = resourceFileRef.current?.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    const year = Number(resource.year);
    await resourceUpload.mutateAsync({
      ...resource,
      qualification: resource.qualification || null,
      year: Number.isFinite(year) && year > 0 ? year : null,
      sourceUrl: resource.sourceUrl,
      fileName: file.name,
      mimeType: file.type as "application/pdf" | "image/jpeg" | "image/png",
      fileBase64: dataUrl.split(",")[1] ?? "",
    });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      if (deleting.kind === "paper") await deletePaper.mutateAsync({ id: deleting.item.id });
      else await deleteResource.mutateAsync({ id: deleting.item.id });
      toast.success("Record and its file deleted");
      setDeleting(null);
      void utils.admin.papers.list.invalidate();
      void utils.admin.resources.list.invalidate();
      void utils.admin.analytics.invalidate();
      void utils.admin.storage.invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete this record.");
    }
  };

  if (auth.loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;

  if (!auth.user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-white p-8 text-center">
          <ShieldCheck className="mx-auto text-green" size={36} />
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">Administrator sign-in required</h1>
          <p className="mt-3 text-sm leading-6 text-muted">This console is only for the website administrator.</p>
          <Button className="mt-6 w-full bg-green text-white hover:bg-green/90" onClick={() => setLocation("/signin?returnTo=/admin")}><LogIn size={16} /> Sign in as administrator</Button>
          <Button asChild variant="outline" className="mt-2 w-full"><Link href="/library">Return to the library</Link></Button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6">
        <div className="max-w-md rounded-2xl border border-border bg-white p-8 text-center">
          <ShieldCheck className="mx-auto text-green" size={36} />
          <h1 className="mt-4 font-display text-2xl font-semibold text-ink">Admin access required</h1>
          <p className="mt-3 text-sm leading-6 text-muted">This is the administrator console. Your learner dashboard has all the reading, saving and upload tools you need.</p>
          <Button asChild className="mt-6 bg-green text-white hover:bg-green/90"><Link href="/dashboard">Open my dashboard</Link></Button>
          <Button asChild variant="outline" className="mt-2"><Link href="/">Return home</Link></Button>
        </div>
      </div>
    );
  }

  const signOut = async () => { await auth.logout(); setLocation("/"); };

  return (
    <DashboardShell role="admin" nav={nav} active={tab} onNavigate={(id) => setTab(id as Tab)} user={auth.user} onSignOut={signOut}>
      {tab === "overview" && (
        <>
          <AppPageHeader eyebrow="Admin console" title="Library overview" description="Live health of the catalogue, readers and moderation queue." actions={<Button variant="outline" onClick={() => void analytics.refetch()} disabled={analytics.isFetching}>{analytics.isFetching ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh</Button>} />
          {analytics.isLoading ? <div className="flex h-64 items-center justify-center text-muted"><Loader2 className="animate-spin" /></div> : analytics.data && (
            <>
              <div className="app-kpi-grid">
                <div className="app-kpi"><span className="app-kpi-icon"><BookOpen size={18} /></span><div><p className="app-kpi-value">{analytics.data.library.papers.total + analytics.data.library.resources.total}</p><p className="app-kpi-label">Library records</p><p className="app-kpi-hint">{analytics.data.library.papers.published + analytics.data.library.resources.published} published</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Eye size={18} /></span><div><p className="app-kpi-value">{analytics.data.library.papers.views + analytics.data.library.resources.views}</p><p className="app-kpi-label">Total views</p><p className="app-kpi-hint">{analytics.data.today.views} in the last 24h</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Download size={18} /></span><div><p className="app-kpi-value">{analytics.data.library.papers.downloads + analytics.data.library.resources.downloads}</p><p className="app-kpi-label">Downloads</p><p className="app-kpi-hint">{analytics.data.today.downloads} in the last 24h</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Users size={18} /></span><div><p className="app-kpi-value">{analytics.data.users.total}</p><p className="app-kpi-label">Accounts</p><p className="app-kpi-hint">{analytics.data.users.newThisWeek} new this week</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Star size={18} /></span><div><p className="app-kpi-value">{ratingSummary.data?.count ? ratingSummary.data.average.toFixed(1) : "—"}</p><p className="app-kpi-label">Learner rating</p><p className="app-kpi-hint">{ratingSummary.data?.count ?? 0} ratings · out of 5</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Inbox size={18} /></span><div><p className="app-kpi-value">{pendingReviews}</p><p className="app-kpi-label">Awaiting review</p><p className="app-kpi-hint">{analytics.data.submissions.papersTotal + analytics.data.submissions.booksTotal} submissions all time</p></div></div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <button type="button" onClick={() => setTab("money")} className="app-panel flex items-center justify-between gap-3 text-left transition hover:border-green/50">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Support gifts</p><p className="mt-1 font-display text-xl font-semibold text-ink">{money.data ? mwk(money.data.support?.totalMwk ?? 0) : "—"}</p><p className="text-xs text-muted">{money.data?.support?.count ?? 0} received · {money.data?.support?.pendingCount ?? 0} pending</p></div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Coffee size={18} /></span>
                </button>
                <button type="button" onClick={() => setTab("money")} className="app-panel flex items-center justify-between gap-3 text-left transition hover:border-green/50">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Book sales</p><p className="mt-1 font-display text-xl font-semibold text-ink">{money.data ? mwk(money.data.marketplace.grossMwk) : "—"}</p><p className="text-xs text-muted">{money.data?.marketplace.orderCount ?? 0} purchases</p></div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Store size={18} /></span>
                </button>
                <button type="button" onClick={() => setTab("money")} className="app-panel flex items-center justify-between gap-3 text-left transition hover:border-green/50">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Commission earned</p><p className="mt-1 font-display text-xl font-semibold text-ink">{money.data ? mwk(money.data.marketplace.commissionMwk) : "—"}</p><p className="text-xs text-muted">10% of every sale</p></div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-yellow/20 text-[#8b641c]"><Banknote size={18} /></span>
                </button>
                <button type="button" onClick={() => setTab("money")} className="app-panel flex items-center justify-between gap-3 text-left transition hover:border-green/50">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Subscriptions</p><p className="mt-1 font-display text-xl font-semibold text-ink">{money.data ? mwk(money.data.subscriptions.revenueMwk) : "—"}</p><p className="text-xs text-muted">{money.data?.subscriptions.active ?? 0} active now</p></div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green/10 text-green"><Wallet size={18} /></span>
                </button>
                <button type="button" onClick={() => setTab("money")} className="app-panel flex items-center justify-between gap-3 text-left transition hover:border-green/50">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Withdrawals waiting</p><p className="mt-1 font-display text-xl font-semibold text-ink">{money.data ? mwk(money.data.withdrawals.pendingMwk) : "—"}</p><p className="text-xs text-muted">Approve in Money &amp; sales</p></div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><ArrowLeft size={18} /></span>
                </button>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
                <section className="app-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="app-panel-title">Library activity</p><p className="mt-1 text-xs text-muted">All views and downloads, last 14 days</p></div><ChartLegend /></div>
                  <div className="mt-4"><ActivityChart data={analytics.data.daily} /></div>
                </section>
                <section className="app-panel">
                  <p className="app-panel-title">Most read items</p>
                  <div className="mt-3 space-y-3">
                    {analytics.data.topItems.length === 0 && <p className="text-sm text-muted">No items yet.</p>}
                    {analytics.data.topItems.map((item) => {
                      const total = item.views + item.downloads;
                      const max = Math.max(1, ...analytics.data!.topItems.map((entry) => entry.views + entry.downloads));
                      return (
                        <div key={`${item.itemType}-${item.id}`}>
                          <div className="flex items-center justify-between gap-2 text-sm"><p className="truncate font-semibold text-ink">{item.title}</p><span className="shrink-0 text-xs font-bold text-green">{total}</span></div>
                          <p className="text-xs text-muted">{item.subject} · {item.form} · {item.views} views · {item.downloads} downloads</p>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-green" style={{ width: `${Math.max(4, Math.round((total / max) * 100))}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1fr_1fr]">
                <section className="app-panel">
                  <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Storage</p><HardDrive size={16} className="text-muted" /></div>
                  {storage.data ? (
                    <>
                      <p className="mt-2 text-sm font-semibold text-ink">{formatBytes(storage.data.bytes)} of {formatBytes(storage.data.limit)} · {storage.data.objects} files</p>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper"><div className={`h-full ${storage.data.percent >= 90 ? "bg-red-500" : storage.data.percent >= 75 ? "bg-amber-500" : "bg-green"}`} style={{ width: `${Math.max(2, storage.data.percent)}%` }} /></div>
                      <p className="mt-2 text-xs text-muted">{storage.data.percent}% used. Uploads pause automatically when full.</p>
                    </>
                  ) : <p className="mt-2 text-sm text-muted">Checking storage…</p>}
                  <Button variant="ghost" size="sm" className="mt-3 px-0" onClick={() => setTab("backups")}>Open storage & backups</Button>
                </section>
                <section className="app-panel">
                  <p className="app-panel-title">Moderation</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Papers</p><p className="mt-1 font-display text-xl font-semibold text-ink">{analytics.data.submissions.papersPending}</p></div>
                    <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Books</p><p className="mt-1 font-display text-xl font-semibold text-ink">{analytics.data.submissions.booksPending}</p></div>
                  </div>
                  <Button variant="ghost" size="sm" className="mt-2 px-0" onClick={() => setTab("submissions")}>Open review queue</Button>
                </section>
                <section className="app-panel">
                  <p className="app-panel-title">AI study lab</p>
                  <p className="mt-2 text-sm font-semibold text-ink">{analytics.data.ai.runs} runs logged</p>
                  <p className="text-xs text-muted">{analytics.data.ai.failed} failed and recorded automatically.</p>
                  <Button variant="ghost" size="sm" className="mt-3 px-0" onClick={() => setTab("users")}>Open users & roles</Button>
                </section>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                <section className="app-panel">
                  <div className="flex items-center justify-between gap-2">
                    <div><p className="app-panel-title">Newest uploads</p><p className="mt-1 text-xs text-muted">Books and papers added most recently</p></div>
                    <Button variant="ghost" size="sm" className="px-0" onClick={() => setTab("library")}>Library manager</Button>
                  </div>
                  <div className="mt-3 divide-y divide-border">
                    {recentUploads.map((row) => (
                      <div key={`${row.kind}-${row.item.id}`} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{row.item.title}</p>
                          <p className="text-xs text-muted">{row.kind === "paper" ? "Paper" : "Book"} · {row.item.subject} · added {formatDate(row.item.createdAt)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {isNewUpload(row.item.createdAt) && <span className="rounded-full bg-green/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-green">New</span>}
                          {statusBadge(row.item.status)}
                        </div>
                      </div>
                    ))}
                    {(papersQuery.isLoading || resourcesQuery.isLoading) && <p className="py-4 text-sm text-muted">Loading uploads…</p>}
                    {!papersQuery.isLoading && !resourcesQuery.isLoading && recentUploads.length === 0 && <p className="py-4 text-sm text-muted">No uploads yet.</p>}
                  </div>
                </section>

                <section className="app-panel">
                  <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Newest accounts</p><span className="text-xs text-muted">{analytics.data.users.admins} admins · {analytics.data.users.total} total</span></div>
                  <div className="mt-3 divide-y divide-border">
                    {analytics.data.recentUsers.map((person) => (
                      <div key={person.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-full bg-green/10 text-xs font-bold text-green">{(person.name ?? person.email ?? "M").slice(0, 1).toUpperCase()}</span><div><p className="text-sm font-semibold text-ink">{person.name ?? "Unnamed learner"}</p><p className="text-xs text-muted">{person.email ?? "No email"} · joined {formatDate(person.createdAt)}</p></div></div>
                        {statusBadge(person.role)}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </>
      )}

      {tab === "library" && (
        <>
          <AppPageHeader eyebrow="Library manager" title="Books & papers" description="View, edit, publish or remove any record in the catalogue." actions={<Button className="bg-green text-white hover:bg-green/90" onClick={() => setTab("uploads")}><Upload size={15} /> Upload material</Button>} />

          <section className="app-panel mt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="app-panel-title">Rights staging — pending permission</p>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">Private copies are held here while redistribution rights are unconfirmed. They are not reachable from the library, search or any public link. Approve a document only after written permission is confirmed; approval copies it to public storage and publishes the record.</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(["staged", "approved", "rejected"] as const).map((value) => (
                  <button key={value} type="button" onClick={() => setStagingStatus(value)} className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${stagingStatus === value ? "bg-green text-white" : "bg-paper text-muted hover:text-ink"}`}>
                    {value === "staged" ? "Pending permission" : value} {stagingStatus === value ? `· ${stagingQuery.data?.total ?? 0}` : ""}
                  </button>
                ))}
                <span className="text-xs font-semibold text-muted">{stagingQuery.data?.counts ? `${stagingQuery.data.counts.staged} pending · ${stagingQuery.data.counts.approved} approved · ${formatBytes(stagingQuery.data.counts.bytesStaged)}` : ""}</span>
              </div>
            </div>
            <div className="mt-3 divide-y divide-border">
              {stagingQuery.data?.items.map((item) => (
                <div key={item.id} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{item.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${item.status === "approved" ? "bg-green/10 text-green" : item.status === "rejected" ? "bg-red-50 text-red-600" : "bg-yellow/20 text-[#8b641c]"}`}>{item.status === "staged" ? "Pending permission" : item.status}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{item.qualification} · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""} · {formatBytes(item.bytes ?? 0)}{item.paperId ? ` · record #${item.paperId}` : ""}</p>
                    {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-green underline underline-offset-4">Open original source</a>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <StagingPreview id={item.id} />
                    {item.status === "staged" && (
                      <>
                        <Button size="sm" disabled={approveStaged.isPending || rejectStaged.isPending} onClick={() => approveStaged.mutate({ id: item.id })} className="bg-green text-white hover:bg-green/90"><Check size={14} /> Approve & publish</Button>
                        <Button size="sm" variant="outline" disabled={approveStaged.isPending || rejectStaged.isPending} onClick={() => rejectStaged.mutate({ id: item.id })}><X size={14} /> Reject</Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {stagingQuery.isLoading && <p className="py-4 text-sm text-muted">Loading staged documents…</p>}
              {!stagingQuery.isLoading && (stagingQuery.data?.items.length ?? 0) === 0 && <p className="py-4 text-sm text-muted">{stagingStatus === "staged" ? "No documents are waiting for permission." : `No ${stagingStatus} documents.`}</p>}
              {stagingQuery.data && stagingQuery.data.total > stagingQuery.data.items.length && <p className="py-2 text-xs text-muted">Showing the first {stagingQuery.data.items.length} of {stagingQuery.data.total}.</p>}
            </div>
          </section>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, subject, form or year…" className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-green sm:max-w-sm" />
            <div className="flex gap-1 rounded-xl bg-white p-1">
              {(["all", "paper", "resource"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setTypeFilter(value)} className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${typeFilter === value ? "bg-green text-white" : "text-muted hover:text-ink"}`}>{value === "all" ? "All" : value === "paper" ? "Papers" : "Books"}</button>
              ))}
            </div>
            <span className="text-xs font-semibold text-muted sm:ml-auto">{filteredRows.length} records</span>
          </div>

          <div className="app-panel mt-4 overflow-x-auto p-0">
            <table className="app-table">
              <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Added</th><th>Views</th><th>Downloads</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={`${row.kind}-${row.item.id}`}>
                    <td>
                      <p className="font-semibold text-ink">{row.item.title}</p>
                      <p className="text-xs text-muted">{row.item.subject} · {row.item.form}{row.item.year ? ` · ${row.item.year}` : ""}{row.kind === "paper" ? ` · ${paperTypeLabels[(row.item as PaperItem).paperType] ?? "Paper"}` : ` · ${(row.item as ResourceItem).resourceType.replace(/_/g, " ")}`}</p>
                    </td>
                    <td><span className="text-xs font-semibold capitalize text-muted">{row.kind === "paper" ? "Paper" : "Book"}</span></td>
                    <td>{statusBadge(row.item.status)}</td>
                    <td>
                      <p className="whitespace-nowrap text-xs font-semibold text-ink">{formatDate(row.item.createdAt)}</p>
                      {isNewUpload(row.item.createdAt) && <span className="rounded-full bg-green/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-green">New</span>}
                    </td>
                    <td className="text-sm font-semibold text-ink">{row.item.viewCount}</td>
                    <td className="text-sm font-semibold text-ink">{row.item.downloadCount}</td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => setEditing(row)} aria-label={`Edit ${row.item.title}`}><Pencil size={15} /></Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={paperStatus.isPending || resourceStatus.isPending}
                          onClick={() => row.kind === "paper"
                            ? paperStatus.mutate({ id: row.item.id, status: row.item.status === "published" ? "draft" : "published" })
                            : resourceStatus.mutate({ id: row.item.id, status: row.item.status === "published" ? "draft" : "published" })}
                        >
                          {row.item.status === "published" ? "Unpublish" : "Publish"}
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(row)} aria-label={`Delete ${row.item.title}`}><Trash2 size={15} className="text-red-600" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!papersQuery.isLoading && !resourcesQuery.isLoading && filteredRows.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No records match this search.</p>}
          </div>
        </>
      )}

      {tab === "submissions" && (
        <>
          <AppPageHeader eyebrow="Review queue" title="Community submissions" description="Check provenance and rights before approving anything into the public library." />
          <section className="app-panel">
            <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Book submissions</p><span className="app-count">{bookSubmissions.data?.filter((item) => item.status === "pending").length ?? 0} pending</span></div>
            <div className="mt-4 space-y-3">
              {bookSubmissions.data?.map((item) => (
                <article key={item.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{item.title}</span>{statusBadge(item.status)}</div>
                      <p className="mt-1 text-xs text-muted">{item.resourceType.replace(/_/g, " ")} · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""} · by {item.submitterLabel}</p>
                      {item.description && <p className="mt-2 text-sm leading-6 text-muted">{item.description}</p>}
                      {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-green underline underline-offset-4">Open submitted source</a>}
                    </div>
                    {item.status === "pending" && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {item.storageKey && <AdminFileLink kind="resource" id={item.id} />}
                        <Button size="sm" disabled={moderateBook.isPending || !item.storageKey} onClick={() => moderateBook.mutate({ id: item.id, status: "approved", moderationNote: "Reviewed by admin" })} className="bg-green text-white hover:bg-green/90"><Check size={14} /> Approve</Button>
                        <Button size="sm" variant="outline" disabled={moderateBook.isPending} onClick={() => moderateBook.mutate({ id: item.id, status: "rejected", moderationNote: "Needs rights or metadata clarification" })}><X size={14} /> Reject</Button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {!bookSubmissions.isLoading && (bookSubmissions.data?.length ?? 0) === 0 && <p className="text-sm text-muted">No book submissions yet.</p>}
            </div>
          </section>

          <section className="app-panel mt-4">
            <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Paper submissions</p><span className="app-count">{submissions.data?.filter((item) => item.status === "pending").length ?? 0} pending</span></div>
            <div className="mt-4 space-y-3">
              {submissions.data?.map((item) => (
                <article key={item.id} className="rounded-xl border border-border p-4">
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{item.title}</span>{statusBadge(item.status)}</div>
                      <p className="mt-1 text-xs text-muted">{item.qualification} · {item.form} · {item.subject} · {item.year} · {paperTypeLabels[item.paperType]} · by {item.submitterLabel}</p>
                      {item.note && <p className="mt-2 text-sm leading-6 text-muted">{item.note}</p>}
                      {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-green underline underline-offset-4">Open submitted source</a>}
                    </div>
                    {item.status === "pending" && (
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {item.storageKey && <AdminFileLink kind="paper" id={item.id} />}
                        <Button size="sm" disabled={moderate.isPending || !item.storageKey} onClick={() => moderate.mutate({ id: item.id, status: "approved", moderationNote: "Reviewed by admin" })} className="bg-green text-white hover:bg-green/90"><Check size={14} /> Approve</Button>
                        <Button size="sm" variant="outline" disabled={moderate.isPending} onClick={() => moderate.mutate({ id: item.id, status: "rejected", moderationNote: "Needs rights or metadata clarification" })}><X size={14} /> Reject</Button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {!submissions.isLoading && (submissions.data?.length ?? 0) === 0 && <p className="text-sm text-muted">The paper queue is clear.</p>}
            </div>
          </section>
        </>
      )}

      {tab === "money" && (
        <>
          <AppPageHeader
            eyebrow="Money & sales"
            title="Payments and seller payouts"
            description="Money coming in, money owed to sellers and what has been paid out. Admins oversee only — buying and selling happens in learner accounts."
            actions={<Button variant="outline" onClick={() => void money.refetch()} disabled={money.isFetching}>{money.isFetching ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh</Button>}
          />
          {money.isLoading ? <div className="flex h-64 items-center justify-center text-muted"><Loader2 className="animate-spin" /></div> : money.data && (
            <>
              <div className="app-kpi-grid">
                <div className="app-kpi"><span className="app-kpi-icon"><Coffee size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.support?.totalMwk ?? 0)}</p><p className="app-kpi-label">Support gifts</p><p className="app-kpi-hint">{money.data.support?.count ?? 0} received · {money.data.support?.pendingCount ?? 0} pending ({mwk(money.data.support?.pendingMwk ?? 0)})</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Store size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.marketplace.grossMwk)}</p><p className="app-kpi-label">Book sales</p><p className="app-kpi-hint">{money.data.marketplace.orderCount} purchases</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Banknote size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.marketplace.commissionMwk)}</p><p className="app-kpi-label">Commission earned</p><p className="app-kpi-hint">{mwk(money.data.marketplace.sellerNetMwk)} paid to sellers</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Wallet size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.subscriptions.revenueMwk)}</p><p className="app-kpi-label">Subscriptions</p><p className="app-kpi-hint">{money.data.subscriptions.active} active · {money.data.subscriptions.count} paid</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><Download size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.topups.totalMwk)}</p><p className="app-kpi-label">Wallet deposits</p><p className="app-kpi-hint">{money.data.topups.count} top-ups</p></div></div>
                <div className="app-kpi"><span className="app-kpi-icon"><ArrowLeft size={18} /></span><div><p className="app-kpi-value">{mwk(money.data.withdrawals.pendingMwk)}</p><p className="app-kpi-label">Withdrawals waiting</p><p className="app-kpi-hint">{money.data.withdrawals.paidCount} paid · {mwk(money.data.withdrawals.paidMwk)}</p></div></div>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
                <section className="app-panel">
                  <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Withdrawal requests</p><span className="app-count">{money.data.recentWithdrawals.filter((item) => item.status === "requested" || item.status === "processing").length} open</span></div>
                  <p className="mt-1 text-xs text-muted">Approving sends the money by mobile money to the seller's number and cannot be undone.</p>
                  <div className="mt-3 divide-y divide-border">
                    {money.data.recentWithdrawals.map((item) => (
                      <div key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{mwk(item.amountMwk)}</span>{moneyBadge(item.status)}</div>
                          <p className="mt-0.5 text-xs text-muted">{item.name ?? "Learner"} · {item.phone} · {formatDate(item.createdAt)}</p>
                        </div>
                        {(item.status === "requested" || item.status === "processing") && (
                          <div className="flex shrink-0 gap-2">
                            <Button size="sm" disabled={approveWithdrawal.isPending || rejectWithdrawal.isPending} onClick={() => approveWithdrawal.mutate({ id: item.id })} className="bg-green text-white hover:bg-green/90"><Check size={14} /> Approve & pay</Button>
                            <Button size="sm" variant="outline" disabled={approveWithdrawal.isPending || rejectWithdrawal.isPending} onClick={() => rejectWithdrawal.mutate({ id: item.id, note: "Rejected by admin" })}><X size={14} /> Reject</Button>
                          </div>
                        )}
                      </div>
                    ))}
                    {money.data.recentWithdrawals.length === 0 && <p className="py-6 text-sm text-muted">No withdrawal requests yet.</p>}
                  </div>
                </section>

                <section className="app-panel">
                  <p className="app-panel-title">Money held for learners</p>
                  <p className="mt-3 font-display text-3xl font-semibold text-ink">{mwk(money.data.walletLiability.totalMwk)}</p>
                  <p className="text-sm text-muted">across {money.data.walletLiability.accounts} wallets</p>
                  <p className="mt-4 rounded-xl bg-paper p-3 text-xs leading-5 text-muted">This is money learners have deposited that has not yet been spent, withdrawn or paid out. Keep it available — it is not profit.</p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Payouts made</p><p className="mt-1 font-display text-lg font-semibold text-ink">{money.data.withdrawals.paidCount}</p></div>
                    <div className="rounded-xl bg-paper p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Deposit count</p><p className="mt-1 font-display text-lg font-semibold text-ink">{money.data.topups.count}</p></div>
                  </div>
                </section>
              </div>

              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                <section className="app-panel">
                  <p className="app-panel-title">Recent support, deposits & subscriptions</p>
                  <div className="mt-3 divide-y divide-border">
                    {money.data.recentPayments.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{paymentActorName(item)}</p>
                          <p className="text-xs text-muted">{paymentPurposeLabels[item.purpose] ?? item.purpose} · {formatDate(item.createdAt)}</p>
                          {item.status === "failed" && item.failureReason ? (
                            <p className="mt-0.5 text-[11px] font-medium text-red-600">{item.failureReason === "[object Object]" ? "PayChangu rejected the phone number format (fixed now — retry with 099… or 088…)." : item.failureReason}</p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-right"><p className="text-sm font-semibold text-ink">{mwk(item.amountMwk)}</p>{moneyBadge(item.status)}</div>
                      </div>
                    ))}
                    {money.data.recentPayments.length === 0 && <p className="py-6 text-sm text-muted">No payments yet.</p>}
                  </div>
                </section>

                <section className="app-panel">
                  <p className="app-panel-title">Recent book sales</p>
                  <div className="mt-3 divide-y divide-border">
                    {money.data.recentOrders.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{item.title ?? "Removed listing"}</p><p className="text-xs text-muted">{item.buyerName ?? "Learner"} · {formatDate(item.createdAt)}</p></div>
                        <div className="shrink-0 text-right"><p className="text-sm font-semibold text-ink">{mwk(item.amountMwk)}</p><p className="text-[11px] text-muted">{mwk(item.commissionMwk)} commission</p></div>
                      </div>
                    ))}
                    {money.data.recentOrders.length === 0 && <p className="py-6 text-sm text-muted">No sales yet.</p>}
                  </div>
                </section>
              </div>

              <section className="app-panel mt-4 overflow-x-auto p-0">
                <div className="flex items-center justify-between gap-2 px-5 pt-4"><p className="app-panel-title">Books for sale</p><span className="text-xs text-muted">{moneyListings.data?.filter((entry) => entry.listing.status === "published").length ?? 0} live</span></div>
                <table className="app-table mt-2">
                  <thead><tr><th>Listing</th><th>Seller</th><th>Price</th><th>Sold</th><th>Status</th><th className="text-right">Action</th></tr></thead>
                  <tbody>
                    {moneyListings.data?.map((entry) => (
                      <tr key={entry.listing.id}>
                        <td><p className="font-semibold text-ink">{entry.listing.title}</p><p className="text-xs capitalize text-muted">{entry.listing.itemType} · {entry.listing.subject}</p></td>
                        <td className="text-sm text-muted">{entry.sellerName ?? "Seller"}</td>
                        <td className="text-sm font-semibold text-ink">{mwk(entry.listing.priceMwk)}</td>
                        <td className="text-sm font-semibold text-ink">{entry.listing.purchaseCount}</td>
                        <td>{moneyBadge(entry.listing.status)}</td>
                        <td><div className="flex justify-end">{entry.listing.status !== "removed" && <Button size="sm" variant="ghost" disabled={removeListing.isPending} onClick={() => removeListing.mutate({ id: entry.listing.id })}><Trash2 size={14} className="text-red-600" /> Remove</Button>}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!moneyListings.isLoading && (moneyListings.data?.length ?? 0) === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No books for sale yet.</p>}
              </section>

              <div className="mt-4"><AdminDiscountsPanel /></div>
            </>
          )}
        </>
      )}

      {tab === "users" && (
        <>
          <AppPageHeader eyebrow="Accounts" title="Users, plans and access" description="Create accounts, change roles, disable bad actors, hide ads, see every device and IP a person used, block what looks wrong, or delete an account." actions={<Button variant="outline" onClick={() => void usersQuery.refetch()} disabled={usersQuery.isFetching}>{usersQuery.isFetching ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh</Button>} />

          <section className="app-panel">
            <div className="flex items-start gap-3"><span className="app-kpi-icon shrink-0"><UserPlus size={18} /></span><div><p className="app-panel-title">Create an account</p><p className="mt-1 text-sm leading-6 text-muted">Creates a sign-in the learner can use immediately. Depending on the email settings, they may need to confirm their email first.</p></div></div>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1fr_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                createUser.mutate({ name: newUser.name.trim(), email: newUser.email.trim(), password: newUser.password });
              }}
            >
              <label className="field-label">Name<input required value={newUser.name} onChange={(event) => setNewUser({ ...newUser, name: event.target.value })} placeholder="e.g. Chisomo Banda" maxLength={120} /></label>
              <label className="field-label">Email<input required type="email" value={newUser.email} onChange={(event) => setNewUser({ ...newUser, email: event.target.value })} placeholder="learner@example.com" /></label>
              <label className="field-label">Temporary password<input required type="text" value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} placeholder="At least 8 characters" minLength={8} /></label>
              <div className="flex items-end"><Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90 xl:w-auto" disabled={createUser.isPending}>{createUser.isPending ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Create</Button></div>
            </form>
            <p className="mt-2 text-[11px] leading-5 text-muted">Share the password with the learner privately. They can change it from the sign-in page. Admin accounts cannot buy, sell, top up or subscribe.</p>
          </section>

          <div className="app-panel mt-4 overflow-x-auto p-0">
            <table className="app-table">
              <thead><tr><th>Person</th><th>Role</th><th>Access</th><th>Plan</th><th>Ads</th><th>Reads</th><th>Devices</th><th>Joined</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {usersQuery.data?.map((person) => {
                  const visitDays = visitDayLabels(person.visitDates, person.lastSignedIn);
                  return (
                  <tr key={person.id}>
                    <td><p className="font-semibold text-ink">{person.name ?? "Unnamed learner"}</p><p className="text-xs text-muted">{person.email ?? "No email"} · last seen {formatDate(person.lastSignedIn)}</p></td>
                    <td>{statusBadge(person.role)}</td>
                    <td>{person.disabled ? <span className="rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-red-600">Disabled</span> : <span className="rounded-full bg-green/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-green">Active</span>}</td>
                    <td>{person.subscriptionActive ? <span className="rounded-full bg-green/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-green">Plus</span> : <span className="text-xs text-muted">Free</span>}</td>
                    <td><span className={`text-xs font-semibold ${person.adsDisabled ? "text-red-600" : "text-muted"}`}>{person.adsDisabled ? "Hidden" : "On"}</span></td>
                    <td className="text-sm font-semibold text-ink">{person.readCount}</td>
                    <td>
                      <button type="button" className="text-left" title="Open this account's device and access history" onClick={() => setViewingDevices({ id: person.id, label: person.name ?? person.email ?? `User ${person.id}` })}>
                        {person.deviceCount > 0 ? (
                          <>
                            <span className="block text-sm font-semibold text-green underline underline-offset-4">{person.deviceCount} device{person.deviceCount === 1 ? "" : "s"}</span>
                            <span className="mt-0.5 block max-w-[190px] truncate text-[11px] text-muted">{person.devices[0]?.label ?? "Unknown device"}{person.deviceCount > 1 ? ` +${person.deviceCount - 1} more` : ""}</span>
                          </>
                        ) : (
                          <>
                            <span className="block text-xs font-semibold text-muted">No device captured</span>
                            <span className="mt-0.5 block max-w-[190px] text-[11px] text-muted">{visitDays.length > 0 ? `Visits ${visitDays.join(" · ")}` : "No dated visits stored"}</span>
                            <span className="block text-[11px] font-semibold text-green underline underline-offset-4">View visits</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="text-xs text-muted">{formatDate(person.createdAt)}</td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="outline" disabled={setRole.isPending || person.role === "admin"} onClick={() => setRole.mutate({ id: person.id, role: "admin" })}>Make admin</Button>
                        <Button size="sm" variant="ghost" disabled={setRole.isPending || person.role === "user"} onClick={() => setRole.mutate({ id: person.id, role: "user" })}>Make user</Button>
                        <Button size="sm" variant="ghost" disabled={setUserDisabled.isPending} onClick={() => setUserDisabled.mutate({ id: person.id, disabled: !person.disabled })}>{person.disabled ? <><UserCheck size={13} /> Enable</> : <><Ban size={13} /> Disable</>}</Button>
                        <Button size="sm" variant="ghost" disabled={setUserAds.isPending} onClick={() => setUserAds.mutate({ id: person.id, adsDisabled: !person.adsDisabled })}>{person.adsDisabled ? "Show ads" : "Hide ads"}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setRemovingUser({ id: person.id, label: person.name ?? person.email ?? `User ${person.id}` })} aria-label={`Delete ${person.name ?? person.email ?? person.id}`}><Trash2 size={14} className="text-red-600" /></Button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {!usersQuery.isLoading && (usersQuery.data?.length ?? 0) === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No accounts yet.</p>}
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">Device capture began on 9 December 2026. Accounts last seen before then show "No device captured" with their recorded visit dates — open one to see every dated visit, and its device will appear automatically the next time the person opens the site or app. Every device recorded since is kept for as long as the account exists.</p>
          <p className="mt-3 text-xs leading-5 text-muted">Deleting removes the person's saves, progress and wallet records. Without a Supabase service-role key the login is blocked and personal details are erased instead.</p>

          <BlockedAccessPanel />

          {viewingDevices && <UserDevicesPanel userId={viewingDevices.id} userName={viewingDevices.label} onClose={() => setViewingDevices(null)} />}
        </>
      )}

      {tab === "devices" && (
        <>
          <AppPageHeader eyebrow="Security" title="Devices on the site" description="Every phone, tablet and laptop that has reached the site — signed in or as a guest. See which account used a device, what it viewed and downloaded, and block a device or IP that looks wrong." />
          <DeviceRegistryPanel />
        </>
      )}

      {tab === "ratings" && (
        <>
          <AppPageHeader eyebrow="Feedback" title="Learner ratings" description="Every star and comment left after reading, with the account or guest device behind it. One rating per device and per account. Remove anything that breaks the rules." />
          <RatingsPanel />
        </>
      )}

      {tab === "alerts" && (
        <>
          <AppPageHeader eyebrow="News & email" title="Library alerts" description="Members choose a level, form or programme. When a book or paper is published, matching alerts are queued here and sent by email. You can also compose a message to every account, Mabuku Plus members, or specific addresses." actions={<div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={() => sendTestEmail.mutate()} disabled={sendTestEmail.isPending}>{sendTestEmail.isPending ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />} Send test email</Button><Button className="bg-green text-white hover:bg-green/90" onClick={() => sendEmails.mutate()} disabled={sendEmails.isPending}>{sendEmails.isPending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send queued</Button></div>} />

          <div className="app-kpi-grid">
            <div className="app-kpi"><span className="app-kpi-icon"><Bell size={18} /></span><div><p className="app-kpi-value">{newsQuery.data?.filter((item) => item.active).length ?? 0}</p><p className="app-kpi-label">Active subscribers</p><p className="app-kpi-hint">{newsQuery.data?.length ?? 0} total sign-ups</p></div></div>
            <div className="app-kpi"><span className="app-kpi-icon"><Mail size={18} /></span><div><p className="app-kpi-value">{settingsQuery.data?.email.pending ?? 0}</p><p className="app-kpi-label">Emails queued</p><p className="app-kpi-hint">{settingsQuery.data?.email.sent ?? 0} sent · {settingsQuery.data?.email.failed ?? 0} failed</p></div></div>
            <div className="app-kpi"><span className="app-kpi-icon"><Send size={18} /></span><div><p className="app-kpi-value">{settingsQuery.data?.email.configured ? "Live" : "Off"}</p><p className="app-kpi-label">Email delivery</p><p className="app-kpi-hint">{settingsQuery.data?.email.configured ? "Resend key is set" : "Add RESEND_API_KEY to send"}</p></div></div>
          </div>

          <section className="app-panel mt-4">
            <div className="flex items-start gap-3">
              <span className="app-kpi-icon shrink-0"><Mail size={18} /></span>
              <div>
                <p className="app-panel-title">Compose a message</p>
                <p className="mt-1 text-sm leading-6 text-muted">Queue an advert or admin email to all accounts, Mabuku Plus only, or specific addresses. Then click Send queued to deliver in batches of 25.</p>
              </div>
            </div>
            <form
              className="mt-5 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const emails = compose.emails.split(/[\s,;]+/).map((entry) => entry.trim()).filter(Boolean);
                composeEmail.mutate({
                  subject: compose.subject.trim(),
                  body: compose.body.trim(),
                  kind: compose.kind,
                  audience: compose.audience,
                  emails: compose.audience === "specific" ? emails : [],
                  userIds: [],
                });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="field-label">
                  Type
                  <select value={compose.kind} onChange={(event) => setCompose({ ...compose, kind: event.target.value as "admin" | "promo" })}>
                    <option value="promo">Advert / library update</option>
                    <option value="admin">Admin message</option>
                  </select>
                </label>
                <div>
                  <span className="field-label">Audience</span>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {([
                      { id: "all" as const, label: "All users", hint: "Every account with an email" },
                      { id: "plus" as const, label: "Mabuku Plus", hint: "Active paid subscribers" },
                      { id: "specific" as const, label: "Specific", hint: "Paste email addresses" },
                    ]).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setCompose({ ...compose, audience: option.id })}
                        className={`rounded-xl border p-3 text-left transition ${compose.audience === option.id ? "border-green bg-green/5" : "border-border bg-white hover:border-green/40"}`}
                      >
                        <span className="block text-sm font-semibold text-ink">{option.label}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-muted">{option.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <label className="field-label">
                Subject
                <input required value={compose.subject} onChange={(event) => setCompose({ ...compose, subject: event.target.value })} placeholder="e.g. New MSCE papers just added" maxLength={250} />
              </label>
              <label className="field-label">
                Message
                <textarea required rows={5} value={compose.body} onChange={(event) => setCompose({ ...compose, body: event.target.value })} placeholder="Write the email body. Use blank lines between paragraphs." maxLength={20000} />
              </label>
              {compose.audience === "specific" ? (
                <label className="field-label">
                  Email addresses
                  <textarea required rows={3} value={compose.emails} onChange={(event) => setCompose({ ...compose, emails: event.target.value })} placeholder="one@example.com, two@example.com" />
                </label>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" className="bg-green text-white hover:bg-green/90" disabled={composeEmail.isPending}>
                  {composeEmail.isPending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Queue message
                </Button>
                <p className="text-xs text-muted">Default audience is all users. Queued mail waits until you click Send queued.</p>
              </div>
            </form>
          </section>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.2fr]">
            <section className="app-panel overflow-x-auto p-0">
              <div className="flex items-center justify-between gap-2 px-5 pt-4"><p className="app-panel-title">Alert subscribers</p><span className="text-xs text-muted">newest first</span></div>
              <table className="app-table mt-2">
                <thead><tr><th>Email</th><th>Level</th><th>Focus</th><th className="text-right">Action</th></tr></thead>
                <tbody>
                  {newsQuery.data?.map((item) => (
                    <tr key={item.id}>
                      <td><p className="font-semibold text-ink">{item.email}</p><p className="text-xs text-muted">{item.active ? "Active" : "Turned off"} · joined {formatDate(item.createdAt)}</p></td>
                      <td className="text-xs font-semibold capitalize text-muted">{item.level}</td>
                      <td className="text-xs text-muted">{[item.form, item.program, item.subjects.join(", ")].filter(Boolean).join(" · ") || "Every subject"}</td>
                      <td><div className="flex justify-end"><Button size="sm" variant="ghost" disabled={removeNews.isPending} onClick={() => removeNews.mutate({ id: item.id })}><Trash2 size={14} className="text-red-600" /></Button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!newsQuery.isLoading && (newsQuery.data?.length ?? 0) === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No alert subscribers yet. Learners can turn alerts on from their dashboard.</p>}
            </section>

            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Email outbox</p><Button size="sm" variant="ghost" onClick={() => clearEmails.mutate()} disabled={clearEmails.isPending || (outboxQuery.data?.length ?? 0) === 0}>Clear</Button></div>
              <p className="mt-1 text-xs leading-5 text-muted">Queued messages send in batches of 25. Delivery needs a free Resend key; until then the queue is kept safely and nothing is lost.</p>
              <div className="mt-3 divide-y divide-border">
                {outboxQuery.data?.map((mail) => (
                  <div key={mail.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{mail.subject}</p>
                      <p className="truncate text-xs text-muted">{mail.toEmail} · {mail.kind || "new_item"} · {formatDate(mail.createdAt)}{mail.error ? ` · ${mail.error.slice(0, 60)}` : ""}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${mail.status === "sent" ? "bg-green/10 text-green" : mail.status === "failed" ? "bg-red-50 text-red-600" : "bg-yellow/20 text-[#8b641c]"}`}>{mail.status}</span>
                  </div>
                ))}
                {!outboxQuery.isLoading && (outboxQuery.data?.length ?? 0) === 0 && <p className="py-6 text-sm text-muted">Nothing queued. Publish a book or paper, or compose a message above.</p>}
              </div>
            </section>
          </div>
        </>
      )}

      {tab === "developers" && (
        <>
          <AppPageHeader
            eyebrow="Developer & institution"
            title="Developer accounts"
            description="Schools, colleges and systems using the API. Suspending an account blocks its keys and webhooks without touching the person's learner access."
            actions={<Button asChild variant="outline"><Link href="/developers"><ExternalLink size={15} /> Public API docs</Link></Button>}
          />
          <AdminDevelopersPanel />
        </>
      )}

      {tab === "settings" && (
        <>
          <AppPageHeader eyebrow="System" title="Ads and site settings" description="Choose how much advertising the website shows, plus the email connection that powers library alerts." />

          <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <section className="app-panel">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="app-panel-title">Website advertising</p>
                  <p className="mt-2 text-sm leading-6 text-muted">Set how many ads visitors see on public pages. The change is immediate for every visitor; no code change or deploy is needed. Dashboard and admin pages never show ads.</p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${settingsQuery.data?.adsMode === "none" ? "bg-red-50 text-red-600" : "bg-green/10 text-green"}`}>{settingsQuery.data?.adsMode === "many" ? "Many" : settingsQuery.data?.adsMode === "none" ? "Off" : "Few"}</span>
              </div>
              <div className="mt-5 grid gap-2 sm:grid-cols-3" role="group" aria-label="Advertising level">
                {([
                  { mode: "none" as const, title: "No ads", hint: "Nothing loads, no sponsored moments." },
                  { mode: "few" as const, title: "Few ads", hint: "In-page push only, plus a moment on Save, Share and Download." },
                  { mode: "many" as const, title: "Many ads", hint: "The full Monetag bundle — popunder, vignette and in-page push — as before." },
                ]).map((option) => {
                  const active = (settingsQuery.data?.adsMode ?? "few") === option.mode;
                  return (
                    <button
                      key={option.mode}
                      type="button"
                      aria-pressed={active}
                      disabled={setAdsMode.isPending || settingsQuery.isLoading}
                      onClick={() => setAdsMode.mutate({ mode: option.mode })}
                      className={`rounded-xl border p-3 text-left transition ${active ? "border-green bg-green/10 ring-1 ring-green" : "border-border bg-white hover:border-green/40"}`}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                        {option.title}
                        {active && <span className="rounded-full bg-green px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">Active</span>}
                        {setAdsMode.isPending && setAdsMode.variables?.mode === option.mode ? <Loader2 size={13} className="animate-spin text-muted" /> : null}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-muted">{option.hint}</span>
                    </button>
                  );
                })}
              </div>
              <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs leading-5 text-muted">
                <li>· Dashboard and admin pages never show ads.</li>
                <li>· Mabuku Plus members never see ads.</li>
                <li>· Visits only load ads after the visitor accepts advertising cookies.</li>
                <li>· Use “Hide ads” on a single account in Users &amp; roles for individual exceptions.</li>
              </ul>
            </section>

            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Alert email delivery</p><Mail size={16} className="text-muted" /></div>
              <p className="mt-3 font-display text-2xl font-semibold text-ink">{settingsQuery.data?.email.configured ? "Connected" : "Not connected"}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{settingsQuery.data?.email.configured ? "Queued alerts can be sent from the Alerts & email tab." : "Add RESEND_API_KEY and MAIL_FROM in the hosting environment to deliver queued alerts. The queue still fills safely until then."}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-paper p-3"><p className="font-display text-lg font-semibold text-ink">{settingsQuery.data?.email.pending ?? 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Queued</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="font-display text-lg font-semibold text-ink">{settingsQuery.data?.email.sent ?? 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Sent</p></div>
                <div className="rounded-xl bg-paper p-3"><p className="font-display text-lg font-semibold text-ink">{settingsQuery.data?.email.failed ?? 0}</p><p className="text-[10px] font-bold uppercase tracking-wider text-muted">Failed</p></div>
              </div>
              <Button variant="outline" className="mt-4" onClick={() => setTab("alerts")}>Open alerts &amp; email</Button>
            </section>
          </div>

          <section className="app-panel mt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="app-panel-title">Downloads &amp; free access</p>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Choose whether hosted books and past papers download free. “Unlimited downloads” gives every visitor the right to download any book however many times they want. Limits count different titles only — re-downloading the same book never uses another slot. Changes take effect immediately on the website and in the app.</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${settingsQuery.data?.downloads.mode === "plus" ? "bg-red-50 text-red-600" : "bg-green/10 text-green"}`}>
                {settingsQuery.data?.downloads.mode === "plus" ? "Plus only" : settingsQuery.data?.downloads.mode === "limited" ? `${settingsQuery.data.downloads.guestLimit} + ${settingsQuery.data.downloads.memberLimit} free` : "Unlimited downloads"}
              </span>
            </div>

            {downloadForm ? (
              <>
                <div className="mt-5 grid gap-2 sm:grid-cols-3" role="group" aria-label="Download access">
                  {([
                    { mode: "free" as const, title: "Unlimited downloads", hint: "Everyone can download any book, as many times as they like. No payment, no limits." },
                    { mode: "limited" as const, title: "Free with limits", hint: "A few free downloads, then sign-in or Plus." },
                    { mode: "plus" as const, title: "Mabuku Plus only", hint: "Hosted downloads need a subscription." },
                  ]).map((option) => {
                    const active = downloadForm.mode === option.mode;
                    return (
                      <button
                        key={option.mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDownloadForm({ ...downloadForm, mode: option.mode })}
                        className={`rounded-xl border p-3 text-left transition ${active ? "border-green bg-green/10 ring-1 ring-green" : "border-border bg-white hover:border-green/40"}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                          {option.title}
                          {active && <span className="rounded-full bg-green px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">Active</span>}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted">{option.hint}</span>
                      </button>
                    );
                  })}
                </div>

                {downloadForm.mode === "limited" && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <label className="field-label">Free downloads before signing in
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={downloadForm.guestLimit}
                        onChange={(event) => setDownloadForm({ ...downloadForm, guestLimit: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })}
                      />
                    </label>
                    <label className="field-label">Free downloads after signing in
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={downloadForm.memberLimit}
                        onChange={(event) => setDownloadForm({ ...downloadForm, memberLimit: Math.max(0, Math.min(100, Number(event.target.value) || 0)) })}
                      />
                    </label>
                  </div>
                )}

                <div className="mt-5 border-t border-border pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">Per-category override</p>
                  <p className="mt-1 text-xs leading-5 text-muted">Leave on “Use site setting”, or force a category to always stay free or need Plus — for example past papers free while books need Plus.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {downloadCategoryLabels.map(([id, label]) => (
                      <label key={id} className="field-label">{label}
                        <select
                          value={downloadForm.categories[id]}
                          onChange={(event) => setDownloadForm({ ...downloadForm, categories: { ...downloadForm.categories, [id]: event.target.value as CategoryAccess } })}
                        >
                          <option value="inherit">Use site setting</option>
                          <option value="free">Always free</option>
                          <option value="plus">Mabuku Plus only</option>
                        </select>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button className="bg-green text-white hover:bg-green/90" onClick={() => saveDownloads.mutate(downloadForm)} disabled={saveDownloads.isPending}>
                    {saveDownloads.isPending ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Save download settings
                  </Button>
                  <p className="text-xs text-muted">Readers always keep free online reading, whatever this is set to.</p>
                </div>
              </>
            ) : <p className="mt-3 text-sm text-muted">Loading download settings…</p>}
          </section>

          <section className="app-panel mt-4">
            <PlanPricesPanel />
          </section>

          <section className="app-panel mt-4">
            <p className="app-panel-title">What admins control</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Catalogue", "Edit, publish, unpublish or delete any book or paper."],
                ["Moderation", "Approve or reject community uploads with a note."],
                ["Money", "See sales, commission, subscriptions and deposits; pay or reject withdrawals."],
                ["People", "Create, promote, disable, hide ads for, or delete accounts."],
                ["Ads", "Choose no ads, few ads or many, or exempt a single account."],
                ["Downloads", "Make downloads free, limited or Plus-only, per category."],
                ["Alerts", "See subscribers, send or clear queued emails."],
              ].map(([title, body]) => (
                <div key={title} className="rounded-xl bg-paper p-4"><p className="text-sm font-semibold text-ink">{title}</p><p className="mt-1 text-xs leading-5 text-muted">{body}</p></div>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === "backups" && (
        <>
          <AppPageHeader eyebrow="Operations" title="Storage & backups" description="Keep an eye on the storage cap and the nightly database snapshots." actions={<Button className="bg-green text-white hover:bg-green/90" onClick={() => runBackup.mutate()} disabled={runBackup.isPending}>{runBackup.isPending ? <Loader2 size={15} className="animate-spin" /> : <DatabaseBackup size={15} />} Run backup now</Button>} />
          <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Storage bucket</p><HardDrive size={16} className="text-muted" /></div>
              {storage.data ? (
                <>
                  <p className="mt-3 font-display text-3xl font-semibold text-ink">{storage.data.percent}%</p>
                  <p className="text-sm text-muted">{formatBytes(storage.data.bytes)} of {formatBytes(storage.data.limit)} used · {storage.data.objects} files</p>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-paper"><div className={`h-full ${storage.data.percent >= 90 ? "bg-red-500" : storage.data.percent >= 75 ? "bg-amber-500" : "bg-green"}`} style={{ width: `${Math.max(2, storage.data.percent)}%` }} /></div>
                  <p className="mt-3 text-xs leading-5 text-muted">New uploads pause automatically when the bucket is full so the library never loses files to a silent overflow. Backups are stored separately under private/backups.</p>
                </>
              ) : <p className="mt-3 text-sm text-muted">Checking storage…</p>}
            </section>
            <section className="app-panel">
              <div className="flex items-center justify-between gap-2"><p className="app-panel-title">Database backups</p><span className="app-count">keeps last 10</span></div>
              <p className="mt-1 text-xs text-muted">Automatic daily at 02:00 UTC, plus any manual runs.</p>
              <div className="mt-3 divide-y divide-border">
                {backups.data?.map((backup) => (
                  <div key={backup.key} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{backup.name}</p><p className="text-xs text-muted">{formatDate(backup.lastModified)}{backup.lastModified ? ` · ${new Date(backup.lastModified).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</p></div>
                    <span className="shrink-0 text-xs font-semibold text-muted">{formatBytes(backup.bytes)}</span>
                  </div>
                ))}
                {!backups.isLoading && (backups.data?.length ?? 0) === 0 && <p className="py-6 text-sm text-muted">No backups yet. Run one now to create the first snapshot.</p>}
                {backups.isLoading && <div className="flex justify-center py-6 text-muted"><Loader2 className="animate-spin" /></div>}
              </div>
            </section>
          </div>
        </>
      )}

      {tab === "uploads" && (
        <>
          <AppPageHeader eyebrow="Admin upload" title="Add rights-cleared material" description="Published files go straight into the public library and can be read in the site viewer." />
          <section className="app-panel">
            <div className="flex items-start gap-3"><span className="app-kpi-icon shrink-0"><FileText size={18} /></span><div><p className="app-panel-title">Add a paper</p><p className="mt-1 text-sm leading-6 text-muted">Use only when the selected rights status has been checked.</p></div></div>
            <form onSubmit={handleUpload} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="field-label">Paper title<input required value={upload.title} onChange={(event) => setUpload({ ...upload, title: event.target.value })} placeholder="e.g. JCE Mathematics Paper 1" /></label>
                <label className="field-label">Subject<input required value={upload.subject} onChange={(event) => setUpload({ ...upload, subject: event.target.value })} placeholder="Mathematics" /></label>
                <label className="field-label">Sector / curriculum<select value={upload.qualification} onChange={(event) => setUpload({ ...upload, qualification: event.target.value })}><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
                <label className="field-label">Form<select value={upload.form} onChange={(event) => setUpload({ ...upload, form: event.target.value })}>{["Form 1", "Form 2", "Form 3", "Form 4"].map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="field-label">Year<input required type="number" min="1950" max="2100" value={upload.year} onChange={(event) => setUpload({ ...upload, year: event.target.value })} /></label>
                <label className="field-label">Paper type<select value={upload.paperType} onChange={(event) => setUpload({ ...upload, paperType: event.target.value })}>{Object.entries(paperTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">Rights status<select value={upload.rightsStatus} onChange={(event) => setUpload({ ...upload, rightsStatus: event.target.value as typeof upload.rightsStatus })}><option value="permission_cleared">Permission cleared</option><option value="user_owned">Uploader-owned</option><option value="public_domain">Public domain</option></select></label>
                <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span><input ref={fileRef} required type="file" accept="application/pdf,image/jpeg,image/png" className="file-input" /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Source link <span className="font-normal text-muted">(optional)</span><input type="url" value={upload.sourceUrl} onChange={(event) => setUpload({ ...upload, sourceUrl: event.target.value })} placeholder="https://..." /></label><label className="field-label">Source label <span className="font-normal text-muted">(optional)</span><input value={upload.sourceLabel} onChange={(event) => setUpload({ ...upload, sourceLabel: event.target.value })} placeholder="MANEB official or school archive" /></label></div>
              <label className="field-label">Description <span className="font-normal text-muted">(optional)</span><textarea value={upload.description} onChange={(event) => setUpload({ ...upload, description: event.target.value })} rows={2} placeholder="Short context for learners and future moderators." /></label>
              <Button type="submit" disabled={directUpload.isPending} className="bg-green text-white hover:bg-green/90">{directUpload.isPending ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Publish paper</Button>
            </form>
          </section>

          <section className="app-panel mt-4">
            <div className="flex items-start gap-3"><span className="app-kpi-icon shrink-0"><BookOpen size={18} /></span><div><p className="app-panel-title">Add a book or guide</p><p className="mt-1 text-sm leading-6 text-muted">Textbooks, workbooks, revision guides, syllabi and other resources.</p></div></div>
            <form onSubmit={handleResourceUpload} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="field-label">Title<input required value={resource.title} onChange={(event) => setResource({ ...resource, title: event.target.value })} placeholder="e.g. Siyavula Mathematics Grade 7" /></label>
                <label className="field-label">Subject<input required value={resource.subject} onChange={(event) => setResource({ ...resource, subject: event.target.value })} placeholder="Mathematics" /></label>
                <label className="field-label">Resource type<select value={resource.resourceType} onChange={(event) => setResource({ ...resource, resourceType: event.target.value as typeof resource.resourceType })}>{["textbook", "workbook", "revision_guide", "teacher_guide", "dictionary", "syllabus", "course_material", "other"].map((value) => <option key={value} value={value}>{value.replace(/_/g, " ")}</option>)}</select></label>
                <label className="field-label">Curriculum<input value={resource.curriculum} onChange={(event) => setResource({ ...resource, curriculum: event.target.value })} placeholder="Malawi curriculum" /></label>
                <label className="field-label">Sector / qualification <span className="font-normal text-muted">(optional)</span><select value={resource.qualification} onChange={(event) => setResource({ ...resource, qualification: event.target.value })}><option value="">Not specified</option><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
                <label className="field-label">Form / level<select value={resource.form} onChange={(event) => setResource({ ...resource, form: event.target.value })}>{resourceForms.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="field-label">Publisher <span className="font-normal text-muted">(optional)</span><input value={resource.publisher} onChange={(event) => setResource({ ...resource, publisher: event.target.value })} placeholder="Siyavula Education" /></label>
                <label className="field-label">Year <span className="font-normal text-muted">(optional)</span><input type="number" min="1900" max="2100" value={resource.year} onChange={(event) => setResource({ ...resource, year: event.target.value })} /></label>
                <label className="field-label">Rights status<select value={resource.rightsStatus} onChange={(event) => setResource({ ...resource, rightsStatus: event.target.value as typeof resource.rightsStatus })}><option value="permission_cleared">Permission cleared</option><option value="user_owned">Uploader-owned</option><option value="public_domain">Public domain</option></select></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">Source link <span className="font-normal text-muted">(optional)</span><input type="url" value={resource.sourceUrl} onChange={(event) => setResource({ ...resource, sourceUrl: event.target.value })} placeholder="https://..." /></label>
                <label className="field-label">Source label <span className="font-normal text-muted">(optional)</span><input value={resource.sourceLabel} onChange={(event) => setResource({ ...resource, sourceLabel: event.target.value })} placeholder="Siyavula official PDF" /></label>
              </div>
              <label className="field-label">Description <span className="font-normal text-muted">(optional)</span><textarea value={resource.description} onChange={(event) => setResource({ ...resource, description: event.target.value })} rows={2} placeholder="Short context for learners and future moderators." /></label>
              <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span><input ref={resourceFileRef} required type="file" accept="application/pdf,image/jpeg,image/png" className="file-input" /></label>
              <Button type="submit" disabled={resourceUpload.isPending} className="bg-green text-white hover:bg-green/90">{resourceUpload.isPending ? <Loader2 size={16} className="animate-spin" /> : <BookOpen size={16} />} Publish book</Button>
            </form>
          </section>
        </>
      )}

      {editing && <EditModal row={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ModalShell onClose={() => setDeleting(null)} labelledBy="delete-title" maxWidth="max-w-md">
          <h2 id="delete-title" className="font-display text-xl font-semibold text-ink">Delete this record?</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{deleting.item.title} will be removed from the library, along with its file, saves and reading history. This cannot be undone.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button onClick={confirmDelete} disabled={deletePaper.isPending || deleteResource.isPending} className="bg-red-600 text-white hover:bg-red-700">{deletePaper.isPending || deleteResource.isPending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete</Button>
          </div>
        </ModalShell>
      )}
      {removingUser && (
        <ModalShell onClose={() => setRemovingUser(null)} labelledBy="delete-user-title" maxWidth="max-w-md">
          <h2 id="delete-user-title" className="font-display text-xl font-semibold text-ink">Delete this account?</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{removingUser.label} will lose access, and their saved books, reading progress, wallet history and listings will be removed. This cannot be undone.</p>
          <p className="mt-2 text-xs leading-5 text-muted">The owner account and your own signed-in account are protected and cannot be deleted here.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRemovingUser(null)}>Cancel</Button>
            <Button onClick={() => removeUser.mutate({ id: removingUser.id })} disabled={removeUser.isPending} className="bg-red-600 text-white hover:bg-red-700">{removeUser.isPending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete account</Button>
          </div>
        </ModalShell>
      )}
    </DashboardShell>
  );
}

const blankDiscount = {
  code: "",
  kind: "percent" as "percent" | "fixed",
  value: "20",
  appliesTo: "all" as "all" | "subscription" | "marketplace",
  minSpendMwk: "0",
  maxUses: "",
  maxUsesPerUser: "1",
  startsAt: "",
  expiresAt: "",
  note: "",
};

function AdminDiscountsPanel() {
  const list = trpc.admin.discounts.list.useQuery();
  const [form, setForm] = useState(blankDiscount);
  const create = trpc.admin.discounts.create.useMutation({
    onSuccess: () => { toast.success("Discount code created"); setForm(blankDiscount); void list.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const setActive = trpc.admin.discounts.setActive.useMutation({
    onSuccess: (_result, variables) => { toast.success(variables.active ? "Code turned on" : "Code turned off"); void list.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const remove = trpc.admin.discounts.remove.useMutation({
    onSuccess: () => { toast.success("Code deleted"); void list.refetch(); },
    onError: (error) => toast.error(error.message),
  });

  const codes = list.data?.codes ?? [];
  const redemptions = list.data?.redemptions ?? [];

  return (
    <section className="app-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="app-panel-title">Discount codes</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Percent or fixed off, on plans, book purchases or both. Codes can expire, cap total uses, and default to one use per person. Zero-price results activate immediately without a mobile-money charge.</p>
        </div>
        <span className="shrink-0 rounded-full bg-green/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-green">{codes.filter((row) => row.active).length} active</span>
      </div>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(form.value);
          if (form.code.trim().length < 3) { toast.error("Codes need at least 3 letters or numbers."); return; }
          if (!Number.isFinite(value) || value < 1) { toast.error("Enter the discount amount."); return; }
          create.mutate({
            code: form.code.trim(),
            kind: form.kind,
            value: Math.round(value),
            appliesTo: form.appliesTo,
            minSpendMwk: Math.max(0, Number(form.minSpendMwk) || 0),
            maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
            maxUsesPerUser: Math.max(1, Number(form.maxUsesPerUser) || 1),
            startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
            expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
            note: form.note.trim() || null,
          });
        }}
      >
        <label className="field-label">Code<input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} placeholder="TERM3" maxLength={32} /></label>
        <label className="field-label">Type
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as typeof form.kind })}>
            <option value="percent">Percent off</option>
            <option value="fixed">Fixed amount off</option>
          </select>
        </label>
        <label className="field-label">{form.kind === "percent" ? "Percent (1–100)" : "Amount (MK)"}<input type="number" min={1} max={form.kind === "percent" ? 100 : undefined} value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} /></label>
        <label className="field-label">Applies to
          <select value={form.appliesTo} onChange={(event) => setForm({ ...form, appliesTo: event.target.value as typeof form.appliesTo })}>
            <option value="all">Plans &amp; books</option>
            <option value="subscription">Plans only</option>
            <option value="marketplace">Books for sale only</option>
          </select>
        </label>
        <label className="field-label">Minimum spend (MK)<input type="number" min={0} value={form.minSpendMwk} onChange={(event) => setForm({ ...form, minSpendMwk: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Total uses <span className="font-normal text-muted">(blank = unlimited)</span><input type="number" min={1} value={form.maxUses} onChange={(event) => setForm({ ...form, maxUses: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Uses per person<input type="number" min={1} max={100} value={form.maxUsesPerUser} onChange={(event) => setForm({ ...form, maxUsesPerUser: event.target.value.replace(/[^\d]/g, "") })} /></label>
        <label className="field-label">Note <span className="font-normal text-muted">(optional)</span><input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Term 3 campaign" maxLength={255} /></label>
        <label className="field-label">Starts <span className="font-normal text-muted">(optional)</span><input type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /></label>
        <label className="field-label">Expires <span className="font-normal text-muted">(optional)</span><input type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} /></label>
        <div className="flex items-end xl:col-span-2">
          <Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90" disabled={create.isPending}>
            {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <TicketPercent size={15} />} Create code
          </Button>
        </div>
      </form>

      <div className="mt-5 overflow-x-auto">
        <table className="app-table">
          <thead><tr><th>Code</th><th>Discount</th><th>Applies to</th><th>Used</th><th>Ends</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>
            {codes.map((row) => {
              const expired = Boolean(row.expiresAt && new Date(row.expiresAt).getTime() < Date.now());
              const status = expired ? "Expired" : row.active ? "Active" : "Off";
              const statusStyle = expired ? "bg-red-50 text-red-600" : row.active ? "bg-green/10 text-green" : "bg-paper text-muted";
              return (
                <tr key={row.id}>
                  <td><p className="font-mono font-semibold text-ink">{row.code}</p>{row.note && <p className="text-xs text-muted">{row.note}</p>}</td>
                  <td className="text-sm text-ink">{row.kind === "percent" ? `${row.value}% off` : `${mwk(row.value)} off`}{row.minSpendMwk > 0 && <span className="block text-xs text-muted">min {mwk(row.minSpendMwk)}</span>}</td>
                  <td className="text-sm capitalize text-muted">{row.appliesTo === "all" ? "Plans & books" : row.appliesTo}</td>
                  <td className="text-sm text-ink">{row.usedCount}{row.maxUses ? ` / ${row.maxUses}` : ""}<span className="block text-xs text-muted">{row.maxUsesPerUser} per person</span></td>
                  <td className="text-sm text-muted">{row.expiresAt ? formatDate(row.expiresAt) : "No end"}</td>
                  <td><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyle}`}>{status}</span></td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setActive.mutate({ id: row.id, active: !row.active })} disabled={setActive.isPending}>{row.active ? "Turn off" : "Turn on"}</Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${row.code}`} onClick={() => remove.mutate({ id: row.id })} disabled={remove.isPending}><Trash2 size={14} /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.isLoading && <p className="py-8 text-center text-sm text-muted"><Loader2 className="mx-auto animate-spin" /></p>}
        {!list.isLoading && codes.length === 0 && <p className="py-8 text-center text-sm text-muted">No discount codes yet.</p>}
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <p className="app-panel-title">Recent redemptions</p>
        <div className="mt-2">
          {redemptions.length ? redemptions.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{row.code ?? "Removed code"} <span className="font-normal text-muted">· {row.userName ?? row.userEmail ?? "Learner"}</span></p>
                <p className="text-xs capitalize text-muted">{row.purpose} · {formatDate(row.createdAt)}</p>
              </div>
              <p className="shrink-0 text-sm font-semibold text-green">−{mwk(row.amountOffMwk)}</p>
            </div>
          )) : <p className="py-4 text-sm text-muted">No one has redeemed a code yet.</p>}
        </div>
      </div>
    </section>
  );
}

function AdminDevelopersPanel() {
  const settings = trpc.admin.settings.get.useQuery();
  const list = trpc.admin.developers.list.useQuery();
  const setStatus = trpc.admin.developers.setStatus.useMutation({
    onSuccess: (_result, variables) => {
      toast.success(variables.status === "suspended" ? "Developer account suspended" : "Developer account reactivated");
      void list.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const rows = list.data ?? [];

  return (
    <section className="app-panel overflow-x-auto p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div>
          <p className="app-panel-title">Registered institutions</p>
          <p className="mt-1 text-xs text-muted">Developer plan is {mwk(settings.data?.plans.developer ?? 15000)} per 30 days. Suspending blocks API keys and webhooks immediately.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void list.refetch()} disabled={list.isFetching}>{list.isFetching ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh</Button>
      </div>
      <table className="app-table mt-2">
        <thead><tr><th>Organisation</th><th>Contact</th><th>Plan</th><th>Keys</th><th>API this month</th><th>Status</th><th className="text-right">Action</th></tr></thead>
        <tbody>
          {rows.map((row) => {
            const activePlan = row.plan === "developer" && Boolean(row.currentPeriodEnd && new Date(row.currentPeriodEnd).getTime() > Date.now());
            return (
              <tr key={row.account.id}>
                <td><p className="font-semibold text-ink">{row.account.orgName}</p><p className="text-xs capitalize text-muted">{row.account.orgType}{row.account.website ? ` · ${row.account.website}` : ""}</p></td>
                <td className="text-sm text-muted"><p className="text-ink">{row.userName ?? "Learner"}</p><p className="text-xs">{row.userEmail ?? "No email"}</p>{row.account.contactPhone && <p className="text-xs">{row.account.contactPhone}</p>}</td>
                <td>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${activePlan ? "bg-green/10 text-green" : "bg-paper text-muted"}`}>{activePlan ? "Developer" : "No plan"}</span>
                  {row.currentPeriodEnd && <p className="mt-1 text-xs text-muted">Ends {formatDate(row.currentPeriodEnd)}</p>}
                </td>
                <td className="text-sm font-semibold text-ink">{row.activeKeys}</td>
                <td className="text-sm font-semibold text-ink">{row.requestsThisMonth.toLocaleString()}</td>
                <td><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${row.account.status === "active" ? "bg-green/10 text-green" : "bg-red-50 text-red-600"}`}>{row.account.status}</span></td>
                <td>
                  <div className="flex justify-end">
                    <Button size="sm" variant="ghost" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ userId: row.account.userId, status: row.account.status === "active" ? "suspended" : "active" })}>
                      {row.account.status === "active" ? <><Ban size={14} /> Suspend</> : <><UserCheck size={14} /> Activate</>}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {list.isLoading && <p className="px-5 py-10 text-center text-sm text-muted"><Loader2 className="mx-auto animate-spin" /></p>}
      {!list.isLoading && rows.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No developer accounts yet. Learners who save organisation details appear here.</p>}
    </section>
  );
}

function PlanPricesPanel() {
  const utils = trpc.useUtils();
  const settings = trpc.admin.settings.get.useQuery();
  const [plus, setPlus] = useState("");
  const [developer, setDeveloper] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!settings.data || loaded) return;
    setPlus(String(settings.data.plans.plus));
    setDeveloper(String(settings.data.plans.developer));
    setLoaded(true);
  }, [settings.data, loaded]);
  const save = trpc.admin.settings.setPlans.useMutation({
    onSuccess: (result) => {
      toast.success(`Plan prices saved: Plus ${mwk(result.plus)}, developer ${mwk(result.developer)}`);
      void settings.refetch();
      void utils.subscription.plans.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="app-panel-title">Plan prices</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Both plans renew every 30 days. The developer plan includes API keys, catalog sync, uploads and webhooks. Prices update the landing page, dashboard and API quotes immediately.</p>
        </div>
        <span className="shrink-0 rounded-full bg-green/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-green">Live pricing</span>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto]">
        <label className="field-label">Mabuku Plus (MK)<input type="number" min={500} max={200000} value={plus} onChange={(event) => setPlus(event.target.value.replace(/[^\d]/g, ""))} /></label>
        <label className="field-label">Developer &amp; institution (MK)<input type="number" min={500} max={200000} value={developer} onChange={(event) => setDeveloper(event.target.value.replace(/[^\d]/g, ""))} /></label>
        <div className="flex items-end">
          <Button
            className="h-11 w-full bg-green text-white hover:bg-green/90"
            onClick={() => {
              const plusValue = Number(plus);
              const developerValue = Number(developer);
              if (!Number.isFinite(plusValue) || plusValue < 500 || !Number.isFinite(developerValue) || developerValue < 500) {
                toast.error("Prices must be at least MK 500.");
                return;
              }
              save.mutate({ plus: Math.round(plusValue), developer: Math.round(developerValue) });
            }}
            disabled={save.isPending || !plus || !developer}
          >
            {save.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save plan prices
          </Button>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-muted">Prices are clamped between MK 500 and MK 200,000. Changing a price never changes a payment that is already in progress.</p>
    </>
  );
}
