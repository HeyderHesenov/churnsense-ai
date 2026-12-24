/**
 * The look of the public demo's workspace, read from the page as the browser drew it.
 *
 * A build that opens release 1 (``VITE_CHURNSENSE_V25_RELEASES=1``) wears the V2.5 look on
 * every page of the workspace, and only its values: its type sizes, its colours, controls
 * at least 40 px high, nothing wider than the window, and axe's rules. A build with the
 * switch closed has the look nowhere. The run is told which build it checks by the same
 * variable the build was made with.
 */
import AxeBuilder from '@axe-core/playwright';
import type { APIRequestContext, Page } from '@playwright/test';
import type { components } from '../src/api/v2.schema';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import { LANGS, overflow, rememberLanguage } from './languages';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const WIDTHS = [1440, 768, 375] as const;

const SIZES = ['12px', '14px', '16px', '20px', '32px', '56px'];

/** Grounds, lines, text, and the colours that mean something; the last row is the wordmark's ring and the veil behind an open menu. */
const COLOURS = [
  ...['#0a0d12', '#0f141b', '#151c25', '#1d3038', '#141c25', '#10161e', '#212c38'],
  ...['#1a222c', '#26303b', '#3a4654'],
  ...['#eef2f6', '#a9b4c0', '#8e99a6', '#c4eef6', '#04141a'],
  ...['#1c9fb7', '#38bcd4', '#7fd3e3', '#9fe6f2', '#f0b45c', '#7fcf98', '#f08a7b'],
  ...['#3a4552', '#05080c/0.62'],
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function addresses(request: APIRequestContext): Promise<string[]> {
  type Accounts = components['schemas']['AccountPage'];
  const list = (await (await request.get('/api/v2/accounts?page_size=1')).json()) as Accounts;
  const id = list.rows[0]?.account_id ?? '';
  expect(id).not.toBe('');
  return [
    '/v2/about',
    '/v2/data-hub',
    '/v2/portfolio',
    '/v2/accounts',
    `/v2/account?id=${id}`,
    '/v2/actions',
    '/v2/measure',
  ];
}

/** What of the drawn page is outside the look: one line for each kind, with an example. */
function strays(page: Page, sizes: string[], colours: string[]): Promise<string[]> {
  return page.evaluate(
    ({ sizes, colours }) => {
      const hex = (value: string) => {
        const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
        const text = [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
        return a === 0 ? null : a < 1 ? `#${text}/${String(a)}` : `#${text}`;
      };
      const found = new Map<string, string>();
      const name = (el: Element) =>
        `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} "${el.textContent.trim().slice(0, 30)}"`;
      const note = (kind: string, el: Element) => {
        if (!found.has(kind)) found.set(kind, name(el));
      };
      for (const el of Array.from(document.querySelectorAll('[data-look] *'))) {
        const box = el.getBoundingClientRect();
        if (box.width <= 1 || box.height <= 1 || !el.checkVisibility()) continue;
        const style = getComputedStyle(el);
        const writes = Array.from(el.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
        );
        const painted: [string, string][] = [['ground', style.backgroundColor]];
        if (writes) {
          if (!sizes.includes(style.fontSize)) note(`size ${style.fontSize}`, el);
          painted.push(['text', style.color]);
        }
        for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
          if (parseFloat(style[`border${side}Width`]) > 0) {
            painted.push(['line', style[`border${side}Color`]]);
          }
        }
        for (const [what, value] of painted) {
          const colour = hex(value);
          if (colour !== null && !colours.includes(colour)) note(`${what} ${colour}`, el);
        }
        // A control by itself; a link or a button inside a sentence or a cell is text.
        if (
          el.matches(
            'button, select, input:not([type="file"]), nav a[class], a[class*="button"]',
          ) &&
          style.display !== 'inline' &&
          box.height < 40
        ) {
          note(`control ${String(Math.round(box.height))}px high`, el);
        }
      }
      return Array.from(found, ([kind, example]) => `${kind}: ${example}`);
    },
    { sizes, colours },
  );
}

/** The page as it stands wears the look's values only, fits its window and passes axe. */
async function wearsTheLook(page: Page, where: string): Promise<void> {
  expect.soft(await strays(page, SIZES, COLOURS), where).toEqual([]);
  expect.soft(await overflow(page), `${where}: wider than the window`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .options({ rules: { 'label-content-name-mismatch': { enabled: true } } })
    .withTags(TAGS)
    .analyze();
  const findings = violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(' ')}`),
  );
  expect.soft(findings, where).toEqual([]);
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
    test(`every page wears only the look's values, in ${lang} at ${String(width)} px`, async ({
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
        .getByLabel('Choose a CSV file to check')
        .setInputFiles({ name: 'accounts.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    await page.goto('/v2/data-hub');
    await settled(page);
    await page.getByText('The account contract').click();
    await wearsTheLook(page, 'Data Hub, the contract open');
    await give(CSV);
    await expect(page.getByRole('group', { name: 'Row counts' })).toBeVisible();
    await wearsTheLook(page, 'Data Hub, a file with a refused row');
    await page.goto('/v2/data-hub');
    await settled(page);
    await give(UNMAPPED);
    await expect(page.getByText('Map the required fields')).toBeVisible();
    await page.getByRole('button', { name: 'Add a status translation' }).click();
    await wearsTheLook(page, 'Data Hub, the mapping');

    const account = (await addresses(request)).find((path) => path.includes('?id=')) ?? '';
    await page.goto(account);
    await settled(page);
    await page.getByRole('button', { name: 'Show retention tasks' }).click();
    await expect(page.getByText('Loading the workflow')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Show retention tasks' })).toHaveCount(0);
    await wearsTheLook(page, 'Account, its tasks shown');

    await page.goto('/v2/actions');
    await settled(page);
    await page.getByRole('table').getByRole('link').first().click();
    await settled(page);
    await wearsTheLook(page, 'Actions, a task open');
    await page.goto('/v2/actions?finished=shown');
    await settled(page);
    await page.getByLabel('Move the date forward').selectOption('30');
    await page.getByRole('button', { name: 'Move forward' }).click();
    await expect(page.getByText('9 days overdue').first()).toBeVisible();
    const more = page.getByRole('button', { name: 'More filters' });
    if (width === 375) await more.click();
    else await expect(more).toBeHidden();
    await wearsTheLook(page, 'Actions, overdue and finished tasks');

    await page.goto('/v2/measure');
    await settled(page);
    for (const summary of await page.locator('main summary').all()) await summary.click();
    await wearsTheLook(page, 'Measure, its forms open');

    await page.goto('/v2/accounts?q=nobody-has-this-name');
    await expect(page.getByText('No account matches')).toBeVisible();
    await wearsTheLook(page, 'Accounts, no match');
    await page.locator('[aria-haspopup="listbox"]').first().click();
    await wearsTheLook(page, 'the language list open');
    if (width === 375) {
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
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
