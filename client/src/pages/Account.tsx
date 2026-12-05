import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, Banknote, BookOpen, Download, Loader2, Phone, Store, UploadCloud, Wallet as WalletIcon } from "lucide-react";
import { Link, useSearch } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useSeo } from "@/lib/seo";

const operators = [
  { id: "airtel", label: "Airtel Money" },
  { id: "tnm", label: "TNM Mpamba" },
] as const;

const tabs = [
  { id: "wallet", label: "Wallet", icon: WalletIcon },
  { id: "subscription", label: "Subscription", icon: BadgeCheck },
  { id: "selling", label: "Selling", icon: Store },
] as const;

type TabId = (typeof tabs)[number]["id"];

function mwk(amount: number) {
  return `MK ${amount.toLocaleString("en-US")}`;
}

function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

const kindLabels: Record<string, string> = {
  topup: "Wallet top-up",
  purchase: "Book purchase",
  sale: "Sale earning",
  withdrawal: "Withdrawal",
  withdrawal_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green";

export default function AccountPage() {
  const { user, loading, logout } = useAuth();
  const search = useSearch();
  const requested = useMemo(() => new URLSearchParams(search).get("tab"), [search]);
  const initialTab: TabId = requested === "subscription" || requested === "selling" ? requested : "wallet";
  const [tab, setTab] = useState<TabId>(initialTab);
  const utils = trpc.useUtils();

  useSeo({
    title: "Your account — Wallet, subscription and selling | Find Mabuku",
    description: "Top up your Mabuku wallet, subscribe for ad-free downloads, sell books and withdraw earnings to Airtel Money or TNM Mpamba.",
    canonicalPath: "/account",
  });

  useEffect(() => {
    if (requested === "subscription" || requested === "selling") setTab(requested);
  }, [requested]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-paper text-muted"><Loader2 className="animate-spin" /></div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
          <WalletIcon size={32} className="text-green" />
          <h1 className="mt-4 font-display text-3xl font-semibold">Sign in to open your account</h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted">Your wallet, subscription and seller tools live here.</p>
          <div className="mt-6 flex gap-2">
            <Link href={`/signin?returnTo=${encodeURIComponent("/account")}`}><Button className="bg-green text-white hover:bg-green/90">Sign in</Button></Link>
            <Link href="/shop"><Button variant="outline">Visit the shop</Button></Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (user.role === "admin") {
    return (
      <div className="min-h-screen bg-paper text-ink">
        <SiteHeader />
        <main className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
          <BadgeCheck size={32} className="text-green" />
          <h1 className="mt-4 font-display text-3xl font-semibold">This is the learner account area</h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-muted">Admin accounts only perform administrative work. Revenue, deposits and withdrawals are in the admin console.</p>
          <div className="mt-6 flex gap-2">
            <Link href="/admin"><Button className="bg-green text-white hover:bg-green/90">Open admin console</Button></Link>
            <Link href="/shop"><Button variant="outline">Visit the shop</Button></Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <main className="container py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow">Your account</p>
            <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">{user.name ?? user.email ?? "Mabuku learner"}</h1>
            <p className="mt-2 text-sm text-muted">Payments, downloads and selling are managed here. The mobile app sends you to this page for anything that needs money.</p>
          </div>
          <Button variant="outline" onClick={() => void logout().then(() => window.location.assign("/"))}>Sign out</Button>
        </div>

        <div className="mt-7 flex flex-wrap gap-1.5">
          {tabs.map((entry) => {
            const Icon = entry.icon;
            return (
              <button key={entry.id} type="button" onClick={() => setTab(entry.id)} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${tab === entry.id ? "bg-green text-white" : "bg-white text-muted hover:text-ink"}`}>
                <Icon size={14} /> {entry.label}
              </button>
            );
          })}
        </div>

        <div className="mt-5">
          {tab === "wallet" && <WalletTab />}
          {tab === "subscription" && <SubscriptionTab />}
          {tab === "selling" && <SellingTab />}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function WalletTab() {
  const utils = trpc.useUtils();
  const summary = trpc.wallet.summary.useQuery();
  const transactions = trpc.wallet.transactions.useQuery();
  const withdrawals = trpc.wallet.withdrawals.useQuery();
  const [topup, setTopup] = useState({ amount: "5000", operator: "airtel" as "airtel" | "tnm", phone: "" });
  const [withdraw, setWithdraw] = useState({ amount: "5000", operator: "airtel" as "airtel" | "tnm", phone: "" });
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<string | null>(null);

  const topupMutation = trpc.wallet.topup.useMutation({
    onSuccess: (result) => {
      setChargeId(result.chargeId);
      setLastStatus("pending");
      toast.success("Approve the payment prompt on your phone.");
    },
    onError: (error) => toast.error(error.message),
  });
  const withdrawMutation = trpc.wallet.withdraw.useMutation({
    onSuccess: async () => {
      toast.success("Withdrawal requested. Admin will send it to your mobile money number.");
      await Promise.all([utils.wallet.summary.invalidate(), utils.wallet.withdrawals.invalidate(), utils.wallet.transactions.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });

  const paymentStatus = trpc.wallet.paymentStatus.useQuery(
    { chargeId: chargeId ?? "" },
    { enabled: Boolean(chargeId), refetchInterval: chargeId ? 4000 : false, retry: false },
  );

  useEffect(() => {
    const status = paymentStatus.data?.payment.status;
    if (!chargeId || !status) return;
    if (status === lastStatus) return;
    setLastStatus(status);
    if (status === "success") {
      toast.success("Wallet topped up.");
      setChargeId(null);
      void Promise.all([utils.wallet.summary.invalidate(), utils.wallet.transactions.invalidate()]);
    } else if (status === "failed") {
      toast.error(paymentStatus.data?.payment.message ?? "The payment did not go through.");
      setChargeId(null);
    }
  }, [chargeId, lastStatus, paymentStatus.data, utils]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-4">
        <section className="rounded-3xl bg-green p-6 text-white">
          <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">Wallet balance</p>
          <p className="mt-2 font-display text-4xl font-semibold">{mwk(summary.data?.balanceMwk ?? 0)}</p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/70">
            <span>Earned from sales: <strong className="text-white">{mwk(summary.data?.earnedMwk ?? 0)}</strong></span>
            <span>Spent on books: <strong className="text-white">{mwk(summary.data?.spentMwk ?? 0)}</strong></span>
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-white p-6">
          <h2 className="font-display text-xl font-semibold">Top up with mobile money</h2>
          <p className="mt-1 text-xs leading-6 text-muted">Direct charge: PayChangu sends a prompt to your phone. Approve it with your mobile money PIN. Minimum MK 500.</p>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const amount = Number(topup.amount);
              if (!Number.isFinite(amount) || amount < 500) {
                toast.error("Enter at least MK 500.");
                return;
              }
              topupMutation.mutate({ amountMwk: Math.round(amount), operator: topup.operator, phone: topup.phone });
            }}
          >
            <Field label="Amount (MK)"><input className={inputClass} inputMode="numeric" value={topup.amount} onChange={(event) => setTopup({ ...topup, amount: event.target.value.replace(/[^\d]/g, "") })} /></Field>
            <Field label="Mobile money operator">
              <select className={inputClass} value={topup.operator} onChange={(event) => setTopup({ ...topup, operator: event.target.value as typeof topup.operator })}>
                {operators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </Field>
            <Field label="Phone number" hint="For example 0991234567"><input className={inputClass} inputMode="tel" placeholder="09xxxxxxxx" value={topup.phone} onChange={(event) => setTopup({ ...topup, phone: event.target.value })} /></Field>
            <div className="flex items-end">
              <Button type="submit" className="h-11 w-full bg-green text-white hover:bg-green/90" disabled={topupMutation.isPending}>
                {topupMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Phone size={15} />} Send prompt
              </Button>
            </div>
          </form>
          {chargeId && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-yellow/20 px-3 py-2.5 text-xs font-semibold text-[#7a5a16]">
              <Loader2 size={14} className="animate-spin" /> Waiting for approval on your phone{paymentStatus.data ? ` — ${paymentStatus.data.payment.message}` : "…"}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-white p-6">
          <h2 className="font-display text-xl font-semibold">Withdraw earnings</h2>
          <p className="mt-1 text-xs leading-6 text-muted">Minimum MK 5,000. Admin checks each request and sends the money to your mobile money number.</p>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const amount = Number(withdraw.amount);
              if (!Number.isFinite(amount) || amount < 5000) {
                toast.error("Withdrawals start at MK 5,000.");
                return;
              }
              withdrawMutation.mutate({ amountMwk: Math.round(amount), operator: withdraw.operator, phone: withdraw.phone });
            }}
          >
            <Field label="Amount (MK)"><input className={inputClass} inputMode="numeric" value={withdraw.amount} onChange={(event) => setWithdraw({ ...withdraw, amount: event.target.value.replace(/[^\d]/g, "") })} /></Field>
            <Field label="Mobile money operator">
              <select className={inputClass} value={withdraw.operator} onChange={(event) => setWithdraw({ ...withdraw, operator: event.target.value as typeof withdraw.operator })}>
                {operators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </Field>
            <Field label="Phone number"><input className={inputClass} inputMode="tel" placeholder="09xxxxxxxx" value={withdraw.phone} onChange={(event) => setWithdraw({ ...withdraw, phone: event.target.value })} /></Field>
            <div className="flex items-end">
              <Button type="submit" variant="outline" className="h-11 w-full" disabled={withdrawMutation.isPending}>
                {withdrawMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <Banknote size={15} />} Request withdrawal
              </Button>
            </div>
          </form>
          {withdrawals.data && withdrawals.data.length > 0 && (
            <div className="mt-5 divide-y divide-border border-t border-border">
              {withdrawals.data.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{mwk(row.amountMwk)} · {operators.find((entry) => entry.id === row.operatorRef)?.label ?? row.operatorRef}</p>
                    <p className="text-xs text-muted">{formatDate(row.createdAt)}{row.note ? ` · ${row.note}` : ""}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${row.status === "paid" ? "bg-green/10 text-green" : row.status === "failed" || row.status === "rejected" ? "bg-red-50 text-red-600" : "bg-yellow/20 text-[#7a5a16]"}`}>{row.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Recent wallet activity</h2>
        {transactions.data && transactions.data.length > 0 ? (
          <div className="mt-4 divide-y divide-border">
            {transactions.data.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="text-sm font-semibold text-ink">{kindLabels[row.kind] ?? row.kind}</p>
                  <p className="text-xs text-muted">{formatDate(row.createdAt)}{row.note ? ` · ${row.note}` : ""}</p>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-bold ${row.amountMwk >= 0 ? "text-green" : "text-ink"}`}>{row.amountMwk >= 0 ? "+" : "−"}{mwk(Math.abs(row.amountMwk))}</p>
                  <p className="text-[10px] text-muted">Balance {mwk(row.balanceAfterMwk)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">No wallet activity yet. Top up or sell a book to start.</p>
        )}
      </section>
    </div>
  );
}

function SubscriptionTab() {
  const utils = trpc.useUtils();
  const status = trpc.subscription.status.useQuery();
  const [form, setForm] = useState({ operator: "airtel" as "airtel" | "tnm", phone: "" });
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<string | null>(null);

  const start = trpc.subscription.start.useMutation({
    onSuccess: (result) => {
      setChargeId(result.chargeId);
      setLastStatus("pending");
      toast.success("Approve the subscription prompt on your phone.");
    },
    onError: (error) => toast.error(error.message),
  });
  const paymentStatus = trpc.subscription.paymentStatus.useQuery(
    { chargeId: chargeId ?? "" },
    { enabled: Boolean(chargeId), refetchInterval: chargeId ? 4000 : false, retry: false },
  );

  useEffect(() => {
    const state = paymentStatus.data?.payment.status;
    if (!chargeId || !state || state === lastStatus) return;
    setLastStatus(state);
    if (state === "success") {
      toast.success("Subscription active. Ads are off and downloads are unlocked.");
      setChargeId(null);
      void fetch("/api/subscription/flag", { credentials: "include" });
      void Promise.all([utils.subscription.status.invalidate(), utils.wallet.summary.invalidate()]);
    } else if (state === "failed") {
      toast.error(paymentStatus.data?.payment.message ?? "The payment did not go through.");
      setChargeId(null);
    }
  }, [chargeId, lastStatus, paymentStatus.data, utils]);

  const price = status.data?.priceMwk ?? 5000;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-green/10 text-green"><BadgeCheck size={22} /></span>
          <div>
            <h2 className="font-display text-xl font-semibold">Mabuku Plus</h2>
            <p className="text-xs text-muted">{mwk(price)} per month · cancel by not renewing</p>
          </div>
        </div>
        <ul className="mt-4 space-y-2 text-sm text-ink/80">
          <li className="flex items-center gap-2"><Download size={15} className="text-green" /> Download every free book and paper for offline study</li>
          <li className="flex items-center gap-2"><BadgeCheck size={15} className="text-green" /> No ads anywhere on the website</li>
          <li className="flex items-center gap-2"><BookOpen size={15} className="text-green" /> Keep reading in the site for free without a subscription</li>
        </ul>
        {status.data?.active ? (
          <div className="mt-5 rounded-2xl bg-green/5 p-4">
            <p className="text-sm font-semibold text-green">Active until {formatDate(status.data.currentPeriodEnd)}</p>
            <p className="mt-1 text-xs text-muted">{status.data.daysLeft} day{status.data.daysLeft === 1 ? "" : "s"} left. Renewing adds another 30 days.</p>
          </div>
        ) : (
          <p className="mt-5 rounded-2xl bg-paper p-4 text-xs leading-6 text-muted">No active subscription. Downloads are locked and ads are shown.</p>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Pay with mobile money</h2>
        <p className="mt-1 text-xs leading-6 text-muted">Direct charge to your Airtel Money or TNM Mpamba number.</p>
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            start.mutate(form);
          }}
        >
          <Field label="Mobile money operator">
            <select className={inputClass} value={form.operator} onChange={(event) => setForm({ ...form, operator: event.target.value as typeof form.operator })}>
              {operators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </Field>
          <Field label="Phone number" hint="The number that will approve the prompt">
            <input className={inputClass} inputMode="tel" placeholder="09xxxxxxxx" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </Field>
          <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={start.isPending}>
            {start.isPending ? <Loader2 size={15} className="animate-spin" /> : <Phone size={15} />} Pay {mwk(price)}
          </Button>
        </form>
        {chargeId && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-yellow/20 px-3 py-2.5 text-xs font-semibold text-[#7a5a16]">
            <Loader2 size={14} className="animate-spin" /> Waiting for approval{paymentStatus.data ? ` — ${paymentStatus.data.payment.message}` : "…"}
          </div>
        )}
        <p className="mt-4 text-[11px] leading-5 text-muted">Payments are collected by PayChangu. The mobile app opens this page when you subscribe or top up.</p>
      </section>
    </div>
  );
}

function SellingTab() {
  const utils = trpc.useUtils();
  const mine = trpc.marketplace.mine.useQuery();
  const [profile, setProfile] = useState({ displayName: "", bio: "", phone: "", operator: "airtel" as "airtel" | "tnm", payoutPhone: "" });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [form, setForm] = useState({
    title: "",
    itemType: "book" as "book" | "pamphlet" | "paper" | "notes" | "other",
    subject: "",
    qualification: "",
    form: "",
    priceMwk: "3000",
    description: "",
    rights: false,
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!mine.data || profileLoaded) return;
    setProfile({
      displayName: mine.data.profile?.displayName ?? "",
      bio: mine.data.profile?.bio ?? "",
      phone: mine.data.profile?.phone ?? "",
      operator: (mine.data.profile?.payoutOperator as "airtel" | "tnm") ?? "airtel",
      payoutPhone: mine.data.profile?.payoutPhone ?? "",
    });
    setProfileLoaded(true);
  }, [mine.data, profileLoaded]);

  const saveProfile = trpc.marketplace.saveSellerProfile.useMutation({
    onSuccess: () => { toast.success("Seller profile saved."); void mine.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const create = trpc.marketplace.create.useMutation({
    onSuccess: async () => {
      toast.success("Listing published. Buyers can see it immediately.");
      setForm({ ...form, title: "", subject: "", qualification: "", form: "", description: "", rights: false });
      if (fileRef.current) fileRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
      await Promise.all([mine.refetch(), utils.marketplace.list.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });
  const setStatus = trpc.marketplace.setStatus.useMutation({
    onSuccess: () => { toast.success("Listing updated."); void mine.refetch(); void utils.marketplace.list.invalidate(); },
    onError: (error) => toast.error(error.message),
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) { toast.error("Choose the PDF you want to sell."); return; }
    if (file.size > 30 * 1024 * 1024) { toast.error("PDFs must be 30 MB or smaller."); return; }
    if (!form.rights) { toast.error("Confirm that you own the rights to sell this file."); return; }
    const price = Number(form.priceMwk);
    if (!Number.isFinite(price) || price < 500) { toast.error("Set a price of at least MK 500."); return; }
    const pdf = await readFileAsDataUrl(file);
    const coverFile = coverRef.current?.files?.[0];
    const cover = coverFile ? await readFileAsDataUrl(coverFile) : undefined;
    await create.mutateAsync({
      title: form.title,
      itemType: form.itemType,
      subject: form.subject,
      qualification: form.qualification || undefined,
      form: form.form || undefined,
      priceMwk: Math.round(price),
      description: form.description || undefined,
      rightsConfirmed: true,
      fileName: file.name,
      fileBase64: pdf.split(",")[1] ?? "",
      coverBase64: cover,
    });
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Seller profile</h2>
        <p className="mt-1 text-xs text-muted">This is the name buyers see. Payout details are used to pre-fill withdrawals.</p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (profile.displayName.trim().length < 2) { toast.error("Add the name buyers should see."); return; }
            saveProfile.mutate({
              displayName: profile.displayName,
              bio: profile.bio || undefined,
              phone: profile.phone || undefined,
              operator: profile.operator,
              payoutPhone: profile.payoutPhone || undefined,
            });
          }}
        >
          <Field label="Display name"><input className={inputClass} value={profile.displayName} onChange={(event) => setProfile({ ...profile, displayName: event.target.value })} placeholder="e.g. Chisomo's Science Notes" /></Field>
          <Field label="Phone"><input className={inputClass} inputMode="tel" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} placeholder="09xxxxxxxx" /></Field>
          <Field label="Payout operator">
            <select className={inputClass} value={profile.operator} onChange={(event) => setProfile({ ...profile, operator: event.target.value as typeof profile.operator })}>
              {operators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </Field>
          <Field label="Payout phone"><input className={inputClass} inputMode="tel" value={profile.payoutPhone} onChange={(event) => setProfile({ ...profile, payoutPhone: event.target.value })} placeholder="09xxxxxxxx" /></Field>
          <div className="sm:col-span-2">
            <Field label="Short bio (optional)"><textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={profile.bio} onChange={(event) => setProfile({ ...profile, bio: event.target.value })} maxLength={500} /></Field>
          </div>
          <div className="sm:col-span-2"><Button type="submit" variant="outline" disabled={saveProfile.isPending}>{saveProfile.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save seller profile</Button></div>
        </form>
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Sell a new file</h2>
        <p className="mt-1 text-xs leading-6 text-muted">Books, pamphlets, papers and notes. PDF only, up to 30 MB. You keep 90% of every sale. Listings go live as soon as you publish — you are responsible for owning the rights.</p>
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit}>
          <div className="sm:col-span-2">
            <Field label="Title"><input className={inputClass} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Form 4 Biology Revision Pamphlet" /></Field>
          </div>
          <Field label="Type">
            <select className={inputClass} value={form.itemType} onChange={(event) => setForm({ ...form, itemType: event.target.value as typeof form.itemType })}>
              <option value="book">Book</option>
              <option value="pamphlet">Pamphlet</option>
              <option value="paper">Paper</option>
              <option value="notes">Notes</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Subject"><input className={inputClass} value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} placeholder="Biology" /></Field>
          <Field label="Qualification (optional)"><input className={inputClass} value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })} placeholder="Secondary school" /></Field>
          <Field label="Form / year (optional)"><input className={inputClass} value={form.form} onChange={(event) => setForm({ ...form, form: event.target.value })} placeholder="Form 4" /></Field>
          <Field label="Price (MK)" hint="Minimum MK 500"><input className={inputClass} inputMode="numeric" value={form.priceMwk} onChange={(event) => setForm({ ...form, priceMwk: event.target.value.replace(/[^\d]/g, "") })} /></Field>
          <Field label="Cover image (optional)" hint="JPG or PNG, shows in the shop"><input ref={coverRef} type="file" accept="image/jpeg,image/png" className="mt-1.5 block w-full text-xs text-muted" /></Field>
          <div className="sm:col-span-2">
            <Field label="Description (optional)"><textarea className="mt-1.5 min-h-24 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="PDF file" hint="Up to 30 MB"><input ref={fileRef} type="file" accept="application/pdf" className="mt-1.5 block w-full text-xs text-muted" /></Field>
          </div>
          <label className="flex items-start gap-2 text-xs leading-5 text-muted sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={form.rights} onChange={(event) => setForm({ ...form, rights: event.target.checked })} />
            I wrote this material or own the rights to sell it, and I am not uploading someone else's copyrighted book.
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={create.isPending}>
              {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />} Publish listing
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Your listings</h2>
        {mine.data?.listings.length ? (
          <div className="mt-4 divide-y divide-border">
            {mine.data.listings.map((listing) => (
              <div key={listing.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink">{listing.title}</p>
                  <p className="text-xs text-muted">{mwk(listing.priceMwk)} · {listing.purchaseCount} sold · {listing.status}</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/api/market/${listing.id}/file`} target="_blank"><Button size="sm" variant="outline">View file</Button></Link>
                  {listing.status === "published" ? (
                    <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: listing.id, status: "unlisted" })}>Unlist</Button>
                  ) : listing.status === "unlisted" ? (
                    <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: listing.id, status: "published" })}>Publish</Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">You have not published anything yet.</p>
        )}
      </section>
    </div>
  );
}
