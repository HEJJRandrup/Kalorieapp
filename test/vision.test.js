import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemNutrition } from '../shared/nutrition.js';
import {
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_VISION_MODEL,
  VARER_SCHEMA,
  VISION_TOTAL_BUDGET_MS,
  buildGenerationConfig,
  createVision,
  formatGeminiStatusLabel,
  isRetryableGeminiResponse,
  normalizeAnalysis,
  supportsThinkingLevel,
} from '../server/vision.js';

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

test('supportsThinkingLevel is true for Gemini 3+ only', () => {
  assert.equal(supportsThinkingLevel('gemini-3.8-flash'), true);
  assert.equal(supportsThinkingLevel('gemini-3.5-flash-lite'), true);
  assert.equal(supportsThinkingLevel('gemini-2.5-flash'), false);
  assert.equal(supportsThinkingLevel('gemini-custom'), false);
});

test('server and client timeouts align with Vercel budget', () => {
  assert.equal(VISION_TOTAL_BUDGET_MS, 80_000);
});

test('isRetryableGeminiResponse covers 5xx, 429 and non-auth 400', () => {
  assert.equal(
    isRetryableGeminiResponse({ status: 502 }, { error: { status: 'UNAVAILABLE' } }),
    true,
  );
  assert.equal(isRetryableGeminiResponse({ status: 429 }, {}), true);
  assert.equal(
    isRetryableGeminiResponse(
      { status: 400 },
      { error: { status: 'INVALID_ARGUMENT', details: [] } },
    ),
    true,
  );
  assert.equal(
    isRetryableGeminiResponse(
      { status: 400 },
      { error: { details: [{ reason: 'API_KEY_INVALID' }] } },
    ),
    false,
  );
  assert.equal(isRetryableGeminiResponse({ status: 401 }, {}), false);
});

test('formatGeminiStatusLabel exposes HTTP code and Gemini status enum', () => {
  assert.equal(
    formatGeminiStatusLabel(503, { error: { status: 'UNAVAILABLE' } }),
    '503 UNAVAILABLE',
  );
});

test('buildGenerationConfig omits thinkingConfig for older models', () => {
  assert.equal(buildGenerationConfig('gemini-2.5-flash').thinkingConfig, undefined);
  assert.equal(buildGenerationConfig('gemini-3.8-flash').thinkingConfig?.thinkingLevel, 'LOW');
});

test('retries with default fallback after primary timeout', async () => {
  let calls = 0;
  const impl = async (url) => {
    calls += 1;
    if (calls === 1) {
      const error = new Error('aborted');
      error.name = 'TimeoutError';
      throw error;
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(sampleVarer) }] } }],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  const result = await vision.analyze(image);
  assert.equal(calls, 2);
  assert.equal(result.ingredients.length, 2);
});

test('retries once after Gemini 429', async () => {
  let calls = 0;
  const impl = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }), { status: 429 });
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(sampleVarer) }] } }],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await vision.analyze(image);
  assert.equal(calls, 2);
});

test('retries once after Gemini 400 that is not an invalid API key', async () => {
  let calls = 0;
  const impl = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT' } }), { status: 400 });
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(sampleVarer) }] } }],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await vision.analyze(image);
  assert.equal(calls, 2);
});

test('retries once after Gemini 503', async () => {
  let calls = 0;
  const impl = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'overloaded' } }), {
        status: 503,
      });
    }
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(sampleVarer) }] } }],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await vision.analyze(image);
  assert.equal(calls, 2);
});

test('does not retry on auth errors', async () => {
  let calls = 0;
  const impl = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: { message: 'denied' } }), { status: 401 });
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), { code: 'vision_auth' });
  assert.equal(calls, 1);
});

test('GEMINI_FALLBACK_MODEL empty disables retry', async () => {
  let calls = 0;
  const impl = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'overloaded' } }), {
      status: 503,
    });
  };
  const vision = createVision({
    env: { GEMINI_API_KEY: 'test-placeholder', GEMINI_FALLBACK_MODEL: '' },
    fetchImpl: impl,
  });
  await assert.rejects(vision.analyze(image), (err) => {
    assert.equal(err.code, 'vision_failed');
    assert.match(err.message, /\(Gemini: 503 UNAVAILABLE\)/);
    return true;
  });
  assert.equal(calls, 1);
});

test('maps FAILED_PRECONDITION to billing or region message with Gemini status', async () => {
  const impl = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 400,
          status: 'FAILED_PRECONDITION',
          message: 'Billing secret details',
        },
      }),
      { status: 400 },
    );
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder', GEMINI_FALLBACK_MODEL: '' }, fetchImpl: impl });
  await assert.rejects(vision.analyze(image), (err) => {
    assert.equal(err.code, 'vision_precondition');
    assert.match(err.message, /afregning eller region/);
    assert.match(err.message, /\(Gemini: 400 FAILED_PRECONDITION\)/);
    assert.doesNotMatch(err.message, /Billing secret/);
    return true;
  });
});

test('uses custom GEMINI_FALLBACK_MODEL on retry', async () => {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    if (calls.length === 1) {
      return new Response(JSON.stringify({ error: { message: 'error' } }), { status: 500 });
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    varer: [
                      {
                        navn: 'Æg',
                        maengde: '50 g',
                        kalorier: 78,
                        naeringsstoffer: { protein: 6.5, kulhydrater: 0.6, fedt: 5.5 },
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({
    env: { GEMINI_API_KEY: 'test-placeholder', GEMINI_FALLBACK_MODEL: 'gemini-fallback-custom' },
    fetchImpl: impl,
  });
  await vision.analyze(image);
  assert.ok(calls[1].includes('gemini-fallback-custom'));
  assert.equal(calls.length, 2);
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
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.generationConfig.thinkingConfig, undefined);
});

test('fallback defaults to gemini-3.5-flash-lite', async () => {
  assert.equal(DEFAULT_FALLBACK_MODEL, 'gemini-3.5-flash-lite');
  let calls = 0;
  const impl = async (url) => {
    calls += 1;
    if (calls === 1) {
      const error = new Error('aborted');
      error.name = 'TimeoutError';
      throw error;
    }
    assert.ok(url.includes(DEFAULT_FALLBACK_MODEL));
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(sampleVarer) }] } }],
      }),
      { status: 200 },
    );
  };
  const vision = createVision({ env: { GEMINI_API_KEY: 'test-placeholder' }, fetchImpl: impl });
  await vision.analyze(image);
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