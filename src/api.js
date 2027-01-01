const ANALYZE_TIMEOUT_MS = 90_000;

function isAnalyzeTimeout(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError';
}

async function request(path, { method = 'GET', body, timeoutMs } = {}) {
  let response;
  try {
    const init = {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    };
    if (timeoutMs) init.signal = AbortSignal.timeout(timeoutMs);
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (timeoutMs && isAnalyzeTimeout(error)) {
      throw new Error('Analysen tog for lang tid. Vent et øjeblik og prøv igen.');
    }
    if (timeoutMs) {
      throw new Error(
        'Serveren svarede ikke på billedanalysen. Tjek forbindelsen, og tryk «Prøv igen».',
      );
    }
    throw new Error('Ingen forbindelse til serveren. Tjek dit internet.');
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'API\'et svarer ikke som forventet på denne adresse. Tjek at serveren kører, eller at Vercel er sat op med /api og DATABASE_URL (Neon/Supabase).',
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || 'Noget gik galt. Prøv igen.');
    error.code = data?.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export const api = {
  status: () => request('/status'),
  profiles: () => request('/profiles'),
  profile: (id) => request(`/profiles/${id}`),
  createProfile: (body) => request('/profiles', { method: 'POST', body }),
  updateProfile: (id, body) => request(`/profiles/${id}`, { method: 'PATCH', body }),
  deleteProfile: (id) => request(`/profiles/${id}`, { method: 'DELETE' }),
  ingredients: () => request('/ingredients'),
  saveIngredient: (body) => request('/ingredients', { method: 'POST', body }),
  searchFoods: (query) => request(`/food-search?q=${encodeURIComponent(query)}`),
  lookupBarcode: (code) => request(`/food-barcode?code=${encodeURIComponent(code)}`),
  weights: (profileId) => request(`/profiles/${profileId}/weights`),
  saveWeight: (profileId, body) => request(`/profiles/${profileId}/weights`, { method: 'PUT', body }),
  meals: (profileId, date) => request(`/profiles/${profileId}/meals?date=${date}`),
  meal: (profileId, mealId) => request(`/profiles/${profileId}/meals/${mealId}`),
  createMeal: (profileId, body) => request(`/profiles/${profileId}/meals`, { method: 'POST', body }),
  updateMeal: (profileId, mealId, body) => request(`/profiles/${profileId}/meals/${mealId}`, { method: 'PUT', body }),
  deleteMeal: (profileId, mealId) => request(`/profiles/${profileId}/meals/${mealId}`, { method: 'DELETE' }),
  analyze: (image) =>
    request('/analyze', { method: 'POST', body: { image }, timeoutMs: ANALYZE_TIMEOUT_MS }),
};
