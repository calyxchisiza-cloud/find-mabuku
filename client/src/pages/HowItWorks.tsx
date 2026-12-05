import { useState } from "react";
import { ArrowRight, BookOpen, Check, FileCheck2, Plus, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SubmitPaperModal } from "@/components/library/SubmitPaperModal";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

const steps = [
  { no: "01", title: "Browse and filter", copy: "Search the whole library or jump straight to papers, textbooks, revision guides, syllabi and other resources. Narrow by form, subject and year." },
  { no: "02", title: "Read in the site", copy: "Hosted files open in the built-in reader. Source-linked records send you to the original site when the original publisher controls access." },
  { no: "03", title: "Save and share", copy: "Sign in to save resources to your dashboard, copy a share link, or send a book to a classmate on WhatsApp." },
  { no: "04", title: "Contribute back", copy: "Add a book with your account, or submit a past paper anonymously. A moderator reviews it before it joins the public shelf." },
];

const faqs = [
  { q: "Is Find Mabuku free?", a: "Yes. Browsing, reading, saving and the AI study lab are free. A small number of ads help cover hosting costs; there are no payments." },
  { q: "Do I need an account?", a: "Only for saving resources, uploading books and tracking moderation. Reading the library never requires signing in." },
  { q: "Can I upload any past paper?", a: "No. Upload only files you own or have permission to share, or a link to an official source. Moderators reject anything that looks pirated, leaked or unverified." },
  { q: "How long does moderation take?", a: "Every upload goes into a private queue and is checked by a moderator. Your dashboard shows whether it is pending, approved or rejected, plus any moderator note." },
  { q: "Why do some records only link to another site?", a: "When a publisher or exam board controls access, we link to the original instead of hosting a copy. That respects their terms while still helping you find the material." },
  { q: "Does the AI predict real exam questions?", a: "No. The AI lab creates original practice material and pattern guides from your notes. It never claims to know unreleased questions or official marking schemes." },
];

export default function HowItWorksPage() {
  useSeo({
    title: "How Find Mabuku Works — Free Library, Rights Review & AI Policy",
    description:
      "How Malawi's free learning library works: rights-reviewed books, in-site reading, saving and sharing, contributing material, and the AI study lab policy.",
    canonicalPath: "/how-it-works",
  });
  const [showBook, setShowBook] = useState(false);
  const [showPaper, setShowPaper] = useState(false);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <span className="kicker"><ShieldCheck size={14} /> Open access, careful moderation</span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">A library you can trust, and a shelf you can grow.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Find Mabuku is a free Malawian learning library. We host only files that have passed a rights and safety review, and we keep community uploads in a private queue until a moderator approves them.</p>
          </div>
        </section>

        <section className="container py-14 sm:py-16">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <div key={step.no} className="step-card flex flex-col">
                <span className="font-display text-3xl font-semibold text-green/40">{step.no}</span>
                <h2 className="mt-8 font-display text-xl font-semibold text-ink">{step.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{step.copy}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="rights" className="scroll-mt-24 border-y border-border bg-[#f2f3ec] py-16">
          <div className="container grid gap-10 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="eyebrow">Rights & licensing</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Only what we are allowed to share.</h2>
              <p className="mt-4 text-sm leading-7 text-muted">A resource becomes public only when it is published, has an approved file, and is marked with one of three rights statuses:</p>
              <div className="mt-6 space-y-3">
                {[
                  { title: "Permission cleared", copy: "The rights holder gave permission, including openly licensed educational material with attribution." },
                  { title: "Uploader-owned", copy: "The person who uploaded the file created it or owns the rights." },
                  { title: "Public domain", copy: "The work is free of copyright restrictions." },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3 rounded-xl border border-border bg-white p-4">
                    <Check size={18} className="mt-0.5 shrink-0 text-green" />
                    <div><p className="font-semibold text-ink">{item.title}</p><p className="mt-1 text-sm leading-6 text-muted">{item.copy}</p></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-white p-6">
              <div className="flex items-center gap-3"><span className="paper-icon"><FileCheck2 size={20} /></span><h3 className="font-display text-xl font-semibold text-ink">What moderators check</h3></div>
              <ul className="mt-5 space-y-3 text-sm leading-6 text-muted">
                {["Where the file came from and who owns it", "The uploader's rights confirmation", "File safety, format and readability", "Accurate title, subject, form, year and publisher", "Whether the same item is already in the library", "That the description does not overstate the material"].map((line) => (
                  <li key={line} className="flex gap-3"><Check size={16} className="mt-0.5 shrink-0 text-green" /> {line}</li>
                ))}
              </ul>
              <p className="mt-5 rounded-xl bg-paper p-4 text-xs leading-5 text-muted">We do not host leaked, pirated or scraped papers. If you are a rights holder and believe an item should be reviewed, contact the site moderator and it will be checked promptly.</p>
            </div>
          </div>
        </section>

        <section className="container py-16">
          <div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
            <div>
              <p className="eyebrow">AI study lab policy</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Useful, honest, and never a shortcut.</h2>
              <p className="mt-4 text-sm leading-7 text-muted">The AI lab is a study coach. It creates original questions, explains answers and suggests topics to practise. It does not leak exams, reproduce copyrighted paper text, or promise a pass.</p>
              <Button asChild variant="outline" className="mt-5"><Link href="/ai-lab"><Sparkles size={16} /> Open AI study lab <ArrowRight size={15} /></Link></Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { title: "Original practice", copy: "Questions are generated for your form and subject — not copied from a paper." },
                { title: "Clear limits", copy: "Answers are study aids. Check them against your textbook and teacher guidance." },
                { title: "Private inputs", copy: "Your notes and scans are used for the request; results are logged for quality and abuse checks." },
                { title: "No certainty claims", copy: "Pattern guides talk about areas to practise, never what will appear in an exam." },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-border bg-white p-5">
                  <p className="font-display text-lg font-semibold text-ink">{item.title}</p>
                  <p className="mt-2 text-sm leading-6 text-muted">{item.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="share" className="scroll-mt-24 border-y border-border bg-[#f2f3ec] py-16">
          <div className="container">
            <div className="max-w-2xl">
              <p className="eyebrow">Contribute</p>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Grow the shelf for everyone.</h2>
              <p className="mt-4 text-sm leading-7 text-muted">Add a rights-cleared book with your account, or submit a past paper anonymously. Approved items appear in the public library; everything else stays private with a moderation note.</p>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-white p-6">
                <span className="paper-icon"><BookOpen size={20} /></span>
                <h3 className="mt-4 font-display text-xl font-semibold text-ink">Add a book or guide</h3>
                <p className="mt-2 text-sm leading-6 text-muted">Best for textbooks, workbooks, revision guides and syllabi. Requires a free account so you can track the review.</p>
                <Button className="mt-5 bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
              </div>
              <div className="rounded-2xl border border-border bg-white p-6">
                <span className="paper-icon"><Upload size={20} /></span>
                <h3 className="mt-4 font-display text-xl font-semibold text-ink">Submit a past paper</h3>
                <p className="mt-2 text-sm leading-6 text-muted">Anonymous submissions are welcome. Add a file or the official source link so a moderator can verify it.</p>
                <Button variant="outline" className="mt-5" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="container scroll-mt-24 py-16">
          <p className="eyebrow">Common questions</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">What learners ask us.</h2>
          <div className="mt-8 grid gap-3 lg:grid-cols-2">
            {faqs.map((item) => (
              <details key={item.q} className="faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
      {showPaper && <SubmitPaperModal onClose={() => setShowPaper(false)} />}
    </div>
  );
}
