import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CATEGORY_LABELS, MabukuColors, type CatalogCategory, type CatalogItem } from "@/constants/mabuku";
import { coverUrl } from "@/lib/mabuku-api";

const HERO_ART = require("../assets/images/reading-together.webp");
const COMMUNITY_ART = require("../assets/images/learning-community.webp");

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  const content = scroll ? <View style={styles.screenContent}>{children}</View> : children;
  return <View style={[styles.screen, { paddingTop: insets.top }]}>{content}</View>;
}

export function LogoLockup({ compact = false }: { compact?: boolean }) {
  return <View style={styles.logoRow}><Image source={require("../assets/images/find-mabuku-logo.png")} contentFit="contain" style={compact ? styles.logoCompact : styles.logo} /></View>;
}

export function Heading({ eyebrow, title, body }: { eyebrow?: string; title: string; body?: string }) {
  return <View style={styles.headingBlock}>{eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}<Text style={styles.heading}>{title}</Text>{body ? <Text style={styles.headingBody}>{body}</Text> : null}</View>;
}

export function ReadingIllustration({ small = false }: { small?: boolean }) {
  return <View style={small ? styles.illustrationSmall : styles.illustration}><Image source={HERO_ART} contentFit="contain" style={StyleSheet.absoluteFill} /></View>;
}

export function AvatarStrip() {
  return <View style={styles.avatarStrip}><Image source={COMMUNITY_ART} contentFit="contain" style={styles.avatarImage} /></View>;
}

export function CoverArt({ item, size = "medium" }: { item: CatalogItem; size?: "small" | "medium" | "large" }) {
  const [failed, setFailed] = useState(false);
  const dimension = size === "small" ? 58 : size === "large" ? 146 : 92;
  const initial = (item.title ?? "").trim().slice(0, 1).toUpperCase() || "?";
  return <View style={[styles.cover, { width: dimension, height: dimension * 1.28 }]}>{!failed ? <Image source={coverUrl(item)} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setFailed(true)} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: item.itemType === "paper" ? MabukuColors.primary : MabukuColors.sage }]}><View style={styles.coverFallback}><Text style={styles.coverLetter}>{initial}</Text><View style={styles.coverLine} /></View></View>}<View style={styles.coverBadge}><Text style={styles.coverBadgeText}>{item.itemType === "paper" ? "PAPER" : "BOOK"}</Text></View></View>;
}

export function CategoryPill({ category, active = false, onPress }: { category: CatalogCategory | string; active?: boolean; onPress?: () => void }) {
  const label = category in CATEGORY_LABELS ? CATEGORY_LABELS[category as CatalogCategory] : category;
  return <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive]}><Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text></Pressable>;
}

export function ResourceCard({ item, onPress, saved = false, saving = false, onToggleSave }: { item: CatalogItem; onPress: () => void; saved?: boolean; saving?: boolean; onToggleSave?: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.resourceCard, pressed && styles.pressed]}><CoverArt item={item} /><View style={styles.resourceInfo}><View style={styles.resourceTopline}><Text style={styles.resourceKind}>{item.kindLabel}</Text>{onToggleSave ? <Pressable onPress={onToggleSave} disabled={saving} hitSlop={12} style={styles.saveButton}>{saving ? <ActivityIndicator size="small" color={MabukuColors.primary} /> : <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={19} color={saved ? MabukuColors.accent : MabukuColors.muted} />}</Pressable> : null}</View><Text numberOfLines={2} style={styles.resourceTitle}>{item.title}</Text><Text numberOfLines={1} style={styles.resourceMeta}>{item.subject} · {item.form}</Text>{item.publisher ? <Text numberOfLines={1} style={styles.resourceMeta}>Published by {item.publisher}</Text> : null}<View style={styles.resourceFooter}><Text style={styles.rightsText}>{saved ? "Saved offline" : "Rights-reviewed"}</Text><Ionicons name="arrow-forward" size={16} color={MabukuColors.primary} /></View></View></Pressable>;
}

export function MiniResourceRow({ item, onPress }: { item: CatalogItem; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.miniRow, pressed && styles.pressed]}><CoverArt item={item} size="small" /><View style={styles.miniInfo}><Text style={styles.resourceKind}>{item.kindLabel}</Text><Text numberOfLines={2} style={styles.miniTitle}>{item.title}</Text><Text numberOfLines={1} style={styles.resourceMeta}>{item.subject} · {item.form}</Text></View><Ionicons name="chevron-forward" size={17} color={MabukuColors.muted} /></Pressable>;
}

export function StatChip({ value, label }: { value: string; label: string }) { return <View style={styles.statChip}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: MabukuColors.paper }, screenContent: { padding: 20, paddingTop: 14, paddingBottom: 112, gap: 26 }, logoRow: { flexDirection: "row", alignItems: "center" }, logo: { width: 157, height: 38 }, logoCompact: { width: 38, height: 38 }, headingBlock: { gap: 5 }, eyebrow: { color: MabukuColors.accent, fontSize: 10, fontWeight: "900", letterSpacing: 2.1 }, heading: { color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 31, lineHeight: 36, fontWeight: "700", letterSpacing: -0.9 }, headingBody: { color: MabukuColors.muted, fontSize: 15, lineHeight: 22 }, hero: { minHeight: 336, borderRadius: 24, backgroundColor: MabukuColors.cream, overflow: "hidden", padding: 21, justifyContent: "flex-start", borderWidth: 1, borderColor: "#E8DECE" }, heroCopy: { zIndex: 2, maxWidth: 212 }, heroKicker: { color: MabukuColors.primary, fontSize: 11, fontWeight: "900", letterSpacing: 1.5 }, heroTitle: { color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 33, lineHeight: 35, fontWeight: "700", marginTop: 8 }, heroBody: { color: MabukuColors.muted, fontSize: 14, lineHeight: 19, maxWidth: 210, marginTop: 9 }, heroArt: { position: "absolute", right: -17, bottom: -7, width: 256, height: 220 }, heroAccent: { width: 48, height: 4, borderRadius: 12, backgroundColor: MabukuColors.accent, marginTop: 16 }, heroStar: { position: "absolute", right: 19, top: 22, width: 12, height: 12, borderRadius: 12, backgroundColor: MabukuColors.accent }, searchBar: { height: 54, borderRadius: 17, backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 10 }, searchText: { flex: 1, color: MabukuColors.muted, fontSize: 15 }, searchInput: { flex: 1, color: MabukuColors.ink, fontSize: 15 }, sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }, sectionTitle: { color: MabukuColors.ink, fontFamily: "Georgia", fontWeight: "700", fontSize: 22 }, sectionLink: { color: MabukuColors.primary, fontSize: 13, fontWeight: "900" }, statRow: { flexDirection: "row", gap: 10 }, statChip: { flex: 1, borderRadius: 17, backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, padding: 14, minHeight: 76 }, statValue: { color: MabukuColors.primary, fontFamily: "Georgia", fontSize: 24, fontWeight: "700" }, statLabel: { color: MabukuColors.muted, fontSize: 11, marginTop: 3 }, pillRail: { flexDirection: "row", gap: 8, paddingRight: 20 }, pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 30, borderWidth: 1, borderColor: MabukuColors.border, backgroundColor: MabukuColors.card }, pillActive: { backgroundColor: MabukuColors.primary, borderColor: MabukuColors.primary }, pillText: { color: MabukuColors.muted, fontSize: 12, fontWeight: "800" }, pillTextActive: { color: MabukuColors.paper }, avatarStrip: { height: 216, backgroundColor: MabukuColors.mint, borderRadius: 18, overflow: "hidden", justifyContent: "center", alignItems: "center" }, avatarImage: { width: "100%", height: "100%" }, illustration: { flex: 1 }, illustrationSmall: { width: 132, height: 102 }, resourceCard: { backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 20, padding: 12, flexDirection: "row", gap: 13 }, resourceInfo: { flex: 1, minWidth: 0, paddingVertical: 2 }, resourceTopline: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, resourceKind: { color: MabukuColors.accent, fontSize: 10, fontWeight: "900", letterSpacing: 0.8, textTransform: "uppercase" }, resourceTitle: { color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 17, lineHeight: 21, fontWeight: "700", marginTop: 5 }, resourceMeta: { color: MabukuColors.muted, fontSize: 12, marginTop: 5 }, resourceFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 }, rightsText: { color: MabukuColors.primary, fontSize: 11, fontWeight: "800" }, saveButton: { padding: 2 }, cover: { borderRadius: 10, overflow: "hidden", backgroundColor: MabukuColors.mint }, coverFallback: { flex: 1, padding: 10, justifyContent: "center", alignItems: "center" }, coverLetter: { color: MabukuColors.paper, fontFamily: "Georgia", fontSize: 33, fontWeight: "700" }, coverLine: { width: 22, height: 3, borderRadius: 5, backgroundColor: MabukuColors.accent, marginTop: 8 }, coverBadge: { position: "absolute", left: 6, bottom: 6, backgroundColor: "rgba(250,247,240,0.92)", paddingHorizontal: 5, paddingVertical: 3, borderRadius: 5 }, coverBadgeText: { color: MabukuColors.primary, fontSize: 7, fontWeight: "900", letterSpacing: 0.5 }, miniRow: { backgroundColor: MabukuColors.card, borderBottomWidth: 1, borderBottomColor: MabukuColors.border, paddingVertical: 13, flexDirection: "row", alignItems: "center", gap: 12 }, miniInfo: { flex: 1 }, miniTitle: { color: MabukuColors.ink, fontFamily: "Georgia", fontWeight: "700", fontSize: 15, lineHeight: 19, marginTop: 3 }, pressed: { opacity: 0.78 }, label: { color: MabukuColors.ink, fontSize: 12, fontWeight: "800" }, input: { backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: MabukuColors.ink },
});
