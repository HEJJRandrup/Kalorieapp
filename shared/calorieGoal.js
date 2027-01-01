export const ACTIVITY_FACTOR = 1.375;
export const KCAL_PER_KG = 7700;
export const KCAL_PER_KG_PER_WEEK = KCAL_PER_KG / 7;
export const CALCULATED_GOAL_FLOOR = 1200;

export const SEXES = ['male', 'female'];

export function isSex(value) {
  return SEXES.includes(value);
}

/** Mifflin-St Jeor basal metabolic rate in kcal. */
export function mifflinStJeorBmr({ sex, weightKg, heightCm, ageYears }) {
  if (!isSex(sex)) throw new Error('Køn skal være mand eller kvinde.');
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return sex === 'male' ? base + 5 : base - 161;
}

/**
 * Daily calorie goal from Mifflin-St Jeor, light activity (1.375),
 * minus 7700/7 kcal per kg of weekly weight loss, floored at 1200 kcal.
 */
export function calculateDailyGoal({ sex, weightKg, heightCm, ageYears, weeklyLossKg }) {
  const bmr = mifflinStJeorBmr({ sex, weightKg, heightCm, ageYears });
  const tdee = bmr * ACTIVITY_FACTOR;
  const deficit = weeklyLossKg * KCAL_PER_KG_PER_WEEK;
  const rawGoal = Math.round(tdee - deficit);
  const floored = rawGoal < CALCULATED_GOAL_FLOOR;
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    deficit: Math.round(deficit),
    rawGoal,
    goal: floored ? CALCULATED_GOAL_FLOOR : rawGoal,
    floored,
  };
}
