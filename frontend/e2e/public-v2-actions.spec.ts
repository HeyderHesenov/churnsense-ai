/**
 * Actions in the order of work (V2.5, release 1), in the public demo: whoever opens the
 * page sees what is due first. The tasks are proposed through the visitor's own session, as
 * an account's page proposes them, and the date moves only as the page moves it.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import { chooseLanguage, LANGS, latinWords, overflow, rememberLanguage } from './languages';
import { propose } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const rows = (page: Page) =>
  page.getByRole('table', { name: 'Retention tasks' }).locator('tbody tr');
const chips = (page: Page) => page.getByRole('group', { name: 'Filter by status' });

async function move(page: Page, days: number): Promise<void> {
  await page.getByLabel('Move the date forward').selectOption(String(days));
  await page.getByRole('button', { name: 'Move forward' }).click();
}

test('tasks due yesterday, today and next week stand in that order, and the first says it is overdue', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(rows(page)).toHaveCount(3); // the page has its session
  // Proposed in another order than they are due; a day later they are due yesterday, today, next week.
  const [nextWeek = '', yesterday = '', today = ''] = await propose(page, [8, 0, 1]);
  await page.reload();
  await settled(page);
  await expect(rows(page).first()).toContainText(yesterday);
  await expect(page.locator('main')).not.toContainText('overdue');
  const before = await chips(page).innerText();

  await move(page, 1);
  await expect(rows(page).nth(0)).toContainText('1 day overdue');
  await expect(rows(page).nth(0)).toContainText(yesterday);
  await expect(rows(page).nth(1)).toContainText(today);
  await expect(rows(page).nth(1)).not.toContainText('overdue');
  await expect(rows(page).nth(2)).toContainText(nextWeek);
  await expect(rows(page).nth(2)).not.toContainText('overdue');

  // A week on, the first is a week later still, and nothing changed its status.
  await move(page, 7);
  await expect(rows(page).nth(0)).toContainText('8 days overdue');
  await expect(rows(page).nth(1)).toContainText('7 days overdue');
  await expect(rows(page).nth(2)).not.toContainText('overdue');
  expect(await chips(page).innerText()).toBe(before);
});

test('one person’s tasks, the finished on demand and the newest first keep to the address', async ({
  page,
}) => {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(page.getByText('Finished tasks come last.')).toBeVisible();
  await expect(rows(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Show finished tasks (3)' }).press('Enter');
  const finished = page.getByRole('table', { name: 'Finished tasks' });
  await expect(finished.locator('tbody tr')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Hide finished tasks' })).toBeFocused();

  const person = 'Demo CSM 1 (fictional)';
  await page.getByLabel('Assignee').selectOption({ label: person });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText(person);
  await expect(finished.locator('tbody tr')).toHaveCount(1);
  await page.reload();
  await settled(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(finished.locator('tbody tr')).toHaveCount(1);

  await page.getByLabel('Assignee').selectOption({ label: 'Everyone' });
  await page.getByRole('button', { name: 'Newest first' }).click();
  await expect(rows(page)).toHaveCount(6);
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
