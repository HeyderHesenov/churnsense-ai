/**
 * The journeys of V2.5 (release 1) in the public demo, whole: what a manager does over days,
 * with the workspace's own date moved and never waited for. Journey F1: nobody is lost over
 * the weekend.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import { ask, plus, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

type Row = Schemas['AccountRow'];

const now = async (page: Page) =>
  (await ask<Schemas['WorkflowStatus']>(page, `${W}/status`)).clock.today;
const later = (page: Page, days: number) => ask(page, `${W}/clock/advance`, { days });
const step = (page: Page) => page.locator('section[aria-labelledby="step-title"]');
const press = (page: Page, name: string) => step(page).getByRole('button', { name }).click();
const day = (page: Page) => step(page).getByLabel(/^Next call/);
const said = (page: Page) => step(page).locator('h2 + [role="status"]');
/** "Nov 9, 2026", as the pages write a date. */
const written = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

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
  const { rows } = await ask<Schemas['AccountPage']>(page, '/api/v2/accounts?page_size=100');
  const found: Row[] = [];
  for (const row of rows.filter(wanted)) {
    if (found.length === count) break;
    const { applicable, tasks } = await ask<Schemas['AccountPlaybooks']>(
      page,
      `${W}/accounts/${row.account_id}/playbooks`,
    );
    if (applicable.length > 0 && tasks.length === 0) found.push(row);
  }
  expect(found, 'enough accounts for the journey').toHaveLength(count);
  return found;
}

/** The page's next read of ``task``; with ``saved``, the first one after a change of it. */
const readOf = (page: Page, task: string, { saved = false } = {}) => {
  let awaited = !saved;
  return page.waitForResponse((answer) => {
    if (answer.request().method() === 'POST') awaited = true;
    else return awaited && new URL(answer.url()).pathname === `${W}/tasks/${task}`;
    return false;
  });
};

async function work(page: Page, task: string): Promise<void> {
  await page.goto(`/v2/actions/task?id=${task}`);
  await settled(page);
  // The task is read again after the move. A person's next press comes long after that; this
  // one's would make the page cancel the read and send it anew.
  const read = readOf(page, task, { saved: true });
  await press(page, 'Start work');
  await (await read).finished();
  await expect(step(page).getByRole('heading')).toHaveText('How did the call go?');
}

test('F1. nobody is lost over the weekend', async ({ page, guard }) => {
  test.setTimeout(120_000);
  await page.goto('/v2/actions');
  await settled(page);
  await expect(page.locator('main table tbody tr').first()).toBeVisible();

  // 1. Three accounts with a planned call for one person, none renewing within three weeks;
  //    and a fourth whose renewal is near.
  await later(page, 5);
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
  await press(page, 'We talked');
  await press(page, 'Not sure yet');
  await expect(day(page)).toHaveValue(plus(thursday, 14)); // offered: in two weeks
  await day(page).fill(monday);
  await press(page, 'Save and plan the next call');
  await expect(said(page)).toHaveText('Moved to Completed.');
  const link = step(page).getByRole('link', { name: /^Next call: / });
  await expect(link).toContainText(written(monday));
  await expect(link).toContainText('Demo CSM 1');

  await work(page, taskB);
  await press(page, 'Asked to call back');
  await day(page).fill(monday);
  await press(page, 'Save this try');
  await expect(said(page)).toHaveText(`Saved. The task comes back on ${written(monday)}.`);

  await work(page, taskC);
  await press(page, 'No answer');
  await expect(day(page)).toHaveValue(plus(thursday, 1)); // Friday, the next working day
  await day(page).fill(monday);
  await press(page, 'Save this try');
  await expect(said(page)).toBeFocused();

  // 7, second part. D names a day after the renewal: told, saved, accepted.
  const renewal = d.renewal_date ?? '';
  await work(page, taskD);
  await press(page, 'Asked to call back');
  expect((await day(page).inputValue()) < renewal, 'the offered day is before it').toBe(true);
  await day(page).fill(plus(renewal, 1));
  await expect(
    step(page).getByText(`The renewal is on ${written(renewal)}, before this call.`),
  ).toBeVisible();
  await press(page, 'Save this try');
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
    first.getByRole('listitem').filter({ hasText: account.account_id });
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
  const before = readOf(page, taskA); // the page of the new task reads the talk's own as well
  await line(a).getByRole('link').click();
  await expect(step(page).getByRole('heading')).toHaveText('Approved, ready to call');
  await expect(page.locator('main')).toContainText(`Next call ${written(monday)}`);
  const history = page.locator('ol[aria-labelledby="history-title"] > li');
  await expect(history).toHaveCount(3);
  await expect(history.first()).toContainText('moved it from Proposed to Approved');
  await expect(history.nth(1)).toContainText('assigned it to Demo CSM 1');
  await expect(history.last()).toContainText('planned the next call');
  await (await before).finished();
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
  await expect(page.locator('main table tbody tr')).toHaveCount(counts.agreed);

  // 8. The evidence is older than 30 days: what was begun can be finished, and a talk can
  //    still have its next call; no other new task starts.
  await later(page, 40);
  await work(page, nextA);
  await press(page, 'We talked');
  await press(page, 'Plans to leave');
  await expect(day(page)).toHaveValue(/^\d{4}-\d\d-\d\d$/);
  await expect(step(page).getByLabel('Who calls', { exact: true })).toHaveValue(
    assignees[2]?.member_id ?? '',
  );
  await press(page, 'Save and plan the next call');
  await expect(step(page).getByRole('link', { name: /^Next call: / })).toContainText(
    'Demo account manager',
  );
  for (const task of [taskB, taskC]) {
    await page.goto(`/v2/actions/task?id=${task}`);
    await press(page, 'We talked');
    await press(page, 'Plans to stay');
    await press(page, 'Save and finish the task');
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
