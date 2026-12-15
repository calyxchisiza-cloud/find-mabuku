import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { createElement, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, Pressable, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import * as FileSystem from "expo-file-system/legacy";

import { MabukuColors, MABUKU_BASE_URL } from "@/constants/mabuku";
import { CoverArt, Screen, styles } from "@/components/mabuku";
import { getCatalog, getLibraryGate, parseItemKey, readerUrl, resolveDocumentUrl, keyFor, toggleSaved } from "@/lib/mabuku-api";
import { ensureOfflineViewer, ensurePdfjsVendor, getOfflineEntries, entryIsPdf, type OfflineEntry } from "@/lib/offline-library";
import { buildPdfViewerHtml } from "@/lib/pdf-viewer-html";

function LoadingState({ label = "Loading document…" }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={MabukuColors.primary} />
      <Text style={[styles.headingBody, { marginTop: 10 }]}>{label}</Text>
    </View>
  );
}

export default function ReaderScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const parsed = parseItemKey((key ?? "").replace("-", ":"));
  const itemKey = parsed ? keyFor(parsed.itemType, parsed.id) : "";
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30, retry: 1, retryDelay: 800 });
  const offlineQuery = useQuery({ queryKey: ["mabuku-offline"], queryFn: getOfflineEntries, enabled: Platform.OS !== "web" });
  const offlineEntry = offlineQuery.data?.find((entry) => entry.key === itemKey) ?? null;
  const catalogItem =
    catalogQuery.data?.find((entry) => parsed && entry.itemType === parsed.itemType && entry.id === parsed.id) ??
    offlineEntry?.item;
  const gateQuery = useQuery({
    queryKey: ["mabuku-library-gate", parsed?.itemType, parsed?.id],
    queryFn: () => getLibraryGate(parsed!.itemType, parsed!.id),
    enabled: Boolean(parsed && !catalogQuery.isLoading && !catalogItem),
    retry: false,
    staleTime: 30_000,
  });
  const item = catalogItem ?? (gateQuery.data?.status === "ok" ? gateQuery.data.item : undefined);
  const needsPlus = gateQuery.data?.status === "plus_required";
  const plusTitle = gateQuery.data?.status === "plus_required" ? gateQuery.data.title : null;
  const url = item ? readerUrl(item) : "";
  const [androidHtml, setAndroidHtml] = useState("");
  const [offlineUri, setOfflineUri] = useState<string | null>(null);
  const [preparingOffline, setPreparingOffline] = useState(false);
  const [embedFailed, setEmbedFailed] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const isSaved = savedOverride ?? offlineEntry !== null;

  function applySavedState(next: boolean) {
    setSavedOverride(next);
    queryClient.setQueryData(["mabuku-saved-keys"], (current: string[] | undefined) => {
      const keys = new Set(current ?? []);
      if (next) keys.add(itemKey);
      else keys.delete(itemKey);
      return Array.from(keys);
    });
    void queryClient.invalidateQueries({ queryKey: ["mabuku-offline"] });
  }

  function handleSavePress() {
    if (!item || saving) return;
    if (isSaved) {
      if (Platform.OS === "web") {
        void runSave();
        return;
      }
      Alert.alert("Remove saved copy?", "This deletes the offline file from this device.", [
        { text: "Keep it", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => void runSave() },
      ]);
      return;
    }
    void runSave();
  }

  async function runSave() {
    if (!item || saving) return;
    setSaving(true);
    try {
      const next = await toggleSaved(item);
      applySavedState(next);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === "auth_required") {
        Alert.alert("Sign in to download", "Create a free account in the app, then subscribe to download books.", [
          { text: "Not now", style: "cancel" },
          { text: "Sign in", onPress: () => router.push("/sign-in") },
        ]);
      } else if (code === "subscription_required") {
        Alert.alert("Subscription needed", "Downloads cost MK 5,000 a month and include ad-free reading. Subscribe right here in the app.", [
          { text: "Not now", style: "cancel" },
          { text: "Subscribe", onPress: () => router.push("/subscribe") },
        ]);
      } else {
        Alert.alert("Couldn't save this book", "The download didn't finish. Check your connection and try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  // A saved copy takes priority: it reads the private app-storage file, not the network.
  useEffect(() => {
    if (Platform.OS === "web" || !offlineEntry) {
      setOfflineUri(null);
      return;
    }
    let cancelled = false;
    setPreparingOffline(true);
    setEmbedFailed(false);
    void ensureOfflineViewer(offlineEntry)
      .then((uri) => {
        if (cancelled) return;
        setOfflineUri(uri);
        if (!uri) setEmbedFailed(true);
      })
      .catch(() => {
        if (!cancelled) {
          setOfflineUri(null);
          setEmbedFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setPreparingOffline(false);
      });
    return () => {
      cancelled = true;
    };
  }, [offlineEntry?.key, offlineEntry?.savedAt, reloadNonce]);

  // Android WebView has no PDF engine: resolve the signed URL in native code,
  // then render the pages with PDF.js inside the WebView so it stays in-app.
  useEffect(() => {
    if (Platform.OS !== "android" || !url || offlineEntry) return;
    let cancelled = false;
    setAndroidHtml("");
    setEmbedFailed(false);
    void (async () => {
      // The engine is cached on the device after first use, so later opens need
      // only the book itself — no CDN round trip on a slow network.
      let vendor: { lib: string; worker: string } | undefined;
      try {
        vendor = await ensurePdfjsVendor();
      } catch {
        vendor = undefined;
      }
      if (cancelled) return;
      const resolved = await resolveDocumentUrl(url);
      if (!cancelled) setAndroidHtml(buildPdfViewerHtml(resolved, vendor));
    })();
    return () => {
      cancelled = true;
    };
  }, [url, reloadNonce, offlineEntry?.key]);

  async function openExternalDocument(target = url) {
    if (!target) return;
    if (typeof WebBrowser.openBrowserAsync === "function") {
      try {
        await WebBrowser.openBrowserAsync(target);
        return;
      } catch {
        // Fall through to Linking below.
      }
    }
    if (await Linking.canOpenURL(target)) await Linking.openURL(target);
  }

  /** Open a non-PDF offline file (DOCX/DOC) using the device's native document viewer. */
  async function openOfflineDocumentNatively(entry: OfflineEntry, fileLocalUri: string) {
    try {
      let openUri = fileLocalUri;
      if (Platform.OS === "android") {
        // Android 7+ blocks file:// URIs for external apps; convert to content://
        openUri = await (FileSystem as unknown as { getContentUriAsync: (uri: string) => Promise<string> }).getContentUriAsync(fileLocalUri);
      }
      if (await Linking.canOpenURL(openUri)) {
        await Linking.openURL(openUri);
      } else {
        Alert.alert(
          "No app found",
          "Install a Word or document viewer app (e.g. Microsoft Word, WPS Office) to open this file.",
        );
      }
    } catch {
      Alert.alert("Could not open file", "No app is installed that can open this document type. Try installing a Word viewer.");
    }
  }

  function retry() {
    setEmbedFailed(false);
    setReloadNonce((n) => n + 1);
  }

  function renderViewer() {
    if (embedFailed) {
      return (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Ionicons name="document-text-outline" size={36} color={MabukuColors.muted} />
          <Text style={[styles.headingBody, { textAlign: "center" }]}>
            {offlineEntry ? "This saved copy could not be opened." : "This file could not be rendered inside the app."}
          </Text>
          <Pressable onPress={retry} style={{ backgroundColor: MabukuColors.primary, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 13 }}>
            <Text style={{ color: MabukuColors.paper, fontWeight: "900" }}>Try again</Text>
          </Pressable>
          {!offlineEntry && item?.sourceUrl ? (
            <>
              <Pressable onPress={() => void openExternalDocument(item.sourceUrl ?? undefined)} style={{ backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 13 }}>
                <Text style={{ color: MabukuColors.ink, fontWeight: "900" }}>Read on the publisher's site</Text>
              </Pressable>
              <Text style={{ color: MabukuColors.muted, fontSize: 12, textAlign: "center", lineHeight: 17 }}>
                The in-app copy is unavailable right now. The publisher's free copy opens in your browser.
              </Text>
            </>
          ) : null}
          {!offlineEntry ? (
            <Pressable onPress={() => void openExternalDocument()} style={{ padding: 4 }}>
              <Text style={{ color: MabukuColors.muted, fontSize: 12, fontWeight: "800" }}>Open the hosted copy in a browser</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    if (offlineEntry) {
      if (preparingOffline) return <LoadingState label="Opening your saved copy…" />;
      if (!offlineUri) return <LoadingState label="Preparing your saved copy…" />;

      // DOCX / DOC files cannot be rendered inside the WebView — open externally
      if (!entryIsPdf(offlineEntry)) {
        const ext = offlineEntry.fileName.split(".").pop()?.toUpperCase() ?? "DOC";
        return (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }}>
            <Ionicons name="document-text-outline" size={42} color={MabukuColors.muted} />
            <Text style={[styles.headingBody, { textAlign: "center" }]}>
              This {ext} document is saved on your device but needs an external app to view.
            </Text>
            <Pressable
              onPress={() => void openOfflineDocumentNatively(offlineEntry, offlineUri)}
              style={{ backgroundColor: MabukuColors.primary, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 }}
            >
              <Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 15 }}>Open with system viewer</Text>
            </Pressable>
            <Text style={{ color: MabukuColors.muted, fontSize: 12, textAlign: "center", lineHeight: 17 }}>
              Install Microsoft Word, WPS Office or a similar app if none is available.
            </Text>
          </View>
        );
      }

      return (
        <WebView
          key={`offline-${reloadNonce}`}
          source={{ uri: offlineUri }}
          originWhitelist={["*"]}
          allowFileAccess
          allowFileAccessFromFileURLs
          style={{ flex: 1, backgroundColor: MabukuColors.paper }}
          startInLoadingState
          renderLoading={() => <LoadingState label="Opening your saved copy…" />}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data?.type === "error") setEmbedFailed(true);
            } catch {
              // ignore non-JSON messages
            }
          }}
          onError={() => setEmbedFailed(true)}
          onRenderProcessGone={() => setEmbedFailed(true)}
        />
      );
    }

    if (Platform.OS === "web") {
      return createElement("iframe", {
        title: item?.title ?? "Document",
        src: url,
        style: { width: "100%", height: "100%", border: "0" },
        onError: () => setEmbedFailed(true),
      });
    }

    if (Platform.OS === "android") {
      if (!androidHtml) return <LoadingState />;
      return (
        <WebView
          key={`network-${reloadNonce}`}
          source={{ html: androidHtml, baseUrl: MABUKU_BASE_URL }}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          mixedContentMode="never"
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: MabukuColors.paper }}
          startInLoadingState
          renderLoading={() => <LoadingState />}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data?.type === "error") setEmbedFailed(true);
            } catch {
              // ignore non-JSON messages
            }
          }}
          onError={() => setEmbedFailed(true)}
          onRenderProcessGone={() => setEmbedFailed(true)}
        />
      );
    }

    return (
      <WebView
        source={{ uri: url }}
        originWhitelist={["*"]}
        style={{ flex: 1, backgroundColor: MabukuColors.paper }}
        startInLoadingState
        renderLoading={() => <LoadingState />}
        onError={() => setEmbedFailed(true)}
        onHttpError={() => setEmbedFailed(true)}
      />
    );
  }

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, padding: 20, paddingTop: 14, gap: 12 }}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: "flex-start" }}><Ionicons name="arrow-back" size={22} color={MabukuColors.ink} /></Pressable>
        {needsPlus ? (
          <View style={{ flex: 1, justifyContent: "center", gap: 14, paddingHorizontal: 8 }}>
            <View style={{ alignSelf: "center", width: 56, height: 56, borderRadius: 28, backgroundColor: MabukuColors.mint, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="lock-closed" size={24} color={MabukuColors.primary} />
            </View>
            <Text style={[styles.sectionTitle, { textAlign: "center" }]}>Subscribe to unlock this premium book</Text>
            {plusTitle ? <Text style={{ textAlign: "center", color: MabukuColors.ink, fontWeight: "700" }}>“{plusTitle}”</Text> : null}
            <Text style={[styles.headingBody, { textAlign: "center" }]}>
              Excel and Succeed, Arise and other premium titles are part of Mabuku Plus. Subscribe, then search for the book in the library.
            </Text>
            <Pressable onPress={() => router.push("/subscribe")} style={{ backgroundColor: MabukuColors.primary, borderRadius: 14, minHeight: 50, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: MabukuColors.paper, fontWeight: "900" }}>Get Mabuku Plus</Text>
            </Pressable>
            <Pressable onPress={() => router.push("/sign-in")} style={{ borderRadius: 14, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: MabukuColors.border }}>
              <Text style={{ color: MabukuColors.ink, fontWeight: "800" }}>Sign in</Text>
            </Pressable>
          </View>
        ) : !item ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Text style={styles.sectionTitle}>{catalogQuery.isLoading || gateQuery.isLoading ? "Preparing the reading room…" : "That document is not on the shelf."}</Text>
          </View>
        ) : <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><CoverArt item={item} size="small" /><View style={{ flex: 1 }}><Text style={styles.eyebrow}>{isSaved ? "SAVED OFFLINE" : "READING ROOM"}</Text><Text numberOfLines={2} style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 21, lineHeight: 25, fontWeight: "700", marginTop: 3 }}>{item.title}</Text></View>
            <Pressable onPress={handleSavePress} disabled={saving} hitSlop={10} accessibilityRole="button" accessibilityLabel={isSaved ? "Remove offline copy" : "Save for offline reading"} style={{ alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 12, backgroundColor: isSaved ? MabukuColors.mint : MabukuColors.card, borderWidth: 1, borderColor: isSaved ? MabukuColors.mint : MabukuColors.border, minWidth: 58 }}>{saving ? <ActivityIndicator size="small" color={MabukuColors.primary} /> : <Ionicons name={isSaved ? "cloud-done" : "cloud-download-outline"} size={22} color={isSaved ? MabukuColors.primary : MabukuColors.ink} />}<Text style={{ fontSize: 8, fontWeight: "900", letterSpacing: 0.6, color: isSaved ? MabukuColors.primary : MabukuColors.muted }}>{saving ? "SAVING" : isSaved ? "OFFLINE" : "SAVE"}</Text></Pressable>
          </View>
          <View style={{ flex: 1, minHeight: 260, overflow: "hidden", borderRadius: 16, borderWidth: 1, borderColor: MabukuColors.border, backgroundColor: MabukuColors.card }}>
            {renderViewer()}
          </View>
          <View style={{ backgroundColor: MabukuColors.mint, borderRadius: 15, padding: 14, flexDirection: "row", gap: 10 }}><Ionicons name={isSaved ? "cloud-done-outline" : "shield-checkmark-outline"} size={18} color={MabukuColors.primary} /><Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17 }}>{isSaved ? "This is your saved copy, stored inside the app. It reads without internet." : "You are reading this published, rights-reviewed Mabuku resource inside the app."}</Text></View>
        </>}
      </View>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
