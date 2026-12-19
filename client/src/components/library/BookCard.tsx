import { ArrowUpRight, Bookmark, BookmarkCheck, Download, ExternalLink, Eye, Loader2, Share2, Store } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { CoverImage } from "./CoverImage";
import { coverTone, formatCount, initials, publisherHref, type LibraryItem } from "./catalog";
import { PublisherAvatar } from "./PublisherAvatar";

function mwk(amount: number) {
  return `MK ${amount.toLocaleString("en-US")}`;
}

export function BookCard({ item, saved, busy, onOpen, onToggleSave, onShare }: { item: LibraryItem; saved?: boolean; busy?: boolean; onOpen: (item: LibraryItem) => void; onToggleSave: (item: LibraryItem) => void; onShare: (item: LibraryItem) => void }) {
  const meta = [item.form, item.year ? String(item.year) : null].filter(Boolean).join(" · ");
  const paid = item.priceMwk != null;
  const unlocked = Boolean(item.purchased || item.ownedByMe);
  return (
    <article className="book-card group">
      <button type="button" onClick={() => onOpen(item)} disabled={busy} className={`book-cover ${coverTone(item)}`} aria-label={`${paid && !unlocked ? "Buy" : "Open"} ${item.title}`} aria-busy={busy}>
        <span className="book-monogram" aria-hidden="true">{initials(item.title)}</span>
        <span className="book-cover-top">
          <span className="book-kind">{item.kindLabel}</span>
          {item.qualification && <span className="book-cover-sector">{item.qualification}</span>}
        </span>
        <span className="book-cover-title">{item.title}</span>
        <span className="book-cover-meta">{item.subject} · {item.form}</span>
        <CoverImage item={item} />
        {paid && <span className="absolute right-2.5 top-2.5 rounded-full bg-[#f4c95d] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink shadow-sm">{unlocked ? "Owned" : mwk(item.priceMwk!)}</span>}
        {busy && <span className="book-cover-busy"><Loader2 size={16} className="animate-spin" /> Opening</span>}
      </button>
      <div className="flex flex-1 flex-col p-2.5 sm:p-3.5">
        <h3 className="line-clamp-2 font-display text-[13px] font-semibold leading-snug text-ink sm:text-[15px]">{item.title}</h3>
        <p className="mt-1 text-[10px] font-semibold uppercase tracking-[.1em] text-muted sm:text-[11px]">{meta || item.subject}</p>
        {item.publisher && (
          <Link href={publisherHref(item)} className="mt-1 inline-flex max-w-full items-center gap-1.5 text-[11px] text-muted hover:text-green" onClick={(event) => event.stopPropagation()}>
            <PublisherAvatar name={item.publisher} src={item.uploaderAvatarUrl} size="xs" />
            <span className="line-clamp-1">Published by {item.publisher}</span>
          </Link>
        )}
        {paid ? (
          <div className="book-stats mt-1">
            <span className="inline-flex items-center gap-1"><Store size={11} /> {item.sellerName ?? "Seller"}</span>
            <span className="font-semibold text-ink">{unlocked ? "Purchased" : mwk(item.priceMwk!)}</span>
          </div>
        ) : (
          <div className="book-stats mt-1">
            <span className="inline-flex items-center gap-1" title={`${item.viewCount} views`}><Eye size={11} /> {formatCount(item.viewCount)}</span>
            {!item.storageKey && item.sourceUrl ? (
              <span className="inline-flex items-center gap-1" title={`No hosted copy — opens ${item.sourceLabel ?? "the original source"}`}><ExternalLink size={11} /> Source link</span>
            ) : (
              <span className="inline-flex items-center gap-1" title={`${item.downloadCount} downloads`}><Download size={11} /> {formatCount(item.downloadCount)}</span>
            )}
          </div>
        )}
        <div className="mt-auto flex items-center gap-1.5 pt-3">
          <Button size="sm" onClick={() => onOpen(item)} className="flex-1 bg-ink text-white hover:bg-ink/90">
            {paid && !unlocked ? "Buy" : "Open"} <ArrowUpRight size={14} />
          </Button>
          {!paid && (
            <>
              <button type="button" onClick={() => onToggleSave(item)} aria-label={saved ? `Remove ${item.title} from saved` : `Save ${item.title}`} title={saved ? "Saved" : "Save to dashboard"} className={`book-action ${saved ? "book-action-saved" : ""}`}>
                {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
              </button>
              <button type="button" onClick={() => onShare(item)} aria-label={`Share ${item.title}`} title="Share" className="book-action hidden sm:inline-flex">
                <Share2 size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
