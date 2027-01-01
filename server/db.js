import fs from 'node:fs';
import path from 'node:path';
import { postgresPoolOptions } from './pgPool.js';

export class DatabaseConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatabaseConfigError';
    this.status = 503;
    this.code = 'database_not_configured';
  }
}

const VERCEL_HOSTED_URL_ENV_KEYS = [
  'POSTGRES_PRISMA_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
];

/** @param {NodeJS.ProcessEnv} env @param {string} key */
function envTrimmed(env, key) {
  const value = env[key];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

/** @param {string} url */
function looksLikePostgresUrl(url) {
  return /^postgres(?:ql)?:\/\//i.test(url);
}

/** @param {NodeJS.ProcessEnv} env */
function hostedUrlFromIntegrationPrefix(env) {
  for (const [key, raw] of Object.entries(env)) {
    if (key === 'TEST_DATABASE_URL') continue;
    if (!/(?:^|_)(?:DATABASE_URL|POSTGRES_URL)$/.test(key)) continue;
    if (key === 'DATABASE_URL' || key === 'POSTGRES_URL') continue;
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (value && looksLikePostgresUrl(value)) return value;
  }
  return undefined;
}

/** @param {NodeJS.ProcessEnv} env */
function hostedUrlFromPostgresParts(env) {
  const user = envTrimmed(env, 'POSTGRES_USER');
  const password = envTrimmed(env, 'POSTGRES_PASSWORD');
  const host = envTrimmed(env, 'POSTGRES_HOST');
  const database = envTrimmed(env, 'POSTGRES_DATABASE') ?? 'postgres';
  if (!user || !password || !host) return undefined;
  const port = envTrimmed(env, 'POSTGRES_PORT') ?? '5432';
  const auth = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
  return `postgresql://${auth}@${host}:${port}/${database}?sslmode=require`;
}

/** @param {NodeJS.ProcessEnv} env */
function hostedUrlFromPgParts(env) {
  const host = envTrimmed(env, 'PGHOST');
  const user = envTrimmed(env, 'PGUSER');
  const password = envTrimmed(env, 'PGPASSWORD');
  const database = envTrimmed(env, 'PGDATABASE');
  if (!host || !user || !password || !database) return undefined;
  const port = envTrimmed(env, 'PGPORT') ?? '5432';
  const auth = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
  return `postgresql://${auth}@${host}:${port}/${database}?sslmode=require`;
}

/** @param {NodeJS.ProcessEnv} [env] */
export function resolveHostedConnectionString(env = process.env) {
  const primary = envTrimmed(env, 'DATABASE_URL') ?? envTrimmed(env, 'POSTGRES_URL');
  if (primary) return primary;
  if (!isVercelRuntime(env)) return undefined;

  for (const key of VERCEL_HOSTED_URL_ENV_KEYS) {
    const value = envTrimmed(env, key);
    if (value) return value;
  }
  const prefixed = hostedUrlFromIntegrationPrefix(env);
  if (prefixed) return prefixed;
  return hostedUrlFromPostgresParts(env) ?? hostedUrlFromPgParts(env);
}

function hostedConnectionString(env) {
  return resolveHostedConnectionString(env);
}

function isVercelRuntime(env) {
  return env.VERCEL === '1' || Boolean(env.VERCEL_ENV);
}

const MIGRATIONS = [
  {
    version: 1,
    sql: `
      create table profiles (
        id bigint generated always as identity primary key,
        name text not null check (char_length(name) between 1 and 40),
        daily_calorie_goal integer not null default 2000
          check (daily_calorie_goal between 500 and 10000),
        created_at timestamptz not null default now()
      );

      create table meals (
        id bigint generated always as identity primary key,
        profile_id bigint not null references profiles(id) on delete cascade,
        name text not null check (char_length(name) between 1 and 80),
        eaten_on date not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
      create index meals_profile_id_eaten_on_idx on meals (profile_id, eaten_on, created_at);

      create table meal_items (
        id bigint generated always as identity primary key,
        meal_id bigint not null references meals(id) on delete cascade,
        position integer not null check (position >= 0),
        name text not null check (char_length(name) between 1 and 80),
        grams numeric(7,1) not null check (grams > 0 and grams <= 5000),
        kcal_per_100g numeric(6,1) not null check (kcal_per_100g between 0 and 950),
        protein_per_100g numeric(5,1) not null check (protein_per_100g between 0 and 100),
        carbs_per_100g numeric(5,1) not null check (carbs_per_100g between 0 and 100),
        fat_per_100g numeric(5,1) not null check (fat_per_100g between 0 and 100)
      );
      create index meal_items_meal_id_idx on meal_items (meal_id, position);

      insert into profiles (name, daily_calorie_goal) values
        ('Jens', 2400),
        ('Helle', 1900);
    `,
  },
  {
    version: 2,
    sql: `
      alter table profiles enable row level security;
      alter table meals enable row level security;
      alter table meal_items enable row level security;
      alter table schema_migrations enable row level security;
    `,
  },
  {
    version: 3,
    sql: `
      alter table meal_items
        add column maengde_label text
          check (maengde_label is null or char_length(maengde_label) between 1 and 120);
    `,
  },
  {
    version: 4,
    sql: `
      alter table profiles
        add column sex text
          check (sex is null or sex in ('male', 'female')),
        add column height_cm integer
          check (height_cm is null or height_cm between 80 and 250),
        add column age_years integer
          check (age_years is null or age_years between 10 and 120),
        add column weekly_loss_kg numeric(3,1)
          check (weekly_loss_kg is null or (weekly_loss_kg >= 0 and weekly_loss_kg <= 2));

      create table custom_ingredients (
        id bigint generated always as identity primary key,
        name text not null check (char_length(name) between 1 and 80),
        kcal_per_100g numeric(6,1) not null check (kcal_per_100g between 0 and 950),
        protein_per_100g numeric(5,1) not null check (protein_per_100g between 0 and 100),
        carbs_per_100g numeric(5,1) not null check (carbs_per_100g between 0 and 100),
        fat_per_100g numeric(5,1) not null check (fat_per_100g between 0 and 100),
        created_at timestamptz not null default now()
      );
      create unique index custom_ingredients_name_ci_idx on custom_ingredients (lower(name));

      create table weight_entries (
        id bigint generated always as identity primary key,
        profile_id bigint not null references profiles(id) on delete cascade,
        weighed_on date not null,
        weight_kg numeric(4,1) not null check (weight_kg between 20 and 400),
        created_at timestamptz not null default now(),
        unique (profile_id, weighed_on)
      );

      alter table custom_ingredients enable row level security;
      alter table weight_entries enable row level security;
    `,
  },
];

async function openPostgres(connectionString) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool(postgresPoolOptions(connectionString));
  pool.on('error', (error) => {
    console.error('Postgres pool idle client error:', error);
  });
  const wrap = (client) => ({
    query: async (sql, params = []) => (await client.query(sql, params)).rows,
    exec: async (sql) => {
      await client.query(sql);
    },
  });
  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await fn(wrap(client));
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function openEmbedded(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const db = dataDir ? new PGlite(dataDir) : new PGlite();
  await db.waitReady;
  const wrap = (client) => ({
    query: async (sql, params = []) => (await client.query(sql, params)).rows,
    exec: async (sql) => {
      await client.exec(sql);
    },
  });
  return {
    ...wrap(db),
    transaction: (fn) => db.transaction((tx) => fn(wrap(tx))),
    close: () => db.close(),
  };
}

async function migrate(db) {
  await db.transaction(async (tx) => {
    await tx.query('select pg_advisory_xact_lock(4820193)');
    await tx.exec(`
      create table if not exists schema_migrations (
        version integer primary key,
        applied_at timestamptz not null default now()
      )
    `);
    const applied = new Set((await tx.query('select version from schema_migrations')).map((r) => r.version));
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      await tx.exec(migration.sql);
      await tx.query('insert into schema_migrations (version) values ($1)', [migration.version]);
    }
  });
}

export async function openDatabase({ connectionString, dataDir } = {}) {
  const db = connectionString ? await openPostgres(connectionString) : await openEmbedded(dataDir);
  try {
    await migrate(db);
  } catch (error) {
    await db.close();
    throw error;
  }
  return db;
}

export function openDatabaseFromEnv(env = process.env) {
  const connectionString = hostedConnectionString(env);
  if (isVercelRuntime(env) && !connectionString) {
    throw new DatabaseConfigError(
      'Ingen Postgres-forbindelse på Vercel: forbind databasen under Storage → Connect to Project (vælg Production) eller sæt DATABASE_URL / POSTGRES_URL. Redeploy bagefter — nye variabler først aktiv ved næste deployment.',
    );
  }
  return openDatabase({
    connectionString,
    dataDir: path.resolve(env.DATA_DIR?.trim() || './data/pglite'),
  });
}
