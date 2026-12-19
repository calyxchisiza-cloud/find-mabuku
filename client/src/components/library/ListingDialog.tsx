import { useState } from "react";
import { BookOpen, Loader2, Lock, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { DownloadSwitch } from "@/components/library/DownloadSwitch";

type Listing = {
  id: number;
  title: string;
  itemType: string;
  description: string | null;
  subject: string;
  priceMwk: number;
  sellerName: string;
  purchased: boolean;
  ownedByMe: boolean;
};

const typeLabel: Record<string, string> = {
  book: "Book",
  pamphlet: "Pamphlet",
  paper: "Paper",
  notes: "Notes",
  other: "Study material",
};

function mwk(amount: number) {
  return `MK ${amount.toLocaleString("en-US")}`;
}

function initials(title: string) {
  return title.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("");
}

function DialogCover({ listing }: { listing: Listing }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative aspect-[3/4] w-full max-w-[220px] overflow-hidden rounded-2xl bg-gradient-to-br from-[#6f3b2b] via-[#8d4a34] to-[#b06a4a]">
      {!broken ? (
        <img src={`/api/market/${listing.id}/cover`} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-4 text-[#f7ead6]">
          <span className="text-[10px] font-bold uppercase tracking-[.16em] opacity-80">{typeLabel[listing.itemType] ?? "Book"}</span>
          <div>
            <span className="block font-display text-2xl font-semibold leading-tight">{initials(listing.title)}</span>
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wider opacity-80">{listing.subject}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function ListingDialog({ listingId, onClose }: { listingId: number; onClose: () => void }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [discountCode, setDiscountCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [confirmBuy, setConfirmBuy] = useState(false);

  const detail = trpc.marketplace.detail.useQuery({ id: listingId }, { retry: false });
  const wallet = trpc.wallet.summary.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const quoteQuery = trpc.marketplace.quote.useQuery(
    { id: listingId, code: appliedCode },
    { enabled: Boolean(user && user.role !== "admin" && appliedCode.trim().length >= 3), retry: false, refetchOnWindowFocus: false },
  );
  const quote = quoteQuery.data ?? null;
  const purchase = trpc.marketplace.purchase.useMutation({
    onSuccess: async (result) => {
      toast.success(result.alreadyPurchased ? "You already own this book." : "Purchase complete — it is now in your account.");
      setDiscountCode("");
      setAppliedCode("");
      await Promise.all([utils.marketplace.list.invalidate(), utils.marketplace.detail.invalidate(), utils.wallet.summary.invalidate()]);
      void detail.refetch();
    },
    onError: (error) => toast.error(error.message),
  });

  const selected = detail.data as Listing | undefined;
  const isAdmin = user?.role === "admin";
  const balance = wallet.data?.balanceMwk ?? 0;
  const payable = quote && selected ? quote.finalMwk : selected?.priceMwk ?? 0;

  const handleMarketDownload = async () => {
    if (!selected) return false;
    const response = await fetch(`/api/market/${selected.id}/download`, { credentials: "include" }).catch(() => null);
    if (!response || !response.ok) {
      const detail = response ? await response.json().catch(() => null) as { error?: string } | null : null;
      toast.error(detail?.error ?? "This file is not available to download right now. Please try again later.");
      return false;
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${selected.title}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  };

  const startBuy = () => {
    if (!selected) return;
    if (!user) {
      setLocation(`/signin?returnTo=${encodeURIComponent("/library")}`);
      return;
    }
    if (isAdmin) {
      toast.error("Admin accounts cannot buy. Use a normal learner account.");
      return;
    }
    if (balance < payable) {
      toast.error(`Your wallet has ${mwk(balance)}. Top up ${mwk(payable - balance)} to buy this book.`);
      setLocation("/account?tab=wallet");
      return;
    }
    setConfirmBuy(true);
  };

  const handleBuy = async () => {
    if (!selected) return;
    await purchase.mutateAsync({ id: selected.id, code: quote ? appliedCode.trim() : undefined });
    setConfirmBuy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={selected?.title ?? "Book for sale"}>
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-paper p-5 shadow-2xl sm:rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <p className="eyebrow">Book for sale</p>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-white p-2 text-muted shadow-sm hover:text-ink"><X size={18} /></button>
        </div>
        {detail.isLoading || !selected ? (
          <div className="flex items-center justify-center py-20 text-muted"><Loader2 className="animate-spin" /></div>
        ) : (
          <div className="mt-4 grid gap-6 sm:grid-cols-[220px_1fr]">
            <DialogCover listing={selected} />
            <div className="flex flex-col">
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted">{typeLabel[selected.itemType] ?? "Book"} · {selected.subject}</p>
              <h2 className="mt-1 font-display text-2xl font-semibold leading-tight text-ink">{selected.title}</h2>
              <p className="mt-1 text-sm text-muted">Sold by {selected.sellerName}</p>
              <p className="mt-4 whitespace-pre-line text-sm leading-7 text-ink/80">{selected.description || "The seller has not added a description yet."}</p>
              <div className="mt-5 rounded-2xl border border-border bg-white p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{quote ? "Your price" : "Price"}</p>
                    <div className="flex items-baseline gap-2">
                      <p className="font-display text-2xl font-semibold text-ink">{mwk(quote ? quote.finalMwk : selected.priceMwk)}</p>
                      {quote && <p className="text-xs text-muted line-through">{mwk(selected.priceMwk)}</p>}
                    </div>
                  </div>
                  {selected.purchased || selected.ownedByMe ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => window.open(`/api/market/${selected.id}/file`, "_blank", "noopener")}><BookOpen size={14} /> Read</Button>
                      <DownloadSwitch
                        onDownload={handleMarketDownload}
                        onOpen={() => window.open(`/api/market/${selected.id}/file`, "_blank", "noopener")}
                      />
                    </div>
                  ) : (
                    <Button className="bg-green text-white hover:bg-green/90" onClick={startBuy} disabled={purchase.isPending}>
                      {purchase.isPending ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />} Buy with wallet
                    </Button>
                  )}
                </div>
                {!selected.purchased && !selected.ownedByMe && user && !isAdmin && (
                  <div className="mt-3 border-t border-border pt-3">
                    <div className="flex gap-2">
                      <input
                        className="h-10 w-full rounded-xl border border-border bg-paper px-3 text-sm uppercase text-ink outline-none focus:border-green"
                        value={discountCode}
                        onChange={(event) => setDiscountCode(event.target.value.toUpperCase())}
                        placeholder="Discount code"
                        maxLength={32}
                      />
                      <Button type="button" variant="outline" size="sm" className="h-10 shrink-0" onClick={() => setAppliedCode(discountCode.trim())} disabled={discountCode.trim().length < 3 || quoteQuery.isFetching}>
                        {quoteQuery.isFetching ? <Loader2 size={14} className="animate-spin" /> : "Apply"}
                      </Button>
                    </div>
                    {quote && <p className="mt-1.5 text-[11px] font-semibold text-green">{quote.label} applied — you pay {mwk(quote.finalMwk)}.</p>}
                    {quoteQuery.error && appliedCode ? <p className="mt-1.5 text-[11px] font-bold text-red-600">{quoteQuery.error.message}</p> : null}
                  </div>
                )}
              </div>
              {!user && <p className="mt-2 text-xs text-muted"><Link href={`/signin?returnTo=${encodeURIComponent("/library")}`} className="font-semibold text-green underline underline-offset-4">Sign in</Link> or create an account to buy and read.</p>}
              {user && (user.role === "admin" ? <p className="mt-2 text-xs text-muted">Admin accounts can view records but cannot buy.</p> : <p className="mt-2 text-xs text-muted">Wallet balance: <span className="font-semibold text-ink">{mwk(balance)}</span> · <Link href="/account?tab=wallet" className="font-semibold text-green underline underline-offset-4">Top up</Link></p>)}
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmBuy}
        title="Buy this book?"
        description={selected ? `This takes ${mwk(payable)} from your wallet for “${selected.title}”.` : "This takes the price from your wallet."}
        confirmLabel="Yes, buy"
        pending={purchase.isPending}
        onConfirm={() => { void handleBuy(); }}
        onClose={() => { if (!purchase.isPending) setConfirmBuy(false); }}
      />
    </div>
  );
}
