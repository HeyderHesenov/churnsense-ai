/**
 * The words of V2.5, release 1, in the public demo: a build has them, or the words of
 * before, and never both. The files the server gives a browser are searched, all of them,
 * and the pages that say the words are read in Azerbaijani and Russian. The run is told
 * which build it checks by the variable the build was made with.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { AFTER, BEFORE, found } from '../src/test/words';
import { ONE_FILE } from './demoDay';
import { expect, settled, test } from './fixtures';
import { rememberLanguage } from './languages';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
/** What ``scripts/e2e_server.py --public-v2`` serves. */
const ASSETS = join(import.meta.dirname, '../../build/public-v2/assets');

/** One built file, by a name ``readdirSync`` gave. */
// eslint-disable-next-line security/detect-non-literal-fs-filename
const built = (name: string) => readFileSync(join(ASSETS, name), 'utf8');

test('the built files hold one wording only', async ({ request }) => {
  const names = readdirSync(ASSETS).filter((name) => name.endsWith('.js'));
  // The folder is the one served: a file of it comes back byte for byte.
  const served = await request.get(`/assets/${names[0] ?? ''}`);
  expect(await served.text()).toBe(built(names[0] ?? ''));
  const text = names.map(built).join('\n');
  expect(found(OPEN ? BEFORE : AFTER, text)).toEqual([]);
  expect(found(OPEN ? AFTER : BEFORE, text)).toEqual((OPEN ? AFTER : BEFORE).map(String));
});

const main = (page: Page) => page.getByRole('main');

const SAID = {
  az: OPEN
    ? {
        enrollment: 'Hesabların qoşulması',
        links: 'Tapşırıqlar və nəticələr, zaman ardıcıllığı ilə',
        file: 'Yoxlamaq üçün CSV faylı seç',
      }
    : {
        enrollment: 'Qeydiyyat',
        links: 'Tapşırıqlar və nəticələr, zamanda',
        file: 'Yoxlamaq üçün CSV faylı seçin',
      },
  ru: OPEN
    ? {
        enrollment: 'Набор',
        links: 'Задачи и исходы во времени',
        file: 'Выбрать CSV-файл для проверки',
      }
    : {
        enrollment: 'Включение',
        links: 'Задачи и исходы во времени',
        file: 'Выберите CSV-файл для проверки',
      },
};

for (const lang of ['az', 'ru'] as const) {
  test(`Measure and Data Hub say the words of their release in ${lang}`, async ({ page }) => {
    await rememberLanguage(page, lang);
    // One page while the release is closed, and a part of its own for each when it is open.
    for (const [tab, words] of [
      ['experiments', SAID[lang].enrollment],
      ['outcomes', SAID[lang].links],
    ] as const) {
      await page.goto(`/v2/measure?tab=${tab}`);
      await settled(page);
      await expect(main(page).getByText(words, { exact: true })).toBeVisible();
      expect(found(OPEN ? BEFORE : AFTER, await main(page).innerText())).toEqual([]);
    }
    await page.goto(ONE_FILE);
    await settled(page);
    await expect(page.getByLabel(SAID[lang].file, { exact: true })).toBeAttached();
    expect(found(OPEN ? BEFORE : AFTER, await main(page).innerText())).toEqual([]);
  });
}
