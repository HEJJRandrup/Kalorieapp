import { normalizeBarcode } from '../shared/barcode.js';
import { NUTRIENT_LIMITS, round1 } from '../shared/nutrition.js';

export const FOOD_SEARCH_USER_AGENT = 'Kalorieapp/1.0 (https://kalorieapp-pi.vercel.app)';
export const MIN_FOOD_QUERY = 3;
export const MAX_FOOD_QUERY = 80;
export const FOOD_SEARCH_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_SUGGESTIONS = 8;
const PAGE_SIZE = 20;

const SEARCH_FIELDS =
  'code,product_name,product_name_da,product_name_en,generic_name,generic_name_da,brands,countries,countries_tags,lang,nutriments';

export class FoodSearchError extends Error {
  constructor(message = 'Søgningen i fødevaredatabasen kunne ikke gennemføres. Du kan stadig oprette varen selv.') {
    super(message);
    this.status = 502;
    this.code = 'food_search_failed';
  }
}

export class FoodBarcodeError extends Error {
  constructor(message = 'Opslaget af stregkoden kunne ikke gennemføres. Du kan stadig oprette varen selv.') {
    super(message);
    this.status = 502;
    this.code = 'food_barcode_failed';
  }
}

function finiteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const n = Number(value.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

function firstText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function cleanBrand(value) {
  const text = String(value ?? '')
    .replace(/^xx:/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  if (text !== text.toLocaleLowerCase('da')) return text;
  return text.replace(/(^|\s)\S/g, (part) => part.toLocaleUpperCase('da'));
}

export function brandLabel(brands) {
  const list = Array.isArray(brands) ? brands : typeof brands === 'string' ? brands.split(',') : [];
  const cleaned = list.map(cleanBrand).filter(Boolean);
  return cleaned[0] ?? '';
}

export function danishProductName(product = {}) {
  const base = firstText(
    product.product_name_da,
    product.product_name,
    product.generic_name_da,
    product.generic_name,
    product.product_name_en,
  );
  const brand = brandLabel(product.brands);
  if (!base) return brand.slice(0, MAX_FOOD_QUERY);
  if (brand && !base.toLocaleLowerCase('da').includes(brand.toLocaleLowerCase('da'))) {
    const combined = `${base} (${brand})`;
    if (combined.length <= MAX_FOOD_QUERY) return combined;
  }
  return base.slice(0, MAX_FOOD_QUERY);
}

function kcalPer100g(nutriments = {}) {
  const kcal = finiteNumber(nutriments['energy-kcal_100g']);
  if (Number.isFinite(kcal)) return kcal;
  const kj = finiteNumber(nutriments['energy-kj_100g'] ?? nutriments.energy_100g);
  if (Number.isFinite(kj) && kj > 0) return kj / 4.184;
  return NaN;
}

function inRange(value, max) {
  return Number.isFinite(value) && value >= 0 && value <= max;
}

function optionalMacro(nutriments, key, max) {
  const value = finiteNumber(nutriments[key]);
  if (!Number.isFinite(value)) return null;
  return inRange(value, max) ? round1(value) : NaN;
}

function countriesOf(product) {
  const tags = product.countries_tags ?? product.countries ?? [];
  return Array.isArray(tags) ? tags.map((tag) => String(tag).toLowerCase()) : [];
}

export function mapProduct(product = {}) {
  const name = danishProductName(product);
  if (!name) return null;
  const nutriments = product.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {};
  const kcal = kcalPer100g(nutriments);
  if (!inRange(kcal, NUTRIENT_LIMITS.kcal)) return null;
  const protein = optionalMacro(nutriments, 'proteins_100g', NUTRIENT_LIMITS.protein);
  const carbs = optionalMacro(nutriments, 'carbohydrates_100g', NUTRIENT_LIMITS.carbs);
  const fat = optionalMacro(nutriments, 'fat_100g', NUTRIENT_LIMITS.fat);
  if ([protein, carbs, fat].some((value) => Number.isNaN(value))) return null;
  return {
    name,
    kcalPer100g: round1(kcal),
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    soldInDenmark: countriesOf(product).includes('en:denmark'),
    danishLabel: Boolean(firstText(product.product_name_da) || product.lang === 'da'),
  };
}

function publicSuggestion(item) {
  const { soldInDenmark, danishLabel, ...rest } = item;
  return rest;
}

export function mapBarcodeProduct(product = {}, barcode = '') {
  const complete = mapProduct(product);
  if (complete) return publicSuggestion(complete);
  const name = danishProductName(product) || (barcode ? `Vare ${barcode}` : '');
  if (!name) return null;
  const nutriments = product.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {};
  const kcal = kcalPer100g(nutriments);
  const protein = optionalMacro(nutriments, 'proteins_100g', NUTRIENT_LIMITS.protein);
  const carbs = optionalMacro(nutriments, 'carbohydrates_100g', NUTRIENT_LIMITS.carbs);
  const fat = optionalMacro(nutriments, 'fat_100g', NUTRIENT_LIMITS.fat);
  return {
    name,
    kcalPer100g: inRange(kcal, NUTRIENT_LIMITS.kcal) ? round1(kcal) : null,
    proteinPer100g: protein == null || Number.isNaN(protein) ? null : protein,
    carbsPer100g: carbs == null || Number.isNaN(carbs) ? null : carbs,
    fatPer100g: fat == null || Number.isNaN(fat) ? null : fat,
  };
}

function suggestionKey(item) {
  return `${item.name.toLocaleLowerCase('da')}|${item.kcalPer100g}|${item.proteinPer100g}|${item.carbsPer100g}|${item.fatPer100g}`;
}

function scoreSuggestion(item, query) {
  const name = item.name.toLocaleLowerCase('da');
  const q = query.toLocaleLowerCase('da');
  let score = 0;
  if (item.soldInDenmark) score += 5;
  if (item.danishLabel) score += 2;
  if (item.proteinPer100g != null && item.carbsPer100g != null && item.fatPer100g != null) score += 2;
  if (name.startsWith(q)) score += 3;
  else if (name.includes(q)) score += 1;
  return score;
}

export function rankSuggestions(products, query) {
  const seen = new Set();
  const mapped = [];
  for (const product of products) {
    const item = mapProduct(product);
    if (!item) continue;
    const key = suggestionKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    mapped.push(item);
  }
  mapped.sort((a, b) => scoreSuggestion(b, query) - scoreSuggestion(a, query) || a.name.localeCompare(b.name, 'da'));
  return mapped.slice(0, MAX_SUGGESTIONS).map(({ soldInDenmark, danishLabel, ...item }) => item);
}

function searchALiciousUrl(query) {
  const url = new URL('https://search.openfoodfacts.org/search');
  url.searchParams.set('q', query);
  url.searchParams.set('page_size', String(PAGE_SIZE));
  url.searchParams.set('langs', 'da');
  url.searchParams.set('fields', SEARCH_FIELDS);
  return url;
}

function cgiSearchUrl(query) {
  const url = new URL('https://dk.openfoodfacts.org/cgi/search.pl');
  url.searchParams.set('search_terms', query);
  url.searchParams.set('search_simple', '1');
  url.searchParams.set('action', 'process');
  url.searchParams.set('json', '1');
  url.searchParams.set('page_size', String(PAGE_SIZE));
  url.searchParams.set('lc', 'da');
  url.searchParams.set('fields', SEARCH_FIELDS);
  return url;
}

function productUrl(barcode) {
  const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}`);
  url.searchParams.set('fields', SEARCH_FIELDS);
  url.searchParams.set('lc', 'da');
  url.searchParams.set('cc', 'dk');
  return url;
}

async function fetchJson(fetchImpl, url, ErrorType) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': FOOD_SEARCH_USER_AGENT,
    },
    signal: AbortSignal.timeout(FOOD_SEARCH_TIMEOUT_MS),
  });
  const type = response.headers.get('content-type') || '';
  if (!response.ok || !type.includes('application/json')) {
    const error = new ErrorType();
    error.httpStatus = response.status;
    throw error;
  }
  return response.json();
}

async function readJson(fetchImpl, url) {
  return fetchJson(fetchImpl, url, FoodSearchError);
}

export function createFoodSearch({ fetchImpl = fetch, now = Date.now } = {}) {
  const cache = new Map();

  async function searchOpenFoodFacts(query) {
    try {
      const data = await readJson(fetchImpl, searchALiciousUrl(query));
      const hits = Array.isArray(data?.hits) ? data.hits : [];
      const suggestions = rankSuggestions(hits, query);
      // An empty hit list is a real "no results" answer. CGI is only a fallback.
      if (suggestions.length > 0 || hits.length === 0) return suggestions;
    } catch {
      // Fall through to the Danish CGI search if Search-a-licious is unavailable.
    }
    const data = await readJson(fetchImpl, cgiSearchUrl(query));
    const products = Array.isArray(data?.products) ? data.products : [];
    return rankSuggestions(products, query);
  }

  return {
    async search(rawQuery) {
      const query = String(rawQuery ?? '').trim();
      if (query.length < MIN_FOOD_QUERY) return [];
      if (query.length > MAX_FOOD_QUERY) {
        throw new FoodSearchError('Søgningen må højst være 80 tegn.');
      }
      const key = query.toLocaleLowerCase('da');
      const cached = cache.get(key);
      if (cached && now() - cached.at < CACHE_TTL_MS) return cached.suggestions;
      const suggestions = await searchOpenFoodFacts(query);
      cache.set(key, { at: now(), suggestions });
      return suggestions;
    },

    async lookup(rawBarcode) {
      const barcode = normalizeBarcode(rawBarcode);
      if (!barcode) return null;
      const cached = cache.get(`barcode:${barcode}`);
      if (cached && now() - cached.at < CACHE_TTL_MS) return cached.suggestion;
      let response;
      try {
        response = await fetchImpl(productUrl(barcode), {
          headers: {
            Accept: 'application/json',
            'User-Agent': FOOD_SEARCH_USER_AGENT,
          },
          signal: AbortSignal.timeout(FOOD_SEARCH_TIMEOUT_MS),
        });
      } catch {
        throw new FoodBarcodeError();
      }
      if (response.status === 404) {
        cache.set(`barcode:${barcode}`, { at: now(), suggestion: null });
        return null;
      }
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !type.includes('application/json')) {
        throw new FoodBarcodeError();
      }
      const data = await response.json();
      const found = Number(data?.status) === 1 && data?.product && typeof data.product === 'object';
      const suggestion = found ? mapBarcodeProduct(data.product, barcode) : null;
      cache.set(`barcode:${barcode}`, { at: now(), suggestion });
      return suggestion;
    },
  };
}
