import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import { concentricRadius } from "@/lib/radius";
import { setPromoEnabled } from "@/components/PromoNudges";
import { useAuth } from "@/hooks/use-auth";
import { PROMO_CHOICE_KEY } from "@/lib/promo-messages";
import { getAccountSummary, webAccountUrl } from "@/lib/mabuku-api";

// Account card: radius 18, 1px border, 16px padding → children share its corner centre.
const ACCOUNT_INNER_RADIUS = concentricRadius({ outer: 18, padding: 16, border: 1, own: 13 });

function formatMwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-GB")}`;
}

export default function ProfileScreen() {
  const { user, loading, logout } = useAuth();
  const [tipsOn, setTipsOn] = useState(false);
  const accountQuery = useQuery({
    queryKey: ["mabuku-account"],
    queryFn: getAccountSummary,
    enabled: Boolean(user),
    staleTime: 1000 * 30,
    retry: 1,
  });
  const subscription = accountQuery.data?.subscription;
  const wallet = accountQuery.data?.wallet;

  useEffect(() => {
    void AsyncStorage.getItem(PROMO_CHOICE_KEY).then((value) => setTipsOn(value === "on")).catch(() => undefined);
  }, []);

  return (
    <Screen scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><LogoLockup /><Ionicons name="settings-outline" size={21} color={MabukuColors.muted} /></View>
        <View style={{ backgroundColor: MabukuColors.primary, borderRadius: 22, padding: 20, minHeight: 186, overflow: "hidden" }}><Text style={[styles.heroKicker, { color: "rgba(250,247,240,0.72)" }]}>{user ? "YOUR MABUKU" : "STUDY TOGETHER"}</Text><Text style={[styles.heroTitle, { color: MabukuColors.paper }]}>{user ? `Good to have you here, ${user.name ?? "reader"}.` : "A library that makes room for every learner."}</Text><Text style={[styles.heroBody, { color: "rgba(250,247,240,0.78)" }]}>{user ? "Your shelf, subscription and wallet live here in the app and on the website." : "Browse freely, then sign in when you want your shelf to follow you."}</Text><View style={{ position: "absolute", right: -24, bottom: -26, width: 150, height: 150, borderRadius: 75, backgroundColor: "rgba(250,247,240,0.08)" }} /><View style={{ position: "absolute", right: 34, top: 26, width: 12, height: 12, borderRadius: 6, backgroundColor: MabukuColors.accent }} /></View>

        {loading ? (
          <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16 }}><Text style={styles.sectionTitle}>Checking account…</Text></View>
        ) : user ? (
          <>
            <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: MabukuColors.mint, alignItems: "center", justifyContent: "center" }}><Text style={{ color: MabukuColors.primary, fontWeight: "900", fontSize: 17 }}>{(user.name ?? user.email ?? "M").slice(0, 1).toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}><Text style={styles.sectionTitle}>{user.name ?? "Mabuku reader"}</Text><Text style={styles.resourceMeta}>{user.email ?? "Signed in"}</Text></View>
                <Pressable onPress={() => void logout()} hitSlop={10}><Ionicons name="log-out-outline" size={21} color={MabukuColors.muted} /></Pressable>
              </View>

              {accountQuery.isLoading ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><ActivityIndicator size="small" color={MabukuColors.primary} /><Text style={styles.headingBody}>Checking your plan…</Text></View>
              ) : accountQuery.error ? (
                <Text style={[styles.headingBody, { color: MabukuColors.destructive }]}>Could not load your plan. Pull the page again later.</Text>
              ) : (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1, backgroundColor: MabukuColors.mint, borderRadius: ACCOUNT_INNER_RADIUS, padding: 12 }}>
                    <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 0.8, color: MabukuColors.primary }}>SUBSCRIPTION</Text>
                    <Text style={{ color: MabukuColors.primary, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 4 }}>{subscription?.active ? `Active · ${subscription.daysLeft} days` : "Not active"}</Text>
                    <Text style={{ color: MabukuColors.primary, fontSize: 11, marginTop: 3 }}>{formatMwk(subscription?.priceMwk ?? 5000)} a month</Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: MabukuColors.cream, borderRadius: ACCOUNT_INNER_RADIUS, padding: 12 }}>
                    <Text style={{ fontSize: 10, fontWeight: "900", letterSpacing: 0.8, color: MabukuColors.muted }}>WALLET</Text>
                    <Text style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 4 }}>{formatMwk(wallet?.balanceMwk ?? 0)}</Text>
                    <Text style={{ color: MabukuColors.muted, fontSize: 11, marginTop: 3 }}>For buying books</Text>
                  </View>
                </View>
              )}

              <Pressable onPress={() => router.push("/subscribe")} style={{ backgroundColor: MabukuColors.primary, borderRadius: ACCOUNT_INNER_RADIUS, minHeight: 48, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 }}>
                <Ionicons name={subscription?.active ? "calendar-outline" : "card-outline"} size={18} color={MabukuColors.paper} />
                <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 13 }}>{subscription?.active ? "Manage subscription" : "Subscribe · MK 5,000/month"}</Text>
              </Pressable>
            </View>

            <View style={{ gap: 10 }}>
              <Text style={styles.sectionTitle}>Money & selling</Text>
              <Pressable onPress={() => router.push("/wallet")} style={{ backgroundColor: MabukuColors.card, borderRadius: 15, borderWidth: 1, borderColor: MabukuColors.border, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Ionicons name="wallet-outline" size={21} color={MabukuColors.primary} />
                <View style={{ flex: 1 }}><Text style={styles.resourceTitle}>Top up or withdraw</Text><Text style={styles.resourceMeta}>Mobile money top-ups and withdrawals, right in the app.</Text></View>
                <Ionicons name="chevron-forward" size={17} color={MabukuColors.muted} />
              </Pressable>
              <Pressable onPress={() => void Linking.openURL(webAccountUrl("selling"))} style={{ backgroundColor: MabukuColors.card, borderRadius: 15, borderWidth: 1, borderColor: MabukuColors.border, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Ionicons name="storefront-outline" size={21} color={MabukuColors.primary} />
                <View style={{ flex: 1 }}><Text style={styles.resourceTitle}>Sell your own book</Text><Text style={styles.resourceMeta}>Upload a PDF, set a price and get paid. Managed on the website.</Text></View>
                <Ionicons name="open-outline" size={17} color={MabukuColors.muted} />
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 10 }}><Text style={styles.sectionTitle}>Browse without an account</Text><Text style={styles.headingBody}>The catalog and reading links work without sign-in. Sign in to keep a shelf, download books and manage your subscription — a free account takes under a minute.</Text></View>
            <Pressable onPress={() => router.push("/sign-in")} style={{ backgroundColor: MabukuColors.primary, borderRadius: 15, minHeight: 54, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><View><Text style={{ color: MabukuColors.mint, fontWeight: "900", fontSize: 11, letterSpacing: 1 }}>ACCOUNT</Text><Text style={{ color: MabukuColors.paper, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 2 }}>Sign in or create one</Text></View><Ionicons name="arrow-forward" size={22} color={MabukuColors.paper} /></Pressable>
          </>
        )}

        <Pressable
          onPress={() => {
            const next = !tipsOn;
            setTipsOn(next);
            void setPromoEnabled(next);
          }}
          style={{ backgroundColor: MabukuColors.card, borderRadius: 15, borderWidth: 1, borderColor: MabukuColors.border, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <Ionicons name={tipsOn ? "notifications" : "notifications-outline"} size={21} color={MabukuColors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.resourceTitle}>Library tips</Text>
            <Text style={styles.resourceMeta}>{tipsOn ? "On — reminders about every six hours" : "Off — turn on for new books, Plus and support tips"}</Text>
          </View>
          <Text style={{ color: MabukuColors.primary, fontWeight: "800", fontSize: 12 }}>{tipsOn ? "ON" : "OFF"}</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/contribute")} style={{ backgroundColor: MabukuColors.accent, borderRadius: 15, minHeight: 54, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><View><Text style={{ color: MabukuColors.ink, fontWeight: "900", fontSize: 11, letterSpacing: 1 }}>CONTRIBUTE</Text><Text style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 2 }}>Share a paper</Text></View><Ionicons name="arrow-forward" size={22} color={MabukuColors.ink} /></Pressable>
        <View style={{ gap: 13 }}><Text style={styles.sectionTitle}>About the library</Text><Text style={styles.headingBody}>Find Mabuku gathers rights-reviewed textbooks, revision guides, syllabi, and MANEB papers for Form 1–4 learners across Malawi. Reading stays free — a subscription adds downloads and removes ads.</Text><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><View style={styles.pill}><Text style={styles.pillText}>Rights-reviewed files</Text></View><View style={styles.pill}><Text style={styles.pillText}>Free to read</Text></View><View style={styles.pill}><Text style={styles.pillText}>Built for Malawi</Text></View></View></View>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
