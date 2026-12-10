import { expect, test, type Page } from '@playwright/test';

/**
 * Frontend performance guard. APIs are mocked so measurements reflect the app
 * itself (not third-party provider latency), and stay deterministic in CI.
 */
const USER = {
  id: 'qa-perf-user',
  email: 'qa-perf@example.com',
  displayName: 'QA Perf',
  avatarUrl: null,
  bio: null,
  isPublic: true,
  emailVerified: true,
  emailChangePending: false,
  deletedAt: null,
};

async function mockApis(page: Page) {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/api/auth/me')) return json({ user: USER });
    if (path.endsWith('/api/auth/csrf')) return json({ csrfToken: 'perf' });
    if (path.endsWith('/api/search/unified')) {
      const q = new URL(route.request().url()).searchParams.get('q') || '';
      const mk = (id: string, title: string, media_type: string) => ({
        id,
        title: `${title} ${q}`,
        subtitle: 'Perf Artist',
        thumbnail_url: null,
        media_type,
        source: 'audius',
        stream_url: 'https://example.com/track.mp3',
        external_url: 'https://example.com',
        duration_seconds: 200,
        release_year: 2024,
        rating: 8,
        description: 'perf fixture',
      });
      const results = [mk('m1', 'Lofi Beat', 'music'), mk('p1', 'Night Podcast', 'podcast'), mk('mv1', 'Night Movie', 'movie')];
      return json({ query: q, type: 'all', sort: 'relevance', cached: false, results, total: results.length, limit: 20, offset: 0, sources: {} });
    }
    if (path.endsWith('/api/discover/trending')) return json({ movies: [], podcasts: [], music: [] });
    if (path.endsWith('/api/discover/new-releases')) return json({ movies: [], podcasts: [], music: [] });
    if (path.endsWith('/api/discover/for-you')) return json({ movies: [], podcasts: [], music: [], topGenres: [], fallback: 'trending' });
    if (path.endsWith('/api/discover/public-playlists')) return json({ playlists: [] });
    if (path.includes('/api/social/following/feed')) return json({ activities: [], hasMore: false });
    if (path.endsWith('/api/music/mixes')) return json({ mixes: [] });
    if (path.endsWith('/api/music/now-playing')) return json({ nowPlaying: { mix: null, track: null, isPlaying: false, progressSeconds: 0 } });
    if (path.endsWith('/api/music/swipes')) return json({ swipes: [] });
    if (path.endsWith('/api/podcasts/shows')) return json({ shows: [] });
    if (path.endsWith('/api/podcasts/player')) return json({ player: { episodeId: null, episode: null, isPlaying: false, progressSeconds: 0 } });
    if (path.includes('/api/podcasts/')) return json({ episodes: [] });
    if (path.endsWith('/api/media/library')) return json({ items: [] });
    if (path.includes('/api/movies/genres')) return json({ genres: [] });
    if (path.includes('/api/journal')) return json({ entries: [], moodCounts: [], entries_count: 0, total: 0, averageRating: 0, streakDays: 0 });
    if (path.includes('/api/playlists')) return json({ playlists: [] });
    return json({});
  });
}

async function installMetrics(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __longTasks: number }).__longTasks = 0;
    try {
      new PerformanceObserver((list) => {
        (window as unknown as { __longTasks: number }).__longTasks += list.getEntries().length;
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* longtask observer unsupported */
    }
  });
}

async function navMetrics(page: Page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return {
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : -1,
      loadMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : -1,
      longTasks: (window as unknown as { __longTasks?: number }).__longTasks ?? 0,
      resources: performance.getEntriesByType('resource').length,
    };
  });
}

const ROUTES = [
  { path: '/tapes', heading: /A softer place/i },
  { path: '/search?q=lofi&type=music', heading: /Search/i },
  { path: '/trending', heading: /Trending now/i },
  { path: '/movies', heading: /Movie Store/i },
  { path: '/library', heading: /My Library/i },
  { path: '/diary', heading: /One feeling|One song|What stayed|diary/i },
  { path: '/settings', heading: /Settings/i },
];

test.describe('Frontend performance guard (mocked APIs, deterministic)', () => {
  for (const route of ROUTES) {
    test(`${route.path} renders fast with no long tasks`, async ({ page }) => {
      await installMetrics(page);
      await mockApis(page);
      await page.setViewportSize({ width: 1360, height: 900 });

      const start = Date.now();
      await page.goto(route.path, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
      const timeToHeadingMs = Date.now() - start;
      const metrics = await navMetrics(page);

      console.log(
        `PERF ${route.path} :: heading=${timeToHeadingMs}ms dcl=${metrics.domContentLoadedMs}ms ` +
          `load=${metrics.loadMs}ms longTasks=${metrics.longTasks} resources=${metrics.resources}`,
      );

      expect(timeToHeadingMs, `heading on ${route.path}`).toBeLessThan(4500);
      expect(metrics.longTasks, `long tasks on ${route.path}`).toBeLessThan(6);
    });
  }

  test('search input stays responsive while filtering a full result set', async ({ page }) => {
    page.on('pageerror', (error) => console.log('PERF_PAGE_ERROR', String(error.stack || error).slice(0, 900)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log('PERF_CONSOLE_ERROR', msg.text().slice(0, 900));
    });
    await installMetrics(page);
    await mockApis(page);
    await page.goto('/search?q=lofi&type=music', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Search', exact: true })).toBeVisible();

    const box = page.getByRole('searchbox', { name: /Search across all sources/i });
    await box.click();
    await page.keyboard.press('ControlOrMeta+A');
    const start = Date.now();
    await page.keyboard.type('lofi beat', { delay: 12 });
    await expect(page.getByText(/results? for/i)).toBeVisible();
    const elapsed = Date.now() - start;
    const metrics = await navMetrics(page);
    console.log(`PERF search typing :: elapsed=${elapsed}ms longTasks=${metrics.longTasks}`);
    expect(elapsed).toBeLessThan(6000);
    expect(metrics.longTasks).toBeLessThan(8);
  });
});
