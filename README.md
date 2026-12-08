# Nocturne (BEDROOM POP)

Nocturne is a full-stack, music-centered social listening web app with a warm bedroom-pop aesthetic. It brings together music discovery, podcasts, movies/TV, a song diary, playlists, profiles, and unified search in one React + Express product.

> A quiet place for the night — demos, diary entries, watchlists, and shared listening in one workspace.

---

## Product Overview

| Area | What it does |
|---|---|
| **Home / Tapes** | Music-first landing/feed with discovery shelves and playback entry points. |
| **Search** | Unified search across music, podcasts, video podcasts, movies/TV, audiobooks, and suggestions. |
| **Movies / TV** | TMDB-backed storefront (`/movies`) with hero, rows, filters, detail pages, trailers, similar titles, and save-to-library. |
| **Podcasts** | Show/episode browsing, saved episodes, and podcast detail pages. |
| **Song Diary** | Nightly check-in, mood/note/rating, per-night entry history, stats/year heatmap (53-week view), and scroll-preserving navigation. |
| **Library / Playlists** | Saved media, playlist CRUD, playlist detail, and public playlist discovery. |
| **Social / Lowlight** | Profiles, matches, chat, and community/feed surfaces. |
| **Auth** | Supabase auth + HTTP-only signed JWT session cookie, email verification/reset flows. |

---

## Design & Architecture

### Experience Design

- **Visual direction:** intimate “bedroom pop” UI (warm dark surfaces, soft amber accents, vinyl/player metaphors, calm typography).
- **Interaction model:** persistent workspace shell (left nav + top bar + content + player dock) so media continues while navigating.
- **Resilience UX:** skeleton/loading states, explicit error/retry states, disabled/empty states, and no-crash fallbacks for slow/offline API responses.
- **Accessibility:** keyboard/focus management (command palette, dialogs/drawers), semantic headings/labels, axe checks in e2e coverage.

### System Architecture

```text
┌─────────────────────────────────────────────────────────────────────┐
│ React 19 + TypeScript + Vite (SPA)                                  │
│ Routes (lazy) ──> Workspace/UI ──> Feature components               │
│      │                 │                    │                       │
│      │                 │                    └─ Player/Queue/Diary   │
│      │                 └─ Auth/Theme/Command Palette/Toasts         │
│      └─ lib/*Api.ts clients (fetch, credentials: include)           │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ /api/* (same-origin or VITE_API_URL)
┌───────────────────────────────▼─────────────────────────────────────┐
│ Express 5 (Node ESM)                                                │
│ middleware: helmet, cors, cookies, json, rate-limit, auth           │
│ routes: auth, music, podcasts, movies, search, discover,            │
│         playlists, library/social/users, journal                    │
│ services: mediaSearch, config/db bootstrap, external providers      │
└───────────────┬───────────────────────────────┬─────────────────────┘
                │                               │
     ┌──────────▼──────────┐          ┌────────▼────────┐
     │ PostgreSQL (Supabase│          │ External APIs   │
     │ pooler / local PG)  │          │ TMDB, YouTube,  │
     │ users/sessions/     │          │ iTunes/feeds,   │
     │ journal/playlists/  │          │ Supabase Auth   │
     │ library/social/cache│          └─────────────────┘
     └─────────────────────┘
```

### Request/State Flow

```text
User action
  -> React route/component
    -> lib/*Api.ts request
      -> Express route + auth/rate-limit
        -> PostgreSQL / external provider / cache
      <- JSON response (or degraded/typed error)
    <- UI state update (loading | success | empty | error)
  -> Player/Diary/Toast/Navigation side effects
```

### Key Design Decisions

- **Same-origin API by default** (`/api`), optional split deployment via `VITE_API_URL`.
- **Server-side sessions** with HTTP-only cookie (`bp_session`) + DB-backed session records.
- **Graceful degradation** for external providers (cached/degraded responses instead of hard crashes where possible).
- **DB-gated integration tests** run only when `TEST_DATABASE_URL` is set; skipped safely otherwise.
- **Delete journal guard:** rejects temp IDs; real `j-YYYY-MM-DD` IDs are allowed and ownership is enforced (`user_id` scoped delete).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, React Router 7
- **Backend:** Node.js (>=20), Express 5, ESM
- **Database:** PostgreSQL (Supabase pooler or local/disposable Postgres)
- **Auth:** Supabase Auth + JWT/session cookie
- **Testing:** Vitest, React Testing Library, Playwright (+ axe), Node test runner (`node --test`)
- **Quality:** TypeScript (`tsc`), ESLint, Prettier
- **Deploy:** Docker / Docker Compose / Render (`render.yaml`)

---

## Project Structure

```text
.
├─ backend/
│  ├─ server.js                 # Express app, middleware, core APIs, static serving
│  ├─ config.js                 # Env validation/startup config
│  ├─ db.js / dbConfig.js       # PostgreSQL connection + SSL/config
│  ├─ mediaSearch.js            # Unified media search helpers
│  └─ routes/                   # auth, movies, music, podcasts, playlists, discover, search, social, users
├─ src/
│  ├─ App.tsx                   # Lazy route map
│  ├─ routes/                   # Feature pages (tapes, diary, static/podcasts, lowlight, movies, settings...)
│  ├─ components/               # Workspace shell, player, movie UI, command palette, icons
│  ├─ lib/                      # API clients, hooks, playback router, diary/journal utilities
│  ├─ auth/                     # Auth context/routes
│  └─ styles/                   # Global/theme styles
├─ tests/                       # Vitest + node tests + Playwright e2e
├─ db/migrations/               # Incremental SQL migrations
├─ migrations.sql               # Base schema/migration bootstrap
├─ docker-compose.yml
├─ Dockerfile
└─ .github/workflows/ci.yml
```

---

## Quick Start

### Prerequisites

- Node.js 20+ (22 recommended)
- npm 10+
- PostgreSQL (Supabase or local)

### Install

```bash
npm ci
```

### Configure environment

```bash
cp .env.example .env
```

Set at minimum:

```env
DATABASE_URL=postgres://user:password@host:5432/dbname
JWT_SECRET=replace-with-a-random-secret-of-at-least-32-characters
APP_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:5173,http://localhost:4173
```

Optional but common: `TMDB_API_KEY`, `YOUTUBE_API_KEY`, Supabase keys, `RESEND_API_KEY`.

### Run locally (dev)

```bash
npm run dev
```

- Web: Vite dev server
- API: `backend/server.js`

### Build + run production-style

```bash
npm run build
npm start
```

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Run web + API together |
| `npm run dev:web` | Vite frontend only |
| `npm run dev:api` | Express API only |
| `npm run build` | Typecheck + Vite build |
| `npm start` | Run production server (`backend/server.js`) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run test` | Backend + frontend tests |
| `npm run test:backend` | Node tests (`tests/*.test.js`) |
| `npm run test:frontend` | Vitest |
| `npm run test:e2e` | Playwright e2e |
| `npm run check` | typecheck + lint + build + tests |

---

## Testing & Quality (Exact)

### 1) Static / unit / integration

```bash
npx tsc --noEmit
npm run test:frontend
npm run test:backend
```

DB-gated backend tests (safe, disposable DB only):

```bash
# PowerShell
$env:TEST_DATABASE_URL="postgres://USER:PASS@HOST:5432/SCRATCH_DB"
npm run test:backend
Remove-Item Env:TEST_DATABASE_URL
```

### 2) E2E (Playwright)

```bash
npm run test:e2e -- --workers=1
```

### 3) Local smoke (real server + scratch DB)

```bash
# start disposable postgres (Docker) + apply migrations.sql
# run server with DATABASE_URL/JWT_SECRET/APP_URL set
# smoke: /api/health, signup/signin/me, journal create/list/delete, search validation, SPA routes
```

### Quality gates (Musk 5-step)

1. **Make requirements less dumb** — define “ready” as: build passes, tests pass, core flows work, errors are visible/non-crashing.
2. **Delete the part/process** — remove flaky/redundant checks; keep focused tests and one real smoke path.
3. **Simplify & optimize** — small deterministic mocks, stable selectors, scoped retries (goto/reload only), narrow console ignore (`ERR_ABORTED` only).
4. **Accelerate cycle time** — run targeted checks first, then full suites; use disposable DB container for DB-gated tests.
5. **Automate** — CI (`.github/workflows/ci.yml`) runs typecheck, lint, migrations, build, backend+frontend tests.

---

## CI

GitHub Actions workflow: `.github/workflows/ci.yml`

- Node 22
- Postgres 16 service
- Applies `migrations.sql`
- Runs: typecheck, lint, build, backend tests (`TEST_DATABASE_URL`), frontend tests

---

## Deployment

- **Render:** see `render.yaml` and `DEPLOYMENT.md`
- **Docker:** `Dockerfile` / `docker-compose.yml`
- Production server serves API and built frontend (same-origin model supported).

---

## Notes / Operational Safety

- Never point `TEST_DATABASE_URL` at a real/production/POS database. Use a disposable scratch DB.
- `.env` files contain secrets; do not commit them.
- If external media providers are unconfigured, some features degrade gracefully; core app/auth/diary flows should still run.
