import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BookCard } from "@/components/library/BookCard";
import { PublisherManageActions, type ManagedKind } from "@/components/library/PublisherManageActions";
import { isTertiary, searchHaystack, type LibraryItem } from "@/components/library/catalog";

type ShelfProps = {
  items: LibraryItem[];
  loading: boolean;
  savedKeys: Set<string>;
  onOpen: (item: LibraryItem) => void;
  onToggleSave: (item: LibraryItem) => void;
  onShare: (item: LibraryItem) => void;
  canManage?: boolean;
};

function manageKind(item: LibraryItem): { kind: ManagedKind; id: number } | null {
  if (item.listingId) return { kind: "listing", id: item.listingId };
  if (item.itemType === "paper") return { kind: "paper", id: item.id };
  if (item.itemType === "resource") return { kind: "resource", id: item.id };
  return null;
}

type TypeFilter = "all" | "books" | "papers" | "sale";
type LevelFilter = "all" | "secondary" | "university";
type FacetKey = "type" | "level" | "programme" | "subject" | "form";

const PAGE_SIZE = 24;
const FACET_PREVIEW = 8;

function itemType(item: LibraryItem): Exclude<TypeFilter, "all"> {
  if (item.listingId) return "sale";
  if (item.category === "papers") return "papers";
  return "books";
}

function itemLevel(item: LibraryItem): Exclude<LevelFilter, "all"> {
  return isTertiary(item) ? "university" : "secondary";
}

function programmeOf(item: LibraryItem) {
  return item.programmeLabel?.trim() || "General & Reference";
}

function subjectOf(item: LibraryItem) {
  return item.subject?.trim() || "Subject not set";
}

function formOf(item: LibraryItem) {
  return item.form?.trim() || "Class not set";
}

function sortItems(items: LibraryItem[]) {
  return [...items].sort((a, b) => a.subject.localeCompare(b.subject) || (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));
}

function countBy(items: LibraryItem[], key: (item: LibraryItem) => string) {
  const map = new Map<string, number>();
  for (const item of items) {
    const label = key(item);
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
}

function FacetGroup({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-border py-3 last:border-b-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold uppercase tracking-[.14em] text-muted">
        {title}
        <ChevronDown size={15} className={`shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-2 space-y-0.5">{children}</div>}
    </section>
  );
}

function FacetOption({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${active ? "bg-green/10 font-semibold text-green" : "text-ink hover:bg-paper"}`}
    >
      <span className="min-w-0 truncate">{label}</span>
      <span className="shrink-0 text-xs text-muted">{count}</span>
    </button>
  );
}

export function PublisherShelf({ items, loading, savedKeys, onOpen, onToggleSave, onShare, canManage }: ShelfProps) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [programme, setProgramme] = useState("all");
  const [subject, setSubject] = useState("all");
  const [form, setForm] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    type: true,
    level: true,
    programme: true,
    form: true,
    subject: false,
  });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const searched = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => searchHaystack(item).includes(needle));
  }, [items, query]);

  const matches = (item: LibraryItem, skip?: FacetKey) => {
    if (skip !== "type" && type !== "all" && itemType(item) !== type) return false;
    if (skip !== "level" && level !== "all" && itemLevel(item) !== level) return false;
    if (skip !== "programme" && programme !== "all" && programmeOf(item) !== programme) return false;
    if (skip !== "subject" && subject !== "all" && subjectOf(item) !== subject) return false;
    if (skip !== "form" && form !== "all" && formOf(item) !== form) return false;
    return true;
  };

  const filtered = useMemo(() => sortItems(searched.filter((item) => matches(item))), [searched, type, level, programme, subject, form]);
  const typePool = searched.filter((item) => matches(item, "type"));
  const levelPool = searched.filter((item) => matches(item, "level"));
  const programmePool = searched.filter((item) => matches(item, "programme"));
  const subjectPool = searched.filter((item) => matches(item, "subject"));
  const formPool = searched.filter((item) => matches(item, "form"));

  const typeOptions = ([
    ["all", "All titles", typePool.length],
    ["books", "Books", typePool.filter((item) => itemType(item) === "books").length],
    ["papers", "Past papers", typePool.filter((item) => itemType(item) === "papers").length],
    ["sale", "For sale", typePool.filter((item) => itemType(item) === "sale").length],
  ] as const).filter((option) => option[0] === "all" || option[2] > 0 || type === option[0]);

  const levelOptions = ([
    ["all", "All levels", levelPool.length],
    ["secondary", "Secondary school", levelPool.filter((item) => itemLevel(item) === "secondary").length],
    ["university", "University / college", levelPool.filter((item) => itemLevel(item) === "university").length],
  ] as const).filter((option) => option[0] === "all" || option[2] > 0 || level === option[0]);

  const programmeUniversityPool = programmePool.filter((item) => itemLevel(item) === "university");
  const programmeOptions = countBy(programmeUniversityPool, programmeOf);
  const subjectOptions = countBy(subjectPool, subjectOf);
  const formOptions = countBy(formPool, formOf);
  const showProgrammes = programmeOptions.length > 0 && (level !== "secondary" || programme !== "all");

  const activeFilters = [
    type !== "all" ? { key: "type", label: type === "books" ? "Books" : type === "papers" ? "Past papers" : "For sale", clear: () => setType("all") } : null,
    level !== "all" ? { key: "level", label: level === "secondary" ? "Secondary school" : "University / college", clear: () => setLevel("all") } : null,
    programme !== "all" ? { key: "programme", label: programme, clear: () => setProgramme("all") } : null,
    subject !== "all" ? { key: "subject", label: subject, clear: () => setSubject("all") } : null,
    form !== "all" ? { key: "form", label: form, clear: () => setForm("all") } : null,
  ].filter((entry): entry is { key: string; label: string; clear: () => void } => Boolean(entry));

  const clearFilters = () => {
    setType("all");
    setLevel("all");
    setProgramme("all");
    setSubject("all");
    setForm("all");
  };

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, type, level, programme, subject, form]);

  const toggleGroup = (key: string) => setOpenGroups((current) => ({ ...current, [key]: !current[key] }));
  const shownProgramme = expanded.programme ? programmeOptions : programmeOptions.slice(0, FACET_PREVIEW);
  const shownSubject = expanded.subject ? subjectOptions : subjectOptions.slice(0, FACET_PREVIEW);
  const shownForm = expanded.form ? formOptions : formOptions.slice(0, FACET_PREVIEW);

  const sidebar = (
    <aside className="rounded-2xl border border-border bg-white p-4 lg:sticky lg:top-24">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Categories</p>
        {activeFilters.length > 0 && <button type="button" onClick={clearFilters} className="text-xs font-semibold text-green">Clear</button>}
      </div>
      <FacetGroup title="Type" open={openGroups.type} onToggle={() => toggleGroup("type")}>
        {typeOptions.map(([id, label, count]) => (
          <FacetOption key={id} label={label} count={count} active={type === id} onClick={() => setType(id)} />
        ))}
      </FacetGroup>
      <FacetGroup title="Level" open={openGroups.level} onToggle={() => toggleGroup("level")}>
        {levelOptions.map(([id, label, count]) => (
          <FacetOption key={id} label={label} count={count} active={level === id} onClick={() => setLevel(id)} />
        ))}
      </FacetGroup>
      {showProgrammes && (
        <FacetGroup title="Programme" open={openGroups.programme} onToggle={() => toggleGroup("programme")}>
          <FacetOption label="All programmes" count={programmeUniversityPool.length} active={programme === "all"} onClick={() => setProgramme("all")} />
          {shownProgramme.map(([label, count]) => (
            <FacetOption key={label} label={label} count={count} active={programme === label} onClick={() => setProgramme(programme === label ? "all" : label)} />
          ))}
          {programmeOptions.length > FACET_PREVIEW && (
            <button type="button" onClick={() => setExpanded((current) => ({ ...current, programme: !current.programme }))} className="px-2 py-1.5 text-xs font-semibold text-green">
              {expanded.programme ? "Show fewer" : `Show all ${programmeOptions.length}`}
            </button>
          )}
        </FacetGroup>
      )}
      <FacetGroup title={level === "university" ? "Year of study" : "Class / year"} open={openGroups.form} onToggle={() => toggleGroup("form")}>
        <FacetOption label="All classes" count={formPool.length} active={form === "all"} onClick={() => setForm("all")} />
        {shownForm.map(([label, count]) => (
          <FacetOption key={label} label={label} count={count} active={form === label} onClick={() => setForm(form === label ? "all" : label)} />
        ))}
        {formOptions.length > FACET_PREVIEW && (
          <button type="button" onClick={() => setExpanded((current) => ({ ...current, form: !current.form }))} className="px-2 py-1.5 text-xs font-semibold text-green">
            {expanded.form ? "Show fewer" : `Show all ${formOptions.length}`}
          </button>
        )}
      </FacetGroup>
      <FacetGroup title={level === "university" ? "Course" : "Subject"} open={openGroups.subject} onToggle={() => toggleGroup("subject")}>
        <FacetOption label={level === "university" ? "All courses" : "All subjects"} count={subjectPool.length} active={subject === "all"} onClick={() => setSubject("all")} />
        {shownSubject.map(([label, count]) => (
          <FacetOption key={label} label={label} count={count} active={subject === label} onClick={() => setSubject(subject === label ? "all" : label)} />
        ))}
        {subjectOptions.length > FACET_PREVIEW && (
          <button type="button" onClick={() => setExpanded((current) => ({ ...current, subject: !current.subject }))} className="px-2 py-1.5 text-xs font-semibold text-green">
            {expanded.subject ? "Show fewer" : `Show all ${subjectOptions.length}`}
          </button>
        )}
      </FacetGroup>
    </aside>
  );

  return (
    <div>
      <div className="library-toolbar">
        <div className="search-wrap flex-1">
          <Search size={18} className="text-muted" />
          <input aria-label="Search this publisher" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this publisher by title, subject, class, programme or year..." />
        </div>
        <button type="button" onClick={() => setFiltersOpen((value) => !value)} aria-expanded={filtersOpen} className={`filter-toggle lg:hidden ${filtersOpen ? "active" : ""}`}>
          <SlidersHorizontal size={16} />
          Categories
          {activeFilters.length > 0 && <span className="filter-toggle-count">{activeFilters.length}</span>}
          <ChevronDown size={15} className={`transition ${filtersOpen ? "rotate-180" : ""}`} />
        </button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className={`${filtersOpen ? "block" : "hidden"} lg:block`}>{sidebar}</div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <p className="text-sm text-muted">{loading ? "Loading titles…" : `${filtered.length} title${filtered.length === 1 ? "" : "s"}${query.trim() ? ` for “${query.trim()}”` : ""}`}</p>
            {activeFilters.length > 0 && <button type="button" onClick={clearFilters} className="text-sm font-semibold text-green underline underline-offset-4">Clear filters</button>}
          </div>

          {activeFilters.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {activeFilters.map((filter) => (
                <button key={filter.key} type="button" onClick={filter.clear} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink">
                  {filter.label}
                  <X size={12} />
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="book-grid mt-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="book-card h-80 animate-pulse bg-white" />)}</div>
          ) : (
            <div className="book-grid mt-6">
              {filtered.slice(0, visible).map((item) => {
                const managed = canManage ? manageKind(item) : null;
                return (
                  <div key={item.key}>
                    <BookCard item={item} saved={savedKeys.has(item.key)} onOpen={onOpen} onToggleSave={onToggleSave} onShare={() => onShare(item)} />
                    {managed && <PublisherManageActions kind={managed.kind} id={managed.id} canArchive />}
                  </div>
                );
              })}
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div className="empty-state">
              <Search size={24} className="mx-auto text-muted" />
              <p className="mt-3 font-semibold text-ink">{items.length === 0 ? "No books on this profile yet." : "No titles match these categories."}</p>
              {(activeFilters.length > 0 || query.trim()) && <button type="button" className="mt-2 text-sm font-semibold text-green underline underline-offset-4" onClick={() => { clearFilters(); setQuery(""); }}>Clear search and filters</button>}
            </div>
          )}

          {!loading && visible < filtered.length && (
            <div className="mt-8 text-center">
              <Button variant="outline" onClick={() => setVisible((count) => count + PAGE_SIZE)}>Show more titles</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
