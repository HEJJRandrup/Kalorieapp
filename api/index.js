import { getServer } from '../server/bootstrap.js';

/** @type {import('express').Express | null} */
let app;

export default async function handler(req, res) {
  try {
    if (!app) {
      app = (await getServer({ staticDir: null })).app;
    }
    return app(req, res);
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