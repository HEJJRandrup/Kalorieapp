import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';
import { createVision } from '../server/vision.js';
import { postgresPoolOptions } from '../server/pgPool.js';

const item = { name: 'Havregryn', grams: 50, kcalPer100g: 370, proteinPer100g: 13, carbsPer100g: 59, fatPer100g: 7 };

test('hosted Postgres: migrations and meal CRUD', async (t) => {
  const connectionString = process.env.TEST_DATABASE_URL?.trim();
  if (!connectionString) {
    t.skip('TEST_DATABASE_URL not set');
    return;
  }

  let db = await openDatabase({ connectionString });
  const app = createApp({ db, vision: createVision({ env: {} }) });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  try {
    const profiles = await fetch(`${base}/profiles`).then((r) => r.json());
    assert.deepEqual(profiles.map((p) => p.name), ['Jens', 'Helle']);

    const [jens] = profiles;
    const created = await fetch(`${base}/profiles/${jens.id}/meals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Morgenmad', date: '2026-12-29', items: [item] }),
    });
    assert.equal(created.status, 201);
    const meal = await created.json();
    assert.equal(meal.totals.kcal, 185);

    const patched = await fetch(`${base}/profiles/${jens.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dailyCalorieGoal: 2500, sex: 'male', heightCm: 182, ageYears: 41, weeklyLossKg: 0.4 }),
    });
    assert.equal(patched.status, 200);
    const patchedProfile = await patched.json();
    assert.equal(patchedProfile.dailyCalorieGoal, 2500);
    assert.equal(patchedProfile.sex, 'male');

    const ingredient = await fetch(`${base}/ingredients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Fælles testdip',
        kcalPer100g: 120,
        proteinPer100g: 4,
        carbsPer100g: 8,
        fatPer100g: 7,
      }),
    });
    assert.equal(ingredient.status, 201);
    const ingredients = await fetch(`${base}/ingredients`).then((r) => r.json());
    assert.equal(ingredients.some((item) => item.name === 'Fælles testdip'), true);

    const weight = await fetch(`${base}/profiles/${jens.id}/weights`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-21', weightKg: 80.2 }),
    });
    assert.equal(weight.status, 200);
    const history = await fetch(`${base}/profiles/${jens.id}/weights`).then((r) => r.json());
    assert.equal(history[0].weightKg, 80.2);

    const updated = await fetch(`${base}/profiles/${jens.id}/meals/${meal.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Morgenmad',
        date: '2026-12-29',
        items: [{ ...item, grams: 100 }],
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).totals.kcal, 370);

    assert.equal((await fetch(`${base}/profiles/${jens.id}/meals/${meal.id}`, { method: 'DELETE' })).status, 204);
  } finally {
    server.close();
    await db.close();
  }
});

test('postgresPoolOptions strips Supabase sslmode and applies TLS without chain verification', async () => {
  const { default: pg } = await import('pg');
  const options = postgresPoolOptions(
    'postgres://u:p@db.example.supabase.co:6543/postgres?sslmode=require&supa=base-pooler.x',
  );
  assert.ok(!options.connectionString.includes('sslmode='));
  assert.ok(!options.connectionString.includes('supa='));
  const ssl = new pg.Client(options).connectionParameters.ssl;
  assert.equal(ssl.rejectUnauthorized, false);
});

test('postgresPoolOptions keeps certificate verification for Neon', async () => {
  const { default: pg } = await import('pg');
  const options = postgresPoolOptions('postgres://u:p@ep-x.neon.tech/neondb?sslmode=require');
  assert.equal(options.ssl, undefined);
  const ssl = new pg.Client(options).connectionParameters.ssl;
  assert.notEqual(ssl.rejectUnauthorized, false);
});