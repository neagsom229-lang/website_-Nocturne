# Contributing to Nocturne (BEDROOM POP)

Thanks for contributing. This project is a full-stack React + Express + PostgreSQL app; keep changes small, verifiable, and consistent with existing patterns.

## Development workflow

1. **Install dependencies**
   ```sh
   npm ci
   ```
2. **Configure environment**
   ```sh
   cp .env.example .env
   # fill DATABASE_URL, JWT_SECRET (>=32 chars), and any optional API keys
   ```
3. **Apply database schema** (requires PostgreSQL / Supabase)
   ```sh
   psql "$DATABASE_URL" -f migrations.sql
   ```
4. **Run the app**
   ```sh
   npm run dev
   ```
   - Web: Vite dev server
   - API: `backend/server.js`

## Quality gates (run before PR)

```sh
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm run build          # production build
npm run test:backend   # node --test
npm run test:frontend  # vitest run
# or all at once:
npm run check
```

CI runs the same gates on push/PR to `main` against a Postgres service.

## Pull request guidelines

- **Single topic**: one logical change per PR.
- **Evidence**: include what you ran and the result (tests, build, screenshots for UI).
- **No secrets**: never commit `.env` or credentials. Use `.env.example` for new keys.
- **Migrations**: schema changes go in `db/migrations/` and must be reflected in `migrations.sql` where applicable; document rollout/rollback risk.
- **Tests**: add or update tests for behavior changes. Bug fixes should include a regression test when feasible.
- **AI assistance**: disclose AI use in the PR description. You are responsible for understanding, reviewing, and verifying every line you submit.

## Reporting issues

Use the GitHub issue templates. Include reproduction steps, expected vs actual behavior, environment, and logs/screenshots.
