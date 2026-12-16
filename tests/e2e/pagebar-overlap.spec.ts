import { test, expect } from '@playwright/test';
import { mockApi } from './fixtures/mockApi';

const routes = ['/tapes', '/static/shows'];
const viewports = [
  { width: 390, height: 844, name: '390' },
  { width: 768, height: 1024, name: '768' },
  { width: 960, height: 900, name: '960' },
  { width: 1100, height: 900, name: '1100' },
  { width: 1440, height: 900, name: '1440' },
  { width: 1920, height: 1080, name: '1920' },
];

for (const route of routes) {
  for (const vp of viewports) {
    test(`PageBar does not overlap hero headline: ${route} @ ${vp.name}px`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      await mockApi(page);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);

      const bar = page.locator('.app__bar').first();
      const eyebrow = page.locator('.app__bar .t-eyebrow').first();
      const title = page.locator('.app__bar .t-h3').first();
      const headline = page.locator('h1.t-h1').first();

      await expect(bar).toBeVisible();
      await expect(headline).toBeVisible();

      const [barBox, eyebrowBox, titleBox, headlineBox] = await Promise.all([
        bar.boundingBox(),
        eyebrow.boundingBox(),
        title.boundingBox(),
        headline.boundingBox(),
      ]);

      expect(barBox).not.toBeNull();
      expect(eyebrowBox).not.toBeNull();
      expect(titleBox).not.toBeNull();
      expect(headlineBox).not.toBeNull();

      const intersects = (
        a: { x: number; y: number; width: number; height: number },
        b: { x: number; y: number; width: number; height: number },
      ) => {
        const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
        return xOverlap > 0 && yOverlap > 0;
      };

      expect(intersects(eyebrowBox!, headlineBox!), `eyebrow overlaps headline on ${route} @${vp.name}`).toBe(false);
      expect(intersects(titleBox!, headlineBox!), `title overlaps headline on ${route} @${vp.name}`).toBe(false);
      expect(intersects(barBox!, headlineBox!), `bar overlaps headline on ${route} @${vp.name}`).toBe(false);

      await context.close();
    });
  }
}
