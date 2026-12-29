import { MAX_GRAMS, NUTRIENT_LIMITS, round1, sumNutrition } from '../shared/nutrition.js';

export const VISION_KEY_ENV = 'GEMINI_API_KEY';
export const VISION_MODEL_ENV = 'GEMINI_MODEL';
export const DEFAULT_VISION_MODEL = 'gemini-2.5-flash';

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

export class VisionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const numberProp = { type: 'number' };

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['isFood', 'ingredients'],
  properties: {
    isFood: { type: 'boolean' },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'grams', 'kcalPer100g', 'proteinPer100g', 'carbsPer100g', 'fatPer100g'],
        properties: {
          name: { type: 'string' },
          grams: numberProp,
          kcalPer100g: numberProp,
          proteinPer100g: numberProp,
          carbsPer100g: numberProp,
          fatPer100g: numberProp,
        },
      },
    },
  },
};

const PROMPT = `You are a nutrition assistant. Analyse the photo of a meal.
Identify each visible ingredient or component and estimate its weight in grams as served.
For each ingredient give typical nutrition per 100 g in the state shown (cooked if cooked):
kcal, protein, carbohydrate and fat in grams.
Write every ingredient name in Danish.
If the photo shows no food or drink, set isFood to false and return an empty ingredients list.
Return at most 15 ingredients.`;

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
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

export function normalizeAnalysis(raw) {
  const list = Array.isArray(raw?.ingredients) ? raw.ingredients : [];
  const ingredients = list
    .filter((item) => typeof item?.name === 'string' && item.name.trim() && Number(item.grams) > 0)
    .slice(0, 30)
    .map((item) => ({
      name: item.name.trim().slice(0, 80),
      grams: Math.max(1, round1(clamp(item.grams, 1, MAX_GRAMS))),
      kcalPer100g: round1(clamp(item.kcalPer100g, 0, NUTRIENT_LIMITS.kcal)),
      proteinPer100g: round1(clamp(item.proteinPer100g, 0, NUTRIENT_LIMITS.protein)),
      carbsPer100g: round1(clamp(item.carbsPer100g, 0, NUTRIENT_LIMITS.carbs)),
      fatPer100g: round1(clamp(item.fatPer100g, 0, NUTRIENT_LIMITS.fat)),
    }));

  if (raw?.isFood === false || ingredients.length === 0) {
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

export function createVision({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = () => env[VISION_KEY_ENV]?.trim() || '';
  const model = () => env[VISION_MODEL_ENV]?.trim() || DEFAULT_VISION_MODEL;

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
      const selectedModel = model();
      let response;
      try {
        response = await fetchImpl(geminiUrl(selectedModel), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: `${PROMPT}\n\nAnalysér dette måltid.` },
                  { inlineData: { mimeType: image.mimeType, data: image.data } },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseJsonSchema: SCHEMA,
            },
          }),
          signal: AbortSignal.timeout(60000),
        });
      } catch (error) {
        console.error('Vision request failed:', error?.name);
        throw new VisionError(502, 'vision_unavailable', 'Billedanalysen kunne ikke nås. Prøv igen, eller tilføj ingredienserne selv.');
      }

      if (!response.ok) {
        console.error('Vision request returned status', response.status);
        let errorBody;
        try {
          errorBody = await response.json();
        } catch {
          errorBody = null;
        }

        if (response.status === 404) {
          throw new VisionError(
            502,
            'vision_model_unavailable',
            `Billedanalysemodellen er ikke tilgængelig (${selectedModel}). Tjek ${VISION_MODEL_ENV} på serveren.`,
          );
        }
        if (response.status === 400 && isApiKeyInvalid(errorBody)) {
          throw new VisionError(502, 'vision_auth', `API-nøglen (${VISION_KEY_ENV}) blev afvist. Tjek nøglen på serveren.`);
        }
        if (response.status === 401 || response.status === 403) {
          throw new VisionError(502, 'vision_auth', `API-nøglen (${VISION_KEY_ENV}) blev afvist. Tjek nøglen på serveren.`);
        }
        if (response.status === 429) {
          throw new VisionError(503, 'vision_rate_limited', 'Billedanalysen er optaget lige nu. Prøv igen om lidt.');
        }
        throw new VisionError(502, 'vision_failed', 'Billedanalysen fejlede. Prøv igen, eller tilføj ingredienserne selv.');
      }

      let parsed;
      try {
        const body = await response.json();
        const text = collectResponseText(body?.candidates?.[0]?.content?.parts);
        parsed = JSON.parse(text);
      } catch {
        throw new VisionError(502, 'vision_bad_response', 'Billedanalysen gav et uventet svar. Prøv igen.');
      }
      return normalizeAnalysis(parsed);
    },
  };
}
