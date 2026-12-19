import { useRef, useState } from "react";
import { BookOpen, Check, Loader2, Send, Upload, X } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { resourceTypeLabels } from "./catalog";
import { BookCatalogFields, catalogPlacement, type CatalogFieldsValue } from "./BookCatalogFields";
import { ModalShell } from "./ModalShell";

const MAX_BYTES = 30 * 1024 * 1024;
const emptyCatalog: CatalogFieldsValue = {
  level: "secondary",
  form: "Form 1",
  programme: "computer-science",
  subject: "",
  year: "2024",
};
const emptyForm = {
  title: "",
  resourceType: "textbook",
  curriculum: "Malawi curriculum",
  publisher: "",
  description: "",
  sourceUrl: "",
  listingMode: "free" as "free" | "sale",
  priceMwk: "1500",
  rightsConfirmed: false,
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function SubmitBookModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(emptyForm);
  const [catalog, setCatalog] = useState(emptyCatalog);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [success, setSuccess] = useState("");
  const submit = trpc.submissions.createBook.useMutation({ onSuccess: (result) => setSuccess(result.message) });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (file && file.size > MAX_BYTES) {
      setFileError("Files must be 30 MB or smaller. Compress the PDF and try again.");
      return;
    }
    if (file && !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
      setFileError("Use a PDF, JPG or PNG file.");
      return;
    }
    if (form.listingMode === "sale" && (!file || file.type !== "application/pdf")) {
      setFileError("A book for sale needs a PDF file.");
      return;
    }
    const placement = catalogPlacement(catalog);
    if (!Number.isFinite(placement.year) || placement.year < 1900) {
      setFileError("Add the year this book is for.");
      return;
    }
    let fileBase64: string | undefined;
    let mimeType: "application/pdf" | "image/jpeg" | "image/png" | undefined;
    if (file) {
      const dataUrl = await readFileAsDataUrl(file);
      fileBase64 = dataUrl.split(",")[1];
      mimeType = file.type as typeof mimeType;
    }
    await submit.mutateAsync({
      title: form.title,
      resourceType: form.resourceType as "textbook" | "workbook" | "revision_guide" | "teacher_guide" | "dictionary" | "syllabus" | "course_material" | "other",
      curriculum: form.curriculum,
      qualification: placement.qualification,
      form: placement.form,
      subject: placement.subject,
      publisher: form.publisher || undefined,
      year: placement.year,
      description: form.description || undefined,
      sourceUrl: form.sourceUrl,
      listingMode: form.listingMode,
      priceMwk: form.listingMode === "sale" ? Number(form.priceMwk) : undefined,
      rightsConfirmed: form.rightsConfirmed,
      fileName: file?.name,
      mimeType,
      fileBase64,
    });
  };

  if (!user) {
    return (
      <ModalShell onClose={onClose} labelledBy="submit-book-title" maxWidth="max-w-md">
        <div className="flex justify-end"><Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close"><X size={18} /></Button></div>
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><Upload size={26} /></div>
        <h2 id="submit-book-title" className="mt-5 text-center font-display text-2xl font-semibold text-ink">Sign in to add a book</h2>
        <p className="mt-3 text-center text-sm leading-6 text-muted">Browsing and reading stay open to everyone. An account is only needed to upload material, track moderation and save resources.</p>
        <Button className="mt-6 w-full bg-green text-white hover:bg-green/90" onClick={() => setLocation(`/signin?returnTo=${encodeURIComponent("/library")}`)}>Sign in to continue</Button>
        <p className="mt-3 text-center text-xs text-muted">Accounts are free and take less than a minute.</p>
      </ModalShell>
    );
  }

  if (success) {
    return (
      <ModalShell onClose={onClose} maxWidth="max-w-lg">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><Check size={28} /></div>
        <h2 className="mt-5 text-center font-display text-2xl font-semibold text-ink">Book received</h2>
        <p className="mt-3 text-center text-sm leading-6 text-muted">{success} A moderator will check the file, source and sharing rights before it appears in the library. Follow its status in your dashboard.</p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Button asChild className="bg-ink text-white"><a href="/dashboard">View my uploads</a></Button>
          <Button variant="outline" onClick={onClose}>Add another</Button>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell onClose={onClose} labelledBy="submit-book-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Contribute to the library</p>
          <h2 id="submit-book-title" className="mt-2 font-display text-2xl font-semibold text-ink">Add a book or guide</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Choose secondary school or university first, then fill in the class or programme details. Everything goes to a private moderation queue first.</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close upload form"><X size={18} /></Button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <label className="field-label">Title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Siyavula Mathematics" /></label>
        <BookCatalogFields value={catalog} onChange={setCatalog} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Resource type<select value={form.resourceType} onChange={(event) => setForm({ ...form, resourceType: event.target.value })}>{Object.entries(resourceTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="field-label">Curriculum<input value={form.curriculum} onChange={(event) => setForm({ ...form, curriculum: event.target.value })} placeholder="Malawi curriculum" /></label>
          <label className="field-label">Publisher <span className="font-normal text-muted">(optional)</span><input value={form.publisher} onChange={(event) => setForm({ ...form, publisher: event.target.value })} placeholder="Publisher or author" /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">How should this book be listed?
            <select value={form.listingMode} onChange={(event) => setForm({ ...form, listingMode: event.target.value as "free" | "sale" })}>
              <option value="free">Free to read</option>
              <option value="sale">For sale</option>
            </select>
          </label>
          {form.listingMode === "sale" && (
            <label className="field-label">Price (MK)<input required type="number" min="500" max="200000" value={form.priceMwk} onChange={(event) => setForm({ ...form, priceMwk: event.target.value })} /></label>
          )}
        </div>
        <label className="field-label">Description <span className="font-normal text-muted">(optional)</span><textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What does this book cover?" /></label>
        <label className="field-label">Source link <span className="font-normal text-muted">(optional if you upload a file)</span><input type="url" value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} placeholder="https://..." /></label>
        <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span>
          <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => { setFileError(""); setFileName(event.target.files?.[0]?.name ?? ""); }} className="file-input" />
          {fileName && <span className="text-xs text-green">{fileName}</span>}
          {fileError && <span className="text-xs font-semibold text-red-600">{fileError}</span>}
        </label>
        <label className="flex items-start gap-3 rounded-xl border border-border bg-paper p-3 text-sm leading-6 text-muted">
          <input type="checkbox" required checked={form.rightsConfirmed} onChange={(event) => setForm({ ...form, rightsConfirmed: event.target.checked })} className="mt-1 accent-green" />
          I confirm I own this material or have permission to share it, and that it does not break copyright.
        </label>
        {submit.error && <p className="text-sm font-semibold text-red-600">{submit.error.message}</p>}
        <Button type="submit" disabled={submit.isPending} className="w-full bg-green text-white hover:bg-green/90">
          {submit.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send to moderation
        </Button>
        <p className="flex items-center gap-2 text-xs text-muted"><BookOpen size={14} /> Approved free books appear in the public library under your name, filed by class or programme. Books for sale go live in the shop after moderation.</p>
      </form>
    </ModalShell>
  );
}
