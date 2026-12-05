import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import {
  AmountField,
  OperatorPicker,
  PhoneField,
  PresetAmounts,
  WaitingForPhone,
  formatMwk,
  useMomoPrefs,
} from "@/components/money";
import { useAuth } from "@/hooks/use-auth";
import {
  getAccountSummary,
  getWalletPayment,
  getWalletTransactions,
  getWalletWithdrawals,
  requestWithdrawal,
  startWalletTopup,
  type WithdrawalRow,
} from "@/lib/mabuku-api";

type Mode = "topup" | "withdraw";

const TOPUP_PRESETS = [1000, 2000, 5000, 10000];

const kindLabels: Record<string, string> = {
  topup: "Wallet top-up",
  purchase: "Book purchase",
  sale: "Sale earning",
  withdrawal: "Withdrawal",
  withdrawal_refund: "Withdrawal returned",
  adjustment: "Adjustment",
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function statusStyle(status: string): { backgroundColor: string; color: string; label: string } {
  if (status === "paid" || status === "success") return { backgroundColor: MabukuColors.mint, color: MabukuColors.primary, label: "Paid" };
  if (status === "failed" || status === "rejected") return { backgroundColor: "#FBE9E7", color: MabukuColors.destructive, label: "Failed" };
  if (status === "processing") return { backgroundColor: MabukuColors.cream, color: MabukuColors.ink, label: "Processing" };
  return { backgroundColor: MabukuColors.cream, color: MabukuColors.muted, label: "Requested" };
}

function WithdrawalList({ rows }: { rows: WithdrawalRow[] }) {
  if (rows.length === 0) return null;
  return (
    <View style={{ marginTop: 4, borderTopWidth: 1, borderTopColor: MabukuColors.border }}>
      {rows.map((row) => {
        const tone = statusStyle(row.status);
        return (
          <View key={row.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: MabukuColors.border }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: MabukuColors.ink, fontWeight: "800", fontSize: 13 }}>{formatMwk(row.amountMwk)}</Text>
              <Text style={{ color: MabukuColors.muted, fontSize: 11, marginTop: 2 }}>
                {row.operatorRef === "tnm" ? "TNM Mpamba" : "Airtel Money"} · {formatDate(row.createdAt)}
              </Text>
            </View>
            <View style={{ borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: tone.backgroundColor }}>
              <Text style={{ color: tone.color, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 }}>{tone.label.toUpperCase()}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export default function WalletScreen() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const account = useQuery({
    queryKey: ["mabuku-account"],
    queryFn: getAccountSummary,
    enabled: Boolean(user),
    staleTime: 1000 * 30,
    retry: 1,
  });
  const transactions = useQuery({
    queryKey: ["mabuku-wallet-transactions"],
    queryFn: getWalletTransactions,
    enabled: Boolean(user),
    staleTime: 1000 * 30,
  });
  const withdrawals = useQuery({
    queryKey: ["mabuku-wallet-withdrawals"],
    queryFn: getWalletWithdrawals,
    enabled: Boolean(user),
    staleTime: 1000 * 30,
  });

  const { operator, setOperator, phone, setPhone, remember } = useMomoPrefs();
  const [mode, setMode] = useState<Mode>("topup");
  const [amount, setAmount] = useState("5000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [waitingMessage, setWaitingMessage] = useState<string | null>(null);

  const wallet = account.data?.wallet;
  const balance = wallet?.balanceMwk ?? 0;

  const payment = useQuery({
    queryKey: ["mabuku-wallet-payment", chargeId],
    queryFn: () => getWalletPayment(chargeId ?? ""),
    enabled: Boolean(chargeId),
    refetchInterval: chargeId ? 4000 : false,
    retry: false,
  });

  useEffect(() => {
    const state = payment.data?.payment.status;
    if (!chargeId || !state) return;
    if (payment.data?.payment.message) setWaitingMessage(payment.data.payment.message);
    if (state === "success") {
      setChargeId(null);
      setNotice("Wallet topped up.");
      void queryClient.invalidateQueries({ queryKey: ["mabuku-account"] });
      void queryClient.invalidateQueries({ queryKey: ["mabuku-wallet-transactions"] });
    } else if (state === "failed") {
      setChargeId(null);
      setError(payment.data?.payment.message ?? "The payment did not go through.");
    }
  }, [chargeId, payment.data?.payment.status, payment.data?.payment.message, queryClient]);

  useEffect(() => {
    if (!payment.isError) return;
    setChargeId(null);
    setError(payment.error instanceof Error ? payment.error.message : "Could not check the payment. Try again.");
  }, [payment.isError, payment.error]);

  function validPhone(): string | null {
    const number = phone.replace(/[^\d+]/g, "");
    if (number.replace(/\D/g, "").length < 9) {
      setError("Enter the mobile money number, for example 0991234567.");
      return null;
    }
    return number;
  }

  async function topup() {
    if (!user || busy) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 500) {
      setError("Top-ups start at MK 500.");
      return;
    }
    const number = validPhone();
    if (!number) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await startWalletTopup(Math.round(value), operator, number);
      remember(operator, number);
      if (result.state === "success") {
        setNotice("Wallet topped up.");
        await queryClient.invalidateQueries({ queryKey: ["mabuku-account"] });
        await queryClient.invalidateQueries({ queryKey: ["mabuku-wallet-transactions"] });
        return;
      }
      if (result.state === "failed") {
        setError(result.message ?? "The payment did not go through.");
        return;
      }
      setWaitingMessage(result.message ?? null);
      setChargeId(result.chargeId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The payment could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!user || busy) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 5000) {
      setError("Withdrawals start at MK 5,000.");
      return;
    }
    if (value > balance) {
      setError(`Your wallet has ${formatMwk(balance)}. Enter a smaller amount.`);
      return;
    }
    const number = validPhone();
    if (!number) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await requestWithdrawal(Math.round(value), operator, number);
      remember(operator, number);
      setNotice("Withdrawal requested. It is sent to your mobile money number after a quick check.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mabuku-account"] }),
        queryClient.invalidateQueries({ queryKey: ["mabuku-wallet-transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["mabuku-wallet-withdrawals"] }),
      ]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The withdrawal could not be requested.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll={false}>
      <ScrollView
        contentContainerStyle={styles.screenContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="arrow-back" size={22} color={MabukuColors.ink} />
          </Pressable>
          <LogoLockup compact />
        </View>

        <View style={{ backgroundColor: MabukuColors.primary, borderRadius: 22, padding: 20, gap: 4 }}>
          <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 1.4, color: "rgba(250,247,240,0.7)" }}>MABUKU WALLET</Text>
          <Text style={{ color: MabukuColors.paper, fontFamily: "Georgia", fontSize: 34, lineHeight: 40, fontWeight: "700" }}>
            {formatMwk(balance)}
          </Text>
          <Text style={{ color: "rgba(250,247,240,0.75)", fontSize: 12 }}>
            Earned {formatMwk(wallet?.earnedMwk ?? 0)} · spent {formatMwk(wallet?.spentMwk ?? 0)}
          </Text>
        </View>

        {loading ? (
          <View style={{ alignItems: "center", paddingVertical: 30, gap: 10 }}>
            <ActivityIndicator color={MabukuColors.primary} />
            <Text style={styles.headingBody}>Opening your wallet…</Text>
          </View>
        ) : !user ? (
          <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 12 }}>
            <Text style={styles.sectionTitle}>Sign in to use your wallet</Text>
            <Text style={styles.headingBody}>Top up, buy books and withdraw earnings with a free account.</Text>
            <Pressable onPress={() => router.push("/sign-in")} style={{ backgroundColor: MabukuColors.primary, borderRadius: 13, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 14 }}>Sign in or create an account</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {([
                { id: "topup", label: "Top up", icon: "add-circle-outline" as const },
                { id: "withdraw", label: "Withdraw", icon: "arrow-up-circle-outline" as const },
              ] as const).map((entry) => {
                const selected = mode === entry.id;
                return (
                  <Pressable
                    key={entry.id}
                    onPress={() => {
                      setMode(entry.id);
                      setAmount(entry.id === "topup" ? "5000" : String(Math.min(Math.max(balance, 5000), 50000)));
                      setError(null);
                      setNotice(null);
                    }}
                    style={{
                      flex: 1,
                      minHeight: 46,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: selected ? MabukuColors.primary : MabukuColors.border,
                      backgroundColor: selected ? MabukuColors.primary : MabukuColors.card,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <Ionicons name={entry.icon} size={17} color={selected ? MabukuColors.paper : MabukuColors.ink} />
                    <Text style={{ color: selected ? MabukuColors.paper : MabukuColors.ink, fontWeight: "900", fontSize: 13 }}>{entry.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 12 }}>
              <Text style={styles.sectionTitle}>{mode === "topup" ? "Top up with mobile money" : "Withdraw to mobile money"}</Text>
              <Text style={styles.headingBody}>
                {mode === "topup"
                  ? "PayChangu sends a prompt to your phone. Approve it with your mobile money PIN. Minimum MK 500."
                  : "Minimum MK 5,000. It is sent to your number after a quick check."}
              </Text>

              {mode === "topup" ? (
                <PresetAmounts
                  amounts={TOPUP_PRESETS}
                  value={amount}
                  onPick={(value) => {
                    setAmount(String(value));
                    setError(null);
                  }}
                />
              ) : null}

              <AmountField value={amount} onChange={(value) => { setAmount(value); setError(null); }} />
              <OperatorPicker value={operator} onChange={setOperator} />
              <PhoneField value={phone} onChange={setPhone} />

              {error ? <Text style={{ color: MabukuColors.destructive, fontSize: 13, fontWeight: "700" }}>{error}</Text> : null}
              {notice ? (
                <View style={{ backgroundColor: MabukuColors.mint, borderRadius: 13, padding: 13, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Ionicons name="checkmark-circle" size={20} color={MabukuColors.primary} />
                  <Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17, fontWeight: "700" }}>{notice}</Text>
                </View>
              ) : null}
              {chargeId ? <WaitingForPhone message={waitingMessage ?? undefined} /> : null}

              <Pressable
                onPress={() => void (mode === "topup" ? topup() : withdraw())}
                disabled={busy || Boolean(chargeId)}
                style={{
                  backgroundColor: mode === "topup" ? MabukuColors.primary : MabukuColors.ink,
                  borderRadius: 15,
                  minHeight: 52,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 8,
                  opacity: busy || chargeId ? 0.75 : 1,
                }}
              >
                {busy ? <ActivityIndicator size="small" color={MabukuColors.paper} /> : <Ionicons name={mode === "topup" ? "phone-portrait-outline" : "cash-outline"} size={19} color={MabukuColors.paper} />}
                <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 14 }}>
                  {mode === "topup" ? "Send payment prompt" : "Request withdrawal"}
                </Text>
              </Pressable>
            </View>

            <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 8 }}>
              <Text style={styles.sectionTitle}>Recent wallet activity</Text>
              {transactions.isLoading ? (
                <Text style={styles.headingBody}>Loading activity…</Text>
              ) : (transactions.data ?? []).length === 0 ? (
                <Text style={styles.headingBody}>No wallet activity yet. Top up or sell a book to start.</Text>
              ) : (
                <View style={{ borderTopWidth: 1, borderTopColor: MabukuColors.border }}>
                  {(transactions.data ?? []).map((row) => (
                    <View key={row.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: MabukuColors.border }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: MabukuColors.ink, fontWeight: "800", fontSize: 13 }}>{kindLabels[row.kind] ?? row.kind}</Text>
                        <Text style={{ color: MabukuColors.muted, fontSize: 11, marginTop: 2 }}>
                          {formatDate(row.createdAt)}
                          {row.note ? ` · ${row.note}` : ""}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={{ color: row.amountMwk >= 0 ? MabukuColors.primary : MabukuColors.ink, fontWeight: "900", fontSize: 13 }}>
                          {row.amountMwk >= 0 ? "+" : "−"}
                          {formatMwk(Math.abs(row.amountMwk))}
                        </Text>
                        <Text style={{ color: MabukuColors.muted, fontSize: 10 }}>Balance {formatMwk(row.balanceAfterMwk)}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {(withdrawals.data ?? []).length > 0 ? (
              <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 8 }}>
                <Text style={styles.sectionTitle}>Withdrawal requests</Text>
                <WithdrawalList rows={withdrawals.data ?? []} />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
