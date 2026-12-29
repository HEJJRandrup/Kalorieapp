import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVision } from '../server/vision.js';

const image = 'data:image/jpeg;base64,AAAA';

function fakeFetch(content, status = 200) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status });
  };
  return { impl, calls };
}

test('sends the image to OpenAI and computes nutrition totals', async () => {
  const { impl, calls } = fakeFetch({
    isFood: true,
    mealName: 'Kylling med ris',
    ingredients: [
      { name: 'Kylling', grams: 200, kcalPer100g: 165, proteinPer100g: 31, carbsPer100g: 0, fatPer100g: 3.6 },
      { name: 'Ris', grams: 100, kcalPer100g: 130, proteinPer100g: 2.7, carbsPer100g: 28, fatPer100g: 0.3 },
    ],
  });
  const vision = createVision({ env: { OPENAI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  const result = await vision.analyze(image);

  assert.equal(calls[0].init.headers.Authorization, 'Bearer test-placeholder');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.messages[1].content[1].image_url.url, image);
  assert.equal(result.mealName, 'Kylling med ris');
  assert.equal(result.ingredients.length, 2);
  assert.deepEqual(result.totals, { kcal: 460, protein: 64.7, carbs: 28, fat: 7.5 });
});

test('reports photos without food', async () => {
  const { impl } = fakeFetch({ isFood: false, mealName: '', ingredients: [] });
  const vision = createVision({ env: { OPENAI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'no_food' });
});

test('maps rejected keys to an auth error', async () => {
  const { impl } = fakeFetch({}, 401);
  const vision = createVision({ env: { OPENAI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'vision_auth' });
});
