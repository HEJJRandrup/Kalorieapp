import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabaseFromEnv } from './db.js';
import { createVision } from './vision.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @type {{ app: import('express').Express; db: Awaited<ReturnType<typeof openDatabaseFromEnv>>; vision: ReturnType<typeof createVision> } | null} */
let cached = null;
/** @type {Promise<typeof cached> | null} */
let initializing = null;

/**
 * @param {{ staticDir?: string | null; env?: NodeJS.ProcessEnv }} [options]
 */
export async function getServer({ staticDir, env } = {}) {
  if (cached) return cached;
  if (!initializing) {
    initializing = (async () => {
      const db = await openDatabaseFromEnv(env);
      const vision = createVision({ env });
      const resolvedStatic =
        staticDir === undefined ? path.join(root, 'dist') : staticDir;
      const app = createApp({
        db,
        vision,
        staticDir: resolvedStatic,
      });
      return { app, db, vision };
    })().then(
      (server) => {
        cached = server;
        initializing = null;
        return server;
      },
      (error) => {
        initializing = null;
        throw error;
      },
    );
  }
  return initializing;
}