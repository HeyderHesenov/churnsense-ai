/**
 * "Last 7 days" of Actions (V2.5, release 1), in the public demo: two weeks of work are read
 * apart, and every figure is held against the history of the tasks themselves, task by task
 * (test F2 of the design, without the group message).
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { nameOf } from '../src/v2/names';
import { day, shortDay, taskRows } from './demoDay';
import { expect, settled, test } from './fixtures';
import {
  chooseLanguage,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { late } from './late';
import { wearsTheLook } from './look';
import { ask, plus, tabKey, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

type Event = Schemas['TaskAuditEvent'];
const WEEK = '/v2/actions?tab=week';
const figure = (page: Page, words: RegExp) =>
  page.locator('dl > div').filter({ has: page.locator('dt', { hasText: words }) });
const number = (page: Page, words: RegExp) => figure(page, words).locator('dd');
const lines = (page: Page) => page.locator('ul[aria-labelledby="calls-title"] > li');
const title = (page: Page) => page.locator('#week-title');
const today = async (page: Page) =>
  (await ask<Schemas['WorkflowStatus']>(page, `${W}/status`)).clock.today;
const advance = (page: Page, days: number) => ask(page, `${W}/clock/advance`, { days });
const call = (page: Page, task: string, made: Schemas['RecordCallRequest']) =>
  ask<Schemas['TaskDetail']>(page, `${W}/tasks/${task}/calls`, made);

async function visit(page: Page, address = WEEK): Promise<void> {
  await page.goto(address);
  await settled(page);
  await expect(page.locator('#calls-title')).toBeVisible();
}

/** Every event of every task between two days, read from each task's own history. */
async function history(
  page: Page,
  first: string,
  last: string,
): Promise<(Event & { account: string })[]> {
  const { rows, total } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=100`);
  expect(rows).toHaveLength(total);
  const all: (Event & { account: string })[] = [];
  for (const task of rows) {
    const { events } = await ask<Schemas['TaskEventPage']>(
      page,
      `${W}/tasks/${task.task_id}/events?page_size=100`,
    );
    all.push(...events.map((event) => ({ ...event, account: nameOf(task.account_name ?? '') })));
  }
  return all.filter(({ occurred_at: at }) => first <= at.slice(0, 10) && at.slice(0, 10) <= last);
}

/** The week on the page says what the tasks' histories say of its 7 days. */
async function agreesWithTheTasks(page: Page, last: string): Promise<Event[]> {
  const calls = (await history(page, plus(last, -6), last)).filter(({ result }) => result);
  const talks = calls.filter(({ result }) => result === 'talked');
  await expect(number(page, /^customers? talked to$/)).toHaveText(
    String(new Set(talks.map(({ account }) => account)).size),
  );
  await expect(number(page, /^calls? without a talk$/)).toHaveText(
    String(calls.length - talks.length),
  );
  await expect(lines(page)).toHaveCount(calls.length);
  const newest = calls.toSorted((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  await expect(lines(page).locator('strong')).toHaveText(newest.map(({ account }) => account));
  for (const [said, words] of [
    ['plans_to_stay', 'Plans to stay'],
    ['not_sure', 'Not sure yet'],
    ['plans_to_leave', 'Plans to leave'],
  ] as const) {
    const n = calls.filter((event) => event.said === said).length;
    const told = page.locator('#calls-title + p');
    if (n > 0) await expect(told).toContainText(`${words}: ${String(n)}`);
    else await expect(told).not.toContainText(words);
  }
  return calls;
}

test('two weeks of work are read apart, and each agrees with the tasks’ own histories', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/v2/actions');
  await expect(taskRows(page.getByRole('table'))).toHaveCount(11); // the page has its session
  const start = await today(page);
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=25`);
  const [one, two] = rows.filter(({ status }) => status === 'in_progress');
  const third = rows.find(({ status }) => status === 'approved');
  if (!one || !two || !third) throw new Error('the scenario has too few tasks');

  // This week: an account called three times, and talked to twice in two tasks.
  await call(page, one.task_id, { result: 'no_answer', next_call_on: plus(start, 1) });
  await call(page, one.task_id, { result: 'talked', said: 'not_sure', note: 'After lunch' });
  const next = await ask<Schemas['TaskDetail']>(page, `${W}/tasks/${one.task_id}/next-call`, {
    due_date: plus(start, 3),
  });
  await call(page, next.task.task_id, { result: 'talked', said: 'plans_to_stay' });
  await visit(page);
  const before = await agreesWithTheTasks(page, start);
  expect(before.length).toBeGreaterThan(5); // with the scenario's own

  // A week on: other calls, on the first and on the last of the new 7 days.
  await advance(page, 1);
  await call(page, two.task_id, { result: 'call_back', next_call_on: plus(start, 3) });
  await advance(page, 6);
  const talk = await call(page, third.task_id, { result: 'talked', said: 'plans_to_leave' });
  const agreed = await ask<Schemas['TaskDetail']>(
    page,
    `${W}/tasks/${talk.task.task_id}/next-call`,
    { due_date: plus(start, 9), assignee_id: two.assignee_id },
  );
  await visit(page);
  await expect(title(page)).toContainText(`${shortDay(1)} to ${shortDay(7)}`);
  const now = await agreesWithTheTasks(page, plus(start, 7));
  expect(now).toHaveLength(2);
  await page.getByRole('button', { name: 'Earlier 7 days' }).click();
  await expect(title(page)).toContainText(`${shortDay(-6)} to ${shortDay(0)}`);
  expect(await agreesWithTheTasks(page, start)).toEqual(before);
  await expect(page.locator('dl dt')).toHaveCount(2); // what is agreed today is not said of then

  // What is agreed, and what of it is late: one press shows exactly these, with day and person.
  await page.getByRole('button', { name: 'Later 7 days' }).click();
  const counts = await ask<Schemas['TaskStatusCounts']>(page, `${W}/tasks/counts`);
  expect(counts.agreed_overdue).toBeGreaterThan(0);
  await expect(figure(page, /^agreed next calls/)).toHaveText(
    `agreed next calls, ${String(counts.agreed_overdue)} overdue${String(counts.agreed)}`,
  );
  await expect(figure(page, /^tasks still open/)).toHaveText(
    `tasks still open, ${String(counts.overdue)} overdue${String(counts.proposed + counts.approved + counts.in_progress)}`,
  );
  await page.getByRole('button', { name: 'Show the agreed calls' }).click();
  await expect(page.locator('#tasks-title')).toBeFocused();
  const listed = taskRows(page.getByRole('table', { name: 'Retention tasks' }));
  await expect(listed).toHaveCount(counts.agreed);
  const late = listed.filter({ hasText: two.account_id });
  await expect(late).toContainText(shortDay(3));
  await expect(late).toContainText('4 days overdue');
  const planned = listed.filter({ hasText: agreed.task.account_id });
  await expect(planned).toContainText(shortDay(9));
  const { assignees } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  const who = assignees.find((p) => p.member_id === two.assignee_id)?.display_name ?? 'nobody';
  await expect(planned).toContainText(who);
  await expect(listed.filter({ hasText: 'overdue' })).toHaveCount(counts.agreed_overdue);
});

test('the part and the week stay in the address: a reload, Back, and a task and back', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await expect(taskRows(page.getByRole('table'))).toHaveCount(11);
  await advance(page, 7);
  await page.reload();
  await settled(page);
  await page.getByRole('tab', { name: 'Last 7 days' }).click();
  await expect(page.locator('#calls-title')).toHaveText('Nothing was written down in these days');
  await page.getByRole('button', { name: 'Earlier 7 days' }).click();
  await expect(page).toHaveURL(`${WEEK}&back=1`);
  await expect(lines(page)).toHaveCount(5);
  await page.reload();
  await settled(page);
  await expect(title(page)).toContainText(`${shortDay(-6)} to ${shortDay(0)}`);
  await expect(lines(page)).toHaveCount(5);

  // To a task and back: the same week, where it was left.
  const last = lines(page).last().getByRole('link');
  await last.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => window.scrollY);
  expect(left).toBeGreaterThan(0);
  await last.click();
  await expect(page).toHaveURL(/\/v2\/actions\/task\?id=/);
  await settled(page);
  await page.goBack();
  await expect(page).toHaveURL(`${WEEK}&back=1`);
  await expect(lines(page)).toHaveCount(5);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(left);

  await page.goBack();
  await expect(page).toHaveURL(WEEK);
  await expect(title(page)).toContainText(`${shortDay(1)} to ${shortDay(7)}`);
  await page.goBack();
  await expect(page).toHaveURL('/v2/actions');
  await expect(page.getByRole('table', { name: 'Retention tasks' })).toBeVisible();
});

test('by the keyboard: from the tabs through the weeks to the list', async ({ page }) => {
  await page.goto('/v2/actions');
  await settled(page);
  await page.getByRole('tab', { name: 'Tasks' }).focus();
  await page.keyboard.press('ArrowRight');
  const tab = page.getByRole('tab', { name: 'Last 7 days' });
  await expect(tab).toBeFocused();
  await expect(lines(page)).toHaveCount(5);
  await tabKey(page); // the panel
  await tabKey(page);
  const earlier = page.getByRole('button', { name: 'Earlier 7 days' });
  await expect(earlier).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toContainText(`${shortDay(-13)} to ${shortDay(-7)}`);
  await expect(earlier).toBeFocused();
  await tabKey(page);
  await page.keyboard.press('Enter'); // later: the button goes, its week takes the focus
  await expect(title(page)).toContainText(`${shortDay(-6)} to ${shortDay(0)}`);
  await expect(title(page)).toBeFocused();
  await tabKey(page);
  await tabKey(page);
  await expect(page.getByRole('button', { name: 'Show the agreed calls' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#tasks-title')).toBeFocused();
  await expect(taskRows(page.getByRole('table', { name: 'Retention tasks' }))).toHaveCount(1);
});

test('the figures are the API’s: another answer, another page; each is asked for once', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  const seen: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(W)) seen.push(pathname.slice(W.length));
  });
  await page.route(
    (url) => url.pathname === `${W}/events`,
    async (route) => {
      const response = await route.fetch();
      const week = (await response.json()) as Schemas['PeriodEventPage'];
      week.calls.accounts_talked_to = 31;
      week.calls.by_result.no_answer = 40;
      week.calls.by_said.not_sure = 17;
      const [first] = week.rows;
      if (first) first.event.reason = 'Another note';
      await route.fulfill({ response, json: week });
    },
  );
  await page.route(
    (url) => url.pathname === `${W}/tasks/counts`,
    async (route) => {
      const response = await route.fetch();
      const counts = (await response.json()) as Schemas['TaskStatusCounts'];
      Object.assign(counts, { agreed: 23, agreed_overdue: 9 });
      await route.fulfill({ response, json: counts });
    },
  );
  // Late: nothing that is read already may move when it comes.
  await late(page, (url) => url.pathname === `${W}/tasks/counts`);
  await page.goto(WEEK);
  await expect(lines(page).first()).toContainText('Another note');
  await expect(number(page, /^customers talked to$/)).toHaveText('31');
  await expect(number(page, /^calls without a talk$/)).toHaveText('41');
  await expect(number(page, /^agreed next calls, 9 overdue$/)).toHaveText('23');
  await expect(page.locator('#calls-title + p')).toContainText('Not sure yet: 17');
  await settled(page);
  expect(seen.toSorted()).toEqual(['/events', '/status', '/tasks/counts']);
});

for (const answer of ['/tasks/counts', '/events']) {
  test(`nothing that stands on the page moves when ${answer} comes late`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await late(page, (url) => url.pathname === `${W}${answer}`);
    await page.goto(WEEK);
    for (const part of [
      page.getByRole('button', { name: 'Earlier 7 days' }),
      lines(page).first(),
    ]) {
      await expect(part).toBeVisible();
      const place = () => part.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const first = await place();
      await settled(page);
      await expect(page.getByRole('button', { name: 'Show the agreed calls' })).toBeVisible();
      await expect(lines(page)).toHaveCount(5);
      expect(await place()).toBe(first);
    }
  });
}

test('more calls than one page: the figures stay those of the whole week', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/v2/actions');
  await expect(taskRows(page.getByRole('table'))).toHaveCount(11);
  const day = await today(page);
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=in_progress`);
  const task = rows[0]?.task_id ?? '';
  for (let n = 0; n < 24; n += 1) {
    await call(page, task, { result: 'no_answer', next_call_on: plus(day, 5) });
  }
  await visit(page);
  await expect(lines(page)).toHaveCount(25);
  await expect(page.getByText('25 calls shown of 29')).toBeVisible();
  await expect(number(page, /^calls without a talk$/)).toHaveText('26');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(lines(page)).toHaveCount(4);
  await expect(page).toHaveURL(`${WEEK}&wpage=2`);
  await expect(number(page, /^calls without a talk$/)).toHaveText('26');
  await expect(number(page, /^customers talked to$/)).toHaveText('3');
});

test('changing the language keeps the part and the week', async ({ page }) => {
  await visit(page, `${WEEK}&back=1`);
  await chooseLanguage(page, 'az');
  await expect(page).toHaveURL(`${WEEK}&back=1`);
  await expect(page.getByRole('tab', { name: 'Son 7 gün' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const said = (iso: string) => {
    const [year = '', month = '', on = ''] = iso.split('-');
    const name = ({ '10': 'okt', '11': 'noy' } as Record<string, string>)[month] ?? month;
    return `${String(Number(on))} ${name} ${year}`;
  };
  await expect(title(page)).toContainText(`${said(day(-13))} – ${said(day(-7))}`);
});

for (const lang of LANGS) {
  test(`the last 7 days wear the look and read in ${lang}`, async ({ page }) => {
    test.setTimeout(90_000);
    const untranslated: string[] = [];
    page.on('console', (message) => {
      if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
    });
    await rememberLanguage(page, lang);
    await visit(page);
    for (const [state, back] of [
      ['calls', 0],
      ['nothing', 2],
      ['overdue', 0],
      ['earlier', 1],
    ] as const) {
      if (state === 'overdue') await advance(page, 7);
      await visit(page, back === 0 ? WEEK : `${WEEK}&back=${String(back)}`);
      for (const width of [1440, 768, 375, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${state}, ${lang}, ${String(width)} px`;
        await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
      }
      if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
      if (lang === 'az') expect(await englishInAzerbaijani(page)).toEqual([]);
    }
    expect(untranslated).toEqual([]);
  });
}
