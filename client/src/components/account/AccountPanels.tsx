import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, BadgeCheck, Banknote, CheckCircle2, Code2, Copy, KeyRound, Loader2, Phone, Plus, ShieldCheck, Trash2, UploadCloud, Webhook } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { AmountChips, OperatorToggle, PhoneInput, WaitingBanner, validMomoPhone, useMomoPrefs } from "@/components/site/MomoFields";

export const momoOperators = [
  { id: "airtel", label: "Airtel Money" },
  { id: "tnm", label: "TNM Mpamba" },
] as const;

export function mwk(amount: number) {
  return `MK ${amount.toLocaleString("en-US")}`;
}

export function formatMoneyDate(value: string | Date | null | undefined) {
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

export function WalletPanel() {
  const utils = trpc.useUtils();
  const summary = trpc.wallet.summary.useQuery();
  const transactions = trpc.wallet.transactions.useQuery();
  const withdrawals = trpc.wallet.withdrawals.useQuery();
  const momo = useMomoPrefs();
  const [mode, setMode] = useState<"topup" | "withdraw">("topup");
  const [amount, setAmount] = useState("5000");
  const [formError, setFormError] = useState<string | null>(null);
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<string | null>(null);

  const topupMutation = trpc.wallet.topup.useMutation({
    onSuccess: (result) => {
      setChargeId(result.chargeId);
      setLastStatus("pending");
      momo.remember({ operator: momo.operator, phone: momo.phone });
      toast.success("Approve the payment prompt on your phone.");
    },
    onError: (error) => setFormError(error.message),
  });
  const withdrawMutation = trpc.wallet.withdraw.useMutation({
    onSuccess: async () => {
      momo.remember({ operator: momo.operator, phone: momo.phone });
      toast.success("Withdrawal requested. Admin will send it to your mobile money number.");
      setChargeId(null);
      await Promise.all([utils.wallet.summary.invalidate(), utils.wallet.withdrawals.invalidate(), utils.wallet.transactions.invalidate()]);
    },
    onError: (error) => setFormError(error.message),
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
      setFormError(null);
      setChargeId(null);
      void Promise.all([utils.wallet.summary.invalidate(), utils.wallet.transactions.invalidate()]);
    } else if (status === "failed") {
      setFormError(paymentStatus.data?.payment.message ?? "The payment did not go through.");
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
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">{mode === "topup" ? "Add money" : "Send money to your phone"}</h2>
              <p className="mt-1 max-w-sm text-xs leading-6 text-muted">
                {mode === "topup"
                  ? "PayChangu sends a prompt to your phone. Approve it with your mobile money PIN. Minimum MK 500."
                  : `Withdrawals start at MK 5,000. Available balance ${mwk(summary.data?.balanceMwk ?? 0)}.`}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1">
              <button
                type="button"
                onClick={() => { setMode("topup"); setAmount("5000"); setFormError(null); }}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${mode === "topup" ? "bg-green text-white" : "text-muted hover:text-ink"}`}
              >
                <ArrowDownLeft size={13} /> Top up
              </button>
              <button
                type="button"
                onClick={() => { setMode("withdraw"); setAmount("5000"); setFormError(null); }}
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${mode === "withdraw" ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                <ArrowUpRight size={13} /> Withdraw
              </button>
            </div>
          </div>

          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              setFormError(null);
              const value = Number(amount);
              if (!Number.isFinite(value) || value < 500) {
                setFormError("Enter at least MK 500.");
                return;
              }
              const number = validMomoPhone(momo.phone);
              if (!number) {
                setFormError("Enter the mobile money number, for example 0991234567.");
                return;
              }
              if (mode === "withdraw") {
                if (value < 5000) {
                  setFormError("Withdrawals start at MK 5,000.");
                  return;
                }
                if (value > (summary.data?.balanceMwk ?? 0)) {
                  setFormError(`Your wallet has ${mwk(summary.data?.balanceMwk ?? 0)}. Enter a smaller amount.`);
                  return;
                }
                withdrawMutation.mutate({ amountMwk: Math.round(value), operator: momo.operator, phone: number });
                return;
              }
              topupMutation.mutate({ amountMwk: Math.round(value), operator: momo.operator, phone: number });
            }}
          >
            <div className="sm:col-span-2">
              <Field label="Amount (MK)" hint={mode === "withdraw" ? "It leaves your wallet now; admin sends it to your phone after a quick check." : "Charged to your phone, not your card."}>
                <input className={inputClass} inputMode="numeric" value={amount} onChange={(event) => { setAmount(event.target.value.replace(/[^\d]/g, "")); setFormError(null); }} />
              </Field>
              <AmountChips
                amounts={mode === "topup" ? [1000, 2000, 5000, 10000] : [5000, 10000, 20000, 50000]}
                value={amount}
                onPick={(value) => { setAmount(String(value)); setFormError(null); }}
              />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Mobile money operator</span>
              <OperatorToggle value={momo.operator} onChange={(next) => { momo.setOperator(next); setFormError(null); }} />
            </div>
            <Field label="Phone number" hint="This phone approves the prompt">
              <PhoneInput value={momo.phone} onChange={(next) => { momo.setPhone(next); setFormError(null); }} />
            </Field>
            {formError ? <p className="text-xs font-bold text-red-600 sm:col-span-2">{formError}</p> : null}
            <div className="sm:col-span-2">
              <Button
                type="submit"
                className={`h-11 w-full text-white ${mode === "topup" ? "bg-green hover:bg-green/90" : "bg-ink hover:bg-ink/90"}`}
                disabled={topupMutation.isPending || withdrawMutation.isPending || Boolean(chargeId)}
              >
                {topupMutation.isPending || withdrawMutation.isPending
                  ? <Loader2 size={15} className="animate-spin" />
                  : mode === "topup" ? <Phone size={15} /> : <Banknote size={15} />}
                {mode === "topup" ? "Send payment prompt" : "Request withdrawal"}
              </Button>
            </div>
          </form>

          {chargeId && <div className="mt-4"><WaitingBanner message={paymentStatus.data?.payment.message} /></div>}

          {mode === "withdraw" && withdrawals.data && withdrawals.data.length > 0 && (
            <div className="mt-5 divide-y divide-border border-t border-border">
              {withdrawals.data.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{mwk(row.amountMwk)} · {momoOperators.find((entry) => entry.id === row.operatorRef)?.label ?? row.operatorRef}</p>
                    <p className="text-xs text-muted">{formatMoneyDate(row.createdAt)}{row.note ? ` · ${row.note}` : ""}</p>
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
                  <p className="text-xs text-muted">{formatMoneyDate(row.createdAt)}{row.note ? ` · ${row.note}` : ""}</p>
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

type PlanKey = "plus" | "developer";

const planCopy: Record<PlanKey, { name: string; tagline: string; features: string[] }> = {
  plus: {
    name: "Mabuku Plus",
    tagline: "Read and download without limits.",
    features: [
      "Unlimited downloads, even when free limits apply",
      "No adverts anywhere on the website or in the app",
      "Every past paper, textbook and revision guide",
    ],
  },
  developer: {
    name: "Developer & institution",
    tagline: "Bring the library into your own systems.",
    features: [
      "Everything in Mabuku Plus",
      "Secret API keys and a public catalog feed",
      "Upload books into the moderation queue",
      "Signed webhooks when the catalog changes",
      "10,000 API calls and 50 uploads a month",
    ],
  },
};

export function SubscriptionPanel() {
  const utils = trpc.useUtils();
  const status = trpc.subscription.status.useQuery();
  const plansQuery = trpc.subscription.plans.useQuery(undefined, { staleTime: 5 * 60_000 });
  const momo = useMomoPrefs();
  const [plan, setPlan] = useState<PlanKey>("plus");
  const [code, setCode] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const fromUrl = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase() ?? "";
    if (fromUrl.length >= 3) {
      setCode(fromUrl);
      setAppliedCode(fromUrl);
    }
  }, []);

  const quoteQuery = trpc.subscription.quote.useQuery(
    { plan, code: appliedCode },
    { enabled: appliedCode.trim().length >= 3, retry: false, refetchOnWindowFocus: false },
  );
  const quote = quoteQuery.data ?? null;

  const finishActivation = () => {
    void fetch("/api/subscription/flag", { credentials: "include" }).finally(() => {
      window.setTimeout(() => window.location.reload(), 1400);
    });
    void Promise.all([utils.subscription.status.invalidate(), utils.wallet.summary.invalidate()]);
  };

  const start = trpc.subscription.start.useMutation({
    onSuccess: (result) => {
      momo.remember({ operator: momo.operator, phone: momo.phone });
      setFormError(null);
      if (result.state === "success") {
        toast.success(result.message || "Your plan is active.");
        setChargeId(null);
        finishActivation();
        return;
      }
      setChargeId(result.chargeId);
      setLastStatus("pending");
      toast.success("Approve the subscription prompt on your phone.");
    },
    onError: (error) => setFormError(error.message),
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
      toast.success("Plan active. Ads are off and downloads are unlimited.");
      setFormError(null);
      setChargeId(null);
      finishActivation();
    } else if (state === "failed") {
      setFormError(paymentStatus.data?.payment.message ?? "The payment did not go through.");
      setChargeId(null);
      void quoteQuery.refetch();
    }
  }, [chargeId, lastStatus, paymentStatus.data]);

  const cards = (["plus", "developer"] as const).map((key) => {
    const live = plansQuery.data?.plans.find((entry) => entry.key === key);
    const copy = planCopy[key];
    return {
      key,
      name: live?.name ?? copy.name,
      tagline: live?.tagline ?? copy.tagline,
      features: live?.features ?? copy.features,
      priceMwk: live?.priceMwk ?? status.data?.prices[key] ?? (key === "plus" ? 5000 : 15000),
    };
  });
  const selected = cards.find((entry) => entry.key === plan) ?? cards[0];
  const payable = quote ? quote.finalMwk : selected.priceMwk;
  const activePlan = status.data?.active ? status.data.plan : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-green/10 text-green"><BadgeCheck size={22} /></span>
          <div>
            <h2 className="font-display text-xl font-semibold">Choose your plan</h2>
            <p className="text-xs text-muted">Billed every 30 days. Cancel by not renewing.</p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {cards.map((card) => {
            const Icon = card.key === "developer" ? Code2 : BadgeCheck;
            const chosen = plan === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => { setPlan(card.key); setFormError(null); }}
                className={`rounded-2xl border p-4 text-left transition ${chosen ? "border-green bg-green/5 shadow-[0_0_0_1px_rgba(47,107,79,.35)]" : "border-border bg-white hover:border-green/40"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`flex size-9 items-center justify-center rounded-lg ${chosen ? "bg-green text-white" : "bg-green/10 text-green"}`}><Icon size={17} /></span>
                  {activePlan === card.key && <span className="rounded-full bg-green/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-green">Current</span>}
                </div>
                <p className="mt-3 font-display text-lg font-semibold text-ink">{card.name}</p>
                <p className="mt-0.5 text-xs text-muted">{card.tagline}</p>
                <p className="mt-3 font-display text-xl font-semibold text-ink">{mwk(card.priceMwk)}<span className="text-xs font-normal text-muted"> / 30 days</span></p>
                <ul className="mt-3 space-y-1.5">
                  {card.features.map((feature) => (
                    <li key={feature} className="flex gap-2 text-xs leading-5 text-ink/80"><CheckCircle2 size={13} className="mt-0.5 shrink-0 text-green" /> {feature}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {status.data?.active && (
          <div className="mt-4 rounded-2xl bg-green/5 p-4">
            <p className="text-sm font-semibold text-green">
              {activePlan === "developer" ? "Developer plan" : "Mabuku Plus"} active until {formatMoneyDate(status.data.currentPeriodEnd)}
            </p>
            <p className="mt-1 text-xs text-muted">{status.data.daysLeft} day{status.data.daysLeft === 1 ? "" : "s"} left. Renewing adds another 30 days.</p>
          </div>
        )}
        {plan === "developer" && (
          <p className="mt-4 rounded-xl bg-paper p-4 text-xs leading-6 text-muted">
            The developer plan includes the <Link href="/developers" className="font-semibold text-green underline">developer tools</Link>. After paying, open <span className="font-semibold text-ink">Developer tools</span> in the menu to create API keys and webhooks.
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Pay with mobile money</h2>
        <p className="mt-1 text-xs leading-6 text-muted">Direct charge to your Airtel Money or TNM Mpamba number.</p>

        <div className="mt-4 space-y-1.5 rounded-xl bg-paper p-4 text-sm">
          <div className="flex items-center justify-between gap-2 text-muted"><span>{selected.name}</span><span>{mwk(selected.priceMwk)}</span></div>
          {quote && <div className="flex items-center justify-between gap-2 font-semibold text-green"><span>{quote.label}</span><span>−{mwk(quote.discountMwk)}</span></div>}
          <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5 font-bold text-ink"><span>Pay today</span><span>{mwk(payable)}</span></div>
        </div>

        <div className="mt-3">
          <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Discount code</span>
          <div className="mt-1.5 flex gap-2">
            <input
              className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm uppercase text-ink outline-none focus:border-green"
              value={code}
              onChange={(event) => { setCode(event.target.value.toUpperCase()); setFormError(null); }}
              placeholder="e.g. TERM3"
              maxLength={32}
            />
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0"
              onClick={() => { setAppliedCode(code.trim()); setFormError(null); }}
              disabled={code.trim().length < 3 || quoteQuery.isFetching}
            >
              {quoteQuery.isFetching ? <Loader2 size={14} className="animate-spin" /> : "Apply"}
            </Button>
          </div>
          {quote && <p className="mt-1.5 text-[11px] font-semibold text-green">{quote.label} applied{quote.finalMwk === 0 ? " — this plan is free with the code." : "."}</p>}
          {quoteQuery.error && appliedCode ? <p className="mt-1.5 text-[11px] font-bold text-red-600">{quoteQuery.error.message}</p> : null}
        </div>

        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setFormError(null);
            const number = validMomoPhone(momo.phone);
            if (!number) {
              setFormError("Enter the mobile money number, for example 0991234567.");
              return;
            }
            start.mutate({ operator: momo.operator, phone: number, plan, code: quote ? appliedCode.trim() : undefined });
          }}
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Mobile money operator</span>
            <OperatorToggle value={momo.operator} onChange={(next) => { momo.setOperator(next); setFormError(null); }} />
          </div>
          <Field label="Phone number" hint="This phone approves the prompt">
            <PhoneInput value={momo.phone} onChange={(next) => { momo.setPhone(next); setFormError(null); }} />
          </Field>
          {formError ? <p className="text-xs font-bold text-red-600">{formError}</p> : null}
          <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={start.isPending || Boolean(chargeId)}>
            {start.isPending ? <Loader2 size={15} className="animate-spin" /> : <Phone size={15} />}
            {quote && quote.finalMwk === 0 ? "Activate free" : activePlan === plan ? `Renew for ${mwk(payable)}` : `Pay ${mwk(payable)}`}
          </Button>
        </form>
        {chargeId && <div className="mt-4"><WaitingBanner message={paymentStatus.data?.payment.message} /></div>}
        {status.data?.active && !chargeId && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-green/5 px-3 py-2.5 text-xs font-semibold text-green">
            <CheckCircle2 size={14} /> Your plan is active — renewing simply adds another 30 days.
          </p>
        )}
        <p className="mt-4 text-[11px] leading-5 text-muted">Payments are collected by PayChangu. The same plan works on the website and in the mobile app.</p>
      </section>
    </div>
  );
}

export function SellingPanel() {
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
              {momoOperators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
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
          <Field label="Cover image (optional)" hint="JPG or PNG, shows in the library"><input ref={coverRef} type="file" accept="image/jpeg,image/png" className="mt-1.5 block w-full text-xs text-muted" /></Field>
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

const orgTypes = [
  { id: "school", label: "School" },
  { id: "college", label: "College" },
  { id: "university", label: "University" },
  { id: "company", label: "Company" },
  { id: "other", label: "Other" },
] as const;

const developerEventLabels: Record<string, string> = {
  "item.published": "Book or paper published",
  "item.updated": "Item updated",
  "item.removed": "Item removed",
  "upload.received": "Upload received",
  "upload.published": "Upload approved",
};

export function DeveloperPanel({ onOpenPlan }: { onOpenPlan?: () => void }) {
  const utils = trpc.useUtils();
  const overview = trpc.developer.overview.useQuery();
  const access = overview.data;
  const allowed = Boolean(access?.allowed);

  const [profile, setProfile] = useState({
    orgName: "",
    orgType: "school" as (typeof orgTypes)[number]["id"],
    contactName: "",
    contactPhone: "",
    website: "",
    useCase: "",
  });
  const [profileLoaded, setProfileLoaded] = useState(false);
  useEffect(() => {
    const account = access?.account;
    if (!account || profileLoaded) return;
    setProfile({
      orgName: account.orgName,
      orgType: account.orgType,
      contactName: account.contactName ?? "",
      contactPhone: account.contactPhone ?? "",
      website: account.website ?? "",
      useCase: account.useCase ?? "",
    });
    setProfileLoaded(true);
  }, [access?.account, profileLoaded]);

  const [keyLabel, setKeyLabel] = useState("Production key");
  const [newKey, setNewKey] = useState<{ publicKey: string; secretKey: string } | null>(null);
  const [hookUrl, setHookUrl] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>(["item.published", "item.updated"]);
  const [newHookSecret, setNewHookSecret] = useState<string | null>(null);

  const refresh = () => utils.developer.overview.invalidate();

  const saveProfile = trpc.developer.saveProfile.useMutation({
    onSuccess: async () => { toast.success("Organisation details saved."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const createKey = trpc.developer.createKey.useMutation({
    onSuccess: async (result) => {
      setNewKey(result);
      toast.success("Key created. Copy the secret now — it is shown once.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const revokeKey = trpc.developer.revokeKey.useMutation({
    onSuccess: async () => { toast.success("Key revoked."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const createWebhook = trpc.developer.createWebhook.useMutation({
    onSuccess: async (result) => {
      setNewHookSecret(result.secret);
      setHookUrl("");
      toast.success("Webhook created. Copy the signing secret now.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const updateWebhook = trpc.developer.updateWebhook.useMutation({
    onSuccess: async () => { await refresh(); },
    onError: (error) => toast.error(error.message),
  });
  const removeWebhook = trpc.developer.removeWebhook.useMutation({
    onSuccess: async () => { toast.success("Webhook removed."); await refresh(); },
    onError: (error) => toast.error(error.message),
  });

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error("Could not copy. Select the text manually.");
    }
  };

  const toggleEvent = (event: string, checked: boolean) => {
    setHookEvents((current) => (checked ? [...current, event] : current.filter((entry) => entry !== event)));
  };

  if (overview.isLoading) {
    return <div className="app-panel flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> Loading developer tools…</div>;
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-green p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/60">Developer access</p>
            <p className="mt-2 font-display text-2xl font-semibold">{allowed ? access?.account?.orgName : "Activate the developer plan"}</p>
            <p className="mt-1 max-w-xl text-xs leading-6 text-white/70">
              {allowed
                ? "Your API keys and webhooks are live. Every request counts against this month's quota."
                : "The developer plan unlocks API keys, catalog sync, uploads and signed webhooks. Save your organisation details below, then choose the plan."}
            </p>
          </div>
          {!allowed && (
            <div className="flex flex-col gap-2">
              {onOpenPlan && <Button className="bg-white text-green hover:bg-white/90" onClick={onOpenPlan}>Choose the developer plan</Button>}
              <Button asChild variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link href="/developers">Read the API docs</Link></Button>
            </div>
          )}
        </div>
        {!allowed && access?.reasons.length ? (
          <ul className="mt-4 space-y-1.5">
            {access.reasons.map((reason) => (
              <li key={reason} className="flex gap-2 text-xs text-white/80"><ShieldCheck size={14} className="mt-0.5 shrink-0" /> {reason}</li>
            ))}
          </ul>
        ) : null}
        {allowed && access && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">API requests · {access.usage.month}</p>
              <p className="mt-1 font-display text-xl font-semibold">{access.usage.requests.toLocaleString()} <span className="text-sm font-normal text-white/60">of {access.usage.requestLimit.toLocaleString()}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round((access.usage.requests / Math.max(1, access.usage.requestLimit)) * 100))}%` }} /></div>
            </div>
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Uploads · {access.usage.month}</p>
              <p className="mt-1 font-display text-xl font-semibold">{access.usage.uploads.toLocaleString()} <span className="text-sm font-normal text-white/60">of {access.usage.uploadLimit.toLocaleString()}</span></p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round((access.usage.uploads / Math.max(1, access.usage.uploadLimit)) * 100))}%` }} /></div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><ShieldCheck size={18} /></span>
          <div>
            <h2 className="font-display text-xl font-semibold">Organisation details</h2>
            <p className="text-xs text-muted">Who is using the API, and what for. Moderators use this when reviewing uploads.</p>
          </div>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (profile.orgName.trim().length < 2) { toast.error("Enter the school or organisation name."); return; }
            saveProfile.mutate({
              orgName: profile.orgName.trim(),
              orgType: profile.orgType,
              contactName: profile.contactName.trim() || undefined,
              contactPhone: profile.contactPhone.trim() || undefined,
              website: profile.website.trim() || undefined,
              useCase: profile.useCase.trim() || undefined,
            });
          }}
        >
          <Field label="School or organisation"><input className={inputClass} value={profile.orgName} onChange={(event) => setProfile({ ...profile, orgName: event.target.value })} placeholder="e.g. Chichiri Secondary School" maxLength={160} /></Field>
          <Field label="Type">
            <select className={inputClass} value={profile.orgType} onChange={(event) => setProfile({ ...profile, orgType: event.target.value as typeof profile.orgType })}>
              {orgTypes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </Field>
          <Field label="Contact person (optional)"><input className={inputClass} value={profile.contactName} onChange={(event) => setProfile({ ...profile, contactName: event.target.value })} placeholder="e.g. Grace Phiri" maxLength={120} /></Field>
          <Field label="Contact phone (optional)"><input className={inputClass} inputMode="tel" value={profile.contactPhone} onChange={(event) => setProfile({ ...profile, contactPhone: event.target.value })} placeholder="09xxxxxxxx" maxLength={32} /></Field>
          <div className="sm:col-span-2">
            <Field label="Website (optional)"><input className={inputClass} value={profile.website} onChange={(event) => setProfile({ ...profile, website: event.target.value })} placeholder="https://school.mw" maxLength={255} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="What will you build? (optional)" hint="A short note helps with review; it is never shown publicly."><textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={profile.useCase} onChange={(event) => setProfile({ ...profile, useCase: event.target.value })} maxLength={4000} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" className="bg-green text-white hover:bg-green/90" disabled={saveProfile.isPending}>
              {saveProfile.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save details
            </Button>
          </div>
        </form>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl border border-border bg-white p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><KeyRound size={18} /></span>
            <div>
              <h2 className="font-display text-xl font-semibold">API keys</h2>
              <p className="text-xs text-muted">Send a secret key as the Bearer token. Up to 5 active keys.</p>
            </div>
          </div>

          {newKey && (
            <div className="mt-4 rounded-2xl border border-green/30 bg-green/5 p-4">
              <p className="text-xs font-bold text-green">Copy these now — the secret is shown once.</p>
              <div className="mt-3 space-y-2">
                {([["Public key", newKey.publicKey], ["Secret key", newKey.secretKey]] as const).map(([label, value]) => (
                  <div key={label} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{label}</p>
                      <p className="truncate font-mono text-xs text-ink">{value}</p>
                    </div>
                    <Button type="button" size="icon-sm" variant="ghost" onClick={() => copy(label, value)} aria-label={`Copy ${label}`}><Copy size={14} /></Button>
                  </div>
                ))}
              </div>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setNewKey(null)}>I have saved them</Button>
            </div>
          )}

          <form
            className="mt-4 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              createKey.mutate({ label: keyLabel.trim() || "Default key" });
            }}
          >
            <input className={`${inputClass} mt-0 flex-1`} value={keyLabel} onChange={(event) => setKeyLabel(event.target.value)} placeholder="Key name, e.g. Library sync" maxLength={120} />
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={!allowed || createKey.isPending}>
              {createKey.isPending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Create key
            </Button>
          </form>
          {!allowed && <p className="mt-2 text-[11px] text-muted">Activate the developer plan to create keys.</p>}

          <div className="mt-4">
            {access?.keys.length ? access.keys.map((key) => (
              <div key={key.id} className="flex flex-col gap-2 border-t border-border py-3 first:border-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {key.label}
                    {key.revokedAt && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase text-red-600">Revoked</span>}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted">{key.publicId} · ••••{key.lastFour}</p>
                  <p className="text-[11px] text-muted">Created {formatMoneyDate(key.createdAt)}{key.lastUsedAt ? ` · last used ${formatMoneyDate(key.lastUsedAt)}` : " · never used"}</p>
                </div>
                {!key.revokedAt && (
                  <Button size="sm" variant="ghost" onClick={() => revokeKey.mutate({ id: key.id })} disabled={revokeKey.isPending}>
                    <Trash2 size={13} /> Revoke
                  </Button>
                )}
              </div>
            )) : <p className="text-sm text-muted">No keys yet. Create one to start calling the API.</p>}
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-white p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-green/10 text-green"><Webhook size={18} /></span>
            <div>
              <h2 className="font-display text-xl font-semibold">Webhooks</h2>
              <p className="text-xs text-muted">We sign every call with your secret. Retries run for up to 6 hours.</p>
            </div>
          </div>

          {newHookSecret && (
            <div className="mt-4 rounded-2xl border border-green/30 bg-green/5 p-4">
              <p className="text-xs font-bold text-green">Signing secret — copy it now.</p>
              <div className="mt-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                <p className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{newHookSecret}</p>
                <Button type="button" size="icon-sm" variant="ghost" onClick={() => copy("Signing secret", newHookSecret)} aria-label="Copy signing secret"><Copy size={14} /></Button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-muted">The header is <span className="font-mono">X-Mabuku-Signature: sha256=…</span> over <span className="font-mono">timestamp.body</span>.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setNewHookSecret(null)}>I have saved it</Button>
            </div>
          )}

          <form
            className="mt-4 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              createWebhook.mutate({ url: hookUrl.trim(), events: hookEvents as ("item.published" | "item.updated" | "item.removed" | "upload.received" | "upload.published")[] });
            }}
          >
            <input className={`${inputClass} mt-0`} value={hookUrl} onChange={(event) => setHookUrl(event.target.value)} placeholder="https://your-system.mw/hooks/mabuku" maxLength={500} />
            <div className="grid gap-1.5 sm:grid-cols-2">
              {Object.entries(developerEventLabels).map(([event, label]) => (
                <label key={event} className="flex items-center gap-2 rounded-lg bg-paper px-2.5 py-2 text-xs text-ink">
                  <input type="checkbox" checked={hookEvents.includes(event)} onChange={(input) => toggleEvent(event, input.target.checked)} />
                  {label}
                </label>
              ))}
            </div>
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={!allowed || !hookUrl.trim() || hookEvents.length === 0 || createWebhook.isPending}>
              {createWebhook.isPending ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add webhook
            </Button>
          </form>
          {!allowed && <p className="mt-2 text-[11px] text-muted">Activate the developer plan to add webhooks.</p>}

          <div className="mt-4">
            {access?.webhooks.length ? access.webhooks.map((hook) => (
              <div key={hook.id} className="border-t border-border py-3 first:border-0 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-ink">{hook.url}</p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{hook.events.map((event) => developerEventLabels[event] ?? event).join(" · ")} · secret ••••{hook.secretLastFour}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${hook.active ? "bg-green/10 text-green" : "bg-yellow/20 text-[#8a6517]"}`}>{hook.active ? "Active" : "Paused"}</span>
                    <Button size="sm" variant="ghost" onClick={() => updateWebhook.mutate({ id: hook.id, active: !hook.active })} disabled={updateWebhook.isPending}>{hook.active ? "Pause" : "Resume"}</Button>
                    <Button size="icon-sm" variant="ghost" onClick={() => removeWebhook.mutate({ id: hook.id })} aria-label="Remove webhook" disabled={removeWebhook.isPending}><Trash2 size={14} /></Button>
                  </div>
                </div>
              </div>
            )) : <p className="text-sm text-muted">No webhooks yet. Add one to be told when the catalog changes.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-border bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold">Recent deliveries</h2>
            <p className="mt-1 text-xs text-muted">The last 10 webhook calls we sent to your systems.</p>
          </div>
          <Button asChild variant="outline" size="sm"><Link href="/developers">API reference</Link></Button>
        </div>
        {access?.deliveries.length ? (
          <div className="mt-4 divide-y divide-border">
            {access.deliveries.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{developerEventLabels[row.event] ?? row.event}</p>
                  <p className="truncate text-[11px] text-muted">{row.url ?? "Webhook removed"} · attempt {row.attempts}{row.responseStatus ? ` · HTTP ${row.responseStatus}` : ""}{row.lastError ? ` · ${row.lastError}` : ""}</p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${row.status === "delivered" ? "bg-green/10 text-green" : row.status === "failed" ? "bg-red-50 text-red-600" : "bg-yellow/20 text-[#8a6517]"}`}>{row.status}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">No deliveries yet. They appear here after the catalog changes.</p>
        )}
      </section>
    </div>
  );
}
