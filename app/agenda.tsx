import { useCallback, useState } from "react";
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import api from "@/axios/api";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import MainPageButton from "@/components/MainPageButton";
import { DiaryButton as Action, DiaryField, requestMessage as message } from "@/components/DiaryControls";
import DailyActivity from "@/components/DailyActivity";
import { dateFromKey, dayBounds, localDateKey, mealSlots, suggestedMeal, type DiaryEntry, type Goals, type Meal } from "@/types/diary";
import { OUNCES_PER_GRAM, toUsPortion } from "@/utils/usUnits";
import { mobileColors as colors } from "@/constants/mobileTheme";

type CatalogFood = {
  id: number | string;
  name: string;
  brand?: string;
  source?: "photo" | "usda" | "openfoodfacts";
  source_label?: string;
  source_url?: string;
  nutrients_per_100g?: Record<string, number>;
  calories_per_100g: number | null;
  macros_per_100g: {
    proteins: number | null;
    carbohydrates: number | null;
    fats: number | null;
  };
};

type Editor = {
  entry?: DiaryEntry;
  food?: CatalogFood;
  meal: Meal;
  name: string;
  amount: string;
  unit: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  favorite: boolean;
};

type PhotoFood = {
  name: string;
  grams: number;
  calories: number;
  proteins: number;
  carbohydrates: number;
  fats: number;
};

function makeEditor(meal: Meal, entry?: DiaryEntry): Editor {
  const savedAmount = String(entry?.portion_size?.amount ?? "");
  const legacyPortion = savedAmount.trim().match(/^(\d+(?:\.\d+)?)\s*([^\d].+|[a-zA-Z])$/);
  const portion = toUsPortion(
    legacyPortion?.[1] ?? savedAmount,
    entry?.portion_size?.unit ?? legacyPortion?.[2]?.trim() ?? "serving",
  );
  return {
    entry,
    meal,
    name: entry?.food_name ?? "",
    amount: portion.amount,
    unit: portion.unit,
    calories: String(entry?.calories ?? ""),
    protein: String(entry?.macronutrients?.proteins ?? ""),
    carbs: String(entry?.macronutrients?.carbohydrates ?? ""),
    fat: String(entry?.macronutrients?.fats ?? ""),
    favorite: entry?.favorite ?? false,
  };
}

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const nutrientLabels: Record<string, string> = {
  fiber_g: "Fiber (g)", calcium_mg: "Calcium (mg)", iron_mg: "Iron (mg)",
  magnesium_mg: "Magnesium (mg)", potassium_mg: "Potassium (mg)", sodium_mg: "Sodium (mg)",
  vitamin_a_ug: "Vitamin A (µg)", vitamin_d_ug: "Vitamin D (µg)",
  vitamin_c_mg: "Vitamin C (mg)", vitamin_b12_ug: "Vitamin B12 (µg)",
};

export default function DiaryScreen() {
  const navigation = useNavigation<any>();
  const { params } = useRoute<RouteProp<{ agenda: { add?: boolean; meal?: Meal; day?: string } }, "agenda">>();
  const isMobile = Platform.OS !== "web";
  const [day, setDay] = useState(() => new Date());
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<CatalogFood[]>([]);
  const [recents, setRecents] = useState<DiaryEntry[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showNutrients, setShowNutrients] = useState(false);
  const [goals, setGoals] = useState<Goals>();
  const [template, setTemplate] = useState<{ label: string; entries: DiaryEntry[] }>();
  const [templateName, setTemplateName] = useState("");
  const [recipeServings, setRecipeServings] = useState("1");
  const [recipeInstructions, setRecipeInstructions] = useState("");
  const [templateMessage, setTemplateMessage] = useState("");
  const [photoEnabled, setPhotoEnabled] = useState(false);
  const [photoPrompt, setPhotoPrompt] = useState<"meal" | "nutrition_label">();
  const [photoFoods, setPhotoFoods] = useState<PhotoFood[]>([]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    api.get<Goals>("/goals/", { signal: controller.signal })
      .then(({ data }) => setGoals(data), () => {});
    api.get<{ enabled: boolean }>("/photo-estimates/status", { signal: controller.signal })
      .then(({ data }) => setPhotoEnabled(data.enabled), () => {});
    return () => controller.abort();
  }, []));

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get<DiaryEntry[]>("/food-entries/", { params: dayBounds(day), signal: controller.signal })
      .then(({ data }) => setEntries(data))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure, "Couldn’t load this diary."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [day, revision]));

  function stepDay(offset: number) {
    const next = new Date(day);
    next.setDate(next.getDate() + offset);
    chooseDay(next);
  }

  function chooseDay(next: Date) {
    setDay(next);
    setTemplate(undefined);
    setTemplateMessage("");
  }

  async function saveTemplate() {
    if (!template || !templateName.trim()) return;
    const servings = Number(recipeServings);
    if (!Number.isInteger(servings) || servings < 1 || servings > 100) {
      setTemplateMessage("Enter between 1 and 100 whole servings.");
      return;
    }
    setBusy(true);
    setTemplateMessage("");
    try {
      await api.post("/saved-meals/", {
        name: templateName.trim(),
        entry_ids: template.entries.map(({ id }) => id),
        servings,
        instructions: recipeInstructions.trim() || null,
      });
      setTemplate(undefined);
      setTemplateMessage("Saved. You can schedule it in Meal plans.");
    } catch (failure) {
      setTemplateMessage(message(failure, "Couldn’t save this meal."));
    } finally {
      setBusy(false);
    }
  }

  const openEditor = useCallback((meal: Meal, entry?: DiaryEntry) => {
    setEditor(makeEditor(meal, entry));
    setQuery("");
    setCatalog([]);
    setRecents([]);
    setEditorError("");
    setSearched(false);
    setConfirmDelete(false);
    setPhotoPrompt(undefined);
    setPhotoFoods([]);
  }, []);

  useFocusEffect(useCallback(() => {
    const selected = params?.day && dateFromKey(params.day);
    if (selected) {
      setDay(selected);
      setTemplate(undefined);
      setTemplateMessage("");
    }
    if (params?.add) openEditor(params.meal ?? (isMobile ? suggestedMeal(new Date()) : "breakfast"));
    if (params?.day || params?.add || params?.meal) {
      navigation.setParams({ add: undefined, meal: undefined, day: undefined });
    }
  }, [isMobile, navigation, openEditor, params?.add, params?.day, params?.meal]));

  function updateEditor(changes: Partial<Editor>) {
    setEditor((state) => state && { ...state, ...changes });
  }

  async function act(operation: () => Promise<unknown>, close: boolean) {
    setBusy(true);
    setEditorError("");
    try {
      await operation();
      if (close) {
        setEditor(null);
        setRevision((value) => value + 1);
      }
    } catch (failure) {
      setEditorError(message(failure, "Couldn’t finish that action. Try again."));
    } finally {
      setBusy(false);
    }
  }

  function selectedTime() {
    const date = new Date(day);
    const now = new Date();
    date.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
    return date.toISOString();
  }

  function searchFoods() {
    const term = query.trim();
    if (term.length < 2) return;
    void act(async () => {
      setSearched(false);
      setCatalog([]);
      setRecents([]);
      const [recent, foods] = await Promise.allSettled([
        api.get<DiaryEntry[]>("/food-entries/", { params: { limit: 8, search: term } }),
        api.get<CatalogFood[]>("/foods/search", { params: { q: term } }),
      ]);
      if (recent.status === "fulfilled") setRecents(recent.value.data);
      if (foods.status === "fulfilled") setCatalog(foods.value.data);
      setSearched(true);
      if (foods.status === "rejected") throw foods.reason;
    }, false);
  }

  function useCatalogFood(food: CatalogFood, ounces: string) {
    const weightGrams = Number(ounces) / OUNCES_PER_GRAM;
    function scaled(value: number | null) {
      return value != null && Number.isFinite(weightGrams) && weightGrams > 0
        ? String(Math.round(value * weightGrams) / 100) : "";
    }
    updateEditor({
      food, name: food.name, unit: "oz", amount: ounces,
      calories: scaled(food.calories_per_100g),
      protein: scaled(food.macros_per_100g.proteins),
      carbs: scaled(food.macros_per_100g.carbohydrates),
      fat: scaled(food.macros_per_100g.fats),
    });
  }

  function changeAmount(value: string) {
    if (!editor) return;
    if (editor.food) {
      useCatalogFood(editor.food, value);
      return;
    }
    const original = editor.entry ? makeEditor(editor.meal, editor.entry) : undefined;
    const factor = Number(value) / Number(original?.amount);
    if (!original || original.unit !== editor.unit || !Number.isFinite(factor) || factor <= 0) {
      updateEditor({ amount: value });
      return;
    }
    const scaled = (amount: string) => amount ? String(Math.round(Number(amount) * factor * 100) / 100) : "";
    updateEditor({
      amount: value, calories: scaled(original.calories), protein: scaled(original.protein),
      carbs: scaled(original.carbs), fat: scaled(original.fat),
    });
  }

  function pickPhoto(camera: boolean) {
    void act(async () => {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error("Camera permission is required.");
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"], base64: true, quality: 0.4,
      };
      const picked = await (camera
        ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      if (picked.canceled) return;
      const photo = picked.assets[0]?.base64;
      if (!photo || photo.length > 3_000_000) {
        setEditorError("Choose a smaller JPEG, PNG, or WebP photo.");
        return;
      }
      const { data } = await api.post<{ foods: PhotoFood[] }>(
        "/photo-estimates/", { image_base64: photo, mode: photoPrompt }, { timeout: 30000 }
      );
      setPhotoFoods(data.foods);
      if (!data.foods.length) setEditorError("No food was identified. Try another photo or add food manually.");
    }, false);
  }

  function save() {
    if (!editor) return;
    const { name, meal, amount, unit, calories, protein, carbs, fat, entry } = editor;
    const numericPortion = amount.trim() && Number.isFinite(Number(amount)) && Number(amount) > 0;
    const unchangedLegacyPortion = !!entry && amount === String(entry.portion_size?.amount ?? "") && !numericPortion;
    const invalidNumber = (value: string) => value.trim() && (!Number.isFinite(Number(value)) || Number(value) < 0);
    if (!name.trim() || (!numericPortion && !unchangedLegacyPortion) ||
      [calories, protein, carbs, fat].some(invalidNumber)) {
      setEditorError("Enter a food name, a positive portion, and valid nutrition amounts.");
      return;
    }
    const optionalNumber = (value: string) => value.trim() ? Number(value) : undefined;
    const payload = {
      food_name: name.trim(),
      meal,
      portion_size: unchangedLegacyPortion ? entry.portion_size : { amount: Number(amount), unit: unit.trim() || "serving" },
      calories: optionalNumber(calories) ?? null,
      macronutrients: {
        ...entry?.macronutrients,
        proteins: optionalNumber(protein),
        carbohydrates: optionalNumber(carbs),
        fats: optionalNumber(fat),
      },
    };
    const nutritionReference = editor.food;
    const catalogNutrients = Object.fromEntries(
      Object.entries(nutritionReference?.nutrients_per_100g ?? {})
        .map(([nutrient, per100g]) => [nutrient, Math.round(per100g * Number(amount) / OUNCES_PER_GRAM) / 100])
    );
    const original = entry ? makeEditor(meal, entry) : undefined;
    const nutrientFactor = Number(amount) / Number(original?.amount);
    const updatedNutrients = original?.unit === unit && Number.isFinite(nutrientFactor) && nutrientFactor > 0
      ? Object.fromEntries(Object.entries(entry?.micronutrients ?? {}).map(([key, value]) => [
        key, typeof value === "number" ? Math.round(value * nutrientFactor * 100) / 100 : value,
      ]))
      : undefined;
    void act(() => entry
      ? api.patch(`/food-entries/${entry.id}`, {
        ...payload, favorite: editor.favorite, micronutrients: updatedNutrients,
      })
      : api.post("/food-entry/", {
        ...payload, date: selectedTime(), micronutrients: catalogNutrients,
        user_notes: nutritionReference?.source === "photo"
          ? "Photo estimate, reviewed before logging."
          : nutritionReference
            ? `Source: ${nutritionReference.source_label ?? "USDA FoodData Central"}${nutritionReference.source_url ? ` (${nutritionReference.source_url})` : ""}.`
            : undefined,
      }), true);
  }

  function showFullEntry(mode?: "scan" | "describe") {
    if (!editor) return;
    const meal = editor.meal;
    setEditor(null);
    navigation.navigate("food-entry", { meal, date: selectedTime(), mode });
  }

  function repeat(entry: DiaryEntry, meal: Meal) {
    void act(() => api.post(`/food-entries/${entry.id}/repeat`, undefined, {
      params: { date: selectedTime(), meal },
    }), true);
  }

  const totals = entries.reduce((total, entry) => ({
    calories: total.calories + (entry.calories ?? 0),
    protein: total.protein + (entry.macronutrients?.proteins ?? 0),
    carbs: total.carbs + (entry.macronutrients?.carbohydrates ?? 0),
    fat: total.fat + (entry.macronutrients?.fats ?? 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  const nutrientTotals = entries.reduce((summary, entry) => {
    for (const [key, value] of Object.entries(entry.micronutrients ?? {})) {
      if (typeof value === "number" && Number.isFinite(value) && key in nutrientLabels) {
        summary[key] = (summary[key] ?? 0) + value;
      }
    }
    return summary;
  }, {} as Record<string, number>);
  const weekStart = new Date(day);
  weekStart.setDate(day.getDate() - (day.getDay() + 6) % 7);
  const weekdays = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + offset);
    return date;
  });
  const dateFormat = day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const activeMeal = editor && mealSlots.find(({ id }) => id === editor.meal);

  return (
    <ScrollView style={[styles.screen, isMobile && mobile.screen]} contentContainerStyle={[styles.content, isMobile && mobile.content]}
      showsVerticalScrollIndicator={!isMobile}>
      <MainPageButton />
      {isMobile ? (
        <>
          <View style={styles.row}>
            <View style={mobile.heading}>
              <Text style={mobile.dateLabel}>{dateFormat}</Text>
              <Text accessibilityRole="header" style={mobile.title}>Diary</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Add food" style={mobile.fillButton}
              onPress={() => openEditor(suggestedMeal(new Date()))}>
              <Ionicons name="add" size={24} color={colors.lime} />
            </Pressable>
          </View>
          <View style={mobile.week}>
            {weekdays.map((date) => {
              const key = localDateKey(date);
              const selected = key === localDateKey(day);
              return (
                <Pressable key={key} accessibilityRole="button" accessibilityLabel={date.toLocaleDateString(undefined, {
                  weekday: "long", month: "long", day: "numeric",
                })} accessibilityState={{ selected }} onPress={() => chooseDay(date)}
                  style={[mobile.day, selected && mobile.activeDay]}>
                  <Text maxFontSizeMultiplier={1.2} style={[mobile.weekLabel, selected && mobile.selectedLabel]}>
                    {date.toLocaleDateString(undefined, { weekday: "short" })}
                  </Text>
                  <Text style={[mobile.dayNumber, selected && mobile.selectedNumber]}>{date.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous week" style={mobile.arrow} onPress={() => stepDay(-7)}>
              <Ionicons name="chevron-back" size={20} color={colors.forest} />
            </Pressable>
            <Pressable accessibilityRole="button" style={mobile.arrow} onPress={() => chooseDay(new Date())}>
              <Text style={mobile.accentText}>Today</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Next week" style={mobile.arrow} onPress={() => stepDay(7)}>
              <Ionicons name="chevron-forward" size={20} color={colors.forest} />
            </Pressable>
          </View>
        </>
      ) : <>
        <Text accessibilityRole="header" style={styles.title}>Food diary</Text>
        <View style={styles.dateRow}>
        <Action label="Previous day" onPress={() => stepDay(-1)} />
        <Text style={styles.date}>{day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</Text>
        <Action label="Next day" onPress={() => stepDay(1)} />
        </View>
      </>}
      {loading ? <ActivityIndicator /> : error ? (
        <View style={styles.panel}>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          <Action label="Retry" onPress={() => setRevision((value) => value + 1)} />
        </View>
      ) : (
        <>
          <View style={[styles.totals, isMobile && mobile.totals]}>
            <Text style={[styles.mealTitle, isMobile && mobile.totalValue]}>{number.format(totals.calories)}{goals?.calories ? ` / ${number.format(goals.calories)}` : ""} Cal</Text>
            <Text style={[styles.muted, isMobile && mobile.totalMeta]}>Protein {number.format(totals.protein)}{goals?.proteins ? ` / ${number.format(goals.proteins)}` : ""} g · Carbs {number.format(totals.carbs)}{goals?.carbohydrates ? ` / ${number.format(goals.carbohydrates)}` : ""} g · Fat {number.format(totals.fat)}{goals?.fats ? ` / ${number.format(goals.fats)}` : ""} g</Text>
            {isMobile ? (
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showNutrients }} style={mobile.nutrients}
                onPress={() => setShowNutrients((open) => !open)}>
                <Text style={mobile.nutrientsLabel}>Nutrient details</Text>
                <Ionicons name={showNutrients ? "chevron-up" : "chevron-down"} size={16} color={colors.lime} />
              </Pressable>
            ) : <Action label={showNutrients ? "Hide nutrient details" : "Show nutrient details"} onPress={() => setShowNutrients((open) => !open)} />}
            {showNutrients && (Object.keys(nutrientTotals).length > 0
              ? Object.entries(nutrientTotals).map(([key, total]) => (
                <Text key={key} style={[styles.muted, isMobile && mobile.totalMeta]}>{nutrientLabels[key]} · {number.format(total)}</Text>
              ))
              : <Text style={[styles.muted, isMobile && mobile.totalMeta]}>No detailed nutrient values were reported for these entries.</Text>)}
          </View>
          {templateMessage ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{templateMessage}</Text> : null}
          {[...mealSlots, { id: null, label: "Unassigned" }].map(({ id, label }) => {
            const rows = entries.filter((entry) => (entry.meal ?? null) === id);
            if (!id && !rows.length) return null;
            return (
              <View key={label} style={styles.panel}>
                <View style={styles.row}>
                  <View style={mobile.heading}>
                    <Text accessibilityRole="header" style={styles.mealTitle}>{label}</Text>
                    {isMobile && <Text style={styles.muted}>
                      {number.format(rows.reduce((sum, entry) => sum + (entry.calories ?? 0), 0))} Cal
                    </Text>}
                  </View>
                  {id && (isMobile ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Add to ${label.toLowerCase()}`}
                      style={mobile.deriveButton} onPress={() => openEditor(id)}>
                      <Ionicons name="add" size={22} color={colors.forest} />
                    </Pressable>
                  ) : <Action label={`Add to ${label.toLowerCase()}`} primary onPress={() => openEditor(id)} />)}
                </View>
                {rows.length === 0 && <Text style={styles.muted}>No entries</Text>}
                {rows.map((entry) => (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${entry.food_name}`}
                    key={entry.id} style={[styles.row, styles.entry]} onPress={() => openEditor(id ?? "breakfast", entry)}>
                    <View style={styles.entryName}>
                      <Text style={styles.buttonText}>{entry.food_name}</Text>
                    <Text style={styles.muted}>{(() => { const portion = toUsPortion(entry.portion_size?.amount ?? "", entry.portion_size?.unit); return [portion.amount, portion.unit].filter(Boolean).join(" "); })()}</Text>
                    </View>
                    <Text style={styles.muted}>{entry.calories == null ? "—" : `${number.format(entry.calories)} Cal`}</Text>
                  </Pressable>
                ))}
                {rows.length > 0 && (template?.label === label ? (
                  <View style={styles.field}>
                    <DiaryField label="Meal name" value={templateName} onChangeText={setTemplateName} maxLength={100} />
                    <DiaryField label="Recipe yield (servings)" value={recipeServings} onChangeText={setRecipeServings}
                      keyboardType="number-pad" maxLength={3} />
                    <DiaryField label="Preparation instructions (optional)" value={recipeInstructions}
                      onChangeText={setRecipeInstructions} multiline maxLength={4000} />
                    <View style={styles.actions}>
                      <Action label="Save meal" primary disabled={busy || !templateName.trim()} onPress={() => void saveTemplate()} />
                      <Action label="Cancel" disabled={busy} onPress={() => setTemplate(undefined)} />
                    </View>
                  </View>
                ) : (
                  <Action label={`Save ${label.toLowerCase()} as a meal or recipe`} disabled={busy || rows.length > 40}
                    onPress={() => {
                      setTemplate({ label, entries: rows });
                      setTemplateName("");
                      setRecipeServings("1");
                      setRecipeInstructions("");
                      setTemplateMessage("");
                    }} />
                ))}
              </View>
            );
          })}
          <DailyActivity day={localDateKey(day)} />
        </>
      )}
      <Modal visible={editor !== null} onRequestClose={() => { if (!busy) setEditor(null); }} animationType="slide"
        presentationStyle={isMobile ? "pageSheet" : undefined}>
        {editor && (
          <SafeAreaProvider>
          <SafeAreaView edges={isMobile ? ["top", "bottom"] : []} style={[styles.screen, isMobile && mobile.screen]}>
          <KeyboardAvoidingView style={mobile.editor} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" style={[styles.screen, isMobile && mobile.screen]}
            contentContainerStyle={[styles.content, isMobile && mobile.content]}>
            <View style={styles.row}>
              <View style={mobile.heading}>
                {isMobile && <Text style={mobile.dateLabel}>{activeMeal?.label} · {dateFormat}</Text>}
                <Text accessibilityRole="header" style={isMobile ? mobile.title : styles.title}>{editor.entry ? "Edit food" : "Add food"}</Text>
              </View>
              {isMobile ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={busy}
                  style={mobile.arrow} onPress={() => setEditor(null)}>
                  <Ionicons name="close" size={24} color={colors.forest} />
                </Pressable>
              ) : <Action label="Close" disabled={busy} onPress={() => setEditor(null)} />}
            </View>
            <View style={styles.actions}>
              {mealSlots.map(({ id, label }) => (
                <Action key={id} label={label} primary={editor.meal === id} disabled={busy} onPress={() => updateEditor({ meal: id })} />
              ))}
            </View>
            {!editor.entry && (
              <View style={styles.panel}>
                {isMobile ? (
                  <View style={mobile.search}>
                    <Ionicons name="search-outline" size={20} color={colors.muted} />
                    <TextInput accessibilityLabel="Search food catalog" placeholder="Search foods"
                      placeholderTextColor={colors.muted} returnKeyType="search" value={query} maxLength={120}
                      onChangeText={setQuery} onSubmitEditing={searchFoods} style={mobile.searchInput} />
                    <Pressable accessibilityRole="button" accessibilityLabel="Search food" style={mobile.searchSubmit}
                      disabled={busy || query.trim().length < 2} onPress={searchFoods}>
                      <Ionicons name="arrow-forward" size={20} color={colors.forest} />
                    </Pressable>
                  </View>
                ) : <TextInput accessibilityLabel="Search food catalog" placeholder="Search USDA foods or your diary"
                  value={query} maxLength={120} onChangeText={setQuery} onSubmitEditing={searchFoods} style={styles.input} />}
                <View style={styles.actions}>
                  {!isMobile && <Action label="Search food" onPress={searchFoods} disabled={busy || query.trim().length < 2} />}
                  <Action label="Recents" disabled={busy} onPress={() => {
                    void act(async () => {
                      const { data } = await api.get<DiaryEntry[]>("/food-entries/", { params: { limit: 40 } });
                      const names = new Set<string>();
                      setRecents(data.filter(({ food_name }) => {
                        const name = food_name.toLowerCase();
                        if (names.has(name)) return false;
                        names.add(name);
                        return true;
                      }).slice(0, 8));
                      setCatalog([]);
                      setSearched(true);
                    }, false);
                  }} />
                  <Action label="Favorites" disabled={busy} onPress={() => {
                    void act(async () => {
                      const { data } = await api.get<DiaryEntry[]>("/food-entries/", { params: { limit: 20, favorites: true } });
                      setRecents(data);
                      setCatalog([]);
                      setSearched(true);
                    }, false);
                  }} />
                  <Action label="Scan barcode" disabled={busy} onPress={() => showFullEntry("scan")} />
                  <Action label="Describe meal" disabled={busy} onPress={() => showFullEntry("describe")} />
                  <Action label="Detailed entry" disabled={busy} onPress={() => showFullEntry()} />
                  {photoEnabled && <>
                    <Action label="Estimate from photo" disabled={busy} onPress={() => { setPhotoPrompt("meal"); setPhotoFoods([]); }} />
                    <Action label="Read nutrition label" disabled={busy} onPress={() => { setPhotoPrompt("nutrition_label"); setPhotoFoods([]); }} />
                  </>}
                </View>
                {photoPrompt && (
                  <View style={styles.field}>
                    <Text style={styles.muted}>The selected {photoPrompt === "meal" ? "meal" : "label"} photo is sent to OpenAI. Review the food and serving before saving.</Text>
                    <View style={styles.actions}>
                      <Action label="Choose photo" disabled={busy} onPress={() => pickPhoto(false)} />
                      <Action label="Take photo" disabled={busy} onPress={() => pickPhoto(true)} />
                    </View>
                    {photoFoods.map((food, index) => (
                      <Action key={`${food.name}-${index}`} label={`Review ${food.name} · about ${number.format(food.grams * OUNCES_PER_GRAM)} oz`}
                        disabled={busy} onPress={() => {
                          const factor = 100 / food.grams;
                          useCatalogFood({
                            id: index, name: food.name, source: "photo", calories_per_100g: food.calories * factor,
                            macros_per_100g: {
                              proteins: food.proteins * factor, carbohydrates: food.carbohydrates * factor,
                              fats: food.fats * factor,
                            },
                          }, String(Number((food.grams * OUNCES_PER_GRAM).toFixed(2))));
                        }} />
                    ))}
                  </View>
                )}
                {searched && !recents.length && !catalog.length && <Text style={styles.muted}>No results. You can enter the food below.</Text>}
                {recents.length > 0 && <Text style={styles.mealTitle}>From your diary</Text>}
                {recents.map((entry) => (
                  <Action key={entry.id} label={`Repeat ${entry.food_name}`} disabled={busy} onPress={() => repeat(entry, editor.meal)} />
                ))}
                {catalog.length > 0 && <Text style={styles.mealTitle}>Food catalog results</Text>}
                {catalog.map((food) => (
                  <Action key={food.id} disabled={busy}
                    label={`${food.name}${food.brand ? ` · ${food.brand}` : ""} · ${food.source_label ?? "USDA FoodData Central"}`}
                    onPress={() => {
                      useCatalogFood(food, "3.5");
                      setCatalog([]);
                      setRecents([]);
                      setSearched(false);
                    }} />
                ))}
              </View>
            )}
            <View style={styles.panel}>
              <Text style={styles.mealTitle}>{editor.food?.source === "photo"
                ? "Review estimated food and portion"
                : editor.food ? "USDA food and portion" : "Food details"}</Text>
              {([
                ["name", "Food name"],
                ["amount", "Portion amount"],
                ["unit", "Unit"],
                ["calories", "Calories"],
                ["protein", "Protein (g)"],
                ["carbs", "Carbohydrates (g)"],
                ["fat", "Fat (g)"],
              ] as const).map(([field, label]) => (
                <View key={field} style={styles.field}>
                  <Text style={styles.muted}>{label}</Text>
                  <TextInput accessibilityLabel={label} style={styles.input} value={editor[field]}
                    editable={!busy && !(field === "unit" && editor.food)}
                    keyboardType={field === "name" || field === "unit" ? "default" : "decimal-pad"}
                    onChangeText={(value) => field === "amount" ? changeAmount(value) : updateEditor({ [field]: value })} />
                </View>
              ))}
              {editorError ? <Text accessibilityRole="alert" style={styles.error}>{editorError}</Text> : null}
              {busy ? <ActivityIndicator /> : null}
              <View style={styles.actions}>
                {!isMobile && <Action label="Save entry" primary disabled={busy} onPress={save} />}
                {editor.entry && <Action label={editor.favorite ? "Favorited" : "Favorite"}
                  primary={editor.favorite} disabled={busy} onPress={() => updateEditor({ favorite: !editor.favorite })} />}
                {editor.entry && <Action label="Repeat entry" disabled={busy} onPress={() => repeat(editor.entry!, editor.meal)} />}
                {editor.entry && !confirmDelete && <Action label="Delete entry" disabled={busy} onPress={() => setConfirmDelete(true)} />}
                {editor.entry && confirmDelete && <>
                  <Action label="Confirm deletion" disabled={busy} onPress={() => {
                    void act(() => api.delete(`/food-entries/${editor.entry!.id}`), true);
                  }} />
                  <Action label="Keep entry" disabled={busy} onPress={() => setConfirmDelete(false)} />
                </>}
              </View>
            </View>
          </ScrollView>
          {isMobile && <View style={mobile.footer}>
            {editorError ? <Text style={styles.error}>{editorError}</Text> : null}
            <Pressable accessibilityRole="button" disabled={busy}
              style={[mobile.saveButton, busy && mobile.disabled]} onPress={save}>
              <Ionicons name="checkmark" size={21} color={colors.lime} />
              <Text style={mobile.saveLabel}>{busy ? "Working…" : "Save entry"}</Text>
            </Pressable>
          </View>}
          </KeyboardAvoidingView>
          </SafeAreaView>
          </SafeAreaProvider>
        )}
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F7F2" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 18, paddingBottom: 48, gap: 14 },
  title: { color: "#21382A", fontSize: 32, fontWeight: "800" },
  date: { color: "#21382A", flexShrink: 1, fontSize: 15, fontWeight: "700", textAlign: "center" },
  dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  panel: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#DCE5DC", borderRadius: 16, padding: 14, gap: 10 },
  totals: { backgroundColor: "#E7EFE3", borderRadius: 16, padding: 14, gap: 4 },
  mealTitle: { fontSize: 18, fontWeight: "700", color: "#21382A", flexShrink: 1 },
  muted: { color: "#526458", fontSize: 14 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  entry: { borderTopWidth: 1, borderTopColor: "#DCE5DC", paddingVertical: 10, minHeight: 44 },
  entryName: { flex: 1, gap: 3 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  buttonText: { color: "#21382A", fontSize: 14, fontWeight: "700" },
  input: { minHeight: 44, borderRadius: 9, borderColor: "#A8BAAC", borderWidth: 1, padding: 10, color: "#21382A" },
  field: { gap: 4 },
  error: { color: "#A12F26", fontWeight: "600" },
});

const mobile = StyleSheet.create({
  screen: { backgroundColor: colors.canvas },
  content: { paddingTop: 12, paddingBottom: 26, gap: 12 },
  heading: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontSize: 37, letterSpacing: -1.9, fontWeight: "800" },
  dateLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  week: {
    borderRadius: 18, borderWidth: 1, borderColor: colors.line,
    padding: 4, flexDirection: "row", gap: 2, backgroundColor: colors.surface,
  },
  day: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 52, borderRadius: 12, gap: 3 },
  activeDay: { backgroundColor: colors.forest },
  weekLabel: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  selectedLabel: { color: "#DCE8DF" },
  dayNumber: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  selectedNumber: { color: colors.lime },
  fillButton: { minWidth: 44, minHeight: 44, borderRadius: 14, backgroundColor: colors.forest, alignItems: "center", justifyContent: "center" },
  arrow: { minWidth: 44, minHeight: 44, paddingHorizontal: 11, borderRadius: 13, backgroundColor: colors.sage, alignItems: "center", justifyContent: "center" },
  deriveButton: { minWidth: 44, minHeight: 44, borderRadius: 14, backgroundColor: colors.lime, alignItems: "center", justifyContent: "center" },
  accentText: { color: colors.forest, fontSize: 13, fontWeight: "800" },
  totals: { backgroundColor: colors.forest, padding: 16, borderRadius: 21, gap: 6 },
  totalValue: { color: colors.surface, fontSize: 23, fontWeight: "800", letterSpacing: -0.5 },
  totalMeta: { color: "#D7E7DB", fontSize: 13, lineHeight: 19 },
  nutrients: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, alignSelf: "flex-start" },
  nutrientsLabel: { color: colors.lime, fontSize: 13, fontWeight: "700" },
  editor: { flex: 1 },
  search: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 51,
    backgroundColor: colors.canvas, borderRadius: 13, paddingLeft: 12,
  },
  searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontSize: 16 },
  searchSubmit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  footer: {
    backgroundColor: colors.surface, borderTopColor: colors.line, borderTopWidth: 1,
    paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8, gap: 7,
  },
  saveButton: {
    minHeight: 49, backgroundColor: colors.forest, borderRadius: 15, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8,
  },
  saveLabel: { color: colors.lime, fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.55 },
});
