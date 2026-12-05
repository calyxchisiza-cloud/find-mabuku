import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import { signInWithEmail, signUpWithEmail } from "@/lib/mabuku-api";

type Mode = "signin" | "signup";

export default function SignInScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    setError(null);
    setNotice(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email.trim(), password);
        router.replace("/(tabs)/profile");
      } else {
        const result = await signUpWithEmail(name.trim(), email.trim(), password);
        if (result.requiresConfirmation) {
          setNotice(result.message ?? "Account created. Check your email for the confirmation link, then sign in.");
          setMode("signin");
        } else {
          router.replace("/(tabs)/profile");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll={false}>
      <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={22} color={MabukuColors.ink} /></Pressable>
          <LogoLockup compact />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.eyebrow}>{mode === "signin" ? "WELCOME BACK" : "JOIN FIND MABUKU"}</Text>
          <Text style={styles.heading}>{mode === "signin" ? "Sign in to your shelf" : "Create a free account"}</Text>
          <Text style={styles.headingBody}>
            {mode === "signin"
              ? "Your saved shelf and account details stay with you."
              : "Browse freely. A free account keeps your shelf and unlocks wallet top-ups, subscriptions and selling."}
          </Text>
        </View>

        <View style={{ gap: 12 }}>
          {mode === "signup" ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Your name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Thoko Banda"
                placeholderTextColor={MabukuColors.muted}
                autoCapitalize="words"
                style={styles.input}
              />
            </View>
          ) : null}
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={MabukuColors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={styles.input}
            />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              placeholderTextColor={MabukuColors.muted}
              secureTextEntry
              style={styles.input}
            />
          </View>

          {error ? <Text style={{ color: MabukuColors.destructive, fontSize: 13, fontWeight: "700" }}>{error}</Text> : null}
          {notice ? <Text style={{ color: MabukuColors.primary, fontSize: 13, fontWeight: "700" }}>{notice}</Text> : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy}
            style={{ backgroundColor: MabukuColors.primary, borderRadius: 15, minHeight: 54, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: busy ? 0.75 : 1 }}
          >
            {busy ? <ActivityIndicator size="small" color={MabukuColors.paper} /> : <Ionicons name={mode === "signin" ? "log-in-outline" : "person-add-outline"} size={20} color={MabukuColors.paper} />}
            <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 15 }}>{mode === "signin" ? "Sign in" : "Create account"}</Text>
          </Pressable>

          <Pressable onPress={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); setNotice(null); }} style={{ paddingVertical: 8, alignItems: "center" }}>
            <Text style={{ color: MabukuColors.primary, fontWeight: "800", fontSize: 13 }}>
              {mode === "signin" ? "New here? Create a free account" : "Already have an account? Sign in"}
            </Text>
          </Pressable>
        </View>

        <Pressable onPress={() => router.replace("/(tabs)")} style={{ alignItems: "center", paddingVertical: 6 }}>
          <Text style={{ color: MabukuColors.muted, fontWeight: "700", fontSize: 12 }}>Keep browsing without an account</Text>
        </Pressable>

        <View style={{ backgroundColor: MabukuColors.mint, borderRadius: 15, padding: 14, flexDirection: "row", gap: 10 }}>
          <Ionicons name="information-circle-outline" size={18} color={MabukuColors.primary} />
          <Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17 }}>
            Top up your wallet, subscribe for downloads and withdraw earnings right here in the app. Selling books is set up on the website at find-mabuku.vercel.app — sign in there with the same email.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
