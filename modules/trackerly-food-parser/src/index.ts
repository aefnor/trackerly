import { requireOptionalNativeModule } from "expo-modules-core";

export type ParsedMeal = {
  foodName: string;
  portionAmount: string;
  portionUnit: string;
  category: "Food" | "Drink";
};

type TrackerlyFoodParserModule = {
  isAvailable(): Promise<boolean>;
  parseMeal(sentence: string): Promise<ParsedMeal>;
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
  return {
    foodName,
    portionAmount: result.portionAmount?.trim().slice(0, 40) || "1",
    portionUnit: result.portionUnit?.trim().slice(0, 40) || "serving",
    category: result.category === "Drink" ? "Drink" : "Food",
  };
}
