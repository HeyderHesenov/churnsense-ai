/**
 * Actions in the order of work (V2.5, release 1), in the public demo: whoever opens the
 * page sees what is due first. The tasks are proposed through the visitor's own session, as
 * an account's page proposes them, and the date moves only as the page moves it.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { nameOf } from '../src/v2/names';
import { day, shortDay, skipAhead, taskRows, written } from './demoDay';
import { expect, press, settled, test } from './fixtures';
import {
  axe,
  chooseLanguage,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { wearsTheLook } from './look';
import { ask, plus, propose, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const rows = (page: Page) => taskRows(page.getByRole('table', { name: 'Retention tasks' }));
/** The counts of each status: only a person's act changes them, never the date. */
const statuses = (page: Page) =>
  page
    .getByRole('group', { name: 'Filter by status' })
    .getByRole('button', { name: /^(?!Overdue|Agreed)/ })
    .allInnerTexts();

test('tasks due yesterday, today and next week stand in that order, and the first says it is overdue', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(rows(page)).toHaveCount(11); // the page has its session
  // Proposed in another order than they are due; a day later they are due yesterday, today, next week.
  const [nextWeek = '', yesterday = '', today = ''] = await propose(page, [8, 0, 1]);
  await page.reload();
  await settled(page);
  await expect(rows(page).first()).toContainText(yesterday);
  await expect(page.locator('main')).not.toContainText('overdue');
  const before = await statuses(page);

  await skipAhead(page, 1);
  await expect(rows(page).nth(0)).toContainText('1 day overdue');
  await expect(rows(page).nth(0)).toContainText(yesterday);
  await expect(rows(page).nth(1)).toContainText(today);
  await expect(rows(page).nth(1)).not.toContainText('overdue');
  const later = rows(page).filter({ hasText: nextWeek });
  await expect(later).toHaveCount(1);
  await expect(later).not.toContainText('overdue');

  // A week on, the first is a week later still, and nothing changed its status.
  await skipAhead(page, 7);
  await expect(rows(page).nth(0)).toContainText('8 days overdue');
  await expect(rows(page).nth(1)).toContainText('7 days overdue');
  await expect(later).toHaveCount(1);
  await expect(later).not.toContainText('overdue');
  expect(await statuses(page)).toEqual(before);
});

test('one person’s tasks, the finished on demand and the newest first keep to the address', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(page.getByText('Finished tasks come last.')).toBeVisible();
  await expect(rows(page)).toHaveCount(11);

  await page.getByRole('button', { name: 'Show finished tasks (5)' }).press('Enter');
  const finished = page.getByRole('table', { name: 'Finished tasks' });
  await expect(taskRows(finished)).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Hide finished tasks' })).toBeFocused();

  const person = 'Demo CSM 1 (fictional)';
  await page.getByLabel('Assignee', { exact: true }).selectOption({ label: person });
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: person })).toHaveCount(3);
  await expect(taskRows(finished)).toHaveCount(2);
  await page.reload();
  await settled(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(taskRows(finished)).toHaveCount(2);

  await page.getByLabel('Assignee', { exact: true }).selectOption({ label: 'Everyone' });
  await page.getByRole('button', { name: 'Newest first' }).click();
  await expect(rows(page)).toHaveCount(16);
  await expect(finished).toHaveCount(0);
});

for (const lang of LANGS) {
  test(`on a phone the list reads in ${lang}, its filters behind one button`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await rememberLanguage(page, lang);
    await page.goto('/v2/actions?finished=shown&status=completed&status=proposed');
    await settled(page);
    const more = page.locator('button[aria-controls][aria-expanded="false"]', { hasText: '2' });
    await expect(more).toBeVisible();
    const statuses = page.locator('main [role="group"] button[aria-pressed="true"]');
    await expect(statuses.first()).toBeHidden();
    await more.press('Enter');
    await expect(statuses).toHaveCount(4); // the currency, the order and the two statuses
    await expect(statuses.first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
  });
}

test('changing the language keeps the order, the person, the statuses and the open filters', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/v2/actions?sort=newest&status=completed');
  await settled(page);
  await page.getByRole('button', { name: 'More filters (1 on)' }).click();
  const address = page.url();
  await chooseLanguage(page, 'az');
  await expect(page.getByRole('button', { name: 'Əvvəl yenilər' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Filtrləri yığ (seçilib: 1)' })).toBeVisible();
  expect(page.url()).toBe(address);
});

/** The first task in progress, called back tomorrow by the customer's wish. */
async function agree(page: Page): Promise<Schemas['RetentionTask']> {
  await expect(taskRows(page.getByRole('table'))).toHaveCount(11); // the page has its session
  const working = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=in_progress`);
  const { clock } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  const { task } = await ask<Schemas['TaskDetail']>(
    page,
    `${W}/tasks/${working.rows[0]?.task_id ?? ''}/calls`,
    { result: 'call_back', next_call_on: plus(clock.today, 2) },
  );
  return task;
}

test('whoever only opens Actions sees two calls to continue, one of them agreed', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  const first = page.getByRole('list', { name: 'Continue these first' }).getByRole('listitem');
  await expect(first).toHaveCount(2);
  const { rows: found } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?to_continue=true`);
  const said = ['No answer', 'Asked to call back'];
  for (const [i, { last_contact: last, next_call_on: next }] of found.entries()) {
    expect(last && next && last.on <= day(0) && next > day(0), String(i)).toBeTruthy();
    await expect(first.nth(i)).toContainText(`${said[i] ?? ''}, ${written(last?.on ?? '')}`);
    await expect(first.nth(i)).toContainText(written(next ?? ''));
  }
  await expect(page.getByRole('button', { name: /^Agreed calls/ })).toContainText('1');
  expect(found.map(({ agreed }) => agreed)).toEqual([false, true]);
  // Looking opened no workspace: the examples are everybody's until something changes.
  const { total } = await ask<Schemas['TaskStatusCounts']>(page, `${W}/tasks/counts`);
  expect(total).toBe(16);
});

test('what to continue and its counts are the API’s: another answer, another page', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  const task = await agree(page);
  await page.route(
    (url) => url.pathname === `${W}/tasks/counts`,
    async (route) => {
      const response = await route.fetch();
      const counts = (await response.json()) as Schemas['TaskStatusCounts'];
      Object.assign(counts, { agreed: 41, overdue: 17 });
      await route.fulfill({ response, json: counts });
    },
  );
  await page.route(
    (url) => url.pathname === `${W}/tasks` && url.searchParams.has('to_continue'),
    async (route) => {
      const response = await route.fetch();
      const list = (await response.json()) as Schemas['TaskPage'];
      const [first] = list.rows;
      if (first) {
        first.last_contact = { on: day(-24), result: 'talked', said: 'plans_to_leave' };
        first.next_call_on = day(-23);
      }
      await route.fulfill({ response, json: list });
    },
  );
  await page.reload();
  await settled(page);
  const first = page.getByRole('list', { name: 'Continue these first' }).getByRole('listitem');
  await expect(first).toHaveCount(2);
  const { account_name: name } = await ask<Schemas['AccountDetail']>(
    page,
    `/api/v2/accounts/${task.account_id}`,
  );
  await expect(first.first()).toContainText(nameOf(name ?? ''));
  await expect(first.first()).toContainText(`We talked · Plans to leave, ${shortDay(-24)}`);
  await expect(first.first()).toContainText(`${shortDay(-23)}, overdue`);
  await expect(page.getByRole('button', { name: /^Agreed calls/ })).toContainText('41');
  await expect(page.getByRole('button', { name: /^Overdue/ })).toContainText('17');
});

for (const lang of LANGS) {
  test(`what to continue first wears the look and reads in ${lang}`, async ({ page }) => {
    test.setTimeout(60_000);
    const untranslated: string[] = [];
    page.on('console', (message) => {
      if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
    });
    await rememberLanguage(page, lang);
    await page.goto('/v2/actions');
    await settled(page);
    await agree(page);
    for (const days of [0, 5]) {
      if (days > 0) await ask(page, `${W}/clock/advance`, { days });
      await page.reload();
      await settled(page);
      const { total } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?to_continue=true`);
      expect(total).toBeGreaterThan(1);
      await expect(page.locator('ul[aria-labelledby="continue-title"] li')).toHaveCount(total);
      for (const width of [1440, 768, 375, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${String(days)} days on, ${lang}, ${String(width)} px`;
        await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
        const name = page.locator('ul[aria-labelledby="continue-title"] a strong');
        const lines = await name.evaluateAll((all) =>
          all.map((one) => one.getClientRects().length),
        );
        const tall = await name.evaluateAll((all) =>
          all.map((one) => one.getBoundingClientRect().height),
        );
        expect.soft(lines, where).toEqual(lines.map(() => 1));
        expect.soft(Math.max(...tall), where).toBeLessThan(30);
      }
      if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
      if (lang === 'az') expect(await englishInAzerbaijani(page)).toEqual([]);
    }
    expect(untranslated).toEqual([]);
  });
}

test('a long account name wraps wherever it stands, and nothing scrolls sideways', async ({
  page,
}) => {
  test.setTimeout(60_000);
  // Longer than any of the demo's own; the API allows 200 characters.
  const long = 'Northern Consolidated Manufacturing and Distribution Services International #1234';
  const named = (rows: { account_name?: string | null }[]) =>
    rows.forEach((row) => (row.account_name = long));
  await page.route(
    (url) => /^\/api\/v2\/workflow\/(tasks|events)$/.test(url.pathname),
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const body = (await response.json()) as { rows?: object[]; events?: object[] };
      named(body.rows ?? body.events ?? []);
      await route.fulfill({ response, json: body });
    },
  );
  await page.goto('/v2/about');
  await settled(page);
  const { rows: finished } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=completed`);
  for (const [address, at] of [
    ['/v2/actions', 'ul[aria-labelledby="continue-title"] a strong'],
    ['/v2/actions', '[role="rowheader"], th[scope="row"]'],
    ['/v2/actions?tab=week', 'main'],
    // It names the next task's account.
    [`/v2/actions/task?id=${finished[0]?.task_id ?? ''}`, 'main'],
  ] as const) {
    await page.goto(address);
    await settled(page);
    await expect(page.locator(at).filter({ hasText: long }).first()).toBeVisible();
    for (const width of [1440, 768, 375, 320] as const) {
      await page.setViewportSize({ width, height: 900 });
      const where = `${address}, ${String(width)} px`;
      expect.soft(await sidewaysInside(page), where).toEqual([]);
      expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
    }
  }
});

for (const [part, address] of [
  ['Tasks', '/v2/actions'],
  ['Last 7 days', '/v2/actions?tab=week'],
] as const) {
  for (const what of ['the whole page', 'its lists'] as const) {
    test(`${part}: loading and an error of ${what} pass axe and wear the look`, async ({
      page,
      guard,
    }) => {
      guard.allowConsole(/status of 503/, /^\/api\/v2\/workflow\//);
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      let down = true;
      const held = (url: URL) =>
        what === 'the whole page'
          ? url.pathname === `${W}/status`
          : /\/workflow\/(tasks|tasks\/counts|events)$/.test(url.pathname);
      await page.route(held, async (route) => {
        if (!down) return route.fallback();
        await gate;
        await route.fulfill({ status: 503, json: { error: 'unavailable', detail: 'Down.' } });
      });
      const clean = async (state: string) => {
        for (const width of [1440, 375] as const) {
          await page.setViewportSize({ width, height: 900 });
          expect(await axe(page), `${state}, ${String(width)} px`).toEqual([]);
        }
      };
      await page.goto(address);
      // The page's own loading, not the one that stands before its code is there.
      await expect(page.getByRole('heading', { level: 1, name: 'Retention tasks' })).toBeVisible();
      await expect(page.locator('main').getByText('Loading the').first()).toBeAttached();
      await clean('loading');
      release();
      const again = page.getByRole('button', { name: 'Try again' });
      // Without the workspace's status there is no list to ask for again: the page says why.
      const gone = page.getByText('The workflow is not available.');
      await expect(what === 'the whole page' ? gone : again.first()).toBeVisible();
      await settled(page);
      await clean('an error');
      await wearsTheLook(page, `${part}, an error of ${what}`);
      down = false;
      if (what === 'the whole page') await page.reload();
      await settled(page);
      while ((await again.count()) > 0) {
        await again.first().click();
        await settled(page);
      }
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(gone).toHaveCount(0);
    });
  }
}

/** An account as its own page writes it: the name of its heading, and its MRR. */
async function ownPage(page: Page, id: string): Promise<{ name: string; mrr: string }> {
  await page.goto(`/v2/account?id=${id}`);
  await settled(page);
  const mrr = page
    .getByRole('region', { name: 'Contract and use' })
    .locator('div, dl > div')
    .filter({ has: page.getByText('MRR', { exact: true }) })
    .last();
  return {
    name: (await page.getByRole('heading', { level: 1 }).innerText()).trim(),
    mrr: /[€£$][\d,.]+/.exec(await mrr.innerText())?.[0] ?? 'no MRR',
  };
}

test('an account has one name and one MRR: on Actions, in the week, on its task and on its own page', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const read = async (address: string) => {
    await page.goto(address);
    await settled(page);
  };
  await read('/v2/actions?finished=shown');
  const lines = taskRows(page.getByRole('table'));
  await expect(lines).toHaveCount(16);
  const listed = await lines.evaluateAll((rows) =>
    rows.map((row) => ({
      id: row.querySelector('small')?.textContent ?? '',
      name: row.querySelector('[role="rowheader"] span, [role="rowheader"] a')?.firstChild
        ?.textContent,
      mrr: row.lastElementChild?.textContent,
    })),
  );
  const { rows: tasks } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=100`);
  const continued = page.getByRole('list', { name: 'Continue these first' }).getByRole('listitem');
  const first = await continued.locator('a strong').allInnerTexts();
  await read('/v2/actions?tab=week');
  const week = await page
    .getByRole('list', { name: 'How each one went' })
    .locator('a strong')
    .allInnerTexts();
  const { rows: calls } = await ask<Schemas['PeriodEventPage']>(
    page,
    `${W}/events?calls_only=true`,
  );
  const { rows: next } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?to_continue=true`);

  // Of one in work the task's page says the amount before the call.
  const inWork = ({ status }: Schemas['TaskRow']) =>
    ['proposed', 'approved', 'in_progress'].includes(status);
  // One account of each currency, and each that the two shorter lists name.
  const chosen = new Set([
    ...['EUR', 'GBP', 'USD'].map(
      (c) => tasks.find((task) => task.currency === c && inWork(task))?.account_id,
    ),
    ...next.map((task) => task.account_id),
  ]);
  chosen.delete(undefined);
  const own = new Map<string, { name: string; mrr: string }>();
  for (const id of chosen) own.set(id ?? '', await ownPage(page, id ?? ''));
  for (const [id, account] of own) {
    expect(listed.find((row) => row.id === id)).toEqual({ id, ...account });
    const task = tasks.find((one) => one.account_id === id);
    await read(`/v2/actions/task?id=${task?.task_id ?? ''}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.name);
    await expect(page.getByRole('region', { name: 'Before the call' })).toContainText(account.mrr);
  }
  expect(first).toEqual(next.map((task) => own.get(task.account_id)?.name));
  expect(week).toEqual(
    calls.map(({ account_id }) => listed.find((row) => row.id === account_id)?.name),
  );
});

/** The amounts of the list, page after page, each with its currency's sign. */
async function amounts(page: Page): Promise<string[]> {
  const all: string[] = [];
  for (;;) {
    all.push(
      ...(await rows(page).evaluateAll((lines) =>
        lines.map((line) => line.lastElementChild?.textContent ?? ''),
      )),
    );
    const next = page.getByRole('button', { name: 'Next page' });
    if (await next.isDisabled()) return all;
    const seen = await rows(page).first().innerText();
    await next.click();
    await expect(rows(page).first()).not.toHaveText(seen, { useInnerText: true });
    await settled(page);
  }
}

/** More open tasks in one currency than a page of the list holds: 26 in USD beside the examples. */
async function manyInDollars(page: Page): Promise<void> {
  const { rows: list } = await ask<Schemas['AccountPage']>(
    page,
    '/api/v2/accounts?page_size=100&currency=USD&level=attention',
  );
  const { clock } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  let made = 0;
  // One after another: a visitor's workspace answers one request at a time, and one that waits for
  // it too long is told 409.
  for (const { account_id } of list) {
    if (made === 26) break;
    const {
      applicable: [first],
      tasks,
    } = await ask<Schemas['AccountPlaybooks']>(page, `${W}/accounts/${account_id}/playbooks`);
    if (!first || tasks.length > 0) continue;
    const { playbook_id } = first.playbook;
    await ask(page, `${W}/tasks`, { account_id, playbook_id, due_date: plus(clock.today, 5) });
    made += 1;
  }
  expect(made).toBe(26);
}

test('the tasks made here are the visitor’s: the examples are as many as they were', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('/v2/actions');
  await settled(page);
  await manyInDollars(page);
  await page.reload();
  await settled(page);
  await expect(page.getByRole('heading', { name: '42 tasks' })).toBeVisible();
  await expect(page.getByText(/^The 16 example tasks and the people are made up\./)).toBeVisible();
});

test('in one currency the largest amount comes first, over every page, and no other currency is in it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('/v2/actions');
  await settled(page);
  await manyInDollars(page);
  await page.goto('/v2/actions?currency=USD&sort=mrr');
  await settled(page);
  const seen = await amounts(page);
  const { total } = await ask<Schemas['TaskPage']>(
    page,
    `${W}/tasks?currency=USD&status=proposed&status=approved&status=in_progress`,
  );
  expect(seen).toHaveLength(total);
  expect(total).toBeGreaterThan(25);
  expect(seen.filter((text) => !text.startsWith('$'))).toEqual([]);
  const values = seen.map((text) => Number(text.replace(/[^\d.]/g, '')));
  expect(values).toEqual([...values].sort((a, b) => b - a));
  // The counts are of every currency, so beside one there are none.
  await expect(page.getByRole('button', { name: 'Proposed', exact: true })).toBeVisible();
});

test('without a currency there is no order by amount: the list goes back to the due date', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  const mrr = page.getByRole('button', { name: 'MRR', exact: true });
  await expect(mrr).toBeDisabled();
  await expect(page.getByText('Choose a currency to order by amount.')).toBeVisible();
  await page.getByRole('button', { name: 'USD', exact: true }).click();
  await mrr.click();
  await expect(page).toHaveURL(/currency=USD/);
  await expect(page).toHaveURL(/sort=mrr/);
  await settled(page);

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/actions$/);
  await expect(page.getByRole('button', { name: 'Due date' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(mrr).toBeDisabled();
});

for (const [address, kept] of [
  ['sort=mrr', 'an order by amount without a currency'],
  ['currency=XXX', 'a currency nobody has'],
  ['currency=usd&sort=MRR&status=nothing&calls=none&assignee=nobody&page=-2', 'unknown values'],
  ['sort=newest&status=proposed&finished=shown', 'an address of before'],
] as const) {
  test(`the address may hold ${kept}: the page stands`, async ({ page }) => {
    await page.goto(`/v2/actions?${address}`);
    await settled(page);
    await expect(page.getByRole('heading', { name: '16 tasks' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    if (address === 'currency=XXX') {
      await expect(page.getByText('No task fits the filters chosen.').first()).toBeVisible();
      await press(page.getByRole('button', { name: 'Clear the filters' }).first());
      await expect(page).toHaveURL(/\/v2\/actions$/);
    }
    await expect(rows(page).first()).toBeVisible();
  });
}
