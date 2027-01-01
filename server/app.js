import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { isSex } from '../shared/calorieGoal.js';
import { isMealType, MEAL_TYPES } from '../shared/mealTypes.js';
import {
  MAX_GOAL,
  MAX_GRAMS,
  MAX_MAENGDE_LABEL,
  MIN_GOAL,
  NUTRIENT_LIMITS,
  round1,
} from '../shared/nutrition.js';
import { normalizeBarcode } from '../shared/barcode.js';
import {
  createFoodSearch,
  FoodBarcodeError,
  FoodSearchError,
  MAX_FOOD_QUERY,
  MIN_FOOD_QUERY,
} from './foodSearch.js';
import { jsonBody } from './jsonBody.js';
import { createStore } from './store.js';
import { VISION_KEY_ENV, VisionError } from './vision.js';

class HttpError extends Error {
  constructor(status, message, code = 'invalid_request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function parseId(value) {
  if (!/^\d{1,15}$/.test(String(value))) throw new HttpError(404, 'Ikke fundet.', 'not_found');
  return Number(value);
}

function text(value, label, max) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) throw new HttpError(400, `${label} skal udfyldes.`);
  if (result.length > max) throw new HttpError(400, `${label} må højst være ${max} tegn.`);
  return result;
}

function number(value, label, min, max) {
  const n = typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new HttpError(400, `${label} skal være mellem ${min} og ${max}.`);
  }
  return n;
}

function goal(value) {
  return Math.round(number(value, 'Dagsmålet', MIN_GOAL, MAX_GOAL));
}

function sex(value) {
  if (value == null || value === '') return null;
  if (!isSex(value)) throw new HttpError(400, 'Køn skal være mand eller kvinde.');
  return value;
}

function optionalInt(value, label, min, max) {
  if (value == null || value === '') return null;
  return Math.round(number(value, label, min, max));
}

function optionalDecimal(value, label, min, max, digits = 1) {
  if (value == null || value === '') return null;
  const factor = 10 ** digits;
  return Math.round(number(value, label, min, max) * factor) / factor;
}

function ingredientInput(body = {}) {
  return {
    name: text(body.name, 'Ingrediensens navn', 80),
    kcalPer100g: round1(number(body.kcalPer100g, 'Kalorier pr. 100 g', 0, NUTRIENT_LIMITS.kcal)),
    proteinPer100g: round1(
      body.proteinPer100g == null || body.proteinPer100g === ''
        ? 0
        : number(body.proteinPer100g, 'Protein pr. 100 g', 0, NUTRIENT_LIMITS.protein),
    ),
    carbsPer100g: round1(
      body.carbsPer100g == null || body.carbsPer100g === ''
        ? 0
        : number(body.carbsPer100g, 'Kulhydrat pr. 100 g', 0, NUTRIENT_LIMITS.carbs),
    ),
    fatPer100g: round1(
      body.fatPer100g == null || body.fatPer100g === ''
        ? 0
        : number(body.fatPer100g, 'Fedt pr. 100 g', 0, NUTRIENT_LIMITS.fat),
    ),
  };
}

function profilePatch(body = {}) {
  return {
    name: body.name === undefined ? undefined : text(body.name, 'Navnet', 40),
    dailyCalorieGoal: body.dailyCalorieGoal === undefined ? undefined : goal(body.dailyCalorieGoal),
    sex: body.sex === undefined ? undefined : sex(body.sex),
    heightCm: body.heightCm === undefined ? undefined : optionalInt(body.heightCm, 'Højden', 80, 250),
    ageYears: body.ageYears === undefined ? undefined : optionalInt(body.ageYears, 'Alderen', 10, 120),
    weeklyLossKg:
      body.weeklyLossKg === undefined ? undefined : optionalDecimal(body.weeklyLossKg, 'Vægttabet pr. uge', 0, 2),
  };
}

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, 'Ugyldig dato.');
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Ugyldig dato.');
  }
  return value;
}

function mealType(value) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!isMealType(result)) {
    throw new HttpError(400, `Måltidstypen skal være en af: ${MEAL_TYPES.join(', ')}.`);
  }
  return result;
}

function optionalMaengdeLabel(value) {
  if (value == null || value === '') return null;
  return text(value, 'Mængden', MAX_MAENGDE_LABEL);
}

function mealInput(body = {}) {
  const items = body.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Tilføj mindst én ingrediens.');
  }
  if (items.length > 50) throw new HttpError(400, 'Et måltid kan højst have 50 ingredienser.');
  return {
    name: mealType(body.name),
    date: date(body.date),
    items: items.map((item = {}) => ({
      name: text(item?.name, 'Ingrediensens navn', 80),
      grams: round1(number(item?.grams, 'Vægten', 0.1, MAX_GRAMS)),
      kcalPer100g: round1(number(item?.kcalPer100g, 'Kalorier pr. 100 g', 0, NUTRIENT_LIMITS.kcal)),
      proteinPer100g: round1(number(item?.proteinPer100g, 'Protein pr. 100 g', 0, NUTRIENT_LIMITS.protein)),
      carbsPer100g: round1(number(item?.carbsPer100g, 'Kulhydrat pr. 100 g', 0, NUTRIENT_LIMITS.carbs)),
      fatPer100g: round1(number(item?.fatPer100g, 'Fedt pr. 100 g', 0, NUTRIENT_LIMITS.fat)),
      maengdeLabel: optionalMaengdeLabel(item?.maengdeLabel),
    })),
  };
}

const IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function createApp({ db, vision, staticDir, foodSearch = createFoodSearch() }) {
  const store = createStore(db);
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const requireProfile = async (req) => {
    const profile = await store.getProfile(parseId(req.params.profileId));
    if (!profile) throw new HttpError(404, 'Profilen findes ikke.', 'not_found');
    return profile;
  };

  api.get('/status', (req, res) => {
    res.json({ visionEnabled: vision.isConfigured(), visionKeyName: VISION_KEY_ENV });
  });

  api.post('/analyze', jsonBody({ limit: '4mb' }), async (req, res) => {
    if (!vision.isConfigured()) {
      await vision.analyze('');
    }
    const image = req.body?.image;
    if (typeof image !== 'string' || !IMAGE_PATTERN.test(image)) {
      throw new HttpError(400, 'Billedet skal være JPEG, PNG eller WebP.');
    }
    res.json(await vision.analyze(image));
  });

  api.use(jsonBody({ limit: '100kb' }));

  api.get('/profiles', async (req, res) => {
    res.json(await store.listProfiles());
  });

  api.post('/profiles', async (req, res) => {
    const body = req.body ?? {};
    const profile = await store.createProfile({
      name: text(body.name, 'Navnet', 40),
      dailyCalorieGoal: body.dailyCalorieGoal === undefined ? 2000 : goal(body.dailyCalorieGoal),
    });
    res.status(201).json(profile);
  });

  api.get('/profiles/:profileId', async (req, res) => {
    res.json(await requireProfile(req));
  });

  api.patch('/profiles/:profileId', async (req, res) => {
    const id = parseId(req.params.profileId);
    const profile = await store.updateProfile(id, profilePatch(req.body ?? {}));
    if (!profile) throw new HttpError(404, 'Profilen findes ikke.', 'not_found');
    res.json(profile);
  });

  api.get('/ingredients', async (req, res) => {
    res.json(await store.listIngredients());
  });

  api.post('/ingredients', async (req, res) => {
    res.status(201).json(await store.saveIngredient(ingredientInput(req.body ?? {})));
  });

  api.get('/food-search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query || query.length < MIN_FOOD_QUERY) {
      res.json({ suggestions: [] });
      return;
    }
    if (query.length > MAX_FOOD_QUERY) {
      throw new HttpError(400, 'Søgningen må højst være 80 tegn.');
    }
    try {
      res.json({ suggestions: await foodSearch.search(query) });
    } catch (error) {
      if (error instanceof FoodSearchError && error.message.includes('80 tegn')) {
        throw new HttpError(400, error.message);
      }
      console.error(error);
      res.status(502).json({
        error: 'Søgningen i fødevaredatabasen kunne ikke gennemføres. Du kan stadig oprette varen selv.',
        code: 'food_search_failed',
      });
    }
  });

  api.get('/food-barcode', async (req, res) => {
    const barcode = normalizeBarcode(typeof req.query.code === 'string' ? req.query.code : '');
    if (!barcode) {
      throw new HttpError(400, 'Stregkoden skal være 8 til 14 cifre.');
    }
    try {
      res.json({ barcode, suggestion: await foodSearch.lookup(barcode) });
    } catch (error) {
      console.error(error);
      const message =
        error instanceof FoodBarcodeError
          ? error.message
          : 'Opslaget af stregkoden kunne ikke gennemføres. Du kan stadig oprette varen selv.';
      res.status(502).json({ error: message, code: 'food_barcode_failed' });
    }
  });

  api.delete('/profiles/:profileId', async (req, res) => {
    const deleted = await store.deleteProfile(parseId(req.params.profileId));
    if (!deleted) throw new HttpError(404, 'Profilen findes ikke.', 'not_found');
    res.status(204).end();
  });

  api.get('/profiles/:profileId/weights', async (req, res) => {
    const profile = await requireProfile(req);
    res.json(await store.listWeights(profile.id));
  });

  api.put('/profiles/:profileId/weights', async (req, res) => {
    const profile = await requireProfile(req);
    const body = req.body ?? {};
    const entry = await store.saveWeight(profile.id, {
      date: date(body.date),
      weightKg: optionalDecimal(body.weightKg, 'Vægten', 20, 400),
    });
    if (entry.weightKg == null) throw new HttpError(400, 'Vægten skal udfyldes.');
    res.json(entry);
  });

  api.get('/profiles/:profileId/meals', async (req, res) => {
    const profile = await requireProfile(req);
    res.json(await store.listMeals(profile.id, date(req.query.date)));
  });

  api.post('/profiles/:profileId/meals', async (req, res) => {
    const profile = await requireProfile(req);
    res.status(201).json(await store.createMeal(profile.id, mealInput(req.body ?? {})));
  });

  api.get('/profiles/:profileId/meals/:mealId', async (req, res) => {
    const profile = await requireProfile(req);
    const meal = await store.getMeal(profile.id, parseId(req.params.mealId));
    if (!meal) throw new HttpError(404, 'Måltidet findes ikke.', 'not_found');
    res.json(meal);
  });

  api.put('/profiles/:profileId/meals/:mealId', async (req, res) => {
    const profile = await requireProfile(req);
    const meal = await store.updateMeal(profile.id, parseId(req.params.mealId), mealInput(req.body ?? {}));
    if (!meal) throw new HttpError(404, 'Måltidet findes ikke.', 'not_found');
    res.json(meal);
  });

  api.delete('/profiles/:profileId/meals/:mealId', async (req, res) => {
    const profile = await requireProfile(req);
    const deleted = await store.deleteMeal(profile.id, parseId(req.params.mealId));
    if (!deleted) throw new HttpError(404, 'Måltidet findes ikke.', 'not_found');
    res.status(204).end();
  });

  api.use((req, res) => {
    res.status(404).json({ error: 'Ikke fundet.', code: 'not_found' });
  });

  app.use('/api', api);

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(
      express.static(staticDir, {
        setHeaders(res, filePath) {
          const name = path.basename(filePath);
          if (name === 'sw.js' || name === 'index.html' || name === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
          if (name === 'manifest.webmanifest') {
            res.setHeader('Content-Type', 'application/manifest+json');
          }
        },
      }),
    );
    app.get('/{*splat}', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use((error, req, res, next) => {
    if (error instanceof HttpError || error instanceof VisionError) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Filen er for stor.', code: 'too_large' });
    }
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Ugyldig forespørgsel.', code: 'invalid_request' });
    }
    console.error(error);
    res.status(500).json({ error: 'Noget gik galt. Prøv igen.', code: 'server_error' });
  });

  return app;
}
