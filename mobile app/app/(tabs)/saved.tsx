import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, Text, View } from "react-native";

import { MabukuColors, type CatalogItem } from "@/constants/mabuku";
import { ResourceCard, Screen, styles } from "@/components/mabuku";
import { clearLastError, readLastError } from "@/lib/last-error";
import { getCatalog, getSavedKeys, toggleSaved } from "@/lib/mabuku-api";
import { formatBytes, getOfflineEntries } from "@/lib/offline-library";

export default function SavedScreen() {
  const native = Platform.OS !== "web";
  const queryClient = useQueryClient();
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30, retry: 1, retryDelay: 800, enabled: !native });
  const savedQuery = useQuery({ queryKey: ["mabuku-saved-keys"], queryFn: getSavedKeys, staleTime: 1000 * 30, enabled: !native });
  const offlineQuery = useQuery({ queryKey: ["mabuku-offline"], queryFn: getOfflineEntries, enabled: native });
  const [savedKeys, setSavedKeys] = useState<string[] | null>(null);
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    void readLastError().then((entry) => setLastError(entry?.message ?? null));
  }, []);

  const keys = savedKeys ?? savedQuery.data ?? [];
  const webItems = (catalogQuery.data ?? []).filter((item) => keys.includes(item.key));
  const entries = offlineQuery.data ?? [];
  const items: CatalogItem[] = native
    ? entries.map((entry) => entry.item).filter((item): item is CatalogItem => Boolean(item?.key && item?.title))
    : webItems;
  const totalBytes = entries.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0);
  const loading = native ? offlineQuery.isLoading : catalogQuery.isLoading || savedQuery.isLoading;

  async function remove(item: CatalogItem) {
    if (removingKey) return;
    setRemovingKey(item.key);
    try {
      const isSaved = await toggleSaved(item);
      if (!isSaved) {
        setSavedKeys(keys.filter((key) => key !== item.key));
        void queryClient.invalidateQueries({ queryKey: ["mabuku-offline"] });
        void queryClient.invalidateQueries({ queryKey: ["mabuku-saved-keys"] });
      }
    } catch {
      Alert.alert("Couldn't remove this book", "Please try again.");
    } finally {
      setRemovingKey(null);
    }
  }

  return (
    <Screen>
      <View style={styles.screenContent}>
        <View><Text style={styles.eyebrow}>YOUR SHELF</Text><Text style={styles.heading}>Keep it close.</Text><Text style={[styles.headingBody, { marginTop: 5 }]}>Save a book once and read it without internet.</Text></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: MabukuColors.mint, borderRadius: 13, padding: 12 }}><Ionicons name="cloud-download-outline" size={17} color={MabukuColors.primary} /><Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17 }}>Saved books are stored inside the app only — never in your phone's Downloads folder. Your website shelf at findmabuku.online is separate.</Text></View>
        {native && entries.length ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Ionicons name="phone-portrait-outline" size={15} color={MabukuColors.muted} /><Text style={{ color: MabukuColors.muted, fontSize: 12, fontWeight: "700" }}>{entries.length} {entries.length === 1 ? "book" : "books"} on this device{totalBytes ? ` · ${formatBytes(totalBytes)}` : ""}</Text></View> : null}
        {loading ? <Text style={styles.headingBody}>Loading your shelf…</Text> : null}
        {!loading && !items.length ? <View style={{ alignItems: "center", paddingVertical: 70 }}><Ionicons name="cloud-download-outline" size={44} color={MabukuColors.sage} /><Text style={[styles.sectionTitle, { marginTop: 14 }]}>Your shelf is waiting.</Text><Text style={[styles.headingBody, { textAlign: "center", maxWidth: 260, marginTop: 5 }]}>Tap the bookmark on any book or paper to save it for offline reading.</Text></View> : null}
        <View style={{ gap: 12 }}>{items.map((item) => <ResourceCard key={item.key} item={item} saved saving={removingKey === item.key} onToggleSave={() => void remove(item)} onPress={() => router.push(`/book/${item.key.replace(":", "-")}`)} />)}</View>
        {native && entries.length ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: MabukuColors.cream, borderRadius: 13, padding: 12 }}><Ionicons name="lock-closed-outline" size={16} color={MabukuColors.ink} /><Text style={{ flex: 1, color: MabukuColors.ink, fontSize: 12, lineHeight: 17 }}>These files live in the app's private storage. Removing a book here deletes its copy from this device.</Text></View> : null}
        {lastError ? <View style={{ gap: 6, backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 13, padding: 12 }}><Text style={{ color: MabukuColors.muted, fontSize: 10, fontWeight: "900", letterSpacing: 0.8 }}>LAST APP ERROR</Text><Text style={{ color: MabukuColors.ink, fontSize: 12, lineHeight: 17 }}>{lastError}</Text><Pressable onPress={() => { void clearLastError(); setLastError(null); }} hitSlop={8}><Text style={{ color: MabukuColors.primary, fontSize: 12, fontWeight: "800" }}>Dismiss</Text></Pressable></View> : null}
        {native && removingKey ? <ActivityIndicator color={MabukuColors.primary} /> : null}
      </View>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
