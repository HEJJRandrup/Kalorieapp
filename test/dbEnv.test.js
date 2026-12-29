import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseConfigError, openDatabaseFromEnv, resolveHostedConnectionString } from '../server/db.js';

const vercel = { VERCEL: '1' };

test('resolveHostedConnectionString prefers pooled DATABASE_URL', () => {
  const url = resolveHostedConnectionString({
    DATABASE_URL: ' postgres://pool/db ',
    POSTGRES_URL: 'postgres://other/db',
  });
  assert.equal(url, 'postgres://pool/db');
});

test('resolveHostedConnectionString reads only DATABASE_URL and POSTGRES_URL locally', () => {
  assert.equal(
    resolveHostedConnectionString({ POSTGRES_URL: 'postgres://pooled/db' }),
    'postgres://pooled/db',
  );
  assert.equal(
    resolveHostedConnectionString({
      PGHOST: 'ep-x.neon.tech',
      PGUSER: 'u',
      PGPASSWORD: 'p',
      PGDATABASE: 'neondb',
    }),
    undefined,
  );
  assert.equal(
    resolveHostedConnectionString({
      POSTGRES_URL_NON_POOLING: 'postgres://direct/db',
    }),
    undefined,
  );
});

test('resolveHostedConnectionString uses Vercel fallbacks only on Vercel', () => {
  assert.equal(
    resolveHostedConnectionString({
      ...vercel,
      POSTGRES_URL_NON_POOLING: 'postgres://direct/db',
    }),
    'postgres://direct/db',
  );
});

test('resolveHostedConnectionString ignores TEST_DATABASE_URL when scanning prefixes', () => {
  assert.equal(
    resolveHostedConnectionString({
      ...vercel,
      TEST_DATABASE_URL: 'postgres://test-only/db',
    }),
    undefined,
  );
  assert.equal(
    resolveHostedConnectionString({
      ...vercel,
      NEON_DATABASE_URL: 'postgres://prefixed/db',
    }),
    'postgres://prefixed/db',
  );
});

test('resolveHostedConnectionString builds URL from POSTGRES_* parts on Vercel', () => {
  const url = resolveHostedConnectionString({
    ...vercel,
    POSTGRES_USER: 'postgres',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_HOST: 'db.example.supabase.co',
    POSTGRES_PORT: '6543',
    POSTGRES_DATABASE: 'postgres',
  });
  assert.equal(
    url,
    'postgresql://postgres:secret@db.example.supabase.co:6543/postgres?sslmode=require',
  );
});

test('resolveHostedConnectionString builds Neon URL from PG* parts on Vercel', () => {
  const url = resolveHostedConnectionString({
    ...vercel,
    PGHOST: 'ep-x.neon.tech',
    PGPORT: '6432',
    PGUSER: 'u',
    PGPASSWORD: 'p',
    PGDATABASE: 'neondb',
  });
  assert.equal(url, 'postgresql://u:p@ep-x.neon.tech:6432/neondb?sslmode=require');
});

test('requires a hosted connection string on Vercel', () => {
  assert.throws(
    () => openDatabaseFromEnv({ VERCEL: '1', DATABASE_URL: '', POSTGRES_URL: '' }),
    DatabaseConfigError,
  );
});