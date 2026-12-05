import { ArrowRight, BookOpen, BrainCircuit, LockKeyhole, ScanLine, Sparkles } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { AiStudyLab } from "@/components/library/AiStudyLab";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

export default function AiLabPage() {
  useSeo({
    title: "AI Study Lab — Practice Questions from Your Books | Find Mabuku",
    description:
      "Turn the Malawi textbooks you read into original practice questions, quizzes and study plans. Free AI study aids for Form 1–4 — not leaked exam papers or mark schemes.",
    canonicalPath: "/ai-lab",
  });
  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <span className="kicker"><BrainCircuit size={14} /> AI study lab</span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">Practise with a coach, not a cheat sheet.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Use AI to turn the books you read into original practice. Every tool is a study aid — never leaked exam questions, official marking schemes or guaranteed predictions.</p>
          </div>
        </section>

        <section className="container py-12 sm:py-16">
          <div className="rounded-3xl border border-border bg-[#eaf1e8] p-6 sm:p-10">
            <AiStudyLab />
          </div>
        </section>

        <section className="container pb-20">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { icon: Sparkles, title: "From reading to recall", copy: "Turn a chapter into five original questions with answers and explanations." },
              { icon: ScanLine, title: "Make a scan searchable", copy: "Upload a photo of a paper page to identify topics and practise similar questions." },
              { icon: LockKeyhole, title: "Honest by design", copy: "Outputs state their limits. Use them alongside your textbook and teacher feedback." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl border border-border bg-white p-5">
                  <span className="paper-icon"><Icon size={19} /></span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{item.copy}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-white p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="paper-icon"><BookOpen size={20} /></span>
              <div>
                <p className="font-display text-lg font-semibold text-ink">Practise against real material.</p>
                <p className="text-sm text-muted">Open a textbook or past paper, then come back with a focus topic.</p>
              </div>
            </div>
            <Button asChild className="bg-ink text-white hover:bg-ink/90"><Link href="/library">Browse library <ArrowRight size={15} /></Link></Button>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
