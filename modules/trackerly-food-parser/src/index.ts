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
    },
  };
}
