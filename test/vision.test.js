import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemNutrition } from '../shared/nutrition.js';
import { DEFAULT_VISION_MODEL, VARER_SCHEMA, createVision, normalizeAnalysis } from '../server/vision.js';

const image = 'data:image/jpeg;base64,AAAA';

const sampleVarer = {
  varer: [
    {
      navn: 'Kylling',
      maengde: '200 g',
      kalorier: 330,
      naeringsstoffer: { protein: 62, kulhydrater: 0, fedt: 7.2 },
    },
    {
      navn: 'Ris',
      maengde: '100g',
      kalorier: 130,
      naeringsstoffer: { protein: 2.7, kulhydrater: 28, fedt: 0.3 },
    },
  ],
};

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
  const { impl, calls } = fakeFetch(sampleVarer);
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  const result = await vision.analyze(image);

  assert.equal(DEFAULT_VISION_MODEL, 'gemini-3.8-flash');
  assert.ok(calls[0].url.includes('gemini-3.8-flash'));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'test-placeholder');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
  assert.equal(sent.contents[0].parts[1].inlineData.data, 'AAAA');
  assert.equal(sent.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(sent.generationConfig.responseJsonSchema.required, VARER_SCHEMA.required);
  assert.equal(sent.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.equal(result.ingredients.length, 2);
  assert.equal(result.ingredients[0].maengdeLabel, '200 g');
  assert.deepEqual(result.totals, { kcal: 460, protein: 64.7, carbs: 28, fat: 7.5 });
});

test('normalizeAnalysis maps Danish varer to stored per-100g items', () => {
  const result = normalizeAnalysis({
    varer: [
      {
        navn: 'Banan',
        maengde: '1 stk (ca. 120g)',
        kalorier: 105,
        naeringsstoffer: { protein: 1.3, kulhydrater: 27, fedt: 0.4 },
      },
    ],
  });
  assert.equal(result.ingredients[0].grams, 120);
  assert.equal(result.ingredients[0].kcalPer100g, 87.5);
  assert.equal(result.ingredients[0].name, 'Banan');
});

test('normalizeAnalysis raises grams when label lacks weight but calories require it', () => {
  const result = normalizeAnalysis({
    varer: [
      {
        navn: 'Rugbrød',
        maengde: '2 skiver',
        kalorier: 180,
        naeringsstoffer: { protein: 6, kulhydrater: 32, fedt: 2 },
      },
    ],
  });
  const item = result.ingredients[0];
  assert.ok(item.grams >= 19);
  assert.ok(Math.abs(itemNutrition(item).kcal - 180) < 0.6);
});

test('normalizeAnalysis uses at least 100 g when weight cannot be parsed', () => {
  const result = normalizeAnalysis({
    varer: [
      {
        navn: 'Salat',
        maengde: '1 portion',
        kalorier: 25,
        naeringsstoffer: { protein: 2, kulhydrater: 3, fedt: 0.5 },
      },
    ],
  });
  assert.equal(result.ingredients[0].grams, 100);
});

test('uses GEMINI_MODEL when set', async () => {
  const { impl, calls } = fakeFetch({
    varer: [
      {
        navn: 'Æg',
        maengde: '50 g',
        kalorier: 78,
        naeringsstoffer: { protein: 6.5, kulhydrater: 0.6, fedt: 5.5 },
      },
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
  const { impl } = fakeFetch({ varer: [] });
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
    varer: [
      {
        navn: 'Rugbrød',
        maengde: '80 g',
        kalorier: 200,
        naeringsstoffer: { protein: 7.2, kulhydrater: 38.4, fedt: 1.6 },
      },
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
  assert.equal(result.ingredients[0].name, 'Rugbrød');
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