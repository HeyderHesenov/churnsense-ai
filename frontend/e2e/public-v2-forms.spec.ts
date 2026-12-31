/**
 * What a person has begun to write (V2.5, release 1): it waits in its own form while the tab
 * is open, and nowhere else; the browser asks before the tab is closed; and a long field says
 * when its limit is near, without moving anything.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { taskRows } from './demoDay';
import { expect, press, settled, test } from './fixtures';
import { act, ask, step, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const TASK = '/v2/actions/task';
const PHONE = { width: 375, height: 812 };
const NOTE = 'Asked about the price of twelve seats';

test.skip(!OPEN, 'release 1 is closed in this build');

/** Open tasks in one status; those nobody has called about yet, unless ``called`` ones will do. */
async function tasks(page: Page, status: string, called = false): Promise<string[]> {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(taskRows(page.getByRole('table')).first()).toBeVisible();
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=25`);
  return rows
    .filter((task) => task.status === status && (called || task.last_contact === null))
    .map((task) => task.task_id);
}

const words = (page: Page) => step(page).locator('textarea');

async function visit(page: Page, id: string): Promise<void> {
  await page.goto(`${TASK}?id=${id}`);
  await settled(page);
  await expect(step(page)).toBeVisible();
}

/** Leave for another page of the app, by its menu, and come back. */
async function awayAndBack(page: Page): Promise<void> {
  const here = page.url();
  await page.getByRole('link', { name: 'Portfolio', exact: true }).first().click();
  await expect(page).not.toHaveURL(here);
  await settled(page);
  await page.goBack();
  await expect(page).toHaveURL(here);
  await settled(page);
}

/** What the browser asks when the tab is closed or read again, or nothing. */
async function onReload(page: Page): Promise<string | null> {
  let asked: string | null = null;
  page.once('dialog', (dialog) => {
    asked = dialog.type();
    void dialog.accept();
  });
  await page.reload();
  page.removeAllListeners('dialog');
  return asked;
}

/** From now on the page notes what it writes into the browser's storage, of either kind. */
const watchStorage = (page: Page) =>
  page.addInitScript(() => {
    const written: string[] = [];
    Object.assign(window, { written });
    Object.defineProperty(Storage.prototype, 'setItem', {
      value(this: Storage, name: string, value: string) {
        written.push(`${name}=${value}`);
        this[name] = value;
      },
    });
  });

/** The address, the history entry, and all that the page wrote into the browser's storage. */
const kept = (page: Page) =>
  page.evaluate(() =>
    JSON.stringify([window.location.href, window.history.state, Reflect.get(window, 'written')]),
  );

test('the note of a call waits for its reader, in that task alone, and goes once saved', async ({
  page,
}) => {
  await watchStorage(page);
  const [first = ''] = await tasks(page, 'in_progress');
  const [other = ''] = await tasks(page, 'proposed');
  await visit(page, first);
  await act(page, 'We talked');
  await act(page, 'Not sure yet');
  await words(page).fill(NOTE);
  await awayAndBack(page);
  await expect(words(page)).toHaveValue(NOTE);
  await expect(step(page).getByRole('button', { name: 'Not sure yet' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await kept(page)).not.toContain('twelve');

  // Another task's form, opened in the same tab without a reload, is empty.
  await page.getByRole('link', { name: 'Actions', exact: true }).first().click();
  await settled(page);
  await page.locator(`a[href="${TASK}?id=${other}"]`).first().click();
  await settled(page);
  await act(page, 'Dismiss');
  await expect(words(page)).toHaveValue('');
  await words(page).fill('Not needed after all');
  await page.goBack();
  await settled(page);
  await page.locator(`a[href="${TASK}?id=${first}"]`).first().click();
  await settled(page);
  await expect(words(page)).toHaveValue(NOTE);

  await act(page, 'Save and plan the next call');
  await expect(step(page).locator('h2 + [role="status"]')).toHaveText('Moved to Completed.');
  // What the save changed is read again; a reader leaves later than this test could.
  await settled(page);
  // The other one is still unsaved, and given up it is gone.
  await page.getByRole('link', { name: 'Actions', exact: true }).first().click();
  await settled(page);
  await page.locator(`a[href="${TASK}?id=${other}"]`).first().click();
  await settled(page);
  await expect(words(page)).toHaveValue('Not needed after all');
  await act(page, 'Keep the task');
  await act(page, 'Dismiss');
  await expect(words(page)).toHaveValue('');
  expect(await onReload(page)).toBeNull();
});

test('two tasks never share their words, in the form of a call or of a reason', async ({
  page,
}) => {
  for (const [status, answer] of [
    ['in_progress', 'No answer'],
    ['proposed', 'Dismiss'],
  ] as const) {
    const [first = '', second = ''] = await tasks(page, status, true);
    expect(second, `two tasks are ${status}`).not.toBe('');
    // From one to the other by the app's own links: a reload would forget everything.
    const open = async (id: string) => {
      await page.getByRole('link', { name: 'Actions', exact: true }).first().click();
      await settled(page);
      await page.locator(`a[href="${TASK}?id=${id}"]`).first().click();
      await settled(page);
    };
    for (const id of [first, second]) {
      await open(id);
      await act(page, answer);
      await expect(words(page)).toHaveValue('');
      await words(page).fill(`Words of ${id}`);
    }
    for (const id of [first, second]) {
      await open(id);
      await expect(words(page)).toHaveValue(`Words of ${id}`);
    }
    // What is written would make the browser ask before the next address is opened.
    page.once('dialog', (dialog) => void dialog.accept());
  }
  await page.goto('/v2/actions');
});

test('the browser asks before a reload, only while something is written @engines', async ({
  page,
}) => {
  const [id = ''] = await tasks(page, 'in_progress');
  await visit(page, id);
  await act(page, 'No answer');
  expect(await onReload(page)).toBeNull();
  await settled(page);
  await act(page, 'No answer');
  await words(page).click();
  await words(page).pressSequentially('Rang twice');
  expect(await onReload(page)).toBe('beforeunload');
  await settled(page);
  // Read again, the tab has forgotten it: it was in its memory alone.
  await expect(words(page)).toHaveCount(0);
  expect(await onReload(page)).toBeNull();
});

test('a call whose answer was lost is written once, also when its page was left meanwhile', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
  guard.allowFailedRequest(/\/api\/v2\//);
  const [id = ''] = await tasks(page, 'in_progress');
  await visit(page, id);
  const events = page.locator('ol[aria-labelledby="history-title"] > li');
  const before = await events.count();
  await act(page, 'No answer');
  await words(page).fill(NOTE);
  // The call is written, and its answer never arrives.
  const calls = (url: URL) => url.pathname.endsWith(`/tasks/${id}/calls`);
  await page.route(calls, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await act(page, 'Save this try');
  await expect(step(page).getByRole('alert')).toBeVisible();
  await page.unroute(calls);
  await awayAndBack(page);
  await expect(events).toHaveCount(before + 1);
  await expect(words(page)).toHaveValue(NOTE);
  await act(page, 'Save this try');
  await expect(step(page).locator('h2 + [role="status"]')).toBeVisible();
  await expect(words(page)).toHaveCount(0);
  await settled(page);
  await expect(events).toHaveCount(before + 1);
});

test('a visitor who starts again finds no words of the workspace before', async ({ page }) => {
  const [id = ''] = await tasks(page, 'in_progress');
  await visit(page, id);
  await act(page, 'No answer');
  await words(page).fill(NOTE);
  await page.evaluate(() => {
    const tabs = new BroadcastChannel('churnsense:workspace');
    tabs.postMessage('ended');
    tabs.close();
  });
  await expect(words(page)).toHaveCount(0);
  await settled(page);
  await act(page, 'No answer');
  await expect(words(page)).toHaveValue('');
});

test('a plan, a declaration and an outcome stand open again as they were left', async ({
  page,
}) => {
  await tasks(page, 'proposed');
  await page.goto('/v2/accounts');
  await settled(page);
  const plans = page.getByRole('button', { name: /^Plan a call with/ });
  await press(plans.nth(1));
  const plan = page.getByRole('group', { name: /^Plan a call with/ });
  const title = await plan.locator('.sr').first().textContent();
  await plan.getByLabel('Assignee', { exact: true }).selectOption({ index: 1 });
  const who = await plan.getByLabel('Assignee', { exact: true }).inputValue();
  await awayAndBack(page);
  await expect(plan.locator('.sr').first()).toHaveText(title ?? '');
  await expect(plan.getByLabel('Assignee', { exact: true })).toHaveValue(who);
  await press(plan.getByRole('button', { name: 'Cancel' }));
  await awayAndBack(page);
  await expect(plan).toHaveCount(0);

  for (const [tab, open, label, typed] of [
    ['experiments', 'Declare a new experiment', 'Hypothesis', 'A call helps'],
    ['outcomes', 'Record an outcome', 'Account ID', 'DEMO-ACC-000007'],
  ] as const) {
    await page.goto(`/v2/measure?tab=${tab}`);
    await settled(page);
    await press(page.getByRole('button', { name: open, exact: true }));
    // By its role: a label around a field also holds what the field opened with.
    const field = page.getByRole('textbox', { name: label, exact: true });
    await field.fill(typed);
    await awayAndBack(page);
    await expect(field).toHaveValue(typed);
    await press(page.getByRole('button', { name: 'Close the form', exact: true }));
    await awayAndBack(page);
    await expect(page.getByRole('button', { name: open, exact: true })).toBeVisible();
    await expect(field).toHaveCount(0);
  }
  expect(await onReload(page)).toBeNull();
});

test('the reason of a correction waits in the form of its own record', async ({ page }) => {
  await watchStorage(page);
  await page.goto('/v2/measure?tab=outcomes');
  await settled(page);
  const forms = page.getByRole('form', { name: /^Correct/ });
  const reason = forms.getByRole('textbox', { name: 'Reason (required)' });
  const open = page
    .getByRole('table', { name: 'Recorded outcomes' })
    .getByRole('button', { name: /^Correct: / });
  for (const n of [0, 1]) {
    await press(open.nth(n));
    await expect(reason).toHaveValue('');
    await reason.fill(`${NOTE}, record ${String(n)}`);
  }
  await awayAndBack(page);
  await expect(forms).toHaveCount(1);
  await expect(reason).toHaveValue(`${NOTE}, record 0`);
  await press(open.nth(1));
  await expect(reason).toHaveValue(`${NOTE}, record 1`);
  expect(await kept(page)).not.toContain('twelve');
  // Given up, both are gone, and so is the browser's question.
  await press(forms.getByRole('button', { name: 'Cancel' }));
  await press(open.nth(0));
  await press(forms.getByRole('button', { name: 'Cancel' }));
  await awayAndBack(page);
  await expect(forms).toHaveCount(0);
  expect(await onReload(page)).toBeNull();
});

for (const size of [{ width: 1440, height: 900 }, PHONE]) {
  test(`the characters left are told near the limit and move nothing, ${String(size.width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const [id = ''] = await tasks(page, 'in_progress');
    await visit(page, id);
    await act(page, 'No answer');
    await words(page).fill('x'.repeat(399));
    const left = step(page).getByText(/characters? left$/);
    await expect(left).toHaveCount(0);
    const places = () =>
      step(page).evaluate((card) =>
        Array.from(card.querySelectorAll('textarea, input, button, h2'), (e) => {
          const { x, y, width, height } = e.getBoundingClientRect();
          return [x, y + window.scrollY, width, height];
        }),
      );
    const before = await places();
    await words(page).pressSequentially('x');
    await expect(left).toHaveText('100 characters left');
    const heard = step(page).getByText('The text is close to its limit of 500 characters.');
    await expect(heard).toBeAttached();
    expect(await places()).toEqual(before);
    await words(page).fill('x'.repeat(499));
    // The field takes no more than its limit.
    await words(page).press('End');
    await words(page).pressSequentially('yz');
    await expect(left).toHaveText('0 characters left');
    await expect(step(page).getByText('The text has reached its limit')).toBeAttached();
    expect((await words(page).inputValue()).length).toBe(500);
    expect(await places()).toEqual(before);
  });
}
