import { useEffect, useState } from "react";
import { Coffee, Heart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AmountChips, OperatorToggle, PhoneInput, WaitingBanner, inferMomoOperator, useMomoPrefs, validMomoPhone } from "@/components/site/MomoFields";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

const PRESETS = [500, 1_000, 2_000, 5_000];

function readableError(error: unknown, fallback: string) {
  if (!error || typeof error !== "object") return fallback;
  const message = (error as { message?: unknown }).message;
  if (typeof message === "string" && message && message !== "[object Object]") {
    // tRPC sometimes stringifies a Zod array — surface the first issue cleanly.
    if (message.startsWith("[")) {
      try {
        const parsed = JSON.parse(message) as Array<{ message?: string }>;
        const first = parsed.find((entry) => typeof entry?.message === "string")?.message;
        if (first) return first;
      } catch {
        // fall through
      }
    }
    return message;
  }
  return fallback;
}

function toLocalMomoPhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  const local = digits.replace(/^265/, "").replace(/^0+/, "");
  return local.length === 9 ? `0${local}` : raw;
}

export function SupportCoffee() {
  const { user } = useAuth();
  const momo = useMomoPrefs();
  const [amount, setAmount] = useState("1000");
  const [email, setEmail] = useState("");
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
  }, [user?.email, email]);

  useEffect(() => {
    if (!waitingSince) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, [waitingSince]);

  const start = trpc.support.start.useMutation({
    onSuccess: (result) => {
      momo.remember({ operator: momo.operator, phone: momo.phone });
      setFormError(null);
      if (result.state === "success") {
        toast.success("Thank you — your support was received.");
        setChargeId(null);
        setWaitingSince(null);
        return;
      }
      if (result.state === "failed") {
        setFormError(result.message || "Payment failed. Check the network and number, then try again.");
        toast.error(result.message || "Payment failed.");
        setChargeId(null);
        setWaitingSince(null);
        return;
      }
      setChargeId(result.chargeId);
      setLastStatus("pending");
      setWaitingSince(Date.now());
      toast.success("Approve the payment prompt on your phone.");
    },
    onError: (error) => {
      let message = readableError(error, "Support payment could not be started. Check the number and try again.");
      if (/could not be completed|could not be started/i.test(message)) {
        message =
          "PayChangu could not finish that charge. Use 088… for TNM or 099… for Airtel, match the network, then approve the prompt on your phone.";
      }
      setFormError(message);
      toast.error(message);
    },
  });

  const paymentStatus = trpc.support.paymentStatus.useQuery(
    { chargeId: chargeId ?? "" },
    { enabled: Boolean(chargeId), refetchInterval: chargeId ? 4000 : false, retry: false },
  );

  useEffect(() => {
    const status = paymentStatus.data?.status;
    if (!chargeId || !status || status === lastStatus) return;
    setLastStatus(status);
    if (status === "success") {
      toast.success("Thank you — your support keeps Find Mabuku free.");
      setChargeId(null);
      setWaitingSince(null);
    } else if (status === "failed") {
      toast.error(paymentStatus.data?.message || "Payment failed.");
      setFormError(paymentStatus.data?.message || "Payment failed. You can try again.");
      setChargeId(null);
      setWaitingSince(null);
    }
  }, [chargeId, lastStatus, paymentStatus.data]);

  const waitingTooLong = Boolean(waitingSince && now - waitingSince > 45_000);

  function resetPending() {
    setChargeId(null);
    setLastStatus(null);
    setWaitingSince(null);
    setFormError(null);
  }

  return (
    <section id="support" className="container py-16 sm:py-20">
      <div className="overflow-hidden rounded-[28px] border border-ink/10 bg-cream/80">
        <div className="grid gap-0 lg:grid-cols-[1.05fr_.95fr]">
          <div className="p-7 sm:p-10">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-green/10 text-green"><Coffee size={20} /></span>
            <p className="mt-5 text-[10px] font-bold uppercase tracking-[.24em] text-muted">Support the library</p>
            <h2 className="mt-3 font-display text-[2rem] font-semibold leading-tight text-ink sm:text-[2.4rem]">Buy the library a coffee.</h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted">
              Reading stays free. If Find Mabuku has helped you revise, a small gift helps pay for hosting, past papers and the app — any amount you can manage.
            </p>
            <ul className="mt-6 space-y-2 text-sm text-ink/80">
              <li className="flex items-start gap-2"><Heart size={15} className="mt-0.5 shrink-0 text-green" /> Pay with Airtel Money or TNM Mpamba</li>
              <li className="flex items-start gap-2"><Heart size={15} className="mt-0.5 shrink-0 text-green" /> No account required — give as a guest</li>
              <li className="flex items-start gap-2"><Heart size={15} className="mt-0.5 shrink-0 text-green" /> This is a gift, not a subscription</li>
            </ul>
          </div>

          <div className="border-t border-ink/10 bg-white p-7 sm:p-10 lg:border-l lg:border-t-0">
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setFormError(null);
                const number = validMomoPhone(momo.phone);
                if (!number) {
                  setFormError("Enter a valid Malawi mobile number, for example 0991234567.");
                  return;
                }
                const phone = toLocalMomoPhone(number);
                const inferred = inferMomoOperator(phone);
                const operator = inferred ?? momo.operator;
                if (inferred && inferred !== momo.operator) {
                  momo.setOperator(inferred);
                }
                const value = Math.round(Number(amount));
                if (!Number.isFinite(value) || value < 200) {
                  setFormError("Enter at least MK 200.");
                  return;
                }
                start.mutate({
                  amountMwk: value,
                  operator,
                  phone,
                  email: email.trim() || undefined,
                });
              }}
            >
              <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-muted">
                Amount (MK)
                <input
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green"
                  inputMode="numeric"
                  value={amount}
                  onChange={(event) => { setAmount(event.target.value.replace(/[^\d]/g, "")); setFormError(null); }}
                  placeholder="1000"
                />
              </label>
              <AmountChips amounts={PRESETS} value={amount} onPick={(next) => { setAmount(String(next)); setFormError(null); }} />

              <div>
                <span className="text-[11px] font-bold uppercase tracking-[.12em] text-muted">Mobile money</span>
                <OperatorToggle value={momo.operator} onChange={(next) => { momo.setOperator(next); setFormError(null); }} />
              </div>

              <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-muted">
                Phone number
                <PhoneInput value={momo.phone} onChange={(next) => { momo.setPhone(next); setFormError(null); }} />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-[.12em] text-muted">
                Email for a thank-you <span className="font-normal normal-case tracking-normal text-muted">(optional)</span>
                <input
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink outline-none focus:border-green"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </label>

              {formError ? <p className="text-xs font-bold text-red-600">{formError}</p> : null}

              <Button type="submit" className="h-11 w-full rounded-xl bg-green text-white hover:bg-ink" disabled={start.isPending || Boolean(chargeId)}>
                {start.isPending ? <Loader2 size={16} className="animate-spin" /> : <Coffee size={16} />}
                {chargeId ? "Waiting for approval…" : "Send support"}
              </Button>

              {chargeId ? (
                <div className="space-y-2">
                  <WaitingBanner message={paymentStatus.data?.message} />
                  {waitingTooLong ? (
                    <p className="text-xs font-semibold text-[#7a5a16]">
                      No prompt yet? Confirm you picked the right network for this number (099 = Airtel, 088 = TNM), then try again.
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="text-xs font-bold text-green underline-offset-2 hover:underline"
                    onClick={resetPending}
                  >
                    Cancel and try again
                  </button>
                </div>
              ) : null}
              <p className="text-[11px] leading-5 text-muted">A PayChangu prompt opens on your phone. Approve it with your PIN. Minimum MK 200.</p>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
