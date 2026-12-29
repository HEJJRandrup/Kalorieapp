import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMaengdeToGrams } from '../shared/nutrition.js';

test('parseMaengdeToGrams reads common Danish portion strings', () => {
  assert.equal(parseMaengdeToGrams('500g'), 500);
  assert.equal(parseMaengdeToGrams('2 stk (ca. 240g)'), 240);
  assert.equal(parseMaengdeToGrams('1 liter'), 1000);
  assert.equal(parseMaengdeToGrams('1,5 dl'), 150);
});