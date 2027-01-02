/**
 * Measure in V2.5, release 1, in the public demo: its three parts, an outcome corrected and
 * put back, and what of it the other parts then say. Two tabs, a lost answer and a second
 * press never write twice; a day already measured stays as it was; and loading, an error, an
 * empty workspace and long names keep the look at every width.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { day, demoDate, demoTime, shortDay, skipAhead } from './demoDay';
import { expect, follow, press, settled, test } from './fixtures';
import {
  axe,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { wearsTheLook } from './look';
import { ask, count, recordApi, SESSION, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const PARTS = ['retention', 'experiments', 'outcomes'] as const;
const at = (tab: (typeof PARTS)[number]) => `/v2/measure?tab=${tab}`;
const SAVED = 'The correction is saved. The first record stays below.';

async function visit(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settled(page);
}
const facts = (page: Page) => page.getByRole('table', { name: 'Recorded outcomes' });
const row = (page: Page, account: string) =>
  facts(page).getByRole('row').filter({ hasText: account });
/** What stands below a record: its history, and the form that corrects it. */
const below = (page: Page, account: string) =>
  row(page, account).locator('xpath=following-sibling::*[1]');
const history = (page: Page, account: string) => below(page, account).getByRole('listitem');

async function correct(page: Page, account: string, mrr: string | null, reason: string) {
  const form = below(page, account).getByRole('form');
  if ((await form.count()) === 0) {
    await press(row(page, account).getByRole('button', { name: /^Correct/ }));
  }
  await press(form.getByRole('button', { name: mrr === null ? 'Churned' : 'Retained' }));
  if (mrr !== null) await form.getByRole('textbox', { name: /^MRR/ }).fill(mrr);
  await form.getByRole('textbox', { name: 'Reason (required)' }).fill(reason);
  await press(form.getByRole('button', { name: 'Save the correction' }));
}

/** What the last window says as of a day: customers kept, and the counts of both arms together. */
async function lately(page: Page, asOf: string) {
  const { experiments } = await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`);
  const { experiment_id: id = '', version = 0 } = experiments[0]?.definition ?? {};
  const { rows } = await ask<Schemas['OutcomePage']>(page, `${W}/outcomes?page_size=1`);
  const { window_start: from = '', window_end: to = '' } = rows[0] ?? {};
  expect(to).toBe(day(0));
  const kept = await ask<Schemas['RetentionMetrics']>(
    page,
    `${W}/retention-metrics?window_start=${from}&window_end=${to}&as_of=${asOf}`,
  );
  const { control, treatment } = await ask<Schemas['ExperimentAnalysis']>(
    page,
    `${W}/experiments/${id}/versions/${String(version)}/analysis?as_of=${asOf}`,
  );
  return {
    kept: [kept.logo_retention.numerator, kept.logo_retention.denominator],
    percent: kept.logo_retention.percent,
    revenue: kept.revenue.map(({ currency, grr, nrr }) => [currency, grr.numerator, nrr.numerator]),
    churned: control.churned + treatment.churned,
  };
}

/** An account of the first page of outcomes that stayed and is in the experiment. */
async function one(page: Page): Promise<Schemas['OutcomePage']['rows'][number]> {
  const { experiments } = await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`);
  const { experiment_id: id = '' } = experiments[0]?.definition ?? {};
  const inside = await ask<Schemas['AssignmentPage']>(
    page,
    `${W}/experiments/${id}/versions/1/assignments?page_size=100`,
  );
  const { rows } = await ask<Schemas['OutcomePage']>(page, `${W}/outcomes?page=1&page_size=10`);
  const accounts = new Set(inside.rows.map(({ account_id: account }) => account));
  const found = rows.find((each) => each.status === 'retained' && accounts.has(each.account_id));
  if (!found) throw new Error('no such account on the first page');
  return found;
}

test('an outcome is corrected and put back, and every part of Measure follows', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const sent = recordApi(page);
  const bodies: string[] = [];
  page.on('response', async (response) => {
    if (response.url().endsWith('/corrections')) bodies.push(await response.text());
  });
  for (const tab of PARTS) await visit(page, at(tab));
  const { account_id: account, ending_mrr: mrr } = await one(page);
  if (mrr === null) throw new Error('an account that stayed has its MRR');
  const first = await lately(page, day(0));
  expect(count(sent, 'POST', SESSION)).toBe(0); // reading opened no workspace

  await correct(page, account, null, 'The last invoice was refunded.');
  await expect(page.getByText(SAVED)).toBeFocused();
  expect(count(sent, 'POST', SESSION)).toBe(1);
  await expect(row(page, account)).toContainText('Churned');
  await expect(history(page, account)).toHaveCount(2);
  await expect(history(page, account).nth(1)).toContainText('The last invoice was refunded.');
  await settled(page);
  const second = await lately(page, day(0));
  expect(second.kept).toEqual([(first.kept[0] ?? 0) - 1, first.kept[1]]);
  expect(second.churned).toBe(first.churned + 1);
  expect(second.revenue).not.toEqual(first.revenue);
  await page.getByRole('tab', { name: 'Retention' }).click();
  await expect(
    page.getByText(
      `${String(second.percent)}% of the ${(second.kept[1] ?? 0).toLocaleString('en-US')} customers`,
    ),
  ).toBeVisible();

  // The next day it is put back: that day says so, and the day before stays as it was measured.
  await skipAhead(page, 1);
  await expect(demoDate(page)).toContainText(shortDay(1));
  await visit(page, at('outcomes'));
  await correct(page, account, mrr, 'The refund was another customer’s.');
  await expect(page.getByText(SAVED)).toBeFocused();
  await expect(history(page, account)).toHaveCount(3);
  await expect(history(page, account).nth(0)).toContainText('First record: Retained');
  await expect(history(page, account).nth(2)).toContainText(shortDay(1));
  await expect(history(page, account).nth(2)).toContainText(/Churned.* → Retained/);
  await settled(page);
  expect(await lately(page, day(1))).toEqual(first);
  expect(await lately(page, day(0))).toEqual(second);
  expect(count(sent, 'POST', /\/corrections$/)).toBe(2);
  // Nor does an answer say in which arm the account is.
  expect(bodies).toHaveLength(2);
  for (const body of bodies)
    expect(body).not.toMatch(/\barm\b|control|treatment|assign|experiment/i);
});

test('two tabs: the second correction is written only once its writer has seen the first', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  await visit(page, at('outcomes'));
  const { account_id: account } = await one(page);
  await skipAhead(page, 1); // the workspace both tabs have
  await expect(demoDate(page)).toContainText(shortDay(1));
  await settled(page);
  const other = await context.newPage();
  follow(other);
  await visit(other, at('outcomes'));
  await press(row(other, account).getByRole('button', { name: /^Correct/ }));
  const form = below(other, account).getByRole('form');
  await form.getByRole('textbox', { name: 'Reason (required)' }).fill('From the second tab.');

  await correct(page, account, '10.00', 'From the first tab.');
  await expect(page.getByText(SAVED)).toBeFocused();

  // What was typed is there, what the first tab wrote is shown, and nothing was written over it.
  await press(form.getByRole('button', { name: 'Save the correction' }));
  await expect(form.getByRole('alert')).toBeFocused();
  await expect(history(other, account)).toHaveCount(2);
  await expect(history(other, account).nth(1)).toContainText('From the first tab.');
  await expect(form.getByRole('textbox', { name: 'Reason (required)' })).toHaveValue(
    'From the second tab.',
  );
  await press(form.getByRole('button', { name: 'Save the correction' }));
  await expect(history(other, account)).toHaveCount(3);
  await expect(history(other, account).nth(2)).toContainText('Retained, $10.00 → Churned');
  await other.close();
});

test('two presses and a lost answer write one correction', async ({ page, guard }) => {
  await visit(page, at('outcomes'));
  const { account_id: account, outcome_id: id } = await one(page);
  guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
  guard.allowFailedRequest(/\/corrections$/);
  let asked = 0;
  await page.route(/\/corrections$/, async (route) => {
    asked += 1;
    expect((await route.fetch()).ok()).toBe(true); // the server has written it
    await route.abort('failed');
  });
  await press(row(page, account).getByRole('button', { name: /^Correct/ }));
  const form = below(page, account).getByRole('form');
  await form.getByRole('textbox', { name: 'Reason (required)' }).fill('Once.');
  await form.getByRole('button', { name: 'Save the correction' }).dblclick();
  await expect(page.getByText(SAVED)).toBeFocused();
  await expect(history(page, account)).toHaveCount(2);
  expect(asked).toBe(1);
  const { corrections } = await ask<Schemas['OutcomePage']>(
    page,
    `${W}/outcomes?page=1&page_size=10`,
  );
  expect(corrections.filter((each) => each.outcome_id === id)).toHaveLength(1);
});

test('two tabs opened at once, every read refused once as busy, show by themselves', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  await visit(page, at('retention'));
  const whole = await page.locator('main').innerText();
  const other = await context.newPage();
  follow(other);
  for (const tab of [page, other]) {
    const refused = new Set<string>();
    await tab.route(
      (url) => url.pathname.startsWith(`${W}/`),
      async (route) => {
        const read = route.request().url();
        if (refused.has(read)) return route.fallback();
        refused.add(read);
        return route.fulfill({
          status: 409,
          headers: { 'Retry-After': '1' },
          json: { error: 'workspace_busy', detail: 'Refused by a test.' },
        });
      },
    );
  }
  await Promise.all([page, other].map((tab) => tab.goto(at('retention'))));
  for (const tab of [page, other]) {
    await expect.poll(() => tab.locator('main').innerText(), { timeout: 20_000 }).toBe(whole);
    await expect(tab.locator('[data-refusal]')).toHaveCount(0);
  }
  await other.close();
});

const EMPTY: Record<string, unknown> = {
  '/outcome-windows': { windows: [], total: 0 },
  '/experiments': { experiments: [], total: 0 },
  '/outcomes': { rows: [], total: 0, page: 1, pages: 1, first_records: [], corrections: [] },
  '/task-outcome-links': { associations: [], total: 0 },
};

for (const tab of PARTS) {
  test(`${tab}: loading, an error and nothing recorded pass axe and wear the look`, async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);
    guard.allowConsole(/status of 503/, /^\/api\/v2\/workflow\//);
    const clean = async (state: string) => {
      for (const width of [1440, 375] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${tab}, ${state}, ${String(width)} px`;
        expect(await axe(page), where).toEqual([]);
        // The look is read of a page at rest, which this one is not while it waits.
        if (state !== 'loading') await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
      }
    };
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let state: 'down' | 'empty' = 'down';
    const parts = (url: URL) => url.pathname.startsWith(`${W}/`) && url.pathname !== `${W}/status`;
    await page.route(parts, async (route) => {
      await gate;
      if (state === 'down') {
        return route.fulfill({ status: 503, json: { error: 'unavailable', detail: 'Down.' } });
      }
      const path = new URL(route.request().url()).pathname.slice(W.length);
      const answer = Object.entries(EMPTY).find(([name]) => name === path);
      if (!answer) return route.fallback();
      const real = (await (await route.fetch()).json()) as object;
      return route.fulfill({ json: { ...real, ...(answer[1] as object) } });
    });
    await page.goto(at(tab));
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByText('Loading the').first()).toBeAttached();
    await clean('loading');
    release();
    const again = panel.getByRole('button', { name: 'Try again' });
    await expect(again.first()).toBeVisible();
    await settled(page);
    await clean('an error');
    state = 'empty';
    while ((await again.count()) > 0) {
      await again.first().click();
      await settled(page);
    }
    await expect(
      panel.getByText(/No outcome is recorded yet|No experiment has been declared/).first(),
    ).toBeVisible();
    await clean('nothing recorded');
  });
}

for (const lang of LANGS) {
  for (const tab of PARTS)
    test(`${tab}, its forms open, fits and reads in ${lang}`, async ({ page }) => {
      test.setTimeout(120_000);
      const untranslated: string[] = [];
      page.on('console', (message) => {
        if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
      });
      await rememberLanguage(page, lang);
      await visit(page, at(tab));
      const panel = page.getByRole('tabpanel');
      for (const summary of await panel.locator('summary').all()) await summary.click();
      const table = panel.getByRole('table');
      if (tab === 'outcomes') {
        await panel.locator('[aria-controls="record-outcome"]').click();
        // A corrected record with its history, and the form of another.
        const correcting = panel.locator('[role="row"] button[aria-expanded]');
        await correcting.first().click();
        await panel
          .locator('form textarea')
          .last()
          .fill('Its invoice was paid late, on the third day.');
        await panel.locator('form').last().locator('button[type="submit"]').click();
        await expect(panel.locator('ol > li')).toHaveCount(2);
        await correcting.nth(1).click();
      }
      if (tab === 'experiments') {
        for (const id of ['declare-new', 'declare-version']) {
          await panel.locator(`[aria-controls="${id}"]`).click();
        }
      }
      await settled(page);
      const headings = await table.first().getByRole('columnheader').count();
      expect(headings).toBeGreaterThan(3);
      for (const width of [1440, 768, 375, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${tab}, ${lang}, ${String(width)} px`;
        await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
        // A table for a screen reader at every width, whatever it looks like.
        expect.soft(await table.first().getByRole('columnheader').count(), where).toBe(headings);
      }
      expect(await axe(page), `${tab}, ${lang}`).toEqual([]);
      if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
      if (lang === 'az') expect(await englishInAzerbaijani(page)).toEqual([]);
      expect(untranslated).toEqual([]);
    });
}

test('long names wrap wherever they stand, and nothing scrolls sideways', async ({ page }) => {
  test.setTimeout(60_000);
  const long = 'Northern Consolidated Manufacturing and Distribution Services International #1234';
  await page.route(
    (url) => url.pathname.startsWith(`${W}/`) && !url.pathname.endsWith('/status'),
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const body = (await response.text())
        .replace(/"account_name":"[^"]*"/g, `"account_name":"${long}"`)
        .replace(/"name":"[^"]*"/g, `"name":"${long}"`);
      await route.fulfill({ response, body });
    },
  );
  const checked = async (place: Locator, what: string) => {
    await expect(place.filter({ hasText: long }).first()).toBeVisible();
    for (const width of [1440, 768, 375, 320] as const) {
      await page.setViewportSize({ width, height: 900 });
      const where = `${what}, ${String(width)} px`;
      expect.soft(await sidewaysInside(page), where).toEqual([]);
      expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
    }
  };
  await visit(page, at('outcomes'));
  await checked(facts(page).getByRole('rowheader'), 'outcomes');
  await visit(page, at('experiments'));
  await checked(page.getByRole('heading', { level: 3 }), 'an experiment');
  await press(page.getByRole('button', { name: 'Record the unknown outcomes' }));
  await checked(
    page.getByRole('list', { name: 'Accounts without a known outcome' }).getByRole('listitem'),
    'the unknown outcomes',
  );
});

test('the workspace’s status cannot be read: one press asks once more, and the page is there', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 503/, /^\/api\/v2\/workflow\/status$/);
  let asked = 0;
  let down = true;
  await page.route(
    (url) => url.pathname === `${W}/status`,
    async (route) => {
      asked += 1;
      if (!down) return route.fallback();
      return route.fulfill({ status: 503, json: { error: 'unavailable', detail: 'Down.' } });
    },
  );
  await page.goto('/v2/measure');
  await expect(page.getByText('The workflow is not available.')).toBeVisible();
  const before = asked;
  down = false;
  await page.getByRole('button', { name: 'Try again' }).press('Enter');
  await expect(demoTime(page)).toBeVisible();
  await settled(page);
  expect(asked - before).toBe(1);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
});
