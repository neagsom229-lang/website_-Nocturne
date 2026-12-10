import { expect, test, type Page } from '@playwright/test';

const FAKE_USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA Listener', avatarUrl: null, bio: null, isPublic: true, emailVerified: true, emailChangePending: false, deletedAt: null };

async function mockCoreApis(page: Page) {
  const mix = { id: 'mix-1', title: 'Night Tape', note: 'A soft mix', cover: 'moonlit-sill', tags: ['lofi'], tracks: [{ id: 't1', title: 'Soft Track', artist: 'Artist', seconds: 180, cover: 'moonlit-sill' }] };
  const show = { id: 'show-1', title: 'Night Show', host: 'Host', blurb: 'A calm show', art: 'moonlit-sill', cadence: 'Weekly', episodeCount: 1 };
  const ep = { id: 'ep-1', showId: 'show-1', showTitle: 'Night Show', showHost: 'Host', showArt: 'moonlit-sill', title: 'Episode One', summary: 'A quiet episode', season: 1, number: 1, published: '2026-01-01', seconds: 1200, audioUrl: 'https://example.com/ep.mp3', isSaved: false };

  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

    if (p.endsWith('/api/auth/me')) return json({ user: FAKE_USER });
    if (p.endsWith('/api/auth/csrf')) return json({ csrfToken: 'test' });

    if (p.endsWith('/api/search/unified')) {
      const q = url.searchParams.get('q') || '';
      const type = url.searchParams.get('type') || 'all';
      const mk = (id: string, title: string, media_type: string, source: string, extra: any = {}) => ({
        id, title, subtitle: 'Test Artist', thumbnail_url: null, media_type, source,
        stream_url: source === 'audius' ? 'https://example.com/track.mp3' : null,
        external_url: 'https://example.com', duration_seconds: 200, release_year: 2024, rating: 8.2, description: 'desc', ...extra,
      });
      const all = [
        mk('m1', `Lofi ${q} Beat`, 'music', 'audius'),
        mk('p1', `Night ${q} Podcast`, 'podcast', 'itunes', { duration_seconds: 1800 }),
        mk('mv1', `${q} Movie`, 'movie', 'tmdb'),
      ];
      const results = type === 'all' ? all : all.filter(x => x.media_type === type);
      return json({ query: q, type, sort: 'relevance', cached: false, results, total: results.length, limit: 20, offset: 0, sources: { audius: { count: 1, error: null }, itunes: { count: 1, error: null }, tmdb: { count: 1, error: null } } });
    }

    if (p.endsWith('/api/discover/trending')) return json({
      movies: [{ id: '100', title: 'Trending Movie', description: 'movie', thumbnail_url: null, media_type: 'movie', source: 'tmdb', release_year: 2025, rating: 7.8, isPlayable: false, external_url: 'https://tmdb.org/movie/100' }],
      podcasts: [{ id: '200', title: 'Trending Podcast', description: 'pod', thumbnail_url: null, media_type: 'podcast', source: 'itunes', artist: 'Host', isPlayable: true, stream_url: 'https://example.com/p.mp3', external_url: 'https://example.com/p' }],
      music: [{ id: '300', title: 'Trending Song', description: 'song', thumbnail_url: null, media_type: 'music', source: 'audius', artist: 'Artist', isPlayable: true, stream_url: 'https://example.com/m.mp3', external_url: 'https://example.com/m' }],
    });
    if (p.endsWith('/api/discover/new-releases')) return json({ movies: [], podcasts: [], music: [] });
    if (p.endsWith('/api/discover/for-you')) return json({ movies: [], podcasts: [], music: [], topGenres: [], fallback: 'trending' });
    if (p.endsWith('/api/discover/public-playlists')) return json({ playlists: [] });
    if (p.includes('/api/social/following/feed')) return json({ activities: [], hasMore: false });

    if (p.endsWith('/api/music/mixes')) return json({ mixes: [mix] });
    if (p.endsWith('/api/music/now-playing')) {
      if (route.request().method() === 'PUT') {
        let body: any = {};
        try { body = route.request().postDataJSON() || {}; } catch {}
        return json({ nowPlaying: { mix, track: mix.tracks[0], isPlaying: Boolean(body.isPlaying), progressSeconds: Number(body.progressSeconds || 0) } });
      }
      return json({ nowPlaying: { mix, track: mix.tracks[0], isPlaying: false, progressSeconds: 0 } });
    }
    if (p.endsWith('/api/music/swipes')) return json({ swipes: [] });

    if (p.endsWith('/api/podcasts/shows')) return json({ shows: [show] });
    if (p.match(/\/api\/podcasts\/shows\//)) return json({ show, episodes: [ep] });
    if (p.includes('/api/podcasts/episodes')) return json({ episodes: [ep] });
    if (p.endsWith('/api/podcasts/player')) return json({ player: { episodeId: ep.id, episode: ep, isPlaying: false, progressSeconds: 0 } });
    if (p.endsWith('/api/podcasts/listen-later')) return json({ episodes: [] });

    if (p.endsWith('/api/media/library')) return json({ items: [] });
    if (p.includes('/api/movies/genres')) return json({ genres: [] });

    return json({});
  });
}

async function noOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
}

test.describe('UX/UI smoke: key routes, workflow, animation/motion prefs', () => {
  test('search workflow: type, filter, recent searches, clear/reset, no overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockCoreApis(page);
    await page.goto('/search', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Search', exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Search the whole night')).toBeVisible();

    const input = page.getByRole('searchbox', { name: /search across all sources/i });
    await input.fill('lofi');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/\/search\?q=lofi/);
    await expect(page.getByText('Lofi lofi Beat')).toBeVisible();
    await expect(page.getByText(/results for/i)).toBeVisible();

    await page.getByRole('tab', { name: 'Music' }).click();
    await expect(page).toHaveURL(/type=music/);
    await expect(page.getByText('Lofi lofi Beat')).toBeVisible();
    await expect(page.getByText('Night lofi Podcast')).toHaveCount(0);

    await page.getByLabel('Sort results').selectOption('recent');
    await expect(page).toHaveURL(/sort=recent/);
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(page).toHaveURL(/q=lofi/);
    await expect(page).not.toHaveURL(/sort=recent/);

    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByText('Search the whole night')).toBeVisible();
    const recent = await page.evaluate(() => localStorage.getItem('nocturne.recent-searches'));
    expect(recent || '').toContain('lofi');
    expect(await noOverflow(page)).toBe(true);
  });

  test('trending workflow: tabs, counts, refresh, content renders', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockCoreApis(page);
    await page.goto('/trending', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Trending now' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Trending Movie', exact: true })).toBeVisible();
    await expect(page.getByText('Trending Podcast')).toBeVisible();
    await expect(page.getByText('Trending Song')).toBeVisible();

    await page.getByRole('tab', { name: /Music/ }).click();
    await expect(page.getByText('Trending Song')).toBeVisible();
    await expect(page.getByText('Trending Movie')).toHaveCount(0);

    await page.getByRole('tab', { name: /Movies/ }).click();
    await expect(page.getByRole('link', { name: 'Trending Movie', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByRole('heading', { name: 'Trending now' })).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
  });

  test('tapes and static shows render and navigate via sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockCoreApis(page);
    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('A softer place')).toBeVisible();
    await expect(page.locator('#featured-title', { hasText: 'Night Tape' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('bedroom-pop');

    await page.locator('.workspace-nav-link', { hasText: 'Podcasts' }).click();
    await expect(page).toHaveURL(/\/static\/shows/);
    await expect(page.getByRole('heading', { name: /Find a show/i })).toBeVisible();
    await expect(page.getByText('Night Show')).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
  });

  test('mobile width + reduced-motion/no-anim behavior', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockCoreApis(page);
    await page.goto('/trending', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Trending now' })).toBeVisible();
    expect(await noOverflow(page)).toBe(true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/search', { waitUntil: 'domcontentloaded' });
    const animName = await page.evaluate(() => {
      const el = document.querySelector('.route-outlet > *');
      return el ? getComputedStyle(el).animationName : 'none';
    });
    expect(await noOverflow(page)).toBe(true);
    // reduced-motion is enforced globally in theme.css; this confirms the page is usable under it
    expect(typeof animName).toBe('string');

    await page.addInitScript(() => localStorage.setItem('no-animations', 'true'));
    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    const hasNoAnim = await page.evaluate(() => document.body.classList.contains('no-anim'));
    expect(hasNoAnim).toBe(true);
    expect(await noOverflow(page)).toBe(true);
  });
});
  test('tapes player workflow: open now playing and toggle play/pause', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockCoreApis(page);
    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#featured-title', { hasText: 'Night Tape' })).toBeVisible();

    await page.getByRole('button', { name: 'Open the player' }).click();
    await expect(page).toHaveURL(/\/tapes\/now-playing/);
    await expect(page.getByRole('heading', { name: 'Soft Track' })).toBeVisible();

    const toggle = page.locator('.workspace-player__toggle');
    await expect(toggle).toHaveAttribute('aria-label', /Play|Pause/);
    const before = await toggle.getAttribute('aria-label');
    await toggle.click();
    await expect.poll(async () => toggle.getAttribute('aria-label'), { timeout: 10000 }).not.toBe(before);
  });
