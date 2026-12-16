import { test, expect } from '@playwright/test';
import { mockApi } from './fixtures/mockApi';

const routes = ['/tapes', '/static/shows'];
// 390: fails on main for /tapes and /static/shows (measured).
// 768: fails on main for /static/shows (1.41px) at scroll 0; /tapes is near-miss.
// 960/1100/1440/1920: not reproducible at scroll 0 with this mock (see PR notes); kept out to avoid false confidence.
const viewports = [
  { width: 390, height: 844, name: '390' },
  { width: 768, height: 1024, name: '768' },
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

const scrollViewports = [
  { width: 390, height: 844, name: '390' },
  { width: 1280, height: 800, name: '1280' },
];

for (const route of routes) {
  for (const vp of scrollViewports) {
    test(`PageBar stays below topbar when scrolled: ${route} @ ${vp.name}px`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      await mockApi(page);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);

      const scrolled = await page.evaluate(() => {
        const sc = document.querySelector('.workspace-content');
        if (!sc) return 0;
        sc.scrollTop = 400;
        return sc.scrollTop;
      });
      await page.waitForTimeout(200);

      const metrics = await page.evaluate(() => {
        const bar = document.querySelector('.app__bar');
        const topbar = document.querySelector('.workspace-topbar');
        const sc = document.querySelector('.workspace-content');
        if (!bar || !topbar || !sc) return null;
        const b = bar.getBoundingClientRect();
        const t = topbar.getBoundingClientRect();
        return {
          barTop: b.top,
          barBottom: b.bottom,
          topbarBottom: t.bottom,
          scrollTop: sc.scrollTop,
          gap: b.top - t.bottom,
        };
      });

      expect(metrics).not.toBeNull();
      expect(scrolled).toBeGreaterThan(0);
      // Bar stays visible below topbar (no overlap into topbar).
      expect(metrics!.gap).toBeGreaterThanOrEqual(-2);
      expect(metrics!.barBottom).toBeGreaterThan(metrics!.topbarBottom);

      await context.close();
    });
  }
}
