/**
 * An account's last 52 weeks (V2.5, release 2) in the public demo. Every week it reads out is
 * held against the API's own answer, for accounts of ten shapes: with and without usage data,
 * on a trial, gone, and back again. The block is asked for on its own, so a late answer moves
 * nothing and a failed one leaves the page. The accounts are named; no figure of theirs is.
 */
import type { Locator, Page } from '@playwright/test';
import { HISTORY } from './demoDay';
import { written } from './demoDay';
import { expect, hold, press, settled, test, timePasses } from './fixtures';
import { englishInAzerbaijani, LANGS, latinWords, rememberLanguage } from './languages';
import { wearsItNow, wearsTheLook } from './look';
import { ask, type Schemas } from './publicV2';

test.skip(!HISTORY, 'release 2 is closed in this build');
// Each test only reads, with a visitor of its own.
test.describe.configure({ mode: 'parallel' });

type Year = Schemas['AccountYear'];
type Week = Year['weeks'][number];
const SHAPES: Readonly<Record<string, string>> = {
  'SYN-23854': 'many tickets and a renewal near',
  'SYN-10070': 'no usage data at all',
  'SYN-10571': 'a trial, then weeks of no use and one without data',
  'SYN-10011': 'joined late in the year',
  'SYN-10501': 'left and came back',
  'SYN-10032': 'left after years',
  'SYN-10004': 'left after a month',
  'SYN-10225': 'on a trial now',
  'SYN-10001': 'a trial that ended unpaid',
  'SYN-10180': 'seats added step by step',
};
const page_ = (id: string) => `/v2/account?id=${id}`;
const api = (id: string) => `/api/v2/accounts/${id}/year`;
const block = (page: Page): Locator => page.locator('section[aria-labelledby="year-title"]');
const reader = (page: Page): Locator => block(page).getByRole('slider');
const there = ({ state }: Week) => state === 'customer' || state === 'trial';
const count = (n: number) => n.toLocaleString('en-US');

async function visit(page: Page, id: string): Promise<Year> {
  await page.goto(page_(id));
  await expect(reader(page)).toBeVisible();
  await settled(page);
  return ask<Year>(page, api(id));
}

/** What a week must say of who was there and how much they used it. */
function words(weeks: readonly Week[], i: number): string {
  const week = weeks[i];
  if (!week) throw new Error(`no week ${String(i)}`);
  if (!there(week)) {
    const before = weeks[i - 1]?.state;
    if (before === 'trial') return 'The trial ended';
    return before === 'customer' ? 'The account left' : 'Not a customer';
  }
  const who =
    week.state === 'trial'
      ? 'Trial'
      : `${count(week.seats ?? 0)} ${week.seats === 1 ? 'seat' : 'seats'}`;
  const users = week.active_users;
  return users === null
    ? `${who} · no usage data arrived: unknown, not zero`
    : `${who} · ${count(users)} active ${users === 1 ? 'user' : 'users'} · `;
}

/** How the account pays, and no more than it does; and how long it was a customer. */
async function contractReads(page: Page, id: string): Promise<void> {
  const contract = page.getByRole('region', { name: 'Contract and use' });
  const fact = (term: string) => contract.locator(`dt:text-is("${term}") + dd`);
  const { subscription: sub } = await ask<Schemas['AccountDetail']>(page, `/api/v2/accounts/${id}`);
  // Who never paid has chosen a way to pay, and is not billed.
  await expect(fact('Billing')).toHaveCount(sub.customer_since ? 1 : 0);
  if (sub.customer_since)
    await expect(fact('Billing')).toHaveText(
      sub.billing_interval === 'annual' ? 'Annual' : 'Monthly',
    );
  if (!sub.renewal_date) await expect(fact('Renewal')).toHaveText('No renewal date');
  const since = fact('Customer since');
  if (sub.returned_on) {
    await expect(since).toContainText(`came back ${written(sub.returned_on)}`);
    await expect(since).toContainText(
      sub.earlier_days_known
        ? `${count(sub.tenure_days ?? 0)} days as a customer, without the time away`
        : `${count(sub.tenure_days ?? 0)} days as a customer; its time before the first return is not in the data`,
    );
  } else await expect(since).not.toContainText('came back');
  if (sub.customer_since && sub.canceled_at && !sub.returned_on) {
    const stayed = (Date.parse(sub.canceled_at) - Date.parse(sub.customer_since)) / 86_400_000;
    await expect(since).toContainText(`${count(stayed)} days`);
  }
}

for (const [id, shape] of Object.entries(SHAPES)) {
  test(`the contract and every week read as the API has them: ${id}, ${shape}`, async ({
    page,
  }) => {
    const year = await visit(page, id);
    await contractReads(page, id);
    const { weeks } = year;
    await expect(
      page.getByRole('heading', { name: `The last ${String(weeks.length)} weeks` }),
    ).toBeVisible();
    await reader(page).focus();
    await page.keyboard.press('Home');
    for (const i of weeks.keys()) {
      await expect(reader(page)).toHaveValue(String(i));
      const said = (await reader(page).getAttribute('aria-valuetext')) ?? '';
      expect(said, `week ${String(i)}`).toContain(`; ${words(weeks, i)}`);
      await page.keyboard.press('ArrowRight');
    }
    // The line is as many pieces as there are runs of weeks with data, and none is a zero for both.
    const drawn = weeks.map((week) => there(week) && week.active_users !== null);
    const pieces = drawn.filter((is, i) => is && !drawn[i - 1]).length;
    const path = (await block(page).locator('[data-path="use"]').getAttribute('d')) ?? '';
    expect(path.split('M').length - 1).toBe(pieces);
    const paid = weeks.map(({ seats }) => seats !== null);
    const seats = (await block(page).locator('[data-path="seats"]').getAttribute('d')) ?? '';
    expect(seats.split('M').length - 1).toBe(paid.filter((is, i) => is && !paid[i - 1]).length);
    // A year without a line says why.
    const why = block(page).getByText(/This is unknown, not zero\.$|^Not a customer in these/);
    await expect(why).toHaveCount(pieces === 0 ? 1 : 0);
    // Every event, ticket, invoice and date of the rules is drawn, and told in words.
    for (const [name, all] of [
      ['Calls and notices', year.events],
      ['Slow support tickets', year.slow_tickets],
      ['Late or open invoices', year.late_invoices],
      ['Rules said', year.rules],
    ] as const) {
      const row = block(page).locator('[data-row="marks"]').filter({ hasText: name });
      await expect(row.getByRole('listitem'), name).toHaveCount(all.length);
      await expect(row.locator('[data-mark], [data-level]'), name).toHaveCount(all.length);
    }
  });
}

for (const [id, shape] of [
  ['SYN-10186', 'the data begins with its return'],
  ['SYN-14177', 'came back and left again'],
  ['SYN-26777', 'came back twice'],
  ['SYN-22934', 'the data begins with a return, and it came back once more'],
] as const) {
  test(`the days of a customer leave out the time away: ${id}, ${shape}`, async ({ page }) => {
    await visit(page, id);
    await contractReads(page, id);
  });
}

test('the table of the snapshots opens where it is asked for, with sessions and key actions', async ({
  page,
}) => {
  await visit(page, 'SYN-10180');
  const { history } = await ask<Schemas['AccountDetail']>(page, '/api/v2/accounts/SYN-10180');
  const snapshots = page.getByRole('region', { name: 'Snapshot history' });
  await expect(snapshots).toHaveCount(0);
  await press(page.getByRole('button', { name: 'Show the table' }));
  const table = snapshots.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(history.length + 1);
  for (const name of [/^Sessions/, /^Key actions/, /^Seats purchased/])
    await expect(table.getByRole('columnheader', { name })).toBeVisible();
  await press(page.getByRole('button', { name: 'Hide the table' }));
  await expect(snapshots).toHaveCount(0);
});

test('a year that fails is told in its place, and asked for again', async ({ page, guard }) => {
  guard.allowConsole(/status of 503/, /^\/api\/v2\/accounts\/SYN-10180\/year$/);
  // The page asks a few times by itself before it says so.
  await page.clock.install();
  let broken = true;
  await page.route(
    (url) => url.pathname === api('SYN-10180'),
    (route) =>
      broken
        ? route.fulfill({
            status: 503,
            json: { error: 'site_data_unavailable', detail: 'refused by the test', problems: [] },
          })
        : route.continue(),
  );
  await page.goto(page_('SYN-10180'));
  const failed = block(page).getByRole('alert');
  await expect(async () => {
    await timePasses(page, 10_000);
    await expect(failed).toBeVisible({ timeout: 100 });
  }).toPass();
  await expect(failed).toContainText('weeks could not be loaded. Nothing was changed.');
  await expect(page.getByRole('region', { name: 'What has changed' })).toBeVisible();
  await wearsTheLook(page, 'failed');
  broken = false;
  await press(failed.getByRole('button', { name: 'Try again' }));
  await expect(reader(page)).toBeVisible();
  await expect(block(page).getByRole('heading', { level: 2 })).toBeFocused();
});

for (const lang of LANGS) {
  for (const width of [1440, 375] as const) {
    test(`the 52 weeks keep their room and wear the look, in ${lang} at ${String(width)} px`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await rememberLanguage(page, lang);
      for (const id of Object.keys(SHAPES)) {
        const release = await hold(page, api(id));
        await page.goto(page_(id));
        await expect(block(page).getByRole('status')).toBeVisible();
        const height = async () => (await block(page).boundingBox())?.height;
        const before = await height();
        if (id === 'SYN-23854') await wearsItNow(page, `${id}, loading`);
        release();
        await settled(page);
        await expect(reader(page)).toBeVisible();
        expect.soft(await height(), `${id}: the room of the block`).toBe(before);
        if (id === 'SYN-23854' || id === 'SYN-10501') await wearsTheLook(page, id);
        if (lang === 'az') expect.soft(await englishInAzerbaijani(page), id).toEqual([]);
        if (lang === 'ru') expect.soft(await latinWords(page), id).toEqual([]);
        // No word of the drawing leaves its card, and reading the weeks moves nothing.
        const out = await block(page).evaluate((card) => {
          const edge = card.getBoundingClientRect();
          return Array.from(card.querySelectorAll('svg text'))
            .filter((el) => {
              const box = el.getBoundingClientRect();
              return box.width > 0 && (box.left < edge.left || box.right > edge.right);
            })
            .map((el) => el.textContent);
        });
        expect.soft(out, `${id}: words past the card`).toEqual([]);
        // Every week's words fit the room kept for them.
        await reader(page).focus();
        const cut: string[] = [];
        for (let i = 0; i < 52; i += 1) {
          await reader(page).fill(String(i));
          const over = await reader(page).evaluate((input) => {
            const said = input.closest('section')?.querySelector('[data-reading]');
            return said ? said.scrollHeight - said.clientHeight : Number.NaN;
          });
          if (over !== 0) cut.push(`week ${String(i)}: ${String(over)} px`);
        }
        expect.soft(cut, `${id}: weeks whose words are cut`).toEqual([]);
        expect.soft(await height(), `${id}: the block while it is read`).toBe(before);
      }
    });
  }
}
