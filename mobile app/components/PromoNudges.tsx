import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import { MabukuColors } from "@/constants/mabuku";
import {
  PROMO_CHOICE_KEY,
  PROMO_INDEX_KEY,
  PROMO_INTERVAL_SECONDS,
  PROMO_MESSAGES,
} from "@/lib/promo-messages";
import { concentricRadius } from "@/lib/radius";

// Tips sheet: radius 22, 1px border, 18px padding.
const SHEET_BUTTON_RADIUS = concentricRadius({ outer: 22, padding: 18, border: 1, own: 14 });

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function readChoice(): Promise<"on" | "off" | null> {
  try {
    const value = await AsyncStorage.getItem(PROMO_CHOICE_KEY);
    return value === "on" || value === "off" ? value : null;
  } catch {
    return null;
  }
}

async function writeChoice(choice: "on" | "off") {
  await AsyncStorage.setItem(PROMO_CHOICE_KEY, choice).catch(() => undefined);
}

async function nextIndex() {
  const raw = await AsyncStorage.getItem(PROMO_INDEX_KEY).catch(() => null);
  const index = Number(raw || "0") || 0;
  await AsyncStorage.setItem(PROMO_INDEX_KEY, String(index + 1)).catch(() => undefined);
  return index;
}

async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
    return true;
  }
  const asked = await Notifications.requestPermissionsAsync();
  return Boolean(asked.granted || asked.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL);
}

export async function schedulePromoSeries() {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("library-tips", {
      name: "Library tips",
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }

  // Schedule the next several rotating tips at ~6 hour intervals so they keep
  // arriving even when the app is closed (local notifications, no login required).
  for (let offset = 0; offset < 8; offset += 1) {
    const index = await nextIndex();
    const message = PROMO_MESSAGES[((index % PROMO_MESSAGES.length) + PROMO_MESSAGES.length) % PROMO_MESSAGES.length];
    const seconds = offset === 0 ? 45 : offset * PROMO_INTERVAL_SECONDS;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: message.title,
        body: message.body,
        data: { href: message.href, promoId: message.id },
        ...(Platform.OS === "android" ? { channelId: "library-tips" } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(15, seconds),
        repeats: false,
      },
    }).catch(() => undefined);
  }
}

export async function setPromoEnabled(enabled: boolean) {
  await writeChoice(enabled ? "on" : "off");
  if (!enabled) {
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
    return false;
  }
  const ok = await ensurePermission();
  if (ok) await schedulePromoSeries();
  return ok;
}

export function PromoNudges() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const choice = await readChoice();
      if (!alive) return;
      if (choice === null) {
        setOpen(true);
        return;
      }
      if (choice === "on") {
        const ok = await ensurePermission();
        if (ok) {
          const pending = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
          if (pending.length < 2) await schedulePromoSeries();
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const href = response.notification.request.content.data?.href;
      if (typeof href === "string" && href) {
        void Linking.openURL(href).catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, []);

  const enable = async () => {
    setOpen(false);
    await setPromoEnabled(true);
  };

  const disable = async () => {
    setOpen(false);
    await setPromoEnabled(false);
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => void disable()}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(23,32,29,0.35)" }}>
        <View
          style={{
            marginHorizontal: 14,
            marginBottom: 24,
            borderRadius: 22,
            backgroundColor: "#fff",
            padding: 18,
            borderWidth: 1,
            borderColor: MabukuColors.border,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: MabukuColors.ink }}>Get library tips</Text>
          <Text style={{ marginTop: 8, fontSize: 13, lineHeight: 19, color: MabukuColors.muted }}>
            Friendly reminders about new books, Mabuku Plus, and keeping Find Mabuku free. No account needed — about every six hours on this phone.
          </Text>
          <View style={{ marginTop: 16, gap: 8 }}>
            <Pressable
              onPress={() => void enable()}
              style={{
                minHeight: 48,
                borderRadius: SHEET_BUTTON_RADIUS,
                backgroundColor: MabukuColors.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>Turn on tips</Text>
            </Pressable>
            <Pressable
              onPress={() => void disable()}
              style={{
                minHeight: 48,
                borderRadius: SHEET_BUTTON_RADIUS,
                borderWidth: 1,
                borderColor: MabukuColors.border,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: MabukuColors.ink, fontWeight: "700", fontSize: 14 }}>Not now</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
