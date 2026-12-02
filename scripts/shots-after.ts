import { test } from '@playwright/test';

const FAKE_USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA', emailVerified: true };
const BASE = 'http://localhost:5173';

const TARGETS = [
  { name: 'tapes', route: '/tapes' },
  { name: 'movies', route: '/movies' },
  { name: 'movies-detail', route: '/movies/1300968' },
];

const WIDTHS = [360, 768, 1280, 1920];

for (const width of WIDTHS) {
  for (const target of TARGETS) {
    test(`after ${target.name} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 970 });
      await page.route('**/api/auth/me', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ user: FAKE_USER }),
        }),
      );
      await page.goto(`${BASE}${target.route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(6000);
      await page.screenshot({
        path: `shots/after/${target.name}-${width}.png`,
        fullPage: true,
      });
      await page.screenshot({
        path: `shots/after/${target.name}-${width}-viewport.png`,
      });
    });
  }
}
