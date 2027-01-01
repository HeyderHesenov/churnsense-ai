/**
 * The V2 Preview, end to end: the Vite dev server built with the preview on, and
 * the preview's own build, each forwarding to an API server with its V2 routes on
 * (playwright.config.ts, projects ``v2-preview`` and ``v2-built``). One reader's path through both tools - a file
 * checked in the Data Hub, then the synthetic portfolio and one account - and
 * axe on each page. Every API request is to an M1 or M2 route.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, longDay } from './demoDay';
import { expect, settled, test } from './fixtures';

/** V2.5, release 1: the workspace has a menu of its own (``public-v2-menu.spec.ts``). */
const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * M1's preview and M2's three reads, and the two reads an account page makes of
 * the local workflow for its tasks: the only API routes this path may ask for.
 * Nothing here changes the workflow (v2-workflow.spec.ts does).
 */
const ALLOWED = [
  /^\/api\/v2\/imports\/preview$/,
  /^\/api\/v2\/portfolio\/summary$/,
  /^\/api\/v2\/accounts$/,
  /^\/api\/v2\/accounts\/[^/]+$/,
  // The weeks of its year, of the generated history alone.
  ...(HISTORY ? [/^\/api\/v2\/accounts\/[^/]+\/year$/] : []),
  /^\/api\/v2\/workflow\/status$/,
  /^\/api\/v2\/workflow\/accounts\/[^/]+\/playbooks$/,
  // Release 1 names each account's open task in the list too.
  ...(OPEN ? [/^\/api\/v2\/workflow\/tasks$/] : []),
];

/** A file whose required columns the server cannot match by name, and one status to translate. */
const CSV = [
  'account_id,snapshot_date,plan_state,monthly_value,currency,notes',
  'UPLOAD-ONLY-1,2026-10-31,live,100.50,USD,first',
  'UPLOAD-ONLY-2,2026-10-31,active,200,EUR,',
].join('\n');

async function axe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id} (${v.impact ?? 'n/a'}): ${node.target.join(' ')}`),
  );
}

function recordApi(page: Page): string[] {
  const paths: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/')) paths.push(pathname);
  });
  return paths;
}

test('a file checked in the Data Hub, then the synthetic portfolio and one account', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const api = recordApi(page);

  await page.goto('/v2');
  await settled(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retention workspace preview');
  await expect(page.getByText('Two separate tools.')).toBeVisible();
  expect(await axe(page), 'home').toEqual([]);

  // --- the Data Hub: suggested mapping, then the reader's own --------------------------
  await page.getByRole('link', { name: /^Data Hub/ }).click();
  await settled(page);
  // Release 2 opens on seven files: the check of one is a step further.
  if (HISTORY) {
    await page.getByRole('link', { name: 'Check one file' }).click();
    await settled(page);
  }
  await expect(page.getByText('Checked, not saved.')).toBeVisible();
  await page.getByLabel('Choose a CSV file to check', { exact: true }).setInputFiles({
    name: 'accounts.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(CSV),
  });
  await expect(page.getByText('Map the required fields')).toBeVisible();
  // The file's own column names are shown as written, never set in capitals.
  await expect(page.locator('main tbody th').first()).toHaveCSS('text-transform', 'none');
  await expect(page.getByRole('combobox', { name: 'currency (#5)' })).toHaveValue('currency');

  for (const [column, field] of [
    ['account_id (#1)', 'account_external_id'],
    ['snapshot_date (#2)', 'as_of_date'],
    ['plan_state (#3)', 'status'],
    ['monthly_value (#4)', 'mrr'],
  ] as const) {
    await page.getByRole('combobox', { name: column }).selectOption(field);
  }
  await page.getByRole('button', { name: 'Add a status translation' }).click();
  await page.getByRole('textbox', { name: 'Value in your file 1' }).fill('live');
  await page.getByRole('combobox', { name: 'Read as' }).selectOption('active');
  await page.getByRole('button', { name: 'Check the file with this mapping' }).click();

  await expect(page.getByText('Every row passed')).toBeVisible();
  const counts = page.getByRole('group', { name: 'Row counts' });
  await expect(counts.getByText('Accepted').locator('..')).toContainText('2');
  await expect(page.getByRole('cell', { name: '$100.50' }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '€200.00' }).first()).toBeVisible();
  await expect(page.getByText(/Nothing was imported or stored/)).toBeVisible();
  expect(await axe(page), 'data hub').toEqual([]);

  // --- the portfolio: synthetic, as of its fixed date; the upload is not in it ----------
  await page.getByRole('link', { name: /^Portfolio/ }).click();
  await settled(page);
  const banner = page.getByRole('note', { name: 'About this data' });
  await expect(banner).toContainText('Synthetic demo data');
  await expect(banner).toContainText(OPEN ? longDay(0) : `Snapshot ${longDay(0)}`);
  await expect(
    page.getByText(OPEN ? /It is not lost revenue/ : /not a forecast of lost revenue/),
  ).toBeVisible();
  expect(await axe(page), 'portfolio').toEqual([]);

  // --- the accounts, filtered from the portfolio --------------------------------------
  await page
    .getByRole('group', { name: 'Accounts by rule level' })
    .getByRole('link', { name: /Attention/ })
    .click();
  await settled(page);
  await expect(page).toHaveURL(/\/v2\/accounts\?level=attention$/);
  // Release 1 has the level as a view with its count, the page before it as a filter.
  await expect(
    page.getByRole('button', { name: OPEN ? /^[\d,]+ ?Attention/ : 'Attention' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('group', { name: 'Currency' })
    .getByRole('button', { name: 'USD', exact: true })
    .click();
  await expect(page).toHaveURL(/currency=USD/);
  const rows = page
    .getByRole('table')
    .getByRole('row')
    .filter({ has: page.getByRole('link') });
  const list = page.getByRole('table');
  await expect(OPEN ? list : rows.first()).toContainText('Attention');
  await expect(rows.first()).toContainText('$');
  await page
    .getByRole('group', { name: 'Order' })
    .getByRole('button', { name: OPEN ? 'MRR' : 'Highest MRR', exact: true })
    .click();
  await expect(page).toHaveURL(/sort=mrr_desc/);
  expect(await axe(page), 'accounts').toEqual([]);
  await expect(page.getByText('UPLOAD-ONLY-1')).toHaveCount(0);

  // --- one account --------------------------------------------------------------------
  const first = rows.first().getByRole('link').first();
  const name = (await (OPEN ? first.locator('span').first() : first).textContent()) ?? '';
  await first.click();
  await settled(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  const why = OPEN ? 'What the rules see' : 'Why this level';
  await expect(page.getByRole('heading', { name: why })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /^(Snapshot history|The last \d+ weeks)$/ }),
  ).toBeVisible();
  const signals = OPEN
    ? page.getByRole('region', { name: why })
    : page.getByRole('list', { name: 'Signals' });
  await expect(signals.getByRole('listitem').first()).toBeVisible();
  expect(await axe(page), 'account').toEqual([]);

  // Every request the preview made, before the dashboard's own begin.
  const asked = [...api];
  expect(asked.length).toBeGreaterThan(0);
  expect(
    asked.filter((path) => !ALLOWED.some((pattern) => pattern.test(path))),
    'requests outside M1 and M2',
  ).toEqual([]);

  // The dashboard's overview keeps ``/`` here, and leads back to the workspace.
  if (OPEN) await page.getByRole('link', { name: 'Go to Telecom sample' }).click();
  else {
    await page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: /^Executive overview:/ })
      .click();
  }
  await expect(page).toHaveURL(/\/$/);
  await settled(page);
  if (OPEN) {
    await page.getByRole('link', { name: 'Back to SaaS workspace' }).click();
    await expect(page).toHaveURL(/\/v2\/portfolio$/);
    await settled(page);
  }
});

test('the preview on a phone: its navigation opens as a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/v2/portfolio');
  await settled(page);
  const button = page.getByRole('button', { name: OPEN ? 'Open menu' : 'Open navigation menu' });
  await button.click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('link', { name: /^Accounts/ })).toBeVisible();
  expect(await axe(page), 'drawer').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await drawer.getByRole('link', { name: /^Accounts/ }).click();
  await settled(page);
  await expect(page).toHaveURL(/\/v2\/accounts$/);
});
