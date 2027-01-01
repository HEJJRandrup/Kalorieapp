import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { DatabaseConfigError, openDatabase, openDatabaseFromEnv } from '../server/db.js';
import { createVision } from '../server/vision.js';

let db;
let server;
let base;

const foodSearch = {
  search: async (query) => {
    if (query === 'fejl') throw new Error('offline');
    if (query === 'ukendtxyz') return [];
    if (query.toLocaleLowerCase('da').includes('leverpostej')) {
      return [
        {
          name: 'Grovhakket leverpostej (Stryhns)',
          kcalPer100g: 239,
          proteinPer100g: 13,
          carbsPer100g: 5.4,
          fatPer100g: 18,
        },
      ];
    }
    return [];
  },
  lookup: async (barcode) => {
    if (barcode === '0000000000000') throw new Error('offline');
    if (barcode === '5700426123456') return null;
    if (barcode === '5700426101019') {
      return {
        name: 'Sødmælk (Arla)',
        kcalPer100g: 63,
        proteinPer100g: 3.4,
        carbsPer100g: 4.8,
        fatPer100g: 3.5,
      };
    }
    return null;
  },
};

before(async () => {
  db = await openDatabase();
  const app = createApp({ db, vision: createVision({ env: {} }), foodSearch });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server.close();
  await db.close();
});

async function call(pathname, method = 'GET', body) {
  const res = await fetch(base + pathname, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

const item = { name: 'Havregryn', grams: 50, kcalPer100g: 370, proteinPer100g: 13, carbsPer100g: 59, fatPer100g: 7 };

test('seeds Jens and Helle and allows more profiles', async () => {
  const { body } = await call('/profiles');
  assert.deepEqual(body.map((p) => p.name), ['Jens', 'Helle']);
  const created = await call('/profiles', 'POST', { name: 'Mette', dailyCalorieGoal: 2100 });
  assert.equal(created.status, 201);
  assert.equal((await call('/profiles')).body.length, 3);
  assert.equal((await call(`/profiles/${created.body.id}`, 'DELETE')).status, 204);
});

test('updates a profile goal independently', async () => {
  const [jens, helle] = (await call('/profiles')).body;
  const res = await call(`/profiles/${jens.id}`, 'PATCH', { dailyCalorieGoal: 2600 });
  assert.equal(res.body.dailyCalorieGoal, 2600);
  assert.equal((await call(`/profiles/${helle.id}`)).body.dailyCalorieGoal, helle.dailyCalorieGoal);
  assert.equal((await call(`/profiles/${jens.id}`, 'PATCH', { dailyCalorieGoal: 10 })).status, 400);
});

test('stores meals per profile and computes totals', async () => {
  const [jens, helle] = (await call('/profiles')).body;
  const created = await call(`/profiles/${jens.id}/meals`, 'POST', { name: 'Morgenmad', date: '2026-12-29', items: [item] });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body.totals, { kcal: 185, protein: 6.5, carbs: 29.5, fat: 3.5 });

  const id = created.body.id;
  assert.equal((await call(`/profiles/${jens.id}/meals?date=2026-12-29`)).body.length, 1);
  assert.equal((await call(`/profiles/${helle.id}/meals?date=2026-12-29`)).body.length, 0);
  assert.equal((await call(`/profiles/${helle.id}/meals/${id}`)).status, 404);
  assert.equal((await call(`/profiles/${helle.id}/meals/${id}`, 'DELETE')).status, 404);

  const updated = await call(`/profiles/${jens.id}/meals/${id}`, 'PUT', {
    name: 'Morgenmad',
    date: '2026-12-29',
    items: [{ ...item, grams: 100 }],
  });
  assert.equal(updated.body.totals.kcal, 370);
  assert.equal((await call(`/profiles/${jens.id}/meals/${id}`, 'DELETE')).status, 204);
});

test('stores optional maengde label on meal items', async () => {
  const [jens] = (await call('/profiles')).body;
  const created = await call(`/profiles/${jens.id}/meals`, 'POST', {
    name: 'Morgenmad',
    date: '2026-12-29',
    items: [{ ...item, maengdeLabel: '50 g havregryn' }],
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.items[0].maengdeLabel, '50 g havregryn');
  const loaded = await call(`/profiles/${jens.id}/meals/${created.body.id}`);
  assert.equal(loaded.body.items[0].maengdeLabel, '50 g havregryn');
  await call(`/profiles/${jens.id}/meals/${created.body.id}`, 'DELETE');
});

test('rejects invalid meals', async () => {
  const [jens] = (await call('/profiles')).body;
  assert.equal((await call(`/profiles/${jens.id}/meals`, 'POST', { name: 'X', date: '2026-12-29', items: [] })).status, 400);
  assert.equal(
    (await call(`/profiles/${jens.id}/meals`, 'POST', { name: 'Snack', date: '2026-12-29', items: [item] })).status,
    400,
  );
  assert.equal((await call(`/profiles/${jens.id}/meals?date=2026-02-31`)).status, 400);
});

test('accepts each meal type', async () => {
  const [jens] = (await call('/profiles')).body;
  for (const name of ['Morgenmad', 'Frokost', 'Aftensmad', 'Mellemmåltid']) {
    const created = await call(`/profiles/${jens.id}/meals`, 'POST', { name, date: '2026-12-28', items: [item] });
    assert.equal(created.status, 201, name);
    assert.equal(created.body.name, name);
    assert.equal((await call(`/profiles/${jens.id}/meals/${created.body.id}`, 'DELETE')).status, 204);
  }
});

test('searches Open Food Facts through the server and keeps manual create available', async () => {
  const found = await call('/food-search?q=leverpostej');
  assert.equal(found.status, 200);
  assert.equal(found.body.suggestions[0].name, 'Grovhakket leverpostej (Stryhns)');
  assert.equal(found.body.suggestions[0].kcalPer100g, 239);
  assert.deepEqual((await call('/food-search?q=ka')).body.suggestions, []);
  assert.deepEqual((await call('/food-search?q=ukendtxyz')).body.suggestions, []);
  const failed = await call('/food-search?q=fejl');
  assert.equal(failed.status, 502);
  assert.equal(failed.body.code, 'food_search_failed');
  assert.match(failed.body.error, /oprette varen selv/);
  assert.equal((await call(`/food-search?q=${'a'.repeat(81)}`)).status, 400);
});

test('looks up a barcode through the server and keeps manual create available', async () => {
  const found = await call('/food-barcode?code=5700426101019');
  assert.equal(found.status, 200);
  assert.equal(found.body.barcode, '5700426101019');
  assert.equal(found.body.suggestion.name, 'Sødmælk (Arla)');
  assert.equal(found.body.suggestion.kcalPer100g, 63);
  const spaced = await call('/food-barcode?code=5700-4261-01019');
  assert.equal(spaced.body.suggestion.name, 'Sødmælk (Arla)');
  const missing = await call('/food-barcode?code=5700426123456');
  assert.equal(missing.status, 200);
  assert.equal(missing.body.suggestion, null);
  const invalid = await call('/food-barcode?code=123');
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /8 til 14 cifre/);
  const failed = await call('/food-barcode?code=0000000000000');
  assert.equal(failed.status, 502);
  assert.equal(failed.body.code, 'food_barcode_failed');
  assert.match(failed.body.error, /oprette varen selv/);
});

test('saves custom ingredients for every profile', async () => {
  const created = await call('/ingredients', 'POST', {
    name: 'Helles rugbrød',
    kcalPer100g: 198,
    proteinPer100g: 6.2,
    carbsPer100g: 35,
    fatPer100g: 1.8,
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Helles rugbrød');
  const listed = await call('/ingredients');
  assert.equal(listed.body.some((item) => item.name === 'Helles rugbrød' && item.kcalPer100g === 198), true);

  const again = await call('/ingredients', 'POST', {
    name: 'helles rugbrød',
    kcalPer100g: 200,
    proteinPer100g: 6,
    carbsPer100g: 36,
    fatPer100g: 2,
  });
  assert.equal(again.body.id, created.body.id);
  assert.equal(again.body.kcalPer100g, 200);
});

test('stores profile sex, calculated inputs and weight history', async () => {
  const [jens, helle] = (await call('/profiles')).body;
  const patched = await call(`/profiles/${jens.id}`, 'PATCH', {
    sex: 'male',
    heightCm: 180,
    ageYears: 40,
    weeklyLossKg: 0.5,
    dailyCalorieGoal: 1829,
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.sex, 'male');
  assert.equal(patched.body.heightCm, 180);
  assert.equal(patched.body.dailyCalorieGoal, 1829);
  assert.equal((await call(`/profiles/${helle.id}`)).body.sex, helle.sex ?? null);

  const first = await call(`/profiles/${jens.id}/weights`, 'PUT', { date: '2026-12-20', weightKg: 82.4 });
  assert.equal(first.status, 200);
  assert.equal(first.body.weightKg, 82.4);
  const second = await call(`/profiles/${jens.id}/weights`, 'PUT', { date: '2026-12-27', weightKg: 81.6 });
  assert.equal(second.body.date, '2026-12-27');
  const updatedSameDay = await call(`/profiles/${jens.id}/weights`, 'PUT', { date: '2026-12-27', weightKg: 81.5 });
  assert.equal(updatedSameDay.body.weightKg, 81.5);

  const history = await call(`/profiles/${jens.id}/weights`);
  assert.deepEqual(
    history.body.map((entry) => [entry.date, entry.weightKg]),
    [
      ['2026-12-27', 81.5],
      ['2026-12-20', 82.4],
    ],
  );
  assert.equal((await call(`/profiles/${jens.id}`)).body.latestWeightKg, 81.5);
  assert.equal((await call(`/profiles/${helle.id}/weights`)).body.length, 0);
  assert.equal((await call(`/profiles/${jens.id}/weights`, 'PUT', { date: '2026-12-27', weightKg: 5 })).status, 400);
});

test('reports missing vision key', async () => {
  const status = await call('/status');
  assert.deepEqual(status.body, { visionEnabled: false, visionKeyName: 'GEMINI_API_KEY' });
  const res = await call('/analyze', 'POST', { image: 'data:image/jpeg;base64,AAAA' });
  assert.equal(res.status, 503);
  assert.equal(res.body.code, 'vision_not_configured');
});

test('requires a Postgres URL on Vercel', () => {
  assert.throws(
    () => openDatabaseFromEnv({ VERCEL: '1', DATABASE_URL: '', POSTGRES_URL: '' }),
    DatabaseConfigError,
  );
});

test('embedded database persists across restarts', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalorie-'));
  try {
    let disk = await openDatabase({ dataDir: dir });
    await disk.query("insert into profiles (name) values ('Test')");
    await disk.close();
    disk = await openDatabase({ dataDir: dir });
    const rows = await disk.query('select name from profiles order by id');
    assert.deepEqual(rows.map((r) => r.name), ['Jens', 'Helle', 'Test']);
    await disk.query(
      `insert into custom_ingredients (name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g)
       values ('Gemt vare', 100, 1, 2, 3)`,
    );
    await disk.query(`insert into weight_entries (profile_id, weighed_on, weight_kg) values (1, '2026-12-22', 79.5)`);
    await disk.close();
    disk = await openDatabase({ dataDir: dir });
    const saved = await disk.query(`select name from custom_ingredients where lower(name) = 'gemt vare'`);
    assert.equal(saved[0].name, 'Gemt vare');
    const weights = await disk.query(`select weight_kg from weight_entries where profile_id = 1`);
    assert.equal(Number(weights[0].weight_kg), 79.5);
    await disk.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
