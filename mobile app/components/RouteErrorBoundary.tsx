import { Ionicons } from "@expo/vector-icons";
import { router, type ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { styles } from "@/components/mabuku";
import { recordError } from "@/lib/last-error";

// Exported as `ErrorBoundary` from route files so a render failure shows a way
// out instead of closing the app.
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void recordError(error?.message || "Unexpected error", error?.stack);
  }, [error]);

  return (
    <View style={{ flex: 1, backgroundColor: MabukuColors.paper, alignItems: "center", justifyContent: "center", padding: 28 }}>
      <Ionicons name="book-outline" size={40} color={MabukuColors.primary} />
      <Text style={[styles.heading, { textAlign: "center", marginTop: 16 }]}>This screen stopped unexpectedly.</Text>
      <Text style={[styles.headingBody, { textAlign: "center", marginTop: 8 }]}>
        Your saved books are safe. Try again, or head back to the library.
      </Text>
      <Text numberOfLines={4} style={{ color: MabukuColors.muted, fontSize: 11, textAlign: "center", marginTop: 14 }}>
        {error?.message}
      </Text>
      <Pressable
        onPress={() => void retry()}
        style={{ backgroundColor: MabukuColors.primary, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 13, marginTop: 20 }}
      >
        <Text style={{ color: MabukuColors.paper, fontWeight: "900" }}>Try again</Text>
      </Pressable>
      <Pressable onPress={() => router.replace("/(tabs)/library")} style={{ padding: 8, marginTop: 6 }}>
        <Text style={{ color: MabukuColors.muted, fontSize: 12, fontWeight: "800" }}>Back to the library</Text>
      </Pressable>
    </View>
  );
}
