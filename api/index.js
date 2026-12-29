import { getServer } from '../server/bootstrap.js';

export default async function handler(req, res) {
  try {
    const { app } = await getServer({ staticDir: null });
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