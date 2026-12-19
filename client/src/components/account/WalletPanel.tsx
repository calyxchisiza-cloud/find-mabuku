import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Banknote, Loader2, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { trpc } from "@/lib/trpc";
import { AmountChips, OperatorToggle, PhoneInput, WaitingBanner, validMomoPhone, useMomoPrefs } from "@/components/site/MomoFields";
import { momoOperators, mwk, formatMoneyDate, kindLabels, Field, inputClass } from "@/components/account/accountShared";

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
  const [confirmWithdraw, setConfirmWithdraw] = useState<{ amountMwk: number; operator: "airtel" | "tnm"; phone: string } | null>(null);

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
                setConfirmWithdraw({ amountMwk: Math.round(value), operator: momo.operator, phone: number });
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
      <ConfirmDialog
        open={confirmWithdraw !== null}
        title="Request this withdrawal?"
        description={confirmWithdraw ? `This takes ${mwk(confirmWithdraw.amountMwk)} out of your wallet now. Admin will send it to ${confirmWithdraw.phone}.` : "This takes the amount out of your wallet now."}
        confirmLabel="Yes, withdraw"
        pending={withdrawMutation.isPending}
        onConfirm={() => {
          if (!confirmWithdraw) return;
          withdrawMutation.mutate(confirmWithdraw, { onSettled: () => setConfirmWithdraw(null) });
        }}
        onClose={() => { if (!withdrawMutation.isPending) setConfirmWithdraw(null); }}
      />
    </div>
  );
}
