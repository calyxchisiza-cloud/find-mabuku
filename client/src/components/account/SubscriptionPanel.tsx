import { useEffect, useState } from "react";
import { BadgeCheck, CheckCircle2, Code2, Loader2, Phone, Plus } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { OperatorToggle, PhoneInput, WaitingBanner, validMomoPhone, useMomoPrefs } from "@/components/site/MomoFields";
import { mwk, formatMoneyDate, Field } from "@/components/account/accountShared";

export type PlanKey = "plus" | "developer";

export const planCopy: Record<PlanKey, { name: string; tagline: string; features: string[] }> = {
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
