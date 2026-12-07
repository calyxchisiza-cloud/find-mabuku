import { useMemo, useState } from "react";
import { BookOpen, Download, Loader2, Lock, Search, ShoppingBag, Store, Wallet, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";

const itemTypes = [
  { id: "all", label: "Everything" },
  { id: "book", label: "Books" },
  { id: "pamphlet", label: "Pamphlets" },
  { id: "paper", label: "Papers" },
  { id: "notes", label: "Notes" },
] as const;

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

type Listing = {
  id: number;
  title: string;
  itemType: string;
  description: string | null;
  subject: string;
  qualification: string | null;
  form: string | null;
  priceMwk: number;
  sellerName: string;
  purchaseCount: number;
  purchased: boolean;
  ownedByMe: boolean;
  createdAt: Date | string;
};

function ListingCover({ listing, className }: { listing: Listing; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6f3b2b] via-[#8d4a34] to-[#b06a4a] ${className ?? ""}`}>
      {!broken ? (
        <img
          src={`/api/market/${listing.id}/cover`}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-4 text-[#f7ead6]">
          <span className="text-[10px] font-bold uppercase tracking-[.16em] opacity-80">{typeLabel[listing.itemType] ?? "Book"}</span>
          <div>
            <span className="block font-display text-2xl font-semibold leading-tight">{initials(listing.title)}</span>
            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wider opacity-80">{listing.subject}</span>
          </div>
        </div>
      )}
      <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
        {typeLabel[listing.itemType] ?? "Book"}
      </span>
    </div>
  );
}

export default function ShopPage() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [type, setType] = useState<(typeof itemTypes)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const id = Number(new URLSearchParams(window.location.search).get("item"));
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const [discountCode, setDiscountCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const utils = trpc.useUtils();

  useSeo({
    title: "Mabuku Shop — Buy and sell textbooks, pamphlets and papers | Find Mabuku",
    description: "Buy study material from Malawian teachers and students, or sell your own book, pamphlet or paper. Pay with Airtel Money or TNM Mpamba.",
    canonicalPath: "/shop",
  });

  const list = trpc.marketplace.list.useQuery({
    itemType: type === "all" ? undefined : type,
    query: search || undefined,
    limit: 60,
  });
  const detail = trpc.marketplace.detail.useQuery({ id: selectedId ?? 0 }, { enabled: Boolean(selectedId) });
  const wallet = trpc.wallet.summary.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const quoteQuery = trpc.marketplace.quote.useQuery(
    { id: selectedId ?? 0, code: appliedCode },
    { enabled: Boolean(user && user.role !== "admin" && selectedId && appliedCode.trim().length >= 3), retry: false, refetchOnWindowFocus: false },
  );
  const quote = quoteQuery.data ?? null;

  const openListing = (id: number) => {
    setSelectedId(id);
    setDiscountCode("");
    setAppliedCode("");
  };

  const purchase = trpc.marketplace.purchase.useMutation({
    onSuccess: async (result) => {
      toast.success(result.alreadyPurchased ? "You already own this book." : "Purchase complete — it is now in your account.");
      setDiscountCode("");
      setAppliedCode("");
      await Promise.all([utils.marketplace.list.invalidate(), utils.marketplace.detail.invalidate(), utils.wallet.summary.invalidate()]);
      if (selectedId) void detail.refetch();
    },
    onError: (error) => toast.error(error.message),
  });

  const listings = (list.data ?? []) as Listing[];
  const selected = selectedId ? (detail.data as Listing | undefined) : undefined;
  const isAdmin = user?.role === "admin";
  const balance = wallet.data?.balanceMwk ?? 0;
  const payable = quote && selected ? quote.finalMwk : selected?.priceMwk ?? 0;

  const handleBuy = async () => {
    if (!selected) return;
    if (!user) {
      setLocation(`/signin?returnTo=${encodeURIComponent("/shop")}`);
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
    await purchase.mutateAsync({ id: selected.id, code: quote ? appliedCode.trim() : undefined });
  };

  const openFile = (listing: Listing) => {
    window.open(`/api/market/${listing.id}/file`, "_blank", "noopener");
  };

  const total = listings.length;
  const cheapest = useMemo(() => (listings.length ? Math.min(...listings.map((entry) => entry.priceMwk)) : 0), [listings]);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main>
        <section className="page-hero">
          <div className="container flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow">Mabuku shop</p>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Books sold by people who know them.</h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
                Textbooks, pamphlets, revision papers and notes from Malawian teachers, students and schools. Pay with Airtel Money or TNM Mpamba from your Mabuku wallet. Sellers keep 90% of every sale.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="pill">{total} live listing{total === 1 ? "" : "s"}</span>
                {cheapest > 0 && <span className="pill">From {mwk(cheapest)}</span>}
                <span className="pill">Instant delivery</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/account?tab=selling">
                <Button className="bg-green text-white hover:bg-green/90"><Store size={16} /> Sell your material</Button>
              </Link>
              <Link href="/account?tab=wallet">
                <Button variant="outline"><Wallet size={16} /> {user ? mwk(balance) : "Open wallet"}</Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="container py-8">
          <div className="flex flex-col gap-3 rounded-3xl border border-border bg-white p-4 shadow-[0_14px_36px_rgba(23,32,29,.05)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {itemTypes.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setType(entry.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition ${type === entry.id ? "bg-green text-white" : "bg-paper text-muted hover:text-ink"}`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(query.trim());
              }}
              className="flex w-full items-center gap-2 rounded-full border border-border bg-paper px-3 py-1.5 sm:w-auto"
            >
              <Search size={14} className="text-muted" />
              <input
                aria-label="Search the shop"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search title or subject..."
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted/70 sm:w-52"
              />
              {search && (
                <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setSearch(""); }} className="text-muted hover:text-ink">
                  <X size={14} />
                </button>
              )}
            </form>
          </div>

          {list.isLoading ? (
            <div className="flex items-center justify-center py-20 text-muted"><Loader2 className="animate-spin" /></div>
          ) : listings.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-border bg-white/60 px-6 py-16 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green/10 text-green"><ShoppingBag size={26} /></div>
              <h2 className="mt-4 font-display text-2xl font-semibold text-ink">No paid listings here yet</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                {search ? "Nothing matches that search. Try another title or subject." : "Be the first to sell a book, pamphlet or set of papers. Upload the PDF, set your price, and buyers can pay instantly."}
              </p>
              <Link href="/account?tab=selling" className="mt-5 inline-block">
                <Button className="bg-green text-white hover:bg-green/90"><Store size={16} /> Start selling</Button>
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {listings.map((listing) => (
                <article key={listing.id} className="group flex flex-col overflow-hidden rounded-3xl border border-border bg-white shadow-[0_10px_28px_rgba(23,32,29,.04)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_42px_rgba(23,32,29,.08)]">
                  <button type="button" onClick={() => openListing(listing.id)} className="p-3 text-left" aria-label={`Open ${listing.title}`}>
                    <ListingCover listing={listing} className="aspect-[3/4]" />
                  </button>
                  <div className="flex flex-1 flex-col p-4 pt-1">
                    <p className="text-[10px] font-bold uppercase tracking-[.14em] text-muted">{listing.subject}{listing.form ? ` · ${listing.form}` : ""}</p>
                    <h3 className="mt-1 line-clamp-2 font-display text-[16px] font-semibold leading-snug text-ink">{listing.title}</h3>
                    <p className="mt-1 line-clamp-1 text-xs text-muted">by {listing.sellerName}</p>
                    <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                      <div>
                        <p className="font-display text-xl font-semibold text-ink">{mwk(listing.priceMwk)}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{listing.purchaseCount} sold</p>
                      </div>
                      {listing.purchased || listing.ownedByMe ? (
                        <Button size="sm" variant="outline" onClick={() => openFile(listing)}><BookOpen size={14} /> Open</Button>
                      ) : (
                        <Button size="sm" className="bg-ink text-white hover:bg-ink/90" onClick={() => openListing(listing.id)}>View</Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="container pb-14">
          <div className="rounded-3xl bg-green px-6 py-8 text-white sm:px-10">
            <div className="grid gap-6 md:grid-cols-[1.5fr_1fr] md:items-center">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">For sellers</p>
                <h2 className="mt-2 font-display text-3xl font-semibold">Turn your notes into income.</h2>
                <p className="mt-3 max-w-xl text-sm leading-7 text-white/70">
                  Upload a PDF, set your price and keep 90% of every sale. Earnings land in your Mabuku wallet and you can withdraw to Airtel Money or TNM Mpamba. You confirm that you own the rights to everything you sell.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                <Link href="/account?tab=selling"><Button className="bg-[#f4c95d] text-ink hover:bg-[#f4c95d]/90"><Store size={16} /> Open seller tools</Button></Link>
                <Link href="/how-it-works"><Button variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10">How payouts work</Button></Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />

      {selectedId && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={selected?.title ?? "Listing"}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-paper p-5 shadow-2xl sm:rounded-3xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <p className="eyebrow">Mabuku shop</p>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Close" className="rounded-full bg-white p-2 text-muted shadow-sm hover:text-ink"><X size={18} /></button>
            </div>
            {detail.isLoading || !selected ? (
              <div className="flex items-center justify-center py-20 text-muted"><Loader2 className="animate-spin" /></div>
            ) : (
              <div className="mt-4 grid gap-6 sm:grid-cols-[220px_1fr]">
                <ListingCover listing={selected} className="aspect-[3/4] w-full max-w-[220px]" />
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
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => openFile(selected)}><BookOpen size={14} /> Read</Button>
                          <Button size="sm" className="bg-green text-white hover:bg-green/90" onClick={() => { window.location.href = `/api/market/${selected.id}/download`; }}><Download size={14} /> Download</Button>
                        </div>
                      ) : (
                        <Button className="bg-green text-white hover:bg-green/90" onClick={handleBuy} disabled={purchase.isPending}>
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
                  {!user && <p className="mt-2 text-xs text-muted"><Link href={`/signin?returnTo=${encodeURIComponent("/shop")}`} className="font-semibold text-green underline underline-offset-4">Sign in</Link> or create an account to buy and read.</p>}
                  {user && (user.role === "admin" ? <p className="mt-2 text-xs text-muted">Admin accounts can view records but cannot buy.</p> : <p className="mt-2 text-xs text-muted">Wallet balance: <span className="font-semibold text-ink">{mwk(balance)}</span> · <Link href="/account?tab=wallet" className="font-semibold text-green underline underline-offset-4">Top up</Link></p>)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
