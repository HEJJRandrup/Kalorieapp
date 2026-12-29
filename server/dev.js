import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './app.js';
import { openDatabaseFromEnv } from './db.js';
import { createVision } from './vision.js';

const port = Number(process.env.PORT) || 3000;
const db = await openDatabaseFromEnv();
const api = createApp({ db, vision: createVision() });

const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
const app = express();
app.use((req, res, next) => (req.path.startsWith('/api') ? api(req, res, next) : vite.middlewares(req, res, next)));

const server = app.listen(port, () => console.log(`Kalorieapp (dev) kører på http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await vite.close();
      await db.close();
      process.exit(0);
    });
    server.closeAllConnections?.();
  });
}
