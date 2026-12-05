import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { CATEGORY_FILTERS, CATEGORY_LABELS, FORM_FILTERS, MabukuColors, type CatalogCategory } from "@/constants/mabuku";
import { CategoryPill, ResourceCard, Screen, styles } from "@/components/mabuku";
import { AdBanner } from "@/components/ads/AdBanner";
import { getCatalog, getSavedKeys, toggleSaved } from "@/lib/mabuku-api";

export default function LibraryScreen() {
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const [query, setQuery] = useState(params.q ?? "");
  const [category, setCategory] = useState(params.category ? CATEGORY_LABELS[params.category as CatalogCategory] ?? "All resources" : "All resources");
  const [form, setForm] = useState("All forms");
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30 });
  const savedQuery = useQuery({ queryKey: ["mabuku-saved-keys"], queryFn: getSavedKeys, staleTime: 1000 * 30 });
  const queryClient = useQueryClient();
  const [savedKeys, setSavedKeys] = useState<string[] | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const effectiveSavedKeys = savedKeys ?? savedQuery.data ?? [];
  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return catalog.filter((item) => {
      const matchesQuery = !normalizedQuery || [item.title, item.subject, item.form, item.kindLabel, item.qualification ?? ""].join(" ").toLowerCase().includes(normalizedQuery);
      const matchesCategory = category === "All resources" || CATEGORY_LABELS[item.category] === category;
      const matchesForm = form === "All forms" || item.form === form || item.form.includes(form.replace("Form ", ""));
      return matchesQuery && matchesCategory && matchesForm;
    });
  }, [catalog, category, form, query]);

  async function handleToggle(key: string) {
    const item = catalog.find((entry) => entry.key === key);
    if (!item || savingKey) return;
    setSavingKey(key);
    try {
      const isSaved = await toggleSaved(item);
      setSavedKeys((current) => {
        const next = new Set(current ?? effectiveSavedKeys);
        if (isSaved) next.add(key); else next.delete(key);
        return Array.from(next);
      });
      void queryClient.invalidateQueries({ queryKey: ["mabuku-offline"] });
    } catch {
      Alert.alert("Couldn't save this book", "The download didn't finish. Check your connection and try again.");
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <Screen scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
          <View><Text style={styles.eyebrow}>THE LIBRARY</Text><Text style={styles.heading}>Browse the shelf.</Text></View>
          <Text style={{ color: MabukuColors.muted, fontSize: 12 }}>{catalog.length ? `${catalog.length} items` : ""}</Text>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={19} color={MabukuColors.muted} />
          <TextInput autoFocus={false} value={query} onChangeText={setQuery} placeholder="Search title, subject, form…" placeholderTextColor={MabukuColors.muted} style={styles.searchInput} />
          {query ? <Pressable onPress={() => setQuery("")}><Ionicons name="close-circle" size={18} color={MabukuColors.muted} /></Pressable> : null}
        </View>

        <View><Text style={styles.eyebrow}>RESOURCE TYPE</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{CATEGORY_FILTERS.map((value) => <CategoryPill key={value} category={value} active={category === value} onPress={() => setCategory(value)} />)}</ScrollView></View>
        <View><Text style={styles.eyebrow}>FORM</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{FORM_FILTERS.map((value) => <CategoryPill key={value} category={value} active={form === value} onPress={() => setForm(value)} />)}</ScrollView></View>

        <View style={{ gap: 12 }}>
          {catalogQuery.isLoading ? <Text style={styles.headingBody}>Loading the live Mabuku catalog…</Text> : null}
          {catalogQuery.isError ? <Text style={styles.headingBody}>We couldn’t reach the catalog. Check your connection and try again.</Text> : null}
          {!catalogQuery.isLoading && !catalogQuery.isError && filtered.length === 0 ? <View style={{ paddingVertical: 24, alignItems: "center" }}><Ionicons name="library-outline" size={34} color={MabukuColors.sage} /><Text style={[styles.sectionTitle, { marginTop: 12, textAlign: "center" }]}>Nothing matches that search.</Text><Text style={[styles.headingBody, { textAlign: "center", marginTop: 4 }]}>Try a different subject, form, or resource type.</Text></View> : null}
          {filtered.map((item, index) => (
            <Fragment key={item.key}>
              <ResourceCard item={item} saved={effectiveSavedKeys.includes(item.key)} saving={savingKey === item.key} onToggleSave={() => void handleToggle(item.key)} onPress={() => router.push(`/book/${item.key.replace(":", "-")}`)} />
              {index === 3 ? <AdBanner style={{ marginVertical: 0 }} /> : null}
            </Fragment>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
