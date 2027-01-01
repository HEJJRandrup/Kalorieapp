# Kalorieapp

A mobile-friendly Danish PWA for tracking calories and meals. Each person has their own profile with a daily calorie goal and meal history.

## Run locally

Requires Node.js 22.9 or newer.

```bash
npm install
npm run build
npm start
```

The app is served at http://localhost:3000. For development with hot reload, run `npm run dev`.

Run the tests with `npm test`.

## Deploy on Vercel

Vite builds the static UI to `dist`, and `api/index.js` runs the Express API as a serverless function. `vercel.json` rewrites `/api/*` to that function.

**Database:** Vercel has no persistent disk. In the Vercel dashboard, open **Storage** and add **Neon** or **Supabase** from the Marketplace (free tiers are available). Copy the Postgres connection string into `DATABASE_URL` (or `POSTGRES_URL`) under **Project → Settings → Environment Variables**. For **Supabase**, use the **transaction pooler** connection string. Without a database URL the API returns HTTP 503 with a Danish error on the front page.

`GEMINI_API_KEY` remains optional; manual meal entry works without it.

## Photo analysis

Photos are resized in the browser (max width 1024 px) and sent to `POST /api/analyze`. The server calls Google Gemini (`gemini-3.8-flash` by default) with structured JSON (`varer` with keys `navn`, `maengde`, `kalorier`, `naeringsstoffer`). Items are stored as grams plus nutrition per 100 g (with optional persisted `maengdeLabel`) so saved meals and weight editing keep working; the UI also shows the AI maengde label.

Set the key on the server only. It is never sent to the browser.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Google Gemini API key for photo analysis. |
| `GEMINI_MODEL` | Optional primary vision model. Defaults to `gemini-3.8-flash` (first attempt, ~35 s timeout). |
| `GEMINI_FALLBACK_MODEL` | Optional model for one retry after timeout or Gemini HTTP 500/503. Defaults to `gemini-3.5-flash-lite`. Set to an empty value to disable the retry. |

Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY`, then restart the server. Without a key the app still works, and ingredients are added and edited manually.

## Data storage

Profiles, goals, meals, shared custom ingredients and per-profile weight history are stored in Postgres.

- By default the server uses an embedded Postgres database (PGlite) in `DATA_DIR`, which defaults to `./data/pglite`.
- Set `DATABASE_URL` to use a hosted Postgres database instead. Use this on hosts without a persistent disk.

The schema is created on startup. Jens and Helle are added as the first profiles, and more profiles can be added from the start screen.

## PWA

The app has a web app manifest and a service worker, and can be installed on a phone when served over HTTPS or from localhost.

## Access

The app has no login. Anyone who can reach the server can see and change the profiles, so run it on a private network or behind access control.
