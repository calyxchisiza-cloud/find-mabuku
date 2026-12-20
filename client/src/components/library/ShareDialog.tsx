import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { publicUrl } from "@/lib/site";
import { readerUrl, type LibraryItem } from "./catalog";
import { ModalShell } from "./ModalShell";

export function ShareDialog({ item, onClose }: { item: LibraryItem; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = publicUrl(`/read/${item.itemType}/${item.id}`);
  const message = `${item.title} — free on Find Mabuku, Malawi's learning library`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link. Copy it from the field instead.");
    }
  };

  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: item.title, text: message, url: link });
      } catch {
        /* user dismissed the share sheet */
      }
      return;
    }
    await copy();
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`;
  const fileUrl = readerUrl(item);

  return (
    <ModalShell onClose={onClose} labelledBy="share-title" maxWidth="max-w-lg">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Share this resource</p>
          <h2 id="share-title" className="mt-2 font-display text-2xl font-semibold text-ink">{item.title}</h2>
          <p className="mt-1 text-sm text-muted">{item.kindLabel} · {item.subject} · {item.form}</p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close share dialog"><X size={18} /></Button>
      </div>

      <div className="mt-5 flex items-center gap-2 rounded-xl border border-border bg-paper p-2">
        <input readOnly value={link} aria-label="Shareable link" className="min-w-0 flex-1 bg-transparent px-2 text-xs text-muted outline-none" onFocus={(event) => event.currentTarget.select()} />
        <Button size="sm" onClick={copy} className="rounded-[9px] bg-ink text-white hover:bg-ink/90">{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}</Button>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline" className="justify-start"><a href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={16} /> Share on WhatsApp</a></Button>
        <Button variant="outline" onClick={nativeShare} className="justify-start"><Share2 size={16} /> Share via device</Button>
        {fileUrl && <Button asChild variant="outline" className="justify-start"><a href={fileUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Open the file</a></Button>}
        {item.sourceUrl && <Button asChild variant="outline" className="justify-start"><a href={item.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Original source</a></Button>}
      </div>

      <p className="mt-4 text-xs leading-5 text-muted">Anyone with this link can open the resource in the library. Shared links never require an account to read.</p>
    </ModalShell>
  );
}
