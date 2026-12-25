/**
 * A retention task's own page (V2.5, release 1) in the public demo, as a visitor uses it:
 * reached from the list, opened and reloaded by its address, worked on to the end, and left
 * for the list as it was. A build with the release closed has no such page, and opens a task
 * above the list as before.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import {
  chooseLanguage,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { wearsTheLook } from './look';
import { ask, propose, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const TASK = '/v2/actions/task';
const PHONE = { width: 375, height: 812 };

type Task = Schemas['RetentionTask'];

/** The demo's own task in each status; the page has its visitor's session afterwards. */
async function examples(page: Page): Promise<Record<string, Task>> {
  await page.goto('/v2/actions');
  await settled(page);
  await expect(page.locator('main table tbody tr').first()).toBeVisible();
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?page_size=25`);
  return Object.fromEntries(rows.map((task) => [task.status, task]));
}

const step = (page: Page) => page.locator('section[aria-labelledby="step-title"]');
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
});

test.describe('with release 1 open', () => {
  test.skip(!OPEN, 'release 1 is closed in this build');

  test('from the list to a completed task, by keyboard, kept across a reload', async ({ page }) => {
    const { proposed } = await examples(page);
    await page.getByRole('link', { name: proposed?.account_id ?? '' }).press('Enter');
    await expect(page).toHaveURL(`${TASK}?id=${proposed?.task_id ?? ''}`);
    await expect(history(page)).toHaveCount(2);
    await expect(step(page).getByRole('button', { name: 'Start work' })).toHaveCount(0);

    await step(page).getByRole('button', { name: 'Approve' }).press('Enter');
    await expect(step(page).getByRole('status')).toHaveText('Approved.');
    await expect(step(page).getByRole('status')).toBeFocused();
    await expect(step(page).getByRole('heading')).toHaveText('Approved, ready to call');
    await page.keyboard.press('Tab');
    await expect(step(page).getByRole('button', { name: 'Start work' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(step(page).getByRole('status')).toBeFocused();
    await step(page).getByRole('button', { name: 'Mark completed' }).press('Enter');
    await expect(step(page).getByRole('status')).toHaveText('Moved to Completed.');

    // The address alone brings the same task back, closed and with its whole history.
    const answer = await page.reload();
    expect(answer?.status()).toBe(200);
    await settled(page);
    await expect(history(page)).toHaveCount(5);
    await expect(history(page).first()).toContainText('from In progress to Completed');
    await expect(step(page)).toContainText('This task is closed. Its record no longer changes.');
    await expect(step(page).getByRole('button')).toHaveCount(0);
    await expect(page.locator('main').getByRole('combobox')).toHaveCount(0);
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
      Array.from({ length: 34 }, (_, i) => i + 1),
    );
    const address = '/v2/actions?sort=newest&status=proposed&page=2';
    await page.goto(address);
    await settled(page);
    const links = page.getByRole('table', { name: 'Retention tasks' }).getByRole('link');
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

  test('the account names its task’s page, whose way back is the account', async ({ page }) => {
    const { proposed } = await examples(page);
    await page.goto(`/v2/account?id=${proposed?.account_id ?? ''}`);
    await settled(page);
    await page.getByRole('button', { name: 'Show retention tasks' }).click();
    await page.getByRole('link', { name: 'Open task' }).first().click();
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
    await step(page).getByRole('button', { name: 'Dismiss' }).click();
    expect(await step(page).evaluate((node) => getComputedStyle(node).position)).toBe('static');
    await expect(step(page).getByRole('heading')).toBeFocused();
    await expect(step(page).getByRole('heading')).toBeInViewport();
    await wearsTheLook(page, 'a reason asked for, on a phone');

    // What takes focus above the waiting step is not hidden behind it (WCAG 2.4.11).
    await step(page).getByRole('button', { name: 'Keep the task' }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const account = page.getByRole('link', { name: 'Open the account page' });
    await account.focus();
    const link = await account.boundingBox();
    expect((link?.y ?? 0) + (link?.height ?? 0)).toBeLessThanOrEqual((await box()).top);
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
      account.dataset.accounts = 77;
      account.latest.industry = 'Media';
      await route.fulfill({ response, json: account });
    });
    await page.route(at(`${W}/tasks/${proposed?.task_id ?? ''}`), async (route) => {
      const response = await route.fetch();
      const detail = (await response.json()) as Schemas['TaskDetail'];
      detail.task.due_date = '2026-10-29';
      detail.next_statuses = ['cancelled'];
      await route.fulfill({ response, json: detail });
    });
    await visit(page, proposed);
    const main = page.locator('main');
    for (const said of [
      '€1,234.50',
      'Past due',
      'No renewal date',
      '77 generated accounts',
      ' · Media',
      'Was due Oct 29, 2026, 2 days ago',
    ]) {
      await expect(main).toContainText(said);
    }
    await expect(step(page).getByRole('button')).toHaveText(['Cancel task']);
  });

  test('changing the language keeps the task, the reason typed so far and the place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    const { proposed } = await examples(page);
    await visit(page, proposed);
    await step(page).getByRole('button', { name: 'Dismiss' }).click();
    await step(page).getByRole('textbox').fill('Called on Monday');
    const address = page.url();
    for (const [lang, title] of [
      ['az', 'Bu tapşırıq niyə lazım deyil?'],
      ['ru', 'Почему эта задача не нужна?'],
    ] as const) {
      await chooseLanguage(page, lang);
      await expect(step(page).getByRole('heading')).toHaveText(title);
      await expect(step(page).getByRole('textbox')).toHaveValue('Called on Monday');
      expect(page.url()).toBe(address);
    }
  });

  for (const lang of LANGS) {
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
