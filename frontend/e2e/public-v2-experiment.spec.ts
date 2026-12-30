/**
 * What an experiment can say on Measure (V2.5, release 1), in the public demo: the scenario's
 * pilot with its real answers. Its ranges, the unknown outcomes recorded one by one without
 * the arm until one rate is left, the first record still readable, and what a new design
 * could show. The figures are those the design was accepted with, on the scenario's date.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, press, refuse, settled, test } from './fixtures';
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
import { ask, count, recordApi, tabKey, W, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

const trials = (page: Page) => page.getByRole('region', { name: 'Your experiments' });
const rate = (page: Page, arm: string) =>
  trials(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: arm }) })
    .getByRole('cell')
    .last()
    // Its column's name stands in the cell too, for a phone.
    .locator(':scope > :last-child');
const opener = (page: Page) => page.getByRole('button', { name: 'Record the unknown outcomes' });
const list = (page: Page) => page.getByRole('list', { name: 'Accounts without a known outcome' });
const version = async (page: Page) => {
  const { experiments } = await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`);
  const { experiment_id: id, version: n } = experiments[0]?.definition ?? {};
  return `${W}/experiments/${String(id)}/versions/${String(n)}`;
};
const analysis = async (page: Page) =>
  ask<Schemas['ExperimentAnalysis']>(page, `${await version(page)}/analysis?as_of=2026-10-31`);
const NO_OVERLAP = /The two ranges do not overlap: the 5 accounts without a known outcome cannot/;

async function visit(page: Page, address = '/v2/measure?tab=experiments'): Promise<void> {
  await page.goto(address);
  await settled(page);
  await expect(rate(page, 'Control')).toBeVisible();
}

/** Two steps: the answer beside the account, then its MRR if it stayed, and Save. */
async function record(page: Page, account: string, mrr: string | null): Promise<void> {
  const row = list(page).getByRole('listitem').filter({ hasText: account });
  await press(row.getByRole('button', { name: mrr === null ? /^Churned/ : /^Retained/ }));
  if (mrr !== null) await row.getByRole('textbox', { name: /MRR/ }).fill(mrr);
  await press(row.getByRole('button', { name: /^Save as/ }));
  await expect(row).toHaveCount(0);
}

/** The arms' figures, which stand only while the list is closed: closed, read, opened again. */
async function rates(page: Page, control: string, treatment: string): Promise<void> {
  for (const arm of ['Control', 'Treatment']) await expect(rate(page, arm)).toHaveText('hidden');
  await press(page.getByRole('button', { name: 'Close the list' }));
  await expect(rate(page, 'Control')).toHaveText(control);
  await expect(rate(page, 'Treatment')).toHaveText(treatment);
  await press(opener(page));
}

test('the pilot narrows, account by account, to one rate for each arm', async ({ page }) => {
  await visit(page);
  await expect(rate(page, 'Control')).toHaveText('73.6% to 78.9%');
  await expect(rate(page, 'Treatment')).toHaveText('88.0% to 95.2%');
  await expect(trials(page).getByText(NO_OVERLAP)).toContainText('Chance still can.');
  await press(opener(page));
  await expect(list(page).getByRole('listitem')).toHaveCount(5);

  await record(page, 'DEMO-ACC-000011', '4615.21');
  await expect(page.getByText(/^Recorded for .*#11: retained\./)).toBeFocused();
  await rates(page, '76.3% to 78.9%', '88.0% to 95.2%');
  await record(page, 'DEMO-ACC-000012', '200');
  await rates(page, '76.3% to 78.9%', '90.4% to 95.2%');
  await record(page, 'DEMO-ACC-000070', null);
  await rates(page, '76.3% to 78.9%', '90.4% to 92.8%');
  await record(page, 'DEMO-ACC-000090', null);
  // Nothing is unknown in one arm now: every account still listed is of the other.
  await rates(page, '76.3%', '90.4% to 92.8%');
  await record(page, 'DEMO-ACC-000092', null);
  await expect(rate(page, 'Control')).toHaveText('76.3%');
  await expect(rate(page, 'Treatment')).toHaveText('90.4%');
  await expect(trials(page).getByText(/two ranges/)).toHaveCount(0);
  await expect(page.getByText('No account without a known outcome is left.')).toBeVisible();
  await expect(opener(page)).toHaveCount(0);

  // The page, the analysis, the measures and the list of outcomes say the same of October.
  const { control, treatment } = await analysis(page);
  expect([control.itt_retention_rate.percent, treatment.itt_retention_rate.percent]).toEqual([
    '76.3',
    '90.4',
  ]);
  const measures = await ask<Schemas['RetentionMetrics']>(
    page,
    `${W}/retention-metrics?window_start=2026-10-01&window_end=2026-10-31&as_of=2026-10-31`,
  );
  expect(measures.logo_retention).toMatchObject({ numerator: 367, denominator: 410 });
  await page.getByRole('tab', { name: 'Retention' }).click();
  const share = `${String(measures.logo_retention.percent)}% of the 410`;
  await expect(page.getByText(`${share} customers with a known outcome stayed.`)).toBeVisible();
  await expect(page.getByText(`${share} with a known outcome`)).toBeVisible();
  // The first record is read below its correction; an account never recorded has only one.
  await page.getByRole('tab', { name: 'Outcomes' }).click();
  const facts = page.getByRole('table', { name: 'Recorded outcomes' });
  const row = facts.getByRole('row').filter({ hasText: 'DEMO-ACC-000012' });
  await expect(row).toContainText('Retained');
  await expect(row).toContainText('$200.00');
  const history = row.locator('xpath=following-sibling::*[1]').getByRole('listitem');
  await expect(history.first()).toContainText(
    /^Oct 31, 2026.*First record: Unknown \(Synthetic demo\)$/,
  );
  await expect(history.nth(1)).toContainText('Unknown → Retained, $200.00');
  const first = facts.getByRole('row').filter({ hasText: 'DEMO-ACC-000011' });
  await expect(first).toContainText('Manual import');
  await expect(first.locator('xpath=following-sibling::*[1]')).not.toContainText('First record');
});

test('what the list is answered with does not tell the arm', async ({ page }) => {
  const bodies: string[] = [];
  page.on('response', async (response) => {
    if (response.url().includes('/accounts-without-outcome')) bodies.push(await response.text());
  });
  await visit(page);
  await press(opener(page));
  await expect(list(page).getByRole('listitem')).toHaveCount(5);
  await record(page, 'DEMO-ACC-000011', null);
  await record(page, 'DEMO-ACC-000012', null);
  await settled(page);
  expect(bodies.length).toBeGreaterThanOrEqual(3);
  for (const body of bodies) {
    expect(body).not.toMatch(/arm|control|treatment|unknown|missing|outcome_id|assign/i);
  }
  expect(await list(page).innerText()).not.toMatch(/control|treatment|unknown|missing/i);
});

test('an outcome whose answer is lost is written once', async ({ page, guard }) => {
  await visit(page);
  await press(opener(page));
  guard.allowConsole(/ERR_FAILED/, /^\/api\/v2\//);
  guard.allowFailedRequest(/\/accounts-without-outcome$/);
  let left = 1;
  await page.route(/\/accounts-without-outcome$/, async (route) => {
    if (route.request().method() === 'POST' && left > 0) {
      left -= 1;
      expect((await route.fetch()).status()).toBe(201); // the server has written it
      await route.abort('failed');
    } else await route.fallback();
  });
  const row = list(page).getByRole('listitem').filter({ hasText: 'DEMO-ACC-000012' });
  await press(row.getByRole('button', { name: /^Churned/ }));
  await press(row.getByRole('button', { name: 'Save as churned' }));
  await expect(page.getByText(/^The outcome of .*#12 is recorded\./)).toBeFocused();
  await expect(list(page).getByRole('listitem')).toHaveCount(4);
  await rates(page, '73.6% to 78.9%', '88.0% to 92.8%');
  const { treatment } = await analysis(page);
  expect([treatment.churned, treatment.unknown]).toEqual([3, 2]);
});

test('the keyboard is enough, and focus is never lost', async ({ page }) => {
  await visit(page);
  await opener(page).focus();
  await page.keyboard.press('Enter');
  await expect(list(page).getByRole('listitem')).toHaveCount(5);
  await tabKey(page);
  await expect(list(page).getByRole('button').first()).toBeFocused();
  await page.keyboard.press('Enter');
  const field = list(page).getByRole('textbox', { name: /MRR/ });
  await expect(field).toBeFocused();
  await page.keyboard.press('Enter'); // nothing written yet: said, and nothing sent
  await expect(page.getByText('Write an amount above zero, with a point: 1250.50.')).toBeVisible();
  await expect(field).toBeFocused();
  await page.keyboard.type('4000');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^Recorded for .*#11: retained\./)).toBeFocused();
  await rates(page, '76.3% to 78.9%', '88.0% to 95.2%');
});

test('an older version is read with its ranges, and offers nothing to record', async ({ page }) => {
  await visit(page);
  const path = await version(page);
  const { experiments } = await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`);
  const found = experiments[0]?.definition;
  if (!found) throw new Error('no experiment');
  const { experiment_id: id, version: base, created, ...design } = found;
  expect(created.at).toBeTruthy();
  await ask(page, `${W}/experiments/${id}/versions`, {
    ...design,
    base_version: base,
    enrollment_start: '2026-10-31',
    enrollment_end: '2026-11-06',
  });
  await visit(page, `/v2/measure?version=${String(base)}`);
  await expect(rate(page, 'Control')).toHaveText('73.6% to 78.9%');
  await expect(
    page.getByText('Read only. A newer version was declared, so this one changes no more.'),
  ).toBeVisible();
  await expect(opener(page)).toHaveCount(0);
  expect(path).toContain(id);
});

test('a new design says which difference would probably not show', async ({ page }) => {
  await visit(page);
  const said = page.getByText(/will probably not show/).locator('xpath=ancestor-or-self::p');
  /** What the page's own request is answered with, once ``change`` has made it ask. */
  const answered = async (query: string, change: () => Promise<unknown>) => {
    const answer = page.waitForResponse((r) => r.url().endsWith(`/smallest-difference?${query}`));
    await change();
    return (await (await answer).json()) as Schemas['SmallestDifference'];
  };
  const told = async (answer: Schemas['SmallestDifference']) => {
    expect(answer.smallest_points).not.toBeNull();
    await expect(said).toContainText(
      `A difference under about ${String(answer.smallest_points)} points will probably not show.`,
    );
    await expect(said).toContainText(`${String(answer.accounts)} in all`);
  };
  await told(
    await answered('enrollment_start=2026-10-31&outcome_window_days=30&control_percent=50', () =>
      page.getByText('Declare a new experiment').click(),
    ),
  );
  await expect(said).toContainText('9.8% of customers left. That window is Oct 1, 2026');
  await told(
    await answered('enrollment_start=2026-11-01&outcome_window_days=30&control_percent=50', () =>
      page.getByLabel('Enrollment starts', { exact: true }).last().fill('2026-11-01'),
    ),
  );
  await told(
    await answered('enrollment_start=2026-11-01&outcome_window_days=30&control_percent=30', () =>
      page.getByLabel('Control share', { exact: true }).last().selectOption('30'),
    ),
  );
  const none = await answered(
    'enrollment_start=2026-11-01&outcome_window_days=90&control_percent=30',
    () => page.getByLabel('Outcome window, days', { exact: true }).last().fill('90'),
  );
  expect([none.expected, none.smallest_points]).toEqual([null, null]);
  await expect(said).toHaveCount(0); // no window of that length has ended: nothing is said
});

for (const width of [1440, 375] as const) {
  test(`a late answer moves nothing under a hand, ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await visit(page);
    const sent = recordApi(page);
    await late(page, /\/(smallest-difference|accounts-without-outcome)\?/);
    const top = (place: Locator) =>
      place.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));

    await press(opener(page));
    const close = page.getByRole('button', { name: 'Close the list' });
    await expect(page.getByText('Loading the accounts…')).toBeAttached();
    const [button, said] = [await top(close), page.getByText(/^5 accounts without/)];
    const words = await top(said);
    await expect(list(page).getByRole('listitem')).toHaveCount(5);
    expect([await top(close), await top(said)]).toEqual([button, words]);

    await page.getByText('Declare a new experiment').click();
    await expect(page.getByText('Working out what this design can show…')).toBeAttached();
    const name = page.getByLabel('Name', { exact: true }).last();
    const field = await top(name);
    await expect(page.getByText(/will probably not show/)).toBeVisible();
    expect(await top(name)).toBe(field);
    for (const read of [/\/smallest-difference$/, /\/accounts-without-outcome$/]) {
      expect(count(sent, 'GET', read)).toBe(1);
    }
  });
}

for (const state of ['full', 'empty', 'refused'] as const) {
  test(`the button names what is on the page while its list is late, then ${state}`, async ({
    page,
    guard,
  }) => {
    await visit(page);
    const url = (at: URL) => at.pathname.endsWith('/accounts-without-outcome');
    if (state === 'refused') {
      guard.allowConsole(/status of 404/, /\/accounts-without-outcome$/);
      await refuse(page, url, 404, { error: 'not_found', detail: 'gone' });
    }
    if (state === 'empty') {
      await page.route(url, (route) => route.fulfill({ json: { rows: [], total: 0 } }));
    }
    // As late as the check of the wait needs, however slow the computer is.
    let answer: () => void = () => undefined;
    const checked = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route(url, async (route) => {
      await checked;
      await route.fallback();
    });
    const wrong = async () =>
      (
        await new AxeBuilder({ page }).withRules('aria-valid-attr-value').analyze()
      ).violations.flatMap(({ nodes }) => nodes.map(({ html }) => html));

    await press(opener(page));
    await expect(page.getByText('Loading the accounts…')).toBeAttached();
    expect(await wrong(), 'while it is awaited').toEqual([]);
    answer();
    if (state === 'full') await expect(list(page).getByRole('listitem')).toHaveCount(5);
    else if (state === 'empty') {
      await expect(page.getByText('No account without a known outcome is left.')).toBeVisible();
    } else await expect(trials(page).getByRole('button', { name: 'Try again' })).toBeVisible();
    expect(await wrong(), state).toEqual([]);
  });
}

test('a language chosen meanwhile keeps the list, the account and what was typed', async ({
  page,
}) => {
  await visit(page);
  await press(opener(page));
  await list(page)
    .getByRole('button', { name: /^Retained/ })
    .nth(2)
    .click();
  await list(page).getByRole('textbox', { name: /MRR/ }).fill('77.70');
  await chooseLanguage(page, 'az');
  const field = page
    .getByRole('list', { name: 'Nəticəsi bilinməyən hesablar' })
    .getByRole('textbox', { name: /MRR/ });
  await expect(field).toHaveValue('77.70');
  await expect(page.getByText(/^İki aralıq üst-üstə düşmür/)).toBeVisible();
});

for (const lang of LANGS) {
  test(`what an experiment can say wears the look and reads in ${lang}`, async ({ page }) => {
    test.setTimeout(90_000);
    const untranslated: string[] = [];
    page.on('console', (message) => {
      if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
    });
    await rememberLanguage(page, lang);
    await page.goto('/v2/measure?tab=experiments');
    await settled(page);
    const names = {
      en: ['Record the unknown outcomes', 'Accounts without a known outcome'],
      az: ['Bilinməyən nəticələri qeyd et', 'Nəticəsi bilinməyən hesablar'],
      ru: ['Записать неизвестные исходы', 'Аккаунты без известного исхода'],
    }[lang];
    const shown = page.getByRole('list', { name: names[1] });
    for (const state of ['ranges', 'list', 'form', 'declare'] as const) {
      if (state === 'list') await page.getByRole('button', { name: names[0] }).click();
      if (state === 'form') await shown.getByRole('button').first().click();
      if (state === 'declare') {
        await page.locator('[aria-controls="declare-new"]').click();
        await expect(page.locator('#declare-new p strong').first()).toBeVisible();
      }
      for (const width of [1440, 768, 375, 320] as const) {
        await page.setViewportSize({ width, height: 900 });
        const where = `${state}, ${lang}, ${String(width)} px`;
        await wearsTheLook(page, where);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
      }
      // At 320 px still: the names of the stages stand whole, each word on one line.
      const broken = await page.locator('main ol[aria-label] > li').evaluateAll((stages) =>
        stages.flatMap((stage) => {
          const node = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT).nextNode();
          return [...(node?.textContent ?? '').matchAll(/\S+/g)].flatMap(({ index, 0: word }) => {
            const range = document.createRange();
            if (!node) return [];
            range.setStart(node, index);
            range.setEnd(node, index + word.length);
            return range.getClientRects().length > 1 ? [word] : [];
          });
        }),
      );
      expect.soft(broken, `${state}, ${lang}`).toEqual([]);
      if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
      if (lang === 'az') expect(await englishInAzerbaijani(page)).toEqual([]);
    }
    expect(untranslated).toEqual([]);
  });
}
