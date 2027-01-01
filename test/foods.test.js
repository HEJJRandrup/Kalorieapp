import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOODS, SEARCH_FOOD_LIMIT, matchingFoods, searchFoods } from '../shared/foods.js';
import { NUTRIENT_LIMITS } from '../shared/nutrition.js';

const ORIGINAL = [
  'Havregryn', 'Rugbrød', 'Franskbrød', 'Fuldkornsbrød', 'Smør', 'Ost, skæreost',
  'Æg, kogt', 'Æg, stegt', 'Skyr', 'Yoghurt, naturel', 'Letmælk', 'Havredrik',
  'Banan', 'Æble', 'Appelsin', 'Blåbær', 'Jordbær', 'Kyllingebryst, stegt',
  'Hakket oksekød, stegt', 'Svinekød, stegt', 'Frikadelle', 'Leverpostej', 'Skinke',
  'Bacon, stegt', 'Laks, stegt', 'Torsk, stegt', 'Makrel i tomat', 'Tun i vand',
  'Rejer', 'Tofu', 'Kartofler, kogte', 'Pommes frites', 'Ris, kogte', 'Pasta, kogt',
  'Nudler, kogte', 'Linser, kogte', 'Kikærter, kogte', 'Tomat', 'Agurk', 'Gulerod',
  'Broccoli', 'Salat, grøn', 'Peberfrugt', 'Løg', 'Avocado', 'Olivenolie',
  'Mayonnaise', 'Remoulade', 'Ketchup', 'Tomatsauce', 'Brun sovs', 'Hummus',
  'Peanutbutter', 'Mandler', 'Mørk chokolade', 'Mælkechokolade', 'Wienerbrød',
  'Kage', 'Is', 'Chips', 'Pizza', 'Burger', 'Honning', 'Marmelade', 'Sukker',
  'Appelsinjuice', 'Sodavand', 'Øl', 'Rødvin', 'Kaffe med mælk',
];

test('keeps the original foods and adds many common Danish items', () => {
  const names = FOODS.map((food) => food.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of ORIGINAL) assert.ok(names.includes(name), name);
  assert.ok(FOODS.length >= ORIGINAL.length + 120, `expected a much larger list, got ${FOODS.length}`);
  for (const name of ['Sigtebrød', 'Sødmælk', 'Grillpølse', 'Laks, røget', 'Spinat', 'Pære', 'Spegepølse', 'Popcorn', 'Vand', 'Lasagne', 'Havregrød']) {
    assert.ok(names.includes(name), name);
  }
});

test('foods stay within per-100 g nutrient limits and have Danish names', () => {
  for (const food of FOODS) {
    assert.ok(food.name.length > 0 && food.name.length <= 80, food.name);
    assert.ok(/[A-Za-zÆØÅæøå]/.test(food.name), food.name);
    assert.ok(food.kcalPer100g >= 0 && food.kcalPer100g <= NUTRIENT_LIMITS.kcal, food.name);
    assert.ok(food.proteinPer100g >= 0 && food.proteinPer100g <= NUTRIENT_LIMITS.protein, food.name);
    assert.ok(food.carbsPer100g >= 0 && food.carbsPer100g <= NUTRIENT_LIMITS.carbs, food.name);
    assert.ok(food.fatPer100g >= 0 && food.fatPer100g <= NUTRIENT_LIMITS.fat, food.name);
    assert.ok(food.defaultGrams > 0 && food.defaultGrams <= 500, food.name);
  }
});

test('empty search still suggests the first foods', () => {
  assert.deepEqual(
    searchFoods('').map((food) => food.name),
    FOODS.slice(0, 8).map((food) => food.name),
  );
  assert.equal(searchFoods('')[0].name, 'Havregryn');
  assert.equal(searchFoods('rugbrød')[0].name, 'Rugbrød');
});

test('search finds new foods, ignores case and folds ae/oe/aa', () => {
  assert.equal(searchFoods('sigtebrød')[0].name, 'Sigtebrød');
  assert.equal(searchFoods('SIGTEBROED')[0].name, 'Sigtebrød');
  assert.ok(searchFoods('pølse').some((food) => food.name === 'Grillpølse'));
  assert.ok(searchFoods('poelse').some((food) => food.name === 'Grillpølse'));
  assert.ok(searchFoods('aeg').some((food) => food.name === 'Æg, kogt'));
  assert.ok(searchFoods('stegt kylling').some((food) => food.name === 'Kyllingebryst, stegt'));
  assert.ok(matchingFoods('stegt').length > SEARCH_FOOD_LIMIT);
  assert.equal(searchFoods('stegt').length, SEARCH_FOOD_LIMIT);
  assert.equal(searchFoods('ost')[0].name, 'Ost, skæreost');
  assert.equal(matchingFoods('xyzukendt').length, 0);
});

test('search includes shared custom ingredients', () => {
  const catalog = [
    { name: 'Helles rugbrød', kcalPer100g: 200, proteinPer100g: 6, carbsPer100g: 36, fatPer100g: 2, defaultGrams: 100 },
    ...FOODS,
  ];
  assert.equal(matchingFoods('helles', catalog)[0].name, 'Helles rugbrød');
  assert.equal(searchFoods('rugbroed', 16, catalog).some((food) => food.name === 'Helles rugbrød'), true);
});

