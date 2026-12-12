export const mealSlots = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snack", label: "Snacks" },
] as const;

export type Meal = (typeof mealSlots)[number]["id"];

export function suggestedMeal(date: Date): Meal {
  const hour = date.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  return hour < 17 || hour >= 21 ? "snack" : "dinner";
}

export type DiaryEntry = {
  id: number;
  food_name: string;
  meal?: Meal | null;
  date: string;
  calories?: number | null;
  barcode_scanner?: string | null;
  favorite?: boolean;
  portion_size?: { amount?: string | number; unit?: string } | null;
  macronutrients?: {
    carbohydrates?: number;
    proteins?: number;
    fats?: number;
  } | null;
  micronutrients?: Record<string, number | string> | null;
};

export type Goals = {
  calories: number | null;
  proteins: number | null;
  carbohydrates: number | null;
  fats: number | null;
};

export function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && localDateKey(date) === value ? date : null;
}

export function dayBounds(date: Date) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start_date: start.toISOString(), end_date: end.toISOString() };
}
