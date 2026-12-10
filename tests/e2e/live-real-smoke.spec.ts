import { expect, test, type Page } from '@playwright/test';

const USER = { id: 'qa-live-user', email: 'qa-live@example.com', displayName: 'QA Live', avatarUrl: null, bio: 'hi', isPublic: true, emailVerified: true, emailChangePending: false, deletedAt: null };

async function waitForBackend(page: Page) {
  await expect.poll(async () => {
    try {
      const res = await page.request.get('http://localhost:3000/api/health');
      if (!res.ok()) return false;
      const body = await res.json();
      return body?.db === 'connected';
    } catch {
      return false;
    }
  }, { timeout: 60000, intervals: [500, 1000, 2000] }).toBe(true);
}

async function mockAuthOnly(page: Page) {
  await page.route('**/api/auth/**', (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (p.endsWith('/api/auth/me')) return json({ user: USER });
    if (p.endsWith('/api/auth/csrf')) return json({ csrfToken: 'test' });
    return json({});
  });
}

async function assertNoOverflow(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
  expect(ok).toBe(true);
}

test.describe('Live local smoke (real backend/providers)', () => {
  test('search (real provider) -> play result updates global player', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockAuthOnly(page);
    await waitForBackend(page);

    await page.goto('/search?q=lofi&type=music', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Search', exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/results? for/i)).toBeVisible({ timeout: 20000 });
    await assertNoOverflow(page);

    // Click first playable card's play action (real Audius/Deezer search result)
    const playBtn = page.locator('.search-result-item-wrap button[aria-label^="Play "]').first();
    const hasPlayable = await playBtn.isVisible({ timeout: 10000 }).catch(() => false);
    if (!hasPlayable) {
      // Real providers can return zero results (rate limits / catalog variance); the no-matches state is a valid outcome.
      if (await page.getByRole('heading', { name: /No matches/i }).isVisible().catch(() => false)) return;
      await expect(page.locator('.search-result-item-wrap').first()).toBeVisible({ timeout: 10000 });
      return;
    }
    await playBtn.scrollIntoViewIfNeeded();
    const label = await playBtn.getAttribute('aria-label');
    const expectedTitle = (label || '').replace(/^Play\s+/i, '').trim();
    await playBtn.click();

    // Global player should reflect selected media (title shown) even in headless
    const title = page.locator('.workspace-player__title');
    await expect(title).toContainText(expectedTitle.slice(0, 12), { timeout: 15000 });
    const toggle = page.locator('.workspace-player__toggle');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-label', /Pause|Play/);
    await assertNoOverflow(page);
  });

  test('trending + movies render real backend data and navigate', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockAuthOnly(page);
    await waitForBackend(page);

    await page.goto('/trending', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Trending now' })).toBeVisible();
    await expect(page.locator('.search-result-item-wrap').first()).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByRole('heading', { name: 'Trending now' })).toBeVisible();
    await assertNoOverflow(page);

    await page.goto('/movies', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Movie Store/i })).toBeVisible({ timeout: 15000 });
    const firstCard = page.locator('a[href^="/movies/"]').first();
    await expect(firstCard).toBeVisible({ timeout: 20000 });
    await firstCard.click();
    await expect(page).toHaveURL(/\/movies\/\d+/);
    await expect(page.locator('h1')).toBeVisible({ timeout: 15000 });
    await assertNoOverflow(page);
  });

  test('tapes renders with real backend (no crash) and player shell present', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await mockAuthOnly(page);
    await waitForBackend(page);

    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/A softer place|tapes/i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.workspace-player__toggle')).toBeVisible({ timeout: 15000 });
    await page.goto('/tapes/now-playing', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/NOW PLAYING|Warming up the turntable|Back to room|Please log in to continue/i);
    await assertNoOverflow(page);
  });
});