/**
 * Actions in the order of work (V2.5, release 1), in the public demo: whoever opens the
 * page sees what is due first. The tasks are proposed through the visitor's own session, as
 * an account's page proposes them, and the date moves only as the page moves it.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, press, settled, test } from './fixtures';
import {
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

const rows = (page: Page) =>
  page.getByRole('table', { name: 'Retention tasks' }).locator('tbody tr');
/** The counts of each status: only a person's act changes them, never the date. */
const statuses = (page: Page) =>
  page
    .getByRole('group', { name: 'Filter by status' })
    .getByRole('button', { name: /^(?!Overdue|Agreed)/ })
    .allInnerTexts();

async function move(page: Page, days: number): Promise<void> {
  await page.getByLabel('Move the date forward', { exact: true }).selectOption(String(days));
  await press(page.getByRole('button', { name: 'Move forward' }));
}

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

  await move(page, 1);
  await expect(rows(page).nth(0)).toContainText('1 day overdue');
  await expect(rows(page).nth(0)).toContainText(yesterday);
  await expect(rows(page).nth(1)).toContainText(today);
  await expect(rows(page).nth(1)).not.toContainText('overdue');
  const later = rows(page).filter({ hasText: nextWeek });
  await expect(later).toHaveCount(1);
  await expect(later).not.toContainText('overdue');

  // A week on, the first is a week later still, and nothing changed its status.
  await move(page, 7);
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
  await expect(finished.locator('tbody tr')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Hide finished tasks' })).toBeFocused();

  const person = 'Demo CSM 1 (fictional)';
  await page.getByLabel('Assignee', { exact: true }).selectOption({ label: person });
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: person })).toHaveCount(3);
  await expect(finished.locator('tbody tr')).toHaveCount(2);
  await page.reload();
  await settled(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(finished.locator('tbody tr')).toHaveCount(2);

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
    await expect(statuses).toHaveCount(3); // the order and the two statuses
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
  await expect(page.locator('main table tbody tr')).toHaveCount(11); // the page has its session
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
  await expect(first.nth(0)).toContainText('No answer, Oct 30, 2026');
  await expect(first.nth(0)).toContainText('Nov 2, 2026');
  await expect(first.nth(1)).toContainText('Asked to call back, Oct 29, 2026');
  await expect(first.nth(1)).toContainText('Nov 5, 2026');
  await expect(page.getByRole('button', { name: /^Agreed calls/ })).toContainText('1');
  const { rows: found } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?to_continue=true`);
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
        first.last_contact = { on: '2026-10-07', result: 'talked', said: 'plans_to_leave' };
        first.next_call_on = '2026-10-08';
      }
      await route.fulfill({ response, json: list });
    },
  );
  await page.reload();
  await settled(page);
  const first = page.getByRole('list', { name: 'Continue these first' }).getByRole('listitem');
  await expect(first).toHaveCount(2);
  await expect(first.first()).toContainText(task.account_id);
  await expect(first.first()).toContainText('We talked · Plans to leave, Oct 7, 2026');
  await expect(first.first()).toContainText('Oct 8, 2026, overdue');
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
