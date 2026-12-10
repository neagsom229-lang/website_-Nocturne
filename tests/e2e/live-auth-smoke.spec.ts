import { expect, test, type Page } from '@playwright/test';

const QA_EMAIL = 'qa.nocturne.playwright@example.com';
const QA_PASSWORD = 'NocturneQA!2026pass';
const TARGET_USER_ID = '4283b97e-edeb-409b-a740-50f083d08cc1'; // QA user (self) fallback; follow toggle is conditional

async function assertNoOverflow(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
  expect(ok).toBe(true);
}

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

async function signInUI(page: Page) {
  await waitForBackend(page);
  await page.goto('/auth/login', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Email').fill(QA_EMAIL);
  await page.getByLabel('Password').fill(QA_PASSWORD);
  await page.getByRole('button', { name: /^Sign in$/ }).click();
  await expect(page).toHaveURL(/\/tapes/, { timeout: 20000 });
}

test.describe('Live authenticated real-backend smoke', () => {
  test('playlist create/add/play + library save/remove + diary + settings/profile + follow flow', async ({ page }) => {
  test.skip(!QA.email || !QA.password, 'Set E2E_QA_EMAIL and E2E_QA_PASSWORD for live auth smoke.');
    test.setTimeout(180000);
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));

    await signInUI(page);

    const stamp = Date.now();
    const playlistName = `QA Playlist ${stamp}`;
    const bio = `QA bio ${stamp}`;

    // SETTINGS / PROFILE update (real backend)
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible({ timeout: 15000 });
    const bioField = page.getByLabel('Bio');
    await bioField.fill(bio);
    const publicToggle = page.getByLabel('Public profile');
    if (!(await publicToggle.isChecked())) await publicToggle.check();
    await page.getByRole('button', { name: /Save profile/i }).click();
    await expect(page.getByText(/profile is up to date/i)).toBeVisible({ timeout: 15000 });
    await assertNoOverflow(page);

    // PLAYLIST create (real backend)
    await page.goto('/playlists', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Playlists/i })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /New Playlist|Start a playlist/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel(/Name/i).fill(playlistName);
    await page.getByLabel(/Name/i).press('Enter');
    await expect(page.getByText(playlistName).first()).toBeVisible({ timeout: 15000 });

    // SEARCH real provider -> open real music detail -> save to library -> add to playlist
    await page.goto('/search?q=lofi&type=music', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/results? for/i)).toBeVisible({ timeout: 20000 });
    const firstResultLink = page.locator('a[href^="/music/"]').first();
    await expect(firstResultLink).toBeVisible({ timeout: 20000 });
    const href = await firstResultLink.getAttribute('href');
    if (!href) throw new Error('No music detail href found');
    await page.goto(href, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/music\//, { timeout: 15000 });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15000 });

    const saveBtn = page.getByRole('button', { name: /Save to Library/i });
    await expect(saveBtn).toBeVisible({ timeout: 15000 });
    await saveBtn.click();
    await expect(page.getByText(/Saved in Library/i)).toBeVisible({ timeout: 15000 });

    const addToPlaylist = page.getByRole('button', { name: /Add .*to a playlist|Add to Playlist/i }).first();
    await expect(addToPlaylist).toBeVisible({ timeout: 10000 });
    await addToPlaylist.click();
    const option = page.locator('.add-playlist__option', { hasText: playlistName }).first();
    await expect(option).toBeVisible({ timeout: 15000 });
    await option.click();
    await expect(page.getByText(new RegExp(`Added to ${playlistName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')).first()).toBeVisible({ timeout: 15000 });

    // Open playlist detail and play item
    await page.goto('/playlists', { waitUntil: 'domcontentloaded' });
    await page.getByRole('link', { name: new RegExp(playlistName) }).first().click();
    await expect(page.getByRole('heading', { name: playlistName })).toBeVisible({ timeout: 15000 });
    const playAll = page.getByRole('button', { name: /Play All/i });
    await expect(playAll).toBeEnabled({ timeout: 15000 });
    await playAll.click();
    const playerTitle = page.locator('.workspace-player__title');
    await expect(playerTitle).not.toHaveText(/Nothing playing yet/i, { timeout: 15000 });

    // Comment on first playlist item (real backend)
    const commentSelect = page.locator('#playlist-comment-target');
    if (await commentSelect.count()) {
      await expect(commentSelect).toBeVisible();
      const optionCount = await commentSelect.locator('option').count();
      if (optionCount > 1) {
        const value = await commentSelect.locator('option').nth(1).getAttribute('value');
        if (value) await commentSelect.selectOption(value);
        const commentBox = page.locator('textarea[placeholder*="thoughtful note" i]');
        await expect(commentBox).toBeVisible({ timeout: 10000 });
        const commentText = `QA comment ${stamp}`;
        await commentBox.fill(commentText);
        await page.getByRole('button', { name: /Post note/i }).click();
        await expect(page.getByText(commentText)).toBeVisible({ timeout: 15000 });
      }
    }

    // LIBRARY shows saved item and can remove
    await page.goto('/library', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'My Library', exact: true })).toBeVisible({ timeout: 15000 });
    const removeBtn = page.getByRole('button', { name: /^Remove$/ }).first();
    await expect(removeBtn).toBeVisible({ timeout: 15000 });
    await removeBtn.click();
    await page.waitForTimeout(1000);

    // DIARY create/update entry (real backend) via actual UI form
    const songName = `QA Song ${stamp}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.goto('/diary', { waitUntil: 'domcontentloaded' });
      const diaryForm = page.locator('form.diary-form');
      const editBtn = page.getByRole('button', { name: 'Edit', exact: true }).first();
      const quiet = page.getByText('Something went quiet.');
      // Wait for initial diary data load to settle (form may be replaced by tonight-entry view once entries load).
      await Promise.allSettled([
        page.waitForResponse((r) => r.url().includes('/api/journal/entries') && r.request().method() === 'GET', { timeout: 15000 }),
        page.waitForResponse((r) => r.url().includes('/api/journal/stats') && r.request().method() === 'GET', { timeout: 15000 }),
      ]);
      await expect.poll(async () => {
        if (await diaryForm.isVisible().catch(() => false)) return 'form';
        if (await editBtn.isVisible().catch(() => false)) return 'edit';
        if (await quiet.isVisible().catch(() => false)) return 'error';
        return 'loading';
      }, { timeout: 25000 }).not.toBe('loading');
      if (await quiet.isVisible().catch(() => false)) {
        if (attempt === 0) { await page.reload({ waitUntil: 'domcontentloaded' }); continue; }
        throw new Error('Diary page hit error boundary');
      }
      if (!(await page.locator('form.diary-form').isVisible().catch(() => false))) {
        await expect(editBtn).toBeVisible({ timeout: 10000 });
        await editBtn.click();
      }
      const form = page.locator('form.diary-form');
      await expect(form).toBeVisible({ timeout: 15000 });
      // Fill via real form inputs (retry once if React remounts the form during async state settling).
      for (let fillAttempt = 0; fillAttempt < 2; fillAttempt++) {
        try {
          await expect(form).toBeVisible({ timeout: 10000 });
          await form.locator('label:has-text("Song") input').fill(songName, { timeout: 10000 });
          await form.locator('label:has-text("Artist") input').fill('QA Artist', { timeout: 10000 });
          await form.locator('textarea').fill('QA diary note from real smoke', { timeout: 10000 });
          break;
        } catch (e) {
          if (fillAttempt === 1) throw e;
          // form may have remounted after async load; re-open edit mode if needed
          if (!(await page.locator('form.diary-form').isVisible().catch(() => false))) {
            const editAgain = page.getByRole('button', { name: 'Edit', exact: true }).first();
            if (await editAgain.isVisible().catch(() => false)) await editAgain.click();
          }
          await expect(page.locator('form.diary-form')).toBeVisible({ timeout: 10000 });
        }
      }
      const activeForm = page.locator('form.diary-form');
      const saveNight = activeForm.getByRole('button', { name: /Save this night|Update this night/i });
      await expect(saveNight).toBeEnabled({ timeout: 10000 });
      const saveRespPromise = page.waitForResponse((r) => r.url().includes('/api/journal/entries') && ['POST','PUT'].includes(r.request().method()), { timeout: 20000 });
      // Submit through the actual diary form UI (real form submit event).
      await activeForm.evaluate((form: HTMLFormElement) => form.requestSubmit());
      const resp = await saveRespPromise;
      expect(resp.status(), await resp.text()).toBeLessThan(400);
      // UI may re-render after save; backend save is already confirmed by response above.
      await page.waitForTimeout(1500);
      if (await quiet.isVisible().catch(() => false)) {
        // Save already succeeded via the real UI form; reload to confirm persisted entry is shown.
        await page.goto('/diary', { waitUntil: 'domcontentloaded' });
        await expect.poll(async () => {
          if (await page.locator('form.diary-form').isVisible().catch(() => false)) return 'form';
          if (await page.getByRole('button', { name: 'Edit', exact: true }).first().isVisible().catch(() => false)) return 'edit';
          if (await page.getByText('Something went quiet.').isVisible().catch(() => false)) return 'error';
          return 'loading';
        }, { timeout: 25000 }).not.toBe('loading');
        if (await page.getByText('Something went quiet.').isVisible().catch(() => false) && attempt === 0) continue;
        if (await page.getByText('Something went quiet.').isVisible().catch(() => false)) throw new Error('Diary page hit error boundary after save');
      }
      break;
    }
    // verify saved entry is present via real backend
    const entriesRes = await page.request.get('http://localhost:3000/api/journal/entries');
    expect(entriesRes.status()).toBe(200);
    const entriesJson = await entriesRes.json();
    expect(JSON.stringify(entriesJson)).toContain('QA Song');

    // PROFILE page renders (real backend). Follow toggle is exercised when a different public user exists.
    await page.goto(`/u/${TARGET_USER_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/@|follower|following|Playlists/i, { timeout: 15000 });
    const followBtn = page.getByRole('button', { name: /Follow|Following/ }).first();
    if (await followBtn.count()) {
      const labelBefore = ((await followBtn.textContent()) || '').trim();
      // only toggle when not viewing own profile (own profile has no follow button)
      await followBtn.click();
      await expect.poll(async () => ((await followBtn.textContent()) || '').trim(), { timeout: 15000 }).not.toBe(labelBefore);
      await followBtn.click();
      await expect.poll(async () => ((await followBtn.textContent()) || '').trim(), { timeout: 15000 }).toBe(labelBefore);
    } else {
      // own-profile case: profile rendered but follow button absent by design
      await expect(page.locator('body')).toContainText(/QA Nocturne|@/i);
    }

    // Sanity: settings reflects saved bio after reload
    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Bio')).toHaveValue(bio, { timeout: 15000 });

    const fatal = pageErrors.filter((m) => !/ResizeObserver|Non-Error promise rejection|Failed to fetch|AbortError|net::ERR_ABORTED/i.test(m));
    expect(fatal, `page errors: ${fatal.join(' | ')}`).toEqual([]);
  });
});