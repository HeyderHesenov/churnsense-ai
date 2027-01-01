/**
 * Nothing moves under a hand on Actions and Measure (V2.5, release 1): while the answers of a
 * new day, part, window or version are awaited, what was pressed stays where it is in every
 * frame, nothing folds, and no figure of the day before stands under the new date. When the
 * answer is there, only a change of the part itself, of its height, may move what is below it.
 */
import type { Locator } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { day, demoDate, demoTime, shortDay, skipAhead } from './demoDay';
import { expect, PLACEHOLDER, press, settled, tabsEnded, test } from './fixtures';
import { rememberLanguage } from './languages';
import { late } from './late';
import { ask, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');
// Every test has its own visitor, and most of its time is waiting.
test.describe.configure({ mode: 'parallel' });

const WIDTHS = [1440, 768, 375, 320] as const;
const PARTS = {
  Retention: '/v2/measure?tab=retention',
  Experiments: '/v2/measure?tab=experiments',
  Outcomes: '/v2/measure?tab=outcomes',
  Tasks: '/v2/actions',
  'Last 7 days': '/v2/actions?tab=week',
};
const reads = (url: URL) => url.pathname.startsWith(`${W}/`);

interface Frame {
  left: number;
  top: number;
  /** The part's own words, the message of the wait aside. */
  text: string;
  height: number;
  scroll: number;
  /** The part, or a piece of it, gave its place to a placeholder. */
  folded: boolean;
}
type Watched = Window & { __frames?: Frame[]; __watching?: boolean };

/** Notes where ``control`` stands in every frame, until the returned function is called. */
async function watch(control: Locator): Promise<() => Promise<Frame[]>> {
  await control.evaluate((el, placeholder) => {
    const frames: Frame[] = [];
    const note = () => {
      const panel = document.querySelector<HTMLElement>('[role="tabpanel"]');
      const { left, top } = el.getBoundingClientRect();
      const words = panel?.cloneNode(true) as HTMLElement | undefined;
      words?.querySelectorAll('[role="status"]').forEach((said) => said.remove());
      frames.push({
        left,
        top,
        text: words?.textContent ?? '',
        height: panel?.getBoundingClientRect().height ?? 0,
        scroll: window.scrollY,
        folded: panel?.querySelector(placeholder) !== null,
      });
    };
    Object.assign(window, { __frames: frames, __watching: true });
    note();
    const next = () => {
      if (!(window as Watched).__watching) return;
      note();
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }, PLACEHOLDER);
  const page = control.page();
  return () =>
    page.evaluate(() => {
      (window as Watched).__watching = false;
      return (window as Watched).__frames ?? [];
    });
}

/** What moved, each kind of frame once: before the part said something new, and after. */
function jumps(frames: readonly Frame[]): string[] {
  const [first] = frames;
  if (!first) return ['no frame'];
  const found = new Set<string>();
  for (const { left, top, text, height, scroll, folded } of frames) {
    const [x, y] = [left - first.left, top - first.top];
    // What the part's own new height, and a page that is shorter for it, explain.
    const own = text === first.text ? 0 : height - first.height - (scroll - first.scroll);
    if (Math.abs(x) >= 1) found.add(`${String(Math.round(x))} px sideways`);
    if (Math.abs(y - own) >= 1)
      found.add(`${String(Math.round(y))} px down, the part ${String(Math.round(own))} px higher`);
    if (folded) found.add('a placeholder in its place');
  }
  return [...found];
}

for (const [part, address] of Object.entries(PARTS)) {
  test(`${part}: a new day moves nothing until it is answered`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(address);
    await settled(page);
    let days = 0;
    await late(page, reads);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const step = demoTime(page).getByRole('button', { name: '1 day', exact: true });
      await step.scrollIntoViewIfNeeded();
      const stop = await watch(step);
      await skipAhead(page, 1);
      days += 1;
      await expect(demoDate(page)).toContainText(shortDay(days));
      await settled(page);
      const frames = await stop();
      expect(frames.length, 'frames while the answers were on their way').toBeGreaterThan(20);
      expect.soft(jumps(frames), `${part}, ${String(width)} px`).toEqual([]);
    }
  });
}

for (const lang of ['az', 'ru'] as const) {
  test(`a new day moves nothing in ${lang}, where the words are longer`, async ({ page }) => {
    test.setTimeout(90_000);
    await rememberLanguage(page, lang);
    await page.goto(PARTS.Retention);
    await settled(page);
    await late(page, reads);
    // The month and the number of its digits change, from October over the weeks of November.
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const step = page.locator('main footer button[aria-disabled]').nth(1);
      await step.scrollIntoViewIfNeeded();
      const stop = await watch(step);
      const before = await page.locator('main footer [role="status"]').first().innerText();
      await press(step);
      await expect(page.locator('main footer [role="status"]').first()).not.toHaveText(before);
      await settled(page);
      expect.soft(jumps(await stop()), `${lang}, ${String(width)} px`).toEqual([]);
    }
  });
}

test('a figure always stands beside the day it is of', async ({ page }) => {
  const answer = page.waitForResponse(
    (r) => new URL(r.url()).pathname === `${W}/retention-metrics`,
  );
  await page.goto(PARTS.Retention);
  const { logo_retention: kept } = (await (await answer).json()) as Schemas['RetentionMetrics'];
  const first = kept.percent;
  await settled(page);
  // The new day's answer is another one here, and late.
  await page.route(
    (url) => url.pathname === `${W}/retention-metrics`,
    async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as Schemas['RetentionMetrics'];
      if (body.coverage.as_of !== day(0)) body.logo_retention.percent = '12.3';
      // eslint-disable-next-line no-restricted-syntax -- the answer's own lateness, never a test's wait
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.fulfill({ response, json: body });
    },
  );
  const step = demoTime(page).getByRole('button', { name: '7 days', exact: true });
  const stop = await watch(step);
  await skipAhead(page, 7);
  await expect(demoDate(page)).toContainText(shortDay(7));
  // The day has moved on, the figure has not: it says of which day it is, and that more comes.
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText(`As of ${shortDay(0)}`);
  await expect(panel.getByRole('status').filter({ hasText: 'Loading…' })).toBeVisible();
  await expect(panel).toContainText(`As of ${shortDay(7)}`);
  await expect(panel.getByText('Loading…')).toHaveCount(0);
  const pairs = (await stop()).map(({ text }) =>
    [/As of (\w+ \d+)/.exec(text)?.[1], /, ([\d.]+%) of the/.exec(text)?.[1]].join(': '),
  );
  expect([...new Set(pairs)]).toEqual([
    `${shortDay(0).slice(0, -6)}: ${String(first)}%`,
    `${shortDay(7).slice(0, -6)}: 12.3%`,
  ]);
});

test('another part, window or version leaves the place that is read where it is', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/v2/measure');
  await settled(page);
  // A second window and a second version, so that there is something to choose.
  await skipAhead(page, 1);
  await expect(demoDate(page)).toContainText(shortDay(1));
  const { rows } = await ask<Schemas['OutcomePage']>(page, `${W}/outcomes`);
  const known = rows[0];
  const [trial] = (await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`)).experiments;
  if (!known || !trial) throw new Error('the scenario has outcomes and an experiment');
  await ask(page, `${W}/outcomes`, {
    outcomes: [
      {
        account_id: known.account_id,
        window_start: day(-91),
        window_end: day(-61),
        observed_on: day(-61),
        status: 'retained',
        currency: known.currency,
        starting_mrr: '100.00',
        ending_mrr: '100.00',
      },
    ],
  });
  const { experiment_id: id, name, objective, hypothesis, arms } = trial.definition;
  await ask(page, `${W}/experiments/${id}/versions`, {
    base_version: 1,
    name,
    objective,
    hypothesis,
    arms,
    enrollment_start: day(1),
    enrollment_end: day(7),
    outcome_window_days: 30,
    primary_metric: 'logo_retention_rate',
    randomization_unit: 'account',
    analysis_principle: 'intention_to_treat',
  });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    // A part read for the first time has nothing to keep: only the place itself may not jump.
    await page.goto('/v2/measure');
    await settled(page);
    const undo = await late(page, reads);
    for (const next of ['Experiments', 'Outcomes', 'Retention'] as const) {
      const tab = page.getByRole('tab', { name: next });
      // At the top of the window, where a shorter part would pull the page down.
      await tab.evaluate((el) => {
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
      });
      const stop = await watch(tab);
      // Pressed where it stands: ``click()`` itself scrolls a tab at the window's edge in Firefox.
      await tabsEnded(page);
      const box = await tab.boundingBox();
      if (!box) throw new Error(`the tab ${next} is not on the page`);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await settled(page);
      const tops = new Set((await stop()).map(({ top }) => Math.round(top)));
      expect.soft([...tops], `${next}, ${String(width)} px`).toHaveLength(1);
    }
    const choose = async (address: string, label: string, value: string) => {
      await page.goto(address);
      await settled(page);
      const select = page.getByRole('combobox', { name: label });
      const stop = await watch(select);
      await select.selectOption(value);
      await settled(page);
      const frames = await stop();
      const tops = new Set(frames.map(({ top }) => Math.round(top)));
      expect.soft([...tops], `${label}, ${String(width)} px`).toHaveLength(1);
      expect
        .soft(
          frames.some(({ folded }) => folded),
          `${label} folds nothing`,
        )
        .toBe(false);
    };
    await choose(PARTS.Retention, 'Outcome window', `${day(-91)}_${day(-61)}`);
    await choose(`${PARTS.Experiments}&version=2`, 'Version', '1');
    await undo();
  }
});
