import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coerceMealType, defaultMealType, isMealType, MEAL_TYPES } from '../shared/mealTypes.js';

test('lists the four Danish meal types', () => {
  assert.deepEqual(MEAL_TYPES, ['Morgenmad', 'Frokost', 'Aftensmad', 'Mellemmåltid']);
});

test('picks default by time of day', () => {
  assert.equal(defaultMealType(new Date(2026, 0, 1, 8)), 'Morgenmad');
  assert.equal(defaultMealType(new Date(2026, 0, 1, 12)), 'Frokost');
  assert.equal(defaultMealType(new Date(2026, 0, 1, 16)), 'Mellemmåltid');
  assert.equal(defaultMealType(new Date(2026, 0, 1, 19)), 'Aftensmad');
  assert.equal(defaultMealType(new Date(2026, 0, 1, 22)), 'Mellemmåltid');
});

test('coerces vision labels to a meal type', () => {
  assert.equal(coerceMealType('Morgenmad'), 'Morgenmad');
  assert.equal(coerceMealType('Snack'), 'Mellemmåltid');
  assert.equal(coerceMealType('Kylling med ris', 'Frokost'), 'Frokost');
  assert.ok(isMealType('Aftensmad'));
  assert.ok(!isMealType('Snack'));
});