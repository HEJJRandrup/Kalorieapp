import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseConfigError, openDatabaseFromEnv, resolveHostedConnectionString } from '../server/db.js';

test('resolveHostedConnectionString prefers pooled DATABASE_URL', () => {
  const url = resolveHostedConnectionString({
    DATABASE_URL: ' postgres://pool/db ',
    POSTGRES_URL: 'postgres://other/db',
  });
  assert.equal(url, 'postgres://pool/db');
});

test('resolveHostedConnectionString falls back to POSTGRES_URL and unpooled vars', () => {
  assert.equal(
    resolveHostedConnectionString({ POSTGRES_URL: 'postgres://pooled/db' }),
    'postgres://pooled/db',
  );
  assert.equal(
    resolveHostedConnectionString({ POSTGRES_URL_NON_POOLING: 'postgres://direct/db' }),
    'postgres://direct/db',
  );
});

test('resolveHostedConnectionString reads prefixed integration variables', () => {
  const url = resolveHostedConnectionString({
    NEON_DATABASE_URL: 'postgres://prefixed/db',
    DATABASE_URL: '',
  });
  assert.equal(url, 'postgres://prefixed/db');
});

test('resolveHostedConnectionString builds Supabase pooler URL from parts', () => {
  const url = resolveHostedConnectionString({
    POSTGRES_USER: 'postgres.abcdef',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_POOLER_HOST: 'aws-0-eu.pooler.supabase.com',
    POSTGRES_DATABASE: 'postgres',
  });
  assert.equal(
    url,
    'postgresql://postgres.abcdef:secret@aws-0-eu.pooler.supabase.com:6543/postgres?sslmode=require',
  );
});

test('resolveHostedConnectionString builds Neon URL from PG* parts', () => {
  const url = resolveHostedConnectionString({
    PGHOST: 'ep-x.neon.tech',
    PGUSER: 'u',
    PGPASSWORD: 'p',
    PGDATABASE: 'neondb',
  });
  assert.equal(url, 'postgresql://u:p@ep-x.neon.tech:5432/neondb?sslmode=require');
});

test('requires a hosted connection string on Vercel', () => {
  assert.throws(
    () => openDatabaseFromEnv({ VERCEL: '1', DATABASE_URL: '', POSTGRES_URL: '' }),
    DatabaseConfigError,
  );
});