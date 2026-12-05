import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { CATEGORY_LABELS, MabukuColors, type CatalogCategory } from "@/constants/mabuku";
import { AvatarStrip, Heading, LogoLockup, MiniResourceRow, ReadingIllustration, Screen, StatChip, styles } from "@/components/mabuku";
import { AdBanner } from "@/components/ads/AdBanner";
import { getCatalog } from "@/lib/mabuku-api";

export default function HomeScreen() {
  const catalogQuery = useQuery({ queryKey: ["mabuku-catalog"], queryFn: getCatalog, staleTime: 1000 * 60 * 30 });
  const catalog = catalogQuery.data ?? [];
  const featured = catalog.slice(0, 5);
  const subjectCounts = catalog.reduce<Record<string, number>>((acc, item) => { acc[item.subject] = (acc[item.subject] ?? 0) + 1; return acc; }, {});
  const subjects = Object.entries(subjectCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return <Screen scroll={false}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><LogoLockup /><Pressable onPress={() => router.push("/profile")} hitSlop={12} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: MabukuColors.mint, alignItems: "center", justifyContent: "center" }}><Ionicons name="person-outline" size={19} color={MabukuColors.primary} /></Pressable></View>

    <View style={styles.hero}><View style={styles.heroCopy}><Text style={styles.heroKicker}>DIFFERENT STORIES · BRIGHTER DAYS</Text><Text style={styles.heroTitle}>Read. Learn. Succeed.</Text><Text style={styles.heroBody}>Malawi’s free library for the books, notes and papers that keep you moving.</Text><View style={styles.heroAccent} /></View><View style={styles.heroStar} /><View style={styles.heroArt}><ReadingIllustration /></View></View>

    <Pressable onPress={() => router.push("/library")} style={styles.searchBar}><Ionicons name="search" size={19} color={MabukuColors.muted} /><Text style={styles.searchText}>Find a book, paper or subject…</Text><Ionicons name="arrow-forward" size={17} color={MabukuColors.primary} /></Pressable>

    <View style={styles.statRow}><StatChip value={catalog.length ? String(catalog.length) : "—"} label="resources" /><StatChip value={catalog.filter((item) => item.itemType === "paper").length ? String(catalog.filter((item) => item.itemType === "paper").length) : "—"} label="past papers" /><StatChip value="Free" label="for every learner" /></View>

    <View><View style={styles.sectionRow}><Text style={styles.sectionTitle}>Pick your next chapter</Text><Pressable onPress={() => router.push("/library")}><Text style={styles.sectionLink}>See all</Text></Pressable></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail}>{(Object.keys(CATEGORY_LABELS) as CatalogCategory[]).map((category) => <Pressable key={category} onPress={() => router.push({ pathname: "/library", params: { category } })} style={styles.pill}><Text style={styles.pillText}>{CATEGORY_LABELS[category]}</Text></Pressable>)}</ScrollView></View>

    <View><View style={styles.sectionRow}><Text style={styles.sectionTitle}>On the shelf</Text><Pressable onPress={() => router.push("/library")}><Text style={styles.sectionLink}>Browse all</Text></Pressable></View>{catalogQuery.isLoading ? <Text style={styles.headingBody}>Loading the live Mabuku shelf…</Text> : null}{catalogQuery.isError ? <Text style={styles.headingBody}>The shelf is taking a moment. Pull back in a little while to try again.</Text> : null}{featured.map((item) => <MiniResourceRow key={item.key} item={item} onPress={() => router.push(`/book/${item.key.replace(":", "-")}`)} />)}{!catalogQuery.isLoading && !catalogQuery.isError && !featured.length ? <Text style={styles.headingBody}>No published resources are available right now.</Text> : null}</View>

    <AdBanner style={{ marginTop: 4 }} />

    <View><Heading eyebrow="READING COMMUNITY" title="Different people. Shared progress." body="A calm place to find something useful and keep going." /><AvatarStrip /></View>
    <View><Heading eyebrow="SUBJECTS" title="Find your next answer." body="Browse what learners are opening most often." /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRail} style={{ marginTop: 13 }}>{subjects.map(([subject, count]) => <Pressable key={subject} onPress={() => router.push({ pathname: "/library", params: { q: subject } })} style={[styles.pill, { backgroundColor: MabukuColors.mint, borderColor: MabukuColors.mint }]}><Text style={styles.pillText}>{subject} · {count}</Text></Pressable>)}</ScrollView></View>
  </ScrollView></Screen>;
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
