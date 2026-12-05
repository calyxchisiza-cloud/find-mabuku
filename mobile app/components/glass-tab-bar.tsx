import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MabukuColors } from "@/constants/mabuku";
import * as Auth from "@/lib/_core/auth";
import { subscribeAuthChanged } from "@/lib/_core/auth-events";

const ROUTE_META: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }> = {
  index: { label: "Home", icon: "home-outline", activeIcon: "home" },
  library: { label: "Library", icon: "search-outline", activeIcon: "search" },
  shop: { label: "Shop", icon: "storefront-outline", activeIcon: "storefront" },
  saved: { label: "Shelf", icon: "bookmark-outline", activeIcon: "bookmark" },
  profile: { label: "Profile", icon: "person-outline", activeIcon: "person" },
};

export function GlassTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      Auth.getUserInfo()
        .then((user) => {
          if (active) setSignedIn(Boolean(user));
        })
        .catch(() => {
          if (active) setSignedIn(false);
        });
    };
    load();
    const unsubscribe = subscribeAuthChanged(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [state.index]);

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.shell}>
        <BlurView intensity={58} tint="light" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.tint} />
        <View style={styles.row}>
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const meta = ROUTE_META[route.name];
            if (!meta) return null;
            const isProfile = route.name === "profile";
            const label = isProfile && !signedIn ? "Login" : meta.label;
            const icon = isProfile && !signedIn ? (focused ? "log-in" : "log-in-outline") : focused ? meta.activeIcon : meta.icon;

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={focused ? { selected: true } : {}}
                accessibilityLabel={label}
                onPress={() => {
                  if (Platform.OS === "ios") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  else Haptics.selectionAsync().catch(() => undefined);
                  navigateToTab(route.key);
                }}
                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              >
                <View style={[styles.iconPill, focused && styles.iconPillActive]}>
                  <Ionicons name={icon} size={20} color={focused ? MabukuColors.primary : MabukuColors.muted} />
                </View>
                <Text numberOfLines={1} style={[styles.label, focused && styles.labelActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: "absolute", left: 14, right: 14 },
  shell: {
    height: 66,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(228,221,205,0.9)",
    backgroundColor: "rgba(255,253,248,0.6)",
    shadowColor: "#1C2A21",
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tint: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(255,253,248,0.55)" },
  row: { flexDirection: "row", alignItems: "center", height: "100%", paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, paddingTop: 2 },
  pressed: { opacity: 0.7 },
  iconPill: { width: 38, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  iconPillActive: { backgroundColor: "rgba(219,231,215,0.95)" },
  label: { color: MabukuColors.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.1 },
  labelActive: { color: MabukuColors.primary },
});
