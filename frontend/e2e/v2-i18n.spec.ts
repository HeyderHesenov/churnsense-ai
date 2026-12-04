/**
 * The V2 Prototype's pages in English, Azerbaijani and Russian, on a desktop
 * and on a phone, against the V2 Preview's dev server and its build (the
 * ``v2-preview`` and ``v2-built`` projects). As ``i18n.spec.ts`` checks the
 * dashboard: the language chosen, ``<html lang>``, no overflow, no English of
 * the page's own in another language, axe; and on the dev server no message
 * the dictionaries lack (the translator warns of each in a development build).
 */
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
} from './languages';

const PAGES = [
  { path: '/v2', label: 'Preview home' },
  { path: '/v2/data-hub', label: 'Data Hub' },
  { path: '/v2/portfolio', label: 'Portfolio' },
  { path: '/v2/accounts', label: 'Accounts' },
  { path: '/v2/account?id=DEMO-ACC-000188', label: 'Account (renewal due)' },
  { path: '/v2/account?id=DEMO-ACC-000404', label: 'Account (declines)' },
  { path: '/v2/account?id=DEMO-ACC-000005', label: 'Account (not assessed)' },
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
        if (width === 1440) expect(await sidebarWidth(page), `${label}: sidebar`).toBe(264);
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
