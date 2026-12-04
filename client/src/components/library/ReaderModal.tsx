import { Bookmark, BookmarkCheck, Download, ExternalLink, Info, Maximize2, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readerUrl, type LibraryItem } from "./catalog";
import { ModalShell } from "./ModalShell";

export function ReaderModal({ item, saved, onClose, onToggleSave, onShare }: { item: LibraryItem; saved?: boolean; onClose: () => void; onToggleSave: (item: LibraryItem) => void; onShare: (item: LibraryItem) => void }) {
  const fileUrl = readerUrl(item);
  const hosted = Boolean(item.storageKey?.startsWith("public/"));
  return (
    <ModalShell onClose={onClose} labelledBy="reader-title" maxWidth="max-w-5xl">
      <div className="flex items-start justify-between gap-5 border-b border-border pb-5">
        <div>
          <p className="eyebrow">{item.kindLabel}{item.qualification ? ` · ${item.qualification}` : ""} · {item.form}</p>
          <h2 id="reader-title" className="mt-2 font-display text-2xl font-semibold text-ink">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">{item.subject}{item.year ? ` · ${item.year}` : ""}{item.publisher ? ` · ${item.publisher}` : ""}</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close reader"><X size={18} /></Button>
      </div>

      {fileUrl ? (
        <div className="reader-frame mt-5"><iframe title={`${item.title} viewer`} src={fileUrl} /></div>
      ) : (
        <div className="empty-state my-6">
          <Info size={28} className="mx-auto text-muted" />
          <p className="mt-3 font-semibold text-ink">No hosted copy for this record.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">This catalogue entry has no approved file attached yet. Use the original source link when one is available.</p>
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
          {hosted && <Button asChild size="sm" className="bg-green text-white hover:bg-green/90"><a href={fileUrl} target="_blank" rel="noreferrer"><Maximize2 size={15} /> Full document</a></Button>}
          {!hosted && item.sourceUrl && <Button asChild variant="outline" size="sm"><a href={item.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Original source</a></Button>}
          {hosted && <Button asChild variant="outline" size="sm"><a href={fileUrl} download><Download size={15} /> Download</a></Button>}
        </div>
      </div>
    </ModalShell>
  );
}
