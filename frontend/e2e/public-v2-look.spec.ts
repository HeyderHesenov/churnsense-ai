/**
 * The look of the public demo's workspace, read from the page as the browser drew it.
 *
 * A build that opens release 1 (``VITE_CHURNSENSE_V25_RELEASES=1``) wears the V2.5 look on
 * every page of the workspace, and only its values: its type sizes, its colours, controls
 * at least 40 px high, nothing wider than the window, and axe's rules. A build with the
 * switch closed has the look nowhere. The run is told which build it checks by the same
 * variable the build was made with.
 */
import type { APIRequestContext } from '@playwright/test';
import type { components } from '../src/api/v2.schema';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, ONE_FILE, skipAhead } from './demoDay';
import { expect, press, settled, test } from './fixtures';
import { LANGS, overflow, rememberLanguage } from './languages';
import { wearsTheLook } from './look';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const WIDTHS = [1440, 768, 375, 320] as const;

async function addresses(request: APIRequestContext): Promise<string[]> {
  type Accounts = components['schemas']['AccountPage'];
  const list = (await (await request.get('/api/v2/accounts?page_size=1')).json()) as Accounts;
  const id = list.rows[0]?.account_id ?? '';
  expect(id).not.toBe('');
  return [
    '/v2/about',
    '/v2/data-hub',
    ...(HISTORY ? [ONE_FILE] : []),
    '/v2/portfolio',
    '/v2/accounts',
    `/v2/account?id=${id}`,
    ...(HISTORY ? ['retention', 'lifetime', 'revenue'] : []).map((tab) => `/v2/cohorts?tab=${tab}`),
    '/v2/actions',
    ...['retention', 'experiments', 'outcomes'].map((tab) => `/v2/measure?tab=${tab}`),
  ];
}

test('the look is on every page of the workspace only when release 1 is open', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  for (const path of await addresses(request)) {
    await page.goto(path);
    await settled(page);
    await expect(page.locator('[data-look="v25"]'), path).toHaveCount(OPEN ? 1 : 0);
  }
  // The dashboard keeps today's look until its own release.
  await page.goto('/overview');
  await settled(page);
  await expect(page.locator('[data-look]')).toHaveCount(0);
});

for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`every page fits and wears only the look's values, in ${lang} at ${String(width)} px`, async ({
      page,
      request,
    }) => {
      test.skip(!OPEN, 'release 1 is closed in this build');
      test.setTimeout(60_000);
      await rememberLanguage(page, lang);
      await page.setViewportSize({ width, height: 900 });
      for (const path of await addresses(request)) {
        await page.goto(path);
        await settled(page);
        await expect(page.locator('html'), path).toHaveAttribute('lang', lang);
        await wearsTheLook(page, path);
        expect.soft(await overflow(page), path).toBeLessThanOrEqual(0);
        if (width <= 860) continue;
        // Beside the narrow menu as well; the next page opens wide again.
        const turn = page.locator('#navigation button[aria-expanded]');
        await press(turn);
        await expect(turn).toHaveAttribute('aria-expanded', 'false');
        expect.soft(await overflow(page), `${path}, narrow menu`).toBeLessThanOrEqual(0);
        await press(turn);
        await expect(turn).toHaveAttribute('aria-expanded', 'true');
      }
    });
  }
}

/** One accepted row, one refused, and columns the server maps by itself. */
const CSV = [
  'account_external_id,as_of_date,status,mrr,currency',
  'UPLOAD-ONLY-1,2026-10-31,active,100.50,USD',
  'UPLOAD-ONLY-2,2026-10-31,active,not-a-number,EUR',
].join('\n');
/** Columns it cannot map, so the reader is asked. */
const UNMAPPED = CSV.replace('status', 'plan_state').replace('mrr', 'monthly_value');

for (const width of [1440, 375] as const) {
  test(`what opens, answers or fails wears the look too, at ${String(width)} px`, async ({
    page,
    request,
    guard,
  }) => {
    test.skip(!OPEN, 'release 1 is closed in this build');
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });

    const give = (text: string) =>
      page
        .getByLabel('Choose a CSV file to check', { exact: true })
        .setInputFiles({ name: 'accounts.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    await page.goto(ONE_FILE);
    await settled(page);
    await page.getByText('The account contract').click();
    await wearsTheLook(page, 'Data Hub, the contract open');
    await give(CSV);
    await expect(page.getByRole('group', { name: 'Row counts' })).toBeVisible();
    await wearsTheLook(page, 'Data Hub, a file with a refused row');
    await page.goto(ONE_FILE);
    await settled(page);
    await give(UNMAPPED);
    await expect(page.getByText('Map the required fields')).toBeVisible();
    await page.getByRole('button', { name: 'Add a status translation' }).click();
    await wearsTheLook(page, 'Data Hub, the mapping');

    const account = (await addresses(request)).find((path) => path.includes('?id=')) ?? '';
    await page.goto(account);
    await settled(page);
    for (const summary of await page.locator('main summary').all()) await summary.click();
    await press(page.getByRole('button', { name: 'Plan a call' }));
    await expect(page.getByLabel('Due date', { exact: true })).toBeVisible();
    await wearsTheLook(page, 'Account, its tasks shown and a call to plan');
    await page.goto('/v2/accounts');
    await settled(page);
    await page.getByRole('button', { name: 'More filters' }).click();
    await press(page.getByRole('button', { name: /^Plan a call with/ }).first());
    await expect(page.getByLabel('Due date', { exact: true })).toBeVisible();
    await wearsTheLook(page, 'Accounts, more filters and a call to plan');

    await page.goto('/v2/actions');
    await settled(page);
    await page.getByRole('table').getByRole('link').first().click();
    await settled(page);
    await wearsTheLook(page, 'Actions, a task open');
    await page.goto('/v2/actions?finished=shown');
    await settled(page);
    await skipAhead(page, 30);
    await expect(page.getByText('9 days overdue').first()).toBeVisible();
    const more = page.getByRole('button', { name: 'More filters' });
    if (width === 375) await more.click();
    else await expect(more).toBeHidden();
    await wearsTheLook(page, 'Actions, overdue and finished tasks');

    // Each part of Measure with every form it can have open at once.
    const FORMS = {
      retention: [],
      experiments: [
        'Declare a new experiment',
        /^Declare a new version/,
        'Record the unknown outcomes',
        'Retained',
      ],
      outcomes: ['Record an outcome', /^Correct: /],
    };
    for (const [tab, forms] of Object.entries(FORMS)) {
      await page.goto(`/v2/measure?tab=${tab}`);
      await settled(page);
      for (const summary of await page.locator('main summary').all()) await summary.click();
      for (const name of forms) {
        await page.getByRole('tabpanel').getByRole('button', { name }).first().click();
        await settled(page);
      }
      await wearsTheLook(page, `Measure, ${tab}, its forms open`);
    }

    await page.goto('/v2/accounts?q=nobody-has-this-name');
    await expect(page.getByText('No account matches')).toBeVisible();
    await wearsTheLook(page, 'Accounts, no match');
    if (width === 375) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await wearsTheLook(page, 'the menu open');
    }

    guard.allowConsole(/status of 503/, /\/api\/v2\/portfolio\/summary$/);
    await page.route('**/api/v2/portfolio/summary', (route) =>
      route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'Down.' } } }),
    );
    await page.goto('/v2/portfolio');
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await wearsTheLook(page, 'Portfolio, an error');
    guard.allowConsole(/status of 404/, /\/v2\/no-such-page$/);
    await page.goto('/v2/no-such-page');
    await settled(page);
    await wearsTheLook(page, 'Not found');
  });
}
