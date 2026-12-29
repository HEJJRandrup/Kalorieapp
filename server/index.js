import { getServer } from './bootstrap.js';
import { VISION_KEY_ENV } from './vision.js';

const port = Number(process.env.PORT) || 3000;

const { app, db, vision } = await getServer();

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
