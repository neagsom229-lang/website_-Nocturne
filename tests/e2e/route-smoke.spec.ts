import { expect, test, type Page } from '@playwright/test';

const USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA Listener', avatarUrl: null, bio: 'hi', isPublic: true, emailVerified: true, emailChangePending: false, deletedAt: null };

async function mockApis(page: Page) {
  const mix = { id: 'mix-1', title: 'Night Tape', note: 'A soft mix', cover: 'moonlit-sill', tags: ['lofi'], tracks: [{ id: 't1', title: 'Soft Track', artist: 'Artist', seconds: 180, cover: 'moonlit-sill' }] };
  const movie = { tmdb_id: 1458300, title: 'Mock Movie', poster_url: null, backdrop_url: null, overview: 'A mock movie.', release_date: '2026-01-01', year: 2026, rating: 7.5, vote_count: 1200, genre_ids: [28], genres: ['Action'], genre_details: [{ id: 28, name: 'Action' }], duration_minutes: 120, runtime: 120, tagline: 'A quiet test.', trailer_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', director: 'Dir', cast: [{ id: 1, name: 'Actor One', character: 'Hero', profile_url: null }], crew: [{ id: 2, name: 'Dir Person', job: 'Director' }], videos: [{ key: 'dQw4w9WgXcQ', name: 'Official Trailer', type: 'Trailer', official: true }], media_type: 'movie' };
  const playlist = { id: 11, userId: 'qa-user', name: 'My Night List', description: 'soft', isPublic: false, coverUrl: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', itemCount: 0, ownerDisplayName: 'QA Listener' };

  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (p.endsWith('/api/auth/me')) return json({ user: USER });
    if (p.endsWith('/api/auth/csrf')) return json({ csrfToken: 'test' });
    if (p.endsWith('/api/auth/logout') || p.endsWith('/api/auth/signout')) return json({ ok: true });

    if (p.endsWith('/api/search/unified')) return json({ query: 'lofi', type: 'all', sort: 'relevance', cached: false, results: [{ id: 'm1', title: 'Lofi Beat', subtitle: 'Artist', thumbnail_url: null, media_type: 'music', source: 'audius', stream_url: 'https://example.com/track.mp3', external_url: 'https://example.com', duration_seconds: 200, release_year: 2024, rating: 8.2, description: 'desc' }], total: 1, limit: 20, offset: 0, sources: { audius: { count: 1, error: null } } });

    if (p.includes('/api/discover/trending')) return json({ movies: [{ id: '100', title: 'Trending Movie', description: 'm', thumbnail_url: null, media_type: 'movie', source: 'tmdb', release_year: 2026 }], podcasts: [], music: [] });
    if (p.includes('/api/discover/new-releases')) return json({ movies: [], podcasts: [], music: [] });
    if (p.includes('/api/discover/for-you')) return json({ movies: [], podcasts: [], music: [], topGenres: [], fallback: 'trending' });
    if (p.includes('/api/discover/public-playlists')) return json({ playlists: [] });
    if (p.includes('/api/discover/')) return json({ movies: [], podcasts: [], music: [], playlists: [], topGenres: [], fallback: 'trending', hasMore: false, activities: [] });

    if (p.endsWith('/api/music/mixes')) return json({ mixes: [mix] });
    if (p.endsWith('/api/music/now-playing')) {
      if (method === 'PUT') { let body: any = {}; try { body = route.request().postDataJSON() || {}; } catch {} return json({ nowPlaying: { mix, track: mix.tracks[0], isPlaying: Boolean(body.isPlaying), progressSeconds: Number(body.progressSeconds || 0) } }); }
      return json({ nowPlaying: { mix, track: mix.tracks[0], isPlaying: false, progressSeconds: 0 } });
    }
    if (p.endsWith('/api/music/swipes')) return json({ swipes: [] });

    if (p.includes('/api/movies/trending')) return json({ results: [movie], page: 1, total_pages: 1 });
    if (p.includes('/api/movies/now-playing') || p.includes('/api/movies/upcoming')) return json({ results: [movie] });
    if (p.includes('/api/movies/top-rated') || p.includes('/api/movies/discover')) return json({ results: [movie], page: 1, total_pages: 1 });
    if (p.includes('/api/movies/genres')) return json({ genres: { 28: 'Action', 35: 'Comedy', 18: 'Drama' } });
    if (/\/api\/movies\/\d+\/similar$/.test(p)) return json({ results: [movie] });
    if (/\/api\/movies\/\d+\/credits$/.test(p)) return json({ cast: [], director: 'Dir' });
    if (/\/api\/movies\/\d+$/.test(p)) return json({ movie });
    if (p.endsWith('/api/movies/search')) return json({ results: [movie] });
    if (p.endsWith('/api/library/save') || p.endsWith('/api/library')) return json({ items: [], item: { id: 'lib1' }, alreadySaved: false });
    if (p.endsWith('/api/movies/save')) return json({ item: { id: 'lib1' }, alreadySaved: false });

    if (p.endsWith('/api/playlists/mine')) return json({ playlists: [playlist] });
    if (p.includes('/api/playlists/public')) return json({ playlists: [] });
    if (p.endsWith('/api/playlists') && method === 'POST') { let body: any = {}; try { body = route.request().postDataJSON()||{}; } catch {} return json({ playlist: { ...playlist, name: body.name || playlist.name } }, 201); }
    if (p.endsWith('/api/playlists') && method === 'GET') return json({ playlists: [playlist] });
    if (/\/api\/playlists\/\d+\/items/.test(p)) return json({ items: [] });
    if (/\/api\/playlists\/\d+$/.test(p)) return json({ playlist, items: [] });

    if (p.endsWith('/api/users/me')) return json({ profile: USER });
    if (p.includes('/api/users/') && p.includes('/following')) return json({ users: [] });
    if (p.includes('/api/users/') && p.includes('/followers')) return json({ users: [] });
    if (p.includes('/api/users/') && p.endsWith('/playlists')) return json({ playlists: [] });
    if (p.includes('/api/users/') && p.endsWith('/liked-media')) return json({ items: [] });
    if (/\/api\/users\/[^/]+$/.test(p)) return json({ profile: { ...USER, id: url.pathname.split('/').pop() || 'qa-user' }, relationship: { isMe: true, isFollowing: false } });

    if (p.includes('/api/journal/entries')) return json({ entries: [] });
    if (p.includes('/api/journal/stats')) return json({ entries: 0, songs: 0, averageRating: 0, streakDays: 0, moodCounts: [] });
    if (p.includes('/api/notifications')) return json({ notifications: [], unreadCount: 0 });

    return json({});
  });
}

async function assertNoOverflow(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
  expect(ok).toBe(true);
}

test.describe('Real-route UX smoke (major remaining routes/workflows)', () => {
  test('movies browse/detail + trailer modal workflow', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => { pageErrors.push(String(e)); console.log('PAGEERR:'+String(e)); });
    page.on('console', (m) => { if (m.type()==='error' || m.type()==='warning') console.log('BROWSER:'+m.type()+':'+m.text()); });
    page.on('requestfailed', (r) => console.log('REQFAIL:'+r.url()+' '+r.failure()?.errorText));
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockApis(page);
    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Movie Store/i })).toBeVisible({ timeout: 15000 });
    await assertNoOverflow(page);

    await page.goto('/movies/1458300', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mock Movie' })).toBeVisible({ timeout: 15000 });
    const trailerBtn = page.getByRole('button', { name: /watch trailer|trailer/i }).first();
    await expect(trailerBtn).toBeVisible();
    await trailerBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await assertNoOverflow(page);
    expect(pageErrors, `page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('playlists create workflow + library/settings/profile/auth routes render', async ({ page }) => {
    test.setTimeout(60000);
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => { pageErrors.push(String(e)); console.log('PAGEERR:'+String(e)); });
    page.on('console', (m) => { if (m.type()==='error' || m.type()==='warning') console.log('BROWSER:'+m.type()+':'+m.text()); });
    page.on('requestfailed', (r) => console.log('REQFAIL:'+r.url()+' '+r.failure()?.errorText));
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockApis(page);

    await page.goto('/playlists', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Playlists/i })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /New Playlist|Start a playlist/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel(/Name/i).fill('Late Night Mix');
    await page.getByRole('button', { name: /Create|Save/i }).first().click();
    await expect(page.getByText(/created|Late Night Mix/i).first()).toBeVisible();

    await page.goto('/library', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'My Library', exact: true })).toBeVisible({ timeout: 15000 });
    await assertNoOverflow(page);

    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('tab', { name: /Following/i }).click();
    await expect(page.getByRole('tab', { name: /Following/i })).toHaveAttribute('aria-selected', 'true');
    await assertNoOverflow(page);

    await page.goto('/u/qa-user', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/QA Listener|QA/i).first()).toBeVisible({ timeout: 15000 });

    await page.context().clearCookies();
    await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();
    await page.goto('/auth/register', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Stay a little/i })).toBeVisible();
    expect(pageErrors, `page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('mobile overflow sanity on key routes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApis(page);
    for (const path of ['/movies', '/playlists', '/library', '/settings', '/diary']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await assertNoOverflow(page);
    }
  });
});
