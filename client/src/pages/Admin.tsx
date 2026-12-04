import { useRef, useState } from "react";
import { ArrowLeft, BookOpen, Check, ExternalLink, FileText, HardDrive, Loader2, ShieldCheck, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

const labels: Record<string, string> = {
  question_paper: "Question paper",
  answer_key: "Answer key",
  marking_scheme: "Marking scheme",
  mock_paper: "Mock paper",
  study_notes: "Study notes",
};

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

const resourceTypes = [
  ["textbook", "Textbook"],
  ["workbook", "Workbook"],
  ["revision_guide", "Revision guide"],
  ["teacher_guide", "Teacher guide"],
  ["dictionary", "Dictionary"],
  ["syllabus", "Syllabus"],
  ["course_material", "Course material"],
  ["other", "Other resource"],
] as const;

const resourceForms = ["Form 1", "Form 2", "Form 3", "Form 4", "Grade 7", "All levels"];

const defaultResource = {
  title: "",
  resourceType: "textbook" as (typeof resourceTypes)[number][0],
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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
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

export default function Admin() {
  const auth = useAuth();
  const [, setLocation] = useLocation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [upload, setUpload] = useState(defaultUpload);
  const submissions = trpc.admin.submissions.list.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const storage = trpc.admin.storage.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const moderate = trpc.admin.submissions.moderate.useMutation({
    onSuccess: () => {
      setMessage("Moderation decision saved.");
      void submissions.refetch();
    },
  });
  const directUpload = trpc.admin.papers.upload.useMutation({
    onSuccess: () => {
      setMessage("Paper uploaded and published in the library.");
      setUpload(defaultUpload);
      if (fileRef.current) fileRef.current.value = "";
    },
  });
  const resourceFileRef = useRef<HTMLInputElement>(null);
  const [resource, setResource] = useState(defaultResource);
  const resources = trpc.admin.resources.list.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const resourceUpload = trpc.admin.resources.upload.useMutation({
    onSuccess: () => {
      setMessage("Book uploaded and published in the library.");
      setResource(defaultResource);
      if (resourceFileRef.current) resourceFileRef.current.value = "";
      void resources.refetch();
    },
  });
  const papers = trpc.admin.papers.list.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const paperStatus = trpc.admin.papers.setStatus.useMutation({
    onSuccess: (_result, variables) => {
      setMessage(variables.status === "published" ? "Paper published." : "Paper unpublished.");
      void papers.refetch();
    },
  });
  const resourceStatus = trpc.admin.resources.setStatus.useMutation({
    onSuccess: (_result, variables) => {
      setMessage(variables.status === "published" ? "Book published." : "Book unpublished.");
      void resources.refetch();
    },
  });
  const bookSubmissions = trpc.admin.resourceSubmissions.list.useQuery(undefined, { enabled: auth.user?.role === "admin", retry: false });
  const moderateBook = trpc.admin.resourceSubmissions.moderate.useMutation({
    onSuccess: () => {
      setMessage("Book moderation decision saved.");
      void bookSubmissions.refetch();
      void resources.refetch();
    },
  });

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

  if (auth.loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;
  if (!auth.user) return <div className="flex min-h-screen items-center justify-center bg-paper p-6"><div className="w-full max-w-md rounded-2xl border border-border bg-white p-8 text-center"><ShieldCheck className="mx-auto text-green" size={36} /><h1 className="mt-4 font-display text-2xl font-semibold text-ink">Moderator sign-in required</h1><p className="mt-3 text-sm leading-6 text-muted">This area is only for the website moderator. Public learners can browse, save and share without an account.</p><Button className="mt-6 w-full bg-green text-white hover:bg-green/90" onClick={() => setLocation("/signin?returnTo=/admin")}>Sign in as moderator</Button><Button asChild variant="outline" className="mt-2 w-full"><a href="/">Return home</a></Button></div></div>;
  if (auth.user.role !== "admin") return <div className="flex min-h-screen items-center justify-center bg-paper p-6"><div className="max-w-md rounded-2xl border border-border bg-white p-8 text-center"><ShieldCheck className="mx-auto text-green" size={36} /><h1 className="mt-4 font-display text-2xl font-semibold text-ink">Admin access required</h1><p className="mt-3 text-sm leading-6 text-muted">This area is only for the website moderator. Public learners can submit papers anonymously from the home page.</p><Button asChild className="mt-6 bg-ink text-white"><a href="/">Return home</a></Button></div></div>;

  return <div className="min-h-screen bg-paper text-ink">
    <header className="site-header"><div className="container flex items-center justify-between"><a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-green"><ArrowLeft size={16} /> Back to library</a><div className="flex items-center gap-2 text-sm font-semibold text-green"><ShieldCheck size={16} /> Moderator console</div></div></header>
    <main className="container py-12">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-7 sm:flex-row sm:items-end"><div><p className="eyebrow">Private workspace</p><h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">Review and publish papers</h1><p className="mt-3 max-w-xl text-sm leading-6 text-muted">Upload rights-cleared files directly, or check provenance, rights confirmation and metadata before approving a community submission.</p></div><div className="stat-pill"><span className="font-display text-2xl font-semibold text-green">{submissions.data?.length ?? 0}</span><span className="text-xs font-semibold uppercase tracking-wider text-muted">queue items</span></div></div>
      {message && <div className="mt-5 rounded-xl border border-green/20 bg-green/10 p-3 text-sm font-semibold text-green">{message}</div>}

      {storage.data && (
        <section className="mt-6 rounded-2xl border border-border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3"><div className="paper-icon shrink-0"><HardDrive size={19} /></div><div><p className="eyebrow">Storage</p><p className="mt-1 text-sm font-semibold text-ink">{(storage.data.bytes / 1024 / 1024).toFixed(0)} MB of {(storage.data.limit / 1024 / 1024).toFixed(0)} MB used · {storage.data.objects} files</p></div></div>
            <span className={`font-display text-2xl font-semibold ${storage.data.percent >= 90 ? "text-red-600" : storage.data.percent >= 75 ? "text-[#8b641c]" : "text-green"}`}>{storage.data.percent}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper"><div className={`h-full transition-all ${storage.data.percent >= 90 ? "bg-red-500" : storage.data.percent >= 75 ? "bg-amber-500" : "bg-green"}`} style={{ width: `${Math.max(2, storage.data.percent)}%` }} /></div>
          <p className="mt-2 text-xs leading-5 text-muted">New uploads pause automatically when the bucket is full, so the library can never lose files to a silent overflow. Backups are stored separately under private/backups.</p>
        </section>
      )}

      <section className="mt-8 rounded-2xl border border-border bg-white p-5 sm:p-7">
        <div className="flex items-start gap-3"><div className="paper-icon shrink-0"><Upload size={21} /></div><div><p className="eyebrow">Admin upload</p><h2 className="mt-2 font-display text-2xl font-semibold">Add a rights-cleared paper</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Published files are stored in public project storage and can be read in the website viewer. Use this form only when the selected rights status has been checked.</p></div></div>
        <form onSubmit={handleUpload} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">Paper title<input required value={upload.title} onChange={(e) => setUpload({ ...upload, title: e.target.value })} placeholder="e.g. JCE Mathematics Paper 1" /></label>
            <label className="field-label">Subject<input required value={upload.subject} onChange={(e) => setUpload({ ...upload, subject: e.target.value })} placeholder="Mathematics" /></label>
            <label className="field-label">Sector / curriculum<select value={upload.qualification} onChange={(e) => setUpload({ ...upload, qualification: e.target.value })}><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
            <label className="field-label">Form<select value={upload.form} onChange={(e) => setUpload({ ...upload, form: e.target.value })}>{["Form 1", "Form 2", "Form 3", "Form 4"].map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="field-label">Year<input required type="number" min="1950" max="2100" value={upload.year} onChange={(e) => setUpload({ ...upload, year: e.target.value })} /></label>
            <label className="field-label">Paper type<select value={upload.paperType} onChange={(e) => setUpload({ ...upload, paperType: e.target.value })}><option value="question_paper">Question paper</option><option value="answer_key">Answer key</option><option value="marking_scheme">Marking scheme</option><option value="mock_paper">Mock paper</option><option value="study_notes">Study notes</option></select></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">Rights status<select value={upload.rightsStatus} onChange={(e) => setUpload({ ...upload, rightsStatus: e.target.value as typeof upload.rightsStatus })}><option value="permission_cleared">Permission cleared</option><option value="user_owned">Uploader-owned</option><option value="public_domain">Public domain</option></select></label>
            <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span><input ref={fileRef} required type="file" accept="application/pdf,image/jpeg,image/png" className="file-input" /></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Source link <span className="font-normal text-muted">(optional)</span><input type="url" value={upload.sourceUrl} onChange={(e) => setUpload({ ...upload, sourceUrl: e.target.value })} placeholder="https://..." /></label><label className="field-label">Source label <span className="font-normal text-muted">(optional)</span><input value={upload.sourceLabel} onChange={(e) => setUpload({ ...upload, sourceLabel: e.target.value })} placeholder="MANEB official or school archive" /></label></div>
          <label className="field-label">Description <span className="font-normal text-muted">(optional)</span><textarea value={upload.description} onChange={(e) => setUpload({ ...upload, description: e.target.value })} rows={3} placeholder="Short context for learners and future moderators." /></label>
          {directUpload.error && <p className="text-sm font-semibold text-red-600">{directUpload.error.message}</p>}
          <Button type="submit" disabled={directUpload.isPending} className="bg-green text-white hover:bg-green/90">{directUpload.isPending ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Publish paper</Button>
        </form>
      </section>

      <section className="mt-10 rounded-2xl border border-border bg-white p-5 sm:p-7">
        <div className="flex items-start gap-3"><div className="paper-icon shrink-0"><BookOpen size={21} /></div><div><p className="eyebrow">Book / resource upload</p><h2 className="mt-2 font-display text-2xl font-semibold">Add a rights-cleared book or guide</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Textbooks, workbooks, revision guides, syllabi and other resources. The file is stored publicly and appears in the library as soon as it is saved.</p></div></div>
        <form onSubmit={handleResourceUpload} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">Title<input required value={resource.title} onChange={(e) => setResource({ ...resource, title: e.target.value })} placeholder="e.g. Siyavula Mathematics Grade 7" /></label>
            <label className="field-label">Subject<input required value={resource.subject} onChange={(e) => setResource({ ...resource, subject: e.target.value })} placeholder="Mathematics" /></label>
            <label className="field-label">Resource type<select value={resource.resourceType} onChange={(e) => setResource({ ...resource, resourceType: e.target.value as typeof resource.resourceType })}>{resourceTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="field-label">Curriculum<input value={resource.curriculum} onChange={(e) => setResource({ ...resource, curriculum: e.target.value })} placeholder="Malawi curriculum" /></label>
            <label className="field-label">Sector / qualification <span className="font-normal text-muted">(optional)</span><select value={resource.qualification} onChange={(e) => setResource({ ...resource, qualification: e.target.value })}><option value="">Not specified</option><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
            <label className="field-label">Form / level<select value={resource.form} onChange={(e) => setResource({ ...resource, form: e.target.value })}>{resourceForms.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="field-label">Publisher <span className="font-normal text-muted">(optional)</span><input value={resource.publisher} onChange={(e) => setResource({ ...resource, publisher: e.target.value })} placeholder="Siyavula Education" /></label>
            <label className="field-label">Year <span className="font-normal text-muted">(optional)</span><input type="number" min="1900" max="2100" value={resource.year} onChange={(e) => setResource({ ...resource, year: e.target.value })} /></label>
            <label className="field-label">Rights status<select value={resource.rightsStatus} onChange={(e) => setResource({ ...resource, rightsStatus: e.target.value as typeof resource.rightsStatus })}><option value="permission_cleared">Permission cleared</option><option value="user_owned">Uploader-owned</option><option value="public_domain">Public domain</option></select></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">Source link <span className="font-normal text-muted">(optional)</span><input type="url" value={resource.sourceUrl} onChange={(e) => setResource({ ...resource, sourceUrl: e.target.value })} placeholder="https://..." /></label>
            <label className="field-label">Source label <span className="font-normal text-muted">(optional)</span><input value={resource.sourceLabel} onChange={(e) => setResource({ ...resource, sourceLabel: e.target.value })} placeholder="Siyavula official PDF" /></label>
          </div>
          <label className="field-label">Description <span className="font-normal text-muted">(optional)</span><textarea value={resource.description} onChange={(e) => setResource({ ...resource, description: e.target.value })} rows={2} placeholder="Short context for learners and future moderators." /></label>
          <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span><input ref={resourceFileRef} required type="file" accept="application/pdf,image/jpeg,image/png" className="file-input" /></label>
          {resourceUpload.error && <p className="text-sm font-semibold text-red-600">{resourceUpload.error.message}</p>}
          <Button type="submit" disabled={resourceUpload.isPending} className="bg-green text-white hover:bg-green/90">{resourceUpload.isPending ? <Loader2 size={16} className="animate-spin" /> : <BookOpen size={16} />} Publish book</Button>
        </form>
      </section>

      <section className="mt-10"><div className="flex items-end justify-between gap-4"><div><p className="eyebrow">Library records</p><h2 className="mt-2 font-display text-2xl font-semibold">Published books and resources</h2></div><div className="stat-pill"><span className="font-display text-2xl font-semibold text-green">{resources.data?.length ?? 0}</span><span className="text-xs font-semibold uppercase tracking-wider text-muted">records</span></div></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{resources.data?.map((item) => <article key={item.id} className="rounded-2xl border border-border bg-white p-5"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><div className="paper-icon shrink-0"><BookOpen size={20} /></div><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">{item.resourceType.replace(/_/g, " ")} · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""}</p></div></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${item.status === "published" ? "bg-green/10 text-green" : "bg-yellow/20 text-[#8b641c]"}`}>{item.status}</span></div><div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><span>{item.publisher ?? item.curriculum}</span><span className="text-border">•</span><span>{item.rightsStatus.replace(/_/g, " ")}</span>{item.storageKey?.startsWith("public/") && <a href={`/manus-storage/${item.storageKey}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-green"><ExternalLink size={13} /> Open file</a>}</div><div className="mt-4 flex justify-end"><Button size="sm" variant={item.status === "published" ? "outline" : "default"} disabled={resourceStatus.isPending || (item.status !== "published" && !item.storageKey)} onClick={() => resourceStatus.mutate({ id: item.id, status: item.status === "published" ? "draft" : "published" })} className={item.status === "published" ? "" : "bg-green text-white hover:bg-green/90"}>{item.status === "published" ? "Unpublish" : "Publish"}</Button></div></article>)}</div>
        {!resources.isLoading && resources.data?.length === 0 && <div className="empty-state mt-4"><BookOpen size={26} className="mx-auto text-muted" /><p className="mt-3 font-semibold text-ink">No books or resources uploaded yet.</p></div>}
      </section>

      <section className="mt-10"><div className="flex items-end justify-between gap-4"><div><p className="eyebrow">Paper records</p><h2 className="mt-2 font-display text-2xl font-semibold">Published papers</h2></div><div className="stat-pill"><span className="font-display text-2xl font-semibold text-green">{papers.data?.length ?? 0}</span><span className="text-xs font-semibold uppercase tracking-wider text-muted">records</span></div></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{papers.data?.map((item) => <article key={item.id} className="rounded-2xl border border-border bg-white p-5"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><div className="paper-icon shrink-0"><FileText size={20} /></div><div><p className="font-display text-lg font-semibold text-ink">{item.title}</p><p className="mt-1 text-xs text-muted">{labels[item.paperType]} · {item.qualification} · {item.form} · {item.subject} · {item.year}</p></div></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${item.status === "published" ? "bg-green/10 text-green" : "bg-yellow/20 text-[#8b641c]"}`}>{item.status}</span></div><div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><span>{item.sourceLabel ?? "Community index"}</span><span className="text-border">•</span><span>{item.rightsStatus.replace(/_/g, " ")}</span>{item.storageKey?.startsWith("public/") && <a href={`/manus-storage/${item.storageKey}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-green"><ExternalLink size={13} /> Open file</a>}</div><div className="mt-4 flex justify-end"><Button size="sm" variant={item.status === "published" ? "outline" : "default"} disabled={paperStatus.isPending || (item.status !== "published" && !item.storageKey)} onClick={() => paperStatus.mutate({ id: item.id, status: item.status === "published" ? "draft" : "published" })} className={item.status === "published" ? "" : "bg-green text-white hover:bg-green/90"}>{item.status === "published" ? "Unpublish" : "Publish"}</Button></div></article>)}</div>
        {!papers.isLoading && papers.data?.length === 0 && <div className="empty-state mt-4"><FileText size={26} className="mx-auto text-muted" /><p className="mt-3 font-semibold text-ink">No paper records yet.</p></div>}
      </section>

      <section className="mt-10"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Community books</p><h2 className="mt-2 font-display text-2xl font-semibold">Review book submissions</h2></div><div className="stat-pill"><span className="font-display text-2xl font-semibold text-green">{bookSubmissions.data?.filter((item) => item.status === "pending").length ?? 0}</span><span className="text-xs font-semibold uppercase tracking-wider text-muted">awaiting review</span></div></div>
        {moderateBook.error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{moderateBook.error.message}</p>}
        <div className="mt-5 space-y-4">{bookSubmissions.isLoading && <div className="py-12 text-center text-muted"><Loader2 className="mx-auto animate-spin" /></div>}{bookSubmissions.data?.map((item) => <article key={item.id} className="rounded-2xl border border-border bg-white p-5"><div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start"><div className="flex gap-4"><div className="paper-icon shrink-0"><BookOpen size={21} /></div><div><div className="flex flex-wrap items-center gap-2"><span className="font-display text-xl font-semibold text-ink">{item.title}</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${item.status === "pending" ? "bg-yellow/20 text-[#8b641c]" : item.status === "approved" ? "bg-green/10 text-green" : "bg-red-100 text-red-700"}`}>{item.status}</span></div><p className="mt-2 text-sm text-muted">{item.resourceType.replace(/_/g, " ")} · {item.form} · {item.subject}{item.year ? ` · ${item.year}` : ""}{item.publisher ? ` · ${item.publisher}` : ""}</p>{item.description && <p className="mt-3 text-sm leading-6 text-muted">{item.description}</p>}{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-green underline underline-offset-4">Open submitted source</a>}{!item.storageKey && <p className="mt-2 text-xs font-semibold text-[#8b641c]">No file attached — this submission can only be rejected or sent back for a file.</p>}{item.moderationNote && <p className="mt-3 rounded-xl bg-paper p-3 text-xs leading-5 text-muted"><span className="font-semibold text-ink">Moderator note:</span> {item.moderationNote}</p>}<p className="mt-3 text-xs text-muted">Submitted by {item.submitterLabel} · {new Date(item.createdAt).toLocaleString()}</p></div></div>{item.status === "pending" && <div className="flex shrink-0 flex-wrap gap-2">{item.storageKey && <AdminFileLink kind="resource" id={item.id} />}<Button disabled={moderateBook.isPending || !item.storageKey} onClick={() => moderateBook.mutate({ id: item.id, status: "approved", moderationNote: "Reviewed by admin" })} className="bg-green text-white hover:bg-green/90"><Check size={15} /> Approve</Button><Button disabled={moderateBook.isPending} variant="outline" onClick={() => moderateBook.mutate({ id: item.id, status: "rejected", moderationNote: "Needs rights or metadata clarification" })}><X size={15} /> Reject</Button></div>}</div></article>)}{!bookSubmissions.isLoading && bookSubmissions.data?.length === 0 && <div className="empty-state"><BookOpen size={26} className="mx-auto text-muted" /><p className="mt-3 font-semibold text-ink">No book submissions yet.</p></div>}</div>
      </section>

      <section className="mt-10"><div className="flex items-end justify-between gap-4"><div><p className="eyebrow">Community queue</p><h2 className="mt-2 font-display text-2xl font-semibold">Review submissions</h2></div></div>{moderate.error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{moderate.error.message}</p>}<div className="mt-5 space-y-4">{submissions.isLoading && <div className="py-12 text-center text-muted"><Loader2 className="mx-auto animate-spin" /></div>}{submissions.data?.map((item) => <article key={item.id} className="rounded-2xl border border-border bg-white p-5"><div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start"><div className="flex gap-4"><div className="paper-icon shrink-0"><FileText size={22} /></div><div><div className="flex flex-wrap items-center gap-2"><span className="font-display text-xl font-semibold text-ink">{item.title}</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${item.status === "pending" ? "bg-yellow/20 text-[#8b641c]" : item.status === "approved" ? "bg-green/10 text-green" : "bg-red-100 text-red-700"}`}>{item.status}</span></div><p className="mt-2 text-sm text-muted">{item.qualification} · {item.form} · {item.subject} · {item.year} · {labels[item.paperType]}</p><p className="mt-3 text-sm leading-6 text-muted">{item.note || "No moderator note provided."}</p>{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-green underline underline-offset-4">Open submitted source</a>}{!item.storageKey && <p className="mt-2 text-xs font-semibold text-[#8b641c]">No file attached — ask the learner to resubmit the file before approving.</p>}<p className="mt-3 text-xs text-muted">Submitted as {item.submitterLabel} · {new Date(item.createdAt).toLocaleString()}</p></div></div>{item.status === "pending" && <div className="flex shrink-0 flex-wrap gap-2">{item.storageKey && <AdminFileLink kind="paper" id={item.id} />}<Button disabled={moderate.isPending || !item.storageKey} onClick={() => moderate.mutate({ id: item.id, status: "approved", moderationNote: "Reviewed by admin" })} className="bg-green text-white hover:bg-green/90"><Check size={15} /> Approve</Button><Button disabled={moderate.isPending} variant="outline" onClick={() => moderate.mutate({ id: item.id, status: "rejected", moderationNote: "Needs rights or metadata clarification" })}><X size={15} /> Reject</Button></div>}</div></article>)}{!submissions.isLoading && submissions.data?.length === 0 && <div className="empty-state"><ShieldCheck size={26} className="mx-auto text-muted" /><p className="mt-3 font-semibold text-ink">The moderation queue is clear.</p></div>}</div></section>
    </main>
  </div>;
}
