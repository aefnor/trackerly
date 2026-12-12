import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import api from "@/axios/api";
import MainPageButton from "@/components/MainPageButton";
import FastingTimer from "@/components/FastingTimer";
import MobileSections from "@/components/MobileSections";
import { mobileColors } from "@/constants/mobileTheme";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";
import { dateFromKey, dayBounds, localDateKey, type DiaryEntry, type Goals } from "@/types/diary";
import { POUNDS_PER_KILOGRAM } from "@/utils/usUnits";

type Weight = { day: string; kilograms: number };
const fields = [
  ["calories", "Calories"],
  ["proteins", "Protein (g)"],
  ["carbohydrates", "Carbohydrates (g)"],
  ["fats", "Fat (g)"],
] as const;
const emptyGoals: Record<keyof Goals, string> = { calories: "", proteins: "", carbohydrates: "", fats: "" };
const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const views = [
  { id: "nutrition", label: "Nutrition" },
  { id: "weight", label: "Weight" },
  { id: "fasting", label: "Fasting" },
] as const;

function sevenDayRange() {
  const today = new Date();
  const beginning = new Date(today);
  beginning.setDate(beginning.getDate() - 6);
  return { start_date: dayBounds(beginning).start_date, end_date: dayBounds(today).end_date };
}

function csvCell(value: string | number | undefined | null) {
  let text = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export default function ProgressScreen() {
  const [view, setView] = useState<(typeof views)[number]["id"]>("nutrition");
  const isWeb = Platform.OS === "web";
  const [goals, setGoals] = useState(emptyGoals);
  const [history, setHistory] = useState<Weight[]>([]);
  const [food, setFood] = useState<DiaryEntry[]>([]);
  const [weightDate, setWeightDate] = useState(() => localDateKey(new Date()));
  const [weight, setWeight] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setReady(false);
    setError("");
    Promise.all([
      api.get<Goals>("/goals/", { signal: controller.signal }),
      api.get<Weight[]>("/weight/", { signal: controller.signal }),
      api.get<DiaryEntry[]>("/food-entries/", { params: sevenDayRange(), signal: controller.signal }),
    ]).then(([targets, weights, foods]) => {
      const { calories, proteins, carbohydrates, fats } = targets.data;
      setGoals({
        calories: String(calories ?? ""), proteins: String(proteins ?? ""),
        carbohydrates: String(carbohydrates ?? ""), fats: String(fats ?? ""),
      });
      setHistory(weights.data);
      setFood(foods.data);
      setReady(true);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load your progress."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []));

  async function save(action: () => Promise<void>, success: string) {
    setSaving(true);
    setError("");
    setStatus("");
    try {
      await action();
      setStatus(success);
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t save your changes."));
    } finally {
      setSaving(false);
    }
  }

  function saveGoals() {
    const payload = Object.fromEntries(fields.map(([key]) => [key, goals[key].trim() ? Number(goals[key]) : null]));
    if (Object.values(payload).some((value) => value !== null && (!Number.isFinite(value) || value <= 0))) {
      setError("Use positive numbers for goals, or leave the field blank.");
      return;
    }
    void save(async () => { await api.put("/goals/", payload); }, "Goals saved.");
  }

  function saveWeight() {
    const pounds = Number(weight);
    const kilograms = pounds / POUNDS_PER_KILOGRAM;
    if (!dateFromKey(weightDate) || !Number.isFinite(pounds) || pounds <= 0) {
      setError("Enter a valid date and a positive weight in pounds.");
      return;
    }
    void save(async () => {
      const { data } = await api.put<Weight>("/weight/", { day: weightDate, kilograms });
      setHistory((previous) => [data, ...previous.filter((item) => item.day !== data.day)]
        .sort((first, second) => second.day.localeCompare(first.day)));
      setWeight("");
    }, "Weight saved.");
  }

  async function exportDiary() {
    setSaving(true);
    setStatus("");
    setError("");
    try {
      const { data } = await api.get<DiaryEntry[]>("/food-entries/");
      const headers = ["Date (UTC)", "Meal", "Food", "Amount", "Unit", "Calories", "Protein (g)", "Carbohydrates (g)", "Fat (g)"];
      const lines = data.map((entry) => [
        entry.date, entry.meal, entry.food_name, entry.portion_size?.amount,
        entry.portion_size?.unit, entry.calories, entry.macronutrients?.proteins,
        entry.macronutrients?.carbohydrates, entry.macronutrients?.fats,
      ].map(csvCell).join(","));
      const csv = [headers.join(","), ...lines].join("\r\n");
      if (Platform.OS === "web") {
        const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = href;
        link.download = `trackerly-diary-${localDateKey(new Date())}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
        setStatus("Diary exported.");
      } else {
        await Share.share({ title: "Trackerly diary CSV", message: csv });
      }
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t export your diary."));
    } finally {
      setSaving(false);
    }
  }

  const recent = history.slice(0, 14).reverse();
  const minimum = Math.min(...recent.map((item) => item.kilograms));
  const maximum = Math.max(...recent.map((item) => item.kilograms));
  const change = recent.length > 1 ? recent[recent.length - 1].kilograms - recent[0].kilograms : 0;
  const changePounds = change * POUNDS_PER_KILOGRAM;
  const changeText = `${changePounds > 0 ? "+" : ""}${numberFormat.format(changePounds)} lb`;
  const daily = food.reduce((days, entry) => {
    const day = localDateKey(new Date(entry.date));
    const totals = days.get(day) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    totals.calories += entry.calories ?? 0;
    totals.protein += entry.macronutrients?.proteins ?? 0;
    totals.carbs += entry.macronutrients?.carbohydrates ?? 0;
    totals.fat += entry.macronutrients?.fats ?? 0;
    days.set(day, totals);
    return days;
  }, new Map<string, { calories: number; protein: number; carbs: number; fat: number }>());
  const weekCalories = [...daily.values()].reduce((sum, day) => sum + day.calories, 0);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MainPageButton />
      <Text accessibilityRole="header" style={styles.title}>Progress</Text>
      {!isWeb && <MobileSections value={view} options={views} onChange={setView} />}
      {loading && <ActivityIndicator />}
      {ready && (
        <>
          {(isWeb || view === "nutrition") && <>
          <View style={[styles.panel, !isWeb && chart.summary]}>
            <Text accessibilityRole="header" style={styles.heading}>Last 7 days</Text>
            {daily.size ? <>
              {isWeb ? <Text style={styles.muted}>{daily.size} days logged · {numberFormat.format(weekCalories / daily.size)} Calories per logged day</Text> :
                <>
                  <Text style={chart.summaryValue}>{numberFormat.format(weekCalories / daily.size)} Calories</Text>
                  <Text style={styles.muted}>Average across {daily.size} {daily.size === 1 ? "day" : "days"} logged</Text>
                </>}
              {[...daily.entries()].sort(([first], [second]) => second.localeCompare(first)).map(([day, totals]) => (
                <View key={day}>
                  <Text style={styles.heading}>{day} · {numberFormat.format(totals.calories)} Calories</Text>
                  <Text style={styles.muted}>Protein {numberFormat.format(totals.protein)} g · Carbs {numberFormat.format(totals.carbs)} g · Fat {numberFormat.format(totals.fat)} g</Text>
                </View>
              ))}
            </> : <Text style={styles.muted}>Log a meal to see your weekly totals.</Text>}
            <DiaryButton label={Platform.OS === "web" ? "Download diary CSV" : "Share diary CSV"}
              disabled={saving} onPress={() => void exportDiary()} />
          </View>
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Daily nutrition goals</Text>
            {fields.map(([key, label]) => (
              <DiaryField key={key} label={label} value={goals[key]} keyboardType="decimal-pad" editable={!saving}
                onChangeText={(value) => setGoals((previous) => ({ ...previous, [key]: value }))} />
            ))}
            <DiaryButton label="Save goals" primary disabled={saving} onPress={saveGoals} />
          </View>
          </>}
          {(isWeb || view === "weight") && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Weight log</Text>
            <DiaryField label="Date (YYYY-MM-DD)" value={weightDate} onChangeText={setWeightDate} editable={!saving} />
            <DiaryField label="Weight (lb)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" editable={!saving} />
            <DiaryButton label="Log weight" primary disabled={saving} onPress={saveWeight} />
            {recent.length > 1 && (
              <>
                <Text style={styles.muted}>Change across your last {recent.length} entries · {changeText}</Text>
                <View style={chart.styles} accessibilityLabel={`Weight trend, ${changeText}`}>
                  {recent.map(({ day, kilograms }) => (
                    <View key={day} style={[chart.bar, { height: 14 + 54 * (kilograms - minimum) / Math.max(maximum - minimum, 0.1) }]} />
                  ))}
                </View>
              </>
            )}
            {!history.length && <Text style={styles.muted}>No weigh-ins yet.</Text>}
            {history.slice(0, 14).map((item) => (
              <View key={item.day} style={chart.row}>
                <Text style={styles.muted}>{item.day}</Text>
                <Text style={styles.heading}>{numberFormat.format(item.kilograms * POUNDS_PER_KILOGRAM)} lb</Text>
                <DiaryButton label="Edit" disabled={saving} onPress={() => {
                  setWeightDate(item.day);
                  setWeight(String(Number((item.kilograms * POUNDS_PER_KILOGRAM).toFixed(1))));
                }} />
              </View>
            ))}
          </View>}
        </>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {status ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{status}</Text> : null}
      {(isWeb || view === "fasting") && <FastingTimer />}
    </ScrollView>
  );
}

const chart = StyleSheet.create({
  summary: { backgroundColor: mobileColors.sage, borderColor: mobileColors.sage },
  summaryValue: { color: mobileColors.ink, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  styles: { height: 76, flexDirection: "row", alignItems: "flex-end", gap: 4 },
  bar: { minWidth: 6, flex: 1, backgroundColor: "#5D8868", borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
});
