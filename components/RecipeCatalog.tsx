import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";

type RecipeCard = {
  slug: string;
  name: string;
  description?: string;
  category?: string;
  calories?: number;
  rating?: { value?: number; count?: number };
  recipe_url?: string;
};

type CatalogResponse = {
  results?: RecipeCard[];
  source?: string;
  canonical_url?: string;
  search_note?: string | null;
};
type NutritionRow = { key?: string; amount?: number };
type RecipeDetails = {
  name: string;
  ingredients?: { text?: string }[];
  directions?: string;
  yield?: string;
  recipe_url?: string;
  source?: string;
  nutrition?: NutritionRow[];
};

function amount(rows: NutritionRow[] | undefined, key: string) {
  const value = rows?.find((row) => row.key === key)?.amount;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export default function RecipeCatalog({ onSaved }: { onSaved: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RecipeCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function search() {
    setLoading(true);
    setError("");
    setStatus("");
    try {
      const response = await api.get<CatalogResponse>("/recipe-catalog/", {
        params: { q: query.trim() || undefined, limit: 12 },
      });
      setResults(response.data.results ?? []);
      if (response.data.search_note) setStatus(response.data.search_note);
      else if (!response.data.results?.length) setStatus("No recipes matched that search.");
    } catch (failure) {
      setError(requestMessage(failure, "The recipe catalog could not be reached. Try again shortly."));
    } finally {
      setLoading(false);
    }
  }

  async function saveRecipe(recipe: RecipeCard) {
    setSaving(recipe.slug);
    setError("");
    setStatus("");
    try {
      const { data } = await api.get<RecipeDetails>(`/recipe-catalog/${recipe.slug}`);
      const servingsMatch = data.yield?.match(/(\d+(?:\.\d+)?)/);
      const servings = Math.min(100, Math.max(1, Number(servingsMatch?.[1] ?? 1)));
      const sourceUrl = data.recipe_url ?? `https://myplate.food/recipes/${recipe.slug}`;
      await api.post("/saved-meals/custom/", {
        name: data.name,
        servings,
        calories_per_serving: amount(data.nutrition, "total_calories") ?? recipe.calories ?? null,
        proteins_per_serving: amount(data.nutrition, "protein"),
        carbohydrates_per_serving: amount(data.nutrition, "carbohydrates"),
        fats_per_serving: amount(data.nutrition, "total_fat"),
        ingredients: (data.ingredients ?? []).map((item) => item.text ?? "").filter(Boolean),
        instructions: data.directions ?? "",
        source_url: sourceUrl,
        source_label: data.source ?? "USDA MyPlate Kitchen recipe via MyPlate.food",
      });
      setStatus(`${data.name} added to My Meals.`);
      onSaved();
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t save that recipe."));
    } finally {
      setSaving("");
    }
  }

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>Discover recipes</Text>
      <Text style={styles.muted}>Search the USDA MyPlate Kitchen archive. Recipes open from the live catalog and are attributed to their source.</Text>
      <DiaryField label="Search recipes" value={query} onChangeText={setQuery}
        editable={!loading && !saving} returnKeyType="search" onSubmitEditing={() => void search()} />
      <DiaryButton label={loading ? "Searching…" : "Search recipes"} primary disabled={loading || !!saving} onPress={() => void search()} />
      {status ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{status}</Text> : null}
      {loading ? <ActivityIndicator /> : results.map((recipe) => (
        <View key={recipe.slug} style={styles.panel}>
          <Text style={styles.heading}>{recipe.name}</Text>
          <Text style={styles.muted}>{recipe.category ?? "Recipe"}{recipe.calories != null ? ` · ${Math.round(recipe.calories)} Calories per serving` : ""}{recipe.rating?.value != null ? ` · ★ ${recipe.rating.value.toFixed(1)}` : ""}</Text>
          {recipe.description ? <Text style={styles.muted}>{recipe.description}</Text> : null}
          <DiaryButton label={saving === recipe.slug ? "Saving…" : `Add ${recipe.name} to My Meals`}
            disabled={!!saving} onPress={() => void saveRecipe(recipe)} />
          {recipe.recipe_url ? <Text style={styles.muted}>Source: {recipe.recipe_url}</Text> : null}
        </View>
      ))}
      <Text style={styles.muted}>Check ingredients, allergens, and serving sizes yourself before using a recipe. Catalog suggestions are general food ideas, not medical advice.</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}
