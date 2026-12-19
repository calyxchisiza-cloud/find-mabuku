import { useMemo, useState } from "react";
import { Folder, Search } from "lucide-react";
import { BookCard } from "@/components/library/BookCard";
import { isTertiary, searchHaystack, type LibraryItem } from "@/components/library/catalog";

type ShelfProps = {
  items: LibraryItem[];
  loading: boolean;
  savedKeys: Set<string>;
  onOpen: (item: LibraryItem) => void;
  onToggleSave: (item: LibraryItem) => void;
  onShare: (item: LibraryItem) => void;
};

type FolderCard = { id: string; label: string; count: number; hint: string };
type ShelfLevel = "secondary" | "university" | "papers" | "sale";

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

function classLabel(item: LibraryItem, fallback: string) {
  return item.form?.trim() || fallback;
}

function subjectLabel(item: LibraryItem) {
  return item.subject?.trim() || "Subject not set";
}

function programmeOf(item: LibraryItem) {
  return item.programmeLabel || "General & Reference";
}

export function PublisherShelf({ items, loading, savedKeys, onOpen, onToggleSave, onShare }: ShelfProps) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<ShelfLevel | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [yearGroup, setYearGroup] = useState<string | null>(null);
  const [courseGroup, setCourseGroup] = useState<string | null>(null);

  const searched = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => searchHaystack(item).includes(needle));
  }, [items, query]);

  const secondaryBooks = searched.filter((item) => item.category !== "papers" && !item.listingId && !isTertiary(item));
  const universityBooks = searched.filter((item) => item.category !== "papers" && !item.listingId && isTertiary(item));
  const papers = searched.filter((item) => item.category === "papers" && !item.listingId);
  const sale = searched.filter((item) => Boolean(item.listingId));

  const searching = query.trim().length > 0;
  const activeItems = level === "secondary" ? secondaryBooks : level === "university" ? universityBooks : level === "papers" ? papers : level === "sale" ? sale : [];

  const folders: FolderCard[] = [];
  if (!searching && !level) {
    if (secondaryBooks.length) folders.push({ id: "secondary", label: "Secondary school", count: secondaryBooks.length, hint: "Form 1 to Form 4 books and guides" });
    if (universityBooks.length) folders.push({ id: "university", label: "University / college", count: universityBooks.length, hint: "Programmes, courses and years of study" });
    if (papers.length) folders.push({ id: "papers", label: "Past papers", count: papers.length, hint: "Question papers, marking schemes and notes" });
    if (sale.length) folders.push({ id: "sale", label: "Books for sale", count: sale.length, hint: "Paid titles from this publisher" });
  } else if (!searching && level === "secondary" && !group) {
    for (const [label, count] of countBy(secondaryBooks, (item) => classLabel(item, "Other classes"))) {
      folders.push({ id: label, label, count, hint: "Open this class" });
    }
  } else if (!searching && level === "secondary" && group && !yearGroup) {
    const inClass = secondaryBooks.filter((item) => classLabel(item, "Other classes") === group);
    for (const [label, count] of countBy(inClass, subjectLabel)) {
      folders.push({ id: label, label, count, hint: "Open this subject" });
    }
  } else if (!searching && level === "university" && !group) {
    for (const [label, count] of countBy(universityBooks, programmeOf)) {
      folders.push({ id: label, label, count, hint: "Open this programme" });
    }
  } else if (!searching && level === "university" && group && !yearGroup) {
    const inProgramme = universityBooks.filter((item) => programmeOf(item) === group);
    for (const [label, count] of countBy(inProgramme, (item) => classLabel(item, "Year not set"))) {
      folders.push({ id: label, label, count, hint: "Open this year of study" });
    }
  } else if (!searching && level === "university" && group && yearGroup && !courseGroup) {
    const inYear = universityBooks.filter((item) => programmeOf(item) === group && classLabel(item, "Year not set") === yearGroup);
    for (const [label, count] of countBy(inYear, subjectLabel)) {
      folders.push({ id: label, label, count, hint: "Open this course" });
    }
  } else if (!searching && level === "papers" && !group) {
    for (const [label, count] of countBy(papers, (item) => classLabel(item, "All classes"))) {
      folders.push({ id: label, label, count, hint: "Open these papers" });
    }
  } else if (!searching && level === "papers" && group && !yearGroup) {
    const inForm = papers.filter((item) => classLabel(item, "All classes") === group);
    for (const [label, count] of countBy(inForm, (item) => item.year ? String(item.year) : "Year not set")) {
      folders.push({ id: label, label, count, hint: "Open this exam year" });
    }
  }

  const visibleBooks = searching
    ? sortItems(searched)
    : level === "sale"
      ? sortItems(sale)
      : level === "secondary" && group && yearGroup
        ? sortItems(secondaryBooks.filter((item) => classLabel(item, "Other classes") === group && subjectLabel(item) === yearGroup))
        : level === "university" && group && yearGroup && courseGroup
          ? sortItems(universityBooks.filter((item) => programmeOf(item) === group && classLabel(item, "Year not set") === yearGroup && subjectLabel(item) === courseGroup))
          : level === "papers" && group && yearGroup
            ? sortItems(papers.filter((item) => classLabel(item, "All classes") === group && (item.year ? String(item.year) : "Year not set") === yearGroup))
            : [];

  const resetAll = () => { setLevel(null); setGroup(null); setYearGroup(null); setCourseGroup(null); };
  const crumbs = [
    { label: "All folders", onClick: resetAll },
    level ? { label: level === "secondary" ? "Secondary school" : level === "university" ? "University / college" : level === "papers" ? "Past papers" : "Books for sale", onClick: () => { setGroup(null); setYearGroup(null); setCourseGroup(null); } } : null,
    group ? { label: group, onClick: () => { setYearGroup(null); setCourseGroup(null); } } : null,
    yearGroup ? { label: yearGroup, onClick: () => setCourseGroup(null) } : null,
    courseGroup ? { label: courseGroup, onClick: () => undefined } : null,
  ].filter((crumb): crumb is { label: string; onClick: () => void } => Boolean(crumb));

  const openFolder = (id: string) => {
    if (!level) {
      setLevel(id as ShelfLevel);
      return;
    }
    if (!group) {
      setGroup(id);
      return;
    }
    if (!yearGroup) {
      setYearGroup(id);
      return;
    }
    setCourseGroup(id);
  };

  return (
    <div>
      <div className="search-wrap">
        <Search size={18} className="text-muted" />
        <input aria-label="Search this publisher" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this publisher by title, subject, class, programme or year..." />
      </div>

      {!searching && (
        <nav className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted" aria-label="Publisher folders">
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">/</span>}
              <button type="button" onClick={crumb.onClick} className={index === crumbs.length - 1 ? "font-semibold text-ink" : "font-semibold text-green"}>{crumb.label}</button>
            </span>
          ))}
        </nav>
      )}

      {loading && <p className="mt-6 text-sm text-muted">Loading titles…</p>}

      {!loading && folders.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map((folder) => (
            <button key={folder.id} type="button" onClick={() => openFolder(folder.id)} className="rounded-2xl border border-border bg-white p-5 text-left transition hover:border-green/40">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><Folder size={18} /></span>
              <p className="mt-3 font-display text-xl font-semibold text-ink">{folder.label}</p>
              <p className="mt-1 text-xs text-muted">{folder.count} title{folder.count === 1 ? "" : "s"} · {folder.hint}</p>
            </button>
          ))}
        </div>
      )}

      {!loading && (searching || visibleBooks.length > 0) && (
        <>
          <p className="mt-6 text-sm text-muted">{visibleBooks.length} title{visibleBooks.length === 1 ? "" : "s"}{searching ? " match this search" : ""}</p>
          <div className="book-grid mt-4">
            {visibleBooks.map((item) => (
              <BookCard key={item.key} item={item} saved={savedKeys.has(item.key)} onOpen={onOpen} onToggleSave={onToggleSave} onShare={() => onShare(item)} />
            ))}
          </div>
        </>
      )}

      {!loading && !searching && folders.length === 0 && visibleBooks.length === 0 && (
        <p className="mt-6 text-sm text-muted">{items.length === 0 ? "No books on this profile yet." : "Open a folder to see the books in that class, programme, course or year."}</p>
      )}
      {!loading && searching && visibleBooks.length === 0 && <p className="mt-6 text-sm text-muted">No books on this publisher match that search.</p>}
      {!searching && level && activeItems.length === 0 && folders.length === 0 && <p className="mt-6 text-sm text-muted">Nothing in this folder yet.</p>}
    </div>
  );
}
