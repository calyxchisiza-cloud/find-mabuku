import { useState } from "react";
import { Bell, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

const levels = [
  { id: "secondary", label: "Secondary" },
  { id: "tertiary", label: "University / college" },
  { id: "all", label: "Everything" },
] as const;

export function NewsSignup() {
  const [email, setEmail] = useState("");
  const [level, setLevel] = useState<(typeof levels)[number]["id"]>("secondary");
  const [focus, setFocus] = useState("");
  const [done, setDone] = useState(false);
  const subscribe = trpc.news.subscribe.useMutation({
    onSuccess: () => setDone(true),
  });

  return (
    <section className="container pb-16 sm:pb-20">
      <div className="overflow-hidden rounded-3xl border border-border bg-white">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-green/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.16em] text-green"><Bell size={12} /> Library alerts</span>
            <h2 className="mt-4 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">New books in your inbox.</h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-muted">Tell us what you study and we email you when a matching textbook or past paper is added. Choose secondary or university, and the form or programme you are in. No more checking the shelf every day.</p>
          </div>

          {done ? (
            <div className="rounded-2xl bg-green/5 p-6 text-center">
              <CheckCircle2 size={26} className="mx-auto text-green" />
              <p className="mt-3 font-semibold text-ink">You're on the list.</p>
              <p className="mt-1 text-sm leading-6 text-muted">We'll email <strong className="text-ink">{email}</strong> when matching material is published. You can switch alerts off any time from your dashboard.</p>
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const trimmed = focus.trim();
                subscribe.mutate({
                  email: email.trim(),
                  level,
                  form: level === "secondary" && trimmed ? trimmed : undefined,
                  program: level === "tertiary" && trimmed ? trimmed : undefined,
                });
              }}
            >
              <label className="field-label">
                Email address
                <div className="relative">
                  <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="!pl-9" maxLength={320} />
                </div>
              </label>
              <div>
                <span className="field-label">I am studying</span>
                <div className="mt-1 grid grid-cols-3 gap-1.5 rounded-xl bg-cream p-1">
                  {levels.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => { setLevel(option.id); setFocus(""); }}
                      className={`rounded-lg px-2 py-2 text-[11px] font-bold transition ${level === option.id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="field-label">
                {level === "secondary" ? "Form" : level === "tertiary" ? "Programme" : "Form or programme"} <span className="font-normal text-muted">(optional)</span>
                <input
                  value={focus}
                  onChange={(event) => setFocus(event.target.value)}
                  placeholder={level === "secondary" ? "e.g. Form 4" : level === "tertiary" ? "e.g. BSc Education Year 1" : "e.g. Form 3 or Diploma Year 2"}
                  maxLength={level === "tertiary" ? 120 : 64}
                />
              </label>
              {subscribe.error && <p role="alert" className="text-xs font-semibold text-red-600">{subscribe.error.message}</p>}
              <Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90" disabled={subscribe.isPending}>
                {subscribe.isPending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Email me new material
              </Button>
              <p className="text-[11px] leading-5 text-muted">We only send library updates. Unsubscribe in one click, and see our <a href="/privacy" className="font-semibold text-green underline underline-offset-2">privacy policy</a>.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
