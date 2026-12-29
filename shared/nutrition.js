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

export const MAX_MAENGDE_LABEL = 120;

/** Best-effort grams/ml from a Danish portion label when explicit weight or volume is given. */
export function parseMaengdeToGrams(maengde) {
  const s = String(maengde ?? '').toLowerCase();
  const inParens = /\(\s*ca\.?\s*(\d+(?:[.,]\d+)?)\s*(g|ml)\s*\)/.exec(s);
  if (inParens) return parseDecimal(inParens[1]);

  const gramsMatch = /(\d+(?:[.,]\d+)?)\s*g(?:ram(?:mer)?)?\b/.exec(s);
  if (gramsMatch) return parseDecimal(gramsMatch[1]);

  const kgMatch = /(\d+(?:[.,]\d+)?)\s*kg\b/.exec(s);
  if (kgMatch) return parseDecimal(kgMatch[1]) * 1000;

  const literMatch = /(\d+(?:[.,]\d+)?)\s*(?:l|liter)\b/.exec(s);
  if (literMatch) return parseDecimal(literMatch[1]) * 1000;

  const dlMatch = /(\d+(?:[.,]\d+)?)\s*dl\b/.exec(s);
  if (dlMatch) return parseDecimal(dlMatch[1]) * 100;

  const clMatch = /(\d+(?:[.,]\d+)?)\s*cl\b/.exec(s);
  if (clMatch) return parseDecimal(clMatch[1]) * 10;

  const mlMatch = /(\d+(?:[.,]\d+)?)\s*ml\b/.exec(s);
  if (mlMatch) return parseDecimal(mlMatch[1]);

  return NaN;
}

/** Minimum grams so reported portion totals fit within per-100 g nutrient limits. */
export function minGramsForPortion({ kcal = 0, protein = 0, carbs = 0, fat = 0 }) {
  const parts = [];
  if (kcal > 0) parts.push((kcal * 100) / NUTRIENT_LIMITS.kcal);
  if (protein > 0) parts.push((protein * 100) / NUTRIENT_LIMITS.protein);
  if (carbs > 0) parts.push((carbs * 100) / NUTRIENT_LIMITS.carbs);
  if (fat > 0) parts.push((fat * 100) / NUTRIENT_LIMITS.fat);
  return parts.length ? Math.max(...parts) : 0;
}
