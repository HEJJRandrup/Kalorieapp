import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDatabaseFromEnv } from './db.js';
import { createVision, VISION_KEY_ENV } from './vision.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;

const db = await openDatabaseFromEnv();
const vision = createVision();
const app = createApp({ db, vision, staticDir: path.join(root, 'dist') });

const server = app.listen(port, () => {
  console.log(`Kalorieapp kører på http://localhost:${port}`);
  if (!vision.isConfigured()) console.log(`${VISION_KEY_ENV} mangler: billedanalyse er slået fra.`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeAllConnections?.();
  });
}
