import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { CATEGORY_FILTERS, CATEGORY_LABELS, FORM_FILTERS, LEVEL_FILTERS, STANDARD_FILTERS, MabukuColors, YEAR_FILTERS, formMatchesYear, levelFor, type CatalogCategory } from "@/constants/mabuku";
import { CategoryPill, ResourceCard, Screen, styles } from "@/components/mabuku";
import { getCatalog, getSavedKeys, searchPremiumCatalog, toggleSaved } from "@/lib/mabuku-api";
import { concentricRadius } from "@/lib/radius";

const PAGE_SIZE = 40;

export default function LibraryScreen() {
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const [query, setQuery] = useState(params.q ?? "");
  const [category, setCategory] = useState(params.category ? CATEGORY_LABELS[params.category as CatalogCategory] ?? "All resources" : "All resources");
  const [level, setLevel] = useState<(typeof LEVEL_FILTERS)[number]>("All levels");
  const [form, setForm] = useState("All forms");
  const [year, setYear] = useState("All years");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30, retry: 1, retryDelay: 800 });
  const premiumQuery = useQuery({
    queryKey: ["mabuku-premium-search", query.trim()],
    queryFn: () => searchPremiumCatalog(query),
    enabled: query.trim().length >= 2,
    staleTime: 1000 * 30,
    retry: false,
  });
  const savedQuery = useQuery({ queryKey: ["mabuku-saved-keys"], queryFn: getSavedKeys, staleTime: 1000 * 30 });
  const queryClient = useQueryClient();
  const [savedKeys, setSavedKeys] = useState<string[] | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const effectiveSavedKeys = savedKeys ?? savedQuery.data ?? [];
  const catalog = useMemo(() => {
    const base = catalogQuery.data ?? [];
    const premium = premiumQuery.data ?? [];
    if (!premium.length) return base;
    const seen = new Set(base.map((item) => item.key));
    return [...base, ...premium.filter((item) => !seen.has(item.key))];
  }, [catalogQuery.data, premiumQuery.data]);
  const tertiaryCount = useMemo(() => catalog.filter((item) => levelFor(item) === "tertiary").length, [catalog]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, category, level, form, year]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return catalog.filter((item) => {
      const matchesQuery = !normalizedQuery || [item.title, item.subject, item.form, item.kindLabel, item.qualification ?? ""].join(" ").toLowerCase().includes(normalizedQuery);
      const matchesCategory = category === "All resources" || CATEGORY_LABELS[item.category] === category;
      const matchesLevel = level === "All levels" || levelFor(item) === (level === "College & university" ? "tertiary" : level === "Primary school" ? "primary" : "secondary");
      const matchesForm = level === "College & university"
        ? formMatchesYear(item.form, year)
        : form === "All forms" || form === "All standards" || item.form === form || item.form.includes(form.replace(/^(Form|Standard) /, ""));
      return matchesQuery && matchesCategory && matchesLevel && matchesForm;
    });
  }, [catalog, category, level, form, year, query]);

  const visibleItems = filtered.slice(0, visible);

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
          <Text style={{ color: MabukuColors.muted, fontSize: 12 }}>{filtered.length ? `${filtered.length} items` : ""}</Text>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={19} color={MabukuColors.muted} />
          <TextInput autoFocus={false} value={query} onChangeText={setQuery} placeholder="Search title, subject, form or year…" placeholderTextColor={MabukuColors.muted} style={styles.searchInput} />
          {query ? <Pressable onPress={() => setQuery("")}><Ionicons name="close-circle" size={18} color={MabukuColors.muted} /></Pressable> : null}
        </View>

        <View><Text style={styles.eyebrow}>LEVEL</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{LEVEL_FILTERS.map((value) => <CategoryPill key={value} category={value} active={level === value} onPress={() => { setLevel(value); setForm(value === "Primary school" ? "All standards" : "All forms"); setYear("All years"); }} />)}</ScrollView></View>

        {level === "All levels" && tertiaryCount > 0 ? (
          <Pressable onPress={() => setLevel("College & university")} style={({ pressed }) => ({ backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 17, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.85 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: concentricRadius({ outer: 17, padding: 14, border: 1, own: 12 }), backgroundColor: MabukuColors.mint, alignItems: "center", justifyContent: "center" }}><Ionicons name="school-outline" size={21} color={MabukuColors.primary} /></View>
            <View style={{ flex: 1 }}><Text style={styles.resourceTitle}>College &amp; university</Text><Text style={styles.resourceMeta}>{tertiaryCount} textbooks for Year 1–4</Text></View>
            <Ionicons name="arrow-forward" size={19} color={MabukuColors.muted} />
          </Pressable>
        ) : null}

        <View><Text style={styles.eyebrow}>RESOURCE TYPE</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{CATEGORY_FILTERS.map((value) => <CategoryPill key={value} category={value} active={category === value} onPress={() => setCategory(value)} />)}</ScrollView></View>

        {level === "College & university" ? (
          <View><Text style={styles.eyebrow}>YEAR</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{YEAR_FILTERS.map((value) => <CategoryPill key={value} category={value} active={year === value} onPress={() => setYear(value)} />)}</ScrollView></View>
        ) : (
          <View><Text style={styles.eyebrow}>{level === "Primary school" ? "STANDARD" : "FORM"}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 9 }}>{(level === "Primary school" ? STANDARD_FILTERS : FORM_FILTERS).map((value) => <CategoryPill key={value} category={value} active={form === value} onPress={() => setForm(value)} />)}</ScrollView></View>
        )}

        <View style={{ gap: 12 }}>
          {catalogQuery.isLoading ? <Text style={styles.headingBody}>Loading the live Mabuku catalog…</Text> : null}
          {catalogQuery.isError ? <Text style={styles.headingBody}>We couldn’t reach the catalog. Check your connection and try again.</Text> : null}
          {!catalogQuery.isLoading && !catalogQuery.isError && filtered.length === 0 ? <View style={{ paddingVertical: 24, alignItems: "center" }}><Ionicons name="library-outline" size={34} color={MabukuColors.sage} /><Text style={[styles.sectionTitle, { marginTop: 12, textAlign: "center" }]}>Nothing matches that search.</Text><Text style={[styles.headingBody, { textAlign: "center", marginTop: 4 }]}>Try a different subject, form, year, or resource type.</Text></View> : null}
          {visibleItems.map((item) => (
            <ResourceCard key={item.key} item={item} saved={effectiveSavedKeys.includes(item.key)} saving={savingKey === item.key} onToggleSave={() => void handleToggle(item.key)} onPress={() => router.push(`/book/${item.key.replace(":", "-")}`)} />
          ))}
          {filtered.length > visibleItems.length ? (
            <Pressable onPress={() => setVisible((current) => current + PAGE_SIZE)} style={{ backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 15, paddingVertical: 14, alignItems: "center" }}>
              <Text style={{ color: MabukuColors.primary, fontWeight: "900", fontSize: 13 }}>Show {Math.min(PAGE_SIZE, filtered.length - visibleItems.length)} more</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
