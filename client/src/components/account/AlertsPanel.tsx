import { useEffect, useState } from "react";
import { Bell, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

const levelOptions = [
  { id: "all", label: "All levels", hint: "Every new book and paper" },
  { id: "secondary", label: "Secondary school", hint: "Form 1–4, JCE and MSCE material" },
  { id: "tertiary", label: "University / college", hint: "Year 1–4 and diploma material" },
] as const;

type Level = (typeof levelOptions)[number]["id"];

export function AlertsPanel({ email }: { email?: string | null }) {
  const utils = trpc.useUtils();
  const mine = trpc.news.mine.useQuery();
  const [level, setLevel] = useState<Level>("all");
  const [form, setForm] = useState("");
  const [program, setProgram] = useState("");
  const [subjects, setSubjects] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!mine.data || loaded) return;
    setLevel((mine.data.level as Level) ?? "all");
    setForm(mine.data.form ?? "");
    setProgram(mine.data.program ?? "");
    setSubjects((mine.data.subjects ?? []).join(", "));
    setLoaded(true);
  }, [mine.data, loaded]);

  const save = trpc.news.save.useMutation({
    onSuccess: () => {
      toast.success("Alert preferences saved.");
      setLoaded(false);
      void mine.refetch();
    },
    onError: (error) => toast.error(error.message),
  });
  const stop = trpc.news.unsubscribe.useMutation({
    onSuccess: () => {
      toast.success("Library alerts turned off.");
      setLoaded(false);
      void mine.refetch();
    },
    onError: (error) => toast.error(error.message),
  });

  if (!email) {
    return (
      <div className="app-panel text-center">
        <Mail size={26} className="mx-auto text-muted" />
        <p className="mt-3 font-semibold text-ink">Add an email to your account first.</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Alerts are sent by email, so this account needs an email address.</p>
      </div>
    );
  }

  const active = Boolean(mine.data?.active);

  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
      <section className="app-panel">
        <div className="flex items-start gap-3">
          <span className="app-kpi-icon shrink-0"><Bell size={18} /></span>
          <div>
            <p className="font-display text-lg font-semibold text-ink">Library alerts</p>
            <p className="mt-1 text-xs leading-5 text-muted">Get an email when a new book or past paper is added in your area. We send to <strong className="text-ink">{email}</strong>.</p>
          </div>
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({
              level,
              form: form.trim() || undefined,
              program: program.trim() || undefined,
              subjects: subjects.split(",").map((entry) => entry.trim()).filter(Boolean).slice(0, 12),
            });
          }}
        >
          <div>
            <span className="field-label">What should we send?</span>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {levelOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setLevel(option.id)}
                  className={`rounded-xl border p-3 text-left transition ${level === option.id ? "border-green bg-green/5" : "border-border bg-white hover:border-green/40"}`}
                >
                  <span className="block text-sm font-semibold text-ink">{option.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted">{option.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">
              Form or class <span className="font-normal text-muted">(optional)</span>
              <input value={form} onChange={(event) => setForm(event.target.value)} placeholder="e.g. Form 3" maxLength={64} />
            </label>
            <label className="field-label">
              Programme <span className="font-normal text-muted">(optional)</span>
              <input value={program} onChange={(event) => setProgram(event.target.value)} placeholder="e.g. BSc Education Year 1" maxLength={120} />
            </label>
          </div>

          <label className="field-label">
            Subjects <span className="font-normal text-muted">(optional, comma separated)</span>
            <input value={subjects} onChange={(event) => setSubjects(event.target.value)} placeholder="Mathematics, Biology, English" />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="bg-green text-white hover:bg-green/90" disabled={save.isPending}>
              {save.isPending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {active ? "Update alerts" : "Turn on alerts"}
            </Button>
            {active && (
              <Button type="button" variant="outline" onClick={() => stop.mutate()} disabled={stop.isPending}>
                {stop.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Turn off
              </Button>
            )}
          </div>
          <p className="text-[11px] leading-5 text-muted">We never sell your email. Alerts are separate from marketing and you can switch them off at any time.</p>
        </form>
      </section>

      <section className="app-panel">
        <p className="app-panel-title">Your alert settings</p>
        {mine.isLoading ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" /> Loading…</p>
        ) : active ? (
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex items-center gap-2 font-semibold text-green"><CheckCircle2 size={15} /> Alerts are on</p>
            <p className="text-muted">Level: <strong className="text-ink">{levelOptions.find((option) => option.id === (mine.data?.level ?? "all"))?.label ?? "All levels"}</strong></p>
            {mine.data?.form && <p className="text-muted">Form: <strong className="text-ink">{mine.data.form}</strong></p>}
            {mine.data?.program && <p className="text-muted">Programme: <strong className="text-ink">{mine.data.program}</strong></p>}
            <p className="text-muted">Subjects: <strong className="text-ink">{mine.data?.subjects?.length ? mine.data.subjects.join(", ") : "Every subject"}</strong></p>
            <p className="mt-3 rounded-xl bg-paper p-3 text-[11px] leading-5 text-muted">Emails are queued when material is published. The admin sends the queue from the admin console — delivery uses the free Resend plan once its key is configured.</p>
          </div>
        ) : (
          <div className="mt-3 space-y-2 text-sm text-muted">
            <p className="font-semibold text-ink">Alerts are off.</p>
            <p className="leading-6">Turn them on to hear about new textbooks and past papers that match your level and subjects.</p>
          </div>
        )}
      </section>
    </div>
  );
}
