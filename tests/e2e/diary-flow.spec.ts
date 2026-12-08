import { expect, test, type Page } from '@playwright/test';

const USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA', emailVerified: true };
const STATS_EMPTY = { entries: 0, songs: 0, averageRating: 0, streakDays: 0, moodCounts: [] };
const STATS_FULL = { entries: 2, songs: 2, averageRating: 5, streakDays: 2, moodCounts: [{ mood: 'quiet', count: 2 }] };

async function mockApp(page: Page, { entries = [] as Array<Record<string, unknown>>, stats = STATS_EMPTY } = {}) {
  await page.route('**/api/auth/me', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ user: USER }),
  }));
  await page.route('**/api/music/mixes', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ mixes: [] }),
  }));
  await page.route('**/api/music/now-playing', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ nowPlaying: null }),
  }));
  await page.route('**/api/music/random-audius', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ track: null }),
  }));
  await page.route('**/api/journal/entries*', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ entry: { id: 'j-qa', ...body, date: 'Tonight' } }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries }) });
  });
  await page.route('**/api/journal/stats', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify(stats),
  }));
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

test.describe('Song Diary flow audit', () => {
  test('loads one H1, live local date, empty state and disabled year preview with a clean console', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockApp(page);
    const errors = collectErrors(page);
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByText(/Some nights deserve/i)).toBeVisible();
    await expect(page.getByText(/September 30/i)).toHaveCount(0);
    await expect(page.getByText('Your diary is still a blank page.')).toBeVisible();
    await expect(page.locator('.diary-stats-ribbon__preview')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('button', { name: /Leave tonight’s song/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const width of [1920, 1280, 768, 390]) {
    test(`no overflow and correct mood columns at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockApp(page);
      await page.goto('/diary', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
      expect(overflow).toBe(true);
      const columns = await page.locator('.diary-mood-options').evaluate((element) =>
        getComputedStyle(element).gridTemplateColumns.split(' ').length,
      );
      expect(columns).toBe(width >= 901 ? 5 : width >= 601 ? 3 : 2);
    });
  }

  test('core check-in: keyboard mood, note counter, Ctrl+Enter save, toast and tonight card', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockApp(page);
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('radiogroup')).toBeVisible();

    const radios = page.getByRole('radio');
    await radios.nth(1).click();
    await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await radios.nth(1).press('ArrowRight');
    await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('textbox', { name: /^Song/ }).fill('Room Tone');
    await page.getByRole('textbox', { name: /Artist/ }).fill('Halden');
    await page.getByPlaceholder(/Where were you/i).fill('A quiet note');
    await expect(page.getByText('12/800 characters')).toBeVisible();
    await page.keyboard.press('Control+Enter');

    await expect(page.getByText(/One entry per night/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Edit/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Delete/i })).toBeVisible();
  });

  test('sidebar hash deep-link scrolls to check-in and group state survives reload', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockApp(page);
    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: 'Mood Check-in' }).click();
    await expect(page).toHaveURL(/#check-in$/);
    await expect(page.locator('#check-in')).toBeInViewport();
    await page.getByRole('button', { name: /^Social$/ }).click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /^Social$/ })).toHaveAttribute('aria-expanded', 'false');
  });

  test('year view opens from a populated ribbon and returns to the diary', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockApp(page, {
      entries: [
        { id: 'j1', entryDate: '2026-12-01', date: 'Tonight', mood: 'quiet', song: 'Room Tone', artist: 'Halden', note: 'one', rating: 5 },
        { id: 'j2', entryDate: '2026-12-02', date: 'Tonight', mood: 'quiet', song: 'Wet Pavement', artist: 'Juno Fair', note: 'two', rating: 4 },
      ],
      stats: STATS_FULL,
    });
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: /See your year/i }).click();
    await expect(page).toHaveURL(/\/diary\/stats$/);
    await expect(page.getByRole('heading', { name: /Your nights, softly lit/i })).toBeVisible();
    await expect(page.locator('.diary-heatmap__cell')).toHaveCount(371);
    await page.getByRole('link', { name: /Back to the diary/i }).click();
    await expect(page).toHaveURL(/\/diary$/);
  });

  test('Ctrl+K opens search, Esc closes it, and the mobile player expands', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApp(page);
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();
    await page.keyboard.press('Control+k');
    const palette = page.locator('.command-palette-modal');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);
    await page.getByRole('button', { name: /Expand player/i }).click();
    await expect(page.locator('.workspace-player--expanded')).toBeVisible();
    await page.getByRole('button', { name: /Collapse player/i }).click();
    await expect(page.locator('.workspace-player--expanded')).toHaveCount(0);
  });
});
