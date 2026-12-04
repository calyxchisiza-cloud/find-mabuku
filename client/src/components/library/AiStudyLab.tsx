import { useState } from "react";
import { BookmarkPlus, BrainCircuit, CheckCircle2, FileImage, Loader2, LockKeyhole, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

const forms = ["Form 1", "Form 2", "Form 3", "Form 4"] as const;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function AiStudyLab() {
  const [mode, setMode] = useState<"pack" | "predict" | "scan">("pack");
  const [qualification, setQualification] = useState("Secondary school");
  const [form, setForm] = useState("Form 2");
  const [subject, setSubject] = useState("Mathematics");
  const [topic, setTopic] = useState("");
  const [evidence, setEvidence] = useState("");
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [saved, setSaved] = useState(false);
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const studyPack = trpc.ai.studyPack.useMutation({ onSuccess: setResult });
  const predict = trpc.ai.predictQuestions.useMutation({ onSuccess: setResult });
  const scan = trpc.ai.scanPaper.useMutation({ onSuccess: setResult });
  const saveWork = trpc.aiWork.save.useMutation({
    onSuccess: () => {
      setSaved(true);
      toast.success("Saved to your dashboard");
      void utils.aiWork.list.invalidate();
      void utils.dashboard.summary.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const busy = studyPack.isPending || predict.isPending || scan.isPending;

  const run = async () => {
    setResult(null);
    setSaved(false);
    try {
      if (mode === "pack") await studyPack.mutateAsync({ qualification, form, subject, topic: topic || undefined, questionCount: 5 });
      if (mode === "predict") await predict.mutateAsync({ qualification, form, subject, evidence });
      if (mode === "scan" && scanFile) {
        const imageDataUrl = await readFileAsDataUrl(scanFile);
        await scan.mutateAsync({ qualification, form, subject, imageDataUrl });
      }
    } catch {
      // The mutation error state renders the message below.
    }
  };

  const saveToDashboard = () => {
    if (!result) return;
    if (!user) {
      navigate(`/signin?returnTo=${encodeURIComponent("/ai-lab")}`);
      return;
    }
    const kind = mode === "pack" ? "study_pack" as const : mode === "predict" ? "predict_questions" as const : "scan_paper" as const;
    const title = mode === "pack" ? `${subject} practice pack${topic ? ` — ${topic}` : ""}` : mode === "predict" ? `${subject} pattern guide` : `${subject} paper scan`;
    saveWork.mutate({ kind, title, qualification, form, subject, payload: result });
  };

  const error = studyPack.error ?? predict.error ?? scan.error;
  const errorMessage = error?.message.includes("not configured")
    ? "The AI study lab isn't switched on yet. Please try again later."
    : error?.message;

  return (
    <div className="grid gap-10 lg:grid-cols-[.7fr_1.3fr] lg:items-start">
      <div>
        <p className="eyebrow">AI study lab</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Study smarter, not noisier.</h2>
        <p className="mt-5 max-w-md text-sm leading-7 text-muted">Generate original practice questions, turn your own topic notes into a revision plan, or scan a paper image for readable text and study prompts.</p>
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-green/15 bg-white/70 p-4 text-xs leading-5 text-muted">
          <LockKeyhole size={16} className="mt-0.5 shrink-0 text-green" />
          AI outputs are study aids. They are not leaked exam predictions, official marking schemes or guaranteed questions.
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white p-5 shadow-[0_14px_35px_rgba(23,32,29,.06)] sm:p-7">
        <div className="flex flex-wrap gap-2 border-b border-border pb-4">
          {[{ id: "pack" as const, label: "Practice pack", icon: BrainCircuit }, { id: "predict" as const, label: "Pattern guide", icon: Sparkles }, { id: "scan" as const, label: "Scan a paper", icon: FileImage }].map((item) => {
            const Icon = item.icon;
            return <button key={item.id} onClick={() => { setMode(item.id); setResult(null); setSaved(false); }} className={`ai-tab ${mode === item.id ? "active" : ""}`}><Icon size={15} />{item.label}</button>;
          })}
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="field-label">Sector / curriculum<select value={qualification} onChange={(event) => setQualification(event.target.value)}><option>Primary school</option><option>Secondary school</option><option>Tertiary education</option><option>TVET</option><option>Teacher education</option><option>Cambridge</option><option>Other</option></select></label>
          <label className="field-label">Form / level<select value={form} onChange={(event) => setForm(event.target.value)}>{[...forms, "College", "Certificate", "Diploma"].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="field-label">Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} /></label>
        </div>
        {mode === "pack" && <label className="field-label mt-4">Focus topic <span className="font-normal text-muted">(optional)</span><input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="e.g. linear equations" /></label>}
        {mode === "predict" && <label className="field-label mt-4">Your topic evidence<textarea required minLength={30} value={evidence} onChange={(event) => setEvidence(event.target.value)} placeholder="Paste your own notes or observations from learning materials. The AI will suggest areas to practise, not claim certainty." rows={5} /></label>}
        {mode === "scan" && <label className="field-label mt-4">Paper image<input type="file" accept="image/jpeg,image/png" onChange={(event) => setScanFile(event.target.files?.[0] ?? null)} className="file-input" />{scanFile && <span className="text-xs text-green">{scanFile.name}</span>}</label>}
        <Button onClick={run} disabled={busy || (mode === "scan" && !scanFile) || (mode === "predict" && evidence.length < 30)} className="mt-5 bg-ink text-white hover:bg-ink/90">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy ? "Working..." : mode === "pack" ? "Create practice pack" : mode === "predict" ? "Build pattern guide" : "Scan and explain"}
        </Button>
        {errorMessage && <p className="mt-4 text-sm font-semibold text-red-600">{errorMessage}</p>}

        {result && mode === "pack" && <div className="ai-result mt-6"><p className="eyebrow">Focus areas</p><div className="mt-3 flex flex-wrap gap-2">{(result as { focusAreas: string[] }).focusAreas.map((item) => <span key={item} className="rounded-full bg-green/10 px-3 py-1 text-xs font-semibold text-green">{item}</span>)}</div><div className="mt-5 space-y-3">{(result as { questions: Array<{ question: string; answer: string; explanation: string; difficulty: string }> }).questions.map((item, index) => <div key={index} className="rounded-xl border border-border bg-white p-4"><div className="flex items-start justify-between gap-4"><p className="font-semibold text-ink">{index + 1}. {item.question}</p><span className="text-[10px] font-bold uppercase tracking-wider text-muted">{item.difficulty}</span></div><p className="mt-3 text-sm font-semibold text-green">Answer: {item.answer}</p><p className="mt-1 text-sm leading-6 text-muted">{item.explanation}</p></div>)}</div></div>}
        {result && mode === "predict" && <div className="ai-result mt-6"><p className="eyebrow">Areas to practise</p><div className="mt-4 space-y-3">{(result as { topics: Array<{ topic: string; whyItMatters: string; practiceQuestion: string }> }).topics.map((item) => <div key={item.topic} className="rounded-xl border border-border bg-white p-4"><p className="font-semibold text-ink">{item.topic}</p><p className="mt-1 text-sm leading-6 text-muted">{item.whyItMatters}</p><p className="mt-2 text-sm font-semibold text-green">Try: {item.practiceQuestion}</p></div>)}</div></div>}
        {result && mode === "scan" && <div className="ai-result mt-6"><p className="eyebrow">Scan summary</p><p className="mt-2 text-sm leading-6 text-muted">{(result as { summary: string }).summary}</p><p className="mt-4 text-sm font-semibold text-ink">Detected topics</p><p className="mt-2 text-sm text-muted">{(result as { detectedTopics: string[] }).detectedTopics.join(" · ")}</p><p className="mt-4 text-xs leading-5 text-muted">{(result as { confidenceNote: string }).confidenceNote}</p></div>}

        {result && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-green/15 bg-[#f3f7f0] p-3 sm:flex-row sm:items-center">
            <p className="text-xs leading-5 text-muted">{saved ? "Saved — open your dashboard to revise it any time." : user ? "Keep this study work in your dashboard so you can revise from it later." : "Sign in to keep this study work in your dashboard."}</p>
            <Button size="sm" onClick={saveToDashboard} disabled={saveWork.isPending || saved} className="shrink-0 bg-green text-white hover:bg-green/90">
              {saveWork.isPending ? <Loader2 size={15} className="animate-spin" /> : saved ? <CheckCircle2 size={15} /> : <BookmarkPlus size={15} />} {saved ? "Saved" : "Save to dashboard"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
