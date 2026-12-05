import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { CoverArt, MiniResourceRow, Screen, styles } from "@/components/mabuku";
import { getCatalog, getSavedKeys, toggleSaved, parseItemKey, keyFor, webAccountUrl } from "@/lib/mabuku-api";
import { getOfflineItems } from "@/lib/offline-library";

export default function BookDetailScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const parsed = parseItemKey((key ?? "").replace("-", ":"));
  const itemKey = parsed ? keyFor(parsed.itemType, parsed.id) : "";
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30 });
  const savedQuery = useQuery({ queryKey: ["mabuku-saved-keys"], queryFn: getSavedKeys, staleTime: 1000 * 30 });
  const offlineQuery = useQuery({ queryKey: ["mabuku-offline"], queryFn: getOfflineItems, enabled: Platform.OS !== "web" });
  const item =
    catalogQuery.data?.find((entry) => parsed && entry.itemType === parsed.itemType && entry.id === parsed.id) ??
    offlineQuery.data?.find((entry) => entry.key === itemKey);
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  if (!item) {
    return <Screen scroll={false}><View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28 }}><Text style={styles.sectionTitle}>Loading this resource…</Text><Text style={[styles.headingBody, { textAlign: "center", marginTop: 6 }]}>If it does not appear, return to the shelf and try again.</Text><Pressable onPress={() => router.back()} style={[styles.pill, { marginTop: 18, backgroundColor: MabukuColors.primary, borderColor: MabukuColors.primary }]}><Text style={styles.pillTextActive}>Back to the shelf</Text></Pressable></View></Screen>;
  }

  const isSaved = saved ?? (savedQuery.data ?? []).includes(item.key);
  const related = (catalogQuery.data ?? []).filter((entry) => entry.key !== item.key && entry.subject === item.subject).slice(0, 3);
  async function handleSave() {
    if (!item || saving) return;
    setSaving(true);
    try {
      const isSaved = await toggleSaved(item);
      setSaved(isSaved);
      void queryClient.invalidateQueries({ queryKey: ["mabuku-offline"] });
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === "auth_required") {
        Alert.alert("Sign in to download", "Create a free account in the app, then subscribe on the website to download books.", [
          { text: "Not now", style: "cancel" },
          { text: "Sign in", onPress: () => router.push("/sign-in") },
        ]);
      } else if (code === "subscription_required") {
        Alert.alert("Subscription needed", "Downloads cost MK 5,000 a month and include ad-free reading. Subscribe on the website, then come back.", [
          { text: "Not now", style: "cancel" },
          { text: "Subscribe on web", onPress: () => void Linking.openURL(webAccountUrl("subscription")) },
        ]);
      } else {
        Alert.alert("Couldn't save this book", "The download didn't finish. Check your connection and try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={22} color={MabukuColors.ink} /></Pressable><Text style={styles.eyebrow}>RESOURCE DETAIL</Text><Pressable onPress={() => void handleSave()} disabled={saving} hitSlop={12}>{saving ? <ActivityIndicator size="small" color={MabukuColors.primary} /> : <Ionicons name={isSaved ? "bookmark" : "bookmark-outline"} size={22} color={isSaved ? MabukuColors.accent : MabukuColors.ink} />}</Pressable></View>
        <View style={{ alignItems: "center", paddingVertical: 10 }}><CoverArt item={item} size="large" /><Text style={[styles.eyebrow, { marginTop: 18 }]}>{item.kindLabel.toUpperCase()}</Text><Text style={[styles.heading, { textAlign: "center", marginTop: 6 }]}>{item.title}</Text><Text style={[styles.headingBody, { textAlign: "center", marginTop: 6 }]}>{item.subject} · {item.form}{item.year ? ` · ${item.year}` : ""}</Text></View>
        <Pressable onPress={() => router.push(`/reader/${item.key.replace(":", "-")}`)} style={{ backgroundColor: MabukuColors.primary, borderRadius: 15, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><View><Text style={{ color: MabukuColors.mint, fontWeight: "800", letterSpacing: 1, fontSize: 11 }}>READY WHEN YOU ARE</Text><Text style={{ color: MabukuColors.paper, fontFamily: "Georgia", fontWeight: "700", fontSize: 19, marginTop: 3 }}>Open reading room</Text></View><Ionicons name="arrow-forward" size={23} color={MabukuColors.paper} /></Pressable>
        {isSaved ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: MabukuColors.mint, borderRadius: 13, padding: 12 }}><Ionicons name="cloud-done-outline" size={17} color={MabukuColors.primary} /><Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17 }}>Saved offline inside the app. It stays readable without internet and never appears in your Downloads folder.</Text></View> : <Pressable onPress={() => void handleSave()} style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 13, padding: 12 }}>{saving ? <ActivityIndicator size="small" color={MabukuColors.primary} /> : <Ionicons name="download-outline" size={17} color={MabukuColors.primary} />}<Text style={{ flex: 1, color: MabukuColors.ink, fontSize: 12, lineHeight: 17, fontWeight: "700" }}>{saving ? "Saving for offline reading…" : "Save for offline reading"}</Text></Pressable>}
        <View style={{ gap: 10 }}><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><View style={styles.pill}><Text style={styles.pillText}>{item.qualification ?? "Learning resource"}</Text></View><View style={styles.pill}><Text style={styles.pillText}>Rights-reviewed</Text></View></View><Text style={styles.headingBody}>{item.description ?? "A published resource from the Find Mabuku library."}</Text>{item.publisher ? <Text style={styles.resourceMeta}>Publisher · {item.publisher}</Text> : null}</View>
        {related.length ? <View><View style={styles.sectionRow}><Text style={styles.sectionTitle}>More in {item.subject}</Text></View>{related.map((entry) => <MiniResourceRow key={entry.key} item={entry} onPress={() => router.push(`/book/${entry.key.replace(":", "-")}`)} />)}</View> : null}
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
