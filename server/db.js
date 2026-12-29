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

function hostedConnectionString(env) {
  return env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || undefined;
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
      'DATABASE_URL mangler i Vercel. Tilføj Neon eller Supabase fra Storage-fanen i Vercel Marketplace, kopiér connection string (ved Supabase: transaction pooler), sæt DATABASE_URL under Project → Settings → Environment Variables, og deploy igen.',
    );
  }
  return openDatabase({
    connectionString,
    dataDir: path.resolve(env.DATA_DIR?.trim() || './data/pglite'),
  });
}
