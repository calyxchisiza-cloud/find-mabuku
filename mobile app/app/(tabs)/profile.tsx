import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import { useAuth } from "@/hooks/use-auth";

export default function ProfileScreen() {
  const { user, loading } = useAuth();
  return (
    <Screen scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><LogoLockup /><Ionicons name="settings-outline" size={21} color={MabukuColors.muted} /></View>
        <View style={{ backgroundColor: MabukuColors.primary, borderRadius: 22, padding: 20, minHeight: 186, overflow: "hidden" }}><Text style={[styles.heroKicker, { color: "rgba(250,247,240,0.72)" }]}>{user ? "YOUR MABUKU" : "STUDY TOGETHER"}</Text><Text style={[styles.heroTitle, { color: MabukuColors.paper }]}>{user ? `Good to have you here, ${user.name ?? "reader"}.` : "A library that makes room for every learner."}</Text><Text style={[styles.heroBody, { color: "rgba(250,247,240,0.78)" }]}>{user ? "Your saved resources and contributions will live here." : "Browse freely, then sign in when you want your shelf to follow you."}</Text><View style={{ position: "absolute", right: -24, bottom: -26, width: 150, height: 150, borderRadius: 75, backgroundColor: "rgba(250,247,240,0.08)" }} /><View style={{ position: "absolute", right: 34, top: 26, width: 12, height: 12, borderRadius: 6, backgroundColor: MabukuColors.accent }} /></View>
        <View style={{ backgroundColor: MabukuColors.card, borderRadius: 18, borderWidth: 1, borderColor: MabukuColors.border, padding: 16, gap: 10 }}><Text style={styles.sectionTitle}>{loading ? "Checking account…" : user ? "Account connected" : "Browse without an account"}</Text><Text style={styles.headingBody}>{user ? "Your account can sync saved library items and show your submissions." : "The catalog and reading links work without sign-in. Books you save are stored inside the app for offline reading; your website shelf lives at find-mabuku.vercel.app."}</Text></View>
        <Pressable onPress={() => router.push("/contribute")} style={{ backgroundColor: MabukuColors.accent, borderRadius: 15, minHeight: 54, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><View><Text style={{ color: MabukuColors.ink, fontWeight: "900", fontSize: 11, letterSpacing: 1 }}>CONTRIBUTE</Text><Text style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 2 }}>Share a paper</Text></View><Ionicons name="arrow-forward" size={22} color={MabukuColors.ink} /></Pressable>
        <View style={{ gap: 13 }}><Text style={styles.sectionTitle}>About the library</Text><Text style={styles.headingBody}>Find Mabuku gathers rights-reviewed textbooks, revision guides, syllabi, and MANEB papers for Form 1–4 learners across Malawi. No dead links. No cost for students or teachers.</Text><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><View style={styles.pill}><Text style={styles.pillText}>Rights-reviewed files</Text></View><View style={styles.pill}><Text style={styles.pillText}>Free to read</Text></View><View style={styles.pill}><Text style={styles.pillText}>Built for Malawi</Text></View></View></View>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
