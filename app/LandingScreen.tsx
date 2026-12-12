import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import api from "@/axios/api";
import { requestMessage } from "@/components/DiaryControls";
import { dayBounds, localDateKey, mealSlots, suggestedMeal, type DiaryEntry, type Goals, type Meal } from "@/types/diary";
import { restoreReminders } from "@/services/reminders";
import { mobileColors as colors } from "@/constants/mobileTheme";
import { MILLILITERS_PER_FLUID_OUNCE, millilitersToFluidOunces } from "@/utils/usUnits";

type Icon = ComponentProps<typeof Ionicons>["name"];
type Activity = { id: number; kind: "water" | "exercise"; amount: number };
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const fluidOunces = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const mealIcons: Record<Meal, Icon> = {
  breakfast: "sunny-outline",
  lunch: "restaurant-outline",
  dinner: "moon-outline",
  snack: "cafe-outline",
};

function ProgressLine({ value, goal, tint, dark }: { value: number; goal?: number | null; tint: string; dark?: boolean }) {
  return (
    <View style={[styles.track, dark && styles.darkTrack]}>
      <View style={[styles.fill, {
        width: `${goal ? Math.min(100, Math.max(0, value / goal * 100)) : 0}%`,
        backgroundColor: tint,
      }]} />
    </View>
  );
}

export default function LandingScreen() {
  const navigation = useNavigation<any>();
  const [entries, setEntries] = useState<DiaryEntry[]>();
  const [goals, setGoals] = useState<Goals>();
  const [activity, setActivity] = useState<Activity[]>();
  const [day, setDay] = useState(() => new Date());
  const [loadError, setLoadError] = useState("");
  const [waterError, setWaterError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loggingWater, setLoggingWater] = useState(false);
  const [profileName, setProfileName] = useState("");
  const refreshRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadProfile() {
      const token = await AsyncStorage.getItem("token");
      if (!token || controller.signal.aborted) return;
      const { data } = await api.get<{ id: number; first_name: string }>("/session/", { signal: controller.signal });
      const activeToken = await AsyncStorage.getItem("token");
      if (controller.signal.aborted || activeToken !== token) return;
      setProfileName(data.first_name);
      await restoreReminders(data.id);
    }
    void loadProfile().catch(() => {});
    return () => controller.abort();
  }, []);

  const loadToday = useCallback(async (showSpinner = false) => {
    refreshRequest.current?.abort();
    const controller = new AbortController();
    refreshRequest.current = controller;
    const date = new Date();
    setDay(date);
    setLoadError("");
    if (showSpinner) setRefreshing(true);
    const options = { signal: controller.signal };
    const [foods, target, activities] = await Promise.allSettled([
      api.get<DiaryEntry[]>("/food-entries/", { ...options, params: dayBounds(date) }),
      api.get<Goals>("/goals/", options),
      api.get<Activity[]>("/diary-activity/", { ...options, params: { day: localDateKey(date) } }),
    ]);
    if (controller.signal.aborted) return;
    if (foods.status === "fulfilled") setEntries(foods.value.data);
    else setLoadError(requestMessage(foods.reason, "Couldn’t refresh your diary."));
    if (target.status === "fulfilled") setGoals(target.value.data);
    if (activities.status === "fulfilled") setActivity(activities.value.data);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => {
    void loadToday();
    return () => refreshRequest.current?.abort();
  }, [loadToday]));

  async function logWater() {
    setLoggingWater(true);
    setWaterError("");
    try {
      const { data } = await api.post<Activity>("/diary-activity/", {
        day: localDateKey(new Date()), kind: "water", label: "Water", amount: 8 * MILLILITERS_PER_FLUID_OUNCE,
      });
      setActivity((previous) => previous === undefined
        ? previous
        : [...previous.filter(({ id }) => id !== data.id), data]);
      if (activity === undefined) await loadToday();
    } catch (error) {
      setWaterError(requestMessage(error, "Couldn’t log water. Try again."));
    } finally {
      setLoggingWater(false);
    }
  }

  const todayKey = localDateKey(day);
  const goToDiary = (meal?: Meal) => {
    navigation.navigate("agenda", { day: todayKey, add: meal !== undefined, meal });
  };
  const addFood = () => navigation.navigate("agenda", { day: todayKey, add: true });
  const totals = (entries ?? []).reduce((sum, entry) => ({
    calories: sum.calories + (entry.calories ?? 0),
    proteins: sum.proteins + (entry.macronutrients?.proteins ?? 0),
    carbohydrates: sum.carbohydrates + (entry.macronutrients?.carbohydrates ?? 0),
    fats: sum.fats + (entry.macronutrients?.fats ?? 0),
  }), { calories: 0, proteins: 0, carbohydrates: 0, fats: 0 });
  const consumed = Math.round(totals.calories);
  const target = goals?.calories;
  const difference = target ? Math.round(target - totals.calories) : 0;
  const water = activity?.filter(({ kind }) => kind === "water").reduce((sum, entry) => sum + entry.amount, 0);
  const exercise = activity?.filter(({ kind }) => kind === "exercise").reduce((sum, entry) => sum + entry.amount, 0);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadToday(true)} tintColor={colors.forest} />}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.date}>{dateLabel.format(day)}</Text>
            <Text accessibilityRole="header" style={styles.title}>Today</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Reminders" style={styles.headerButton}
            onPress={() => navigation.navigate("reminders")}>
            <Ionicons name="notifications-outline" size={22} color={colors.forest} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Profile" style={[styles.headerButton, styles.avatar]}
            onPress={() => navigation.navigate("profile")}>
            {profileName ? <Text style={styles.initial}>{profileName[0].toLocaleUpperCase()}</Text> :
              <Ionicons name="person-outline" size={20} color={colors.forest} />}
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <Text accessibilityRole="header" style={styles.heroTitle}>Nutrition</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={target ? "Edit nutrition goals" : "Set nutrition goals"}
              style={styles.goalButton} onPress={() => navigation.navigate("progress")}>
              <Ionicons name="options-outline" size={16} color={colors.lime} />
              <Text style={styles.goalLabel}>{target ? "Goals" : "Set goals"}</Text>
            </Pressable>
          </View>
          <View style={styles.calorieRow}>
            <View style={styles.calorieValue}>
              {entries === undefined && !loadError ? <ActivityIndicator color={colors.lime} /> :
                <Text style={styles.heroNumber}>{entries ? number.format(consumed) : "—"}</Text>}
                  <Text style={styles.heroCaption}>Calories logged</Text>
            </View>
            {!!target && entries && (
              <View style={styles.calorieRight}>
                <Text style={styles.remaining}>{number.format(Math.abs(difference))}</Text>
                <Text style={styles.heroCaption}>{difference < 0 ? "Calories over goal" : "Calories remaining"}</Text>
              </View>
            )}
          </View>
          {!!target && entries && <>
            <ProgressLine value={totals.calories} goal={target} tint={colors.lime} dark />
            <Text style={styles.heroCaption}>Daily goal · {number.format(target)} Cal</Text>
          </>}
        </View>

        <View style={styles.macros}>
          {([
            ["proteins", "Protein", "#A7CBB1", colors.sage],
            ["carbohydrates", "Carbs", "#DCB691", colors.peach],
            ["fats", "Fat", "#B5A8DB", colors.lavender],
          ] as const).map(([key, name, tint, backgroundColor]) => (
            <View key={key} style={[styles.macro, { backgroundColor }]}>
              <Text style={styles.macroLabel}>{name}</Text>
              <Text style={styles.macroValue}>{entries ? number.format(totals[key]) : "—"}<Text style={styles.unit}> g</Text></Text>
              {!!goals?.[key] && <ProgressLine value={totals[key]} goal={goals[key]} tint={tint} />}
            </View>
          ))}
        </View>

        <View style={styles.quickActions}>
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.quickButton, styles.primary, pressed && styles.pressed]}
            onPress={addFood}>
            <Ionicons name="add-circle-outline" size={22} color={colors.forest} />
            <Text style={styles.quickLabel}>Log food</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.quickButton, styles.secondary, pressed && styles.pressed]}
            onPress={() => {
              const now = new Date();
              navigation.navigate("food-entry", { date: now.toISOString(), meal: suggestedMeal(now), mode: "scan" });
            }}>
            <Ionicons name="barcode-outline" size={22} color={colors.forest} />
            <Text style={styles.quickLabel}>Scan</Text>
          </Pressable>
        </View>

        {loadError ? (
          <Pressable accessibilityRole="button" style={styles.notice} onPress={() => void loadToday(true)}>
            <Text style={styles.detail}>{loadError} Tap to retry.</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Meals</Text>
          <Pressable accessibilityRole="button" style={styles.link} onPress={() => goToDiary()}>
            <Text style={styles.linkText}>Open diary</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.forest} />
          </Pressable>
        </View>
        <View style={styles.mealPanel}>
          {mealSlots.map(({ id, label }, index) => {
            const foods = entries?.filter((entry) => entry.meal === id) ?? [];
            const calories = foods.reduce((sum, item) => sum + (item.calories ?? 0), 0);
            return (
              <View key={id} style={[styles.mealRow, index > 0 && styles.separator]}>
                <View style={styles.mealIcon}><Ionicons name={mealIcons[id]} size={19} color={colors.forest} /></View>
                <View style={styles.mealText}>
                  <Text style={styles.mealName}>{label}</Text>
                  <Text style={styles.detail} numberOfLines={1}>
                    {entries === undefined ? "—" : foods.length ? foods.map(({ food_name }) => food_name).join(", ") : "No food logged"}
                  </Text>
                </View>
                {foods.length > 0 && <Text style={styles.detail}>{number.format(calories)} Cal</Text>}
                <Pressable accessibilityRole="button" accessibilityLabel={`Add food to ${label.toLowerCase()}`}
                  style={styles.mealAdd} onPress={() => goToDiary(id)}>
                  <Ionicons name="add" size={22} color={colors.forest} />
                </Pressable>
              </View>
            );
          })}
        </View>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Daily activity</Text>
        <View style={styles.mealPanel}>
          <View style={styles.mealRow}>
            <View style={[styles.mealIcon, styles.waterIcon]}><Ionicons name="water-outline" size={19} color={colors.forest} /></View>
            <View style={styles.mealText}>
              <Text style={styles.mealName}>Water</Text>
              <Text style={styles.detail}>{water === undefined ? "—" : `${fluidOunces.format(millilitersToFluidOunces(water))} fl oz logged`}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Log 8 fluid ounces of water"
              style={[styles.waterButton, loggingWater && styles.pressed]} disabled={loggingWater}
              onPress={() => void logWater()}>
              <Text style={styles.linkText}>{loggingWater ? "Saving…" : "+8 fl oz"}</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="View exercise in diary"
            style={[styles.mealRow, styles.separator]} onPress={() => goToDiary()}>
            <View style={[styles.mealIcon, styles.exerciseIcon]}><Ionicons name="walk-outline" size={19} color={colors.forest} /></View>
            <View style={styles.mealText}>
              <Text style={styles.mealName}>Exercise</Text>
              <Text style={styles.detail}>{exercise === undefined ? "—" : `${number.format(exercise)} min logged`}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>
        </View>
        {waterError ? <Text accessibilityRole="alert" style={styles.error}>{waterError}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, gap: 15 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerText: { flex: 1 },
  date: { color: colors.muted, fontSize: 13, fontWeight: "700", marginBottom: 2 },
  title: { color: colors.ink, fontSize: 41, fontWeight: "800", letterSpacing: -2.5 },
  headerButton: { height: 44, width: 44, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  avatar: { backgroundColor: colors.sage, borderColor: colors.sage },
  initial: { color: colors.forest, fontSize: 18, fontWeight: "800" },
  hero: { borderRadius: 26, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.forest, gap: 8 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  goalButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 4 },
  goalLabel: { color: colors.lime, fontSize: 13, fontWeight: "700" },
  calorieRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 10, marginBottom: 3 },
  calorieValue: { minWidth: 110, alignItems: "flex-start" },
  heroNumber: { color: "#FFFFFF", fontSize: 48, fontWeight: "800", letterSpacing: -2.5, fontVariant: ["tabular-nums"] },
  calorieRight: { alignItems: "flex-end" },
  remaining: { color: colors.lime, fontSize: 26, letterSpacing: -0.8, fontWeight: "800" },
  heroCaption: { color: "#D2E3D6", fontSize: 12, fontWeight: "500" },
  track: { height: 4, borderRadius: 4, backgroundColor: "#FFFFFFAA", overflow: "hidden" },
  darkTrack: { backgroundColor: "#426251", height: 6, marginTop: 4 },
  fill: { height: "100%", borderRadius: 4 },
  macros: { flexDirection: "row", gap: 8 },
  macro: { flex: 1, minWidth: 0, borderRadius: 16, padding: 11, gap: 5 },
  macroLabel: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  macroValue: { color: colors.ink, fontSize: 20, fontWeight: "800", letterSpacing: -0.5 },
  unit: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  quickActions: { flexDirection: "row", gap: 9 },
  quickButton: { minHeight: 49, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 12, gap: 7, borderRadius: 15 },
  primary: { backgroundColor: colors.lime, flex: 1 },
  secondary: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, minWidth: 105 },
  quickLabel: { color: colors.forest, fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.7 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { color: colors.ink, fontSize: 24, fontWeight: "800", letterSpacing: -0.8 },
  link: { minHeight: 44, paddingLeft: 8, alignItems: "center", flexDirection: "row", gap: 3 },
  linkText: { color: colors.forest, fontSize: 13, fontWeight: "800" },
  mealPanel: { borderWidth: 1, borderColor: colors.line, borderRadius: 20, backgroundColor: colors.surface, paddingHorizontal: 12 },
  mealRow: { flexDirection: "row", minHeight: 64, alignItems: "center", gap: 10, paddingVertical: 7 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  mealIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.sage, alignItems: "center", justifyContent: "center" },
  waterIcon: { backgroundColor: "#DFEFF1" },
  exerciseIcon: { backgroundColor: colors.lavender },
  mealText: { flex: 1, gap: 2 },
  mealName: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  detail: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  mealAdd: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  waterButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 7 },
  notice: { padding: 12, borderRadius: 12, backgroundColor: colors.peach },
  error: { color: "#A52E22", fontSize: 13 },
});
