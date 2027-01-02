/**
 * Cohorts (V2.5, release 2) in the public demo: what it writes is held against the API's own
 * answers, and its amounts against each other as the screen shows them; its choices live in the
 * address; it is read by keyboard alone; and loading, failed or ready it wears the look in
 * three languages. Nothing here knows a figure of the data: each is read where it stands.
 */
import type { Locator, Page } from '@playwright/test';
import { HISTORY } from './demoDay';
import { expect, hold, press, settled, test, timePasses } from './fixtures';
import { englishInAzerbaijani, LANGS, latinWords, rememberLanguage } from './languages';
import { wearsItNow, wearsTheLook } from './look';
import { ask, type Schemas } from './publicV2';

test.skip(!HISTORY, 'release 2 is closed in this build');

const PARTS = ['retention', 'lifetime', 'revenue'] as const;
type Part = (typeof PARTS)[number];
const API = '/api/v2/cohorts';
const at = (part: Part, more = '') => `/v2/cohorts?tab=${part}${more}`;

async function visit(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settled(page);
}

/** What each month's button is called: the month, and what came in and left in it. */
const MONTH = /: came in /;
const count = (n: number) => n.toLocaleString('en-US');
/** "−$57,429.81" -> -5742981: in cents, so that sums are exact. */
const centsOf = (text: string): number => {
  const figure = Number(text.replace(/[^\d.]/g, ''));
  expect(text, 'an amount').toMatch(/^[+−]?[$€£][\d,]+\.\d\d$/);
  return Math.round(figure * 100) * (text.startsWith('−') ? -1 : 1);
};
const texts = async (all: Locator) => (await all.allInnerTexts()).map((text) => text.trim());

/** The amounts of a list of a start, two sides, their six parts and an end, as it shows them. */
function adds(amounts: string[], where: string): void {
  const [start = 0, cameIn = 0, ...rest] = amounts.map(centsOf);
  const [incoming, [left = 0], outgoing, [end = 0]] = [
    rest.slice(0, 4),
    rest.slice(4, 5),
    rest.slice(5, 7),
    rest.slice(7),
  ];
  const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
  expect(amounts, where).toHaveLength(10);
  expect(sum(incoming), `${where}: what came in`).toBe(cameIn);
  expect(sum(outgoing), `${where}: what left`).toBe(left);
  expect(start + sum(incoming) + sum(outgoing), `${where}: the end`).toBe(end);
}

const IN_WORDS = 'none one two three four five six seven eight nine ten eleven twelve'.split(' ');

test('the start and the six parts shown add up to the end shown, in every currency and month', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await visit(page, at('revenue'));
  const { currencies } = await ask<Schemas['RevenueMovement']>(page, `${API}/revenue`);
  expect(currencies.length).toBeGreaterThan(1);
  for (const { currency, months, total } of currencies) {
    await press(page.getByRole('button', { name: currency, exact: true }));
    await expect(page.getByRole('button', { name: currency, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const all = page.getByRole('table', { name: /added the most|came in$/ });
    adds(await texts(all.getByRole('cell')), currency);
    await expect(all.getByRole('row').first()).toContainText(String(total.start_mrr.split('.')[1]));
    const radios = page.getByRole('radio', { name: MONTH });
    await expect(radios).toHaveCount(months.length);
    const chosen = page.getByRole('region', { name: 'The chosen month' });
    for (const [i, month] of months.entries()) {
      await radios.nth(i).check({ force: true });
      await expect(chosen.getByRole('definition').first()).toContainText(
        count(Number(month.start_mrr.split('.')[0])),
      );
      adds(await texts(chosen.getByRole('definition')), `${currency}, ${month.month}`);
      // The crowd of one week is told only of a month in which more left, with how many they were.
      const week = month.largest_departure_week;
      const crowd = page.getByText(/joined in one week/);
      await expect(crowd).toHaveCount(month.more_left_than_came && week ? 1 : 0);
      if (month.more_left_than_came && week) {
        await expect(crowd).toContainText(`${week.percent}% of the MRR lost`);
        await expect(crowd).toContainText(`from ${count(week.accounts)} account`);
        await expect(page.getByText(/where the generated history begins/)).toHaveCount(
          week.is_first ? 1 : 0,
        );
      }
    }
  }
});

test('its sentences say what the amounts say', async ({ page }) => {
  await visit(page, at('revenue'));
  const { currencies } = await ask<Schemas['RevenueMovement']>(page, `${API}/revenue`);
  for (const { currency, total, months } of currencies) {
    await press(page.getByRole('button', { name: currency, exact: true }));
    const net = Number(total.came_in) + Number(total.left);
    const side = net > 0 ? 'More came in than left.' : 'More left than came in.';
    await expect(page.getByRole('heading', { name: `${side} ${currency} MRR` })).toBeVisible();
    const { parts } = total;
    const most = Math.max(
      ...[parts.new, parts.expansion, parts.price_rise, parts.returned].map(Number),
    );
    await expect(page.getByRole('heading', { name: 'New customers added the most' })).toHaveCount(
      Number(parts.new) === most ? 1 : 0,
    );
    const worse = total.months_more_left.length;
    await expect(
      page.getByRole('heading', {
        name:
          worse === 0
            ? 'In no month did more leave than come in'
            : worse === 1
              ? /^Only in \w+ \d{4} did more leave than come in$/
              : `More left than came in during ${String(worse)} of ${String(months.length)} months`,
      }),
    ).toBeVisible();
  }
  const year = page.getByRole('table', { name: 'Retention by currency' });
  for (const { currency, year: of } of currencies) {
    await expect(year.getByRole('row', { name: currency }).locator('b')).toHaveText([
      currency,
      ...[of.nrr, of.grr, of.customers_kept].map(({ percent }) => `${percent}%`),
    ]);
  }
  const more = currencies.every(({ year: of }) => Number(of.nrr.percent) > 100);
  await expect(page.getByRole('heading', { name: /the rest now pay more/ })).toHaveCount(
    more ? 1 : 0,
  );
});

test('the quarters are the API’s: a share for each that has passed, and no zero for the others', async ({
  page,
}) => {
  await visit(page, at('retention'));
  const { quarters, returned, trials } = await ask<Schemas['RetentionByQuarter']>(
    page,
    `${API}/retention`,
  );
  const table = page.getByRole('table');
  const later = Math.max(...quarters.map(({ cells }) => cells.length));
  await expect(table.getByRole('columnheader')).toHaveCount(later + 1);
  for (const [i, { customers, cells, quarter }] of quarters.entries()) {
    const row = table.getByRole('row').nth(i + 1);
    const [year, name] = quarter.split('-');
    await expect(row.getByRole('rowheader')).toHaveText(
      `${String(name)} ${String(year)} ${count(customers)} ${customers === 1 ? 'customer' : 'customers'}`,
    );
    await expect(row.getByRole('cell')).toHaveText([
      ...cells.map(({ percent }) => `${percent}%`),
      ...Array.from({ length: later - cells.length }, () => 'Not reached yet'),
    ]);
  }
  // Returns are counted, and beside them the customers who made them.
  const beside = page.getByRole('region', { name: 'Trials and returns' });
  await expect(beside).toContainText(count(returned.returns));
  await expect(beside).toContainText(`by ${count(returned.customers)} customer`);
  await expect(beside.getByRole('img')).toHaveAccessibleName(
    `Of ${count(trials.started)} trials, ${count(trials.converted)} converted, ${count(trials.ended_unpaid)} expired and ${count(trials.running)} are still running.`,
  );
  const [first] = quarters;
  await expect(page.getByRole('region', { name: 'Main finding' })).toContainText(
    `${first?.cells.at(-1)?.percent ?? ''}% are still here ${IN_WORDS[first?.cells.length ?? 0] ?? ''} quarter`,
  );
});

test('the lines are read week by week with the keys, and the cards are the readings', async ({
  page,
}) => {
  await visit(page, at('lifetime'));
  const { splits } = await ask<Schemas['CustomerLifetime']>(page, `${API}/lifetime`);
  const NAMES: Record<string, string> = { annual: 'Annual', monthly: 'Monthly' };
  for (const { by, groups } of splits) {
    await press(
      page.getByRole('button', { name: by === 'segment' ? 'Segment' : 'Billing', exact: true }),
    );
    const name = (group: string) => NAMES[group] ?? group;
    const card = page.getByRole('region', { name: /^After \d+ months$/ });
    const [first, ...later] = groups[0]?.readings ?? [];
    for (const { group, readings } of groups) {
      await expect(card.locator('dl > div').filter({ hasText: name(group) })).toContainText(
        `${readings.find((r) => r.months === first?.months)?.percent ?? ''}%`,
      );
      await expect(card.getByRole('row', { name: name(group) }).getByRole('cell')).toHaveText(
        later.map(({ months }) => `${readings.find((r) => r.months === months)?.percent ?? ''}%`),
      );
    }
    const reader = page.getByRole('slider', { name: 'Read the share still customers by month' });
    await reader.focus();
    for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'End'] as const) {
      await reader.press(key);
      const week = Number(await reader.inputValue());
      const said = (await reader.getAttribute('aria-valuetext')) ?? '';
      for (const { group, weeks } of groups) {
        const point = weeks.find((each) => each.week === week);
        expect(said).toContain(
          `${name(group)} ${point?.percent ?? ''}% (${point?.low ?? ''}% to ${point?.high ?? ''}%) · ${count(point?.observed ?? 0)} account`,
        );
      }
    }
    // The line ends where the last reading stands, and both say the same.
    expect(Number(await reader.inputValue())).toBe(
      Math.round(((groups[0]?.readings.at(-1)?.months ?? 0) * 365.25) / 12 / 7),
    );
  }
});

test('the part, the currency and the month are in the address, and come back with it', async ({
  page,
}) => {
  await visit(page, '/v2/cohorts');
  const tab = (name: RegExp) => page.getByRole('tab', { name });
  await press(tab(/^Revenue movement/));
  await press(page.getByRole('button', { name: 'EUR', exact: true }));
  const last = page.getByRole('radio', { name: MONTH }).last();
  await last.check({ force: true });
  const address = new URL(page.url());
  expect([...address.searchParams.keys()].sort()).toEqual(['currency', 'month', 'tab']);
  const month = await page
    .getByRole('region', { name: 'The chosen month' })
    .getByRole('heading')
    .innerText();

  await page.reload();
  await settled(page);
  await expect(tab(/^Revenue movement/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'EUR', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('region', { name: 'The chosen month' }).getByRole('heading'),
  ).toHaveText(month);

  await page.goBack();
  await expect(last).not.toBeChecked();
  // What no part offers is as nothing chosen.
  await visit(page, '/v2/cohorts?tab=nothing&by=x&currency=XYZ&month=1999-01');
  await expect(tab(/^Retention/)).toHaveAttribute('aria-selected', 'true');
  await visit(page, at('revenue', '&currency=XYZ&month=1999-01'));
  await expect(page.getByRole('radio', { name: MONTH, checked: true })).toHaveCount(1);
});

test('the months are one stop of the keyboard, and the arrows choose', async ({ page }) => {
  await visit(page, at('revenue'));
  const radios = page.getByRole('radio', { name: MONTH });
  await radios.first().check({ force: true });
  await radios.first().focus();
  const chosen = page.getByRole('region', { name: 'The chosen month' }).getByRole('heading');
  const before = await chosen.innerText();
  await page.keyboard.press('ArrowRight');
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios.nth(1)).toBeFocused();
  await expect(chosen).not.toHaveText(before);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: MONTH }).and(page.locator(':focus'))).toHaveCount(0);
});

test('an answer that fails is told, asked for again, and leaves the other parts', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 503/, /^\/api\/v2\/cohorts\/lifetime$/);
  // The page asks a few times by itself before it says so.
  await page.clock.install();
  let broken = true;
  await page.route(
    (url) => url.pathname === `${API}/lifetime`,
    (route) =>
      broken
        ? route.fulfill({
            status: 503,
            json: { error: 'site_data_unavailable', detail: 'refused by the test', problems: [] },
          })
        : route.continue(),
  );
  await page.goto(at('lifetime'));
  const failed = page.getByRole('alert');
  await expect(async () => {
    await timePasses(page, 10_000);
    await expect(failed).toBeVisible({ timeout: 100 });
  }).toPass();
  await expect(failed).toContainText('The cohorts could not be loaded. Nothing was changed.');
  await wearsTheLook(page, 'failed');
  await press(page.getByRole('tab', { name: /^Retention/ }));
  await expect(page.getByRole('table')).toBeVisible();
  broken = false;
  await press(page.getByRole('tab', { name: /^Customer lifetime/ }));
  // Opened again it asks again; else the reader does, and keeps the focus on the page.
  await expect(page.getByRole('slider').or(failed)).toBeVisible();
  if (await failed.isVisible()) await press(failed.getByRole('button', { name: 'Try again' }));
  await expect(page.getByRole('slider')).toBeVisible();
});

for (const lang of LANGS) {
  for (const width of [1440, 375] as const) {
    test(`each part fits and wears the look while it loads and once it is ready, in ${lang} at ${String(width)} px`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await rememberLanguage(page, lang);
      for (const part of PARTS) {
        const release = await hold(page, `${API}/${part}`);
        await page.goto(at(part, part === 'lifetime' ? '&by=segment' : ''));
        await expect(page.getByRole('tabpanel').getByRole('status')).toBeVisible();
        await wearsItNow(page, `${part}, loading`);
        release();
        await settled(page);
        await wearsTheLook(page, part);
        if (lang === 'az') expect.soft(await englishInAzerbaijani(page), part).toEqual([]);
        if (lang === 'ru') expect.soft(await latinWords(page), part).toEqual([]);
        // No word of a drawing leaves the window, nor the card it stands in.
        const out = await page.getByRole('tabpanel').evaluate((panel) => {
          const edge = (el: Element) => (el.closest('section') ?? panel).getBoundingClientRect();
          return Array.from(panel.querySelectorAll('svg text'))
            .filter((el) => {
              const [box, card] = [el.getBoundingClientRect(), edge(el)];
              return box.width > 0 && (box.left < card.left - 0.5 || box.right > card.right + 0.5);
            })
            .map((el) => el.textContent);
        });
        expect.soft(out, `${part}: words past their card`).toEqual([]);
      }
    });
  }
}
