/**
 * The journeys of V2.5 (release 1) in the public demo, whole: what a manager does over days,
 * with the workspace's own date moved and never waited for. Journey F1: nobody is lost over
 * the weekend. Journey F2, without its message part, which is of release 6: the head of the
 * team reads what was promised and what was done.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { nameOf } from '../src/v2/names';
import { taskRows, written } from './demoDay';
import { expect, settled, test } from './fixtures';
import { act, ask, plus, step, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

type Row = Schemas['AccountRow'];

const now = async (page: Page) =>
  (await ask<Schemas['WorkflowStatus']>(page, `${W}/status`)).clock.today;
const later = (page: Page, days: number) => ask(page, `${W}/clock/advance`, { days });
const day = (page: Page) => step(page).getByLabel(/^Next call/);
const said = (page: Page) => step(page).locator('h2 + [role="status"]');

/** An approved call for ``member`` on an account that has no open task; its task's id. */
async function plan(page: Page, account: Row, member: string): Promise<string> {
  const { applicable } = await ask<Schemas['AccountPlaybooks']>(
    page,
    `${W}/accounts/${account.account_id}/playbooks`,
  );
  const { task } = await ask<Schemas['TaskDetail']>(page, `${W}/tasks`, {
    account_id: account.account_id,
    playbook_id: applicable[0]?.playbook.playbook_id,
    assignee_id: member,
  });
  await ask(page, `${W}/tasks/${task.task_id}/transitions`, { to_status: 'approved' });
  return task.task_id;
}

/** Accounts a call can be planned for, that have none open. */
async function free(page: Page, wanted: (row: Row) => boolean, count: number): Promise<Row[]> {
  const found: Row[] = [];
  for (let [number, pages] = [1, 1]; number <= pages && found.length < count; number += 1) {
    const list = await ask<Schemas['AccountPage']>(
      page,
      `/api/v2/accounts?page_size=100&page=${String(number)}`,
    );
    pages = list.pages;
    for (const row of list.rows.filter(wanted)) {
      if (found.length === count) break;
      const { applicable, tasks } = await ask<Schemas['AccountPlaybooks']>(
        page,
        `${W}/accounts/${row.account_id}/playbooks`,
      );
      if (applicable.length > 0 && tasks.length === 0) found.push(row);
    }
  }
  expect(found, 'enough accounts for the journey').toHaveLength(count);
  return found;
}

async function work(page: Page, task: string): Promise<void> {
  await page.goto(`/v2/actions/task?id=${task}`);
  await settled(page);
  await act(page, 'Start work');
  await expect(step(page).getByRole('heading')).toHaveText('How did the call go?');
}

test('F1. nobody is lost over the weekend', { tag: '@engines' }, async ({ page, guard }) => {
  test.setTimeout(120_000);
  await page.goto('/v2/actions');
  await settled(page);
  await expect(taskRows(page.getByRole('table')).first()).toBeVisible();

  // 1. Three accounts with a planned call for one person, none renewing within three weeks;
  //    and a fourth whose renewal is near.
  const start = new Date(await now(page)).getUTCDay();
  await later(page, (4 - start + 7) % 7);
  const thursday = await now(page);
  expect(new Date(thursday).getUTCDay()).toBe(4);
  const monday = plus(thursday, 4);
  const { assignees } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  const person = assignees[0];
  const [a, b, c] = await free(
    page,
    ({ status, renewal_date: on }) =>
      status !== 'canceled' && (on === null || on < thursday || on > plus(thursday, 21)),
    3,
  );
  const [d] = await free(
    page,
    ({ status, renewal_date: on }) =>
      status !== 'canceled' && on !== null && on > plus(thursday, 4) && on < plus(thursday, 20),
    1,
  );
  if (!a || !b || !c || !d || !person) throw new Error('the demo has no such accounts');
  const [taskA, taskB, taskC, taskD] = [
    await plan(page, a, person.member_id),
    await plan(page, b, person.member_id),
    await plan(page, c, person.member_id),
    await plan(page, d, person.member_id),
  ];

  // 2. Thursday. A: not sure yet, again on Monday. B asked for Monday. C did not answer.
  await work(page, taskA);
  await act(page, 'We talked');
  await act(page, 'Not sure yet');
  await expect(day(page)).toHaveValue(plus(thursday, 14)); // offered: in two weeks
  await day(page).fill(monday);
  await act(page, 'Save and plan the next call');
  await expect(said(page)).toHaveText('Moved to Completed.');
  const link = step(page).getByRole('link', { name: /^Next call: / });
  await expect(link).toContainText(written(monday));
  await expect(link).toContainText('Demo CSM 1');

  await work(page, taskB);
  await act(page, 'Asked to call back');
  await day(page).fill(monday);
  await act(page, 'Save this try');
  await expect(said(page)).toHaveText(`Saved. The task comes back on ${written(monday)}.`);

  await work(page, taskC);
  await act(page, 'No answer');
  await expect(day(page)).toHaveValue(plus(thursday, 1)); // Friday, the next working day
  await day(page).fill(monday);
  await act(page, 'Save this try');
  await expect(said(page)).toBeFocused();

  // 7, second part. D names a day after the renewal: told, saved, accepted.
  const renewal = d.renewal_date ?? '';
  await work(page, taskD);
  await act(page, 'Asked to call back');
  expect((await day(page).inputValue()) < renewal, 'the offered day is before it').toBe(true);
  await day(page).fill(plus(renewal, 1));
  await expect(
    step(page).getByText(`The renewal is on ${written(renewal)}, before this call.`),
  ).toBeVisible();
  await act(page, 'Save this try');
  await expect(said(page)).toHaveText(
    `Saved. The task comes back on ${written(plus(renewal, 1))}.`,
  );
  const kept = await ask<Schemas['TaskDetail']>(page, `${W}/tasks/${taskD}`);
  expect(kept.task.next_call_on).toBe(plus(renewal, 1));

  // 3, 4. Monday: the page a manager works on, one click from the first one.
  await later(page, 4);
  expect(await now(page)).toBe(monday);
  await page.goto('/');
  await settled(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Actions' }).first().click();
  const first = page.getByRole('list', { name: 'Continue these first' });
  const line = (account: Row) =>
    first.getByRole('listitem').filter({ hasText: nameOf(account.account_name ?? '') });
  for (const account of [a, b, c]) {
    await expect(line(account)).toBeVisible();
    await expect(line(account)).toContainText('Today');
    await expect(line(account)).toContainText('Demo CSM 1');
  }

  // 5. What happened last time, and who gave the day.
  const on = written(thursday);
  await expect(line(a)).toContainText(`We talked · Not sure yet, ${on}`);
  await expect(line(b)).toContainText(`Asked to call back, ${on}`);
  await expect(line(c)).toContainText(`No answer, ${on}`);
  const row = (account: Row) =>
    page
      .getByRole('table', { name: 'Retention tasks' })
      .getByRole('row')
      .filter({ hasText: account.account_id });
  await expect(row(a)).toContainText('agreed with the customer');
  await expect(row(b)).toContainText('agreed with the customer');
  await expect(row(c)).toContainText('to try again');
  await expect(row(c)).not.toContainText('agreed');

  // 6. A is a new task that leads to Thursday's talk; B and C are the tasks of before.
  await expect(line(b).getByRole('link')).toHaveAttribute('href', `/v2/actions/task?id=${taskB}`);
  await expect(line(c).getByRole('link')).toHaveAttribute('href', `/v2/actions/task?id=${taskC}`);
  const address = (await line(a).getByRole('link').getAttribute('href')) ?? '';
  const nextA = new URL(address, page.url()).searchParams.get('id') ?? '';
  expect(nextA).not.toBe(taskA);
  await line(a).getByRole('link').click();
  await expect(step(page).getByRole('heading')).toHaveText('Approved, ready to call');
  await expect(page.locator('main')).toContainText(`Next call ${written(monday)}`);
  const history = page.locator('ol[aria-labelledby="history-title"] > li');
  await expect(history).toHaveCount(3);
  await expect(history.first()).toContainText('moved it from Proposed to Approved');
  await expect(history.nth(1)).toContainText('assigned it to Demo CSM 1');
  await expect(history.last()).toContainText('planned the next call');
  await page.getByRole('link', { name: `Last time, ${on}: We talked · Not sure yet` }).click();
  await expect(page).toHaveURL(`/v2/actions/task?id=${taskA}`);
  await expect(step(page)).toContainText('We talked · Not sure yet');

  // 7. One more day, and all three say they are overdue; the counts are of every page.
  await later(page, 1);
  await page.goto('/v2/actions');
  for (const account of [a, b, c]) {
    await expect(line(account)).toContainText(`${written(monday)}, overdue`);
    await expect(row(account)).toContainText('1 day overdue');
  }
  const counts = await ask<Schemas['TaskStatusCounts']>(page, `${W}/tasks/counts`);
  const filters = page.getByRole('group', { name: 'Filter by status' });
  await expect(filters.getByRole('button', { name: /^Agreed calls/ })).toContainText(
    String(counts.agreed),
  );
  await filters.getByRole('button', { name: /^Agreed calls/ }).click();
  await expect(row(a)).toBeVisible();
  await expect(row(c)).toHaveCount(0);
  await expect(taskRows(page.getByRole('table'))).toHaveCount(counts.agreed);

  // 8. The evidence is older than 30 days: what was begun can be finished, and a talk can
  //    still have its next call; no other new task starts.
  await later(page, 40);
  await work(page, nextA);
  await act(page, 'We talked');
  await act(page, 'Plans to leave');
  await expect(day(page)).toHaveValue(/^\d{4}-\d\d-\d\d$/);
  await expect(step(page).getByLabel('Who calls', { exact: true })).toHaveValue(
    assignees[2]?.member_id ?? '',
  );
  await act(page, 'Save and plan the next call');
  await expect(step(page).getByRole('link', { name: /^Next call: / })).toContainText(
    'Demo account manager',
  );
  for (const task of [taskB, taskC]) {
    await page.goto(`/v2/actions/task?id=${task}`);
    await act(page, 'We talked');
    await act(page, 'Plans to stay');
    await act(page, 'Save and finish the task');
    await expect(said(page)).toHaveText('Moved to Completed.');
  }
  const [other] = await free(page, ({ status }) => status !== 'canceled', 1);
  const { applicable } = await ask<Schemas['AccountPlaybooks']>(
    page,
    `${W}/accounts/${other?.account_id ?? ''}/playbooks`,
  );
  guard.allowConsole(/status of 422/, /\/api\/v2\/workflow\//);
  const refused = await page.evaluate(
    async ([address, body, root]) => {
      const headers = { 'content-type': 'application/json' };
      const made = await fetch(address, { method: 'POST', headers, body });
      if (!made.ok) return ((await made.json()) as { error: string }).error;
      const { task } = (await made.json()) as { task: { task_id: string } };
      const approve = JSON.stringify({ to_status: 'approved' });
      const path = `${root}/tasks/${task.task_id}/transitions`;
      const approved = await fetch(path, { method: 'POST', headers, body: approve });
      return ((await approved.json()) as { error?: string }).error ?? 'accepted';
    },
    [
      `${W}/tasks`,
      JSON.stringify({
        account_id: other?.account_id,
        playbook_id: applicable[0]?.playbook.playbook_id,
      }),
      W,
    ] as const,
  );
  expect(refused).toBe('stale_assessment');
});

test('F2. what did we promise: the head of the team, without the message', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/v2/actions');
  await settled(page);

  // 1. Two weeks of work: talks, tries, and an agreed call that is late.
  const first = await now(page);
  const { assignees } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  const people = new Map(assignees.map((p) => [p.member_id, p.display_name]));
  const [person] = assignees;
  const stays = ({ status, renewal_date: on }: Row) =>
    status !== 'canceled' && (on === null || on > plus(first, 30));
  const [a, b, c] = await free(page, stays, 3);
  if (!a || !b || !c || !person) throw new Error('the demo has no such accounts');
  const call = async (task: string, made: Schemas['RecordCallRequest']) =>
    (await ask<Schemas['TaskDetail']>(page, `${W}/tasks/${task}/calls`, made)).task;
  const begin = async (account: Row) => {
    const id = await plan(page, account, person.member_id);
    await ask(page, `${W}/tasks/${id}/transitions`, { to_status: 'in_progress' });
    return id;
  };
  const [taskA, taskB, taskC] = [await begin(a), await begin(b), await begin(c)];
  await call(taskA, { result: 'no_answer', next_call_on: plus(first, 1) });
  await call(taskB, { result: 'call_back', next_call_on: plus(first, 5) }); // late by then
  await later(page, 7);
  const second = await now(page);
  await call(taskA, { result: 'talked', said: 'not_sure' });
  const { task: next } = await ask<Schemas['TaskDetail']>(page, `${W}/tasks/${taskA}/next-call`, {
    due_date: plus(second, 6),
  });
  await call(taskC, { result: 'no_answer', next_call_on: plus(second, 2) });

  // 2. The head opens Actions.
  await page.goto('/v2/actions');
  await settled(page);

  // 3. Agreed and overdue are counts; one press shows exactly those tasks, with day and person.
  const { rows, total } = await ask<Schemas['TaskPage']>(
    page,
    `${W}/tasks?status=proposed&status=approved&status=in_progress&page_size=100`,
  );
  expect(rows, 'every open task is read').toHaveLength(total);
  const dayOf = (task: Schemas['TaskPage']['rows'][number]) => task.next_call_on ?? task.due_date;
  const promised = rows.filter((task) => task.agreed);
  const late = rows.filter((task) => (dayOf(task) ?? second) < second);
  expect(promised.map((task) => task.task_id)).toEqual(
    expect.arrayContaining([taskB, next.task_id]),
  );
  expect(promised.map((task) => task.task_id)).not.toContain(taskC); // a try is no promise
  expect(late.map((task) => task.task_id)).toContain(taskB);
  const filters = page.getByRole('group', { name: 'Filter by status' });
  const listed = taskRows(page.getByRole('table', { name: 'Retention tasks' }));
  for (const [name, wanted] of [
    [/^Agreed calls/, promised],
    [/^Overdue/, late],
  ] as const) {
    const filter = filters.getByRole('button', { name });
    await expect(filter).toContainText(String(wanted.length));
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(listed).toHaveCount(wanted.length);
    for (const task of wanted) {
      const row = listed.filter({ hasText: task.account_id });
      await expect(row).toContainText(written(dayOf(task) ?? ''));
      await expect(row).toContainText(people.get(task.assignee_id ?? '') ?? 'Nobody yet');
    }
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
  }

  // 4. This week and the week before are read apart, and each count is of that week's events.
  await page.getByRole('tab', { name: 'Last 7 days' }).click();
  const figure = (words: RegExp) =>
    page
      .locator('dl > div')
      .filter({ has: page.locator('dt', { hasText: words }) })
      .locator('dd');
  const events: Schemas['TaskAuditEvent'][] = [];
  const everybody = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=100`);
  expect(everybody.rows, 'every task is read').toHaveLength(everybody.total);
  const accounts = new Map(everybody.rows.map((task) => [task.task_id, task.account_id]));
  for (const id of accounts.keys()) {
    const path = `${W}/tasks/${id}/events?page_size=100`;
    events.push(...(await ask<Schemas['TaskEventPage']>(page, path)).events);
  }
  for (const last of [second, first]) {
    if (last === first) await page.getByRole('button', { name: 'Earlier 7 days' }).click();
    await expect(page.locator('#week-title')).toContainText(
      `${written(plus(last, -6))} to ${written(last)}`,
    );
    const calls = events.filter(({ result, occurred_at: at }) => {
      const on = at.slice(0, 10);
      return result && plus(last, -6) <= on && on <= last;
    });
    const talks = calls.filter(({ result }) => result === 'talked');
    expect(calls.length).toBeGreaterThan(1);
    await expect(figure(/^customers? talked to$/)).toHaveText(
      String(new Set(talks.map(({ task_id: id }) => accounts.get(id))).size),
    );
    await expect(figure(/^calls? without a talk$/)).toHaveText(String(calls.length - talks.length));
    await expect(page.locator('ul[aria-labelledby="calls-title"] > li')).toHaveCount(calls.length);

    // 6. What customers said is counted: never a rate, and an outcome only as what comes later.
    const told = await page.getByRole('tabpanel').innerText();
    expect(told).toContain('This is what customers said. Who really stayed is seen later.');
    expect(told.replace('See the outcomes in Measure', '')).not.toMatch(
      /%|percent|rate\b|outcome/i,
    );
  }
});
