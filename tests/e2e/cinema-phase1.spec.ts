import { expect, test } from '@playwright/test';

const FAKE_USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA', emailVerified: true };

async function mockAuth(page: import('@playwright/test').Page) {
  await page.route('**/api/auth/me', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: FAKE_USER }) }),
  );
}

async function gotoStable(page: import('@playwright/test').Page, url: string) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      return;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
}

const WIDTHS = [360, 768, 1280, 1920];

test.describe('Cinema Phase 1 assertions', () => {
  for (const width of WIDTHS) {
    test(`no horizontal overflow at ${width} on /movies`, async ({ page }) => {
      await page.setViewportSize({ width, height: 970 });
      await mockAuth(page);
      await gotoStable(page, '/movies');
      await page.waitForTimeout(4000);
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
      expect(noOverflow).toBe(true);
    });

    test(`no horizontal overflow at ${width} on /movies/1458300`, async ({ page }) => {
      await page.setViewportSize({ width, height: 970 });
      await mockAuth(page);
      await gotoStable(page, '/movies/1458300');
      await page.waitForTimeout(4000);
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
      expect(noOverflow).toBe(true);
    });
  }

  test('cinema theme on /movies, bedroom-pop on /tapes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 970 });
    await mockAuth(page);
    await gotoStable(page, '/movies');
    await page.waitForTimeout(2000);
    const moviesTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(moviesTheme).toBe('nocturne-cinema');
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tp-bg').trim());
    expect(bg.toLowerCase()).toContain('#0b0b0f');

    await gotoStable(page, '/tapes');
    await page.waitForTimeout(2000);
    const tapesTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(tapesTheme).toBe('bedroom-pop');
  });
});


test.describe('Cinema Phase 2 trailer modal', () => {
  test('dialog semantics, focus, Esc closes, focus returns', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 970 });
    await mockAuth(page);
    await gotoStable(page, '/movies/1458300');
    await page.waitForTimeout(5000);
    const trigger = page.getByRole('button', { name: /watch trailer|trailer open/i }).first();
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    // focus moves into dialog
    await expect.poll(async () => page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      return !!d && d.contains(document.activeElement);
    })).toBe(true);
    // iframe present
    await expect.poll(async () => page.locator('[role="dialog"] iframe').count()).toBeGreaterThan(0);
    // no workspace video window for movie trailer
    await expect(page.locator('.workspace-video-window')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

