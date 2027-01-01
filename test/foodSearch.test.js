import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  brandLabel,
  createFoodSearch,
  danishProductName,
  mapProduct,
  rankSuggestions,
} from '../server/foodSearch.js';

const leverpostej = {
  product_name_da: 'Grovhakket leverpostej',
  product_name: 'Grovhakket leverpostej',
  brands: 'Stryhns',
  lang: 'da',
  countries_tags: ['en:denmark'],
  nutriments: {
    'energy-kcal_100g': 239,
    proteins_100g: 13,
    carbohydrates_100g: 5.4,
    fat_100g: 18,
  },
};

test('maps Danish names, brands and nutrition per 100 g', () => {
  assert.equal(brandLabel(['xx:rema-1000']), 'Rema 1000');
  assert.equal(danishProductName({ product_name: 'Leverpostej', brands: ['xx:Stryhns'] }), 'Leverpostej (Stryhns)');
  const mapped = mapProduct(leverpostej);
  assert.equal(mapped.name, 'Grovhakket leverpostej (Stryhns)');
  assert.equal(mapped.kcalPer100g, 239);
  assert.equal(mapped.proteinPer100g, 13);
  assert.equal(mapped.carbsPer100g, 5.4);
  assert.equal(mapped.fatPer100g, 18);
});

test('converts kilojoule when kcal is missing and skips incomplete products', () => {
  const mapped = mapProduct({
    product_name: 'Kakaomælk',
    nutriments: { 'energy-kj_100g': 322, proteins_100g: 3.7, carbohydrates_100g: 10, fat_100g: 1.5 },
  });
  assert.equal(mapped.kcalPer100g, 77);
  assert.equal(mapProduct({ product_name: 'Ukendt', nutriments: { proteins_100g: 1 } }), null);
});

test('ranks Danish products first and drops duplicates', () => {
  const ranked = rankSuggestions(
    [
      { ...leverpostej, countries_tags: ['en:france'], product_name_da: '', product_name: 'Pâté', lang: 'fr' },
      leverpostej,
      leverpostej,
    ],
    'leverpostej',
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].name, 'Grovhakket leverpostej (Stryhns)');
});

test('searches Search-a-licious and falls back to the Danish CGI search', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).includes('search.openfoodfacts.org')) {
      return {
        ok: false,
        status: 503,
        headers: { get: () => 'text/html' },
        json: async () => ({}),
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ products: [leverpostej] }),
    };
  };
  const search = createFoodSearch({ fetchImpl, now: () => 1 });
  const suggestions = await search.search('leverpostej');
  assert.equal(suggestions[0].name, 'Grovhakket leverpostej (Stryhns)');
  assert.equal(suggestions[0].kcalPer100g, 239);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /dk\.openfoodfacts\.org/);
  const cached = await search.search('Leverpostej');
  assert.equal(cached[0].name, suggestions[0].name);
  assert.equal(calls.length, 2);
});

test('treats an empty Search-a-licious result as no suggestions', async () => {
  const calls = [];
  const search = createFoodSearch({
    fetchImpl: async (url) => {
      calls.push(String(url));
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ hits: [] }),
      };
    },
  });
  assert.deepEqual(await search.search('xyzzyikkeenvare'), []);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /search\.openfoodfacts\.org/);
});

test('returns no suggestions for short queries', async () => {
  const search = createFoodSearch({
    fetchImpl: async () => {
      throw new Error('should not fetch');
    },
  });
  assert.deepEqual(await search.search('ka'), []);
});
