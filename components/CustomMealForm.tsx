import { useState } from "react";
import { Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";

function optionalNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

export default function CustomMealForm({ onSaved }: { onSaved: () => void }) {
  const [name, setName] = useState("");
  const [servings, setServings] = useState("1");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function save() {
    setError("");
    setStatus("");
    const yieldCount = Number(servings);
    const values = [calories, protein, carbs, fat].map(optionalNumber);
    if (!name.trim()) return setError("Add a meal name first.");
    if (!Number.isFinite(yieldCount) || yieldCount < 1 || yieldCount > 100) {
      return setError("Servings must be between 1 and 100.");
    }
    if (values.some((value) => Number.isNaN(value))) {
      return setError("Nutrition values must be zero or greater.");
    }

    setBusy(true);
    try {
      await api.post("/saved-meals/custom/", {
        name: name.trim(),
        servings: yieldCount,
        calories_per_serving: values[0],
        proteins_per_serving: values[1],
        carbohydrates_per_serving: values[2],
        fats_per_serving: values[3],
        ingredients: ingredients.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
        instructions: instructions.trim() || null,
      });
      setName("");
      setServings("1");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");
      setIngredients("");
      setInstructions("");
      setStatus("Custom meal saved to My Meals.");
      onSaved();
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t save your meal."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>Create a custom meal</Text>
      <Text style={styles.muted}>Add your own recipe and per-serving nutrition. It stays private to your account.</Text>
      <DiaryField label="Meal name" value={name} onChangeText={setName} editable={!busy} maxLength={100} />
      <DiaryField label="Recipe yield (servings)" value={servings} onChangeText={setServings} editable={!busy} keyboardType="decimal-pad" />
      <DiaryField label="Calories per serving (optional)" value={calories} onChangeText={setCalories} editable={!busy} keyboardType="decimal-pad" />
      <DiaryField label="Protein grams per serving (optional)" value={protein} onChangeText={setProtein} editable={!busy} keyboardType="decimal-pad" />
      <DiaryField label="Carbohydrate grams per serving (optional)" value={carbs} onChangeText={setCarbs} editable={!busy} keyboardType="decimal-pad" />
      <DiaryField label="Fat grams per serving (optional)" value={fat} onChangeText={setFat} editable={!busy} keyboardType="decimal-pad" />
      <DiaryField label="Ingredients (one per line)" value={ingredients} onChangeText={setIngredients} editable={!busy} multiline maxLength={4000} />
      <DiaryField label="Instructions (optional)" value={instructions} onChangeText={setInstructions} editable={!busy} multiline maxLength={4000} />
      <DiaryButton label={busy ? "Saving…" : "Save custom meal"} primary disabled={busy} onPress={() => void save()} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {status ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{status}</Text> : null}
    </View>
  );
}
