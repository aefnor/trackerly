import { Pressable, StyleSheet, Text, View } from "react-native";
import { mobileColors as colors } from "@/constants/mobileTheme";

export default function MobileSections<Key extends string>({ value, options, onChange }: {
  value: Key;
  options: readonly { id: Key; label: string }[];
  onChange: (value: Key) => void;
}) {
  return <View accessibilityRole="tablist" style={styles.rail}>
    {options.map(({ id, label }) => {
      const selected = id === value;
      return (
        <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }}
          style={[styles.item, selected && styles.active]} onPress={() => onChange(id)}>
          <Text style={[styles.label, selected && styles.activeLabel]}>{label}</Text>
        </Pressable>
      );
    })}
  </View>;
}

const styles = StyleSheet.create({
  rail: { flexDirection: "row", gap: 4, padding: 4, backgroundColor: colors.sage, borderRadius: 17 },
  item: { flex: 1, minHeight: 44, justifyContent: "center", alignItems: "center", borderRadius: 13, paddingHorizontal: 5 },
  active: { backgroundColor: colors.forest },
  label: { color: colors.forest, fontSize: 13, fontWeight: "700", textAlign: "center" },
  activeLabel: { color: colors.lime },
});
