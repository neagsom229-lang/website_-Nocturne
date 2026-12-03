// tests/auth-rate-limit.test.js
//
// Regression for the console errors:
//   GET /api/auth/me            429 (Too Many Requests)
//   GET /api/auth/signin/google 429 (Too Many Requests)
//
// The old authLimiter charged EVERY /api/auth request (20 per 15 min) to one
// shared credential budget, so session probes and OAuth redirect starts
// starved real sign-ins. Safe GETs must never be rate limited by it, while
// credential POSTs must stay limited.
import assert from 'node:assert/strict';
import test from 'node:test';

// Placeholder Supabase env must be set BEFORE the auth router module graph
// loads (dotenv never overrides pre-set values) so the OAuth start handler
// uses the built-in mock client instead of the network.
process.env.SUPABASE_URL = 'https://placeholder.supabase.co';
process.env.SUPABASE_ANON_KEY = 'placeholder-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'placeholder-service-role-key';

const { default: express } = await import('express');
const { default: cookieParser } = await import('cookie-parser');
const { createAuthLimiter } = await import('../backend/lib/authLimiter.js');
const { createAuthRouter } = await import('../backend/routes/authSupabase.js');

const stubDatabase = {
  prepare: () => ({
    get: async () => null,
    all: async () => [],
    run: async () => ({ rows: [] }),
  }),
};

async function startApp() {
  const app = express();
  app.use(cookieParser());
  app.use(
    '/api/auth',
    createAuthLimiter(),
    createAuthRouter({
      database: stubDatabase,
      cookieOptions: { httpOnly: true, path: '/' },
      sessionCookie: 'nocturne_session',
      initializeUserData: async () => {},
    })
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test('session probes and OAuth starts are not charged to the sign-in budget', async (t) => {
  const { server, baseUrl } = await startApp();
  t.after(() => server.close());

  // React StrictMode + page reloads fire GET /me constantly; under the old
  // shared budget request ~21 returned 429 and the app treated it as signed out.
  for (let i = 0; i < 30; i += 1) {
    const res = await fetch(`${baseUrl}/api/auth/me`);
    assert.notEqual(res.status, 429, `GET /me #${i + 1} must not be rate limited`);
  }
  const probe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(probe.status, 200, 'unauthenticated /me answers with an anonymous user');
  const probeBody = await probe.json();
  assert.equal(probeBody.user, null, 'unauthenticated /me responds with a null user');

  // The exact console error: starting Google sign-in must never 429.
  for (let i = 0; i < 25; i += 1) {
    const res = await fetch(`${baseUrl}/api/auth/signin/google`);
    assert.notEqual(res.status, 429, `GET /signin/google #${i + 1} must not be rate limited`);
  }
  const oauth = await fetch(`${baseUrl}/api/auth/signin/google`);
  assert.equal(oauth.status, 200, 'OAuth start returns the provider URL');
  const payload = await oauth.json();
  assert.ok(payload.url, 'OAuth start responds with a redirect URL');
});

test('state-changing auth POSTs still hit the 20/15min sign-in budget', async (t) => {
  const { server, baseUrl } = await startApp();
  t.after(() => server.close());

  let limited = false;
  for (let i = 0; i < 25; i += 1) {
    const res = await fetch(`${baseUrl}/api/auth/signout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.status === 429) {
      limited = true;
      break;
    }
  }
  assert.ok(limited, 'POST /signout must return 429 once the sign-in budget is exhausted');
});

test('POST /signin keeps its per-route 5/minute limiter', async (t) => {
  const { server, baseUrl } = await startApp();
  t.after(() => server.close());

  let limited = false;
  for (let i = 0; i < 8; i += 1) {
    const res = await fetch(`${baseUrl}/api/auth/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.status === 429) {
      limited = true;
      break;
    }
  }
  assert.ok(limited, 'POST /signin must 429 after its own 5/minute limit');
});
