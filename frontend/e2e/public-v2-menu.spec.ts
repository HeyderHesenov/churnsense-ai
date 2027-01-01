/**
 * The menu and the frame of the public demo. In both builds every address opens its page and
 * no entry of a menu leads to nothing; with release 1 of V2.5 open the workspace has a menu of
 * its own, which holds what each page's header held: the language, the menu's width and, on a
 * phone, the button that opens it.
 */
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, ONE_FILE } from './demoDay';
import { expect, hold, settled, test } from './fixtures';
import { chooseLanguage, LANGS, overflow, rememberLanguage } from './languages';
import { wearsTheLook } from './look';
import { tabKey } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const CLOSED = 'release 1 is closed in this build';

const TELECOM = [
  '/overview',
  '/explorer',
  '/patterns',
  '/performance',
  '/explainability',
  '/customer',
  '/simulator',
  '/batch',
];
const SAAS = [
  ...['/v2/portfolio', '/v2/accounts', ...(HISTORY ? ['/v2/cohorts'] : [])],
  ...['/v2/actions', '/v2/measure', '/v2/data-hub'],
];

/** What the menu calls them. */
const ENTRIES = [
  ...['Portfolio', 'Accounts', ...(HISTORY ? ['Cohorts'] : [])],
  ...['Actions', 'Measure', 'Data Hub'],
];

const menu = (page: Page) => page.locator('#navigation');
const lit = (page: Page) => menu(page).locator('a[aria-current="page"]');
const at = (page: Page) => new URL(page.url()).pathname;

async function visit(page: Page, path: string): Promise<void> {
  const opened = await page.goto(path);
  expect(opened?.status(), path).toBe(200);
  await settled(page);
}

/** The first account and the first task of the lists: pages reached from another. */
async function pagesOfOne(page: Page): Promise<string[]> {
  const found: string[] = [];
  for (const list of ['/v2/accounts', ...(OPEN ? ['/v2/actions'] : [])]) {
    await visit(page, list);
    const first = page.locator('main').getByRole('table').getByRole('link').first();
    found.push((await first.getAttribute('href')) ?? '');
  }
  return found;
}

/** The choices of language a page offers: a header's list, or a group of buttons. */
const languages = (page: Page) =>
  page.locator('[aria-haspopup="listbox"], [role="group"]:has(> button[lang="ru"])');

test('every address opens its page, directly and by a reload, with one choice of language', async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const path of [...TELECOM, ...SAAS, '/v2/about', ...(await pagesOfOne(page))]) {
    await visit(page, path);
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    expect(heading, path).not.toMatch(/There is no/);
    await expect(languages(page), path).toHaveCount(1);
    await page.reload();
    await settled(page);
    await expect(page.getByRole('heading', { level: 1 }), path).toHaveText(heading ?? '');
    expect(page.url(), path).toContain(path);
  }
  for (const path of ['/', '/v2']) {
    await visit(page, path);
    await expect(page).toHaveURL(/\/v2\/portfolio$/);
  }
});

test('no entry of a menu leads to nothing', async ({ page }) => {
  test.setTimeout(120_000);
  for (const from of ['/v2/portfolio', '/explorer']) {
    await visit(page, from);
    const links = await menu(page)
      .locator('a')
      .evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''));
    expect(links.length).toBeGreaterThan(5);
    for (const href of new Set(links)) {
      await visit(page, from);
      await menu(page).locator(`a[href="${href}"]`).first().click();
      await expect(page).toHaveURL(href);
      await settled(page);
      await expect(page.getByRole('heading', { level: 1 }), href).not.toContainText('There is no');
    }
  }
});

test('the menu lists the workspace’s pages in the order of the work', async ({ page }) => {
  test.skip(!OPEN, CLOSED);
  await visit(page, '/v2/portfolio');
  const names = (of: string) => menu(page).locator(of).allTextContents();
  expect(await names('nav a')).toEqual(ENTRIES);
  await expect(menu(page).locator('nav a').first()).toHaveAttribute('href', '/v2/portfolio');
  expect(await names('nav ~ div a')).toEqual(['Telecom sample', 'About this demo']);
  for (const path of [...SAAS, '/v2/about']) {
    await visit(page, path);
    await expect(lit(page), path).toHaveCount(1);
    await expect(lit(page), path).toHaveAttribute('href', path);
  }
  // A task lights up the list it came from; so does an account.
  await visit(page, '/v2/actions');
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/v2\/actions\/task\?id=/);
  await settled(page);
  await expect(lit(page)).toHaveText('Actions');
  await visit(page, '/v2/accounts');
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/v2\/account\?id=/);
  await settled(page);
  await expect(lit(page)).toHaveText('Accounts');
  await page.locator('main').getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page).toHaveURL(/\/v2\/accounts$/);
});

test('the telecom pages keep their menu, and lead back to the page / opens', async ({ page }) => {
  test.skip(!OPEN, CLOSED);
  await visit(page, '/');
  const home = at(page);
  for (const path of TELECOM) {
    await visit(page, path);
    const links = await menu(page)
      .locator('nav a')
      .evaluateAll((all) => all.map((link) => link.getAttribute('href')));
    expect(links, path).toEqual([...TELECOM, home, '/v2/about']);
    await expect(page.locator('[data-look]')).toHaveCount(0);
  }
  await expect(menu(page).getByRole('region', { name: 'Getting started' })).toBeVisible();
  await menu(page).getByRole('link', { name: 'Back to SaaS workspace' }).click();
  await expect.poll(() => at(page)).toBe(home);
  await expect(page.locator('main')).toBeFocused();
  await menu(page).getByRole('link', { name: 'Telecom sample' }).click();
  await expect.poll(() => at(page)).toBe('/overview');
  await expect(page.locator('main')).toBeFocused();
});

test('what a page gave its header stands on the page itself', async ({ page }) => {
  test.skip(!OPEN, CLOSED);
  test.setTimeout(60_000);
  const main = page.locator('main');
  const title = main.getByRole('heading', { level: 1 });
  const names: Record<string, string> = {
    '/v2/portfolio': 'Portfolio',
    '/v2/accounts': 'Accounts',
    ...(HISTORY ? { '/v2/cohorts': 'Cohorts' } : {}),
    '/v2/actions': 'Actions',
    '/v2/measure': 'Measure',
    '/v2/data-hub': 'Data Hub',
    '/v2/about': 'About this demo',
  };
  for (const [path, name] of Object.entries(names)) {
    await visit(page, path);
    await expect(page.locator('header'), path).toBeHidden();
    await expect(page).toHaveTitle(`ChurnSense AI — ${name}`);
    await expect(lit(page), path).toHaveText(name);
  }
  // A page of one account is named after it, in the tab and on the page.
  const ofOne = await pagesOfOne(page);
  expect(ofOne).toHaveLength(2);
  for (const path of ofOne) {
    await visit(page, path);
    const name = (await title.textContent()) ?? '';
    expect(name).toMatch(/#\d+/);
    await expect(page).toHaveTitle(`ChurnSense AI — ${name}`);
  }

  await visit(page, '/v2/portfolio');
  await main.getByRole('link', { name: 'Accounts by nearest renewal' }).click();
  await expect(page).toHaveURL(/\/v2\/accounts\?sort=renewal_asc$/);

  await visit(page, ofOne[0] ?? '');
  const back = main.getByRole('link', { name: 'Accounts', exact: true });
  const [above, below] = [await back.boundingBox(), await title.boundingBox()];
  expect((above?.y ?? 0) + (above?.height ?? 0)).toBeLessThanOrEqual(below?.y ?? 0);
  await back.click();
  await expect(page).toHaveURL(/\/v2\/accounts$/);

  // "Checked, never saved", before a file is chosen and beside its result.
  await visit(page, ONE_FILE);
  const said = main.getByText('This preview stores nothing');
  await expect(said).toBeVisible();
  await page.getByLabel('Choose a CSV file to check', { exact: true }).setInputFiles({
    name: 'accounts.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'account_external_id,as_of_date,status,mrr,currency\nUPLOAD-ONLY-1,2026-10-31,active,100.50,USD',
    ),
  });
  await expect(main.getByRole('button', { name: 'Choose another file' })).toBeVisible();
  await settled(page);
  await expect(said).toBeVisible();
});

test('from one workspace to the other focus is on the page, and Back finds the place left', async ({
  page,
}) => {
  test.skip(!OPEN, CLOSED);
  const scrolled = () => page.evaluate(() => window.scrollY);
  const go = async (name: string, to: string) => {
    await page.evaluate(() => {
      window.scrollTo(0, 400);
    });
    const link = menu(page).getByRole('link', { name });
    await link.scrollIntoViewIfNeeded();
    const left = { address: page.url(), y: await scrolled() };
    expect(left.y).toBeGreaterThan(0);
    await link.click();
    await expect.poll(() => at(page)).toBe(to);
    await expect(page.locator('main')).toBeFocused();
    expect(await scrolled()).toBe(0);
    await settled(page);
    return left;
  };
  const back = async ({ address, y }: { address: string; y: number }) => {
    await page.goBack();
    await expect(page).toHaveURL(address);
    await expect(page.locator('main')).toBeFocused();
    await settled(page);
    await expect.poll(scrolled).toBe(y);
  };
  await visit(page, '/v2/accounts?level=attention');
  await back(await go('Telecom sample', '/overview'));
  await visit(page, '/explorer');
  await back(await go('Back to SaaS workspace', '/v2/portfolio'));
  // Also when the page has to read its list again, and is short until it has.
  const left = await go('Back to SaaS workspace', '/v2/portfolio');
  await page.reload();
  await settled(page);
  await back(left);
});

test('without a mouse: pages, language and width, kept between pages and visits', async ({
  page,
}) => {
  test.skip(!OPEN, CLOSED);
  await visit(page, '/v2/portfolio');
  const seen: (string | null)[] = [];
  await tabKey(page);
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  // The pages, three languages, the width, and the two ways out.
  for (let n = 0; n < ENTRIES.length + 6; n += 1) {
    await tabKey(page);
    const focused = page.locator('#navigation :focus');
    seen.push(await focused.getAttribute('aria-label'));
    // Where the keyboard is, is always drawn.
    expect(await focused.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
  }
  expect(seen).toEqual([
    ...ENTRIES,
    ...['EN, English', 'AZ, Azərbaycan', 'RU, Русский', 'Collapse the menu'],
    ...['Go to Telecom sample', 'About this demo'],
  ]);
  await tabKey(page, true);
  await tabKey(page, true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Expand the menu' })).toBeFocused();
  await tabKey(page, true);
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(menu(page).locator('button[lang="ru"]')).toBeFocused();
  await expect(page).toHaveTitle('ChurnSense AI — Портфель');
  await menu(page).locator('a[href="/v2/measure"]').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/v2\/measure$/);
  await settled(page);
  const kept = async () => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
    await expect(menu(page)).toHaveAttribute('data-collapsed', 'true');
    await expect(menu(page).locator('button[aria-pressed="true"]')).toHaveText('RU');
  };
  await kept();
  await visit(page, '/v2/accounts');
  await kept();
});

for (const motion of ['reduce', 'no-preference'] as const) {
  test(`on a phone the menu takes the focus as it opens, motion: ${motion}`, async ({ page }) => {
    test.skip(!OPEN, CLOSED);
    await page.emulateMedia({ reducedMotion: motion });
    await page.setViewportSize({ width: 375, height: 700 });
    await visit(page, '/v2/portfolio');
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.getByRole('button', { name: 'Close menu' }).first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });
}

test('on a phone the menu holds focus, shuts the page out and gives focus back', async ({
  page,
}) => {
  test.skip(!OPEN, CLOSED);
  await page.setViewportSize({ width: 375, height: 700 });
  await visit(page, '/v2/portfolio');
  const button = page.getByRole('button', { name: 'Open menu' });
  await button.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close menu' }).first()).toBeFocused();
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  for (const back of [false, true]) {
    for (let n = 0; n < 13; n += 1) {
      await tabKey(page, back);
      expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
  }
  await drawer.getByRole('button', { name: 'AZ, Azərbaycan' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'az');
  await expect(page.locator('[role="dialog"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await expect(page.locator('header button')).toBeFocused();
  await expect(page.locator('main')).not.toHaveAttribute('inert', '');
  // A page chosen in the menu opens with the menu shut; the veil closes it as well.
  await page.keyboard.press('Enter');
  await menu(page).locator('a[href="/v2/accounts"]').click();
  await expect(page).toHaveURL(/\/v2\/accounts$/);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await settled(page);
  await page.locator('header button').click();
  await page.mouse.click(350, 400);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
});

for (const width of [1440, 375] as const) {
  // The bar with the menu's button is at the top of a phone's page: the menu is opened there.
  // Elsewhere it is a place that the shortest of the pages can be moved to.
  const place = width === 1440 ? 120 : 0;
  test(`another language keeps the part, the filters, what is typed and the place, ${String(width)} px`, async ({
    page,
  }) => {
    test.skip(!OPEN, CLOSED);
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    const sent: string[] = [];
    /** Each language in turn: the page stays as it is, but for its words. */
    const turns = async (kept: () => Promise<void>) => {
      await settled(page);
      const address = page.url();
      await page.evaluate((y) => {
        window.scrollTo(0, y);
      }, place);
      for (const lang of ['ru', 'az', 'en'] as const) {
        sent.length = 0;
        await chooseLanguage(page, lang);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        expect(page.url()).toBe(address);
        expect(await page.evaluate(() => window.scrollY)).toBe(place);
        await kept();
        // Only words change: nothing is asked for again (a font for another script may be).
        expect(sent.filter((url) => url.includes('/api/'))).toEqual([]);
      }
    };
    page.on('request', (asked) => sent.push(asked.url()));
    await visit(page, '/v2/accounts?level=attention&sort=renewal_asc');
    const search = page.locator('main input[type="search"], main input[type="text"]').first();
    await search.fill('S');
    await expect(page).toHaveURL(/q=S/);
    await turns(() => expect(search).toHaveValue('S'));
    await visit(page, '/v2/actions?tab=week');
    const tab = page.locator('main [role="tab"][aria-selected="true"]');
    const chosen = await tab.getAttribute('id');
    await turns(() => expect(tab).toHaveAttribute('id', chosen ?? ''));
    await visit(page, '/v2/measure?tab=experiments');
    await page.getByText('Declare a new experiment').click();
    // The first field of the form just opened: its label changes with the language.
    const name = page.locator('#declare-new textarea').first();
    await name.fill('Typed, not saved');
    await turns(() => expect(name).toHaveValue('Typed, not saved'));
  });
}

for (const lang of LANGS) {
  for (const width of [1440, 768, 375, 320] as const) {
    test(`the menu fits and wears the look, wide, narrow or open, in ${lang} at ${String(width)} px`, async ({
      page,
    }) => {
      test.skip(!OPEN, CLOSED);
      test.setTimeout(60_000);
      await rememberLanguage(page, lang);
      await page.setViewportSize({ width, height: 900 });
      await visit(page, '/v2/about');
      const fits = async (state: string) => {
        const cut = await menu(page)
          .locator('*')
          .evaluateAll((all) =>
            all
              .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
              .map((el) => el.textContent),
          );
        expect.soft(cut, `${state}: cut`).toEqual([]);
        expect.soft(await overflow(page), state).toBeLessThanOrEqual(0);
        await wearsTheLook(page, state);
      };
      await fits('as it opens');
      if (width > 860) await menu(page).locator('button[aria-expanded]').click();
      else await page.locator('header button').click();
      // The drawer slides in; it is measured where it stands.
      await expect.poll(() => menu(page).evaluate((el) => el.getBoundingClientRect().left)).toBe(0);
      await fits(width > 860 ? 'collapsed' : 'the menu open');
    });
  }
}

test('the page about the demo says what the API says of its data, and does not move for it', async ({
  page,
}) => {
  test.skip(!OPEN, CLOSED);
  const summary = '**/api/v2/portfolio/summary';
  const places = () =>
    page
      .locator('main h1, main h2, main h3, main a, #navigation a')
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as object));
  const line = page.getByRole('note', { name: 'About this data' });
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const release = await hold(page, summary);
    await page.goto('/v2/about');
    await expect(line).toHaveText('Synthetic demo data');
    await page.evaluate(() => document.fonts.ready);
    const before = await places();
    release();
    await expect(line).toContainText('generated accounts');
    expect(await places(), String(width)).toEqual(before);
    await page.unroute(summary);
  }
  // Another answer, another line: no figure of it is the page's own.
  await page.route(summary, async (route) => {
    const answer = (await (await route.fetch()).json()) as { dataset: object };
    const dataset = { ...answer.dataset, accounts: 123, seed: 7, as_of_date: '2026-02-03' };
    await route.fulfill({ json: { ...answer, dataset } });
  });
  await page.reload();
  await expect(line).toContainText('123 generated accounts');
  await expect(line).toContainText('February 3, 2026');
  await expect(line).toContainText('seed 7');
});
