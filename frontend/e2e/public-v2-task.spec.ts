/**
 * A retention task's own page (V2.5, release 1) in the public demo, as a visitor uses it:
 * reached from the list, opened and reloaded by its address, worked on to the end, and left
 * for the list as it was. A build with the release closed has no such page, and opens a task
 * above the list as before.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { day, shortDay, taskRows } from './demoDay';
import { expect, press, readEnded, settled, test, timePasses, type Guard } from './fixtures';
import {
  chooseLanguage,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { late } from './late';
import { wearsTheLook } from './look';
import { act, ask, plus, propose, step, tabKey, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const TASK = '/v2/actions/task';
const PHONE = { width: 375, height: 812 };

type Task = Schemas['RetentionTask'];

/** The demo's own task in each status; the page has its visitor's session afterwards. */
async function examples(page: Page): Promise<Record<string, Task>> {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(taskRows(page.getByRole('table')).first()).toBeVisible();
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=25`);
  // Of the open ones, those nobody has called about yet.
  const fresh = rows.filter((task) => task.status === 'completed' || task.last_contact === null);
  return Object.fromEntries(fresh.map((task) => [task.status, task]));
}

/** The workspace's own date. */
const today = async (page: Page) =>
  (await ask<Schemas['WorkflowStatus']>(page, `${W}/status`)).clock.today;

/** Write down a call as another page would, straight to the API. */
const record = (page: Page, task: Task | undefined, call: Schemas['RecordCallRequest']) =>
  ask<Schemas['TaskDetail']>(page, `${W}/tasks/${task?.task_id ?? ''}/calls`, call);

/** Work begun on an account that renews in three weeks or later: not every example renews. */
async function renewsLater(page: Page): Promise<{ task: Task; renewal: string }> {
  const { rows } = await ask<Schemas['AccountPage']>(
    page,
    // The last page, whatever its number: those that renew latest.
    '/api/v2/accounts?level=attention&sort=renewal_asc&renewal_within_days=60&page_size=100&page=999',
  );
  const soon = plus(await today(page), 21);
  for (const { account_id: id, renewal_date: renewal } of rows) {
    if (renewal === null || renewal < soon) continue;
    const { applicable, tasks } = await ask<Schemas['AccountPlaybooks']>(
      page,
      `${W}/accounts/${id}/playbooks`,
    );
    const [first] = applicable;
    if (!first || tasks.length > 0) continue;
    const { assignees } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
    const { task } = await ask<Schemas['TaskDetail']>(page, `${W}/tasks`, {
      account_id: id,
      playbook_id: first.playbook.playbook_id,
      assignee_id: assignees[0]?.member_id,
    });
    for (const to_status of ['approved', 'in_progress'])
      await ask(page, `${W}/tasks/${task.task_id}/transitions`, { to_status });
    return { task, renewal };
  }
  throw new Error('no account that renews later can be planned for');
}

/** Every workflow request fails, as without a network, until the returned function is called. */
async function cut(page: Page, guard: Guard): Promise<() => Promise<void>> {
  // The last is what WebKit says of a request made offline.
  guard.allowConsole(
    /ERR_(FAILED|INTERNET_DISCONNECTED)|WebKit encountered an internal error/,
    /^\/api\/v2\//,
  );
  guard.allowFailedRequest(/\/api\/v2\//);
  const workflow = (url: URL) => url.pathname.startsWith(W);
  await page.route(workflow, (route) => route.abort());
  return () => page.unroute(workflow);
}

/** What the page answered to the last change. */
const said = (page: Page) => step(page).locator('h2 + [role="status"]');
/** Where a person writes: a reason, or the note of a call. */
const words = (page: Page) => step(page).locator('textarea');
const history = (page: Page) => page.locator('ol[aria-labelledby="history-title"] > li');

/** Open a task by its address and wait until its record is there. */
async function visit(page: Page, task: Task | undefined): Promise<void> {
  const answer = await page.goto(`${TASK}?id=${task?.task_id ?? ''}`);
  expect(answer?.status()).toBe(200);
  await settled(page);
  await expect(history(page).first()).toBeVisible();
}

test.describe('with release 1 closed', () => {
  test.skip(OPEN, 'release 1 is open in this build');

  test('a task opens above the list, and its later address says there is no page', async ({
    page,
  }) => {
    const { proposed } = await examples(page);
    const id = proposed?.task_id ?? '';
    await page
      .getByRole('table', { name: 'Retention tasks' })
      .getByRole('link', { name: proposed?.account_id ?? '' })
      .click();
    await expect(page).toHaveURL(`/v2/actions?task=${id}`);
    await expect(page.getByRole('region', { name: proposed?.account_id ?? '' })).toBeVisible();
    await settled(page);
    await page.goto(`${TASK}?id=${id}`);
    await settled(page);
    await expect(page.locator('main nav [aria-current="page"]')).toHaveText('Not found');
    expect(await page.evaluate(() => window.history.state as unknown)).toBeNull();
  });

  test('the card of before works beside a call recorded elsewhere', async ({ page }) => {
    const { in_progress: task } = await examples(page);
    await record(page, task, { result: 'no_answer', next_call_on: await today(page) });
    await page.goto(`/v2/actions?task=${task?.task_id ?? ''}`);
    const card = page.getByRole('region', { name: task?.account_id ?? '' });
    await expect(card.getByText('Demo reviewer recorded a try')).toBeVisible();
    await expect(card).not.toContainText(/How did the call go|No answer/);
    await card.getByRole('button', { name: 'Mark completed' }).click();
    await expect(card.getByText('Moved to Completed.')).toBeFocused();
    const { task: done } = await ask<Schemas['TaskDetail']>(
      page,
      `${W}/tasks/${task?.task_id ?? ''}`,
    );
    expect([done.status, done.completed?.said, done.next_call_on]).toEqual([
      'completed',
      null,
      null,
    ]);
  });
});

test.describe('with release 1 open', () => {
  test.skip(!OPEN, 'release 1 is closed in this build');

  test('from the list to a completed task, by keyboard, kept across a reload', async ({ page }) => {
    const { proposed } = await examples(page);
    await page.getByRole('link', { name: proposed?.account_id ?? '' }).press('Enter');
    await expect(page).toHaveURL(`${TASK}?id=${proposed?.task_id ?? ''}`);
    await expect(history(page)).toHaveCount(2);
    await expect(step(page).getByRole('button', { name: 'Start work' })).toHaveCount(0);

    await act(page, 'Approve', 'Enter');
    await expect(said(page)).toHaveText('Approved.');
    await expect(said(page)).toBeFocused();
    await expect(step(page).getByRole('heading')).toHaveText('Approved, ready to call');
    await tabKey(page);
    const start = step(page).getByRole('button', { name: 'Start work' });
    await expect(start).toBeFocused();
    await press(start, 'Enter');
    await expect(said(page)).toBeFocused();
    await expect(step(page).getByRole('heading')).toHaveText('How did the call go?');
    await tabKey(page);
    const talked = step(page).getByRole('button', { name: 'We talked' });
    await expect(talked).toBeFocused();
    await press(talked, 'Enter');
    await act(page, 'Not sure yet', 'Enter');
    await words(page).fill('A new price first.');
    // A next call is offered after "Not sure yet"; this talk needs none.
    await act(page, 'No next call', 'Enter');
    await act(page, 'Save and finish the task', 'Enter');
    await expect(said(page)).toHaveText('Moved to Completed.');
    await expect(said(page)).toBeFocused();

    // The address alone brings the same task back, closed and with its whole history.
    const answer = await page.reload();
    expect(answer?.status()).toBe(200);
    await settled(page);
    await expect(history(page)).toHaveCount(6);
    await expect(history(page).first()).toContainText('from In progress to Completed');
    await expect(history(page).nth(1)).toContainText('We talked · Not sure yet');
    await expect(step(page)).toContainText('We talked · Not sure yet');
    await expect(step(page)).toContainText('A new price first.');
    await expect(step(page)).toContainText('This task is closed. Its record no longer changes.');
    await expect(step(page).getByRole('button')).toHaveText(['Plan the next call']);
    await expect(page.locator('main select, main [role="combobox"]')).toHaveCount(0);
  });

  test('where the keyboard is stays drawn all through the day’s field', async ({ page }) => {
    const { in_progress: task } = await examples(page);
    await visit(page, task);
    await act(page, 'No answer', 'Enter');
    const field = step(page).getByLabel('Next call', { exact: true });
    await field.focus();
    let parts = 0; // the day, the month, the year, and in Chromium the calendar's button
    while (await field.evaluate((el) => el === document.activeElement)) {
      parts += 1;
      expect(parts, 'the field is left in the end').toBeLessThan(9);
      const ring = await field.evaluate((el) => getComputedStyle(el).outlineStyle);
      expect(ring, `part ${String(parts)}`).toBe('solid');
      await tabKey(page);
    }
    expect(parts).toBeGreaterThan(0);
  });

  test('a slow double click approves, and does not start the work as well', async ({ page }) => {
    const { proposed } = await examples(page);
    await visit(page, proposed);
    const approve = step(page).getByRole('button', { name: 'Approve' });
    const box = await approve.boundingBox();
    if (!box) throw new Error('the button is not on the page');
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.click(x, y);
    await expect(said(page)).toHaveText('Approved.');
    await settled(page);
    // What a computer reports for the second click, when the first is not long ago.
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await settled(page);
    await expect(said(page)).toHaveText('Approved.');
    const start = step(page).getByRole('button', { name: 'Start work' });
    await press(start);
    await expect(said(page)).toHaveText('Moved to In progress.');
  });

  test('"No answer" offers a day, needs one, and the task waits for it', async ({ page }) => {
    const { in_progress: task } = await examples(page);
    const day = await today(page);
    await visit(page, task);
    const before = await history(page).count();
    const sent: (string | null)[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes(W)) sent.push(request.postData());
    });
    await act(page, 'No answer', 'Enter');
    const save = step(page).getByRole('button', { name: 'Save this try' });
    const next = step(page).getByLabel('Next call', { exact: true });
    // The next working day: from a Saturday or a Sunday, Monday.
    const ahead = [1, 2, 3].find((n) => ![0, 6].includes(new Date(plus(day, n)).getUTCDay()));
    await expect(next).toHaveValue(plus(day, ahead ?? 0));
    await next.fill('');
    await press(save, 'Enter');
    await expect(step(page).getByRole('alert')).toHaveText('Choose a day, today or later.');
    await expect(next).toBeFocused();
    await next.fill(plus(day, 367));
    await press(save, 'Enter');
    await expect(step(page).getByRole('alert')).toHaveText('Choose a day within a year.');
    expect(sent).toEqual([]);

    await next.fill(plus(day, 3));
    await press(save, 'Enter');
    await expect(said(page)).toHaveText(`Saved. The task comes back on ${shortDay(3)}.`);
    await expect(said(page)).toBeFocused();
    expect(sent.map((body) => JSON.parse(body ?? '') as unknown)).toEqual([
      {
        result: 'no_answer',
        next_call_on: plus(day, 3),
        request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      },
    ]);
    // The address alone brings it back: in progress, with that day, and the try in its history.
    await page.reload();
    await settled(page);
    await expect(history(page)).toHaveCount(before + 1);
    await expect(history(page).first()).toContainText(`No answer · next call ${shortDay(3)}`);
    await expect(page.locator('main')).toContainText(`Next call ${shortDay(3)}`);
    await expect(step(page)).toContainText(
      `1 try so far. Last: No answer, ${shortDay(0)}. Next call: ${shortDay(3)}.`,
    );
    const { task: kept } = await ask<Schemas['TaskDetail']>(
      page,
      `${W}/tasks/${task?.task_id ?? ''}`,
    );
    expect([kept.status, kept.due_date]).toEqual(['in_progress', task?.due_date]);
  });

  test('a test reads a task only after the page has, however late its answer is', async ({
    page,
  }) => {
    const { in_progress: task } = await examples(page);
    const day = plus(await today(page), 3);
    await visit(page, task);
    const path = `${W}/tasks/${task?.task_id ?? ''}`;
    await late(page, (url) => url.pathname === path, 1_500);
    const sent: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === path) sent.push(request.method());
    });
    await act(page, 'No answer');
    await step(page)
      .getByLabel(/^Next call/)
      .fill(day);
    await act(page, 'Save this try');
    await expect(said(page)).toContainText('Saved.');
    // The page reads the task again after the save, once; the guard counts this one too.
    const { task: kept } = await ask<Schemas['TaskDetail']>(page, path);
    expect(kept.next_call_on).toBe(day);
    expect(sent).toEqual(['GET', 'GET']);
  });

  test('the page says that the renewal comes before the call, and the day is accepted', async ({
    page,
  }) => {
    await examples(page);
    const { task, renewal } = await renewsLater(page);
    await visit(page, task);
    await act(page, 'Asked to call back');
    const renews = step(page).getByText(/^The renewal is on .*, before this call\.$/);
    expect((await step(page).getByLabel('Next call', { exact: true }).inputValue()) < renewal).toBe(
      true,
    );
    await expect(step(page).getByText(/^The renewal is on/)).toHaveCount(0);
    await step(page).getByLabel('Next call', { exact: true }).fill(renewal);
    await expect(step(page).getByText(/, the day of this call\.$/)).toBeVisible();
    await step(page).getByLabel('Next call', { exact: true }).fill(plus(renewal, 1));
    await expect(renews).toBeVisible();
    await act(page, 'Save this try');
    await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
  });

  test('a closed task offers no move and an unknown one says so in words', async ({
    page,
    guard,
  }) => {
    const { dismissed } = await examples(page);
    await visit(page, dismissed);
    await expect(step(page).getByRole('button')).toHaveCount(0);
    await expect(step(page)).toContainText(dismissed?.closed?.reason ?? 'a reason');
    await expect(page.getByRole('region', { name: 'Signals behind this task' })).toBeVisible();

    guard.allowConsole(/status of 404/, /\/api\/v2\/workflow\/tasks\//);
    for (const id of ['00000000-0000-4000-8000-000000000000', 'no-such-task']) {
      await page.goto(`${TASK}?id=${id}`);
      await expect(page.getByText('There is no such task')).toBeVisible();
      await expect(page.locator('main').getByRole('button', { name: /Approve|Try/ })).toHaveCount(
        0,
      );
    }
    await wearsTheLook(page, 'an unknown task');
    await page.goto(TASK);
    await expect(page.getByText('No task chosen')).toBeVisible();
    await page.getByRole('link', { name: 'Open Actions' }).click();
    await expect(page).toHaveURL(/\/v2\/actions$/);
  });

  test('Back finds the list as it was: its filter, its page and its place', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(PHONE);
    await examples(page);
    // More proposed tasks than one page of the list holds.
    await propose(
      page,
      Array.from({ length: 31 }, (_, i) => i + 1),
    );
    const address = '/v2/actions?sort=newest&status=proposed&page=2';
    // The block above the list answers last: the rows come with it, never before it.
    await late(page, (url) => url.searchParams.has('to_continue'));
    await page.goto(address);
    await settled(page);
    const links = page.getByRole('table', { name: 'Retention tasks' }).getByRole('link');
    const above = page.getByRole('list', { name: 'Continue these first' });
    await expect(above).toBeVisible();
    await expect(links).toHaveCount(10);
    const place = () => page.evaluate(() => Math.round(window.scrollY));

    for (const way of ['the link', 'the browser', 'the browser, after a reload'] as const) {
      const row = links.nth(6);
      await row.scrollIntoViewIfNeeded();
      const before = await place();
      expect(before).toBeGreaterThan(200);
      await row.click();
      await expect(history(page).first()).toBeVisible();
      expect(await place(), 'a new page opens at its top').toBe(0);
      if (way === 'the link') {
        await page.locator('main').getByRole('link', { name: 'Actions', exact: true }).click();
      } else {
        if (way !== 'the browser') {
          await page.reload();
          await expect(history(page).first()).toBeVisible();
        }
        await page.goBack();
      }
      await expect(above).toBeVisible();
      await expect(links).toHaveCount(10);
      expect(new URL(page.url()).pathname + new URL(page.url()).search, way).toBe(address);
      await expect.poll(place, way).toBe(before);
    }
  });

  test('the next task opens at its top, and Back returns to the one before', async ({ page }) => {
    const { dismissed } = await examples(page);
    await visit(page, dismissed);
    const name = await page.getByRole('heading', { level: 1 }).innerText();
    await page.getByRole('link', { name: /^Next: / }).click();
    await expect(page.getByRole('heading', { name: 'Before the call' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  });

  test('after the next task "Actions" is still the list the reader came from', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(PHONE);
    await examples(page);
    await propose(
      page,
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    const { rows } = await ask<Schemas['TaskPage']>(
      page,
      `${W}/tasks?page_size=100&status=proposed`,
    );
    for (const { task_id } of rows.slice(0, 28)) {
      await ask(page, `${W}/tasks/${task_id}/transitions`, { to_status: 'dismissed', reason: 'x' });
    }
    const address = '/v2/actions?sort=newest&status=dismissed&page=2';
    await page.goto(address);
    await settled(page);
    const links = page.getByRole('table', { name: 'Retention tasks' }).getByRole('link');
    await expect(links.first()).toBeVisible();
    const place = () => page.evaluate(() => Math.round(window.scrollY));
    await links.last().scrollIntoViewIfNeeded();
    const before = await place();
    expect(before).toBeGreaterThan(100);
    await links.last().click();

    // One task after another, a reload between them, and the way back stays the same.
    const back = page.locator('main').getByRole('link', { name: 'Actions', exact: true });
    await page.getByRole('link', { name: /^Next: / }).click();
    await expect(page.getByRole('heading', { name: 'Before the call' })).toBeVisible();
    await expect(back).toHaveAttribute('href', address);
    await act(page, /^(Dismiss|Cancel task)$/);
    await act(page, 'Somebody is already in touch');
    // The list is read again after the task is closed. Until then the page has the list of
    // before, with this very task in it: "Next" never leads back to it.
    await late(page, /\/tasks\?.*sort=call_day_asc/);
    await act(page, /^(Dismiss|Cancel) the task$/);
    await page.getByRole('link', { name: /^Next: / }).click();
    await expect(page.getByRole('heading', { name: 'Before the call' })).toBeVisible();
    await page.reload();
    await expect(history(page).first()).toBeVisible();
    await expect(back).toHaveAttribute('href', address);
    await back.click();
    await expect(links.first()).toBeVisible();
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(address);
    // The task closed on the way was one to continue: that block, above the list, is a row
    // shorter now, so the same row is on the screen at another height of the page.
    await expect(links.last()).toBeInViewport();
  });

  for (const how of ['every request fails', 'the browser is offline'] as const) {
    test(`what is typed stays when it cannot be sent: ${how}`, async ({ page, guard }) => {
      await page.clock.install();
      const { proposed, in_progress: working } = await examples(page);
      const lose = async () => {
        const mend = await cut(page, guard);
        if (how === 'every request fails') return mend;
        await mend();
        await page.context().setOffline(true);
        return async () => {
          // The page goes on with its reads as soon as it is online, and the next press, which
          // is a person's, comes after them.
          const resumed = page.waitForRequest((sent) => sent.url().includes(W));
          await page.context().setOffline(false);
          await resumed;
          await readEnded(page);
        };
      };
      const alert = step(page).getByRole('alert');

      await visit(page, proposed);
      await act(page, 'Dismiss');
      await words(page).fill('Called on Monday');
      let mend = await lose();
      const dismiss = step(page).getByRole('button', { name: 'Dismiss the task' });
      await press(dismiss);
      await expect(alert).toContainText('No answer came back, so this may already be saved.');
      await expect(alert).toBeFocused();
      // The page's own reads fail after it, their retry too: the form outlives them.
      await timePasses(page, 10_000);
      await expect(words(page)).toHaveValue('Called on Monday');
      await mend();
      await press(dismiss);
      await expect(said(page)).toHaveText('Moved to Dismissed.');
      await expect(step(page)).toContainText('Called on Monday');

      await visit(page, working);
      const day = plus(await today(page), 2);
      await act(page, 'Asked to call back');
      await words(page).fill('After lunch');
      await step(page).getByLabel('Next call', { exact: true }).fill(day);
      mend = await lose();
      const save = step(page).getByRole('button', { name: 'Save this try' });
      await press(save);
      await expect(alert).toContainText('No answer came back, so this may already be saved.');
      await timePasses(page, 10_000);
      await expect(words(page)).toHaveValue('After lunch');
      await expect(step(page).getByLabel('Next call', { exact: true })).toHaveValue(day);
      await mend();
      await press(save);
      await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
      await expect(history(page).first()).toContainText('After lunch');
      // Sent once: nothing waited unseen for the network.
      await expect(step(page)).toContainText('1 try so far.');
    });
  }

  /**
   * The server does what ``to`` asks and its answer is lost, ``times`` times; with ``reads``,
   * every read fails meanwhile. The returned function lets the reads through again.
   */
  async function loseAnswers(
    page: Page,
    guard: Guard,
    to: RegExp,
    { times = 1, reads = false } = {},
  ): Promise<() => void> {
    guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
    guard.allowFailedRequest(/\/api\/v2\//);
    let left = times;
    let down = reads;
    await page.route(
      (url) => url.pathname.startsWith(W),
      async (route) => {
        const request = route.request();
        if (request.method() === 'POST' && to.test(request.url()) && left > 0) {
          left -= 1;
          expect((await route.fetch()).ok()).toBe(true); // the server has written it
          await route.abort('failed');
        } else if (request.method() === 'GET' && down) await route.abort('failed');
        else await route.fallback();
      },
    );
    return () => {
      down = false;
    };
  }
  const LOST = 'No answer came back, so this may already be saved.';
  const tries = (page: Page) =>
    history(page).filter({ hasText: /We talked|No answer|Asked to call back/ });
  const total = async (page: Page) =>
    (await ask<Schemas['TaskStatusCounts']>(page, `${W}/tasks/counts`)).total;

  for (const answer of ['No answer', 'Asked to call back']) {
    for (const reads of [false, true]) {
      test(`"${answer}" is written once when its answer is lost${reads ? ', and the reads fail too' : ''}`, async ({
        page,
        guard,
      }) => {
        await page.clock.install();
        const { in_progress: working } = await examples(page);
        const before = await total(page);
        await visit(page, working);
        await act(page, answer);
        await words(page).fill('After lunch');
        const restore = await loseAnswers(page, guard, /\/calls$/, { reads });
        const save = step(page).getByRole('button', { name: 'Save this try' });
        await press(save);
        const alert = step(page).getByRole('alert');
        await expect(alert).toContainText(LOST);
        await expect(alert).toBeFocused();
        await expect(page.locator('main')).not.toContainText('Nothing was changed');
        await expect(words(page)).toHaveValue('After lunch');
        if (reads)
          await timePasses(page, 10_000); // the reads' own retry fails too
        else await expect(tries(page)).toHaveCount(1); // read again: it is there
        restore();
        await press(save);
        await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
        await expect(alert).toHaveCount(0);
        await expect(step(page)).toContainText('1 try so far.');
        await page.reload();
        await expect(tries(page)).toHaveCount(1);
        await expect(tries(page)).toContainText(answer);
        expect(await total(page)).toBe(before);
      });
    }
  }

  test('a try changed after its answer was lost is not written twice in silence', async ({
    page,
    guard,
  }) => {
    const { in_progress: working } = await examples(page);
    await visit(page, working);
    await act(page, 'No answer');
    await words(page).fill('After lunch');
    await loseAnswers(page, guard, /\/calls$/);
    guard.allowConsole(/409/, /\/calls$/);
    const save = step(page).getByRole('button', { name: 'Save this try' });
    await press(save);
    const alert = step(page).getByRole('alert');
    await expect(alert).toContainText(LOST);
    await words(page).fill('After lunch, second bell');
    await press(save);
    await expect(alert).toContainText('Your earlier save went through');
    await expect(alert).toBeFocused();
    await expect(step(page)).toContainText('1 try so far.');
    await expect(words(page)).toHaveValue('After lunch, second bell');
    await expect(tries(page)).toHaveCount(1);
    // One call in the week too. Pressed again, it is the person who says it was another.
    await press(save);
    await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
    await expect(step(page)).toContainText('2 tries so far.');
    await page.reload();
    await expect(tries(page)).toHaveCount(2);
  });

  test('a form closed and opened again is another try, also with the same words', async ({
    page,
    guard,
  }) => {
    const { in_progress: working } = await examples(page);
    await visit(page, working);
    await act(page, 'No answer');
    await words(page).fill('After lunch');
    await loseAnswers(page, guard, /\/calls$/);
    await act(page, 'Save this try');
    await expect(step(page).getByRole('alert')).toContainText(LOST);
    await expect(tries(page)).toHaveCount(1);
    // The try is there to be read. The answer is taken back, and given again.
    await act(page, 'No answer');
    await expect(words(page)).toHaveCount(0);
    await act(page, 'No answer');
    await words(page).fill('After lunch');
    await act(page, 'Save this try');
    await expect(said(page)).toHaveText(/^Saved\. The task comes back on /);
    await expect(step(page)).toContainText('2 tries so far.');
    await page.reload();
    await expect(tries(page)).toHaveCount(2);
  });

  for (const reads of [false, true]) {
    test(`a talk and its next call are written once when both answers are lost${reads ? ', and the reads fail too' : ''}`, async ({
      page,
      guard,
    }) => {
      const { in_progress: working } = await examples(page);
      const before = await total(page);
      const chosen = plus(await today(page), 12);
      await visit(page, working);
      await act(page, 'We talked');
      await act(page, 'Not sure yet');
      await step(page).getByLabel('Next call (optional)', { exact: true }).fill(chosen);
      const restore = await loseAnswers(page, guard, /\/(calls|next-call)$/, { times: 2, reads });
      const save = step(page).getByRole('button', { name: 'Save and plan the next call' });
      const plan = step(page).getByRole('button', { name: 'Plan the next call' });
      const alert = step(page).getByRole('alert');
      let lost = 0;
      page.on('requestfailed', (request) => {
        if (request.method() === 'GET' && request.url().endsWith(`${W}/status`)) lost += 1;
      });
      /** The reads after a save have failed, and their one retry too: the page asks no more. */
      const gaveUp = async (saves: number) => {
        await expect.poll(() => lost).toBe(2 * saves);
        await readEnded(page);
      };
      await press(save);
      if (reads) {
        // Nothing can be read, so the whole of it is sent again: the talk is known, and the
        // next call is planned, its answer lost in its turn.
        await expect(alert).toContainText(LOST);
        await gaveUp(1);
        await press(save);
        await expect(alert).toContainText(LOST);
        await expect(step(page).getByLabel('Next call (optional)', { exact: true })).toHaveValue(
          chosen,
        );
        await gaveUp(2);
        restore();
        await press(plan);
      } else {
        // The page reads the task again: the talk is there, its next call is not.
        await expect(said(page)).toHaveText('The talk is saved. Its next call is not planned yet.');
        await expect(alert).toHaveCount(0);
        await expect(step(page).getByLabel('Next call', { exact: true })).toHaveValue(chosen);
        await expect(tries(page)).toHaveCount(1);
        await press(plan);
      }
      await expect(step(page).getByRole('link', { name: /^Next call: / })).toBeVisible();
      await expect(alert).toHaveCount(0);
      await page.reload();
      await expect(tries(page)).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 2, name: 'Completed' })).toBeVisible();
      expect(await total(page)).toBe(before + 1);
      const { followed_by: next } = await ask<Schemas['TaskDetail']>(
        page,
        `${W}/tasks/${working?.task_id ?? ''}`,
      );
      expect(next?.on).toBe(chosen);
    });
  }

  test('the account names its task’s page, whose way back is the account', async ({ page }) => {
    const { proposed } = await examples(page);
    await page.goto(`/v2/account?id=${proposed?.account_id ?? ''}`);
    await settled(page);
    await page.getByText(/^All tasks of this account/).click();
    await page
      .getByRole('list', { name: 'Tasks for this account' })
      .getByRole('link')
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`${TASK}\\?id=`));
    await page.locator('main').getByRole('link', { name: 'The account', exact: true }).click();
    await expect(page).toHaveURL(/\/v2\/account\?id=/);
  });

  test('on a phone the next step waits at the bottom edge until its own place', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const { proposed } = await examples(page);
    await visit(page, proposed);
    const box = async () => {
      const found = await step(page).boundingBox();
      if (!found) throw new Error('the next step is not on the page');
      return { top: Math.round(found.y), bottom: Math.round(found.y + found.height) };
    };
    expect((await box()).bottom, 'at the bottom edge').toBe(PHONE.height);
    await expect(step(page).getByRole('button', { name: 'Approve' })).toBeInViewport();
    // Nothing on the first screen is hidden behind more than the step's own height.
    expect((await box()).top).toBeGreaterThan(PHONE.height / 2);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const card = page.locator('section[aria-labelledby="prepare-title"]');
    const above = await card.boundingBox();
    const placed = await box();
    expect(placed.top, 'under "Before the call"').toBe(
      Math.round((above?.y ?? 0) + (above?.height ?? 0)) + 20,
    );
    expect(placed.bottom).toBeLessThan(PHONE.height);

    // While a reason is written the card keeps its own place.
    await act(page, 'Dismiss');
    expect(await step(page).evaluate((node) => getComputedStyle(node).position)).toBe('static');
    await expect(step(page).getByRole('heading')).toBeFocused();
    await expect(step(page).getByRole('heading')).toBeInViewport();
    await wearsTheLook(page, 'a reason asked for, on a phone');

    // What takes focus above the waiting step is not hidden behind it (WCAG 2.4.11).
    await act(page, 'Keep the task');
    await page.evaluate(() => window.scrollTo(0, 0));
    const account = page.getByRole('link', { name: 'Open the account page' });
    await account.focus();
    const link = await account.boundingBox();
    expect((link?.y ?? 0) + (link?.height ?? 0)).toBeLessThanOrEqual((await box()).top);
  });

  test('on a phone the three answers wait in one row, and the form takes its own place', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const { in_progress: task } = await examples(page);
    await record(page, task, { result: 'no_answer', next_call_on: await today(page) });
    await visit(page, task);
    const answers = step(page).getByRole('group', { name: 'How did the call go?' });
    const boxes = await answers
      .getByRole('button')
      .evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map((b) => Math.round(b.top))).size, 'one row').toBe(1);
    expect(Math.min(...boxes.map((b) => b.height))).toBeGreaterThanOrEqual(44);
    const card = await step(page).boundingBox();
    expect(Math.round((card?.y ?? 0) + (card?.height ?? 0)), 'at the bottom edge').toBe(
      PHONE.height,
    );
    expect(card?.y ?? 0).toBeGreaterThan(PHONE.height / 2);
    await answers.getByRole('button', { name: 'We talked' }).click();
    expect(await step(page).evaluate((node) => getComputedStyle(node).position)).toBe('static');
    // The reader goes with the card: its start is at the top of the screen.
    await expect
      .poll(async () => Math.abs((await step(page).boundingBox())?.y ?? Number.NaN))
      .toBeLessThan(80);
    await answers.getByRole('button', { name: 'We talked' }).click();
    expect(await step(page).evaluate((node) => getComputedStyle(node).position)).toBe('sticky');
  });

  test('the figures are the API’s: another answer, another page', async ({ page }) => {
    const { proposed } = await examples(page);
    const at = (path: string) => (url: URL) => url.pathname === path;
    await page.route(at(`/api/v2/accounts/${proposed?.account_id ?? ''}`), async (route) => {
      const response = await route.fetch();
      const account = (await response.json()) as Schemas['AccountDetail'];
      Object.assign(account.subscription, {
        mrr: '1234.5',
        currency: 'EUR',
        status: 'past_due',
        renewal_date: null,
      });
      account.latest.industry = 'Media';
      await route.fulfill({ response, json: account });
    });
    await page.route(at('/api/v2/portfolio/summary'), async (route) => {
      const response = await route.fetch();
      const summary = (await response.json()) as Schemas['PortfolioSummary'];
      await route.fulfill({ response, json: { ...summary, eligible_accounts: 77 } });
    });
    await page.route(at(`${W}/tasks/${proposed?.task_id ?? ''}`), async (route) => {
      const response = await route.fetch();
      const detail = (await response.json()) as Schemas['TaskDetail'];
      detail.task.due_date = day(-2);
      detail.next_statuses = ['cancelled'];
      await route.fulfill({ response, json: detail });
    });
    await visit(page, proposed);
    const main = page.locator('main');
    for (const said of [
      '€1,234.50',
      'Past due',
      'No renewal date',
      '77 paying accounts',
      ' · Media',
      `Was due ${shortDay(-2)}, 2 days ago`,
    ]) {
      await expect(main).toContainText(said);
    }
    await expect(step(page).getByRole('button')).toHaveText(['Cancel task']);
  });

  test('the tries are the API’s too: their number, the last one and the next day', async ({
    page,
  }) => {
    const { in_progress: task } = await examples(page);
    const at = `${W}/tasks/${task?.task_id ?? ''}`;
    await page.route(
      (url) => url.pathname === at,
      async (route) => {
        const response = await route.fetch();
        const detail = (await response.json()) as Schemas['TaskDetail'];
        detail.task.next_call_on = day(-3);
        detail.tries = { count: 7, last: { on: day(-4), result: 'call_back' } };
        await route.fulfill({ response, json: detail });
      },
    );
    await visit(page, task);
    await expect(step(page)).toContainText(
      `7 tries so far. Last: Asked to call back, ${shortDay(-4)}. Next call: ${shortDay(-3)}.`,
    );
    await expect(page.locator('main')).toContainText(
      `The call was due ${shortDay(-3)}, 3 days ago`,
    );
  });

  test('the next call is the API’s: its day, its person and what was said', async ({ page }) => {
    const { completed: task } = await examples(page);
    const { assignees } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
    const at = `${W}/tasks/${task?.task_id ?? ''}`;
    const other = '00000000-0000-4000-8000-000000000001';
    let change: (detail: Schemas['TaskDetail']) => void = (detail) => {
      detail.followed_by = {
        task_id: other,
        status: 'approved',
        on: day(54),
        assignee_id: assignees[1]?.member_id ?? null,
      };
    };
    await page.route(
      (url) => url.pathname === at,
      async (route) => {
        const response = await route.fetch();
        const detail = (await response.json()) as Schemas['TaskDetail'];
        change(detail);
        await route.fulfill({ response, json: detail });
      },
    );
    await visit(page, task);
    const next = step(page).getByRole('link', {
      name: `Next call: ${shortDay(54)} · Demo CSM 2`,
    });
    await expect(next).toHaveAttribute('href', `${TASK}?id=${other}`);
    change = (detail) => {
      detail.task.status = 'approved';
      detail.task.completed = null;
      detail.task.due_date = day(54);
      detail.task.follows = detail.task.task_id;
      detail.tries = { count: 0, last: null };
      detail.last_contact = { on: day(-26), result: 'talked', said: 'plans_to_leave' };
    };
    await page.reload();
    await expect(page.locator('main')).toContainText(`Next call ${shortDay(54)}`);
    await expect(
      page.getByRole('link', { name: `Last time, ${shortDay(-26)}: We talked · Plans to leave` }),
    ).toBeVisible();
  });

  test('changing the language keeps the task, the reason typed so far and the place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    const { proposed } = await examples(page);
    await visit(page, proposed);
    await act(page, 'Dismiss');
    await words(page).fill('Called on Monday');
    const address = page.url();
    for (const [lang, title] of [
      ['az', 'Bu tapşırıq niyə lazım deyil?'],
      ['ru', 'Почему эта задача не нужна?'],
    ] as const) {
      await chooseLanguage(page, lang);
      await expect(step(page).getByRole('heading')).toHaveText(title);
      await expect(words(page)).toHaveValue('Called on Monday');
      expect(page.url()).toBe(address);
    }
  });

  test('changing the language keeps the answer, the note, the day and the place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    const { in_progress: task } = await examples(page);
    const day = plus(await today(page), 9);
    await visit(page, task);
    await act(page, 'No answer');
    await words(page).fill('Called on Monday');
    await step(page).locator('input[type="date"]').fill(day);
    // As far down as the selector, at the page's top, can still be seen and pressed.
    await page.evaluate(() => window.scrollTo(0, 10));
    for (const [lang, answer] of [
      ['az', 'Cavab vermədi'],
      ['ru', 'Не ответили'],
    ] as const) {
      await chooseLanguage(page, lang);
      await expect(step(page).getByRole('button', { name: answer })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(words(page)).toHaveValue('Called on Monday');
      await expect(step(page).locator('input[type="date"]')).toHaveValue(day);
      expect(await page.evaluate(() => window.scrollY)).toBe(10);
    }
  });

  for (const lang of LANGS) {
    test(`the call form wears the look in every state, in ${lang}`, async ({ page }) => {
      test.setTimeout(90_000);
      const untranslated: string[] = [];
      page.on('console', (message) => {
        if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
      });
      await rememberLanguage(page, lang);
      const { in_progress: task } = await examples(page);
      const day = await today(page);
      for (const add of [1, 2]) {
        await record(page, task, { result: 'no_answer', next_call_on: plus(day, add) });
      }
      const answer = (n: number) =>
        step(page).getByRole('group').first().getByRole('button').nth(n);
      const save = () => press(step(page).locator('button[type="submit"]'));
      const look = async (state: string) => {
        for (const width of [1440, 1000, 768, 375, 320] as const) {
          await page.setViewportSize({ width, height: 900 });
          const where = `${state}, ${lang}, ${String(width)} px`;
          await wearsTheLook(page, where);
          expect.soft(await sidewaysInside(page), where).toEqual([]);
        }
        if (lang === 'ru') expect(await latinWords(page), state).toEqual([]);
        if (lang === 'az') expect(await englishInAzerbaijani(page), state).toEqual([]);
      };
      await visit(page, task);
      await look('two tries');
      await press(answer(2));
      await look('no answer, with the offered day');
      await step(page).locator('input[type="date"]').fill('');
      await save();
      await expect(step(page).getByRole('alert')).toBeVisible();
      await look('no answer, without a day');
      await press(answer(0));
      await save();
      await expect(step(page).getByRole('alert')).toBeVisible();
      await look('a talk, without what was said');
      await step(page).getByRole('group').nth(1).getByRole('button').nth(2).click();
      await expect(step(page).locator('select')).toBeVisible();
      await look('a talk, with its next call');
      await save();
      await expect(said(page)).toBeFocused();
      await expect(step(page).locator('a[href*="/v2/actions/task"]').first()).toBeVisible();
      await look('completed by a talk');
      // Two ways on, and never both to the call just planned.
      const ways = await step(page)
        .locator('a[href*="/v2/actions/task"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      expect(new Set(ways).size).toBe(ways.length);
      const next = step(page).locator('a[href*="/v2/actions/task"]').first();
      await expect(next).toBeVisible();
      await next.click();
      await expect(
        page.locator('section[aria-labelledby="prepare-title"] a').first(),
      ).toBeVisible();
      await expect(history(page).last()).toBeVisible();
      await look('the next call of a talk');
      expect(untranslated).toEqual([]);
    });

    test(`the page wears the look in every state, in ${lang}`, async ({ page }) => {
      test.setTimeout(90_000);
      const untranslated: string[] = [];
      page.on('console', (message) => {
        if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
      });
      await rememberLanguage(page, lang);
      const tasks = await examples(page);
      for (const status of ['proposed', 'in_progress', 'completed', 'dismissed']) {
        await visit(page, tasks[status]);
        for (const width of [1440, 1000, 768, 375, 320] as const) {
          await page.setViewportSize({ width, height: 900 });
          const where = `${status}, ${lang}, ${String(width)} px`;
          await wearsTheLook(page, where);
          expect.soft(await sidewaysInside(page), where).toEqual([]);
        }
        if (lang === 'ru') expect(await latinWords(page), status).toEqual([]);
        if (lang === 'az') expect(await englishInAzerbaijani(page), status).toEqual([]);
      }
      expect(untranslated).toEqual([]);
    });
  }

  test('the sizes are the design’s, on a wide window and on a phone', async ({ page }) => {
    const { proposed } = await examples(page);
    await visit(page, proposed);
    const drawn = (selector: string, property: string) =>
      page
        .locator(selector)
        .first()
        .evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);
    const facts = 'section[aria-labelledby="prepare-title"] dd';
    for (const [width, title, figure, heading] of [
      [1440, '32px', '20px', '20px'],
      [375, '20px', '16px', '16px'],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      expect(await drawn('h1', 'font-size')).toBe(title);
      expect(await drawn(facts, 'font-size')).toBe(figure);
      expect(await drawn('#step-title', 'font-size')).toBe(heading);
      const button = step(page).getByRole('button', { name: 'Approve' });
      expect(await button.evaluate((node) => getComputedStyle(node).fontSize)).toBe('16px');
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(48);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await step(page).boundingBox())?.width).toBe(372);
  });
});
