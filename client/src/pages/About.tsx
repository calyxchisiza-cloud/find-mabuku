import { BookOpen, Code2, GraduationCap, Layers, LibraryBig, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useLibraryCatalog } from "@/components/library/catalog";
import { programmes } from "@/components/library/programmes";import { useSeo } from "@/lib/seo";

const pillars = [
  { icon: GraduationCap, title: "Built around Malawian courses", copy: "Books are grouped by the actual degree and diploma programmes offered at UNIMA, MUBAS, KUHeS, LUANAR, Mzuzu, MUST and the colleges, not by vague shelves." },
  { icon: LibraryBig, title: "Free to read and download", copy: "Every hosted book opens in the site reader and downloads without a limit. Past papers, textbooks, revision guides and syllabi sit together." },
  { icon: ShieldCheck, title: "Rights-reviewed, never pirated", copy: "We host only open-licensed or public-domain files, or material whose owner has given permission. Commercial textbooks are linked to the publisher instead of copied." },
  { icon: Layers, title: "Free and for-sale side by side", copy: "Some books are free, and some are sold by Malawian teachers and students. Buying happens inside the library with a wallet topped up through Airtel Money or TNM Mpamba." },
];

export default function AboutPage() {
  const { items } = useLibraryCatalog();

  useSeo({
    title: "About Find Mabuku — a free Malawi study library, who runs it and why",
    description:
      "Find Mabuku is a free study library for Malawi organised by university and college programme. Read about the system, the rights policy and the team: Calyx Chisiza and Data Factory Tech Hub.",
    canonicalPath: "/about",
  });

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container">
            <p className="eyebrow">About Find Mabuku</p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">A free library built for Malawi's learners.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
              Find Mabuku is a study library for secondary school, college and university students in Malawi. It is organised by the course you actually study, it is tested against slow connections, and it is built to keep working when a learner has very little data.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="count-chip">{items.length} catalogue entries</span>
              <span className="count-chip">{programmes.length} programmes</span>
              <span className="count-chip">Free reading and downloads</span>
            </div>
          </div>
        </section>

        <section className="container py-12">
          <div className="grid gap-4 sm:grid-cols-2">
            {pillars.map((pillar) => (
              <article key={pillar.title} className="rounded-3xl border border-border bg-white p-6 shadow-[0_14px_36px_rgba(23,32,29,.05)]">
                <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-green/10 text-green"><pillar.icon size={21} /></span>
                <h2 className="mt-4 font-display text-xl font-semibold text-ink">{pillar.title}</h2>
                <p className="mt-2 text-sm leading-7 text-muted">{pillar.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="container pb-12">
          <div className="grid gap-8 rounded-3xl bg-green px-6 py-10 text-white sm:px-10 lg:grid-cols-[1.15fr_1fr] lg:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">Why it exists</p>
              <h2 className="mt-2 font-display text-3xl font-semibold leading-tight">The right book should not depend on the right budget.</h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-white/75">
                Students across Malawi are often asked for textbooks and past papers they cannot buy, and the copies that circulate online are frequently unlicensed. Find Mabuku takes a different route: gather open-licensed and permission-cleared material, organise it by the courses students are enrolled in, and make it open instantly on a phone.
              </p>
              <p className="mt-3 max-w-xl text-sm leading-7 text-white/75">
                Where a book is commercially published, we point students to the official source. Where it is freely licensed, we host it, review the rights, and give it a proper cover so it looks like it belongs in a real library.
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-6">
              <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">What to expect</p>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-white/85">
                <li className="flex gap-3"><BookOpen size={17} className="mt-0.5 shrink-0 text-[#f4c95d]" /> Read every hosted book in the site, then download it free.</li>
                <li className="flex gap-3"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#f4c95d]" /> Nothing is hosted without a licence or the owner's permission.</li>
                <li className="flex gap-3"><GraduationCap size={17} className="mt-0.5 shrink-0 text-[#f4c95d]" /> Browse by faculty, programme, year and subject.</li>
                <li className="flex gap-3"><Code2 size={17} className="mt-0.5 shrink-0 text-[#f4c95d]" /> A public API and developer tools for schools and apps.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="container pb-16">
          <div className="max-w-2xl">
            <p className="eyebrow">The team</p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight">Who builds and runs Find Mabuku</h2>
            <p className="mt-3 text-sm leading-7 text-muted">Find Mabuku is independently built and maintained in Malawi. The platform, catalogue and design are developed by Calyx Chisiza, with development support from Data Factory Tech Hub.</p>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <article className="overflow-hidden rounded-3xl border border-border bg-white shadow-[0_14px_36px_rgba(23,32,29,.05)]">
              <div className="relative h-[320px] w-full overflow-hidden bg-[#e8ebe4]">
                <img
                  src="/team/calyx-chisiza.jpg"
                  alt="Calyx Chisiza, founder, owner and developer of Find Mabuku"
                  className="h-full w-full object-cover object-[50%_16%]"
                  loading="eager"
                  decoding="async"
                />
                <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-green backdrop-blur">Founder &amp; developer</span>
              </div>
              <div className="p-6">
                <h3 className="font-display text-xl font-semibold text-ink">Calyx Chisiza</h3>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-[.14em] text-green">Founder, owner &amp; developer</p>
                <p className="mt-3 text-sm leading-7 text-muted">
                  Calyx founded Find Mabuku and leads its product, engineering and catalogue work: the web platform, the mobile app, the programme-based organisation and the rights-review process that keeps the library legal.
                </p>
              </div>
            </article>
            <article className="flex flex-col overflow-hidden rounded-3xl border border-border bg-white shadow-[0_14px_36px_rgba(23,32,29,.05)]">
              <div className="flex h-[320px] w-full items-center justify-center bg-[#f4f0e4] px-10">
                <img
                  src="/brand/datafactory-tech-hub.png"
                  alt="Data Factory Tech Hub"
                  className="max-h-[104px] w-auto max-w-full"
                  loading="eager"
                  decoding="async"
                />
              </div>
              <div className="p-6">
                <h3 className="font-display text-xl font-semibold text-ink">Data Factory Tech Hub</h3>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-[.14em] text-green">Development contributor</p>
                <p className="mt-3 text-sm leading-7 text-muted">
                  Data Factory Tech Hub supports the development of Find Mabuku as part of the team building and improving the system behind the library.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section className="container pb-16">
          <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-border bg-white p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">Start reading</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Browse by programme, or search the whole library by title, subject or year.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/library"><Button className="bg-green text-white hover:bg-green/90">Browse the library</Button></Link>
              <Link href="/programmes"><Button variant="outline">See programmes</Button></Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
