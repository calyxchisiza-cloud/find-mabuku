import { Bookmark, BookmarkCheck, Download, ExternalLink, Eye, Info, Loader2, Share2, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { downloadUrl, formatCount, hostedIsPdf, readerUrl, type LibraryItem } from "./catalog";
import { ModalShell } from "./ModalShell";

const PdfViewer = lazy(() => import("./PdfViewer").then((module) => ({ default: module.PdfViewer })));

export function ReaderModal({ item, saved, initialPage, onClose, onToggleSave, onShare }: { item: LibraryItem; saved?: boolean; initialPage?: number; onClose: () => void; onToggleSave: (item: LibraryItem) => void; onShare: (item: LibraryItem) => void }) {
  const fileUrl = readerUrl(item);
  const download = downloadUrl(item);
  const hosted = Boolean(item.storageKey?.startsWith("public/"));
  const isPdf = hostedIsPdf(item);
  const utils = trpc.useUtils();
  const { user } = useAuth();
  const counted = useRef(false);
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordView = trpc.library.recordView.useMutation({
    onSuccess: () => {
      void utils.papers.list.invalidate();
      void utils.resources.list.invalidate();
    },
  });
  const saveProgress = trpc.library.saveProgress.useMutation({
    onSuccess: () => { void utils.dashboard.summary.invalidate(); },
  });

  useEffect(() => {
    if (!hosted || counted.current) return;
    counted.current = true;
    recordView.mutate({ itemType: item.itemType, itemId: item.id });
    // Count a view once per reader session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.key]);

  useEffect(() => {
    return () => { if (progressTimer.current) clearTimeout(progressTimer.current); };
  }, []);

  const reportProgress = (page: number, totalPages: number) => {
    if (!user) return;
    if (progressTimer.current) clearTimeout(progressTimer.current);
    progressTimer.current = setTimeout(() => {
      saveProgress.mutate({ itemType: item.itemType, itemId: item.id, page, totalPages });
    }, 2200);
  };

  return (
    <ModalShell onClose={onClose} labelledBy="reader-title" maxWidth="max-w-5xl">
      <div className="flex items-start justify-between gap-5 border-b border-border pb-5">
        <div>
          <p className="eyebrow">{item.kindLabel}{item.qualification ? ` · ${item.qualification}` : ""} · {item.form}</p>
          <h2 id="reader-title" className="mt-2 font-display text-2xl font-semibold text-ink">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">{item.subject}{item.year ? ` · ${item.year}` : ""}{item.publisher ? ` · ${item.publisher}` : ""}</p>
          <p className="book-stats mt-2">
            <span className="inline-flex items-center gap-1"><Eye size={13} /> {formatCount(item.viewCount)} views</span>
            <span className="inline-flex items-center gap-1"><Download size={13} /> {formatCount(item.downloadCount)} downloads</span>
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close reader"><X size={18} /></Button>
      </div>

      {isPdf && (
        <Suspense fallback={<div className="pdf-viewer mt-5"><div className="pdf-stage h-[40vh]"><Loader2 size={26} className="animate-spin text-muted" /><p className="mt-3 text-sm text-muted">Opening the reader…</p></div></div>}>
          <PdfViewer src={fileUrl} title={item.title} initialPage={initialPage} onProgress={reportProgress} sourceUrl={item.sourceUrl} />
        </Suspense>
      )}
      {hosted && !isPdf && <div className="reader-image mt-5"><img src={fileUrl} alt={item.title} className="mx-auto max-h-full max-w-full" /></div>}
      {!hosted && (
        <div className="empty-state my-6">
          <Info size={28} className="mx-auto text-muted" />
          <p className="mt-3 font-semibold text-ink">No hosted copy for this record.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{fileUrl ? "This record links to the original publisher. Use the source link below to read it there." : "This catalogue entry has no approved file attached yet. Use the original source link when one is available."}</p>
        </div>
      )}

      {item.description && <p className="mt-5 text-sm leading-6 text-muted">{item.description}</p>}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted"><Info size={14} /> {hosted ? "Hosted after rights review and moderation." : "Source-linked: the original site controls access."}</div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onToggleSave(item)}>
            {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />} {saved ? "Saved" : "Save"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onShare(item)}><Share2 size={15} /> Share</Button>
          {download && <Button asChild size="sm" className="bg-green text-white hover:bg-green/90"><a href={download} download><Download size={15} /> Download</a></Button>}
          {!hosted && item.sourceUrl && <Button asChild variant="outline" size="sm"><a href={item.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Original source</a></Button>}
        </div>
      </div>
    </ModalShell>
  );
}
