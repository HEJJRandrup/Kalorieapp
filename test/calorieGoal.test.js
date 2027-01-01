import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_FACTOR,
  CALCULATED_GOAL_FLOOR,
  KCAL_PER_KG_PER_WEEK,
  calculateDailyGoal,
  mifflinStJeorBmr,
} from '../shared/calorieGoal.js';

test('uses Mifflin-St Jeor, light activity and 1100 kcal per weekly kg', () => {
  assert.equal(ACTIVITY_FACTOR, 1.375);
  assert.equal(KCAL_PER_KG_PER_WEEK, 1100);

  const maleBmr = mifflinStJeorBmr({ sex: 'male', weightKg: 80, heightCm: 180, ageYears: 40 });
  assert.equal(maleBmr, 1730);
  const male = calculateDailyGoal({
    sex: 'male',
    weightKg: 80,
    heightCm: 180,
    ageYears: 40,
    weeklyLossKg: 0.5,
  });
  assert.equal(male.tdee, Math.round(1730 * 1.375));
  assert.equal(male.goal, Math.round(1730 * 1.375 - 550));
  assert.equal(male.floored, false);

  const femaleBmr = mifflinStJeorBmr({ sex: 'female', weightKg: 70, heightCm: 165, ageYears: 35 });
  assert.equal(femaleBmr, 10 * 70 + 6.25 * 165 - 5 * 35 - 161);
});

test('floors a calculated goal at 1200 kcal', () => {
  const result = calculateDailyGoal({
    sex: 'female',
    weightKg: 50,
    heightCm: 150,
    ageYears: 70,
    weeklyLossKg: 1,
  });
  assert.ok(result.rawGoal < CALCULATED_GOAL_FLOOR);
  assert.equal(result.goal, 1200);
  assert.equal(result.floored, true);
});
