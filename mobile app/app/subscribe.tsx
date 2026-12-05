import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import { OperatorPicker, PhoneField, WaitingForPhone, formatMwk, useMomoPrefs } from "@/components/money";
import { useAuth } from "@/hooks/use-auth";
import {
  getAccountSummary,
  getSubscriptionPayment,
  startSubscriptionPayment,
} from "@/lib/mabuku-api";

const benefits = [
  { icon: "cloud-download-outline" as const, title: "Download every free book", body: "Save textbooks and papers to read without internet." },
  { icon: "ban-outline" as const, title: "No ads, anywhere", body: "The website and the app stay clean while your plan is active." },
  { icon: "reader-outline" as const, title: "Reading stays free", body: "You only pay for downloads and an ad-free experience." },
];

export default function SubscribeScreen() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const account = useQuery({
    queryKey: ["mabuku-account"],
    queryFn: getAccountSummary,
    enabled: Boolean(user),
    staleTime: 1000 * 30,
    retry: 1,
  });
  const { operator, setOperator, phone, setPhone, remember } = useMomoPrefs();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chargeId, setChargeId] = useState<string | null>(null);
  const [waitingMessage, setWaitingMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const subscription = account.data?.subscription;
  const price = subscription?.priceMwk ?? 5000;

  const payment = useQuery({
    queryKey: ["mabuku-sub-payment", chargeId],
    queryFn: () => getSubscriptionPayment(chargeId ?? ""),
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
      setSuccess(true);
      void queryClient.invalidateQueries({ queryKey: ["mabuku-account"] });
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

  async function pay() {
    if (!user) {
      router.push("/sign-in");
      return;
    }
    const number = phone.replace(/[^\d+]/g, "");
    if (number.replace(/\D/g, "").length < 9) {
      setError("Enter the mobile money number that will approve the prompt.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(false);
    try {
      const result = await startSubscriptionPayment(operator, number);
      remember(operator, number);
      if (result.state === "success") {
        setSuccess(true);
        await queryClient.invalidateQueries({ queryKey: ["mabuku-account"] });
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

        <View style={{ backgroundColor: MabukuColors.primary, borderRadius: 22, padding: 20, gap: 6, overflow: "hidden" }}>
          <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 1.4, color: "rgba(250,247,240,0.7)" }}>MABUKU PLUS</Text>
          <Text style={{ color: MabukuColors.paper, fontFamily: "Georgia", fontSize: 27, lineHeight: 32, fontWeight: "700" }}>Downloads and no ads, {formatMwk(price)} a month.</Text>
          <Text style={{ color: "rgba(250,247,240,0.78)", fontSize: 13, lineHeight: 19, marginTop: 4 }}>
            Pay with Airtel Money or TNM Mpamba. The cost is charged to your phone — no card needed.
          </Text>
        </View>

        {loading ? (
          <View style={{ alignItems: "center", paddingVertical: 30, gap: 10 }}>
            <ActivityIndicator color={MabukuColors.primary} />
            <Text style={styles.headingBody}>Checking your plan…</Text>
          </View>
        ) : !user ? (
          <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 12 }}>
            <Text style={styles.sectionTitle}>Sign in to subscribe</Text>
            <Text style={styles.headingBody}>A free account takes under a minute. You can subscribe right here in the app afterwards.</Text>
            <Pressable onPress={() => router.push("/sign-in")} style={{ backgroundColor: MabukuColors.primary, borderRadius: 13, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 14 }}>Sign in or create an account</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: subscription?.active ? MabukuColors.primary : MabukuColors.mint, alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name={subscription?.active ? "checkmark" : "star-outline"} size={20} color={subscription?.active ? MabukuColors.paper : MabukuColors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>
                    {subscription?.active ? `Active · ${subscription.daysLeft} day${subscription.daysLeft === 1 ? "" : "s"} left` : "Not subscribed yet"}
                  </Text>
                  <Text style={styles.resourceMeta}>
                    {subscription?.active
                      ? "Renewing adds another 30 days from today."
                      : "Subscribe to unlock downloads and remove ads."}
                  </Text>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                {benefits.map((benefit) => (
                  <View key={benefit.title} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                    <Ionicons name={benefit.icon} size={18} color={MabukuColors.primary} style={{ marginTop: 1 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: MabukuColors.ink, fontWeight: "800", fontSize: 13 }}>{benefit.title}</Text>
                      <Text style={{ color: MabukuColors.muted, fontSize: 12, lineHeight: 17 }}>{benefit.body}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            <View style={{ gap: 12 }}>
              <Text style={styles.label}>Pay with</Text>
              <OperatorPicker value={operator} onChange={setOperator} />
              <PhoneField value={phone} onChange={setPhone} />

              {error ? <Text style={{ color: MabukuColors.destructive, fontSize: 13, fontWeight: "700" }}>{error}</Text> : null}
              {success ? (
                <View style={{ backgroundColor: MabukuColors.mint, borderRadius: 13, padding: 13, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Ionicons name="checkmark-circle" size={20} color={MabukuColors.primary} />
                  <Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17, fontWeight: "700" }}>
                    Payment received. Downloads are unlocked and ads are off.
                  </Text>
                </View>
              ) : null}
              {chargeId ? <WaitingForPhone message={waitingMessage ?? undefined} /> : null}

              <Pressable
                onPress={() => void pay()}
                disabled={busy || Boolean(chargeId)}
                style={{
                  backgroundColor: MabukuColors.primary,
                  borderRadius: 15,
                  minHeight: 54,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 8,
                  opacity: busy || chargeId ? 0.75 : 1,
                }}
              >
                {busy ? <ActivityIndicator size="small" color={MabukuColors.paper} /> : <Ionicons name="phone-portrait-outline" size={19} color={MabukuColors.paper} />}
                <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 15 }}>
                  {subscription?.active ? `Renew for ${formatMwk(price)}` : `Pay ${formatMwk(price)}`}
                </Text>
              </Pressable>
              <Text style={{ color: MabukuColors.muted, fontSize: 11, lineHeight: 16, textAlign: "center" }}>
                Payments are collected by PayChangu. Approve the prompt on your phone with your mobile money PIN.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
