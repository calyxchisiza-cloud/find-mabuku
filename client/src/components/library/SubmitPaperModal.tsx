import { useRef, useState } from "react";
import { Check, Loader2, Send, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ModalShell } from "./ModalShell";

const forms = ["Form 1", "Form 2", "Form 3", "Form 4"];
const MAX_BYTES = 30 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function SubmitPaperModal({ onClose }: { onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title: "", qualification: "Secondary school", level: "Form 2", subject: "", year: "2024", paperType: "question_paper", sourceUrl: "", note: "", rightsConfirmed: false });
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [success, setSuccess] = useState("");
  const submit = trpc.papers.submit.useMutation({ onSuccess: (result) => setSuccess(result.message) });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (file && file.size > MAX_BYTES) {
      setFileError("Files must be 30 MB or smaller. Compress the PDF and try again.");
      return;
    }
    let fileBase64: string | undefined;
    let mimeType: string | undefined;
    if (file) {
      const dataUrl = await readFileAsDataUrl(file);
      fileBase64 = dataUrl.split(",")[1];
      mimeType = file.type;
    }
    await submit.mutateAsync({ title: form.title, qualification: form.qualification, form: form.level, subject: form.subject, year: Number(form.year), paperType: form.paperType as "question_paper", sourceUrl: form.sourceUrl, note: form.note, rightsConfirmed: form.rightsConfirmed, fileName: file?.name, mimeType, fileBase64 });
  };

  if (success) {
    return (
      <ModalShell onClose={onClose} maxWidth="max-w-lg">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><Check size={28} /></div>
        <h2 className="mt-5 text-center font-display text-2xl font-semibold text-ink">Submission received</h2>
        <p className="mt-3 text-center text-sm leading-6 text-muted">{success} It stays private until a moderator checks the file, source and sharing rights.</p>
        <Button className="mt-6 w-full bg-ink text-white" onClick={onClose}>Done</Button>
      </ModalShell>
    );
  }

  return (
    <ModalShell onClose={onClose} labelledBy="submit-paper-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Share with the community</p>
          <h2 id="submit-paper-title" className="mt-2 font-display text-2xl font-semibold text-ink">Submit a past paper</h2>
          <p className="mt-2 text-sm leading-6 text-muted">You can stay anonymous. Every upload goes to a private moderation queue first.</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close upload form"><X size={18} /></Button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Paper title<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. JCE Mathematics Paper 1" /></label>
          <label className="field-label">Subject<input required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} placeholder="Mathematics" /></label>
          <label className="field-label">Sector / curriculum<select value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })}><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
          <label className="field-label">Form<select value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value })}>{forms.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="field-label">Year<input required type="number" min="1950" max="2100" value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })} /></label>
          <label className="field-label">Paper type<select value={form.paperType} onChange={(event) => setForm({ ...form, paperType: event.target.value })}><option value="question_paper">Question paper</option><option value="answer_key">Answer key</option><option value="marking_scheme">Marking scheme</option><option value="mock_paper">Mock paper</option><option value="study_notes">Study notes</option></select></label>
        </div>
        <label className="field-label">Original source link <span className="font-normal text-muted">(optional)</span><input type="url" value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} placeholder="https://..." /></label>
        <label className="field-label">File <span className="font-normal text-muted">(PDF, JPG or PNG, max 30 MB)</span>
          <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => { setFileError(""); setFileName(event.target.files?.[0]?.name ?? ""); }} className="file-input" />
          {fileName && <span className="text-xs text-green">{fileName}</span>}
          {fileError && <span className="text-xs font-semibold text-red-600">{fileError}</span>}
        </label>
        <label className="field-label">Note for the moderator<textarea value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Where did this paper come from? Is it your own scan or licensed?" rows={3} /></label>
        <label className="flex items-start gap-3 rounded-xl border border-border bg-paper p-3 text-sm leading-6 text-muted">
          <input type="checkbox" required checked={form.rightsConfirmed} onChange={(event) => setForm({ ...form, rightsConfirmed: event.target.checked })} className="mt-1 accent-green" />
          I confirm I have permission to share this file, or I am submitting a link to the original source for moderator review.
        </label>
        {submit.error && <p className="text-sm font-semibold text-red-600">{submit.error.message}</p>}
        <Button type="submit" disabled={submit.isPending} className="w-full bg-green text-white hover:bg-green/90">{submit.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Send to moderation</Button>
        <p className="flex items-center gap-2 text-xs text-muted"><ShieldCheck size={14} /> Moderators check provenance, file safety and rights before anything is published.</p>
      </form>
    </ModalShell>
  );
}
