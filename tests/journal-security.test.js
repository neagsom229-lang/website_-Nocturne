import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../backend/server.js', import.meta.url), 'utf8');

test('journal DELETE is registered behind global API authentication', () => {
  const routeIndex = source.indexOf("app.delete('/api/journal/entries/:entryId'");
  const authIndex = source.indexOf("app.use('/api', authenticate)");
  assert.ok(routeIndex > 0, 'DELETE route must exist');
  assert.ok(authIndex > 0 && authIndex < routeIndex, 'global auth middleware must precede the route');
});

test('journal DELETE is scoped to the session owner and guards bad requests', () => {
  const routeStart = source.indexOf("app.delete('/api/journal/entries/:entryId'");
  const route = source.slice(routeStart, source.indexOf('\n});', routeStart) + 4);
  assert.match(route, /if \(!request\.user\) return response\.status\(401\)/);
  assert.match(route, /entryId\.startsWith\('temp-'\)/);
  assert.match(route, /status\(400\)/);
  assert.match(route, /DELETE FROM journal_entries WHERE id = \$1 AND user_id = \$2/);
  assert.match(route, /status\(404\)/);
  assert.match(route, /status\(204\)/);
});

const diarySource = await readFile(new URL('../src/routes/diary/DiaryApp.tsx', import.meta.url), 'utf8');

test('diary renders notes as escaped text, never raw HTML', () => {
  assert.equal(diarySource.includes('dangerouslySetInnerHTML'), false);
  assert.match(diarySource, /entry\.note/);
});

test('journal POST validates mood, note length and required fields', () => {
  const post = source.slice(
    source.indexOf("app.post('/api/journal/entries'"),
    source.indexOf("app.post('/api/journal/entries'") + 2200,
  );
  assert.match(post, /validMoods\.includes\(mood\)/);
  assert.match(post, /note\.length > 800/);
  assert.match(post, /song\.length > 140/);
  assert.match(post, /artist\.length > 140/);
  assert.match(post, /rating < 1 \|\|[\s\S]*rating > 5/);
});
