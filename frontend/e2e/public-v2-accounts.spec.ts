/**
 * V2.5, release 1: Accounts and Account against the real API. Whom to call first, under
 * headings whose counts are of every account; every address of the page before this one still
 * opens the same accounts; and the first plan, made from a row or from the account, once,
 * in a workspace opened for it, without a jump. What each part says is in the unit tests
 * (``src/v2/pages/accounts``, ``src/v2/pages/account``); that a late answer moves nothing is in
 * ``public-v2-late.spec.ts``.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY } from './demoDay';
import { expect, press, settled, test } from './fixtures';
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
import { ask, recordApi, SESSION, sessionCookie, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const ACCOUNTS = '/v2/accounts';
const API = '/api/v2/accounts';
type Listing = Schemas['AccountPage'];

const table = (page: Page) => page.getByRole('table', { name: 'Accounts' });
/** The accounts' own rows: a heading, the columns and an open form are rows too. */
const rows = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('link') });
const accountLinks = (page: Page) => table(page).locator('a[href^="/v2/account?id="]');
const shownIds = (page: Page) =>
  accountLinks(page).evaluateAll((links) =>
    links.map((a) => new URLSearchParams(a.getAttribute('href')?.split('?')[1]).get('id')),
  );
const plans = (page: Page) => table(page).getByRole('button', { name: /^Plan a call with/ });
const form = (page: Page) => page.getByRole('group', { name: /^Plan a call with/ });

async function visit(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settled(page);
}

/** After which row of the whole list each heading ends. */
const endsOf = (counts: readonly number[]) =>
  counts.map((_, i) => counts.slice(0, i + 1).reduce((sum, n) => sum + n, 0));

test('the first page is the order of the calls, its headings counted over every account', async ({
  page,
}) => {
  await visit(page, ACCOUNTS);
  const { rows: asked, groups } = await ask<Listing>(page, `${API}?sort=call_order&page_size=25`);
  expect(await shownIds(page)).toEqual(asked.map((row) => row.account_id));
  // The headings and their counts are the API's; one without a row on the page is not shown.
  const counts = groups?.map((group) => group.accounts) ?? [];
  expect(counts).toHaveLength(7);
  if (!HISTORY) {
    expect((await shownIds(page)).slice(0, 5)).toEqual(
      ['000404', '000316', '000306', '000261', '000269'].map((n) => `DEMO-ACC-${n}`),
    );
    expect(counts).toEqual([33, 41, 28, 82, 79, 132, 105]);
  }
  const headings = async () =>
    (
      await table(page)
        .getByRole('rowheader')
        .filter({ has: page.locator('h3') })
        .all()
    ).length;
  expect(await headings()).toBe(1);
  await expect(table(page)).toContainText('Renewal close, and another signal');
  await expect(table(page)).toContainText(`${String(counts[0])} accounts`);

  // A hundred rows from inside the third heading on: each heading with a row among them.
  const ends = endsOf(counts);
  const at = Math.floor(((ends[2] ?? 0) - 1) / 100) + 1;
  await visit(page, `${ACCOUNTS}?page_size=100&page=${String(at)}`);
  const inside = counts.filter(
    (n, i) => n > 0 && (ends[i] ?? 0) > (at - 1) * 100 && (ends[i] ?? 0) - n < at * 100,
  );
  expect(inside.length).toBeGreaterThan(1);
  expect(await headings()).toBe(inside.length);
  for (const n of inside) {
    await expect(table(page)).toContainText(`${n.toLocaleString('en-US')} accounts`);
  }

  // The order of the page before it, for an address that asks for it by name.
  await visit(page, `${ACCOUNTS}?sort=priority`);
  const before = await ask<Listing>(page, `${API}?page_size=25`);
  expect(await shownIds(page)).toEqual(before.rows.map((row) => row.account_id));
  expect(await headings()).toBe(0);
  await expect(page.getByRole('button', { name: 'Priority' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('the way back from an account keeps the filters, the page and the place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  const address = `${ACCOUNTS}?level=attention&page=2`;
  await visit(page, address);
  const last = accountLinks(page).last();
  await last.scrollIntoViewIfNeeded();
  const place = await page.evaluate(() => window.scrollY);
  expect(place).toBeGreaterThan(0);
  await last.click();
  await expect(page).toHaveURL(/\/v2\/account\?id=/);
  await settled(page);
  await page.locator('main').getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`level=attention&page=2$`));
  await settled(page);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);
});

test('the key / goes to the search, and what is typed stays', async ({ page }) => {
  await visit(page, ACCOUNTS);
  await page.keyboard.press('/');
  const search = page.getByRole('searchbox', { name: 'Search ID or name' });
  await expect(search).toBeFocused();
  await page.keyboard.type('Copper/');
  await expect(search).toHaveValue('Copper/');
  await expect(page).toHaveURL(/q=Copper%2F/);
});

/** Where each part of ``parts`` stands on the page, whatever is scrolled. */
async function places(parts: readonly Locator[]): Promise<number[]> {
  return Promise.all(
    parts.map((part) =>
      part.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY)),
    ),
  );
}

for (const width of [1440, 375] as const) {
  test(`the first plan opens one workspace and moves nothing, from a row, ${String(width)} px`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const sent = recordApi(page);
    await visit(page, ACCOUNTS);
    await expect(
      page.getByText('The first plan opens a demo workspace of your own.'),
    ).toBeVisible();
    const all = await rows(page).all();
    const parts = [page.getByRole('heading', { level: 1 }), ...all];
    const before = await places(parts);
    const id = (await shownIds(page))[0] ?? '';

    await press(plans(page).first());
    await expect(form(page).getByRole('combobox', { name: 'Playbook' })).toBeFocused();
    await page.keyboard.press('Enter');
    const link = table(page).getByRole('link', { name: /^Proposed, open the task/ });
    await expect(link).toBeFocused();
    await expect(form(page)).toHaveCount(0);
    await settled(page);

    expect(await places(parts)).toEqual(before);
    const posts = sent
      .filter((s) => s.method === 'POST')
      .map((s) => `${s.path} ${String(s.status)}`);
    expect(posts).toEqual([`${SESSION} 201`, `${W}/tasks 201`]);
    expect(await sessionCookie(context)).not.toBeNull();
    await expect(page.getByText('The first plan opens a demo workspace of your own.')).toBeHidden();
    // The link is the task's, and its own page knows the way back.
    await link.click();
    await expect(page).toHaveURL(/\/v2\/actions\/task\?id=/);
    await expect(page.locator(`main a[href="/v2/account?id=${id}"]`).first()).toBeVisible();
  });

  test(`the first plan opens one workspace and moves nothing, from the account, ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const sent = recordApi(page);
    await visit(page, ACCOUNTS);
    const { account_id: id } = (await ask<Listing>(page, `${API}?sort=call_order`)).rows[0] ?? {};
    await visit(page, `/v2/account?id=${id ?? ''}`);
    const parts = [
      page.getByRole('heading', { level: 1 }),
      page.getByRole('heading', { name: 'What the rules see' }),
      page.getByRole('heading', { name: 'Contract and use' }),
      page.getByRole('heading', { name: HISTORY ? /^The last \d+ weeks$/ : 'Snapshot history' }),
      page.getByText(/^All tasks of this account/),
    ];
    const before = await places(parts);
    await press(page.getByRole('button', { name: 'Plan a call' }));
    await press(form(page).getByRole('button', { name: 'Plan a call' }));
    await expect(page.getByRole('link', { name: 'Task: Proposed' })).toBeFocused();
    await settled(page);
    expect(await places(parts)).toEqual(before);
    expect(sent.filter((s) => s.method === 'POST').map((s) => s.path)).toEqual([
      SESSION,
      `${W}/tasks`,
    ]);
    await expect(page.getByText('All tasks of this account (1)')).toBeVisible();
  });
}

for (const lose of ['the session', 'the plan'] as const) {
  test(`one task is made when the answer to ${lose} is lost`, async ({ page, guard }) => {
    guard.allowConsole(/ERR_FAILED|status of 409/, /^\/api\/v2\//);
    guard.allowFailedRequest(/\/api\/v2\//);
    await visit(page, ACCOUNTS);
    const id = (await shownIds(page))[0] ?? '';
    const path = lose === 'the session' ? SESSION : `${W}/tasks`;
    await press(plans(page).first());
    await expect(form(page).getByRole('combobox', { name: 'Assignee' })).toBeVisible();
    let lost = 0;
    await page.route(
      (url) => url.pathname === path,
      async (route) => {
        if (route.request().method() !== 'POST' || lost > 0) return route.fallback();
        lost += 1;
        // The server has done it; only its answer is lost.
        const done = await route.fetch();
        expect(done.ok()).toBe(true);
        await route.abort();
      },
    );
    await press(form(page).getByRole('button', { name: 'Plan a call' }));
    const link = table(page)
      .getByRole('link', { name: /, open the task/ })
      .first();
    if (lose === 'the session') {
      await expect(form(page).getByRole('alert')).toContainText(
        'No answer came back, so this may already be saved.',
      );
      await press(form(page).getByRole('button', { name: 'Plan a call' }));
    }
    // A lost answer to the plan: the page reads the tasks again, and finds the one it made.
    await expect(link).toBeVisible();
    expect(lost).toBe(1);
    await settled(page);
    const made = await ask<Schemas['AccountPlaybooks']>(page, `${W}/accounts/${id}/playbooks`);
    expect(made.tasks_total).toBe(1);
  });
}

test('a workspace that ended is told above accounts that are read on', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of (401|409)/, /^\/api\/v2\/workflow\//);
  await visit(page, ACCOUNTS);
  await press(plans(page).first());
  await expect(form(page).getByRole('combobox', { name: 'Assignee' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(table(page).getByRole('link', { name: /^Proposed, open the task/ })).toBeVisible();
  await settled(page);
  const ids = await shownIds(page);
  await context.clearCookies();
  for (const address of [ACCOUNTS, `/v2/account?id=${ids[0] ?? ''}`]) {
    await visit(page, address);
    await expect(page.getByRole('alert')).toContainText('Your demo session has expired.');
    if (address === ACCOUNTS) expect(await shownIds(page)).toEqual(ids);
    else await expect(page.getByRole('heading', { name: 'What the rules see' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Plan a call/ })).toHaveCount(0);
  }
});

test('an account that is canceled says when and why, and offers no call', async ({ page }) => {
  await visit(page, ACCOUNTS);
  const { rows: found } = await ask<Listing>(page, `${API}?status=canceled&page_size=1`);
  const id = found[0]?.account_id ?? '';
  const { subscription } = await ask<Schemas['AccountDetail']>(page, `${API}/${id}`);
  expect(subscription.canceled_at).not.toBeNull();
  await visit(page, `/v2/account?id=${id}`);
  const contract = page.getByRole('region', { name: 'Contract and use' });
  const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  await expect(contract).toContainText(
    `Canceled${day.format(new Date(subscription.canceled_at ?? ''))}`,
  );
  await expect(contract.getByText('Cancellation reason')).toBeVisible();
  await expect(
    page.getByText('The rules do not assess this account, so there is nothing to plan from.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Plan a call' })).toHaveCount(0);
});

for (const lang of LANGS) {
  for (const width of [1440, 768, 375, 320] as const) {
    test(`both pages fit and read in ${lang} at ${String(width)} px`, async ({ page, guard }) => {
      test.setTimeout(90_000);
      guard.allowConsole(/status of 404/, /^\/api\/v2\/accounts\/NO-SUCH-1$/);
      await page.setViewportSize({ width, height: 900 });
      await rememberLanguage(page, lang);
      const reads = async (state: string) => {
        expect.soft(await overflow(page), `${state}: wider than the window`).toBeLessThanOrEqual(0);
        expect.soft(await sidewaysInside(page), state).toEqual([]);
        if (lang === 'ru') expect.soft(await latinWords(page), `${state}: English`).toEqual([]);
        if (lang === 'az')
          expect.soft(await englishInAzerbaijani(page), `${state}: English`).toEqual([]);
        expect.soft(await axe(page), state).toEqual([]);
      };
      // The order of the calls, where one heading ends and the next begins: all seven of them.
      const headings = new Set<string>();
      await visit(page, ACCOUNTS); // the API is asked from the page
      const { groups } = await ask<Listing>(page, `${API}?sort=call_order&page_size=1`);
      const ends = endsOf(groups?.map((group) => group.accounts) ?? []);
      // The page of a heading's last row and of the next one's first: one page, or two.
      const both = [0, 2, 4, 5].flatMap((i) => [(ends[i] ?? 0) - 1, ends[i] ?? 0]);
      for (const at of new Set(both.map((row) => Math.floor(row / 10) + 1))) {
        await visit(page, `${ACCOUNTS}?page_size=10&page=${String(at)}`);
        for (const heading of await page.getByRole('table').locator('h3').allInnerTexts())
          headings.add(heading);
        await reads(`Accounts, page ${String(at)}`);
      }
      expect(headings.size).toBe(7);
      await visit(page, `${ACCOUNTS}?sort=priority`);
      await page.locator('main button[aria-controls][aria-expanded="false"]').first().click();
      await press(table(page).or(page.getByRole('table')).locator('button').first());
      await expect(page.locator('main form input[type="date"]')).toBeVisible();
      await reads('Accounts, a call to plan');
      // One account of every kind: signals, a canceled one, one on trial, and one not there.
      const ids = await Promise.all(
        ['level=attention', 'status=canceled', 'status=trialing', 'level=no_signals'].map(
          async (by) => (await ask<Listing>(page, `${API}?${by}&page_size=1`)).rows[0]?.account_id,
        ),
      );
      for (const id of [...ids, 'NO-SUCH-1']) {
        await visit(page, `/v2/account?id=${id ?? ''}`);
        for (const summary of await page.locator('main summary').all()) await summary.click();
        await reads(`Account ${id ?? ''}`);
      }
    });
  }
}

test('loading, an error and an empty list are the page’s own, for a screen reader too', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 503/, /^\/api\/v2\/accounts/);
  await visit(page, ACCOUNTS);
  const [first = ''] = await shownIds(page);
  for (const address of [ACCOUNTS, `/v2/account?id=${first}`]) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let down = true;
    const own = (url: URL) => url.pathname.startsWith(API);
    await page.route(own, async (route) => {
      if (!down) return route.fallback();
      await gate;
      await route.fulfill({ status: 503, json: { error: 'unavailable', detail: 'Down.' } });
    });
    await page.goto(address);
    // The page's own loading, not the one that stands before its code is there.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="status"]').first()).toBeAttached();
    expect(await axe(page), `${address}, loading`).toEqual([]);
    release();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await wearsTheLook(page, `${address}, an error`);
    down = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await settled(page);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.unroute(own);
  }
  await visit(page, `${ACCOUNTS}?q=nobody-has-this-name`);
  await wearsTheLook(page, 'Accounts, no match');
});
