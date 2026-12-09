import { BadgeCheck, Bookmark, BookmarkCheck, Download, ExternalLink, Eye, FileText, Info, Loader2, Share2 } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { BookCard } from "@/components/library/BookCard";
import { ModalShell } from "@/components/library/ModalShell";
import { RatingCard } from "@/components/library/RatingCard";
import { ShareDialog } from "@/components/library/ShareDialog";
import { downloadUrl, formatCount, hostedIsPdf, itemKey, useLibraryCatalog, type LibraryItem } from "@/components/library/catalog";
import { enableForcedAds, showAdMoment } from "@/components/site/AdMoment";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { itemSeo, useSeo } from "@/lib/seo";

const ScrollPdfViewer = lazy(() => import("@/components/library/ScrollPdfViewer").then((module) => ({ default: module.ScrollPdfViewer })));

function readerPath(item: Pick<LibraryItem, "itemType" | "id">) {
  return `/read/${item.itemType}/${item.id}`;
}

type DownloadGate = {
  code: "signin_required" | "subscription_required";
  reason: string;
  limit: number | null;
  used: number;
  message: string | null;
};

type DownloadPolicyInfo = {
  mode: "free" | "limited" | "plus";
  guestLimit: number;
  memberLimit: number;
  categories: Record<string, "inherit" | "free" | "plus">;
  guestUsed: number;
  priceMwk: number;
};

export default function ReaderPage() {
  const params = useParams();
  const search = useSearch();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const { items, isLoading, error } = useLibraryCatalog();

  const kind = params.kind === "paper" || params.kind === "resource" ? params.kind : null;
  const id = Number(params.id);
  const key = kind && Number.isInteger(id) && id > 0 ? itemKey(kind, id) : "";
  const item = useMemo(() => (key ? items.find((entry) => entry.key === key) : undefined), [items, key]);

  const initialPage = useMemo(() => {
    const requested = Number(new URLSearchParams(search).get("page"));
    return Number.isInteger(requested) && requested > 1 ? requested : undefined;
  }, [search]);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareItem, setShareItem] = useState<LibraryItem | null>(null);
  const [downloadGate, setDownloadGate] = useState<DownloadGate | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [policyInfo, setPolicyInfo] = useState<DownloadPolicyInfo | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const counted = useRef<string | null>(null);
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    setOpeningKey(null);
    setShareOpen(false);
    setShareItem(null);
    setDownloadGate(null);
    setActionNotice(null);
  }, [item?.key]);

  useEffect(() => {
    let alive = true;
    fetch("/api/library/download-policy", { credentials: "include", cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: DownloadPolicyInfo | null) => {
        if (alive && data) setPolicyInfo(data);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [user?.id]);

  const keysQuery = trpc.library.saved.keys.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const savedKeys = useMemo(() => new Set(keysQuery.data ?? []), [keysQuery.data]);
  const saved = item ? savedKeys.has(item.key) : false;

  const planStatus = trpc.subscription.status.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const subscribed = Boolean(planStatus.data?.active) || user?.role === "admin";

  // A view only bumps a counter. Refetching the whole catalogue afterwards would
  // re-download every paper and book just to add one to a number, so it stays.
  const recordView = trpc.library.recordView.useMutation();
  const saveProgress = trpc.library.saveProgress.useMutation({
    onSuccess: () => { void utils.dashboard.summary.invalidate(); },
  });
  const toggleSave = trpc.library.saved.toggle.useMutation({
    onSuccess: (result) => {
      void utils.library.saved.keys.invalidate();
      void utils.library.saved.list.invalidate();
    },
    onError: (mutationError) => {
      void utils.library.saved.keys.invalidate();
      console.error("[Reader] save failed:", mutationError.message);
    },
  });

  useEffect(() => {
    if (!item || !item.storageKey?.startsWith("public/") || counted.current === item.key) return;
    counted.current = item.key;
    recordView.mutate({ itemType: item.itemType, itemId: item.id });
    // Count a view once per reader session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.key]);

  useEffect(() => () => { if (progressTimer.current) clearTimeout(progressTimer.current); }, []);

  const reportProgress = useCallback(
    (page: number, totalPages: number) => {
      if (!item || !user) return;
      if (progressTimer.current) clearTimeout(progressTimer.current);
      progressTimer.current = setTimeout(() => {
        saveProgress.mutate({ itemType: item.itemType, itemId: item.id, page, totalPages });
      }, 2200);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item?.key, user?.id],
  );

  useSeo(
    item
      ? itemSeo(item)
      : { title: "Reading — Find Mabuku", description: "Read free Malawi textbooks and past papers in the Find Mabuku reader.", canonicalPath: "/library" },
  );

  const related = useMemo(() => {
    if (!item) return [];
    const others = items.filter((entry) => entry.key !== item.key);
    const rank = (entry: LibraryItem) => (entry.subject === item.subject ? 0 : entry.category === item.category ? 1 : entry.form === item.form ? 2 : 3);
    return others
      .map((entry) => ({ entry, rank: rank(entry) }))
      .filter((row) => row.rank < 3)
      .sort((a, b) => a.rank - b.rank || b.entry.viewCount - a.entry.viewCount)
      .slice(0, 4)
      .map((row) => row.entry);
  }, [items, item]);

  const hosted = Boolean(item?.storageKey?.startsWith("public/"));
  const isPdf = item ? hostedIsPdf(item) : false;
  const isImage = Boolean(item?.storageKey && /\.(png|jpe?g)$/i.test(item.storageKey));
  const isWord = Boolean(item?.storageKey && /\.docx?$/i.test(item.storageKey));
  const download = item ? downloadUrl(item) : null;
  const fileUrl = item?.storageKey?.startsWith("public/") ? `/api/library/${item.itemType}/${item.id}/file` : item?.sourceUrl ?? "";

  const handleSave = async () => {
    if (!item) return;
    if (!user) {
      navigate(`/signin?returnTo=${encodeURIComponent(readerPath(item))}`);
      return;
    }
    if (!saved) await showAdMoment();
    toggleSave.mutate({ itemType: item.itemType, itemId: item.id });
  };

  const handleShare = async () => {
    await showAdMoment();
    setShareOpen(true);
  };

  const triggerDownload = (href: string) => {
    const link = document.createElement("a");
    link.href = href;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownload = async () => {
    if (!item || !download) return;
    await showAdMoment();
    let decision: { allowed?: boolean; code?: string; reason?: string; limit?: number | null; used?: number; message?: string | null } | null = null;
    try {
      const response = await fetch(`/api/library/${item.itemType}/${item.id}/access`, { credentials: "include", cache: "no-store" });
      decision = await response.json().catch(() => null);
    } catch {
      decision = null;
    }
    if (decision?.allowed) {
      // The download endpoint answers with JSON when storage can't serve the
      // file, and an anchor click would save that JSON as a .pdf.
      const probe = await fetch(`/api/library/${item.itemType}/${item.id}/file`, { method: "HEAD" }).catch(() => null);
      if (probe && !probe.ok) {
        const detail = (await probe.json().catch(() => null)) as { error?: string } | null;
        setActionNotice(detail?.error ?? "This file is not available to download right now. Please try again later.");
        return;
      }
      triggerDownload(download);
      if (!user) {
        setPolicyInfo((current) => current ? { ...current, guestUsed: Math.min(current.guestLimit, current.guestUsed + 1) } : current);
      }
      return;
    }
    if (decision && (decision.code === "signin_required" || decision.code === "subscription_required")) {
      setDownloadGate({
        code: decision.code,
        reason: decision.reason ?? "",
        limit: decision.limit ?? null,
        used: decision.used ?? 0,
        message: decision.message ?? null,
      });
      return;
    }
    // If the check itself failed, let the download route make the final call.
    triggerDownload(download);
  };

  const itemCategory = item && item.category !== "all" ? item.category : "other";
  const categoryAccess = policyInfo?.categories[itemCategory] ?? "inherit";
  const requiresPlus = categoryAccess === "plus" || (categoryAccess === "inherit" && (policyInfo?.mode ?? "free") === "plus");
  const priceMwk = policyInfo?.priceMwk ?? planStatus.data?.priceMwk ?? 5000;
  const signInHref = item ? `/signin?returnTo=${encodeURIComponent(readerPath(item))}` : "/signin";
  const downloadNote = !policyInfo
    ? "Reading is free."
    : subscribed
      ? "Mabuku Plus — unlimited downloads and no ads."
      : requiresPlus
        ? "Reading is free. Downloads of this title are part of Mabuku Plus."
        : policyInfo.mode === "free"
          ? "Downloads are free for everyone during launch."
          : user
            ? `Free downloads on this account: ${policyInfo.memberLimit}. Mabuku Plus unlocks unlimited downloads.`
            : `Free downloads without an account: ${Math.max(0, policyInfo.guestLimit - policyInfo.guestUsed)} of ${policyInfo.guestLimit} left. Sign in for ${policyInfo.memberLimit} more.`;

  const handleSaveRelated = async (entry: LibraryItem) => {
    if (!user) {
      navigate(`/signin?returnTo=${encodeURIComponent(readerPath(entry))}`);
      return;
    }
    if (!savedKeys.has(entry.key)) await showAdMoment();
    toggleSave.mutate({ itemType: entry.itemType, itemId: entry.id });
  };

  const planHref = user
    ? "/dashboard?tab=money&money=plan"
    : `/signin?returnTo=${encodeURIComponent("/dashboard?tab=money&money=plan")}`;

  if (isLoading && !item) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] items-center justify-center py-16">
          <div className="text-center text-muted"><Loader2 className="mx-auto animate-spin" /><p className="mt-3 text-sm">Opening the document…</p></div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] items-center justify-center py-16">
          <div className="max-w-md text-center">
            <h1 className="font-display text-2xl font-semibold text-ink">{error ? "The library could not be loaded." : "That document is not on the shelf."}</h1>
            <p className="mt-3 text-sm leading-6 text-muted">{error ? "Check your connection and try again." : "It may have been unpublished, or the link is old. Browse the library to find the title you need."}</p>
            <Button asChild className="mt-6 bg-green text-white hover:bg-green/90"><Link href="/library">Browse the library</Link></Button>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main key={item.key} className="page-enter container max-w-6xl pb-20 pt-6 sm:pt-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <Link href="/" className="font-semibold text-green underline underline-offset-4">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/library" className="font-semibold text-green underline underline-offset-4">Library</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="line-clamp-1 text-ink">{item.title}</span>
        </nav>

        <header className="mt-4 border-b border-border pb-5">
          <p className="eyebrow">{item.kindLabel}{item.qualification ? ` · ${item.qualification}` : ""} · {item.form}</p>
          <h1 className="mt-2 max-w-4xl font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">{item.title}</h1>
          <p className="mt-2 text-sm text-muted">{item.subject}{item.year ? ` · ${item.year}` : ""}{item.publisher ? ` · ${item.publisher}` : ""}</p>
          <p className="book-stats mt-3">
            <span className="inline-flex items-center gap-1"><Eye size={13} /> {formatCount(item.viewCount)} views</span>
            <span className="inline-flex items-center gap-1"><Download size={13} /> {formatCount(item.downloadCount)} downloads</span>
          </p>
        </header>

        <div className="reader-actions">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleSave} disabled={toggleSave.isPending}>
              {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />} {saved ? "Saved" : "Save"}
            </Button>
            <Button variant="outline" size="sm" onClick={handleShare}><Share2 size={15} /> Share</Button>
            {download && (
              <Button size="sm" className="bg-green text-white hover:bg-green/90" onClick={handleDownload}>
                <Download size={15} /> Download
              </Button>
            )}
            {!hosted && item.sourceUrl && (
              <Button asChild variant="outline" size="sm"><a href={item.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Original source</a></Button>
            )}
          </div>
          {actionNotice && <p className="mt-2 max-w-xl text-xs font-semibold text-ink">{actionNotice}</p>}
          <p className="hidden text-xs text-muted sm:block">{downloadNote}</p>
        </div>

        <section className="mt-5">
          {isPdf && (
            <Suspense fallback={<div className="pdf-stage min-h-[50vh] rounded-2xl border border-border bg-white"><Loader2 size={26} className="animate-spin text-muted" /><p className="mt-3 text-sm text-muted">Opening the reader…</p></div>}>
              <ScrollPdfViewer src={fileUrl} title={item.title} initialPage={initialPage} onProgress={reportProgress} sourceUrl={item.sourceUrl} />
            </Suspense>
          )}
          {hosted && isImage && <div className="reader-image"><img src={fileUrl} alt={item.title} className="mx-auto max-h-full max-w-full" /></div>}
          {hosted && isWord && (
            <div className="empty-state my-2">
              <FileText size={28} className="mx-auto text-muted" />
              <p className="mt-3 font-semibold text-ink">This paper is a Word document.</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">It cannot be shown in the browser reader, but it opens normally in Microsoft Word or Google Docs. Use Download to save a copy.</p>
            </div>
          )}
          {!hosted && (
            <div className="empty-state my-2">
              <Info size={28} className="mx-auto text-muted" />
              <p className="mt-3 font-semibold text-ink">No hosted copy for this record.</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{fileUrl ? "This record links to the original publisher. Use the source link above to read it there." : "This catalogue entry has no approved file attached yet. Use the original source link when one is available."}</p>
            </div>
          )}
        </section>

        {item.description && <p className="mt-5 max-w-3xl text-sm leading-7 text-muted">{item.description}</p>}
        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted"><Info size={13} className="mt-0.5 shrink-0" /> {hosted ? "Hosted after rights review and moderation." : "Source-linked: the original site controls access."}</p>

        <RatingCard itemTitle={item.title} />

        {related.length > 0 && (
          <section className="mt-14">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="eyebrow">Keep studying</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ink">You would also love these books</h2>
              </div>
              <Link href={`/library?q=${encodeURIComponent(item.subject)}`} className="text-sm font-semibold text-green underline underline-offset-4">More in {item.subject}</Link>
            </div>
            <div className="book-grid mt-6">
              {related.map((entry) => (
                <BookCard key={entry.key} item={entry} saved={savedKeys.has(entry.key)} busy={openingKey === entry.key} onOpen={(next) => { setOpeningKey(next.key); navigate(readerPath(next)); }} onToggleSave={handleSaveRelated} onShare={(next) => { void showAdMoment().then(() => setShareItem(next)); }} />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />

      {shareOpen && <ShareDialog item={item} onClose={() => setShareOpen(false)} />}
      {shareItem && <ShareDialog item={shareItem} onClose={() => setShareItem(null)} />}

      {downloadGate && (
        <ModalShell onClose={() => setDownloadGate(null)} labelledBy="download-gate-title" maxWidth="max-w-lg">
          <div className="flex items-start justify-between gap-4">
            <div className="flex size-12 items-center justify-center rounded-full bg-green/10 text-green"><BadgeCheck size={22} /></div>
          </div>
          {downloadGate.code === "signin_required" ? (
            <>
              <h2 id="download-gate-title" className="mt-4 font-display text-2xl font-semibold text-ink">Get more free downloads</h2>
              <p className="mt-3 text-sm leading-6 text-muted">You have used your {downloadGate.limit ?? policyInfo?.guestLimit ?? 2} free downloads. Create a free account and get {policyInfo?.memberLimit ?? 2} more, or get Mabuku Plus for unlimited downloads.</p>
              <p className="mt-2 text-sm leading-6 text-muted">If you keep browsing without signing in, we will show a few sponsored messages to keep the library free.</p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button asChild className="bg-green text-white hover:bg-green/90"><Link href={signInHref}>Sign in or create an account</Link></Button>
                <Button variant="outline" onClick={() => { enableForcedAds(); setDownloadGate(null); void showAdMoment(true); }}>Keep browsing without signing in</Button>
              </div>
            </>
          ) : (
            <>
              <h2 id="download-gate-title" className="mt-4 font-display text-2xl font-semibold text-ink">{downloadGate.reason === "member_limit" ? "You have reached your free downloads" : "Downloads are part of Mabuku Plus"}</h2>
              <p className="mt-3 text-sm leading-6 text-muted">{downloadGate.reason === "member_limit"
                ? `You have used your ${downloadGate.limit ?? policyInfo?.memberLimit ?? 2} free downloads. Mabuku Plus gives you unlimited downloads and removes every ad for MK ${priceMwk.toLocaleString("en-US")} a month.`
                : `Mabuku Plus costs MK ${priceMwk.toLocaleString("en-US")} for 30 days. It gives you unlimited downloads of hosted books and removes every ad on the site and in the app.`}</p>
              <p className="mt-2 text-sm leading-6 text-muted">Reading this book here stays free — you can keep scrolling without paying.</p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button asChild className="bg-green text-white hover:bg-green/90"><Link href={planHref}>See Mabuku Plus</Link></Button>
                <Button variant="outline" onClick={() => setDownloadGate(null)}>Keep reading</Button>
              </div>
            </>
          )}
        </ModalShell>
      )}
    </div>
  );
}
