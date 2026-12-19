import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Bookmark, BookmarkCheck, BookOpen, BrainCircuit, Check, Code2, Download, Eye, Plus, Search, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { CoverImage } from "@/components/library/CoverImage";
import { coverTone, formMatches, formSections, initials, publisherCardHref, rankPublishers, useLibraryCatalog, type LibraryItem } from "@/components/library/catalog";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";
import { faculties } from "@/components/library/programmes";
import { ShareDialog } from "@/components/library/ShareDialog";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SubmitPaperModal } from "@/components/library/SubmitPaperModal";
import { useBookActions } from "@/components/library/useBookActions";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { NewsSignup } from "@/components/site/NewsSignup";
import { RatingShowcase } from "@/components/site/RatingShowcase";
import { SupportCoffee } from "@/components/site/SupportCoffee";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";

function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

function FloatCover({ item, className }: { item: LibraryItem; className: string }) {
  const [, navigate] = useLocation();
  return (
    <button type="button" onClick={() => navigate(`/library?q=${encodeURIComponent(item.title)}`)} className={`float-cover ${coverTone(item)} ${className}`} aria-label={`Find ${item.title}`}>
      <span className="float-cover-face">
        <span className="text-[9px] font-bold uppercase tracking-[.2em] text-white/60">{item.form}</span>
        <span className="float-cover-title">{item.title}</span>
        <span className="float-cover-meta">{item.subject}</span>
      </span>
      <CoverImage item={item} />
    </button>
  );
}

function ShelfCard({ item, saved, onOpen, onToggleSave }: { item: LibraryItem; saved?: boolean; onOpen: (item: LibraryItem) => void; onToggleSave: (item: LibraryItem) => void }) {
  return (
    <article className="shelf-card">
      <button type="button" onClick={() => onOpen(item)} className={`shelf-cover ${coverTone(item)}`} aria-label={`Open ${item.title}`}>
        <span className="float-monogram" aria-hidden="true">{initials(item.title)}</span>
        <span className="relative z-10 flex h-full flex-col justify-between">
          <span className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-[.18em] text-white/60">
            <span className="whitespace-nowrap">{item.form}</span>
            <span className="hidden whitespace-nowrap sm:inline">{item.qualification ?? item.kindLabel}</span>
          </span>
          <span>
            <span className="shelf-cover-title">{item.title}</span>
            <span className="shelf-cover-meta">{item.subject} · {item.form}</span>
          </span>
        </span>
        <CoverImage item={item} />
      </button>
      <div className="shelf-body">
        <h3 className="shelf-name">{item.title}</h3>
        <p className="shelf-meta">{item.kindLabel} · {item.subject}</p>
        {item.publisher && <p className="shelf-meta">Published by {item.publisher}</p>}
        <p className="shelf-stats">
          <span className="inline-flex items-center gap-1" title={`${item.viewCount} views`}><Eye size={11} /> {compact(item.viewCount)}</span>
          <span className="inline-flex items-center gap-1" title={`${item.downloadCount} downloads`}><Download size={11} /> {compact(item.downloadCount)}</span>
        </p>
        <div className="shelf-foot">
          <button type="button" onClick={() => onOpen(item)} className="shelf-open inline-flex items-center gap-1">Read now <ArrowUpRight size={12} /></button>
          <button type="button" onClick={() => onToggleSave(item)} className={`shelf-save ${saved ? "active" : ""}`} aria-label={saved ? `Remove ${item.title} from saved` : `Save ${item.title}`}>
            {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Home() {
  useSeo({
    title: "Free Malawi Textbooks, Past Papers & Revision Notes — Find Mabuku",
    description:
      "Read free Malawi school textbooks, past papers, syllabi and revision guides for Form 1–4. Search the library, read in the site, and save books to study offline.",
    canonicalPath: "/",
  });
  const { user } = useAuth();
  const adFree = typeof document !== "undefined" && /(^|;\s*)fm_sub=1(;|$)/.test(document.cookie);
  const subscribeHref = user
    ? "/dashboard?tab=money&money=plan&code=MABUKU20"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan&code=MABUKU20")}`;
  const { data: pricing } = trpc.subscription.plans.useQuery(undefined, { staleTime: 5 * 60_000 });
  const plusPrice = pricing?.prices.plus ?? 5_000;
  const developerPrice = pricing?.prices.developer ?? 15_000;
  const { items } = useLibraryCatalog();
  const { savedKeys, handleToggleSave, openItem, shareItem, setShareItem } = useBookActions();
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");
  const [showBook, setShowBook] = useState(false);
  const [showPaper, setShowPaper] = useState(false);
  const facultyRail = useRef<HTMLDivElement>(null);
  const viewedRail = useRef<HTMLDivElement>(null);
  const downloadRail = useRef<HTMLDivElement>(null);
  const newRail = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const byCategory: Record<string, number> = { papers: 0, books: 0, guides: 0, syllabus: 0, other: 0 };
    for (const item of items) byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
    return byCategory;
  }, [items]);

  const formCounts = useMemo(() => {
    const byForm: Record<string, number> = {};
    for (const section of formSections) byForm[section.id] = items.filter((item) => formMatches(item.form, section.id)).length;
    return byForm;
  }, [items]);

  const facultyCards = useMemo(() => {
    const counts = new Map<string, number>();
    const programmeSets = new Map<string, Set<string>>();
    for (const item of items) {
      counts.set(item.faculty, (counts.get(item.faculty) ?? 0) + 1);
      if (!programmeSets.has(item.faculty)) programmeSets.set(item.faculty, new Set());
      programmeSets.get(item.faculty)!.add(item.programme);
    }
    return faculties
      .filter((entry) => entry.id !== "general" && entry.id !== "school" && (counts.get(entry.id) ?? 0) > 0)
      .map((entry) => ({ ...entry, count: counts.get(entry.id) ?? 0, programmes: programmeSets.get(entry.id)?.size ?? 0 }))
      .sort((a, b) => b.count - a.count);
  }, [items]);

  const bookPool = useMemo(() => items.filter((item) => item.category === "books"), [items]);
  const mostViewed = useMemo(() => {
    const newest = (a: LibraryItem, b: LibraryItem) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return [...bookPool].sort((a, b) => b.viewCount - a.viewCount || b.downloadCount - a.downloadCount || newest(a, b)).slice(0, 10);
  }, [bookPool]);
  const mostDownloaded = useMemo(() => {
    const newest = (a: LibraryItem, b: LibraryItem) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return [...bookPool].sort((a, b) => b.downloadCount - a.downloadCount || b.viewCount - a.viewCount || newest(a, b)).slice(0, 10);
  }, [bookPool]);
  const newArrivals = useMemo(() => {
    return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 10);
  }, [items]);
  const papers = useMemo(() => items.filter((item) => item.category === "papers"), [items]);
  const topPublishers = useMemo(() => rankPublishers(items).filter((entry) => entry.kind === "person").slice(0, 6), [items]);
  const heroCovers = useMemo(() => mostViewed.slice(0, 4), [mostViewed]);
  const paperStacks = useMemo(() => papers.slice(0, 3), [papers]);

  const runSearch = (value: string) => setLocation(value.trim() ? `/library?q=${encodeURIComponent(value.trim())}` : "/library");
  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, direction: number) => ref.current?.scrollBy({ left: direction * 460, behavior: "smooth" });

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="hero-shell">
          {heroCovers[0] && <div className="hero-float left-4 top-24 -rotate-[8deg] xl:left-10"><FloatCover item={heroCovers[0]} className="rotate-0" /></div>}
          {heroCovers[1] && <div className="hero-float bottom-10 left-16 rotate-[5deg] xl:left-28"><FloatCover item={heroCovers[1]} className="rotate-0" /></div>}
          {heroCovers[2] && <div className="hero-float right-6 top-20 rotate-[8deg] xl:right-14"><FloatCover item={heroCovers[2]} className="rotate-0" /></div>}
          {heroCovers[3] && <div className="hero-float bottom-8 right-20 -rotate-[6deg] xl:right-32"><FloatCover item={heroCovers[3]} className="rotate-0" /></div>}

          <div className="hero-frame">
            <span className="kicker bg-white/55"><Sparkles size={12} /> Free · rights-reviewed · Form 1–4</span>
            <h1 className="hero-title">Every book <br className="sm:hidden" /> you need,<br className="sm:hidden" /><br className="hidden sm:block" /> <span className="italic text-green">in one calm place.</span></h1>
            <p className="hero-copy">Malawi textbooks, revision guides and MANEB past papers — read in the browser, saved to your dashboard, and always free.</p>

            <form onSubmit={(event) => { event.preventDefault(); runSearch(query); }} className="hero-pill" role="search">
              <Search size={18} className="shrink-0 text-muted" />
              <input aria-label="Search the library" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a subject, form or title..." />
              <Button type="submit" className="h-10 rounded-full bg-green px-6 text-white hover:bg-ink">Search</Button>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {formSections.map((section) => (
                <button key={section.id} onClick={() => setLocation(`/library?form=${encodeURIComponent(section.id)}`)} className="hero-chip">{section.label}</button>
              ))}
              <button onClick={() => setLocation("/library?category=papers")} className="hero-chip">Past papers</button>
              {!adFree && user?.role !== "admin" && (
                <Link href={subscribeHref} className="hero-chip inline-flex items-center gap-1.5 border-green/30 text-green" title="Subscribe to remove ads">
                  <BadgeCheck size={12} /> Go ad-free
                </Link>
              )}
            </div>

            <p className="mt-7 text-[11px] font-semibold uppercase tracking-[.18em] text-ink/45">
              {items.length > 0 ? `${items.length} hosted resources · ${counts.books} books · ${counts.papers} papers` : "Loading the shelf…"}
            </p>
          </div>
        </section>

        <section className="shelf-section border-b border-border/60">
          <div className="container">
            <div className="shelf-head">
              <div>
                <p className="eyebrow">On the shelf</p>
                <h2 className="section-title mt-2">Most-loved books.</h2>
              </div>
              <Button asChild className="hidden h-10 rounded-lg bg-green px-5 text-white hover:bg-ink sm:inline-flex"><Link href="/library?category=books">Browse all books</Link></Button>
            </div>

            <div className="rail-group">
              <div className="rail-group-head">
                <div className="flex items-center gap-3">
                  <span className="rail-icon"><Eye size={16} /></span>
                  <div>
                    <h3 className="rail-group-title">Most viewed</h3>
                    <p className="rail-group-note">What readers open the most</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(viewedRail, -1)} aria-label="Scroll most viewed books left"><ArrowLeft size={17} /></button>
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(viewedRail, 1)} aria-label="Scroll most viewed books right"><ArrowRight size={17} /></button>
                </div>
              </div>
              <div className="shelf-rail" ref={viewedRail}>
                {mostViewed.map((item) => (
                  <ShelfCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={openItem} onToggleSave={handleToggleSave} />
                ))}
                {mostViewed.length === 0 && <p className="py-10 text-sm text-muted">The shelf is loading…</p>}
              </div>
            </div>

            <div className="rail-group">
              <div className="rail-group-head">
                <div className="flex items-center gap-3">
                  <span className="rail-icon"><Download size={16} /></span>
                  <div>
                    <h3 className="rail-group-title">Most downloaded</h3>
                    <p className="rail-group-note">Saved by the most learners</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(downloadRail, -1)} aria-label="Scroll most downloaded books left"><ArrowLeft size={17} /></button>
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(downloadRail, 1)} aria-label="Scroll most downloaded books right"><ArrowRight size={17} /></button>
                </div>
              </div>
              <div className="shelf-rail" ref={downloadRail}>
                {mostDownloaded.map((item) => (
                  <ShelfCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={openItem} onToggleSave={handleToggleSave} />
                ))}
                {mostDownloaded.length === 0 && <p className="py-10 text-sm text-muted">The shelf is loading…</p>}
              </div>
            </div>

            <div className="rail-group">
              <div className="rail-group-head">
                <div className="flex items-center gap-3">
                  <span className="rail-icon"><Sparkles size={16} /></span>
                  <div>
                    <h3 className="rail-group-title">New arrivals</h3>
                    <p className="rail-group-note">The latest uploads, straight onto the shelf</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(newRail, -1)} aria-label="Scroll new arrivals left"><ArrowLeft size={17} /></button>
                  <button type="button" className="rail-arrow" onClick={() => scrollRail(newRail, 1)} aria-label="Scroll new arrivals right"><ArrowRight size={17} /></button>
                </div>
              </div>
              <div className="shelf-rail" ref={newRail}>
                {newArrivals.map((item) => (
                  <ShelfCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={openItem} onToggleSave={handleToggleSave} />
                ))}
                {newArrivals.length === 0 && <p className="py-10 text-sm text-muted">The shelf is loading…</p>}
              </div>
            </div>

            <Button asChild className="mt-7 h-10 w-full rounded-lg bg-green text-white hover:bg-ink sm:hidden"><Link href="/library?category=books">Browse all books</Link></Button>
          </div>
        </section>

        {topPublishers.length > 0 && (
          <section className="border-b border-border/60 py-14">
            <div className="container">
              <div className="shelf-head">
                <div>
                  <p className="eyebrow">Publishers</p>
                  <h2 className="section-title mt-2">Who is putting books on the shelf.</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Ranked by views, downloads and sales. Open a publisher to see only their books.</p>
                </div>
                <Button asChild className="hidden h-10 rounded-lg bg-green px-5 text-white hover:bg-ink sm:inline-flex"><Link href="/publishers">All publishers</Link></Button>
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {topPublishers.map((publisher, index) => (
                  <Link key={publisher.userId ?? publisher.name} href={publisherCardHref(publisher)} className="rounded-2xl border border-border bg-white p-5 transition hover:border-green/40">
                    <div className="flex items-start gap-3">
                      <PublisherAvatar name={publisher.name} src={publisher.avatarUrl} />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">#{index + 1} · {publisher.itemCount} titles</p>
                        <p className="mt-1 font-display text-xl font-semibold text-ink">{publisher.name}</p>
                        <p className="mt-2 text-xs text-muted">{compact(publisher.views)} views · {compact(publisher.downloads)} downloads{publisher.sales ? ` · ${compact(publisher.sales)} sales` : ""}</p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="edition-band">
          <div className="container edition-grid">
            <div className="collage">
              <span className="dot-grid hidden sm:block" />
              <span className="geo geo-coral left-[-14px] top-[-18px] hidden sm:block" />
              <span className="geo geo-teal bottom-8 right-8 hidden sm:block" />
              <img src="/images/students-studying.jpg" alt="Two students studying together with open textbooks" className="collage-photo collage-tall" loading="lazy" />
              <img src="/images/books-flatlay.jpg" alt="A warm desk with textbooks, notebooks and tea" className="collage-photo collage-small" loading="lazy" />
              <img src="/images/student-reading.jpg" alt="A student reading a textbook outdoors" className="collage-photo collage-wide" loading="lazy" />
            </div>
            <div className="story-copy">
              <p className="eyebrow">The library</p>
              <h2 className="section-title mt-3">Made for the way<br />Malawi studies.</h2>
              <p>FIND MABUKU gathers the textbooks, revision notes and past papers that Form 1–4 learners actually use — in one quiet, fast place that works on a phone.</p>
              <p>Every file is hosted and rights-reviewed before it appears. No dead links, no sign-up wall for reading, and no cost for students or teachers.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild className="h-11 rounded-lg bg-green px-6 text-white hover:bg-ink"><Link href="/how-it-works">How it works</Link></Button>
                <Button asChild variant="outline" className="h-11 rounded-lg border-ink/20 px-6"><Link href="/library">Browse the shelf <ArrowRight size={15} /></Link></Button>
              </div>
              <div className="mt-8 flex items-center gap-8 border-t border-ink/10 pt-5">
                <div><p className="font-display text-2xl font-semibold text-ink">{items.length}</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">resources</p></div>
                <div><p className="font-display text-2xl font-semibold text-ink">{counts.papers}</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">past papers</p></div>
                <div><p className="font-display text-2xl font-semibold text-ink">Free</p><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">for every learner</p></div>
              </div>
            </div>
          </div>
        </section>

        <section className="paper-band">
          <div className="container grid items-center gap-14 lg:grid-cols-[1fr_.9fr]">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.24em] text-white/50">Past papers</p>
              <h2 className="mt-3 font-display text-[2.2rem] font-semibold leading-tight sm:text-[2.8rem]">No more guessing<br />what's on the paper.</h2>
              <p className="mt-5 max-w-md text-sm leading-7 text-white/65">MANEB MSCE and JCE papers, chief examiners' reports and model answers — grouped by form and subject so revision starts on the right page.</p>
              <div className="mt-7 flex flex-wrap items-center gap-8">
                <div className="paper-stat"><span className="font-display text-3xl font-semibold text-white">{counts.papers}</span><span className="text-[10px] font-bold uppercase tracking-[.16em]">papers</span></div>
                <div className="paper-stat"><span className="font-display text-3xl font-semibold text-white">{counts.guides}</span><span className="text-[10px] font-bold uppercase tracking-[.16em]">guides</span></div>
              </div>
              <Button asChild className="mt-7 h-11 rounded-lg bg-white px-6 text-green hover:bg-white/90"><Link href="/library?category=papers">Browse past papers <ArrowRight size={15} /></Link></Button>
            </div>
            <div className="paper-collage">
              {paperStacks[0] && <button type="button" onClick={() => openItem(paperStacks[0])} className={`paper-stack left-2 top-4 -rotate-[9deg]`} aria-label={`Open ${paperStacks[0].title}`}><span className="float-monogram" aria-hidden="true">{initials(paperStacks[0].title)}</span><span className="relative z-10 flex h-full flex-col justify-between"><span className="text-[8px] font-bold uppercase tracking-[.18em] text-ink/50">{paperStacks[0].qualification} · {paperStacks[0].form}</span><span className="font-display text-base font-semibold leading-tight">{paperStacks[0].title}</span></span><CoverImage item={paperStacks[0]} /></button>}
              {paperStacks[1] && <button type="button" onClick={() => openItem(paperStacks[1])} className={`paper-stack left-1/2 top-0 -translate-x-1/2 rotate-[4deg]`} aria-label={`Open ${paperStacks[1].title}`}><span className="float-monogram" aria-hidden="true">{initials(paperStacks[1].title)}</span><span className="relative z-10 flex h-full flex-col justify-between"><span className="text-[8px] font-bold uppercase tracking-[.18em] text-ink/50">{paperStacks[1].qualification} · {paperStacks[1].form}</span><span className="font-display text-base font-semibold leading-tight">{paperStacks[1].title}</span></span><CoverImage item={paperStacks[1]} /></button>}
              {paperStacks[2] && <button type="button" onClick={() => openItem(paperStacks[2])} className={`paper-stack bottom-0 right-2 rotate-[10deg]`} aria-label={`Open ${paperStacks[2].title}`}><span className="float-monogram" aria-hidden="true">{initials(paperStacks[2].title)}</span><span className="relative z-10 flex h-full flex-col justify-between"><span className="text-[8px] font-bold uppercase tracking-[.18em] text-ink/50">{paperStacks[2].qualification} · {paperStacks[2].form}</span><span className="font-display text-base font-semibold leading-tight">{paperStacks[2].title}</span></span><CoverImage item={paperStacks[2]} /></button>}
            </div>
          </div>
        </section>

        <section id="faculties" className="shelf-section bg-cream/70">
          <div className="container">
            <div className="shelf-head">
              <div>
                <p className="eyebrow">Programmes</p>
                <h2 className="section-title mt-2">Start with your faculty.</h2>
              </div>
              <div className="shelf-tools">
                <button type="button" className="rail-arrow" onClick={() => scrollRail(facultyRail, -1)} aria-label="Scroll faculties left"><ArrowLeft size={17} /></button>
                <button type="button" className="rail-arrow" onClick={() => scrollRail(facultyRail, 1)} aria-label="Scroll faculties right"><ArrowRight size={17} /></button>
              </div>
            </div>
            <p className="-mt-2 max-w-2xl text-sm leading-6 text-muted">Every course we cover — from Education (Sciences) and Computer Science to Civil Engineering and Midwifery. Pick a faculty, then open the programme you study.</p>
            <div className="subject-rail" ref={facultyRail}>
              {facultyCards.map((entry) => (
                <Link key={entry.id} href={`/library?faculty=${entry.id}`} className="subject-card group">
                  <span className="subject-letter">{entry.label.slice(0, 1)}</span>
                  <span>
                    <span className="block font-display text-lg font-semibold leading-snug text-ink">{entry.label}</span>
                    <span className="mt-1 block text-[10px] font-bold uppercase tracking-[.16em] text-muted">{entry.programmes} {entry.programmes === 1 ? "programme" : "programmes"} · {entry.count} {entry.count === 1 ? "resource" : "resources"}</span>
                    <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[.12em] text-green">Browse <ArrowRight size={12} /></span>
                  </span>
                </Link>
              ))}
            </div>
            <Button asChild className="mt-6 h-10 rounded-lg bg-green px-5 text-white hover:bg-ink"><Link href="/programmes">See all programmes <ArrowRight size={15} /></Link></Button>
          </div>
        </section>

        <section className="container py-16 sm:py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow">By form</p>
              <h2 className="section-title mt-2">Start with your class.</h2>
            </div>
            <Button asChild variant="outline" className="h-10 rounded-lg border-ink/20"><Link href="/library">Browse all forms <ArrowRight size={15} /></Link></Button>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {formSections.map((section) => (
              <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} className="form-card group">
                <span className="form-number">{section.label.replace("Form ", "")}</span>
                <span className="mt-6">
                  <span className="block font-display text-xl font-semibold text-ink">{section.label}</span>
                  <span className="mt-1 block text-xs leading-5 text-ink/60">{section.blurb}</span>
                  <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[.12em] text-green">{formCounts[section.id] ?? 0} resources <ArrowRight size={12} /></span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <RatingShowcase />

        <section className="container pb-16 sm:pb-20">
          <div className="ai-promo">
            <div>
              <span className="kicker border-white/15 bg-white/10 text-white">AI study lab</span>
              <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">Turn reading into practice.</h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-white/60">Generate original practice questions, build a revision plan from your own notes, or scan a paper image for study prompts.</p>
              <Button asChild className="mt-6 rounded-lg bg-white text-green hover:bg-white/90"><Link href="/ai-lab"><BrainCircuit size={16} /> Open AI study lab <ArrowRight size={15} /></Link></Button>
            </div>
            <div className="grid shrink-0 gap-3 sm:grid-cols-3 lg:w-80 lg:grid-cols-1">
              {["Practice packs for any topic", "Pattern guides from your notes", "Scan a paper image"].map((line) => (
                <div key={line} className="promo-point"><Check size={15} className="text-yellow" /> {line}</div>
              ))}
            </div>
          </div>
        </section>

        <section id="plans" className="border-y border-border/60 bg-cream/70 py-16 sm:py-20">
          <div className="container">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow">Plans &amp; pricing</p>
              <h2 className="section-title mt-3">Read free, forever. Upgrade when you want more.</h2>
              <p className="mt-4 text-sm leading-7 text-ink/60">Every book and past paper is free to read without an account. Mabuku Plus removes ads and lifts download limits. Schools, colleges and companies can join the developer package to connect the catalogue to their own systems.</p>
            </div>

            <div className="mx-auto mt-10 grid max-w-6xl gap-5 lg:grid-cols-3">
              <div className="flex flex-col rounded-3xl border border-border bg-white p-7">
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-muted">Student</p>
                <p className="mt-3 font-display text-2xl font-semibold text-ink">Free</p>
                <p className="mt-1 text-sm text-muted">Always MK 0 · no card needed</p>
                <ul className="mt-6 flex-1 space-y-3 text-sm text-ink/80">
                  {[
                    "Read every hosted book and past paper in the site",
                    "Download hosted books free during launch",
                    "Search by subject, form and qualification",
                    "Sell your own books and keep 90%",
                    "Browse the library without creating an account",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green" /> {line}</li>
                  ))}
                </ul>
                <Button asChild variant="outline" className="mt-7 h-11 rounded-lg border-ink/20"><Link href="/library">Browse the library <ArrowRight size={15} /></Link></Button>
              </div>

              <div className="relative flex flex-col overflow-hidden rounded-3xl bg-green p-7 text-white">
                <span className="absolute right-5 top-5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em]">Most popular</span>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-white/55">Mabuku Plus</p>
                <p className="mt-3 font-display text-2xl font-semibold">MK {plusPrice.toLocaleString("en-US")}<span className="text-base font-normal text-white/60"> / month</span></p>
                <p className="mt-1 text-sm text-white/60">Pay with Airtel Money or TNM Mpamba</p>
                <ul className="mt-6 flex-1 space-y-3 text-sm text-white/90">
                  {[
                    "No ads anywhere on the website or in the app",
                    "Unlimited downloads, even when free limits apply",
                    "Email alerts when new material lands for your programme",
                    "Every past paper, textbook and revision guide",
                    "Works on the web and in the Android app",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-yellow" /> {line}</li>
                  ))}
                </ul>
                <Button asChild className="mt-7 h-11 rounded-lg bg-white text-green hover:bg-white/90"><Link href={subscribeHref}><BadgeCheck size={16} /> Go ad-free with Plus</Link></Button>
                <p className="mt-3 text-center text-[11px] leading-5 text-white/50">Use code <span className="font-bold text-white">MABUKU20</span> for 20% off. Cancel by not renewing.</p>
              </div>

              <div className="relative flex flex-col overflow-hidden rounded-3xl border border-ink/10 bg-ink p-7 text-white">
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-white/55">Developer &amp; institution</p>
                <p className="mt-3 font-display text-2xl font-semibold">MK {developerPrice.toLocaleString("en-US")}<span className="text-base font-normal text-white/60"> / month</span></p>
                <p className="mt-1 text-sm text-white/60">For schools, colleges, NGOs and companies</p>
                <ul className="mt-6 flex-1 space-y-3 text-sm text-white/90">
                  {[
                    "Everything in Mabuku Plus",
                    "Secret API keys and a live catalogue feed",
                    "Upload books straight into the moderation queue",
                    "Signed webhooks when the catalogue changes",
                    "10,000 API calls and 50 uploads a month",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-yellow" /> {line}</li>
                  ))}
                </ul>
                <div className="mt-7 grid gap-2">
                  <Button asChild className="h-11 rounded-lg bg-white text-ink hover:bg-white/90"><Link href="/developers"><Code2 size={16} /> How the developer package works</Link></Button>
                  <Button asChild variant="ghost" className="h-9 rounded-lg text-white/70 hover:bg-white/10 hover:text-white"><Link href={subscribeHref}>Add it in your dashboard <ArrowRight size={14} /></Link></Button>
                </div>
              </div>
            </div>

            <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-6 text-muted">Reading stays free for every learner. Mabuku Plus and the developer package are optional and never block a book. Files that are rights-restricted stay off the free shelf regardless of plan.</p>
          </div>
        </section>

        <SupportCoffee />

        <div className="pt-8 sm:pt-12">
          <NewsSignup />
        </div>

        <section className="container pb-20">
          <div className="contribute-band">
            <div className="paper-icon shrink-0"><ShieldCheck size={22} /></div>
            <div className="flex-1">
              <h2 className="font-display text-2xl font-semibold text-ink">Have a book or paper that belongs here?</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Add a book with a free account, or submit a past paper anonymously. Every upload is reviewed for rights and file safety before it goes live.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="rounded-lg bg-green text-white hover:bg-ink" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
              <Button variant="outline" className="rounded-lg border-ink/20" onClick={() => setShowPaper(true)}><Upload size={15} /> Submit a paper</Button>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />

      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
      {showPaper && <SubmitPaperModal onClose={() => setShowPaper(false)} />}
      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}
    </div>
  );
}
