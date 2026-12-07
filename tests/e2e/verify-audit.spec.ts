import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'shots/verify';
fs.mkdirSync(SHOTS, { recursive: true });

const USER = { id: 'verify-user', email: 'verify@example.com', displayName: 'Verify', emailVerified: true };
const EMPTY_STATS = { entries: 0, songs: 0, averageRating: 0, streakDays: 0, moodCounts: [] };
const TRACK = {
  id: 'track-1', title: 'Room Tone', artist: 'Halden', source: 'audius', media_type: 'music',
  seconds: 180, stream_url: '/tone.wav', thumbnail_url: null, external_url: null,
};

function wavBytes(seconds = 10) {
  const rate = 8000;
  const samples = rate * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

type Options = {
  entries?: Array<Record<string, unknown>>;
  stats?: Record<string, unknown>;
  failSave?: boolean;
  suggestions?: Array<Record<string, unknown>>;
  trending?: boolean;
};

async function mockApp(page: Page, options: Options = {}) {
  const entries = options.entries ?? [];
  const json = (route: import('@playwright/test').Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  // Generic fallback first; specific routes registered later win in Playwright.
  await page.route('**/api/**', (route) => json(route, {
    mixes: [], items: [], shows: [], episodes: [], playlists: [], entries: [], suggestions: [], trending: {},
  }));
  await page.route('**/api/playlists*', (route) => json(route, { playlists: [] }));
  await page.route('**/api/podcasts/listen-later', (route) => json(route, { episodes: [] }));
  await page.route('**/api/podcasts/shows', (route) => json(route, { shows: [] }));
  await page.route('**/api/auth/me', (route) => json(route, { user: USER }));
  await page.route('**/api/music/mixes', (route) => json(route, { mixes: [] }));
  await page.route('**/api/music/now-playing', (route) => json(route, { nowPlaying: null }));
  await page.route('**/api/music/random-audius', (route) => json(route, { track: null }));
  await page.route('**/api/discover/trending', (route) => json(route, {
    trending: { music: options.trending ? [TRACK] : [], podcasts: [] },
  }));
  await page.route('**/api/library', (route) => json(route, { items: [] }));
  await page.route('**/api/journal/stats', (route) => json(route, options.stats ?? EMPTY_STATS));
  await page.route('**/api/search/suggest*', (route) => {
    const query = new URL(route.request().url()).searchParams.get('q')?.toLowerCase() ?? '';
    const all = options.suggestions ?? [];
    if (!query) return json(route, { suggestions: all });
    return json(route, { suggestions: all.filter((item) => String(item.title).toLowerCase().includes(query)) });
  });
  await page.route('**/api/journal/entries*', async (route) => {
    if (route.request().method() === 'POST') {
      if (options.failSave) return json(route, { error: 'Simulated save failure' }, 500);
      const body = route.request().postDataJSON() as Record<string, unknown>;
      return json(route, { entry: { id: `j-${body.entryDate}`, ...body, date: 'Tonight' } }, 201);
    }
    return json(route, { entries });
  });
  await page.route('**/tone.wav', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: wavBytes(120) }));
}

function errors(page: Page) {
  const found: string[] = [];
  const ignored = /Failed to load resource: net::ERR_/;
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (ignored.test(text)) return;
    found.push(text);
  });
  page.on('pageerror', (error) => found.push(error.message));
  return found;
}

async function gotoStable(page: Page, url: string, ready: () => Promise<void>) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await ready();
      return;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
}

async function openDiary(page: Page, options: Options = {}) {
  await mockApp(page, options);
  await gotoStable(page, '/diary', async () => {
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
  });
}

async function fillCheckIn(page: Page, note = 'A quiet small truth') {
  await page.getByRole('textbox', { name: /^Song/ }).fill('Room Tone');
  await page.getByRole('textbox', { name: /Artist/ }).fill('Halden');
  await page.getByPlaceholder(/Where were you/i).fill(note);
}

test.describe('A1 â€” date and night boundaries', () => {
  for (const [tz, offset] of [['UTC', 0], ['Asia/Phnom_Penh', 7], ['America/Los_Angeles', -8]] as const) {
    test.describe(`timezone ${tz}`, () => {
      test.use({ timezoneId: tz });

      test('header and check-in card agree at five clock boundaries', async ({ page }) => {
        await mockApp(page);
        await gotoStable(page, '/diary', async () => {
          await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
        });
        const cases: Array<[string, string]> = [
          ['02:17', 'December 2'],
          ['23:59', 'December 3'],
          ['00:00', 'December 3'],
          ['04:59', 'December 3'],
          ['05:01', 'December 4'],
        ];
        for (const [index, [localTime, expected]] of cases.entries()) {
          const day = localTime.startsWith('00:') || localTime.startsWith('04:') || localTime.startsWith('05:') ? 4 : 3;
          const utc = Date.UTC(2026, 11, day, Number(localTime.slice(0, 2)), Number(localTime.slice(3))) - offset * 3_600_000;
          if (index === 0) await page.clock.install({ time: new Date(utc) });
          else await page.clock.setFixedTime(new Date(utc));
          for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
              await page.reload({ waitUntil: 'domcontentloaded' });
              await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
              break;
            } catch (error) {
              if (attempt === 1) throw error;
            }
          }
          await expect(page.locator('.diary-intro__date')).toContainText(`Night of`);
          await expect(page.locator('.diary-intro__date')).toContainText(expected);
          await expect(page.locator('.diary-checkin__date')).toContainText(`Night of`);
          await expect(page.locator('.diary-checkin__date')).toContainText(expected);
        }
      });

      test('a 2:17AM entry is saved to the previous night', async ({ page }) => {
        await mockApp(page);
        await gotoStable(page, '/diary', async () => {
          await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
        });
        const utc = Date.UTC(2026, 11, 3, 2, 17) - offset * 3_600_000;
        await page.clock.install({ time: new Date(utc) });
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await page.reload({ waitUntil: 'domcontentloaded' });
            await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
            break;
          } catch (error) {
            if (attempt === 1) throw error;
          }
        }
        await fillCheckIn(page);
        await page.keyboard.press('Control+Enter');
        await expect(page.getByText(/One entry per night/i)).toBeVisible();
        const payload = await page.evaluate(() => localStorage.getItem('nocturne.diary.draft'));
        expect(payload).toBeNull();
        const card = page.locator('.diary-checkin__date time');
        await expect(card).toHaveAttribute('datetime', '2026-12-02');
      });
    });
  }
});

test.describe('A2/B/E â€” player overlap, layout, console, screenshots', () => {
  for (const width of [1920, 1280, 768, 390]) {
    test(`no content hidden behind player at ${width}px on four routes`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      const consoleErrors = errors(page);
      for (const route of ['/diary', '/movies/1458300', '/library', '/diary/stats']) {
        await mockApp(page);
        await gotoStable(page, route, async () => {
          await expect(page.locator('.workspace-player')).toBeVisible({ timeout: 10000 });
        });
        await page.locator('.workspace-content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
        await page.waitForTimeout(300);
        const probe = await page.evaluate(() => {
          const content = document.querySelector('.workspace-content');
          const player = document.querySelector('.workspace-player');
          const last = content?.lastElementChild;
          if (!content || !player) return null;
          return {
            gap: Math.round(player.getBoundingClientRect().top - (last?.getBoundingClientRect().bottom ?? 0)),
            padding: parseFloat(getComputedStyle(content).paddingBottom),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        expect(probe, `layout probe for ${route}`).not.toBeNull();
        expect(probe!.gap).toBeGreaterThanOrEqual(-1);
        expect(probe!.padding).toBeLessThanOrEqual(40); // no double player-height padding
        expect(probe!.overflow).toBe(0);
        await page.screenshot({ path: `${SHOTS}/layout-${width}-${route.replace(/\W/g, '_')}.png` });
      }
      expect(consoleErrors).toEqual([]);
    });
  }
});

test.describe('A3â€“A9 â€” shared layout bug re-checks', () => {
  test('icon inventory has no duplicates across nav, moods and player', async ({ page }) => {
    await openDiary(page);
    const inventory = await page.evaluate(() => ({
      nav: [...document.querySelectorAll('.workspace-sidebar [data-icon]')].map((el) => ({
        icon: el.getAttribute('data-icon'), label: el.closest('a,button')?.textContent?.trim() ?? '',
      })).filter((item) => !['', 'Discover', 'Library', 'Personal', 'Social', 'System'].includes(item.label)),
      mood: [...document.querySelectorAll('.diary-mood-option [data-icon]')].map((el) => ({
        icon: el.getAttribute('data-icon'), label: el.closest('button')?.textContent?.trim() ?? '',
      })).filter((item) => item.icon !== 'check'),
      player: [...document.querySelectorAll('.workspace-player [data-icon]')].map((el) => ({
        icon: el.getAttribute('data-icon'), label: el.closest('button,input')?.getAttribute('aria-label') ?? '',
      })).filter((item) => item.icon !== 'chevron-up'),
    }));
    const pairs = [...inventory.nav, ...inventory.mood, ...inventory.player];
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const item of pairs) {
      if (seen.has(item.icon)) duplicates.push(`${item.icon}: ${seen.get(item.icon)} / ${item.label}`);
      else seen.set(item.icon, item.label);
    }
    expect(duplicates, JSON.stringify(inventory)).toEqual([]);
  });

  test('sidebar groups hide empty groups, persist, auto-open active and expose tooltips when collapsed', async ({ page }) => {
    await mockApp(page);
    await page.goto('/tapes', { waitUntil: 'domcontentloaded' });
    const sections = page.locator('.workspace-nav-group');
    const count = await sections.count();
    for (let i = 0; i < count; i += 1) {
      expect(await sections.nth(i).locator('.workspace-nav-link').count()).toBeGreaterThan(0);
    }
    await page.getByRole('button', { name: /^Social$/ }).click();
    await expect(page.getByRole('button', { name: /^Social$/ })).toHaveAttribute('aria-expanded', 'false');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /^Social$/ })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('link', { name: 'Song Diary' }).click();
    await expect(page.getByRole('button', { name: /^Personal$/ })).toHaveAttribute('aria-expanded', 'true');
    await page.evaluate(() => localStorage.setItem('nocturne.sidebar.collapsed', 'true'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('link', { name: 'Song Diary' })).toHaveAttribute('title', 'Song Diary');
    const tabbable = await page.evaluate(() =>
      [...document.querySelectorAll('.workspace-sidebar a, .workspace-sidebar button')].filter((el) => !(el as HTMLElement).hasAttribute('disabled')).length,
    );
    expect(tabbable).toBeGreaterThan(5);
  });

  test('one H1, ordered headings, no hardcoded amber border, deep-link focus, mood radio and badge counts', async ({ page }) => {
    await mockApp(page);
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();
    const headings = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].map((el) => el.tagName));
    expect(headings.filter((tag) => tag === 'H1')).toHaveLength(1);
    expect(headings[0]).toBe('H1');
    expect(headings.indexOf('H2')).toBeGreaterThan(0);
    const stray = await page.evaluate(() => {
      const active = document.querySelector('.workspace-nav-link.is-active');
      const style = active ? getComputedStyle(active) : null;
      return { border: style?.borderLeftColor, width: style?.borderLeftWidth, shadow: style?.boxShadow };
    });
    expect(stray.border).toBe('rgba(0, 0, 0, 0)');
    expect(stray.shadow).not.toBe('none');

    await page.goto('/diary#check-in', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#check-in')).toBeInViewport();
    await expect(page.locator('#check-in')).toBeFocused();

    const radios = page.getByRole('radio');
    await radios.nth(1).click();
    await expect(radios.nth(1)).toHaveAttribute('aria-checked', 'true');
    await radios.nth(1).press('ArrowRight');
    await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');

    for (const [count, expected] of [[0, ''], [1, '1'], [9, '9'], [12, '9+']] as const) {
      const items = Array.from({ length: count }, (_, i) => ({
        id: `n${i}`, title: 'Note', body: 'Body', timestamp: 'now', read: false,
      }));
      await page.evaluate((value) => localStorage.setItem('nocturne_notifications_v1', JSON.stringify(value)), items);
      await page.reload({ waitUntil: 'domcontentloaded' });
      const badge = page.locator('.notification-badge');
      if (count === 0) await expect(badge).toHaveCount(0);
      else await expect(badge).toHaveText(expected);
    }
  });
});

test.describe('B â€” flow failures must be caught', () => {
  test('B1 empty state primary action and disabled year preview', async ({ page }) => {
    await openDiary(page);
    await expect(page.getByText('Your diary is still a blank page.')).toBeVisible();
    await page.getByRole('button', { name: /Leave tonight.{1,3}s song/i }).click();
    await expect(page.locator('#check-in')).toBeInViewport();
    await expect(page.locator('.diary-stats-ribbon__preview')).toHaveAttribute('aria-disabled', 'true');
  });

  test('B2 draft is restored, scoped per user, 800 chars enforced, cleared after save', async ({ page }) => {
    await openDiary(page);
    await page.getByRole('textbox', { name: /^Song/ }).fill('Room Tone');
    await page.getByRole('textbox', { name: /Artist/ }).fill('Halden');
    await page.getByPlaceholder(/Where were you/i).fill('draft note');
    await expect(page.getByText('10/800 characters')).toBeVisible();
    const draftKey = await page.evaluate(() => Object.keys(localStorage).find((key) => key.startsWith('nocturne.diary.draft:')));
    expect(draftKey).toBe('nocturne.diary.draft:verify-user');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('textbox', { name: /^Song/ })).toHaveValue('Room Tone');
    const note = page.getByPlaceholder(/Where were you/i);
    await note.fill('x'.repeat(900));
    await expect(note).toHaveValue('x'.repeat(800));
    await page.keyboard.press('Control+Enter');
    await expect(page.getByText(/One entry per night/i)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('nocturne.diary.draft:verify-user'))).toBeNull();
  });

  test('B2 edit, delete and undo keep one entry per night', async ({ page }) => {
    await openDiary(page);
    await fillCheckIn(page);
    await page.keyboard.press('Control+Enter');
    await expect(page.getByRole('button', { name: /Edit/i })).toBeVisible();
    await page.getByRole('button', { name: /Edit/i }).click();
    await expect(page.getByRole('radiogroup')).toBeVisible();
    await page.keyboard.press('Control+Enter');
    await expect(page.getByText(/One entry per night/i)).toBeVisible();
    await page.getByRole('button', { name: /Delete/i }).click();
    await expect(page.getByRole('button', { name: /Undo/i })).toBeVisible();
    await page.getByRole('button', { name: /Undo/i }).click();
    await expect(page.getByText(/One entry per night/i)).toBeVisible();
  });

  test('B2 failed save rolls back optimistically and double-click creates one entry', async ({ page }) => {
    await openDiary(page, { failSave: true });
    await fillCheckIn(page);
    const save = page.getByRole('button', { name: /Save this night/i });
    await save.dblclick();
    await expect(page.locator('.diary-error')).toContainText('Simulated save failure');
    await expect(page.getByRole('radiogroup')).toBeVisible();
    const entriesAfterFailure = await page.evaluate(() => document.querySelectorAll('.diary-entry').length);
    expect(entriesAfterFailure).toBe(0);
  });

  test('B2 double-click on Save creates one entry only', async ({ page }) => {
    await openDiary(page);
    await fillCheckIn(page);
    let posts = 0;
    await page.route('**/api/journal/entries', async (route) => {
      if (route.request().method() === 'POST') {
        posts += 1;
        const body = route.request().postDataJSON() as Record<string, unknown>;
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ entry: { id: `j-${body.entryDate}`, ...body, date: 'Tonight' } }) });
      } else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [] }) });
    });
    await page.getByRole('button', { name: /Save this night/i }).dblclick();
    await expect(page.getByText(/One entry per night/i)).toBeVisible();
    expect(posts).toBe(1);
  });

  test('B3 month grouping, filter, show more and stored playable track plays directly', async ({ page }) => {
    const entries = Array.from({ length: 8 }, (_, i) => ({
      id: `j${i}`, entryDate: `2026-11-${String(20 + i).padStart(2, '0')}`, date: 'Tonight',
      mood: i % 2 ? 'quiet' : 'tender', song: `Song ${i}`, artist: 'Halden', note: `note ${i}`, rating: 4,
    }));
    await openDiary(page, { entries, stats: { ...EMPTY_STATS, entries: 8 } });
    await expect(page.locator('.diary-month__label').first()).toBeVisible();
    await page.getByRole('button', { name: 'quiet' }).first().click();
    await expect(page.locator('.diary-entry')).toHaveCount(4);
    await page.getByRole('button', { name: 'All' }).click();
    await expect(page.getByRole('button', { name: /Show more entries/i })).toBeVisible();
    await page.getByRole('button', { name: /Show more entries/i }).click();
    await expect(page.locator('.diary-entry')).toHaveCount(8);
  });

  test('B4 year view covers 53 weeks, top songs, and back preserves scroll', async ({ page }) => {
    const entries = Array.from({ length: 200 }, (_, i) => {
      const date = new Date(2026, 0, 1 + i);
      return {
        id: `j${i}`,
        entryDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
        date: 'Tonight', mood: ['quiet', 'tender', 'restless'][i % 3], song: `Song ${i % 7}`, artist: 'Halden', note: 'n', rating: 4,
      };
    });
    await openDiary(page, { entries, stats: { entries: 200, songs: 7, averageRating: 4, streakDays: 3, moodCounts: [] } });
    await expect.poll(() => page.locator('.workspace-content').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(400);
    await page.locator('.workspace-content').evaluate((element) => { element.scrollTop = 400; });
    await page.getByRole('link', { name: /See your year/i }).click();
    await expect(page.locator('.diary-heatmap__cell')).toHaveCount(371);
    await expect(page.getByText(/Songs you kept returning to/i)).toBeVisible();
    await page.getByRole('link', { name: /Back to the diary/i }).click();
    await expect.poll(() => page.locator('.workspace-content').evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  });

  test('B5 mobile drawer focus trap and Esc', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDiary(page);
    await page.getByRole('button', { name: /Open navigation/i }).click();
    await expect(page.locator('.workspace-sidebar')).toBeVisible();
    await expect.poll(() => page.evaluate(() =>
      document.querySelector('.workspace-sidebar')?.contains(document.activeElement) ?? false,
    )).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.workspace--menu-open')).toHaveCount(0);
  });

  test('B6 player controls, seek, volume, queue, sleep timer and Space guard', async ({ page }) => {
    await openDiary(page, { trending: true });
    await expect(page.locator('.idle-recommendation-card').first()).toBeVisible();
    await page.locator('.idle-recommendation-card').first().click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('slider', { name: 'Track progress' }).fill('30');
    await page.getByRole('slider', { name: 'Volume' }).fill('0.4');
    await expect(page.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Shuffle' }).click();
    await expect(page.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Queue' }).click();
    await expect(page.getByRole('dialog', { name: /playback queue/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('textbox', { name: /^Song/ }).fill('typing');
    await page.keyboard.press('Space');
    expect(await page.getByRole('button', { name: 'Pause' }).count()).toBeGreaterThan(0); // Space typed, not toggled
  });

  test('B6 unknown duration disables the seek slider and shows --:--', async ({ page }) => {
    await openDiary(page, { trending: true });
    await page.route('**/tone.wav', (route) => route.abort('failed'));
    await expect(page.locator('.idle-recommendation-card').first()).toBeVisible();
    await page.locator('.idle-recommendation-card').first().click();
    await expect(page.getByRole('slider', { name: 'Track progress' })).toBeDisabled();
    await expect(page.locator('.workspace-player__time')).toContainText('--:--');
  });

  test('B7 search groups include People, keyboard, recents, no results and Esc focus return', async ({ page }) => {
    await openDiary(page, {
      suggestions: [
        { id: 's1', title: 'Song One', media_type: 'music', source: 'audius', thumbnail_url: null, stream_url: null },
        { id: 'p1', title: 'Song Story', media_type: 'podcast', source: 'librivox', thumbnail_url: null },
        { id: 'u1', title: 'Song June', media_type: 'person', source: 'local', thumbnail_url: null },
        { id: 'm1', title: 'Movie Song', media_type: 'movie', source: 'tmdb', thumbnail_url: null },
      ],
    });
    await page.keyboard.press('Control+k');
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Search');
    const search = page.getByRole('textbox', { name: 'Search' });
    await search.fill('song');
    await expect(page.getByText('Songs', { exact: true })).toBeVisible();
    await expect(page.getByText('Stories', { exact: true })).toBeVisible();
    await expect(page.getByText('People', { exact: true })).toBeVisible();
    await expect(page.getByText('Movies & TV', { exact: true })).toBeVisible();
    await search.press('ArrowDown');
    await search.press('Enter');
    await page.keyboard.press('Control+k');
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe('Search');
    await page.getByRole('textbox', { name: 'Search' }).fill('zzzznotfound');
    await expect(page.getByText(/No results for/i)).toBeVisible();
    await page.locator('.command-palette-modal').getByRole('button', { name: 'quiet' }).click();
    await expect(page.getByRole('textbox', { name: 'Search' })).toHaveValue('quiet');
    await page.keyboard.press('Escape');
    await expect(page.locator('.command-palette-modal')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /command palette/i })).toBeFocused();
  });

  test('B8 notification mark-read and avatar menu navigation', async ({ page }) => {
    await mockApp(page);
    await page.addInitScript(() => {
      localStorage.setItem('nocturne_notifications_v1', JSON.stringify([
        { id: 'n1', title: 'First', body: 'Body', timestamp: 'now', read: false },
        { id: 'n2', title: 'Second', body: 'Body', timestamp: 'now', read: false },
      ]));
    });
    await page.goto('/diary', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.notification-badge')).toHaveText('2');
    await page.getByRole('button', { name: /Notifications/i }).click();
    await page.getByRole('button', { name: /Mark all read/i }).click();
    await expect(page.locator('.notification-badge')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /User account menu/i }).click();
    await page.getByRole('menuitem', { name: /Settings/i }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });
});

test.describe('E â€” regressions, console, axe', () => {
  const pages = ['/movies/1458300', '/tapes', '/search', '/trending', '/library', '/playlists', '/static/shows', '/static/saved', '/diary/stats', '/diary', '/mood'];
  for (const route of pages) {
    test(`${route} at 1920 and 390 has no console errors or serious axe findings`, async ({ page }) => {
      for (const width of [1920, 390]) {
        await page.setViewportSize({ width, height: 900 });
        const consoleErrors = errors(page);
        await mockApp(page);
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await page.goto(route, { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.workspace-content')).toBeVisible({ timeout: 10000 });
            break;
          } catch (error) {
            if (attempt === 1) throw error;
          }
        }
        await page.waitForTimeout(500);
        if (route === '/mood') await expect(page).toHaveURL(/\/diary$/);
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''));
        expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
        expect(consoleErrors).toEqual([]);
        await page.screenshot({ path: `${SHOTS}/regression-${width}-${route.replace(/\W/g, '_')}.png` });
      }
    });
  }
});
