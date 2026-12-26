/**
 * Every page of V2.5 (release 1), with each of its own reads late in turn: what stands on
 * the page already never moves when the answer comes (late.ts finds the reads by itself).
 * A new page is added to PAGES; a new read of a page needs nothing. What moved before this
 * test was written, on a page a later step rebuilds, is listed by its read: it leaves the list
 * when it stands still, and a read that is not listed may move nothing.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import { lateAnswers } from './late';
import { ask, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');
// Every test has its own visitor, and most of its time is waiting.
test.describe.configure({ mode: 'parallel' });

const task = async (page: Page) => {
  const { rows } = await ask<Schemas['TaskPage']>(page, `${W}/tasks?status=in_progress`);
  return `/v2/actions/task?id=${rows[0]?.task_id ?? ''}`;
};
const account = async (page: Page) => {
  const { rows } = await ask<Schemas['AccountPage']>(page, '/api/v2/accounts?page_size=1');
  return `/v2/account?id=${rows[0]?.account_id ?? ''}`;
};

interface Part {
  address: string | ((page: Page) => Promise<string>);
  /** What brings the part to check, once the page stands. */
  then?: (page: Page) => Promise<void>;
  /** The reads that still move something, and the step of the design that rebuilds that part. */
  moves?: { reads: RegExp; at?: readonly number[]; step: number };
}
/** The foot of today's sidebar follows the page's height, at 1440 px: it goes with step 8. */
const FOOT =
  /^(span "Public demo"|p "Generated data, with no sign-in|a "About this demo"|p "Rules, not a model)/;
const PAGES: Record<string, Part> = {
  About: { address: '/v2/about' },
  'Data Hub': { address: '/v2/data-hub' },
  Portfolio: { address: '/v2/portfolio' },
  Accounts: { address: '/v2/accounts', moves: { reads: /./, step: 10 } },
  // The top bar of a phone says the account's name once it is known.
  Account: { address: account, moves: { reads: /./, at: [375], step: 8 } },
  Actions: { address: '/v2/actions' },
  'Actions, last 7 days': { address: '/v2/actions?tab=week' },
  // The same bar, with the task's account.
  Task: { address: task, moves: { reads: /\/(accounts\/[^/]+|status|tasks\/[^/]+)$/, step: 8 } },
  Measure: {
    address: '/v2/measure',
    moves: {
      reads: /\/(experiments|analysis\?.*|outcome-windows|outcomes\?.*|retention-metrics\?.*)$/,
      step: 11,
    },
  },
  'Measure, the unknown outcomes': {
    address: '/v2/measure',
    then: (page) => page.getByRole('button', { name: 'Record the unknown outcomes' }).click(),
  },
  'Measure, a new experiment': {
    address: '/v2/measure',
    then: (page) => page.getByText('Declare a new experiment').click(),
  },
};

for (const [name, { address, then, moves }] of Object.entries(PAGES)) {
  for (const width of [1440, 375] as const) {
    test(`nothing moves when an answer is late: ${name}, ${String(width)} px`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/v2/actions');
      await expect(page.locator('main table tbody tr').first()).toBeVisible();
      await settled(page);
      const to = typeof address === 'string' ? address : await address(page);
      for (const { read, moved, nowhere } of await lateAnswers(page, to, then)) {
        expect.soft(nowhere, `what points nowhere while ${read} is awaited`).toEqual([]);
        const found = moved.filter((what) => !FOOT.test(what));
        if (moves?.reads.test(read) && (moves.at ?? [width]).includes(width)) {
          const still = `${read} moves nothing now: take it out of the list (step ${String(moves.step)})`;
          expect.soft(found.length, still).toBeGreaterThan(0);
        } else expect.soft(found, `what moved when ${read} came late`).toEqual([]);
      }
    });
  }
}
