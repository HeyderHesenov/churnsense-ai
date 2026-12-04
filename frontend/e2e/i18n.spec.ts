/**
 * The dashboard's eight pages in English, Azerbaijani and Russian, on a
 * desktop and on a phone: the language is the one chosen and remembered,
 * ``<html lang>`` says so, no page is wider than the window, no Russian or
 * Azerbaijani page shows English words of its own, and none fails axe.
 * The guard (fixtures.ts) fails any console error or failed request.
 */
import { expect, settled, test } from './fixtures';
import {
  axe,
  chooseLanguage,
  englishInAzerbaijani,
  fontLoaded,
  LANGS,
  latinWords,
  overflow,
  rememberLanguage,
  sidebarWidth,
} from './languages';
import { PAGES } from './pages';

for (const lang of LANGS) {
  for (const width of [1440, 375] as const) {
    test(`the eight pages in ${lang} at ${String(width)}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await rememberLanguage(page, lang);
      for (const { path, label } of PAGES) {
        await page.goto(path);
        await settled(page);
        await expect(page.locator('html'), label).toHaveAttribute('lang', lang);
        expect(await overflow(page), `${label}: wider than the window`).toBeLessThanOrEqual(0);
        if (width === 1440) expect(await sidebarWidth(page), `${label}: sidebar`).toBe(264);
        if (lang === 'ru') expect(await latinWords(page), `${label}: English`).toEqual([]);
        if (lang === 'az')
          expect(await englishInAzerbaijani(page), `${label}: English`).toEqual([]);
        if (width === 1440 && lang !== 'en') expect(await axe(page), label).toEqual([]);
      }
    });
  }
}

test('a language chosen keeps the page, its filters and the customer open, and is remembered', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.goto('/explorer?band=High&q=E2E');
  await settled(page);
  const address = page.url();
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
  });
  await chooseLanguage(page, 'az');
  await expect(page.locator('html')).toHaveAttribute('lang', 'az');
  await expect(page.getByRole('navigation', { name: 'Naviqasiya zənciri' })).toBeVisible();
  expect(page.url()).toBe(address);
  expect(requests, 'figures asked for again').toEqual([]);

  await chooseLanguage(page, 'ru');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  expect(page.url()).toBe(address);

  await page.reload();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page).toHaveTitle(/^ChurnSense AI — /);
  await chooseLanguage(page, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the Russian plural and Azerbaijani letters reach the page in their own fonts', async ({
  page,
}) => {
  await rememberLanguage(page, 'ru');
  await page.goto('/explorer');
  await settled(page);
  // Cyrillic and Latin-extended Geist faces are fetched only when a glyph needs them.
  expect(await fontLoaded(page, 'U+0400'), 'a Cyrillic Geist face loaded').toBe(true);

  await rememberLanguage(page, 'az');
  await page.goto('/');
  await settled(page);
  expect(await fontLoaded(page, 'U+0100'), 'a Latin-extended Geist face loaded (ə)').toBe(true);
});
