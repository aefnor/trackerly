import { requireOptionalNativeModule } from "expo-modules-core";

export type ParsedMeal = {
  foodName: string;
  portionAmount: string;
  portionUnit: string;
  category: "Food" | "Drink";
  nutritionEstimate: {
    calories: number;
    carbohydrates: number;
    proteins: number;
    fats: number;
    fiber_g: number;
    sugar_g: number;
    saturated_fat_g: number;
    trans_fat_g: number;
    cholesterol_mg: number;
    sodium_mg: number;
    calcium_mg: number;
    iron_mg: number;
    potassium_mg: number;
    vitamin_c_mg: number;
  };
};

type TrackerlyFoodParserModule = {
  isAvailable(): Promise<boolean>;
  parseMeal(sentence: string): Promise<{
    foodName: string;
    portionAmount: string;
    portionUnit: string;
    category: "Food" | "Drink";
    calories: number;
    carbohydrates: number;
    proteins: number;
    fats: number;
    fiber_g: number;
    sugar_g: number;
    saturated_fat_g: number;
    trans_fat_g: number;
    cholesterol_mg: number;
    sodium_mg: number;
    calcium_mg: number;
    iron_mg: number;
    potassium_mg: number;
    vitamin_c_mg: number;
  }>;
};

const nativeModule = requireOptionalNativeModule<TrackerlyFoodParserModule>(
  "TrackerlyFoodParser",
);

export async function isAppleModelAvailable() {
  if (!nativeModule) return false;
  try {
    return await nativeModule.isAvailable();
  } catch {
    return false;
  }
}

export async function parseMealOnDevice(sentence: string): Promise<ParsedMeal | null> {
  if (!nativeModule) return null;
  const result = await nativeModule.parseMeal(sentence);
  const foodName = result.foodName?.trim().slice(0, 200);
  if (!foodName) return null;
  const numeric = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
  return {
    foodName,
    portionAmount: result.portionAmount?.trim().slice(0, 40) || "1",
    portionUnit: result.portionUnit?.trim().slice(0, 40) || "serving",
    category: result.category === "Drink" ? "Drink" : "Food",
    nutritionEstimate: {
      calories: numeric(result.calories),
      carbohydrates: numeric(result.carbohydrates),
      proteins: numeric(result.proteins),
      fats: numeric(result.fats),
      fiber_g: numeric(result.fiber_g),
      sugar_g: numeric(result.sugar_g),
      saturated_fat_g: numeric(result.saturated_fat_g),
      trans_fat_g: numeric(result.trans_fat_g),
      cholesterol_mg: numeric(result.cholesterol_mg),
      sodium_mg: numeric(result.sodium_mg),
      calcium_mg: numeric(result.calcium_mg),
      iron_mg: numeric(result.iron_mg),
      potassium_mg: numeric(result.potassium_mg),
      vitamin_c_mg: numeric(result.vitamin_c_mg),
    },
  };
}
