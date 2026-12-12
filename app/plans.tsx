import { useCallback, useState } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { ActivityIndicator, Platform, ScrollView, Text, View } from "react-native";
import api from "@/axios/api";
import MainPageButton from "@/components/MainPageButton";
import CustomMealForm from "@/components/CustomMealForm";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";
import MobileSections from "@/components/MobileSections";
import RecipeCatalog from "@/components/RecipeCatalog";
import { dateFromKey, localDateKey, mealSlots, type DiaryEntry, type Meal } from "@/types/diary";

type SavedMeal = {
  id: number;
  name: string;
  items: Omit<DiaryEntry, "id" | "date">[];
  servings: number;
  instructions?: string;
  source_url?: string | null;
  source_label?: string | null;
};
type PlannedMeal = SavedMeal & { day: string; meal: Meal; logged: boolean };
type TemplateItem = { day_offset: number; meal: Meal; saved_meal_id: number; servings: number };
type SavedPlanTemplate = { id: number; name: string; items: TemplateItem[] };
const views = [
  { id: "week", label: "This week" },
  { id: "saved", label: "My meals" },
  { id: "grocery", label: "Groceries" },
] as const;

function nextWeek(start: string) {
  const end = dateFromKey(start)!;
  end.setDate(end.getDate() + 6);
  return localDateKey(end);
}

export default function PlansScreen() {
  const navigation = useNavigation<any>();
  const [view, setView] = useState<(typeof views)[number]["id"]>("week");
  const isWeb = Platform.OS === "web";
  const [start, setStart] = useState(() => localDateKey(new Date()));
  const [chosenDate, setChosenDate] = useState(start);
  const [mealSlot, setMealSlot] = useState<Meal>("dinner");
  const [servings, setServings] = useState("1");
  const [saved, setSaved] = useState<SavedMeal[]>([]);
  const [templates, setTemplates] = useState<SavedPlanTemplate[]>([]);
  const [planned, setPlanned] = useState<PlannedMeal[]>([]);
  const [checks, setChecks] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const [deleteKey, setDeleteKey] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateItems, setTemplateItems] = useState<TemplateItem[]>([]);
  const [templateMealId, setTemplateMealId] = useState("");
  const [templateDayOffset, setTemplateDayOffset] = useState(0);
  const [templateSlot, setTemplateSlot] = useState<Meal>("breakfast");
  const [templateServings, setTemplateServings] = useState("1");
  const [excludeIngredients, setExcludeIngredients] = useState("");
  const end = nextWeek(start);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all([
      api.get<SavedMeal[]>("/saved-meals/", { signal: controller.signal }),
      api.get<SavedPlanTemplate[]>("/saved-plan-templates/", { signal: controller.signal }),
      api.get<PlannedMeal[]>("/meal-plans/", { params: { start, end }, signal: controller.signal }),
      api.get<string[]>("/grocery-checks/", { params: { week_start: start }, signal: controller.signal }),
    ]).then(([meals, savedPlans, plans, groceries]) => {
      setSaved(meals.data);
      setTemplates(savedPlans.data);
      setPlanned(plans.data);
      setChecks(groceries.data);
      setTemplateMealId((current) => current || String(meals.data[0]?.id ?? ""));
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load your meal plans."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [start, end, revision]));

  async function write(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await action();
      setStatus(success);
      setDeleteKey("");
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t save your changes."));
    } finally {
      setBusy(false);
    }
  }

  function changeWeek(offset: number) {
    const date = dateFromKey(start)!;
    date.setDate(date.getDate() + offset);
    const next = localDateKey(date);
    setStart(next);
    setChosenDate(next);
    setStatus("");
  }

  function schedule(id: number) {
    if (!dateFromKey(chosenDate) || chosenDate < start || chosenDate > end) {
      setError("Choose a valid date within the displayed week.");
      return;
    }
    const count = Number(servings);
    if (!Number.isFinite(count) || count <= 0 || count > 100) {
      setError("Choose a serving amount greater than zero and up to 100.");
      return;
    }
    void write(() => api.post("/meal-plans/", {
      saved_meal_id: id, day: chosenDate, meal: mealSlot, servings: count,
    }), "Meal scheduled.");
  }

  function remove(key: string, path: string) {
    if (deleteKey !== key) {
      setDeleteKey(key);
      return;
    }
    void write(() => api.delete(path), "Meal removed.");
  }

  function addTemplateItem() {
    const savedMealId = Number(templateMealId);
    const count = Number(templateServings);
    if (!saved.some((meal) => meal.id === savedMealId)) {
      setError("Choose one of your saved meals.");
      return;
    }
    if (!Number.isFinite(count) || count <= 0 || count > 100) {
      setError("Servings must be greater than zero and no more than 100.");
      return;
    }
    if (templateItems.some((item) => item.day_offset === templateDayOffset && item.meal === templateSlot)) {
      setError("That day and meal slot are already in this plan.");
      return;
    }
    setError("");
    setTemplateItems((items) => [...items, {
      day_offset: templateDayOffset, meal: templateSlot, saved_meal_id: savedMealId, servings: count,
    }]);
  }

  async function suggestWeek() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const exclusions = excludeIngredients.split(",").map((item) => item.trim()).filter(Boolean);
      const { data } = await api.post<{ scheduled: number; daily_calorie_goal: number | null; used_default_calorie_target: boolean }>(
        "/meal-plan-suggestions/", { start, days: 7, exclude_ingredients: exclusions },
      );
      setStatus(data.used_default_calorie_target
        ? `Added ${data.scheduled} suggestions. Set a calorie goal for closer matching.`
        : `Added ${data.scheduled} suggestions using your saved meals and goals.`);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t make a suggested plan."));
    } finally {
      setBusy(false);
    }
  }

  function saveTemplate() {
    if (!templateName.trim()) {
      setError("Name your meal plan first.");
      return;
    }
    if (!templateItems.length) {
      setError("Add at least one meal to your plan.");
      return;
    }
    void write(() => api.post("/saved-plan-templates/", {
      name: templateName.trim(), items: templateItems,
    }), "Meal plan saved to My Plans.");
  }

  function applyTemplate(id: number) {
    void write(() => api.post(`/saved-plan-templates/${id}/schedule`, { start }), "Meal plan added to your week.");
  }

  async function toggleGrocery(key: string) {
    setBusy(true);
    setError("");
    try {
      const checked = !checks.includes(key);
      await api.put("/grocery-checks/", { week_start: start, item_key: key, checked });
      setChecks((previous) => checked ? [...previous, key] : previous.filter((item) => item !== key));
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t update your grocery list."));
    } finally {
      setBusy(false);
    }
  }

  const grocery = new Map<string, { name: string; unit: string; quantity: number; unknown: boolean }>();
  planned.filter((plan) => !plan.logged).forEach(({ items }) => {
    items.forEach((item) => {
      const name = item.food_name.trim();
      const unit = item.portion_size?.unit?.trim() ?? "";
      const amount = Number(item.portion_size?.amount);
      const validAmount = Number.isFinite(amount) && amount > 0;
      const key = JSON.stringify([name.toLowerCase().slice(0, 300), unit.toLowerCase().slice(0, 100)]);
      const match = grocery.get(key) ?? { name, unit, quantity: 0, unknown: false };
      match.quantity += validAmount ? amount : 0;
      match.unknown ||= !validAmount;
      grocery.set(key, match);
    });
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MainPageButton />
      <Text accessibilityRole="header" style={styles.title}>Meal plans</Text>
      {!isWeb && <MobileSections value={view} options={views} onChange={setView} />}
      <View style={styles.actions}>
        <DiaryButton label="Previous week" disabled={loading || busy} onPress={() => changeWeek(-7)} />
        <DiaryButton label="Next week" disabled={loading || busy} onPress={() => changeWeek(7)} />
      </View>
      <Text style={styles.muted}>{isWeb ? `${start} to ${end}` : [start, end].map((key) =>
        dateFromKey(key)?.toLocaleDateString(undefined, { month: "short", day: "numeric" })
      ).join(" – ")}</Text>
      {loading ? <ActivityIndicator /> : (
        <>
          {(isWeb || view === "week") && <>
            <View style={styles.panel}>
              <Text accessibilityRole="header" style={styles.heading}>Build a suggested week</Text>
              <Text style={styles.muted}>Trackerly chooses from your saved meals, aims near your daily goals, and rotates meals for variety. It fills only empty meal slots.</Text>
              <DiaryField label="Ingredients to avoid (comma separated)" value={excludeIngredients}
                onChangeText={setExcludeIngredients} editable={!busy} />
              <Text style={styles.muted}>Avoidance matches known ingredient names. Always review recipes yourself for allergies and dietary needs.</Text>
              <DiaryButton label={busy ? "Making your plan…" : "Suggest and schedule this week"}
                primary disabled={busy || !saved.length} onPress={() => void suggestWeek()} />
              {!saved.length && <Text style={styles.muted}>Add meals in My Meals first so suggestions can use your own recipes.</Text>}
            </View>
            <View style={styles.panel}>
              <Text accessibilityRole="header" style={styles.heading}>My Plans</Text>
              <Text style={styles.muted}>Build a reusable plan from your saved meals, then apply it to any week.</Text>
              <DiaryField label="Plan name" value={templateName} onChangeText={setTemplateName} editable={!busy} maxLength={100} />
              {saved.length > 0 ? <>
                <Text style={styles.muted}>Meal to add</Text>
                <View style={styles.actions}>{saved.map((meal) => (
                  <DiaryButton key={meal.id} label={meal.name} selected={templateMealId === String(meal.id)}
                    primary={templateMealId === String(meal.id)} disabled={busy}
                    onPress={() => setTemplateMealId(String(meal.id))} />
                ))}</View>
                <Text style={styles.muted}>Day {templateDayOffset + 1}</Text>
                <View style={styles.actions}>{Array.from({ length: 7 }, (_, index) => (
                  <DiaryButton key={index} label={`Day ${index + 1}`} selected={templateDayOffset === index}
                    primary={templateDayOffset === index} disabled={busy}
                    onPress={() => setTemplateDayOffset(index)} />
                ))}</View>
                <View style={styles.actions}>{mealSlots.map(({ id, label }) => (
                  <DiaryButton key={id} label={label} selected={templateSlot === id}
                    primary={templateSlot === id} disabled={busy} onPress={() => setTemplateSlot(id)} />
                ))}</View>
                <DiaryField label="Servings" value={templateServings} onChangeText={setTemplateServings}
                  editable={!busy} keyboardType="decimal-pad" />
                <View style={styles.actions}>
                  <DiaryButton label="Add meal to plan" disabled={busy} onPress={addTemplateItem} />
                  <DiaryButton label="Remove last meal" disabled={busy || !templateItems.length}
                    onPress={() => setTemplateItems((items) => items.slice(0, -1))} />
                </View>
                {templateItems.map((item, index) => (
                  <Text key={`${item.day_offset}-${item.meal}-${index}`} style={styles.muted}>
                    Day {item.day_offset + 1} · {mealSlots.find(({ id }) => id === item.meal)?.label} · {saved.find(({ id }) => id === item.saved_meal_id)?.name} · {item.servings} servings
                  </Text>
                ))}
                <DiaryButton label="Save plan" primary disabled={busy || !templateItems.length}
                  onPress={saveTemplate} />
              </> : <Text style={styles.muted}>Save or create a meal to begin a plan.</Text>}
              {templates.map((template) => (
                <View key={template.id}>
                  <Text style={styles.heading}>{template.name}</Text>
                  <Text style={styles.muted}>{template.items.map((item) =>
                    `Day ${item.day_offset + 1} ${mealSlots.find(({ id }) => id === item.meal)?.label}: ${saved.find(({ id }) => id === item.saved_meal_id)?.name ?? "removed meal"}`
                  ).join(" · ")}</Text>
                  <View style={styles.actions}>
                    <DiaryButton label={`Apply ${template.name}`} disabled={busy} primary onPress={() => applyTemplate(template.id)} />
                    <DiaryButton label={deleteKey === `template-${template.id}` ? "Confirm removal" : "Remove plan"}
                      disabled={busy} onPress={() => remove(`template-${template.id}`, `/saved-plan-templates/${template.id}`)} />
                  </View>
                </View>
              ))}
            </View>
          </>}
          {(isWeb || view === "saved") && <>
            <RecipeCatalog onSaved={() => setRevision((value) => value + 1)} />
            <CustomMealForm onSaved={() => setRevision((value) => value + 1)} />
          </>}
          {(isWeb || view === "saved") && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Saved meals</Text>
            {saved.length === 0 ? (
              <>
                <Text style={styles.muted}>Meals you create, import, or save from the diary will appear here.</Text>
                <DiaryButton label="Open food diary" onPress={() => navigation.navigate("agenda")} />
              </>
            ) : (
              <>
                <DiaryField label="Schedule for (YYYY-MM-DD)" value={chosenDate} onChangeText={setChosenDate} editable={!busy} />
                <DiaryField label="Servings to schedule" value={servings} onChangeText={setServings} editable={!busy} keyboardType="decimal-pad" />
                <View style={styles.actions}>
                  {mealSlots.map(({ id, label }) => (
                    <DiaryButton key={id} label={label} primary={id === mealSlot} disabled={busy} onPress={() => setMealSlot(id)} />
                  ))}
                </View>
                {saved.map(({ id, name, items, servings: yieldCount, instructions, source_url, source_label }) => (
                  <View key={id}>
                    <Text style={styles.heading}>{name}</Text>
                    <Text style={styles.muted}>{yieldCount} {yieldCount === 1 ? "serving" : "servings"} · {items.map((item) => item.food_name).join(", ")}</Text>
                    {instructions ? <Text style={styles.muted}>{instructions}</Text> : null}
                    {source_label ? <Text style={styles.muted}>Source: {source_label}</Text> : null}
                    {source_url ? <Text style={styles.muted}>{source_url}</Text> : null}
                    <View style={styles.actions}>
                      <DiaryButton label={`Schedule ${name}`} disabled={busy} primary onPress={() => schedule(id)} />
                      <DiaryButton label={deleteKey === `saved-${id}` ? "Confirm removal" : `Remove ${name}`}
                        disabled={busy} onPress={() => remove(`saved-${id}`, `/saved-meals/${id}`)} />
                    </View>
                  </View>
                ))}
              </>
            )}
          </View>}
          {(isWeb || view === "week") && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>This plan</Text>
            {!planned.length && <Text style={styles.muted}>No meals scheduled for this week.</Text>}
            {!isWeb && <DiaryButton label="Schedule a saved meal" primary onPress={() => setView("saved")} />}
            {planned.map((item) => (
              <View key={item.id}>
                <Text style={styles.heading}>{item.name}</Text>
                <Text style={styles.muted}>{item.day} · {mealSlots.find(({ id }) => id === item.meal)?.label} · {item.servings} {item.servings === 1 ? "serving" : "servings"}</Text>
                <View style={styles.actions}>
                  <DiaryButton label={item.logged ? "Logged to diary" : `Log ${item.name}`}
                    disabled={busy || item.logged} onPress={() => void write(
                      () => api.post(`/meal-plans/${item.id}/log`, undefined, {
                        params: { date: dateFromKey(item.day)!.toISOString() },
                      }), "Meal added to your diary.",
                    )} />
                  <DiaryButton label={deleteKey === `plan-${item.id}` ? "Confirm removal" : "Remove from plan"}
                    disabled={busy} onPress={() => remove(`plan-${item.id}`, `/meal-plans/${item.id}`)} />
                </View>
              </View>
            ))}
          </View>}
          {(isWeb || view === "grocery") && <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>Grocery list</Text>
            {grocery.size === 0 && <Text style={styles.muted}>Upcoming meals will appear here.</Text>}
            {Array.from(grocery.entries()).map(([key, item]) => (
              <View key={key} style={styles.actions}>
                <Text style={styles.muted}>
                  {item.name}{item.quantity ? ` · ${Number(item.quantity.toFixed(2))} ${item.unit || "serving(s)"}` : ""}
                  {item.unknown ? " · Check portion" : ""}
                </Text>
                <DiaryButton label={checks.includes(key) ? "Purchased · undo" : "Mark purchased"}
                  disabled={busy} onPress={() => void toggleGrocery(key)} />
              </View>
            ))}
          </View>}
        </>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {status ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{status}</Text> : null}
    </ScrollView>
  );
}
