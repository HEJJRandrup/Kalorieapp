import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minGramsForPortion, parseMaengdeToGrams } from '../shared/nutrition.js';

test('parseMaengdeToGrams reads common Danish portion strings', () => {
  assert.equal(parseMaengdeToGrams('500g'), 500);
  assert.equal(parseMaengdeToGrams('2 stk (ca. 240g)'), 240);
  assert.equal(parseMaengdeToGrams('1 liter'), 1000);
  assert.equal(parseMaengdeToGrams('1,5 dl'), 150);
  assert.equal(parseMaengdeToGrams('250 ml'), 250);
  assert.equal(parseMaengdeToGrams('2 cl'), 20);
});

test('parseMaengdeToGrams ignores bare counts without weight or volume', () => {
  assert.ok(!Number.isFinite(parseMaengdeToGrams('2 skiver')));
  assert.ok(!Number.isFinite(parseMaengdeToGrams('1 portion')));
});

test('minGramsForPortion fits reported totals into per-100 g limits', () => {
  assert.ok(minGramsForPortion({ kcal: 200, protein: 0, carbs: 0, fat: 0 }) >= 200 * 100 / 950);
});