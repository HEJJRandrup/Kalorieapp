import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabaseFromEnv } from './db.js';
import { createVision } from './vision.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @type {{ app: import('express').Express; db: Awaited<ReturnType<typeof openDatabaseFromEnv>>; vision: ReturnType<typeof createVision> } | null} */
let cached = null;

/**
 * @param {{ staticDir?: string | null; env?: NodeJS.ProcessEnv }} [options]
 */
export async function getServer({ staticDir, env } = {}) {
  if (cached) return cached;
  const db = await openDatabaseFromEnv(env);
  const vision = createVision({ env });
  const resolvedStatic =
    staticDir === undefined ? path.join(root, 'dist') : staticDir;
  const app = createApp({
    db,
    vision,
    staticDir: resolvedStatic,
  });
  cached = { app, db, vision };
  return cached;
}

export async function resetServerForTests() {
  if (cached) {
    await cached.db.close();
    cached = null;
  }
}