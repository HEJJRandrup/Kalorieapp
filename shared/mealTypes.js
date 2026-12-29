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
