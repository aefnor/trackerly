import { isAxiosError } from "axios";
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { mobileColors } from "@/constants/mobileTheme";

const native = Platform.OS !== "web";

export function requestMessage(error: unknown, fallback: string) {
  return isAxiosError(error) && typeof error.response?.data?.detail === "string"
    ? error.response.data.detail
    : fallback;
}

export function DiaryButton({ label, onPress, disabled, primary, selected }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primary, (disabled || pressed) && styles.disabled]}>
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

export function DiaryField({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} style={styles.input} />
    </View>
  );
}

export const diaryStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: native ? mobileColors.canvas : "#F5F7F2" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 18, paddingBottom: 48, gap: 14 },
  title: { color: native ? mobileColors.ink : "#21382A", fontSize: native ? 37 : 32, fontWeight: "800", letterSpacing: native ? -1.9 : 0 },
  panel: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: native ? mobileColors.line : "#DCE5DC", borderRadius: native ? 21 : 16, padding: native ? 16 : 14, gap: 10 },
  heading: { fontSize: 18, fontWeight: "700", color: "#21382A" },
  muted: { color: "#526458", fontSize: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { color: "#A12F26", fontWeight: "600" },
});

const styles = StyleSheet.create({
  button: { backgroundColor: native ? mobileColors.sage : "#E7EFE3", borderRadius: native ? 13 : 9, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, justifyContent: "center", maxWidth: "100%" },
  buttonText: { color: "#21382A", fontSize: 14, fontWeight: "700" },
  primary: { backgroundColor: native ? mobileColors.forest : "#2B553D" },
  primaryText: { color: "#FFFFFF" },
  disabled: { opacity: 0.5 },
  input: { minHeight: 44, borderRadius: native ? 13 : 9, borderColor: native ? mobileColors.line : "#A8BAAC", borderWidth: 1, padding: 10, color: "#21382A" },
  field: { gap: 4 },
  muted: { color: "#526458", fontSize: 14 },
});
