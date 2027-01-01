/**
 * What an experiment can say on Measure (V2.5, release 1), in the public demo: the scenario's
 * pilot with its real answers. Its ranges, the unknown outcomes recorded one by one without
 * the arm until one rate is left, the first record still readable, and what a new design
 * could show. What the page must say is counted here from the pilot's own accounts.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { day, HISTORY, shortDay } from './demoDay';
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
  ask<Schemas['ExperimentAnalysis']>(page, `${await version(page)}/analysis?as_of=${day(0)}`);

/** One arm of the pilot, counted account by account as a person records them. */
interface Arm {
  size: number;
  retained: number;
  left: number;
}
interface Pilot {
  control: Arm;
  treatment: Arm;
  armOf: Map<string, 'control' | 'treatment'>;
  /** The accounts nobody has recorded an outcome of, not even that it is unknown. */
  never: string[];
}
/** The exact share, cut and not rounded, with its zero: "76.3%". */
const share = (part: number, of: number) => {
  const tenths = Math.floor((part * 1000) / of);
  return `${String(Math.floor(tenths / 10))}.${String(tenths % 10)}%`;
};
/** What the page says of an arm: a range while an account of it is unknown, then one rate. */
const shown = ({ size, retained, left }: Arm) =>
  left === 0
    ? share(retained, size)
    : `${share(retained, size).slice(0, -1)}% to ${share(retained + left, size)}`;
const meet = ({ control, treatment }: Pilot) => {
  const [low, high] = [control, treatment].sort(
    (a, b) => a.retained / a.size - b.retained / b.size,
  ) as [Arm, Arm];
  return (low.retained + low.left) * high.size >= high.retained * low.size;
};
/** The pilot from its assignments and the outcomes of their accounts, not from its analysis. */
async function pilot(page: Page): Promise<Pilot> {
  const found: Pilot = {
    control: { size: 0, retained: 0, left: 0 },
    treatment: { size: 0, retained: 0, left: 0 },
    armOf: new Map(),
    never: [],
  };
  const { rows, total } = await ask<Schemas['AssignmentPage']>(
    page,
    `${await version(page)}/assignments?page_size=100`,
  );
  expect(rows).toHaveLength(total);
  const asked = await Promise.all(
    rows.map(({ account_id: id }) =>
      ask<Schemas['OutcomePage']>(page, `${W}/outcomes?account_id=${id}`),
    ),
  );
  for (const [n, { account_id: id, arm }] of rows.entries()) {
    const known = asked[n]?.rows ?? [];
    found.armOf.set(id, arm);
    found[arm].size += 1;
    if (known.length === 0) found.never.push(id);
    if (known[0]?.status === 'retained') found[arm].retained += 1;
    else if (known[0]?.status !== 'churned') found[arm].left += 1;
  }
  return found;
}
/** An outcome a person records: one unknown fewer, and one retained more if the account stayed. */
function told(of: Pilot, account: string, stayed: boolean): void {
  const arm = of[of.armOf.get(account) ?? 'control'];
  arm.left -= 1;
  if (stayed) arm.retained += 1;
}
/** The list holds so many accounts at once, and the next ones as these are answered. */
const inList = (left: number) => Math.min(left, 6);
const unknown = (of: Pilot) => of.control.left + of.treatment.left;
/** What the measures say of the scenario's one outcome window. */
async function lastWindow(page: Page) {
  const { rows } = await ask<Schemas['OutcomePage']>(page, `${W}/outcomes?page_size=1`);
  const { window_start: from = '', window_end: to = '' } = rows[0] ?? {};
  return ask<Schemas['RetentionMetrics']>(
    page,
    `${W}/retention-metrics?window_start=${from}&window_end=${to}&as_of=${day(0)}`,
  );
}
/** The page of the table of records an account is on, ten to a page. */
async function pageOf(page: Page, account: string | undefined): Promise<number> {
  for (let n = 1, before = 0; ; n += 1) {
    const { rows, pages } = await ask<Schemas['OutcomePage']>(
      page,
      `${W}/outcomes?page_size=100&page=${String(n)}`,
    );
    const at = rows.findIndex((row) => row.account_id === account);
    if (at >= 0) return Math.floor((before + at) / 10) + 1;
    expect(n, `${String(account)} is among the records`).toBeLessThan(pages);
    before += rows.length;
  }
}
/** "DEMO-ACC-000011" and "SYN-10002" as the page names them: "#11", "#10002". */
const numberOf = (account: string) => `#${String(Number(/\d+$/.exec(account)?.[0]))}`;
/** How many accounts of the pilot have no known outcome, as its analysis counts them. */
async function unknownNow(page: Page): Promise<number> {
  const { control, treatment } = await analysis(page);
  return [control, treatment].reduce((sum, arm) => sum + arm.unknown + arm.missing, 0);
}
/** The accounts of the list, in its order. */
const waiting = async (page: Page) =>
  (await list(page).getByRole('listitem').allInnerTexts()).map(
    (text) => /(DEMO-ACC|SYN)-\d+/.exec(text)?.[0] ?? '',
  );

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
async function rates(page: Page, { control, treatment }: Pilot): Promise<void> {
  for (const arm of ['Control', 'Treatment']) await expect(rate(page, arm)).toHaveText('hidden');
  await press(page.getByRole('button', { name: 'Close the list' }));
  await expect(rate(page, 'Control')).toHaveText(shown(control));
  await expect(rate(page, 'Treatment')).toHaveText(shown(treatment));
  await press(opener(page));
}

test('the pilot narrows, account by account, to one rate for each arm', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page);
  const now = await pilot(page);
  const before = await lastWindow(page);
  await expect(rate(page, 'Control')).toHaveText(shown(now.control));
  await expect(rate(page, 'Treatment')).toHaveText(shown(now.treatment));
  const ranges = trials(page).getByText(/^The two ranges/);
  const n = `the ${String(unknown(now))} accounts without a known outcome`;
  if (meet(now)) await expect(ranges).toContainText(`overlap: ${n} could explain`);
  else await expect(ranges).toContainText(`do not overlap: ${n} cannot explain`);
  await expect(ranges.filter({ hasText: 'Chance still can.' })).toHaveCount(meet(now) ? 0 : 1);
  await press(opener(page));
  await expect(list(page).getByRole('listitem')).toHaveCount(inList(unknown(now)));
  const all = unknown(now);
  const [first = '', second = ''] = await waiting(page);

  await record(page, first, '4615.21');
  told(now, first, true);
  await expect(page.getByText(/^Recorded for .*: retained\./)).toBeFocused();
  await expect(page.getByText(/^Recorded for /)).toContainText(numberOf(first));
  await rates(page, now);
  while (unknown(now) > 0) {
    const [account = ''] = await waiting(page);
    await record(page, account, account === second ? '200' : null);
    told(now, account, account === second);
    if (unknown(now) > 0) await rates(page, now);
  }
  await expect(rate(page, 'Control')).toHaveText(shown(now.control));
  await expect(rate(page, 'Treatment')).toHaveText(shown(now.treatment));
  await expect(trials(page).getByText(/two ranges/)).toHaveCount(0);
  await expect(page.getByText('No account without a known outcome is left.')).toBeVisible();
  await expect(opener(page)).toHaveCount(0);

  // The page, the analysis, the measures and the list of outcomes say the same.
  const { control, treatment } = await analysis(page);
  expect([
    `${String(control.itt_retention_rate.percent)}%`,
    `${String(treatment.itt_retention_rate.percent)}%`,
  ]).toEqual([shown(now.control), shown(now.treatment)]);
  const measures = await lastWindow(page);
  const { numerator: stayed, denominator: known } = measures.logo_retention;
  expect(stayed).toBe(before.logo_retention.numerator + 2); // the two recorded as retained
  expect(known).toBe(before.logo_retention.denominator + all);
  if (!HISTORY) expect([stayed, known]).toEqual([367, 410]);
  await page.getByRole('tab', { name: 'Retention' }).click();
  expect(`${String(measures.logo_retention.percent)}%`).toBe(share(stayed, known));
  const of = `${share(stayed, known)} of the ${known.toLocaleString('en-US')}`;
  await expect(page.getByText(`${of} customers with a known outcome stayed.`)).toBeVisible();
  await expect(page.getByText(`${of} with a known outcome`)).toBeVisible();
  // The first record is read below its correction; an account never recorded has only one.
  await page.getByRole('tab', { name: 'Outcomes' }).click();
  const facts = page.getByRole('table', { name: 'Recorded outcomes' });
  const row = facts.getByRole('row').filter({ hasText: second });
  await expect(row).toContainText('Retained');
  await expect(row).toContainText(/[$€£]200\.00/); // in the account's own currency
  const history = row.locator('xpath=following-sibling::*[1]').getByRole('listitem');
  await expect(history.first()).toContainText(shortDay(0));
  await expect(history.first()).toContainText(/First record: Unknown \(Synthetic demo\)$/);
  await expect(history.nth(1)).toContainText(/Unknown → Retained, [$€£]200\.00/);
  expect(now.never).not.toHaveLength(0);
  const never = facts.getByRole('row').filter({ hasText: now.never[0] ?? '' });
  if ((await never.count()) === 0) {
    // The records stand by account, ten on a page: opened on the one that has it.
    await page.goto(`/v2/measure?tab=outcomes&page=${String(await pageOf(page, now.never[0]))}`);
    await settled(page);
  }
  await expect(never).toContainText('Manual import');
  await expect(never.locator('xpath=following-sibling::*[1]')).not.toContainText('First record');
});

test('what the list is answered with does not tell the arm', async ({ page }) => {
  const bodies: string[] = [];
  page.on('response', async (response) => {
    if (response.url().includes('/accounts-without-outcome')) bodies.push(await response.text());
  });
  await visit(page);
  const all = await unknownNow(page);
  await press(opener(page));
  await expect(list(page).getByRole('listitem')).toHaveCount(inList(all));
  const [first = '', second = ''] = await waiting(page);
  await record(page, first, null);
  await record(page, second, null);
  await settled(page);
  expect(bodies.length).toBeGreaterThanOrEqual(3);
  for (const body of bodies) {
    expect(body).not.toMatch(/arm|control|treatment|unknown|missing|outcome_id|assign/i);
  }
  expect(await list(page).innerText()).not.toMatch(/control|treatment|unknown|missing/i);
});

test('an outcome whose answer is lost is written once', async ({ page, guard }) => {
  await visit(page);
  const now = await pilot(page);
  await press(opener(page));
  await expect(list(page).getByRole('listitem')).toHaveCount(inList(unknown(now)));
  const [, account = ''] = await waiting(page);
  const first = await analysis(page);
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
  const row = list(page).getByRole('listitem').filter({ hasText: account });
  await press(row.getByRole('button', { name: /^Churned/ }));
  await press(row.getByRole('button', { name: 'Save as churned' }));
  await expect(
    page.getByText(/^The outcome of .* is recorded\./).filter({ hasText: numberOf(account) }),
  ).toBeFocused();
  told(now, account, false);
  await expect(list(page).getByRole('listitem')).toHaveCount(inList(unknown(now)));
  await rates(page, now);
  const arm = now.armOf.get(account) ?? 'control';
  const second = await analysis(page);
  expect(second[arm].churned).toBe(first[arm].churned + 1);
  expect(second[arm].unknown + second[arm].missing).toBe(now[arm].left);
});

test('the keyboard is enough, and focus is never lost', async ({ page }) => {
  await visit(page);
  const now = await pilot(page);
  await opener(page).focus();
  await page.keyboard.press('Enter');
  await expect(list(page).getByRole('listitem')).toHaveCount(inList(unknown(now)));
  const [account = ''] = await waiting(page);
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
  await expect(
    page.getByText(/^Recorded for .*: retained\./).filter({ hasText: numberOf(account) }),
  ).toBeFocused();
  told(now, account, true);
  await rates(page, now);
});

test('an older version is read with its ranges, and offers nothing to record', async ({ page }) => {
  await visit(page);
  const path = await version(page);
  const now = await rate(page, 'Control').innerText();
  expect(now).toMatch(/^[\d.]+% to [\d.]+%$/);
  const { experiments } = await ask<Schemas['ExperimentOverview']>(page, `${W}/experiments`);
  const found = experiments[0]?.definition;
  if (!found) throw new Error('no experiment');
  const { experiment_id: id, version: base, created, ...design } = found;
  expect(created.at).toBeTruthy();
  await ask(page, `${W}/experiments/${id}/versions`, {
    ...design,
    base_version: base,
    enrollment_start: day(0),
    enrollment_end: day(6),
  });
  await visit(page, `/v2/measure?version=${String(base)}`);
  await expect(rate(page, 'Control')).toHaveText(now);
  await expect(
    page.getByText('Read only. A newer version was declared, so this one changes no more.'),
  ).toBeVisible();
  await expect(opener(page)).toHaveCount(0);
  expect(path).toContain(id);
});

/** The form's own length: that of the scenario's window, the last that has ended. */
const WINDOW = HISTORY ? 28 : 30;
const design = (start: string, days: number, control: number) =>
  `enrollment_start=${start}&outcome_window_days=${String(days)}&control_percent=${String(control)}`;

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
    await expect(said).toContainText(`${answer.accounts.toLocaleString('en-US')} in all`);
  };
  await told(
    await answered(design(day(0), WINDOW, 50), () =>
      page.getByText('Declare a new experiment').click(),
    ),
  );
  const { logo_retention: kept } = await lastWindow(page);
  const left = share(kept.denominator - kept.numerator, kept.denominator);
  if (!HISTORY) expect(left).toBe('9.8%');
  await expect(said).toContainText(
    `${left} of customers left. That window is ${shortDay(-WINDOW)}`,
  );
  await told(
    await answered(design(day(1), WINDOW, 50), () =>
      page.getByLabel('Enrollment starts', { exact: true }).last().fill(day(1)),
    ),
  );
  await told(
    await answered(design(day(1), WINDOW, 30), () =>
      page.getByLabel('Control share', { exact: true }).last().selectOption('30'),
    ),
  );
  const none = await answered(design(day(1), 90, 30), () =>
    page.getByLabel('Outcome window, days', { exact: true }).last().fill('90'),
  );
  expect([none.expected, none.smallest_points]).toEqual([null, null]);
  await expect(said).toHaveCount(0); // no window of that length has ended: nothing is said
});

for (const width of [1440, 375] as const) {
  test(`a late answer moves nothing under a hand, ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await visit(page);
    const all = await unknownNow(page);
    const sent = recordApi(page);
    await late(page, /\/(smallest-difference|accounts-without-outcome)\?/);
    const top = (place: Locator) =>
      place.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));

    await press(opener(page));
    const close = page.getByRole('button', { name: 'Close the list' });
    await expect(page.getByText('Loading the accounts…')).toBeAttached();
    const [button, said] = [
      await top(close),
      page.getByText(/^\d+ accounts without/).filter({ hasText: `${String(all)} accounts` }),
    ];
    const words = await top(said);
    await expect(list(page).getByRole('listitem')).toHaveCount(inList(all));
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
    const all = await unknownNow(page);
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
    if (state === 'full') await expect(list(page).getByRole('listitem')).toHaveCount(inList(all));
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
  await expect(page.getByText(/^İki aralıq üst-üstə düş/)).toBeVisible();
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
