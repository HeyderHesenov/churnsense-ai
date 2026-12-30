/**
 * The end of Actions and of Measure (V2.5, release 1): which day it is in the demo, and the ways
 * to skip ahead and to begin again. A press moves the date once, whatever becomes of its answer.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { demoDate, demoTime, FIRST_DAY, skipAhead } from './demoDay';
import { expect, follow, press, settled, test, timePasses } from './fixtures';
import { LANGS, overflow, rememberLanguage, sidewaysInside } from './languages';
import { wearsTheLook } from './look';
import { ask, count, recordApi, SESSION, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const CLOCK = `${W}/clock/advance`;
const PAGES = ['/v2/actions', '/v2/measure'] as const;
const today = async (page: Page) =>
  (await ask<Schemas['WorkflowStatus']>(page, `${W}/status`)).clock.today;

for (const address of PAGES) {
  test(`${address}: a step moves the date once, says so, and keeps the focus`, async ({ page }) => {
    const sent = recordApi(page);
    await page.goto(address);
    await settled(page);
    await expect(demoDate(page)).toContainText(FIRST_DAY);
    await expect(demoTime(page)).toContainText(
      'The first plan opens a demo workspace of your own.',
    );
    await expect(demoTime(page)).not.toContainText('The data stays as of');
    expect(count(sent, 'POST', SESSION)).toBe(0);

    const step = demoTime(page).getByRole('button', { name: '7 days', exact: true });
    await step.focus();
    await press(step, 'Enter');
    // The line is a status: a screen reader hears the new day without going to it.
    await expect(demoTime(page).getByRole('status').first()).toHaveText(
      'Today in this demo: Nov 7, 2026',
    );
    await expect(step).toBeFocused();
    await expect(demoTime(page)).toContainText(
      'The data stays as of October 31, 2026, 7 days ago. The date does not move back; a new session starts there again.',
    );
    await expect(demoTime(page).getByText(/^The first plan opens/)).toBeHidden();
    expect(count(sent, 'POST', SESSION)).toBe(1);
    expect(count(sent, 'POST', CLOCK)).toBe(1);
  });
}

test('two tabs: every step taken in one is shown by the other, which nobody touches', async ({
  page,
  context,
  guard,
}) => {
  // Both read one workspace at the same time here, which refuses some of it; the page asks again.
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  await page.goto('/v2/actions');
  await settled(page);
  const other = await context.newPage();
  follow(other);
  const sent = recordApi(other);
  // What it was refused and has not been answered since.
  const waits = new Set<string>();
  other.on('response', (response) => {
    const { pathname, search } = new URL(response.url());
    if (response.ok()) waits.delete(pathname + search);
    else waits.add(pathname + search);
  });
  await other.goto('/v2/measure');
  await settled(other);

  // The step that opens the workspace, and the ones after it.
  await skipAhead(page, 7);
  await expect(demoDate(page)).toContainText('Nov 7, 2026');
  await expect(demoDate(other)).toContainText('Nov 7, 2026');
  await skipAhead(page, 1);
  await expect(demoDate(page)).toContainText('Nov 8, 2026');
  await expect(demoDate(other)).toContainText('Nov 8, 2026');
  expect(sent.filter(({ method }) => method !== 'GET')).toEqual([]);

  // And back, once it has read all of it: until then a page changes nothing in a workspace that
  // another tab opened. Its step starts from the day it shows, not from its first one.
  // (What was asked as of an earlier day is not on the page any more: nobody asks for it again.)
  const left = () => [...waits].filter((read) => !/as_of=(?!2026-11-08)/.test(read));
  await expect.poll(left).toEqual([]);
  await skipAhead(other, 1);
  await expect(demoDate(other)).toContainText('Nov 9, 2026');
  await expect(demoDate(page)).toContainText('Nov 9, 2026');
  expect(await today(page)).toBe('2026-11-09');
  for (const tab of [page, other]) await expect(tab.locator('[data-refusal]')).toHaveCount(0);
  await other.close();
});

for (const address of PAGES) {
  test(`${address}: a press while the step is on its way is not another step`, async ({ page }) => {
    const sent = recordApi(page);
    await page.goto(address);
    await settled(page);
    let release = () => {};
    const held = new Promise<void>((go) => (release = go));
    let asked = 0;
    await page.route(
      (url) => url.pathname === CLOCK,
      async (route) => {
        asked += 1;
        await held;
        await route.continue();
      },
    );
    const time = demoTime(page);
    await time.getByRole('button', { name: '7 days', exact: true }).dblclick();
    await expect.poll(() => asked).toBe(1);
    // Another step, and the same one by the keyboard: neither goes, now or later. A person can
    // press a button marked as disabled; Playwright does so only when it is told to.
    await time.getByRole('button', { name: '30 days', exact: true }).click({ force: true });
    await time.getByRole('button', { name: '7 days', exact: true }).press('Enter');
    release();
    await expect(demoDate(page)).toContainText('Nov 7, 2026');
    await settled(page);
    expect(asked).toBe(1);
    expect(count(sent, 'POST', CLOCK)).toBe(1);
    expect(await today(page)).toBe('2026-11-07');
  });
}

test('a step refused as busy is not sent again by itself, and the next press moves the date', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\/clock\/advance$/);
  await page.clock.install();
  await page.goto('/v2/actions');
  await settled(page);
  await skipAhead(page, 1); // the workspace is there: what is refused below is the step alone
  await expect(demoDate(page)).toContainText('Nov 1, 2026');
  let asked = 0;
  await page.route(
    (url) => url.pathname === CLOCK,
    async (route) => {
      asked += 1;
      if (asked > 1) return route.fallback();
      return route.fulfill({
        status: 409,
        headers: { 'Retry-After': '1' },
        json: { error: 'workspace_busy', detail: 'Refused by a test.' },
      });
    },
  );
  await skipAhead(page, 7);
  await expect(demoTime(page).getByRole('alert')).toContainText('Your workspace is busy.');
  await timePasses(page, 60_000); // long past every wait: a read would have been asked again
  expect(asked).toBe(1);
  await expect(demoDate(page)).toContainText('Nov 1, 2026');
  expect(await today(page)).toBe('2026-11-01');

  await skipAhead(page, 7);
  await expect(demoDate(page)).toContainText('Nov 8, 2026');
  await expect(demoTime(page).getByRole('alert')).toHaveCount(0);
  expect(asked).toBe(2);
});

for (const address of ['/v2/actions?currency=EUR&sort=mrr&finished=shown', '/v2/measure']) {
  test(`${address}: what is read after a step is asked for again when refused as busy`, async ({
    page,
    guard,
  }) => {
    guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
    await page.goto(address);
    await settled(page);
    const refused = new Set<string>();
    const answered = new Set<string>();
    const reads = (url: URL) => url.pathname.startsWith(`${W}/`) && url.pathname !== CLOCK;
    await page.route(reads, async (route) => {
      const read = route.request().url();
      if (refused.has(read)) {
        answered.add(read);
        return route.fallback();
      }
      refused.add(read);
      return route.fulfill({
        status: 409,
        headers: { 'Retry-After': '1' },
        json: { error: 'workspace_busy', detail: 'Refused by a test.' },
      });
    });
    await skipAhead(page, 7);
    await expect(demoDate(page)).toContainText('Nov 7, 2026');
    // The result as of the day before is no longer on the page, so nobody asks for it again.
    const shown = () => [...refused].filter((read) => !read.endsWith('as_of=2026-10-31')).sort();
    const left = () => shown().filter((read) => !answered.has(read));
    await expect.poll(left, { timeout: 20_000 }).toEqual([]);
    expect(refused.size).toBeGreaterThan(3);
    await settled(page);
    await expect(page.locator('[data-refusal]')).toHaveCount(0);
    const after = await page.locator('main').innerText();
    // As a page opened now, with nothing refused.
    await page.unroute(reads);
    await page.goto(address);
    await settled(page);
    expect(after).toBe(await page.locator('main').innerText());
  });
}

test('two presses in a row, and two tabs, move the date by one step', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  const sent = recordApi(page);
  await page.goto('/v2/actions');
  await settled(page);
  await demoTime(page).getByRole('button', { name: '1 day', exact: true }).dblclick();
  await expect(demoDate(page)).toContainText('Nov 1, 2026');
  await settled(page);
  expect(count(sent, 'POST', CLOCK)).toBe(1);
  expect(await today(page)).toBe('2026-11-01');

  // Another tab takes the same step from the same day at the same moment: it is one step.
  const other = await context.newPage();
  await other.goto('/v2/about');
  await page.route(
    (url) => url.pathname === CLOCK,
    async (route) => {
      await ask(other, CLOCK, { days: 1, from_day: '2026-11-01' });
      await route.continue();
    },
    { times: 1 },
  );
  await skipAhead(page, 1);
  await expect(demoDate(page)).toContainText('Nov 2, 2026');
  await settled(page);
  await expect(demoTime(page).getByRole('alert')).toHaveCount(0);
  expect(await today(page)).toBe('2026-11-02');
  await other.close();
});

test('a lost answer: the date moved once, and the next step starts from the day it moved to', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
  guard.allowFailedRequest(/\/api\/v2\//);
  await page.goto('/v2/actions');
  await settled(page);
  await page.route(
    (url) => url.pathname === CLOCK,
    async (route) => {
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort();
    },
    { times: 1 },
  );
  await skipAhead(page, 7);
  // Read again, the date says that it has moved; nothing asks to press once more.
  await expect(demoDate(page)).toContainText('Nov 7, 2026');
  // The new day stands a moment before the step ends, and a refusal would be told after that.
  await expect(demoTime(page).getByRole('button', { name: '7 days', exact: true })).toBeEnabled();
  await expect(demoTime(page).getByRole('alert')).toHaveCount(0);
  await skipAhead(page, 1);
  await expect(demoDate(page)).toContainText('Nov 8, 2026');
  expect(await today(page)).toBe('2026-11-08');
});

test('another number of days: up to what the API moves at once', async ({ page }) => {
  const sent = recordApi(page);
  await page.goto('/v2/actions');
  await settled(page);
  const other = demoTime(page).getByRole('button', { name: 'another number' });
  await other.press('Enter');
  await expect(other).toHaveAttribute('aria-expanded', 'true');
  const days = demoTime(page).getByLabel('Days, 1 to 120', { exact: true });
  for (const no of ['', '0', '121', '1.5']) {
    await days.fill(no);
    await days.press('Enter');
    expect(await days.evaluate((el: HTMLInputElement) => el.checkValidity()), no).toBe(false);
  }
  expect(count(sent, 'POST', CLOCK)).toBe(0);
  await days.fill('120');
  await days.press('Enter');
  await expect(demoDate(page)).toContainText('Feb 28, 2027');
  await expect(days).toBeFocused();
});

for (const lang of LANGS) {
  test(`the strip in every state fits and wears the look in ${lang}`, async ({ page }) => {
    test.setTimeout(60_000);
    await rememberLanguage(page, lang);
    await page.goto('/v2/actions?currency=GBP&sort=mrr&finished=shown');
    await settled(page);
    const strip = page.locator('main footer > section');
    const fits = async (state: string) => {
      for (const width of [1440, 768, 375, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${state}, ${lang}, ${String(width)} px`;
        await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
      }
    };
    await fits('the first day');
    await strip.locator('button[aria-expanded="false"]').press('Enter');
    await strip.locator('input').fill('30');
    await strip.locator('input').press('Enter');
    await expect(strip.locator('p')).toHaveCount(3);
    await settled(page);
    // The question before a new session, and the days still open beside it.
    await press(strip.locator('button:not([aria-disabled]):not([aria-expanded])').last());
    await expect(strip.locator('span[role="group"]')).toBeVisible();
    await fits('a later day, the question asked');
  });
}
