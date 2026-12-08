import assert from 'node:assert/strict';
import 'dotenv/config';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import test from 'node:test';
import { getSslConfig } from '../backend/dbConfig.js';

const { Pool } = pg;
const databaseUrl = process.env.TEST_DATABASE_URL;

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return port;
}

test('journal DELETE runtime: auth/ownership/validation', {
  skip: databaseUrl ? false : 'Set TEST_DATABASE_URL to a migrated PostgreSQL test database',
}, async (context) => {
  const parsedDatabaseUrl = new URL(databaseUrl);
  const database = new Pool({
    connectionString: databaseUrl,
    ssl: getSslConfig(parsedDatabaseUrl),
  });

  const port = await availablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const testId = randomUUID();
  const ownerEmail = `diary-owner-${testId}@example.com`;
  const otherEmail = `diary-other-${testId}@example.com`;
  const password = 'a-night-in-the-listening-room';

  const server = spawn(process.execPath, ['backend/server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'journal-delete-test-secret-long-enough-for-jwt',
      CORS_ORIGIN: baseUrl,
      APP_URL: baseUrl,
      SKIP_SEED_CHECK: '1',
      TMDB_API_KEY: '',
      YOUTUBE_API_KEY: '',
      SUPABASE_URL: 'https://placeholder.supabase.co',
      SUPABASE_ANON_KEY: 'placeholder',
      SUPABASE_SERVICE_ROLE_KEY: 'placeholder',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  server.stdout.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });
  server.stderr.setEncoding('utf8').on('data', (chunk) => { logs += chunk; });

  context.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await new Promise((resolve) => server.once('exit', resolve));
    }
    await database.query('DELETE FROM users WHERE email = ANY($1::text[])', [[ownerEmail, otherEmail]]);
    await database.end();
  });

  async function waitForServer() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Server exited early:\n${logs}`);
      try {
        const res = await fetch(`${baseUrl}/api/health`);
        if (res.ok) {
          const body = await res.json();
          if (body.db === 'connected') return;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Server did not become ready:\n${logs}`);
  }

  async function register(email) {
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, displayName: 'Diary Test' }),
    });
    const signupBody = await signup.json();
    assert.equal(signup.status, 201, `signup failed: ${JSON.stringify(signupBody)}`);

    const signin = await fetch(`${baseUrl}/api/auth/signin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const signinBody = await signin.json();
    assert.equal(signin.status, 200, `signin failed: ${JSON.stringify(signinBody)}`);
    const cookie = signin.headers.get('set-cookie');
    assert.ok(cookie, 'signin should set session cookie');
    return { cookie, user: signinBody.user };
  }

  async function call(path, options = {}) {
    const headers = { ...(options.headers ?? {}) };
    if (options.cookie) headers.cookie = options.cookie;
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await res.text();
    let body = null;
    if (text) {
      try { body = JSON.parse(text); } catch { body = text; }
    }
    return { res, body };
  }

  await waitForServer();
  const owner = await register(ownerEmail);
  const other = await register(otherEmail);

  const create = await call('/api/journal/entries', {
    method: 'POST',
    cookie: owner.cookie,
    body: {
      entryDate: '2026-12-07',
      mood: 'quiet',
      song: 'Room Tone',
      artist: 'Halden',
      note: 'Private entry',
      photo: null,
      rating: 4,
    },
  });
  assert.equal(create.res.status, 201, `create failed: ${JSON.stringify(create.body)}`);
  const entryId = create.body?.entry?.id;
  assert.ok(entryId, 'entry id returned');

  const noAuth = await call(`/api/journal/entries/${entryId}`, { method: 'DELETE' });
  assert.equal(noAuth.res.status, 401);

  const badId = await call('/api/journal/entries/temp-123', { method: 'DELETE', cookie: owner.cookie });
  assert.equal(badId.res.status, 400);

  const otherUsersEntry = await call(`/api/journal/entries/${entryId}`, { method: 'DELETE', cookie: other.cookie });
  assert.equal(otherUsersEntry.res.status, 404);
  const stillThere = await database.query('SELECT id FROM journal_entries WHERE id = $1', [entryId]);
  assert.equal(stillThere.rowCount, 1, 'other user delete must not remove owner entry');

  const ownerDelete = await call(`/api/journal/entries/${entryId}`, { method: 'DELETE', cookie: owner.cookie });
  assert.equal(ownerDelete.res.status, 204);

  const secondDelete = await call(`/api/journal/entries/${entryId}`, { method: 'DELETE', cookie: owner.cookie });
  assert.equal(secondDelete.res.status, 404);

  const missing = await call(`/api/journal/entries/00000000-0000-0000-0000-000000000000`, { method: 'DELETE', cookie: owner.cookie });
  assert.equal(missing.res.status, 404);
});
