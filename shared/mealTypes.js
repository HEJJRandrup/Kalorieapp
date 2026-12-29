/** @typedef {'Morgenmad' | 'Frokost' | 'Aftensmad' | 'Mellemmåltid'} MealType */

export const MEAL_TYPES = /** @type {const} */ (['Morgenmad', 'Frokost', 'Aftensmad', 'Mellemmåltid']);

/** @param {string} name */
export function isMealType(name) {
  return MEAL_TYPES.includes(/** @type {MealType} */ (name));
}

/** @param {Date} [now] */
export function defaultMealType(now = new Date()) {
  const hour = now.getHours();
  if (hour < 10) return 'Morgenmad';
  if (hour < 14) return 'Frokost';
  if (hour < 17) return 'Mellemmåltid';
  if (hour < 21) return 'Aftensmad';
  return 'Mellemmåltid';
}

/** @param {unknown} name @param {MealType} [fallback] */
export function coerceMealType(name, fallback = defaultMealType()) {
  if (isMealType(name)) return name;
  const lower = typeof name === 'string' ? name.toLocaleLowerCase('da') : '';
  if (lower.includes('morgen')) return 'Morgenmad';
  if (lower.includes('frokost')) return 'Frokost';
  if (lower.includes('aften') || lower.includes('middag')) return 'Aftensmad';
  if (lower.includes('mellem') || lower.includes('snack')) return 'Mellemmåltid';
  return fallback;
}