import { getServer } from '../server/bootstrap.js';

export function runExpress(app, req, res) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    res.on('finish', finish);
    res.on('close', finish);
    app(req, res, (error) => {
      if (settled) return;
      if (error) {
        settled = true;
        reject(error);
        return;
      }
      if (!res.headersSent) {
        res.status(404).json({ error: 'Ikke fundet.', code: 'not_found' });
      }
    });
  });
}

export default async function handler(req, res) {
  try {
    const { app } = await getServer({ staticDir: null });
    await runExpress(app, req, res);
  } catch (error) {
    console.error(error);
    const message =
      error?.name === 'DatabaseConfigError'
        ? error.message
        : 'Noget gik galt. Prøv igen.';
    const code = error?.code ?? 'server_error';
    const status = error?.status ?? 500;
    if (!res.headersSent) {
      res.status(status).json({ error: message, code });
    }
  }
}