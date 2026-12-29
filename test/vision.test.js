import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_VISION_MODEL, createVision } from '../server/vision.js';

const image = 'data:image/jpeg;base64,AAAA';

function fakeFetch(content, status = 200) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(content) }] } }],
      }),
      { status },
    );
  };
  return { impl, calls };
}

test('sends the image to Gemini and computes nutrition totals', async () => {
  const { impl, calls } = fakeFetch({
    isFood: true,
    ingredients: [
      { name: 'Kylling', grams: 200, kcalPer100g: 165, proteinPer100g: 31, carbsPer100g: 0, fatPer100g: 3.6 },
      { name: 'Ris', grams: 100, kcalPer100g: 130, proteinPer100g: 2.7, carbsPer100g: 28, fatPer100g: 0.3 },
    ],
  });
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  const result = await vision.analyze(image);

  assert.ok(calls[0].url.includes(DEFAULT_VISION_MODEL));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-placeholder');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
  assert.equal(sent.contents[0].parts[1].inlineData.data, 'AAAA');
  assert.equal(sent.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(sent.generationConfig.responseJsonSchema.required, ['isFood', 'ingredients']);
  assert.equal(result.ingredients.length, 2);
  assert.ok(!('mealName' in result));
  assert.deepEqual(result.totals, { kcal: 460, protein: 64.7, carbs: 28, fat: 7.5 });
});

test('uses GEMINI_MODEL when set', async () => {
  const { impl, calls } = fakeFetch({
    isFood: true,
    ingredients: [
      { name: 'Æg', grams: 50, kcalPer100g: 155, proteinPer100g: 13, carbsPer100g: 1.1, fatPer100g: 11 },
    ],
  });
  const vision = createVision({
    env: { GEMINI_API_KEY: 'test-placeholder', GEMINI_MODEL: 'gemini-custom' },
    fetchImpl: impl,
  });
  await vision.analyze(image);
  assert.ok(calls[0].url.includes('gemini-custom'));
});

test('reports photos without food', async () => {
  const { impl } = fakeFetch({ isFood: false, ingredients: [] });
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'no_food' });
});

test('maps rejected keys to an auth error', async () => {
  const { impl } = fakeFetch({}, 401);
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'vision_auth' });
});

test('ignores thought parts when collecting JSON', async () => {
  const payload = {
    isFood: true,
    ingredients: [
      { name: 'Brød', grams: 80, kcalPer100g: 250, proteinPer100g: 9, carbsPer100g: 48, fatPer100g: 2 },
    ],
  };
  const impl = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, text: '{"partial":' },
                { text: JSON.stringify(payload) },
              ],
            },
          },
        ],
      }),
      { status: 200 },
    );
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  const result = await vision.analyze(image);
  assert.equal(result.ingredients[0].name, 'Brød');
});

test('maps HTTP 400 API_KEY_INVALID to an auth error', async () => {
  const impl = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 400,
          message: 'API key not valid. Please pass a valid API key.',
          status: 'INVALID_ARGUMENT',
          details: [{ reason: 'API_KEY_INVALID' }],
        },
      }),
      { status: 400 },
    );
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'vision_auth' });
});

test('maps HTTP 404 to a model-unavailable error', async () => {
  const impl = async () =>
    new Response(JSON.stringify({ error: { code: 404, message: 'Model not found', status: 'NOT_FOUND' } }), {
      status: 404,
    });
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'vision_model_unavailable' });
});