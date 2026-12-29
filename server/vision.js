import {
  MAX_GRAMS,
  MAX_MAENGDE_LABEL,
  NUTRIENT_LIMITS,
  minGramsForPortion,
  parseMaengdeToGrams,
  round1,
  sumNutrition,
} from '../shared/nutrition.js';

export const VISION_KEY_ENV = 'GEMINI_API_KEY';
export const VISION_MODEL_ENV = 'GEMINI_MODEL';
export const VISION_FALLBACK_MODEL_ENV = 'GEMINI_FALLBACK_MODEL';
export const DEFAULT_VISION_MODEL = 'gemini-3.8-flash';
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
/** First Gemini attempt; keep aligned with Vercel maxDuration (90s) and client timeout. */
export const VISION_FIRST_ATTEMPT_TIMEOUT_MS = 35_000;
export const VISION_TOTAL_BUDGET_MS = 80_000;

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';
const MIN_FALLBACK_TIMEOUT_MS = 5_000;

export class VisionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const numberProp = { type: 'number' };

export const VARER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['varer'],
  properties: {
    varer: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['navn', 'maengde', 'kalorier', 'naeringsstoffer'],
        properties: {
          navn: { type: 'string' },
          maengde: { type: 'string' },
          kalorier: numberProp,
          naeringsstoffer: {
            type: 'object',
            additionalProperties: false,
            required: ['protein', 'kulhydrater', 'fedt'],
            properties: {
              protein: numberProp,
              kulhydrater: numberProp,
              fedt: numberProp,
            },
          },
        },
      },
    },
  },
};

const PROMPT = `Du er en ernæringsassistent. Analysér fotoet af et måltid eller enkeltstående madvarer.
Identificér hver synlig vare og angiv maengde som vist eller estimeret på dansk (feltet maengde).
Inkludér altid et omtrentligt gram- eller ml-tal i maengde, fx "2 skiver (ca. 80g)", "2 stk (ca. 240g)", "250 ml" eller "500g".
For hver vare: angiv samlede kalorier (kcal) for den angivne mængde, og protein, kulhydrater og fedt i gram for samme mængde (naeringsstoffer).
Skriv alle varenavne på dansk (f.eks. Sødmælk, Banan, Rugbrød).
Hvis der ikke er mad eller drikke på billedet, returnér en tom varer-liste.
Returnér højst 15 varer.`;

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function clampPortionValues(item) {
  const ns = item.naeringsstoffer ?? {};
  return {
    kcal: clamp(item.kalorier, 0, NUTRIENT_LIMITS.kcal * MAX_GRAMS / 100),
    protein: clamp(ns.protein, 0, NUTRIENT_LIMITS.protein * MAX_GRAMS / 100),
    carbs: clamp(ns.kulhydrater, 0, NUTRIENT_LIMITS.carbs * MAX_GRAMS / 100),
    fat: clamp(ns.fedt, 0, NUTRIENT_LIMITS.fat * MAX_GRAMS / 100),
  };
}

function per100FromPortion(portion, grams) {
  const factor = 100 / grams;
  return {
    kcalPer100g: round1(clamp(portion.kcal * factor, 0, NUTRIENT_LIMITS.kcal)),
    proteinPer100g: round1(clamp(portion.protein * factor, 0, NUTRIENT_LIMITS.protein)),
    carbsPer100g: round1(clamp(portion.carbs * factor, 0, NUTRIENT_LIMITS.carbs)),
    fatPer100g: round1(clamp(portion.fat * factor, 0, NUTRIENT_LIMITS.fat)),
  };
}

function resolveGrams(maengdeLabel, portion) {
  const minG = minGramsForPortion(portion);
  let grams = parseMaengdeToGrams(maengdeLabel);
  if (!Number.isFinite(grams) || grams <= 0) {
    grams = Math.max(100, minG);
  } else {
    grams = Math.max(grams, minG);
  }
  return Math.max(1, round1(Math.min(MAX_GRAMS, grams)));
}

function parseImageDataUrl(imageDataUrl) {
  const match = /^data:([^;]+);base64,([\s\S]+)$/i.exec(imageDataUrl ?? '');
  if (!match) {
    throw new VisionError(400, 'invalid_image', 'Billedet kunne ikke læses. Prøv et nyt foto.');
  }
  return { mimeType: match[1], data: match[2].trim() };
}

function geminiUrl(model) {
  return `${GEMINI_API}/${encodeURIComponent(model)}:generateContent`;
}

function collectResponseText(parts) {
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => typeof part?.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('');
}

function isApiKeyInvalid(errorBody) {
  const details = errorBody?.error?.details;
  if (Array.isArray(details)) {
    if (details.some((detail) => detail?.reason === 'API_KEY_INVALID')) return true;
  }
  return false;
}

/** Gemini 3+ supports thinkingLevel in generateContent; older models error if it is set. */
export function supportsThinkingLevel(modelId) {
  const match = /^gemini-(\d+)/i.exec(modelId?.trim() ?? '');
  return match ? Number(match[1]) >= 3 : false;
}

export function buildGenerationConfig(modelId) {
  const config = {
    responseMimeType: 'application/json',
    responseJsonSchema: VARER_SCHEMA,
  };
  if (supportsThinkingLevel(modelId)) {
    config.thinkingConfig = { thinkingLevel: 'LOW' };
  }
  return config;
}

function resolveFallbackModel(env) {
  if (Object.hasOwn(env, VISION_FALLBACK_MODEL_ENV)) {
    const explicit = env[VISION_FALLBACK_MODEL_ENV]?.trim() ?? '';
    return explicit === '' ? null : explicit;
  }
  return DEFAULT_FALLBACK_MODEL;
}

export function logGeminiError(model, status, errorBody) {
  const message = errorBody?.error?.message ?? errorBody?.message ?? '(ingen besked)';
  console.error(`Vision Gemini error model=${model} status=${status} message=${message}`);
}

/** Safe for end users: HTTP code plus Gemini status enum, not the raw API message. */
export function formatGeminiStatusLabel(httpStatus, errorBody) {
  const token = errorBody?.error?.status;
  if (typeof token === 'string' && token.trim()) {
    return `${httpStatus} ${token.trim()}`;
  }
  return String(httpStatus);
}

export function geminiStatusSuffix(httpStatus, errorBody) {
  return ` (Gemini: ${formatGeminiStatusLabel(httpStatus, errorBody)})`;
}

function isFailedPrecondition(errorBody) {
  return errorBody?.error?.status === 'FAILED_PRECONDITION';
}

export function isRetryableGeminiResponse(response, errorBody) {
  const status = response.status;
  if (status >= 500 && status <= 599) return true;
  if (status === 429) return true;
  if (status === 400 && !isApiKeyInvalid(errorBody)) return true;
  return false;
}

function buildGeminiRequestBody(image, modelId) {
  return JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          { text: `${PROMPT}\n\nAnalysér dette måltid.` },
          { inlineData: { mimeType: image.mimeType, data: image.data } },
        ],
      },
    ],
    generationConfig: buildGenerationConfig(modelId),
  });
}

export function normalizeAnalysis(raw) {
  const list = Array.isArray(raw?.varer) ? raw.varer : [];
  const ingredients = list
    .filter((item) => typeof item?.navn === 'string' && item.navn.trim())
    .slice(0, 30)
    .map((item) => {
      const name = item.navn.trim().slice(0, 80);
      const maengdeLabel = typeof item.maengde === 'string' ? item.maengde.trim().slice(0, MAX_MAENGDE_LABEL) : '';
      const portion = clampPortionValues(item);
      const grams = resolveGrams(maengdeLabel, portion);

      return {
        name,
        maengdeLabel,
        grams,
        ...per100FromPortion(portion, grams),
      };
    })
    .filter((item) => item.name && item.grams > 0);

  if (ingredients.length === 0) {
    throw new VisionError(422, 'no_food', 'Vi kunne ikke finde mad på billedet. Prøv et nyt billede, eller tilføj ingredienserne selv.');
  }

  const totals = sumNutrition(ingredients);
  return {
    ingredients,
    totals: {
      kcal: Math.round(totals.kcal),
      protein: round1(totals.protein),
      carbs: round1(totals.carbs),
      fat: round1(totals.fat),
    },
  };
}

async function readGeminiErrorBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function throwForGeminiHttpError(response, errorBody, selectedModel) {
  const suffix = geminiStatusSuffix(response.status, errorBody);

  if (isFailedPrecondition(errorBody)) {
    throw new VisionError(
      502,
      'vision_precondition',
      `Billedanalysen er blokeret af Google (afregning eller region). Tjek at Gemini API er aktiveret for dit projekt.${suffix}`,
    );
  }
  if (response.status === 404) {
    throw new VisionError(
      502,
      'vision_model_unavailable',
      `Billedanalysemodellen er ikke tilgængelig (${selectedModel}). Tjek ${VISION_MODEL_ENV} på serveren.${suffix}`,
    );
  }
  if (response.status === 400 && isApiKeyInvalid(errorBody)) {
    throw new VisionError(502, 'vision_auth', `API-nøglen (${VISION_KEY_ENV}) blev afvist. Tjek nøglen på serveren.`);
  }
  if (response.status === 401 || response.status === 403) {
    throw new VisionError(502, 'vision_auth', `API-nøglen (${VISION_KEY_ENV}) blev afvist. Tjek nøglen på serveren.`);
  }
  if (response.status === 429) {
    throw new VisionError(
      503,
      'vision_rate_limited',
      `Billedanalysen er optaget lige nu. Prøv igen om lidt.${suffix}`,
    );
  }
  throw new VisionError(
    502,
    'vision_failed',
    `Billedanalysen fejlede. Prøv igen, eller tilføj ingredienserne selv.${suffix}`,
  );
}

async function parseGeminiSuccess(response) {
  let parsed;
  try {
    const body = await response.json();
    const text = collectResponseText(body?.candidates?.[0]?.content?.parts);
    parsed = JSON.parse(text);
  } catch {
    throw new VisionError(502, 'vision_bad_response', 'Billedanalysen gav et uventet svar. Prøv igen.');
  }
  return normalizeAnalysis(parsed);
}

export function createVision({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = () => env[VISION_KEY_ENV]?.trim() || '';
  const primaryModel = () => env[VISION_MODEL_ENV]?.trim() || DEFAULT_VISION_MODEL;

  return {
    isConfigured: () => apiKey() !== '',

    async analyze(imageDataUrl) {
      const key = apiKey();
      if (!key) {
        throw new VisionError(
          503,
          'vision_not_configured',
          `Billedanalyse kræver en API-nøgle (${VISION_KEY_ENV}) på serveren. Du kan stadig tilføje og rette ingredienser manuelt.`,
        );
      }

      const image = parseImageDataUrl(imageDataUrl);
      const started = Date.now();
      const firstModel = primaryModel();
      const fallbackModel = resolveFallbackModel(env);

      const runAttempt = async (selectedModel, timeoutMs) => {
        let response;
        try {
          response = await fetchImpl(geminiUrl(selectedModel), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key,
            },
            body: buildGeminiRequestBody(image, selectedModel),
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch (error) {
          if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
            return { retry: true, timedOut: true };
          }
          console.error('Vision request failed:', error?.name);
          throw new VisionError(502, 'vision_unavailable', 'Billedanalysen kunne ikke nås. Prøv igen, eller tilføj ingredienserne selv.');
        }

        if (!response.ok) {
          const errorBody = await readGeminiErrorBody(response);
          logGeminiError(selectedModel, response.status, errorBody);
          if (isRetryableGeminiResponse(response, errorBody)) {
            return { retry: true, geminiError: { httpStatus: response.status, errorBody, model: selectedModel } };
          }
          throwForGeminiHttpError(response, errorBody, selectedModel);
        }

        return { retry: false, result: await parseGeminiSuccess(response) };
      };

      let outcome = await runAttempt(firstModel, VISION_FIRST_ATTEMPT_TIMEOUT_MS);

      if (outcome.retry && fallbackModel && fallbackModel !== firstModel) {
        const remaining = VISION_TOTAL_BUDGET_MS - (Date.now() - started);
        if (remaining >= MIN_FALLBACK_TIMEOUT_MS) {
          outcome = await runAttempt(fallbackModel, remaining);
        }
      }

      if (outcome.retry) {
        if (outcome.geminiError) {
          throwForGeminiHttpError(
            { status: outcome.geminiError.httpStatus, ok: false },
            outcome.geminiError.errorBody,
            outcome.geminiError.model,
          );
        }
        throw new VisionError(
          502,
          'vision_unavailable',
          'Billedanalysen kunne ikke nås inden for tidsgrænsen. Prøv igen, eller tilføj ingredienserne selv.',
        );
      }
      return outcome.result;
    },
  };
}
