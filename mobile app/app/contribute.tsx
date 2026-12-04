import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { MabukuColors } from "@/constants/mabuku";
import { Screen, styles } from "@/components/mabuku";
import { submitPaper } from "@/lib/mabuku-api";

const inputStyle = { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: MabukuColors.border, backgroundColor: MabukuColors.card, paddingHorizontal: 14, color: MabukuColors.ink, fontSize: 14 } as const;

export default function ContributeScreen() {
  const [title, setTitle] = useState("");
  const [qualification, setQualification] = useState("JCE");
  const [form, setForm] = useState("Form 2");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("2026");
  const [paperType, setPaperType] = useState("question_paper");
  const [sourceUrl, setSourceUrl] = useState("");
  const [note, setNote] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (title.trim().length < 3 || subject.trim().length < 2 || !sourceUrl.trim() || !rightsConfirmed) {
      Alert.alert("A little more detail", "Add a title, subject, public source URL, and confirm that you have the right to share this paper.");
      return;
    }
    try {
      setSubmitting(true);
      const result = await submitPaper({ title: title.trim(), qualification, form, subject: subject.trim(), year: Number(year) || 2026, paperType, sourceUrl: sourceUrl.trim(), note: note.trim(), rightsConfirmed });
      Alert.alert("Paper submitted", result.message || "Thanks — your paper is now in the review queue.", [{ text: "Back to profile", onPress: () => router.back() }]);
    } catch (error) {
      Alert.alert("Couldn’t submit yet", error instanceof Error ? error.message : "Please try again later.");
    } finally { setSubmitting(false); }
  }

  return (
    <Screen scroll={false}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.screenContent}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: "flex-start" }}><Ionicons name="arrow-back" size={22} color={MabukuColors.ink} /></Pressable>
        <View><Text style={styles.eyebrow}>CONTRIBUTE</Text><Text style={styles.heading}>Put a useful paper in reach.</Text><Text style={[styles.headingBody, { marginTop: 6 }]}>Submit a public source or paper for the Mabuku team to review. Nothing goes live without rights and safety checks.</Text></View>
        <View style={{ gap: 13 }}>
          <Field label="TITLE" value={title} onChangeText={setTitle} placeholder="e.g. JCE Mathematics 2026" />
          <View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1 }}><Field label="QUALIFICATION" value={qualification} onChangeText={setQualification} placeholder="JCE or MSCE" /></View><View style={{ flex: 1 }}><Field label="FORM" value={form} onChangeText={setForm} placeholder="Form 2" /></View></View>
          <View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1 }}><Field label="SUBJECT" value={subject} onChangeText={setSubject} placeholder="Mathematics" /></View><View style={{ width: 90 }}><Field label="YEAR" value={year} onChangeText={setYear} placeholder="2026" keyboardType="number-pad" /></View></View>
          <View style={{ gap: 8 }}><Text style={styles.eyebrow}>PAPER TYPE</Text><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{[["question_paper", "Question paper"], ["answer_key", "Answer key"], ["mock_paper", "Mock paper"]].map(([value, label]) => <Pressable key={value} onPress={() => setPaperType(value)} style={[styles.pill, paperType === value && styles.pillActive]}><Text style={[styles.pillText, paperType === value && styles.pillTextActive]}>{label}</Text></Pressable>)}</View></View>
          <Field label="PUBLIC SOURCE URL" value={sourceUrl} onChangeText={setSourceUrl} placeholder="https://…" keyboardType="url" autoCapitalize="none" />
          <Field label="NOTE (OPTIONAL)" value={note} onChangeText={setNote} placeholder="Anything a reviewer should know" multiline />
          <Pressable onPress={() => setRightsConfirmed((value) => !value)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 }}><View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: rightsConfirmed ? MabukuColors.primary : MabukuColors.border, backgroundColor: rightsConfirmed ? MabukuColors.primary : MabukuColors.card, alignItems: "center", justifyContent: "center" }}>{rightsConfirmed ? <Ionicons name="checkmark" size={15} color={MabukuColors.paper} /> : null}</View><Text style={{ flex: 1, color: MabukuColors.ink, fontSize: 13, lineHeight: 19 }}>I confirm that I have the right to share this material and that the source is safe to review.</Text></Pressable>
          <Pressable disabled={submitting} onPress={() => void handleSubmit()} style={{ backgroundColor: submitting ? MabukuColors.border : MabukuColors.primary, borderRadius: 15, minHeight: 55, alignItems: "center", justifyContent: "center" }}><Text style={{ color: submitting ? MabukuColors.muted : MabukuColors.paper, fontWeight: "900" }}>{submitting ? "Sending for review…" : "Submit for review"}</Text></Pressable>
          <Text style={{ color: MabukuColors.muted, fontSize: 11, lineHeight: 16 }}>Submissions are rate-limited by the Mabuku service. Uploaded or linked material is private until moderation approves it.</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Field({ label, value, onChangeText, placeholder, multiline = false, keyboardType, autoCapitalize }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; multiline?: boolean; keyboardType?: "default" | "url" | "number-pad"; autoCapitalize?: "none" | "sentences" }) {
  return <View style={{ gap: 6 }}><Text style={styles.eyebrow}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={MabukuColors.muted} style={[inputStyle, multiline && { minHeight: 92, paddingTop: 13, textAlignVertical: "top" }]} multiline={multiline} keyboardType={keyboardType} autoCapitalize={autoCapitalize} /></View>;
}
