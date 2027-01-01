/**
 * V2.5, release 1: reading the public demo opens no workspace. A visitor reads the shared copy
 * of the starting scenario; the first change opens a workspace of their own and is made in it,
 * and nothing on the page jumps; no room is told above a page that is still read; a workspace
 * that ended is told as ended, after a reload too; starting again opens nothing either, so it
 * needs no room; and two tabs never write on what one of
 * them has left behind. How many sessions and folders the server holds meanwhile is counted
 * in ``tests/test_public_v2_shared_copy.py``.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { day, demoDate, demoTime, shortDay, skipAhead } from './demoDay';
import { expect, follow, press, readEnded, settled, test, type Guard } from './fixtures';
import { englishInAzerbaijani, latinWords, rememberLanguage, type Lang } from './languages';
import { wearsTheLook } from './look';
import {
  act,
  ask,
  count,
  plus,
  recordApi,
  SESSION,
  sessionCookie,
  STATUS,
  step,
  W,
  type Schemas,
} from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const WIDTHS = [1440, 375] as const;
/** Any of the workflow's own addresses: what is sent there by ``POST`` changes it. */
const CHANGES = /^\/api\/v2\/workflow\//;
const LINE = 'The first plan opens a demo workspace of your own.';
const GONE = 'Your demo session has expired.';
const FULL = 'The demo is at capacity.';
const NEW = 'Start a new demo session';

const bar = demoTime;
const said = (page: Page) => step(page).locator('h2 + [role="status"]');
const words = (page: Page) => step(page).locator('textarea');
const notice = (page: Page, text: string) => page.getByRole('alert', { name: text });

/** An example task in ``status`` nobody has called about, read as a visitor's page reads. */
async function example(page: Page, status: string): Promise<string> {
  if (!page.url().startsWith('http')) await page.goto('/v2/about');
  await settled(page);
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=${status}`);
  const id = rows.find((task) => task.last_contact === null)?.task_id ?? '';
  expect(id).not.toBe('');
  return id;
}

const at = (id: string) => `/v2/actions/task?id=${id}`;

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await settled(page);
}

/** Refuse the next openings of a session, as the server does when it is full. */
async function noRoom(page: Page, guard: Guard): Promise<() => Promise<void>> {
  guard.allowConsole(/status of 503/, /^\/api\/v2\/session$/);
  const session = (url: URL) => url.pathname === SESSION;
  await page.route(session, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 503,
          json: { error: 'session_capacity_exceeded', detail: 'refused by the test', problems: [] },
          headers: { 'Retry-After': '1' },
        })
      : route.fallback(),
  );
  return () => page.unroute(session);
}

/** All that the browser keeps of the demo, by name: never what is in it. */
async function kept(page: Page): Promise<string[]> {
  const { origins } = await page.context().storageState();
  return origins.flatMap((o) => o.localStorage.map(({ name, value }) => `${name}=${value}`));
}

/** The boxes of ``parts`` on the page, and each element itself, to be told from another. */
async function hold(parts: Record<string, Locator>) {
  const held = await Promise.all(
    Object.entries(parts).map(async ([name, part]) => {
      return { name, node: await part.elementHandle() };
    }),
  );
  return async () =>
    Promise.all(
      held.map(async ({ name, node }) => ({
        name,
        // A page drawn anew has other elements: these would be out of the document.
        ...(await node.evaluate((el) => ({
          there: el.isConnected,
          top: Math.round(el.getBoundingClientRect().top + window.scrollY),
        }))),
      })),
    );
}

/** Everything the page showed from now on, one line for each change of its heading or state. */
async function watch(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const seen: string[] = [];
    const look = () => {
      const now = `${document.querySelector('h1')?.textContent ?? 'no heading'}${
        document.body.innerText.includes('Loading the') ? ', loading' : ''
      }`;
      if (seen.at(-1) !== now) seen.push(now);
    };
    look();
    new MutationObserver(look).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    Object.assign(window, { seen });
  });
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

test('a visitor who only reads opens no workspace, and is told when one opens', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const sent = recordApi(page);
  const task = await example(page, 'proposed');
  const account = (await ask<Schemas['TaskDetail']>(page, `${W}/tasks/${task}`)).task.account_id;
  for (const address of [
    '/v2/actions',
    '/v2/actions?tab=week',
    at(task),
    ...['retention', 'experiments', 'outcomes'].map((tab) => `/v2/measure?tab=${tab}`),
    '/v2/portfolio',
    '/v2/accounts',
    `/v2/account?id=${account}`,
  ]) {
    await open(page, address);
    if (address.startsWith('/v2/account?')) {
      await page.getByText(/^All tasks of this account/).click();
      await expect(page.getByRole('list', { name: 'Tasks for this account' })).toBeVisible();
      await readEnded(page);
    }
    await expect(page.getByRole('button', { name: NEW })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  await open(page, '/v2/actions');
  await expect(bar(page).getByText(LINE)).toBeVisible();
  await page.reload();
  await settled(page);
  await expect(bar(page).getByText(LINE)).toBeVisible();
  expect(sent.filter((s) => s.status !== 200)).toEqual([]);
  expect(sent.filter((s) => s.method !== 'GET')).toEqual([]);
  expect(await sessionCookie(context)).toBeNull();
  expect(await kept(page)).toEqual([]);
});

for (const width of WIDTHS) {
  for (const key of [undefined, 'Enter']) {
    const by = key === undefined ? 'mouse' : 'keyboard';
    test(`the first change opens a workspace and is made in it, by ${by}, ${String(width)} px`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      const sent = recordApi(page);
      const id = await example(page, 'proposed');

      await open(page, at(id));
      const parts = {
        title: page.getByRole('heading', { level: 1 }),
        step: step(page),
        assignee: page.locator('main select').first(),
        history: page.locator('#history-title'),
      };
      const held = await hold(parts);
      const seen = await watch(page);
      const before = await held();
      const scrolled = await page.evaluate(() => window.scrollY);
      await act(page, 'Approve', key);
      await expect(said(page)).toHaveText('Approved.');
      await expect(said(page)).toBeFocused();
      await settled(page);

      // One session, then the change, once; the same task, at the same address.
      const posts = sent
        .filter((s) => s.method === 'POST')
        .map((s) => `${s.path} ${String(s.status)}`);
      expect(posts).toEqual([`${SESSION} 201`, `${W}/tasks/${id}/transitions 200`]);
      expect(new URL(page.url()).search).toBe(`?id=${id}`);
      // Drawn once: every part is the element it was, and no state of loading came between.
      const after = await held();
      expect(after.map((part) => part.there)).toEqual([true, true, true, true]);
      expect((await seen()).length).toBe(1);
      expect(after[0]).toEqual(before[0]);
      // A press may bring its own button into view, and no more than that.
      if (width === 1440) expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
      expect(await sessionCookie(context)).not.toBeNull();
      expect(await kept(page)).toEqual(['churnsense:workspace=opened']);

      // The same, asked by a visitor who has a workspace already, leaves the same page.
      const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=proposed`);
      const other = rows[0]?.task_id ?? '';
      await open(page, at(other));
      const own = await hold(parts);
      const from = await own();
      await act(page, 'Approve', key);
      await expect(said(page)).toHaveText('Approved.');
      await settled(page);
      const moved = (a: typeof before, b: typeof before) =>
        b.map((part, n) => part.top - (a[n]?.top ?? 0));
      expect(moved(before, after)).toEqual(moved(from, await own()));
    });
  }
}

// Between the two the line on the data still stands beside the title, with the least room.
for (const width of [...WIDTHS, 1200] as const) {
  for (const lang of ['en', 'az', 'ru'] as const) {
    test(`nothing moves when the line gives way to the button, in ${lang}, ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await rememberLanguage(page, lang);
      await open(page, '/v2/actions');
      const held = await hold({
        tabs: page.getByRole('tablist'),
        first: page.locator('main h2').first(),
      });
      const before = await held();
      // A later date may bring more to continue above the strip: its parts are measured in it.
      const strip = page.locator('main footer > section');
      const places = () =>
        strip.evaluate((el) =>
          Array.from(el.children, (part) => part.getBoundingClientRect())
            .filter(({ height }) => height > 0)
            .slice(0, 4)
            .map(({ top }) => Math.round(top - el.getBoundingClientRect().top)),
        );
      const stood = await places();
      const button = strip.locator('button', { hasText: NEW_IN[lang] });
      await expect(button).toBeHidden();
      await press(strip.locator('button', { hasText: MOVE_IN[lang] }));
      await expect(button).toBeVisible();
      await settled(page);
      expect(await held()).toEqual(before);
      expect(await places()).toEqual(stood);
    });
  }
}

const NEW_IN: Record<Lang, string> = {
  en: NEW,
  az: 'Yeni demo sessiyası başlat',
  ru: 'Начать новую демо-сессию',
};
const MOVE_IN: Record<Lang, RegExp> = {
  en: /^7 days$/,
  az: /^7 gün$/,
  ru: /^7 дней$/,
};

test('no room: the change is not saved and says so above a page that is still read', async ({
  page,
  context,
  guard,
}) => {
  const sent = recordApi(page);
  const id = await example(page, 'in_progress');
  await open(page, at(id));
  const day = plus((await ask<Schemas['WorkflowStatus']>(page, STATUS)).clock.today, 2);
  await act(page, 'Asked to call back');
  await words(page).fill('After lunch');
  await step(page).getByLabel('Next call', { exact: true }).fill(day);
  const room = await noRoom(page, guard);
  await act(page, 'Save this try');

  await expect(notice(page, FULL)).toContainText('no workspace was created and nothing was saved');
  // At the top: under the page's heading, above everything that is read.
  const [title, told, card] = await Promise.all(
    [page.getByRole('heading', { level: 1 }), notice(page, FULL), step(page)].map((part) =>
      part.boundingBox(),
    ),
  );
  expect(title?.y).toBeLessThan(told?.y ?? 0);
  expect(told?.y).toBeLessThan(card?.y ?? 0);
  // Where the change was asked for, it says where the reason is, and focus is there.
  const inline = step(page).getByRole('alert');
  await expect(inline).toHaveText('Nothing was saved. The notice at the top of the page says why.');
  await expect(inline).toBeFocused();
  // What was typed is there, and the page is still read.
  await expect(words(page)).toHaveValue('After lunch');
  await expect(step(page).getByLabel('Next call', { exact: true })).toHaveValue(day);
  await expect(page.locator('ol[aria-labelledby="history-title"] > li').first()).toBeVisible();
  expect(await sessionCookie(context)).toBeNull();
  expect(count(sent, 'POST', CHANGES)).toBe(0);

  // Room again: the same words are saved, once, and the notice is gone.
  await room();
  await act(page, 'Save this try');
  await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
  await expect(notice(page, FULL)).toHaveCount(0);
  await expect(step(page)).toContainText('1 try so far.');

  // Another page has nothing of it.
  await open(page, '/v2/actions');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const lose of ['the session', 'the change'] as const) {
  test(`the first change is written once when the answer to ${lose} is lost`, async ({
    page,
    guard,
  }) => {
    guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
    guard.allowFailedRequest(/\/api\/v2\//);
    const id = await example(page, 'in_progress');
    await open(page, at(id));
    const day = plus((await ask<Schemas['WorkflowStatus']>(page, STATUS)).clock.today, 1);
    await act(page, 'No answer');
    await words(page).fill('Rang twice');
    await step(page).getByLabel('Next call', { exact: true }).fill(day);
    const path = lose === 'the session' ? SESSION : `${W}/tasks/${id}/calls`;
    await page.route(
      (url) => url.pathname === path,
      async (route) => {
        // The server has done it; a page that opened a session holds its cookie.
        const done = await route.fetch();
        expect(done.ok()).toBe(true);
        await route.abort();
      },
      { times: 1 },
    );
    const save = step(page).getByRole('button', { name: 'Save this try' });
    await press(save);
    await expect(step(page).getByRole('alert')).toContainText('No answer came back');
    await expect(words(page)).toHaveValue('Rang twice');
    await press(save);
    await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
    await expect(step(page)).toContainText('1 try so far.');
  });
}

/** How a workspace ends under a visitor: the cookie goes by itself, or the server forgot it. */
const ENDS = {
  'the cookie is gone': (page: Page) => page.context().clearCookies(),
  'the server ended it': (page: Page) =>
    page.evaluate(async (session) => {
      // The server's own end of it; the browser keeps its cookie, as after a restart.
      await fetch(session, { method: 'DELETE', credentials: 'same-origin' });
    }, SESSION),
} as const;

for (const [how, end] of Object.entries(ENDS)) {
  test(`a workspace that ended says so, on a read, a change and a reload: ${how}`, async ({
    page,
    guard,
  }) => {
    test.setTimeout(60_000);
    guard.allowConsole(/status of 401/, /^\/api\/v2\/workflow\//);
    const id = await example(page, 'proposed');
    await open(page, at(id));
    await act(page, 'Approve');
    await expect(said(page)).toHaveText('Approved.');
    // The page is at rest, so it learns of the end from the change and not from a late read.
    await readEnded(page);
    await end(page);
    const sent = recordApi(page);

    // On a change: not saved, and the page of what is gone gives way.
    await act(page, 'Start work');
    await expect(notice(page, GONE)).toContainText('is gone and cannot be restored.');
    await expect(step(page)).toHaveCount(0);
    await expect(page.getByText('Approved, ready to call')).toHaveCount(0);
    // On a read, after a reload and on the other pages, never the shared copy.
    for (const address of [
      ...[at(id), '/v2/actions', '/v2/measure', '/v2/measure?tab=experiments'],
      ...['/v2/measure?tab=outcomes', '/v2/actions'],
    ]) {
      await open(page, address);
      await expect(notice(page, GONE)).toBeVisible();
      await expect(bar(page)).toHaveCount(0);
    }
    expect(count(sent, 'POST', SESSION)).toBe(0);

    // Back to the shared copy when the visitor asks, at once: there is nothing left to discard.
    await press(notice(page, GONE).getByRole('button', { name: NEW }));
    await expect(bar(page).getByText(LINE)).toBeVisible();
    await expect(notice(page, GONE)).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
    // No workspace is opened, and nothing of the old one is told again: also in a new page.
    await open(page, at(id));
    await expect(step(page).getByRole('button', { name: 'Approve' })).toBeVisible();
    expect(count(sent, 'POST', SESSION)).toBe(0);
    expect(await sessionCookie(page.context())).toBeNull();
    expect(await kept(page)).toEqual([]);
    // The next change opens one, and is made in it.
    await act(page, 'Approve');
    await expect(said(page)).toHaveText('Approved.');
    expect(count(sent, 'POST', SESSION)).toBe(1);
  });
}

test('starting again needs no room: the page is read on, and only a change is refused', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 401/, /^\/api\/v2\/workflow\//);
  await open(page, '/v2/actions');
  const date = demoDate(page);
  const first = await date.innerText();
  await skipAhead(page);
  await expect(bar(page).getByRole('button', { name: NEW })).toBeVisible();
  await expect(date).not.toHaveText(first);
  const room = await noRoom(page, guard);

  // From a workspace that is still there, which goes with all that is in it.
  await press(bar(page).getByRole('button', { name: NEW }));
  await expect(bar(page)).toContainText('goes back to its first day');
  await press(bar(page).getByRole('button', { name: 'Discard and start again' }));
  await expect(bar(page).getByText(LINE)).toBeVisible();
  await expect(date).toHaveText(first);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
  expect(await sessionCookie(context)).toBeNull();
  expect(await kept(page)).toEqual([]);

  // A change needs a place, and says so.
  await skipAhead(page);
  await expect(notice(page, FULL)).toBeVisible();
  await expect(date).toHaveText(first);

  // From one that has ended: the same.
  await room();
  await skipAhead(page);
  await expect(bar(page).getByRole('button', { name: NEW })).toBeVisible();
  await context.clearCookies();
  await noRoom(page, guard);
  await open(page, '/v2/actions');
  await press(notice(page, GONE).getByRole('button', { name: NEW }));
  await expect(bar(page).getByText(LINE)).toBeVisible();
  await expect(date).toHaveText(first);
});

test('two tabs: starting again in one is seen in the other, which can open the next', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 40[19]/, /^\/api\/v2\/workflow\//);
  const id = await example(page, 'proposed');
  await open(page, at(id));
  await act(page, 'Approve');
  await expect(said(page)).toHaveText('Approved.');

  const other = await context.newPage();
  follow(other);
  await open(other, '/v2/actions');
  await press(bar(other).getByRole('button', { name: NEW }));
  await press(bar(other).getByRole('button', { name: 'Discard and start again' }));
  await expect(bar(other).getByText(LINE)).toBeVisible();

  // Without a reload: the task as the shared copy has it, and nothing said to have ended.
  await expect(step(page).getByRole('button', { name: 'Approve' })).toBeVisible();
  await expect(notice(page, GONE)).toHaveCount(0);
  await act(page, 'Approve');
  await expect(said(page)).toHaveText('Approved.');
  await expect(bar(other).getByRole('button', { name: NEW })).toBeVisible();
  await other.close();
});

test('two tabs: what one opens the other shows, keeping what is typed there', async ({
  page,
  context,
  guard,
}) => {
  // Both read one workspace at the same time here, which refuses some of it; the page asks again.
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  const working = await example(page, 'in_progress');
  const proposed = await example(page, 'proposed');
  await open(page, at(working));
  await act(page, 'We talked');
  await words(page).fill('Asked about the price');

  const other = await context.newPage();
  follow(other);
  await open(other, '/v2/actions');
  await skipAhead(other);
  await expect(bar(other).getByRole('button', { name: NEW })).toBeVisible();
  const today = (await ask<Schemas['WorkflowStatus']>(other, STATUS)).clock.today;
  expect(today).toBe(day(7));

  // The first tab reads the workspace of the second, and its form is as it was.
  await expect(page.locator('main p[role="note"]').first()).toContainText(shortDay(7));
  await expect(words(page)).toHaveValue('Asked about the price');
  // A change from it is made there, in the one workspace both have.
  await open(page, at(proposed));
  await act(page, 'Approve');
  await expect(said(page)).toHaveText('Approved.');
  const { task } = await ask<Schemas['TaskDetail']>(other, `${W}/tasks/${proposed}`);
  expect(task.status).toBe('approved');
  await other.close();
});

for (const [name, address, ...reads] of [
  ['Accounts', '/v2/accounts'],
  ['Account', 'account'],
  ['Actions', '/v2/actions', /to_continue=true/, /sort=call_day_asc/],
  [
    'Actions, one currency by amount, with the finished tasks',
    '/v2/actions?currency=EUR&sort=mrr&finished=shown',
    /status=approved&.*sort=mrr_desc&currency=EUR/,
    /status=completed&.*sort=mrr_desc&currency=EUR/,
  ],
  ['Last 7 days', '/v2/actions?tab=week'],
  ['Task', 'in_progress'],
  ['Task, a finished one', 'completed'],
  ['Measure', '/v2/measure'],
  ['Measure, the experiments', '/v2/measure?tab=experiments'],
  ['Measure, the outcomes', '/v2/measure?tab=outcomes'],
] as const) {
  test(`every read refused once as busy is asked for again by itself: ${name}`, async ({
    page,
    guard,
  }) => {
    // As when two tabs open at the same time, on any page.
    guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
    await open(page, '/v2/about');
    const first = async (path: string) =>
      (await ask<{ rows: Record<string, string>[] }>(page, path)).rows[0] ?? {};
    const { account_id: account = '' } = await first('/api/v2/accounts?level=attention');
    const to = address.startsWith('/')
      ? address
      : address === 'account'
        ? `/v2/account?id=${account}`
        : at((await first(`${W}/tasks?status=${address}`))['task_id'] ?? '');
    await open(page, to);
    const whole = await page.locator('main').innerText();

    const refused = new Set<string>();
    const answered = new Set<string>();
    await page.route(
      (url) => url.pathname.startsWith(`${W}/`),
      async (route) => {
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
      },
    );
    await page.goto(to);
    // The page as without a refusal: nobody pressed anything.
    await expect.poll(() => page.locator('main').innerText(), { timeout: 20_000 }).toBe(whole);
    await expect(page.locator('[data-refusal]')).toHaveCount(0);
    expect(refused.size).toBeGreaterThan(0);
    expect([...answered].sort()).toEqual([...refused].sort());
    // Among them what the page is here for, not only what every page reads.
    for (const part of reads) expect([...refused].join('\n')).toMatch(part);
  });
}

/** Refuse the next read of each of ``paths`` as busy, once; answers which were asked again. */
async function busyOnce(page: Page, paths: (string | RegExp)[]): Promise<() => number[]> {
  const asked = paths.map(() => 0);
  const which = (path: string) =>
    paths.findIndex((one) => (typeof one === 'string' ? one === path : one.test(path)));
  await page.route(
    (url) => which(url.pathname) >= 0,
    async (route) => {
      const i = which(new URL(route.request().url()).pathname);
      if (route.request().method() !== 'GET') return route.fallback();
      asked[i] = (asked[i] ?? 0) + 1;
      if (asked[i] > 1) return route.fallback();
      return route.fulfill({
        status: 409,
        headers: { 'Retry-After': '1' },
        json: { error: 'workspace_busy', detail: 'Refused by a test.' },
      });
    },
  );
  return () => asked;
}

test('a task whose reading after Approve is refused as busy shows it by itself', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  const id = await example(page, 'proposed');
  await open(page, at(id));
  const lines = page.locator('ol[aria-labelledby="history-title"] > li');
  const before = await lines.count();
  const asked = await busyOnce(page, [`${W}/tasks/${id}/events`, STATUS]);
  await act(page, 'Approve');
  await expect(said(page)).toHaveText('Approved.');
  // The change is said at once, and the history follows it with nobody pressing anything.
  await expect(lines).toHaveCount(before + 1);
  await expect(page.getByText('could not be loaded')).toHaveCount(0);
  await expect(page.locator('[data-refusal]')).toHaveCount(0);
  await expect.poll(asked).toEqual([2, 2]);
});

test('one part of Measure refused as busy when the page opens shows by itself', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  await open(page, '/v2/measure');
  const whole = await page.locator('main').innerText();
  const asked = await busyOnce(page, [`${W}/retention-metrics`]);
  await page.goto('/v2/measure');
  await expect.poll(() => page.locator('main').innerText()).toBe(whole);
  await expect(page.locator('[data-refusal]')).toHaveCount(0);
  expect(asked()).toEqual([2]);
});

test('a change whose own reading is refused as busy shows by itself once that is answered', async ({
  page,
  guard,
}) => {
  // As when another tab reads the workspace at the same time, and takes its places.
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  await open(page, '/v2/actions');
  let refused = 0;
  await page.route(
    (url) => url.pathname === STATUS,
    async (route) => {
      if (refused >= 2) return route.fallback();
      refused += 1;
      return route.fulfill({
        status: 409,
        headers: { 'Retry-After': '1' },
        json: { error: 'workspace_busy', detail: 'Refused by a test.' },
      });
    },
  );
  await skipAhead(page, 7);
  await expect(demoDate(page)).toContainText(shortDay(7));
  expect(refused).toBe(2);
});

test('two tabs: a page refused as busy asks again, and is changed only once it shows the truth', async ({
  page,
  context,
  guard,
}) => {
  guard.allowConsole(/status of 409/, /^\/api\/v2\/workflow\//);
  const id = await example(page, 'proposed');
  await open(page, at(id));
  let refused = 0;
  await page.route(
    (url) => url.pathname === `${W}/tasks/${id}`,
    async (route) => {
      if (refused >= 2) return route.fallback();
      refused += 1;
      return route.fulfill({
        status: 409,
        headers: { 'Retry-After': '1' },
        json: { error: 'workspace_busy', detail: 'Refused by a test.' },
      });
    },
  );

  const other = await context.newPage();
  follow(other);
  await open(other, at(id));
  await act(other, 'Approve');
  await expect(said(other)).toHaveText('Approved.');

  // Without a reload: the task as it is now, and the next move from there.
  await expect(step(page).getByRole('button', { name: 'Start work' })).toBeVisible();
  expect(refused).toBe(2);
  await act(page, 'Start work');
  await expect
    .poll(async () => (await ask<Schemas['TaskDetail']>(other, `${W}/tasks/${id}`)).task.status)
    .toBe('in_progress');
  await other.close();
});

test('two tabs: a change on what is no longer the visitor’s is not made', async ({
  page,
  context,
}) => {
  // This tab hears nothing from the others: a browser that has no channel between them.
  await page.addInitScript(() => Reflect.deleteProperty(window, 'BroadcastChannel'));
  const id = await example(page, 'proposed');
  await open(page, at(id));
  await expect(step(page).getByRole('button', { name: 'Approve' })).toBeVisible();

  const other = await context.newPage();
  follow(other);
  await open(other, at(id));
  await act(other, 'Dismiss');
  await words(other).fill('Planned by mistake');
  await act(other, 'Dismiss the task');
  await expect(said(other)).toHaveText('Moved to Dismissed.');

  const sent = recordApi(page);
  await act(page, 'Approve');
  await expect(step(page).getByRole('heading')).toHaveText('Dismissed');
  expect(count(sent, 'POST', CHANGES)).toBe(0);
  expect(count(sent, 'POST', SESSION)).toBe(0);
  const { task } = await ask<Schemas['TaskDetail']>(other, `${W}/tasks/${id}`);
  expect(task.status).toBe('dismissed');
  await other.close();
});

for (const lang of ['en', 'az', 'ru'] as const) {
  for (const width of WIDTHS) {
    test(`what it says wears the look and reads in ${lang} at ${String(width)} px`, async ({
      page,
      guard,
    }) => {
      test.setTimeout(60_000);
      guard.allowConsole(/status of 401/, /^\/api\/v2\/workflow\//);
      await page.setViewportSize({ width, height: 900 });
      await rememberLanguage(page, lang);
      const id = await example(page, 'proposed');
      const look = async (where: string) => {
        await wearsTheLook(page, `${where}, ${lang}`);
        if (lang === 'ru') expect.soft(await latinWords(page), where).toEqual([]);
        if (lang === 'az') expect.soft(await englishInAzerbaijani(page), where).toEqual([]);
      };
      await open(page, '/v2/actions');
      await look('the line');
      const room = await noRoom(page, guard);
      await press(page.locator('main button', { hasText: MOVE_IN[lang] }));
      await expect(page.locator('[data-refusal="session_capacity_exceeded"]')).toBeVisible();
      await look('no room');
      await room();
      await press(page.locator('main button', { hasText: MOVE_IN[lang] }));
      await expect(page.locator('main button', { hasText: NEW_IN[lang] })).toBeVisible();
      await page.context().clearCookies();
      for (const address of ['/v2/actions', at(id)]) {
        await open(page, address);
        await expect(page.locator('[data-refusal="session_required"]')).toBeVisible();
        await look(`ended, ${address}`);
      }
    });
  }
}
