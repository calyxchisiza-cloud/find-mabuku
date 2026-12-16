import { useState } from "react";
import { Eye, ExternalLink, Loader2, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ModalShell } from "@/components/library/ModalShell";
import { PaperItem, ResourceItem, Row, paperTypeLabels, rightsOptions, statusOptions } from "@/components/admin/adminFormat";

export function StagingPreview({ id }: { id: number }) {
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

export function AdminFileLink({ kind, id }: { kind: "paper" | "resource"; id: number }) {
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

export function EditModal({ row, onClose }: { row: Row; onClose: () => void }) {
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
