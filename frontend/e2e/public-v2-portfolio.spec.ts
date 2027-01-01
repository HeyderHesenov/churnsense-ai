/**
 * Portfolio (V2.5, release 1) in the public demo: its figures are held against the accounts
 * themselves, read one by one; each link leads to as many accounts as it says; and with
 * everything on it open the page fits every window in three languages.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY } from './demoDay';
import { expect, hold, press, settled, test } from './fixtures';
import {
  englishInAzerbaijani,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { wearsTheLook } from './look';
import { ask, type Schemas } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
test.skip(!OPEN, 'release 1 is closed in this build');

type Row = Schemas['AccountPage']['rows'][number];
const PORTFOLIO = '/v2/portfolio';
const SUMMARY = '/api/v2/portfolio/summary';
const LEVELS = ['attention', 'watch', 'no_signals'] as const;

const headline = (page: Page) => page.locator('#seen-title');
const links = (page: Page) =>
  page.getByRole('group', { name: 'Accounts by rule level' }).getByRole('link');

async function visit(page: Page, address = PORTFOLIO): Promise<void> {
  await page.goto(address);
  await settled(page);
  await expect(headline(page)).toBeVisible();
}

/** Every account of the demo, from its own list: the first page, then the others at once. */
async function accounts(page: Page): Promise<Row[]> {
  const read = (number: number) =>
    ask<Schemas['AccountPage']>(page, `/api/v2/accounts?page_size=100&page=${String(number)}`);
  const first = await read(1);
  const others = await Promise.all(Array.from({ length: first.pages - 1 }, (_, n) => read(n + 2)));
  return [first, ...others].flatMap(({ rows }) => rows);
}

/** A count as the English page writes it: "10,097". */
const count = (n: number) => n.toLocaleString('en-US');

test('its counts are the accounts’ own, in every currency and in all of them', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page);
  const all = await accounts(page);
  const { currencies, total_accounts } = await ask<Schemas['PortfolioSummary']>(page, SUMMARY);
  expect(all).toHaveLength(total_accounts);

  for (const currency of [null, ...currencies.map((c) => c.currency)]) {
    if (currency) await press(page.getByRole('button', { name: currency, exact: true }));
    const of = all.filter((row) => currency === null || row.currency === currency);
    const level = (name: string) => of.filter((row) => row.assessment.level === name).length;
    const [attention, watch, none] = LEVELS.map(level) as [number, number, number];
    const paying = of.filter((row) => row.assessment.eligibility === 'assessed').length;
    expect(attention + watch + none, String(currency)).toBe(paying);
    await expect(headline(page)).toHaveText(
      `The rules see a signal in ${count(attention + watch)} of ${count(paying)} paying accounts${currency ? ` in ${currency}` : ''}.`,
    );
    await expect(links(page)).toHaveText([
      `${count(attention)} Attention →`,
      `${count(watch)} Watch →`,
      `${count(none)} No signals →`,
    ]);
    await expect(page.locator('main')).toContainText(
      `${count(of.length - paying)} with no paid subscription`,
    );
    await expect(
      page.getByRole('img', {
        name: `Attention ${count(attention)}, Watch ${count(watch)}, No signals ${count(none)}`,
      }),
    ).toBeVisible();
  }
  await press(page.getByRole('button', { name: 'All', exact: true }));

  // Active and past due, which the page takes from a rule's count, are the accounts' statuses.
  const status = (name: string) => count(all.filter((row) => row.status === name).length);
  await expect(page.locator('main')).toContainText(
    `(${status('active')} active, ${status('past_due')} past due)`,
  );
  await expect(page.locator('main')).toContainText(
    HISTORY
      ? `(${status('canceled')} canceled, ${status('trial_ended')} whose trial ended, ${status('trialing')} on trial)`
      : `(${status('canceled')} canceled, ${status('paused')} paused, ${status('trialing')} on trial)`,
  );

  // Each rule's count, an account once for each rule that marks it.
  const marked = new Map<string, number>();
  for (const { assessment } of all) {
    for (const { title } of assessment.indicators) marked.set(title, (marked.get(title) ?? 0) + 1);
  }
  expect(marked.size).toBe(6);
  const rules = page.getByRole('list', { name: 'Rules' }).locator('summary');
  await expect(rules).toHaveCount(6);
  for (const [title, n] of marked) {
    await expect(rules.filter({ hasText: title })).toContainText(`${count(n)} accounts`);
  }
});

test('the currencies stand in one order on every page', async ({ page }) => {
  const named = (texts: string[]) => texts.map((text) => text.trim()).filter((c) => c !== 'All');
  const chosen = () => page.getByRole('group', { name: 'Currency' }).getByRole('button');
  await visit(page);
  const order = named(await chosen().allTextContents());
  expect(order.length).toBeGreaterThan(1);
  for (const address of ['/v2/accounts', '/v2/actions']) {
    await page.goto(address);
    await settled(page);
    expect.soft(named(await chosen().allTextContents()), address).toEqual(order);
  }
  await page.goto('/v2/measure');
  await settled(page);
  const table = page.getByRole('table', { name: 'Retention by currency' });
  await expect.soft(table.getByRole('rowheader')).toHaveText(order);
});

test('each link leads to as many accounts as it says', async ({ page }) => {
  test.setTimeout(60_000);
  for (const currency of ['', 'EUR']) {
    const address = currency ? `${PORTFOLIO}?currency=${currency}` : PORTFOLIO;
    for (const [i, level] of [...LEVELS, 'not_assessed'].entries()) {
      await visit(page, address);
      const link = page.locator('main section').first().getByRole('link').nth(i);
      const said = /[\d,]+/.exec(await link.innerText())?.[0] ?? '';
      await press(link);
      await expect(page).toHaveURL(
        `/v2/accounts?level=${level}${currency ? `&currency=${currency}` : ''}`,
      );
      await settled(page);
      await expect(page.getByRole('heading', { name: `${said} accounts` })).toBeVisible();
    }
  }
});

for (const lang of LANGS) {
  test(`the page keeps its length while the summary is awaited, in ${lang}`, async ({ page }) => {
    await rememberLanguage(page, lang);
    const length = () => page.evaluate(() => document.querySelector('main')?.scrollHeight ?? 0);
    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const release = await hold(page, `**${SUMMARY}`);
      await page.goto(PORTFOLIO);
      // The page's own place for the answer: before its code is there, a shorter one stands.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('main [role="status"]')).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      const before = await length();
      release();
      await expect(headline(page)).toBeVisible();
      const after = await length();
      expect
        .soft(Math.abs(after - before), `${String(width)}: ${String(before)}, ${String(after)}`)
        .toBeLessThan(40);
      await page.unroute(`**${SUMMARY}`);
    }
  });
}

/** What of an open explanation hangs over a part of the page that cuts what leaves it. */
const cutOff = (page: Page) =>
  page.getByRole('tooltip').evaluate((tip) => {
    const box = tip.getBoundingClientRect();
    const cut: string[] = [];
    for (let at = tip.parentElement; at && at !== document.body; at = at.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(at);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const edge = at.getBoundingClientRect();
      if (
        box.top < edge.top ||
        box.bottom > edge.bottom ||
        box.left < edge.left ||
        box.right > edge.right
      )
        cut.push(`${at.tagName} ${at.className}`);
    }
    return cut;
  });

/** Opened in the middle of the window, where an explanation stands above its button. */
async function middle(button: Locator): Promise<void> {
  await button.evaluate((node) => node.scrollIntoView({ block: 'center' }));
}

const TIPS = ['What is assessed?', 'What is a level?'];

test('an explanation opened from the keyboard is whole', async ({ page }) => {
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await visit(page);
    for (const name of TIPS) {
      const button = page.getByRole('button', { name });
      await middle(button);
      await button.focus();
      await expect(page.getByRole('tooltip')).toBeVisible();
      expect(await cutOff(page), `${name} at ${String(width)}`).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('tooltip')).toBeHidden();
    }
  }
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });
  test('an explanation opens with a tap and closes with Escape or a tap beside it', async ({
    page,
  }) => {
    await visit(page);
    const tip = page.getByRole('tooltip');
    for (const name of TIPS) {
      const button = page.getByRole('button', { name });
      await middle(button);
      await button.tap();
      await expect(tip).toBeVisible();
      expect(await cutOff(page), name).toEqual([]);
      expect(await overflow(page), name).toBeLessThanOrEqual(0);
      await page.keyboard.press('Escape');
      await expect(tip).toBeHidden();
      await button.tap();
      await expect(tip).toBeVisible();
      await page.locator('#money-title').tap();
      await expect(tip).toBeHidden();
    }
  });
});

/** The cells of the money table whose amount or note is wider than its own place. */
const cramped = (page: Page) =>
  page
    .locator('[role="table"] [role="row"] > *')
    .evaluateAll((cells) =>
      cells
        .filter((cell) => cell.scrollWidth > cell.clientWidth + 1 && cell.clientWidth > 1)
        .map((cell) => cell.textContent),
    );

for (const lang of LANGS) {
  for (const width of [1440, 1100, 861, 768, 375, 320]) {
    test(`everything on it open fits, in ${lang} at ${String(width)} px`, async ({ page }) => {
      await rememberLanguage(page, lang);
      await page.setViewportSize({ width, height: 900 });
      await visit(page);
      for (const summary of await page.locator('main summary').all()) await summary.click();
      const fits = async (where: string) => {
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
        expect.soft(await sidewaysInside(page), where).toEqual([]);
        expect.soft(await cramped(page), where).toEqual([]);
      };
      const currency = page.locator('main [role="group"] button').last();
      await currency.click();
      await expect(currency).toHaveAttribute('aria-pressed', 'true');
      await fits('open');
      await wearsTheLook(page, 'Portfolio, everything open');
      if (lang === 'ru') expect(await latinWords(page)).toEqual([]);
      if (lang === 'az') expect(await englishInAzerbaijani(page)).toEqual([]);
      expect(await page.locator('main').innerText()).not.toMatch(/\.\./);
      if (width > 860) {
        const turn = page.locator('#navigation button[aria-expanded]');
        await press(turn);
        await expect(turn).toHaveAttribute('aria-expanded', 'false');
        await fits('open, beside the narrow menu');
      }
    });
  }
}
