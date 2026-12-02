import { test } from '@playwright/test';

const FAKE_USER = { id: 'qa-user', email: 'qa@example.com', displayName: 'QA', emailVerified: true };
const BASE = 'http://localhost:5173';
const DETAIL = '/movies/1458300';

const WIDTHS = [360, 768, 1280, 1920];

for (const width of WIDTHS) {
  test(`before movies ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 970 });
    await page.route('**/api/auth/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: FAKE_USER }) }));
    await page.goto(`${BASE}/movies`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `shots/before/movies-${width}.png`, fullPage: false });
    await page.screenshot({ path: `shots/before/movies-${width}-full.png`, fullPage: true });
  });

  test(`before detail-closed ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 970 });
    await page.route('**/api/auth/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: FAKE_USER }) }));
    await page.goto(`${BASE}${DETAIL}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `shots/before/detail-${width}-closed.png`, fullPage: false });
  });

  test(`before detail-open ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 970 });
    await page.route('**/api/auth/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: FAKE_USER }) }));
    await page.goto(`${BASE}${DETAIL}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    const btn = page.getByRole('button', { name: /watch trailer|playing trailer|resume trailer/i }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(3500);
    }
    await page.screenshot({ path: `shots/before/detail-${width}-open.png`, fullPage: false });
  });
}
