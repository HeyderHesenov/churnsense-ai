/**
 * Every page of V2.5 (release 1), with each of its own reads late in turn: what stands on
 * the page already never moves when the answer comes (late.ts finds the reads by itself).
 * A new page is added to PAGES; a new read of a page needs nothing.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, ONE_FILE, taskRows } from './demoDay';
import { expect, settled, test } from './fixtures';
import { rememberLanguage } from './languages';
import { lateAnswers } from './late';
import { ask, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');
// Every test has its own visitor, and most of its time is waiting.
test.describe.configure({ mode: 'parallel' });

const task = async (page: Page, status = 'in_progress') => {
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=${status}`);
  return `/v2/actions/task?id=${rows[0]?.task_id ?? ''}`;
};
const account = async (page: Page, by = 'level=attention') => {
  const { rows } = await ask<Schemas['AccountPage']>(page, `/api/v2/accounts?page_size=1&${by}`);
  return `/v2/account?id=${rows[0]?.account_id ?? ''}`;
};

interface Part {
  address: string | ((page: Page) => Promise<string>);
  /** What brings the part to check, once the page stands. */
  then?: (page: Page) => Promise<void>;
  /** English when not said: a word is longer in another language, and so is its room. */
  lang?: 'az' | 'ru';
}
const PAGES: Record<string, Part> = {
  About: { address: '/v2/about' },
  'Data Hub': { address: '/v2/data-hub' },
  Portfolio: { address: '/v2/portfolio' },
  Accounts: { address: '/v2/accounts' },
  'Accounts, a call to plan': {
    address: '/v2/accounts',
    then: (page) =>
      page
        .getByRole('button', { name: /^Plan a call with/ })
        .first()
        .click(),
  },
  Account: { address: account },
  'Account, a call to plan': {
    address: account,
    then: (page) => page.getByRole('button', { name: 'Plan a call' }).click(),
  },
  'Account, no rule fired': { address: (page) => account(page, 'level=no_signals') },
  'Account, canceled': { address: (page) => account(page, 'status=canceled') },
  ...(HISTORY && {
    'Account, its table shown': {
      address: '/v2/account?id=SYN-10180',
      then: (page) => page.getByRole('button', { name: 'Show the table' }).click(),
    },
    'Account, no usage data': { address: '/v2/account?id=SYN-10070' },
    'Account, on a trial': { address: '/v2/account?id=SYN-10225' },
    'Data Hub, one file': { address: ONE_FILE },
    Cohorts: { address: '/v2/cohorts' },
    'Cohorts, the lifetime': { address: '/v2/cohorts?tab=lifetime' },
    'Cohorts, the revenue': { address: '/v2/cohorts?tab=revenue' },
  }),
  Actions: { address: '/v2/actions' },
  'Actions, in az': { address: '/v2/actions', lang: 'az' },
  'Actions, in ru': { address: '/v2/actions', lang: 'ru' },
  'Actions, one currency by amount': {
    address: '/v2/actions?currency=USD&sort=mrr&finished=shown',
  },
  'Actions, last 7 days': { address: '/v2/actions?tab=week' },
  Task: { address: (page) => task(page) },
  'Task, a finished one and the next': { address: (page) => task(page, 'completed') },
  Measure: { address: '/v2/measure' },
  'Measure, the experiments': { address: '/v2/measure?tab=experiments' },
  'Measure, the outcomes': { address: '/v2/measure?tab=outcomes' },
  'Measure, the unknown outcomes': {
    address: '/v2/measure?tab=experiments',
    then: (page) => page.getByRole('button', { name: 'Record the unknown outcomes' }).click(),
  },
  'Measure, a new experiment': {
    address: '/v2/measure?tab=experiments',
    then: (page) => page.getByRole('button', { name: 'Declare a new experiment' }).click(),
  },
  'Measure, a new experiment in ru': {
    address: '/v2/measure?tab=experiments',
    then: (page) => page.locator('[aria-controls="declare-new"]').click(),
    lang: 'ru',
  },
};

for (const [name, { address, then, lang }] of Object.entries(PAGES)) {
  for (const width of [1440, 375] as const) {
    test(`nothing moves when an answer is late: ${name}, ${String(width)} px`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      if (lang) await rememberLanguage(page, lang);
      await page.goto('/v2/actions');
      await expect(taskRows(page.getByRole('table')).first()).toBeVisible();
      await settled(page);
      const to = typeof address === 'string' ? address : await address(page);
      for (const { read, moved, nowhere } of await lateAnswers(page, to, then)) {
        expect.soft(nowhere, `what points nowhere while ${read} is awaited`).toEqual([]);
        expect.soft(moved, `what moved when ${read} came late`).toEqual([]);
      }
    });
  }
}
