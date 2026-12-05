import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { styles } from "@/components/mabuku";
import type { MoneyOperator } from "@/lib/mabuku-api";

const PREFS_KEY = "mabuku.momo.v1";

export const OPERATORS: { id: MoneyOperator; label: string; short: string }[] = [
  { id: "airtel", label: "Airtel Money", short: "Airtel" },
  { id: "tnm", label: "TNM Mpamba", short: "TNM" },
];

export function formatMwk(amount: number) {
  return `MK ${Math.round(amount).toLocaleString("en-GB")}`;
}

export function useMomoPrefs() {
  const [operator, setOperator] = useState<MoneyOperator>("airtel");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (!raw || cancelled) return;
        const parsed = JSON.parse(raw) as { operator?: MoneyOperator; phone?: string };
        if (parsed.operator === "airtel" || parsed.operator === "tnm") setOperator(parsed.operator);
        if (typeof parsed.phone === "string") setPhone(parsed.phone);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function remember(nextOperator: MoneyOperator, nextPhone: string) {
    if (nextPhone.trim().length >= 9) {
      void AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ operator: nextOperator, phone: nextPhone.trim() })).catch(
        () => undefined,
      );
    }
  }

  return { operator, setOperator, phone, setPhone, remember };
}

export function OperatorPicker({
  value,
  onChange,
}: {
  value: MoneyOperator;
  onChange: (next: MoneyOperator) => void;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {OPERATORS.map((entry) => {
        const selected = entry.id === value;
        return (
          <Pressable
            key={entry.id}
            onPress={() => onChange(entry.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 13,
              borderWidth: 1,
              borderColor: selected ? MabukuColors.primary : MabukuColors.border,
              backgroundColor: selected ? MabukuColors.primary : MabukuColors.card,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: selected ? MabukuColors.paper : MabukuColors.ink,
                fontWeight: "900",
                fontSize: 13,
              }}
            >
              {entry.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PhoneField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Mobile money number</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="0991234567"
        placeholderTextColor={MabukuColors.muted}
        keyboardType="phone-pad"
        maxLength={13}
        style={styles.input}
      />
    </View>
  );
}

export function AmountField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>Amount (MK)</Text>
      <TextInput
        value={value}
        onChangeText={(next) => onChange(next.replace(/[^\d]/g, ""))}
        placeholder="5000"
        placeholderTextColor={MabukuColors.muted}
        keyboardType="number-pad"
        maxLength={7}
        style={styles.input}
      />
    </View>
  );
}

export function PresetAmounts({
  amounts,
  value,
  onPick,
}: {
  amounts: number[];
  value: string;
  onPick: (amount: number) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {amounts.map((amount) => {
        const selected = String(amount) === value;
        return (
          <Pressable
            key={amount}
            onPress={() => onPick(amount)}
            style={{
              paddingHorizontal: 14,
              minHeight: 38,
              borderRadius: 19,
              borderWidth: 1,
              borderColor: selected ? MabukuColors.primary : MabukuColors.border,
              backgroundColor: selected ? MabukuColors.mint : MabukuColors.card,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: selected ? MabukuColors.primary : MabukuColors.ink,
                fontWeight: "800",
                fontSize: 12,
              }}
            >
              {formatMwk(amount)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function WaitingForPhone({ message }: { message?: string }) {
  return (
    <View
      style={{
        backgroundColor: MabukuColors.mint,
        borderRadius: 13,
        padding: 13,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <Ionicons name="phone-portrait-outline" size={18} color={MabukuColors.primary} />
      <Text style={{ flex: 1, color: MabukuColors.primary, fontSize: 12, lineHeight: 17, fontWeight: "700" }}>
        {message ?? "Approve the payment prompt on your phone with your mobile money PIN."}
      </Text>
    </View>
  );
}
