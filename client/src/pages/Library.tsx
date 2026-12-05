import { useMemo, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import { Link, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { categories, formMatches, formSections, useLibraryCatalog, type CategoryId } from "@/components/library/catalog";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { SubmitBookModal } from "@/components/library/SubmitBookModal";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { itemSeo, useSeo } from "@/lib/seo";

export default function LibraryPage() {
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const rawCategory = params.get("category");
  const category = categories.some((item) => item.id === rawCategory) ? (rawCategory as CategoryId) : "all";
  const query = params.get("q") ?? "";
  const rawForm = params.get("form") ?? "";
  const form = ["Form 1", "Form 2", "Form 3", "Form 4"].includes(rawForm) ? rawForm : "";
  const item = params.get("item");
  const { items } = useLibraryCatalog();
  const [showBook, setShowBook] = useState(false);
  const selectedItem = useMemo(() => (item ? items.find((entry) => entry.key === item) : undefined), [items, item]);

  useSeo(
    selectedItem
      ? itemSeo(selectedItem)
      : {
          title: "Library — Free Textbooks, Past Papers & Syllabi for Malawi | Find Mabuku",
          description:
            "Browse free Malawi resources for Form 1–4: past papers, textbooks, revision guides and syllabi. Filter by form and subject, then read in the site.",
          canonicalPath: "/library",
        },
  );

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
              <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">{items.length} hosted books, guides, syllabi and past papers. Search by title or subject, filter by form and year, then read in the site and save to your dashboard.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {categories.filter((entry) => entry.id !== "all" && (counts.get(entry.id) ?? 0) > 0).map((entry) => (
                  <span key={entry.id} className="count-chip">{entry.label} <span className="text-green">{counts.get(entry.id) ?? 0}</span></span>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {formSections.map((section) => (
                  <Link key={section.id} href={`/library?form=${encodeURIComponent(section.id)}`} className={`count-chip ${form === section.id ? "border-green/40 text-green" : ""}`}>
                    {section.label} <span className="text-green">{formCounts.get(section.id) ?? 0}</span>
                  </Link>
                ))}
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
            <LibraryBrowser key={`${category}-${form}-${query}-${item ?? ""}`} initialQuery={query} initialCategory={category} initialForm={form || "All forms"} initialItem={item} />
          </div>
        </section>
      </main>
      <SiteFooter />
      {showBook && <SubmitBookModal onClose={() => setShowBook(false)} />}
    </div>
  );
}
