import { MEAL_TYPES, coerceMealType } from '../shared/mealTypes.js';
import { MAX_GRAMS, NUTRIENT_LIMITS, round1, sumNutrition } from '../shared/nutrition.js';

export const VISION_KEY_ENV = 'OPENAI_API_KEY';
export const DEFAULT_VISION_MODEL = 'gpt-4.1-mini';
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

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
  required: ['isFood', 'mealName', 'ingredients'],
  properties: {
    isFood: { type: 'boolean' },
    mealName: { type: 'string', enum: [...MEAL_TYPES] },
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
Set mealName to exactly one of: Morgenmad, Frokost, Aftensmad, Mellemmåltid — pick the best fit for the meal and time of day.
Write every ingredient name in Danish.
If the photo shows no food or drink, set isFood to false and return an empty ingredients list.
Return at most 15 ingredients.`;

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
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
    mealName: coerceMealType(raw?.mealName),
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
  const model = () => env.OPENAI_MODEL?.trim() || DEFAULT_VISION_MODEL;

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

      let response;
      try {
        response = await fetchImpl(OPENAI_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: model(),
            messages: [
              { role: 'system', content: PROMPT },
              {
                role: 'user',
                content: [
                  { type: 'text', text: 'Analysér dette måltid.' },
                  { type: 'image_url', image_url: { url: imageDataUrl } },
                ],
              },
            ],
            response_format: {
              type: 'json_schema',
              json_schema: { name: 'meal_analysis', strict: true, schema: SCHEMA },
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
        parsed = JSON.parse(body?.choices?.[0]?.message?.content ?? '');
      } catch {
        throw new VisionError(502, 'vision_bad_response', 'Billedanalysen gav et uventet svar. Prøv igen.');
      }
      return normalizeAnalysis(parsed);
    },
  };
}
