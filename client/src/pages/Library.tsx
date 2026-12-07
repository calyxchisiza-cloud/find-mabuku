import { useEffect, useMemo, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { categories, formMatches, formSections, useLibraryCatalog, type CategoryId, type LevelId } from "@/components/library/catalog";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { faculties, programmeFaculty, programmes, type FacultyId, type ProgrammeId } from "@/components/library/programmes";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useSeo } from "@/lib/seo";

export default function LibraryPage() {
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const rawCategory = params.get("category");
  const category = categories.some((item) => item.id === rawCategory) ? (rawCategory as CategoryId) : "all";
  const query = params.get("q") ?? "";
  const rawForm = params.get("form") ?? "";
  const form = ["Form 1", "Form 2", "Form 3", "Form 4", "Year 1", "Year 2", "Year 3", "Year 4"].includes(rawForm) ? rawForm : "";
  const rawLevel = params.get("level");
  const level: LevelId | undefined = rawLevel === "secondary" || rawLevel === "tertiary" ? rawLevel : undefined;
  const rawProgramme = params.get("programme");
  const programme: ProgrammeId | undefined = programmes.some((item) => item.id === rawProgramme) ? (rawProgramme as ProgrammeId) : undefined;
  const rawFaculty = params.get("faculty");
  const faculty: FacultyId | undefined =
    (faculties.some((item) => item.id === rawFaculty && item.id !== "general") ? (rawFaculty as FacultyId) : undefined) ??
    (programme ? programmeFaculty(programme) : undefined);
  const legacyItem = params.get("item");
  const rawPrice = params.get("price");
  const price = rawPrice === "free" || rawPrice === "sale" ? rawPrice : undefined;
  const rawListing = Number(params.get("listing"));
  const listingId = Number.isInteger(rawListing) && rawListing > 0 ? rawListing : undefined;
  const { items } = useLibraryCatalog();
  const [showBook, setShowBook] = useState(false);
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!legacyItem) return;
    const match = items.find((entry) => entry.key === legacyItem);
    if (match) navigate(`/read/${match.itemType}/${match.id}`, { replace: true });
  }, [items, legacyItem, navigate]);

  useSeo({
    title: "Library — Free Textbooks, Past Papers & Syllabi for Malawi | Find Mabuku",
    description:
      "Browse free Malawi resources for Form 1–4 and college or university programmes: past papers, textbooks, revision guides and syllabi. Filter by level, year and subject, then read in the site.",
    canonicalPath: "/library",
  });

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of items) map.set(entry.category, (map.get(entry.category) ?? 0) + 1);
    return map;
  }, [items]);

  const formCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const section of formSections) map.set(section.id, items.filter((entry) => formMatches(entry.form, section.id)).length);
    return map;
  }, [items]);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow">Browse library</p>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Everything you need to study.</h1>
              <p className="mt-4 line-clamp-3 max-w-2xl text-sm leading-7 text-muted sm:line-clamp-none">{items.length} catalogue entries for secondary school and tertiary programmes. Search by title or subject, pick a faculty and programme, filter by level, year and form, then read in the site and save to your dashboard.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/programmes" className="count-chip border-green/40 font-semibold text-green">Browse all programmes →</Link>
              </div>
              <div className="mt-5 hidden flex-wrap gap-2 lg:flex">
                {categories.filter((entry) => entry.id !== "all" && (counts.get(entry.id) ?? 0) > 0).map((entry) => (
                  <span key={entry.id} className="count-chip">{entry.label} <span className="text-green">{counts.get(entry.id) ?? 0}</span></span>
                ))}
              </div>
              <div className="mt-2 hidden flex-wrap gap-2 lg:flex">
                {formSections.map((section) => (
                  <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} className={`count-chip ${form === section.id ? "border-green/40 text-green" : ""}`}>
                    {section.label} <span className="text-green">{formCounts.get(section.id) ?? 0}</span>
                  </Link>
                ))}
                <Link href="/library?level=tertiary" className="count-chip">College &amp; university</Link>
              </div>
            </div>
            <Button className="bg-green text-white hover:bg-green/90" onClick={() => setShowBook(true)}><Plus size={16} /> Add a book</Button>
          </div>
        </section>

        <section className="container pb-20 pt-10">
          <div className="flex items-center gap-3">
            <div className="paper-icon"><BookOpen size={21} /></div>
            <p className="text-sm text-muted">Every listed item is hosted or source-linked after a rights review. <span className="font-semibold text-ink">No dead placeholder links.</span></p>
          </div>
          <div className="mt-8">
            <LibraryBrowser key={`${category}-${faculty ?? "all"}-${programme ?? "all"}-${level ?? "all"}-${form}-${query}-${price ?? "all"}-${listingId ?? 0}`} initialQuery={query} initialCategory={category} initialFaculty={faculty} initialProgramme={programme} initialForm={form || "All forms"} initialLevel={level} initialPrice={price} initialListingId={listingId} />
          </div>
        </section>
      </main>
      <SiteFooter />
      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
    </div>
  );
}
