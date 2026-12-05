import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { LogoLockup, Screen, styles } from "@/components/mabuku";
import { getMarketplaceListings, marketplaceCoverUrl, webAccountUrl, webShopUrl, type MarketplaceListing } from "@/lib/mabuku-api";

function formatMwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-GB")}`;
}

function ListingCard({ listing }: { listing: MarketplaceListing }) {
  return (
    <Pressable
      onPress={() => void Linking.openURL(`${webShopUrl()}?item=${listing.id}`)}
      style={({ pressed }) => ({ width: "48%", backgroundColor: MabukuColors.card, borderWidth: 1, borderColor: MabukuColors.border, borderRadius: 16, overflow: "hidden", opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ height: 132, backgroundColor: MabukuColors.mint }}>
        <Image source={{ uri: marketplaceCoverUrl(listing.id) }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
      </View>
      <View style={{ padding: 10, gap: 4 }}>
        <Text style={{ fontSize: 9, fontWeight: "900", letterSpacing: 0.8, color: MabukuColors.accent, textTransform: "uppercase" }}>{listing.itemType}</Text>
        <Text numberOfLines={2} style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 14, lineHeight: 18, fontWeight: "700" }}>{listing.title}</Text>
        <Text numberOfLines={1} style={styles.resourceMeta}>{listing.subject}{listing.form ? ` · ${listing.form}` : ""}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
          <Text style={{ color: MabukuColors.primary, fontWeight: "900", fontSize: 14 }}>{formatMwk(listing.priceMwk)}</Text>
          {listing.purchased ? <Ionicons name="checkmark-circle" size={17} color={MabukuColors.primary} /> : <Ionicons name="cart-outline" size={17} color={MabukuColors.muted} />}
        </View>
      </View>
    </Pressable>
  );
}

export default function ShopScreen() {
  const query = useQuery({ queryKey: ["mabuku-marketplace"], queryFn: getMarketplaceListings, staleTime: 1000 * 60 * 5 });
  const listings = query.data ?? [];

  return (
    <Screen scroll={false}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.screenContent}
        refreshControl={<RefreshControl refreshing={query.isFetching && !query.isLoading} onRefresh={() => void query.refetch()} tintColor={MabukuColors.primary} colors={[MabukuColors.primary]} />}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><LogoLockup /><Ionicons name="storefront-outline" size={21} color={MabukuColors.muted} /></View>

        <View style={{ gap: 6 }}>
          <Text style={styles.eyebrow}>BOOK SHOP{listings.length ? ` · ${listings.length} LISTINGS` : ""}</Text>
          <Text style={styles.heading}>Books from Malawian teachers, lecturers &amp; universities</Text>
          <Text style={styles.headingBody}>Pamphlets, notes and books sold by teachers, lecturers and universities. Top up your wallet here in the app, then buy on the website with the same account.</Text>
        </View>

        <Pressable onPress={() => router.push("/wallet")} style={{ backgroundColor: MabukuColors.primary, borderRadius: 15, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Ionicons name="wallet-outline" size={21} color={MabukuColors.paper} />
          <View style={{ flex: 1 }}><Text style={{ color: MabukuColors.paper, fontFamily: "Georgia", fontSize: 16, fontWeight: "700" }}>Top up your wallet</Text><Text style={{ color: "rgba(250,247,240,0.72)", fontSize: 12, marginTop: 2 }}>Add money with Airtel Money or TNM Mpamba — right here in the app.</Text></View>
          <Ionicons name="arrow-forward" size={20} color={MabukuColors.paper} />
        </Pressable>

        {query.isLoading ? (
          <View style={{ alignItems: "center", paddingVertical: 40, gap: 10 }}><ActivityIndicator color={MabukuColors.primary} /><Text style={styles.headingBody}>Loading the shop…</Text></View>
        ) : query.error ? (
          <View style={{ alignItems: "center", paddingVertical: 32, gap: 10 }}><Ionicons name="cloud-offline-outline" size={30} color={MabukuColors.muted} /><Text style={[styles.headingBody, { textAlign: "center" }]}>The shop could not load. Check your connection and try again.</Text><Pressable onPress={() => void query.refetch()} style={{ backgroundColor: MabukuColors.primary, borderRadius: 13, paddingHorizontal: 20, paddingVertical: 11 }}><Text style={{ color: MabukuColors.paper, fontWeight: "900", fontSize: 13 }}>Try again</Text></Pressable></View>
        ) : listings.length === 0 ? (
          <View style={{ alignItems: "center", paddingVertical: 32, gap: 6 }}><Ionicons name="book-outline" size={30} color={MabukuColors.muted} /><Text style={[styles.headingBody, { textAlign: "center" }]}>No books for sale yet. Check back soon — or sell your own on the website.</Text></View>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>
            {listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </View>
        )}

        <Pressable onPress={() => void Linking.openURL(webAccountUrl("selling"))} style={{ backgroundColor: MabukuColors.accent, borderRadius: 15, minHeight: 54, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View><Text style={{ color: MabukuColors.ink, fontWeight: "900", fontSize: 11, letterSpacing: 1 }}>SELL HERE</Text><Text style={{ color: MabukuColors.ink, fontFamily: "Georgia", fontSize: 18, fontWeight: "700", marginTop: 2 }}>Upload your book on the web</Text></View>
          <Ionicons name="arrow-forward" size={22} color={MabukuColors.ink} />
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
