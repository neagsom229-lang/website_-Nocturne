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
const databaseHost = (url) => {
  if (!url) return 'not configured';
  try {
    return new URL(url).hostname;
  } catch {
    return 'invalid URL';
  }
};

console.info(`[integration tests] TEST_DATABASE_URL host: ${databaseHost(databaseUrl)}`);
console.info(`[integration tests] DATABASE_URL host (ignored): ${databaseHost(process.env.DATABASE_URL)}`);

const password = 'a-night-in-the-listening-room';

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

test('production server serves the app and isolates authenticated feature data', {
  skip: databaseUrl ? false : 'Set TEST_DATABASE_URL to a migrated PostgreSQL test database',
}, async (context) => {
  const parsedDatabaseUrl = new URL(databaseUrl);
  const database = new Pool({
    connectionString: databaseUrl,
    ssl: getSslConfig(parsedDatabaseUrl),
  });
  const mediaSchema = await database.query(`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'media_library'
      AND column_name IN ('media_type', 'duration_seconds')
  `);
  if (mediaSchema.rows.length !== 2) {
    await database.end();
    context.skip('Configured database needs the current media migrations before the production integration test can run.');
    return;
  }
  const socialSchema = await database.query(`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'deleted_at'
  `);
  if (socialSchema.rows.length !== 1) {
    await database.end();
    context.skip('Configured database needs migration 012 before the social/auth integration test can run.');
    return;
  }

  const testId = randomUUID();
  const firstEmail = `june-${testId}@example.com`;
  const secondEmail = `noor-${testId}@example.com`;
  const port = await availablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['backend/server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'production-integration-test-secret-long-enough-for-jwt',
      CORS_ORIGIN: baseUrl,
      APP_URL: baseUrl,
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
    await database.query('DELETE FROM users WHERE email = ANY($1::text[])', [[firstEmail, secondEmail]]);
    await database.end();
  });

  async function waitForServer() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Production server exited early:\n${logs}`);
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        if (response.ok) {
          const body = await response.json();
          if (body.db === 'connected') return;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Production server did not become ready or database did not connect:\n${logs}`);
  }

  async function call(path, options = {}) {
    const headers = {
      ...(options.headers ?? {}),
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      Origin: baseUrl,
    };
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    let body = null;
    if (response.status !== 204) body = await response.json();
    assert.ok(response.status < 500, `${path} returned ${response.status}: ${JSON.stringify(body)}`);
    return { response, body };
  }

  function cookieFrom(response) {
    const cookie = response.headers.get('set-cookie');
    assert.ok(cookie, 'auth response sets a session cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/i);
    assert.match(cookie, /SameSite=None/i);
    return cookie.split(';', 1)[0];
  }

  const jsonRequest = (method, body) => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  await waitForServer();
  await context.test('GET /api/health works without auth', async () => {
    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    const healthBody = await healthResponse.json();
    assert.equal(healthBody.status, 'ok');
  });

  await context.test('GET /signin/google and facebook return OAuth URLs or a clear provider-disabled error', async () => {
    const googleRes = await fetch(`${baseUrl}/api/auth/signin/google`);
    const googleBody = await googleRes.json();
    if (googleRes.status === 200) {
      assert.match(googleBody.url, /^https:\/\//);
    } else {
      assert.equal(googleRes.status, 400);
      assert.equal(googleBody.error, 'provider_not_enabled');
      assert.match(googleBody.message, /Google sign-in is not enabled/i);
    }

    const fbRes = await fetch(`${baseUrl}/api/auth/signin/facebook`);
    const fbBody = await fbRes.json();
    if (fbRes.status === 200) {
      assert.match(fbBody.url, /^https:\/\//);
    } else {
      assert.equal(fbRes.status, 400);
      assert.equal(fbBody.error, 'provider_not_enabled');
      assert.match(fbBody.message, /Facebook sign-in is not enabled/i);
    }
  });
  const databaseAddress = new URL(databaseUrl);
  assert.ok(
    logs.includes(`Connected to PostgreSQL at ${databaseAddress.hostname}:${databaseAddress.port || '5432'}`),
    'server logs the resolved database address after connecting',
  );
  assert.ok(
    !databaseAddress.password || !logs.includes(`:${databaseAddress.password}@`),
    'server never logs the database password',
  );

  assert.equal((await fetch(`${baseUrl}/api/search?q=music&type=video`)).status, 401);
  for (const path of [
    '/',
    '/landing',
    '/auth/login',
    '/auth/register',
    '/static/shows',
    '/search?q=late%20night&type=podcast',
    '/library',
    '/mood',
    '/settings/appearance',
  ]) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, `${path} serves the React application`);
    assert.match(await response.text(), /id="root"/);
  }
  assert.equal((await fetch(`${baseUrl}/api/music/mixes`)).status, 401, 'feature APIs require a session');

  const firstRegistration = await call('/api/auth/signup', {
    ...jsonRequest('POST', { displayName: 'June', email: firstEmail, password }),
  });
  assert.equal(firstRegistration.response.status, 201);

  const { rows: [{ id: firstUserId }] } = await database.query(
    'SELECT id FROM users WHERE email = $1',
    [firstEmail],
  );
  assert.ok(firstUserId);

  assert.equal(
    (await call('/api/auth/signup', {
      ...jsonRequest('POST', { displayName: 'June again', email: firstEmail.toUpperCase(), password }),
    })).response.status,
    409,
    'registration rejects a case-insensitive duplicate email',
  );

  const login = await call('/api/auth/signin', {
    ...jsonRequest('POST', { email: firstEmail.toUpperCase(), password }),
  });
  assert.equal(login.response.status, 200);
  const secondCookie = cookieFrom(login.response);
  assert.equal(login.body.user.id, firstUserId);
  assert.equal((await call('/api/auth/me', { cookie: secondCookie })).body.user.id, firstUserId);

  assert.equal((await call('/api/search?q=music&type=unknown', { cookie: secondCookie })).response.status, 400);
  const unconfiguredVideoResponse = await fetch(`${baseUrl}/api/search?q=music&type=video`, {
    headers: { Cookie: secondCookie, Origin: baseUrl },
  });
  assert.equal(unconfiguredVideoResponse.status, 503);
  assert.match((await unconfiguredVideoResponse.json()).error, /podcasts or audio/i);

  const savedMedia = await call('/api/library/save', {
    cookie: secondCookie,
    ...jsonRequest('POST', {
      type: 'video',
      provider: 'youtube',
      externalId: 'video-123',
      title: 'A song to keep',
      artist: 'June',
      thumbnailUrl: 'https://img.example/video.jpg',
      streamUrl: 'https://www.youtube.com/embed/video-123',
      externalUrl: 'https://www.youtube.com/watch?v=video-123',
    }),
  });
  assert.equal(savedMedia.response.status, 201);
  const libraryItemId = savedMedia.body.item.id;
  assert.equal((await call('/api/library', { cookie: secondCookie })).body.items.length, 1);
  const duplicateMedia = await call('/api/library/save', {
    cookie: secondCookie,
    ...jsonRequest('POST', {
      type: 'video',
      provider: 'youtube',
      externalId: 'video-123',
      title: 'A song to keep',
      streamUrl: 'https://www.youtube.com/embed/video-123',
    }),
  });
  assert.equal(duplicateMedia.response.status, 200);
  assert.equal(duplicateMedia.body.alreadySaved, true);
  assert.equal((await call('/api/library/save', {
    cookie: secondCookie,
    ...jsonRequest('POST', {
      type: 'audio',
      provider: 'itunes',
      externalId: 'bad-url',
      title: 'Insecure source',
      streamUrl: 'http://audio.example/track.mp3',
    }),
  })).response.status, 400);

  assert.equal((await call('/api/music/mixes', { cookie: secondCookie })).body.mixes.length, 6);
  assert.equal((await call('/api/podcasts/shows', { cookie: secondCookie })).body.shows.length, 3);
  assert.equal((await call('/api/podcasts/listen-later', { cookie: secondCookie })).body.episodes.length, 0);
  const savedEpisode = await call('/api/podcasts/listen-later', {
    cookie: secondCookie,
    ...jsonRequest('POST', { episodeId: 'e2' }),
  });
  assert.equal(savedEpisode.response.status, 201);
  assert.equal((await call('/api/journal/entries', { cookie: secondCookie })).body.entries.length, 0);
  const entry = await call('/api/journal/entries', {
    cookie: secondCookie,
    ...jsonRequest('POST', {
      entryDate: '2026-10-01',
      mood: 'quiet',
      song: 'A small song',
      artist: 'June',
      note: 'Saved in my own room.',
      rating: 4,
    }),
  });
  assert.equal(entry.response.status, 201);
  assert.equal((await call('/api/journal/stats', { cookie: secondCookie })).body.entries, 1);
  assert.equal((await call(`/api/journal/entries/${entry.body.entry.id}`, {
    method: 'DELETE',
    cookie: secondCookie,
  })).response.status, 204);
  assert.equal((await call('/api/journal/stats', { cookie: secondCookie })).body.entries, 0);
  assert.equal((await call('/api/journal/entries/not-a-real-entry', {
    method: 'DELETE',
    cookie: secondCookie,
  })).response.status, 404);
  assert.equal((await call('/api/dating/profiles', { cookie: secondCookie })).body.profiles.length, 4);

  const secondRegistration = await call('/api/auth/signup', {
    ...jsonRequest('POST', { displayName: 'Noor', email: secondEmail, password }),
  });
  assert.equal(secondRegistration.response.status, 201);
  const { rows: [{ id: secondUserId }] } = await database.query(
    'SELECT id FROM users WHERE email = $1',
    [secondEmail],
  );
  assert.ok(secondUserId);
  const secondLogin = await call('/api/auth/signin', {
    ...jsonRequest('POST', { email: secondEmail, password }),
  });
  assert.equal(secondLogin.response.status, 200);
  const otherCookie = cookieFrom(secondLogin.response);
  assert.equal(secondLogin.body.user.id, secondUserId);
  assert.notEqual(secondUserId, firstUserId);
  assert.equal((await call('/api/library', { cookie: otherCookie })).body.items.length, 0);
  assert.equal((await call(`/api/library/${libraryItemId}`, {
    method: 'DELETE',
    cookie: otherCookie,
  })).response.status, 404);
  assert.equal((await call('/api/library', { cookie: secondCookie })).body.items.length, 1);
  assert.equal((await call(`/api/library/${libraryItemId}`, {
    method: 'DELETE',
    cookie: secondCookie,
  })).response.status, 204);
  assert.equal((await call('/api/library', { cookie: secondCookie })).body.items.length, 0);
  assert.equal((await call('/api/podcasts/listen-later', { cookie: otherCookie })).body.episodes.length, 0);
  assert.equal((await call('/api/journal/entries', { cookie: otherCookie })).body.entries.length, 0);
  assert.equal((await call('/api/dating/profiles', { cookie: otherCookie })).body.profiles.length, 4);

  const otherDeviceLogin = await call('/api/auth/signin', {
    ...jsonRequest('POST', { email: firstEmail, password }),
  });
  assert.equal(otherDeviceLogin.response.status, 200);
  const otherDeviceCookie = cookieFrom(otherDeviceLogin.response);
  assert.notEqual(otherDeviceCookie, secondCookie);

  assert.equal((await call('/api/auth/signout', { method: 'POST', cookie: secondCookie })).response.status, 204);
  const revokedMe = await call('/api/auth/me', { cookie: secondCookie });
  assert.equal(revokedMe.response.status, 200, 'revoked session reads back as anonymous');
  assert.equal(revokedMe.body.user, null, 'revoked session responds with a null user');
  const otherDeviceMe = await call('/api/auth/me', { cookie: otherDeviceCookie });
  assert.equal(otherDeviceMe.response.status, 200, 'signout revokes only its own session');
  assert.equal(otherDeviceMe.body.user.id, firstUserId);
});
