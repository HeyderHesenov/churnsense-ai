/**
 * The V2 Prototype's pages in English, Azerbaijani and Russian, on a desktop
 * and on a phone, against the V2 Preview's dev server and its build (the
 * ``v2-preview`` and ``v2-built`` projects). As ``i18n.spec.ts`` checks the
 * dashboard: the language chosen, ``<html lang>``, no overflow, no English of
 * the page's own in another language, axe; and on the dev server no message
 * the dictionaries lack (the translator warns of each in a development build).
 */
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, settled, test } from './fixtures';
import {
  axe,
  cappedRowHeaders,
  chooseLanguage,
  englishInAzerbaijani,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidebarWidth,
  sidewaysInside,
} from './languages';

/** The menu's width, the same in every language; V2.5, release 1, has a menu of its own. */
const MENU = parseReleases(process.env[RELEASES_SWITCH]).has(1) ? 208 : 264;

const PAGES = [
  { path: '/v2', label: 'Preview home' },
  { path: '/v2/data-hub', label: 'Data Hub' },
  { path: '/v2/portfolio', label: 'Portfolio' },
  { path: '/v2/accounts', label: 'Accounts' },
  { path: '/v2/account?id=DEMO-ACC-000188', label: 'Account (renewal due)' },
  { path: '/v2/account?id=DEMO-ACC-000404', label: 'Account (declines)' },
  { path: '/v2/account?id=DEMO-ACC-000005', label: 'Account (not assessed)' },
  { path: '/v2/actions', label: 'Actions' },
  { path: '/v2/measure', label: 'Measure' },
  // Parts of their own with release 1 open; closed, the address opens the whole page.
  { path: '/v2/measure?tab=experiments', label: 'Measure, the experiments' },
  { path: '/v2/measure?tab=outcomes', label: 'Measure, the outcomes' },
] as const;

for (const lang of LANGS) {
  for (const width of [1440, 375] as const) {
    test(`the V2 Prototype in ${lang} at ${String(width)}px`, async ({ page }) => {
      test.setTimeout(120_000);
      const untranslated: string[] = [];
      page.on('console', (message) => {
        if (message.text().startsWith('[i18n]')) untranslated.push(message.text());
      });
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await rememberLanguage(page, lang);
      for (const { path, label } of PAGES) {
        await page.goto(path);
        await settled(page);
        await expect(page.locator('html'), label).toHaveAttribute('lang', lang);
        expect(await overflow(page), `${label}: wider than the window`).toBeLessThanOrEqual(0);
        if (width === 1440) expect(await sidebarWidth(page), `${label}: menu`).toBe(MENU);
        expect(await cappedRowHeaders(page), `${label}: row headers`).toEqual([]);
        if (lang === 'ru') expect(await latinWords(page), `${label}: English`).toEqual([]);
        if (lang === 'az')
          expect(await englishInAzerbaijani(page), `${label}: English`).toEqual([]);
        if (width === 1440 && lang !== 'en') expect(await axe(page), label).toEqual([]);
      }
      expect(untranslated).toEqual([]);
    });
  }
}

/**
 * Nothing inside a page scrolls or cuts sideways at any width either: the account
 * list becomes cards, chip rows wrap, long fields wrap (``sidewaysInside``).
 */
for (const lang of LANGS) {
  test(`no part of a V2 page scrolls sideways in ${lang}`, async ({ page }) => {
    test.setTimeout(240_000);
    await rememberLanguage(page, lang);
    for (const width of [1440, 1024, 768, 430, 375, 320] as const) {
      await page.setViewportSize({ width, height: 900 });
      for (const { path, label } of PAGES) {
        await page.goto(path);
        await settled(page);
        const where = `${label} at ${String(width)}px`;
        expect(await overflow(page), `${where}: wider than the window`).toBeLessThanOrEqual(0);
        expect(await sidewaysInside(page), `${where}: scrolls inside`).toEqual([]);
      }
    }
  });
}

/**
 * Each column of the snapshot history holds what it draws: a bar no taller
 * than the chart draws it (``.picture svg`` would size it from its viewBox, ten
 * times its width), and a level no wider than the column (on a phone the level
 * is left to the snapshot cards below). The longest level name is Azerbaijani
 * "Qiymətləndirilməyib", on an account no rule assessed.
 */
test('the snapshot history keeps each bar and level inside its column', async ({ page }) => {
  test.setTimeout(120_000);
  for (const lang of LANGS) {
    await rememberLanguage(page, lang);
    for (const width of [375, 640, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const id of ['DEMO-ACC-000005', 'DEMO-ACC-000188']) {
        await page.goto(`/v2/account?id=${id}`);
        await settled(page);
        const label = `${lang} ${String(width)}px ${id}`;
        const columns = await page.locator('main [class*="_historyColumn_"]').evaluateAll((nodes) =>
          nodes.map((column) => {
            const bar = column.querySelector('svg')?.getBoundingClientRect();
            const level = column.querySelector('[class*="_level_"]')?.getBoundingClientRect();
            return {
              width: column.getBoundingClientRect().width,
              barHeight: bar?.height ?? -1,
              barWidth: bar?.width ?? -1,
              levelWidth: level?.width ?? 0,
            };
          }),
        );
        expect(columns.length, label).toBe(4);
        for (const column of columns) {
          expect(column.barHeight, `${label}: bar height`).toBeGreaterThanOrEqual(0);
          expect(column.barHeight, `${label}: bar height`).toBeLessThanOrEqual(96);
          expect(column.barWidth, `${label}: bar width`).toBeLessThanOrEqual(column.width);
          expect(column.levelWidth, `${label}: level`).toBeLessThanOrEqual(column.width);
        }
      }
    }
  }
});

/**
 * On a phone each snapshot is a card of labelled figures in two columns, the
 * label drawn by the cell's ``::before``. A label is not an element and has no
 * box of its own, so the check is the two facts that keep labels apart: no cell
 * draws past its own box (``scrollWidth`` counts the label), and no two cells
 * of a card overlap. A label kept on one line (``.num`` is ``nowrap``) ran out
 * of its column: Azerbaijani "ƏSAS ƏMƏLİYYATLAR, 30 GÜN" over "SƏVİYYƏ".
 */
test('the snapshot cards keep each label inside its own cell', async ({ page }) => {
  test.setTimeout(120_000);
  for (const lang of LANGS) {
    await rememberLanguage(page, lang);
    for (const width of [375, 640]) {
      await page.setViewportSize({ width, height: 812 });
      for (const id of ['DEMO-ACC-000005', 'DEMO-ACC-000188', 'DEMO-ACC-000404']) {
        await page.goto(`/v2/account?id=${id}`);
        await settled(page);
        const label = `${lang} ${String(width)}px ${id}`;
        const cards = await page
          .locator('main [class*="_historyTable_"] tbody tr')
          .evaluateAll((rows) =>
            rows.map((row) =>
              Array.from(row.querySelectorAll('td'), (cell) => {
                const box = cell.getBoundingClientRect();
                return {
                  name: cell.dataset['label'] ?? '',
                  overrun: cell.scrollWidth - cell.clientWidth,
                  left: box.left,
                  right: box.right,
                  top: box.top,
                  bottom: box.bottom,
                };
              }),
            ),
          );
        expect(cards.length, label).toBeGreaterThan(0);
        for (const cells of cards) {
          expect(cells.length, label).toBe(6);
          for (const cell of cells) {
            expect(cell.overrun, `${label}: "${cell.name}" past its cell`).toBeLessThanOrEqual(0);
          }
          for (const [i, a] of cells.entries()) {
            for (const b of cells.slice(i + 1)) {
              const apart =
                a.right <= b.left + 0.5 ||
                b.right <= a.left + 0.5 ||
                a.bottom <= b.top + 0.5 ||
                b.bottom <= a.top + 0.5;
              expect(apart, `${label}: "${a.name}" overlaps "${b.name}"`).toBe(true);
            }
          }
        }
      }
    }
  }
});

test('a language chosen keeps the accounts filters, and asks for nothing again', async ({
  page,
}) => {
  await page.goto('/v2/accounts?level=attention&currency=USD&sort=mrr_desc');
  await settled(page);
  const address = page.url();
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
  });
  await chooseLanguage(page, 'ru');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(page.url()).toBe(address);
  await chooseLanguage(page, 'az');
  expect(page.url()).toBe(address);
  expect(requests, 'figures asked for again').toEqual([]);
});
