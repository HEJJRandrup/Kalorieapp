export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'];

export const NUTRIENT_LIMITS = {
  kcal: 950,
  protein: 100,
  carbs: 100,
  fat: 100,
};

export const MAX_GRAMS = 5000;
export const MIN_GOAL = 500;
export const MAX_GOAL = 10000;

export function round1(value) {
  return Math.round(value * 10) / 10;
}

export function itemNutrition(item) {
  const factor = (Number(item.grams) || 0) / 100;
  return {
    kcal: item.kcalPer100g * factor,
    protein: item.proteinPer100g * factor,
    carbs: item.carbsPer100g * factor,
    fat: item.fatPer100g * factor,
  };
}

export function sumNutrition(items) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const item of items) {
    const n = itemNutrition(item);
    for (const key of NUTRIENTS) total[key] += n[key];
  }
  return total;
}

export function parseDecimal(value) {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').trim().replace(',', '.');
  if (text === '') return NaN;
  return Number(text);
}
