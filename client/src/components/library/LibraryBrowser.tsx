import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, Search, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { BookCard } from "./BookCard";
import { ListingDialog } from "./ListingDialog";
import { categories, formMatches, levels, levelMatches, primaryStandards, publisherMatches, rankPublishers, resourceToItem, searchHaystack, useLibraryCatalog, useMarketplaceItems, type CategoryId, type LevelId, type LibraryItem } from "./catalog";
import { faculties, programmeFaculty, programmes, type FacultyId, type ProgrammeId } from "./programmes";
import { WantedPapers } from "./WantedPapers";
import { ShareDialog } from "./ShareDialog";
import { readerPath } from "./useBookActions";

const PAGE_SIZE = 12;
const sortOptions = [
  { id: "newest", label: "Newest first" },
  { id: "year", label: "Newest year" },
  { id: "title", label: "Title A–Z" },
] as const;
const priceOptions = [
  { id: "all", label: "All prices" },
  { id: "free", label: "Free" },
  { id: "sale", label: "For sale" },
] as const;
type PriceFilter = (typeof priceOptions)[number]["id"];

export function LibraryBrowser({ initialQuery, initialCategory, initialForm, initialLevel, initialFaculty, initialProgramme, initialPrice, initialListingId, initialPublisher }: { initialQuery?: string; initialCategory?: CategoryId; initialForm?: string; initialLevel?: LevelId; initialFaculty?: FacultyId; initialProgramme?: ProgrammeId; initialPrice?: PriceFilter; initialListingId?: number; initialPublisher?: string }) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const catalog = useLibraryCatalog();
  const marketplace = useMarketplaceItems();
  const [category, setCategory] = useState<CategoryId>(initialCategory ?? "all");
  const [faculty, setFaculty] = useState<FacultyId | "all">(initialFaculty ?? (initialProgramme ? programmeFaculty(initialProgramme) : "all"));
  const [programme, setProgramme] = useState<ProgrammeId | "all">(initialProgramme ?? "all");
  const [level, setLevel] = useState<LevelId>(initialLevel ?? (initialProgramme || initialFaculty || initialPublisher ? "all" : "secondary"));
  const [form, setForm] = useState(initialForm ?? "All forms");
  const [subject, setSubject] = useState("All subjects");
  const [year, setYear] = useState("All years");
  const [price, setPrice] = useState<PriceFilter>(initialPrice ?? "all");
  const [publisher, setPublisher] = useState(initialPublisher ?? "");
  const [sort, setSort] = useState<(typeof sortOptions)[number]["id"]>("newest");
  const [query, setQuery] = useState(initialQuery ?? "");
  const [visible, setVisible] = useState(PAGE_SIZE);

  // Premium series (Excel and Succeed / Arise) only for Plus members, and only while searching.
  const premiumQuery = trpc.resources.premiumSearch.useQuery(
    { q: query.trim() },
    { enabled: Boolean(user) && query.trim().length >= 2, staleTime: 30_000, retry: false },
  );
  const premiumItems = useMemo(
    () => (premiumQuery.data ?? []).map((row) => resourceToItem(row as Parameters<typeof resourceToItem>[0])),
    [premiumQuery.data],
  );
  const items = useMemo(() => {
    const base = [...catalog.items, ...marketplace.items];
    if (!premiumItems.length) return base;
    const seen = new Set(base.map((item) => item.key));
    return [...base, ...premiumItems.filter((item) => !seen.has(item.key))];
  }, [catalog.items, marketplace.items, premiumItems]);
  const isLoading = catalog.isLoading || marketplace.isLoading;
  const [filtersOpen, setFiltersOpen] = useState(Boolean(initialFaculty || initialProgramme || initialPrice === "sale" || initialPublisher));
  const [shareItem, setShareItem] = useState<LibraryItem | null>(null);
  const [buyListingId, setBuyListingId] = useState<number | null>(initialListingId ?? null);

  const keysQuery = trpc.library.saved.keys.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const savedKeys = useMemo(() => new Set(keysQuery.data ?? []), [keysQuery.data]);

  const toggleSave = trpc.library.saved.toggle.useMutation({
    onMutate: async (input) => {
      await utils.library.saved.keys.cancel();
      const previous = utils.library.saved.keys.getData();
      const key = `${input.itemType}:${input.itemId}`;
      utils.library.saved.keys.setData(undefined, (current) => {
        const next = new Set(current ?? []);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return [...next];
      });
      return { previous };
    },
    onSuccess: (result) => {
      void utils.library.saved.keys.invalidate();
      void utils.library.saved.list.invalidate();
      toast.success(result.saved ? "Saved to your dashboard" : "Removed from saved");
    },
    onError: (mutationError, _input, context) => {
      if (context?.previous) utils.library.saved.keys.setData(undefined, context.previous);
      toast.error(mutationError.message);
    },
  });

  useEffect(() => {
    if (initialCategory) setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setFaculty(initialFaculty ?? (initialProgramme ? programmeFaculty(initialProgramme) : "all"));
    setProgramme(initialProgramme ?? "all");
  }, [initialFaculty, initialProgramme]);

  useEffect(() => {
    setLevel(initialLevel ?? (initialProgramme || initialFaculty || initialPublisher ? "all" : "secondary"));
  }, [initialLevel, initialFaculty, initialProgramme, initialPublisher]);

  useEffect(() => {
    setForm(initialForm ?? "All forms");
  }, [initialForm]);

  useEffect(() => {
    setQuery(initialQuery ?? "");
    setVisible(PAGE_SIZE);
  }, [initialQuery]);

  useEffect(() => {
    setPublisher(initialPublisher ?? "");
  }, [initialPublisher]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [category, faculty, programme, level, form, subject, year, query, sort, price, publisher]);

  const formOptions = useMemo(() => {
    const secondary = ["Form 1", "Form 2", "Form 3", "Form 4"];
    const fromData = items
      .map((item) => item.form)
      .filter((value) => value && value !== "All levels" && !/^Forms?\s+\d/i.test(value) && !/^Years?\s+\d/i.test(value) && !/^Standards?\s+\d/i.test(value));
    if (level === "primary") return primaryStandards;
    const yearForms = level === "secondary" ? [] : ["Year 1", "Year 2", "Year 3", "Year 4"];
    const base = level === "tertiary" ? [] : secondary;
    return Array.from(new Set([...base, ...yearForms, ...fromData]));
  }, [items, level]);
  const subjectOptions = useMemo(() => {
    const pool = items.filter((item) => {
      if (!levelMatches(item, level)) return false;
      if (programme !== "all") return item.programme === programme;
      return faculty === "all" || item.faculty === faculty;
    });
    return Array.from(new Set(pool.map((item) => item.subject).filter(Boolean))).sort();
  }, [items, faculty, programme, level]);
  const facultyOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.faculty, (counts.get(item.faculty) ?? 0) + 1);
    return faculties
      .filter((entry) => (counts.get(entry.id) ?? 0) > 0)
      .map((entry) => ({ ...entry, count: counts.get(entry.id) ?? 0 }));
  }, [items]);
  const programmeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.programme, (counts.get(item.programme) ?? 0) + 1);
    return programmes
      .filter((entry) => faculty === "all" || entry.faculty === faculty)
      .filter((entry) => (counts.get(entry.id) ?? 0) > 0)
      .map((entry) => ({ ...entry, count: counts.get(entry.id) ?? 0 }));
  }, [items, faculty]);

  useEffect(() => {
    if (subject !== "All subjects" && !subjectOptions.includes(subject)) setSubject("All subjects");
  }, [subject, subjectOptions]);

  const programmeGroups = useMemo(() => {
    const grouped = new Map<string, typeof programmeOptions>();
    for (const entry of programmeOptions) {
      const list = grouped.get(entry.faculty) ?? [];
      list.push(entry);
      grouped.set(entry.faculty, list);
    }
    return faculties
      .map((facultyEntry) => ({ id: facultyEntry.id, label: facultyEntry.label, options: grouped.get(facultyEntry.id) ?? [] }))
      .filter((group) => group.options.length > 0);
  }, [programmeOptions]);

  const yearOptions = useMemo(() => Array.from(new Set(items.map((item) => item.year).filter((value): value is number => Number.isInteger(value) && Number(value) > 0))).sort((a, b) => b - a), [items]);
  const categoryCounts = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    for (const item of items) {
      if (!levelMatches(item, level)) continue;
      if (publisher && !publisherMatches(item, publisher)) continue;
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [items, level, publisher]);
  const levelTotal = useMemo(() => items.filter((item) => levelMatches(item, level) && (!publisher || publisherMatches(item, publisher))).length, [items, level, publisher]);
  const visibleCategories = useMemo(
    () =>
      categories
        .filter((item) => item.id === "all" || item.id === category || (categoryCounts.get(item.id) ?? 0) > 0)
        .map((item) => ({ ...item, count: item.id === "all" ? levelTotal : categoryCounts.get(item.id) ?? 0 })),
    [category, categoryCounts, levelTotal],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = items.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (price === "free" && item.priceMwk != null) return false;
      if (price === "sale" && item.priceMwk == null) return false;
      if (programme !== "all") {
        if (item.programme !== programme) return false;
      } else if (faculty !== "all" && item.faculty !== faculty) return false;
      if (!levelMatches(item, level)) return false;
      if (form !== "All forms" && !formMatches(item.form, form)) return false;
      if (subject !== "All subjects" && item.subject !== subject) return false;
      if (year !== "All years" && String(item.year) !== year) return false;
      if (publisher && !publisherMatches(item, publisher)) return false;
      if (needle && !searchHaystack(item).includes(needle)) return false;
      return true;
    });
    return rows.sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "year") return (b.year ?? 0) - (a.year ?? 0);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [items, category, faculty, programme, level, form, subject, year, query, sort, price, publisher]);

  const publisherOptions = useMemo(() => rankPublishers(items).map((entry) => entry.name), [items]);
  const activeFilters = category !== "all" || faculty !== "all" || programme !== "all" || level !== "secondary" || form !== "All forms" || subject !== "All subjects" || year !== "All years" || price !== "all" || Boolean(publisher) || query.trim().length > 0;
  const activeFilterCount = [category !== "all", faculty !== "all", programme !== "all", form !== "All forms", subject !== "All subjects", year !== "All years", price !== "all", Boolean(publisher)].filter(Boolean).length;

  const clearFilters = () => {
    setCategory("all");
    setFaculty("all");
    setProgramme("all");
    setLevel("secondary");
    setForm("All forms");
    setSubject("All subjects");
    setYear("All years");
    setPrice("all");
    setPublisher("");
    setQuery("");
  };

  const requireSignIn = () => {
    toast("Sign in to save resources to your dashboard.");
    navigate(`/signin?returnTo=${encodeURIComponent("/library")}`);
  };

  const handleToggleSave = (item: LibraryItem) => {
    if (item.priceMwk != null) {
      toast(item.purchased || item.ownedByMe ? "This book is already in your account." : "Buy this book to keep it in your account.");
      return;
    }
    if (!user) {
      requireSignIn();
      return;
    }
    toggleSave.mutate({ itemType: item.itemType, itemId: item.id });
  };

  const handleShare = (item: LibraryItem) => {
    if (item.priceMwk != null) {
      setBuyListingId(item.listingId ?? null);
      return;
    }
    setShareItem(item);
  };

  const handleOpen = (item: LibraryItem) => {
    if (item.listingId) {
      if (item.purchased || item.ownedByMe) {
        window.open(`/api/market/${item.listingId}/file`, "_blank", "noopener");
      } else {
        setBuyListingId(item.listingId);
      }
      return;
    }
    navigate(readerPath(item));
  };

  return (
    <div>
      <div className="library-toolbar">
        <div className="search-wrap flex-1">
          <Search size={18} className="text-muted" />
          <input aria-label="Search the library" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, subject, form, publisher or year..." />
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen((value) => !value)}
          aria-expanded={filtersOpen}
          className={`filter-toggle ${filtersOpen ? "active" : ""}`}
        >
          <SlidersHorizontal size={16} />
          Filters
          {activeFilterCount > 0 && <span className="filter-toggle-count">{activeFilterCount}</span>}
          <ChevronDown size={15} className={`transition ${filtersOpen ? "rotate-180" : ""}`} />
        </button>
      </div>

      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
        {visibleCategories.map((item) => (
          <button key={item.id} onClick={() => setCategory(item.id)} className={`filter-chip ${category === item.id ? "active" : ""}`}>
            {item.label} <span className="ml-1 text-[10px] opacity-60">{item.count}</span>
          </button>
        ))}
      </div>

      {filtersOpen && (
        <div className="filter-panel mt-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <label className="filter-field">
              <span>Level</span>
              <select value={level} onChange={(event) => { setLevel(event.target.value as LevelId); setForm("All forms"); }} className="filter-select">
                {levels.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Faculty</span>
              <select
                value={faculty}
                onChange={(event) => {
                  const next = event.target.value as FacultyId | "all";
                  setFaculty(next);
                  setProgramme("all");
                  if (next !== "all") setLevel("all");
                }}
                className="filter-select"
              >
                <option value="all">All faculties</option>
                {facultyOptions.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.count})</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Programme</span>
              <select
                value={programme}
                onChange={(event) => {
                  const next = event.target.value as ProgrammeId | "all";
                  setProgramme(next);
                  if (next !== "all") { setLevel("all"); setForm("All forms"); }
                }}
                className="filter-select"
                disabled={programmeOptions.length === 0}
              >
                <option value="all">All programmes</option>
                {faculty === "all"
                  ? programmeGroups.map((group) => (
                      <optgroup key={group.id} label={group.label}>
                        {group.options.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.count})</option>)}
                      </optgroup>
                    ))
                  : programmeOptions.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.count})</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>{level === "tertiary" ? "Year of study" : level === "primary" ? "Standard" : "Form"}</span>
              <select value={form} onChange={(event) => setForm(event.target.value)} className="filter-select">
                <option value="All forms">{level === "tertiary" ? "All years" : level === "primary" ? "All standards" : "All forms"}</option>
                {formOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Subject</span>
              <select value={subject} onChange={(event) => setSubject(event.target.value)} className="filter-select">
                <option>All subjects</option>
                {subjectOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Year published</span>
              <select value={year} onChange={(event) => setYear(event.target.value)} className="filter-select">
                <option>All years</option>
                {yearOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Price</span>
              <select
                value={price}
                onChange={(event) => {
                  const next = event.target.value as PriceFilter;
                  setPrice(next);
                  if (next === "sale") { setLevel("all"); setForm("All forms"); setCategory("all"); }
                }}
                className="filter-select"
              >
                {priceOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Publisher</span>
              <select
                value={publisher}
                onChange={(event) => {
                  setPublisher(event.target.value);
                  if (event.target.value) { setLevel("all"); setForm("All forms"); }
                }}
                className="filter-select"
              >
                <option value="">All publishers</option>
                {publisherOptions.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span>Sort by</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="filter-select">
                {sortOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <p className="flex items-center gap-2 text-sm text-muted"><SlidersHorizontal size={15} /> {filtered.length} resource{filtered.length === 1 ? "" : "s"}{query.trim() ? ` for “${query.trim()}”` : ""}</p>
        {activeFilters && <button onClick={clearFilters} className="text-sm font-semibold text-green underline underline-offset-4">Clear filters</button>}
      </div>

      {!isLoading && category === "papers" && level !== "tertiary" && level !== "primary" && <WantedPapers items={items} />}

      {catalog.error && <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">The library could not be loaded. Check the database connection and try again.</div>}

      {isLoading ? (
        <div className="book-grid mt-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="book-card h-80 animate-pulse bg-white" />)}</div>
      ) : (
        <div className="book-grid mt-6">
          {filtered.slice(0, visible).map((item) => (
            <BookCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={handleOpen} onToggleSave={handleToggleSave} onShare={handleShare} />
          ))}
        </div>
      )}

      {!isLoading && filtered.length === 0 && (
        <div className="empty-state">
          <Search size={24} className="mx-auto text-muted" />
          <p className="mt-3 font-semibold text-ink">{price === "sale" ? "No books are for sale yet." : "Nothing in the library matches those filters yet."}</p>
          {price === "sale" ? (
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Books posted by students, teachers and schools appear here. Sellers can add one from their account and keep 90% of every sale.</p>
          ) : null}
          <button className="mt-2 text-sm font-semibold text-green underline underline-offset-4" onClick={clearFilters}>Clear filters</button>
        </div>
      )}

      {visible < filtered.length && (
        <div className="mt-8 text-center">
          <Button variant="outline" onClick={() => setVisible((count) => count + PAGE_SIZE)}>Show more resources</Button>
        </div>
      )}

      {toggleSave.isPending && <p className="mt-4 flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Updating your saved list…</p>}

      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}
      {buyListingId && <ListingDialog listingId={buyListingId} onClose={() => setBuyListingId(null)} />}
    </div>
  );
}
