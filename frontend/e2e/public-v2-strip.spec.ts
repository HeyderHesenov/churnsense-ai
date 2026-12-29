/**
 * The end of Actions and of Measure (V2.5, release 1): which day it is in the demo, and the ways
 * to skip ahead and to begin again. A press moves the date once, whatever becomes of its answer.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { demoDate, demoTime, FIRST_DAY, skipAhead } from './demoDay';
import { expect, press, settled, test } from './fixtures';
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
