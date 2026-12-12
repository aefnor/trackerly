export const OUNCES_PER_GRAM = 1 / 28.349523125;
export const POUNDS_PER_KILOGRAM = 2.2046226218;
export const MILLILITERS_PER_FLUID_OUNCE = 29.5735295625;

export function toUsPortion(amount: string | number, unit: string | undefined | null) {
  let value = Number(amount);
  let effectiveUnit = unit ?? "";
  if (!Number.isFinite(value) && !effectiveUnit) {
    const match = String(amount).trim().match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
    if (match) {
      value = Number(match[1]);
      effectiveUnit = match[2];
    }
  }
  const normalized = effectiveUnit.trim().toLowerCase();
  if (!Number.isFinite(value)) return { amount: String(amount), unit: effectiveUnit };
  if (["g", "gram", "grams"].includes(normalized)) {
    return { amount: String(Number((value * OUNCES_PER_GRAM).toFixed(2))), unit: "oz" };
  }
  if (["kg", "kilogram", "kilograms"].includes(normalized)) {
    return { amount: String(Number((value * POUNDS_PER_KILOGRAM).toFixed(1))), unit: "lb" };
  }
  if (["ml", "milliliter", "milliliters", "millilitre", "millilitres"].includes(normalized)) {
    return { amount: String(Number((value / MILLILITERS_PER_FLUID_OUNCE).toFixed(1))), unit: "fl oz" };
  }
  return { amount: String(amount), unit: effectiveUnit };
}

export function millilitersToFluidOunces(milliliters: number) {
  return milliliters / MILLILITERS_PER_FLUID_OUNCE;
}
