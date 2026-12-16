# Nocturne

Nocturne is a full-stack media discovery and late-night listening workspace built with React + Express. It brings together movies/TV discovery, music and podcast search, playlists, library, diary/journal, and profile/social flows in one responsive web app.

## What it includes

- **Movies / TV**: TMDB-backed browse page, filters, detail pages, trailers, similar titles, and save-to-library.
- **Unified Search**: one search flow across music, podcasts, video podcasts, movies/TV, and YouTube.
- **Trending**: live trending feed across music, podcasts, and movies.
- **Library**: save and manage media items (music/podcast/movie/video) in a personal library.
- **Playlists**: create, edit, reorder, and play playlists.
- **Diary (Journal)**: nightly song/entry logging with notes, ratings, and history/stats views.
- **Auth & Profiles**: Supabase auth + server session cookie, profile/settings pages, social/follow flows.
- **Player workspace**: persistent workspace shell with global player and route navigation.

## Tech stack

- **Frontend**: React 19, TypeScript, Vite, React Router 7
- **Backend**: Node.js (>=20), Express 5 (ESM)
- **Database/Auth**: PostgreSQL + Supabase
- **Testing**: Vitest, React Testing Library, Playwright, Node test runner
- **Quality**: TypeScript (`tsc`), ESLint, Prettier

## Project structure

```text
.
├── backend/                 # Express API, routes, services, config, DB
├── src/                     # React app (routes, components, lib, styles, auth)
├── tests/                   # frontend unit tests, backend tests, Playwright e2e
├── db/migrations/           # SQL migrations
├── migrations.sql           # base schema/bootstrap
├── public/                  # static assets, icons, robots, manifest
├── Dockerfile
├── docker-compose.yml
└── render.yaml
```

## Local setup

### 1) Install

```powershell
npm install
```

### 2) Configure environment

Create `.env` in the project root (see `.env.example`). Do not commit secrets.

Required:

```env
DATABASE_URL=postgres://...
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters
```

Common:

```env
PORT=3000
API_PORT=3000
APP_URL=http://localhost:5173
CORS_ORIGIN=http://localhost:5173,http://localhost:4173
VITE_API_BASE_URL=http://localhost:3000

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=...

TMDB_API_KEY=...
YOUTUBE_API_KEY=...
YOUTUBE_MAX_RESULTS=24
```

### 3) Run locally

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Health check: http://localhost:3000/api/health

Run separately (optional):

```powershell
npm run dev:api
npm run dev:web
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Run frontend + backend together |
| `npm run dev:web` | Run Vite frontend |
| `npm run dev:api` | Run backend API |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run test` | Backend + frontend tests |
| `npm run test:backend` | Node backend tests |
| `npm run test:frontend` | Vitest frontend tests |
| `npm run test:e2e` | Playwright e2e tests |
| `npm run check` | Typecheck + lint + build + tests |

## Testing notes

- E2E tests live in `tests/e2e/`.
- Live authenticated smoke (`tests/e2e/live-auth-smoke.spec.ts`) requires:
  - `E2E_QA_EMAIL`
  - `E2E_QA_PASSWORD`
- Some integration/backend tests depend on configured database/env values.

## Deployment

- **Primary:** Render/Docker (full-stack; backend + built frontend). See `DEPLOYMENT.md` and `render.yaml`.
- Configure production env vars (DB, JWT, Supabase, TMDB/YouTube keys) before deploy.
- If deploying frontend separately, point it at a hosted API and set the real production origin for SEO meta.

## Security

- Keep API keys and secrets in environment variables only.
- Restrict/rotate provider keys (e.g. YouTube/TMDB) if exposed.
- Use HTTPS and secure cookies in production.
