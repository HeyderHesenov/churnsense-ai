/**
 * The Data Hub of V2.5, release 2, in the public demo: seven files checked together. Its files
 * are the site's own small download, sent back as a reader would, whole or with one thing broken;
 * every figure is held against the answer that came and against the files themselves. What is
 * refused before it is sent, what a late answer may not do, the keyboard, and the look of every
 * part while it is empty, loading, failed and ready.
 */
import type { Locator, Page } from '@playwright/test';
import { HISTORY } from './demoDay';
import { expect, hold, press, settled, test } from './fixtures';
import {
  englishInAzerbaijani,
  LANGS,
  latinWords,
  rememberLanguage,
  sidewaysInside,
} from './languages';
import { wearsItNow, wearsTheLook } from './look';
import { count as sentCount, recordApi, type Schemas } from './publicV2';
import { unzip } from './zip';

test.skip(!HISTORY, 'release 2 is closed in this build');
// Every test has its own visitor and files.
test.describe.configure({ mode: 'parallel' });

type Answer = Schemas['FilesCheckResponse'];
const FILES = '/api/v2/imports/files';
const EXAMPLE = '/api/v2/imports/example';
const PAGE = '/v2/data-hub';
const NAMES = [
  ...['accounts', 'subscriptions', 'usage_weekly', 'invoices'],
  ...['support_tickets', 'account_events', 'nps_surveys'],
] as const;
type Name = (typeof NAMES)[number];
/** The parts after the files, by what their tab is called. */
const PARTS = [/^Check result/, /^What it supports/, /^Tables and links/] as const;

const count = (n: number) => n.toLocaleString('en-US');
/** "99.6" and "100", as the page writes the server's "99.6" and "100.0". */
const share = (percent: string) => `${percent.replace(/^(0|100)\.0$/, '$1')}%`;

/** What a reader sees standing past the edge of the part it is in: a label that does not wrap
 *  leaves its card without making the window any wider. */
const pastTheEdge = (page: Page) =>
  page.getByRole('tabpanel').evaluate((panel) => {
    const edge = panel.getBoundingClientRect().right;
    const hidden = new Set<Element>();
    return Array.from(panel.querySelectorAll<HTMLElement>('*')).flatMap((el) => {
      const clipped = getComputedStyle(el).clipPath.includes('inset(50%');
      if (clipped || (el.parentElement && hidden.has(el.parentElement))) hidden.add(el);
      if (hidden.has(el) || !el.checkVisibility({ visibilityProperty: true })) return [];
      const box = el.getBoundingClientRect();
      if (box.width <= 2 || box.right <= edge + 1) return [];
      return `${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 40)}"`;
    });
  });
async function fits(page: Page, at: string): Promise<void> {
  expect.soft(await sidewaysInside(page), `${at}: scrolls inside`).toEqual([]);
  expect.soft(await pastTheEdge(page), `${at}: past the edge`).toEqual([]);
}

type Upload = { name: string; mimeType: string; buffer: Buffer };
const upload = (name: string, body: Buffer | string): Upload => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(body),
});

/** The small example files as the site gives them, by name. */
async function sample(page: Page): Promise<Record<Name, string>> {
  const answer = await page.request.get(`${EXAMPLE}/files`);
  expect(answer.status()).toBe(200);
  const files = unzip(await answer.body());
  expect([...files.keys()].sort()).toEqual(NAMES.map((name) => `${name}.csv`).sort());
  return Object.fromEntries(
    [...files].map(([name, body]) => [name.replace('.csv', ''), body.toString('utf8')]),
  ) as Record<Name, string>;
}
const uploads = (files: Partial<Record<Name, string>>) =>
  Object.entries(files).map(([name, body]) => upload(`${name}.csv`, body));
/** ``csv`` with one column called another name. None of the download's headers is quoted. */
function renamed(csv: string, column: string, as: string): string {
  const [header = '', ...rows] = csv.split('\n');
  const names = header.trimEnd().split(',');
  expect(names).toContain(column);
  return [names.map((name) => (name === column ? as : name)).join(','), ...rows].join('\n');
}

const drop = (page: Page) => page.getByLabel('Choose one or more CSV files', { exact: true });
const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name });
const rowOf = (page: Page, name: Name) =>
  page
    .getByRole('table', { name: 'Seven files and their state' })
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name }) });
const where = (page: Page) => page.getByRole('region', { name: 'Where you are' });
const figure = (page: Page, name: string): Locator =>
  page.getByRole('region', { name: 'Key figures' }).locator('div').filter({ hasText: name });

async function open(page: Page, more = ''): Promise<void> {
  await page.goto(`${PAGE}${more}`);
  await settled(page);
}

/** What ``act`` makes the page ask the server, and its answer once the page shows it. */
async function answerTo(page: Page, act: () => Promise<unknown>): Promise<Answer> {
  const next = page.waitForResponse((r) => [FILES, EXAMPLE].includes(new URL(r.url()).pathname));
  await act();
  const answer = await next;
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as Answer;
  await settled(page);
  return body;
}

/** Every figure of the three parts is the answer's; what was not checked is not a zero. */
async function shows(page: Page, { result, files }: Answer): Promise<void> {
  if (!result) throw new Error('no result to show');
  await press(tab(page, PARTS[0]));
  await expect(figure(page, 'Rows read')).toContainText(count(result.rows));
  await expect(figure(page, 'Problems found')).toContainText(count(result.problems));
  await expect(figure(page, 'Weeks of history')).toContainText(String(result.weeks));
  const checks = page.getByRole('table', { name: 'Data checks' }).getByRole('row');
  await expect(checks).toHaveCount(result.checks.length + 1);
  for (const [i, { found, state, missing }] of result.checks.entries()) {
    const row = checks.nth(i + 1);
    await expect(row.getByRole('cell').nth(1)).toHaveText(found === null ? '—' : count(found));
    if (state === 'not_checked') await expect(row).toContainText('Not checked. Needs');
    for (const name of missing) await expect(row).toContainText(name);
  }
  await press(tab(page, PARTS[1]));
  const VERDICTS = {
    ready: 'Ready',
    with_care: 'With care',
    pilot_only: 'Pilot only',
    not_enough: 'Not enough data',
    waiting: 'Waiting',
  };
  const supports = page.getByRole('list', { name: 'What this data can support' });
  for (const [i, { verdict }] of result.supports.entries())
    await expect(supports.locator(':scope > li').nth(i)).toContainText(VERDICTS[verdict]);
  await press(tab(page, PARTS[2]));
  const read = page.getByRole('table', { name: 'Files read' });
  for (const { file, rows, column_count: columns, repeated } of files) {
    const row = read.getByRole('row').filter({ has: page.getByRole('rowheader', { name: file }) });
    await expect(row.getByRole('cell').nth(0)).toHaveText(count(rows));
    await expect(row.getByRole('cell').nth(1)).toContainText(String(columns));
    await expect(row.getByRole('cell').nth(2)).toContainText(count(repeated));
    const link = result.links.find((each) => each.file === file);
    if (link) await expect(row.getByRole('cell').nth(3)).toContainText(share(link.percent));
  }
}

test('it opens with no file and sends nothing; each part says how to begin', async ({ page }) => {
  const sent = recordApi(page);
  for (const part of ['files', 'checks', 'supports', 'tables']) {
    await open(page, `?tab=${part}`);
    await expect(
      page.getByText(
        part === 'files' ? 'Add the two required files to begin.' : 'No file has been added',
      ),
    ).toBeVisible();
    await expect(page.getByText(/prototype/i)).toHaveCount(0);
  }
  expect(sentCount(sent, 'POST', FILES) + sentCount(sent, 'GET', EXAMPLE)).toBe(0);
  await press(page.getByRole('button', { name: 'Add the first file' }));
  await expect(page).toHaveURL(PAGE);
});

test('the example: every figure is the server’s, and each choice is asked and kept', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await open(page);
  const first = await answerTo(page, () =>
    press(page.getByRole('button', { name: 'Use the seven example files' })),
  );
  expect(first.example).toBe(true);
  await expect(where(page)).toBeFocused();
  await expect(where(page)).toContainText('Two checks need your choice.');
  await shows(page, first);
  await press(tab(page, PARTS[0]));
  await expect(page.getByText('Ready for cohorts. Two checks need your choice.')).toBeVisible();
  const ordered = await answerTo(page, () =>
    press(page.getByRole('button', { name: 'Day first', exact: true })),
  );
  expect(ordered.choices).toMatchObject({ date_order: 'day_first', negative_amounts: null });
  await expect(page.getByText('One check needs your choice.')).toBeVisible();
  const both = await answerTo(page, () =>
    press(page.getByRole('button', { name: 'Treat as refund' })),
  );
  expect(both.choices.waiting).toEqual([]);
  await expect(page.getByText('Both choices are made.')).toBeVisible();
  await shows(page, both);
  // The part shown is in the address; the files are not, so they go with the page.
  await expect(page).toHaveURL(`${PAGE}?tab=tables`);
  await page.reload();
  await settled(page);
  await expect(page.getByText('No file has been added')).toBeVisible();
});

test('the small example is downloaded from the page and sent back', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const begun = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download a small part of them to try' }).click();
  const download = await begun;
  expect(download.suggestedFilename()).toBe('churnsense-example-files.zip');
  const parts: Buffer[] = [];
  for await (const part of await download.createReadStream()) parts.push(part as Buffer);
  const files = unzip(Buffer.concat(parts));
  const answer = await answerTo(page, () =>
    drop(page).setInputFiles([...files].map(([name, body]) => upload(name, body))),
  );
  expect(answer.example).toBe(false);
  // Counted in the files themselves: no cell of theirs holds a line break.
  const lines = [...files.values()].map((body) => body.toString('utf8').trim().split('\n'));
  expect(answer.result?.rows).toBe(lines.reduce((sum, { length }) => sum + length - 1, 0));
  expect(answer.result?.checks.filter(({ found }) => !found)).toEqual([]);
  await expect(where(page)).toContainText('7 of 7 files added');
  await shows(page, answer);
});

for (const name of NAMES) {
  test(`${name}: added, mapped by the reader, checked and discarded`, async ({ page }) => {
    test.setTimeout(60_000);
    const files = await sample(page);
    const required = { accounts: files.accounts, subscriptions: files.subscriptions };
    const needed = name in required;
    await open(page);
    const whole = await answerTo(page, () =>
      drop(page).setInputFiles(uploads({ ...required, [name]: files[name] })),
    );
    await expect(rowOf(page, name)).toContainText(/Matched|Your choice/);
    const contract = whole.files.find(({ file }) => file === name)?.contract ?? [];
    const field = contract.find((each) => each.required && each.name !== 'account_id');
    const column = field?.name ?? 'account_id';

    // The same file, one column of it called something nobody could guess: it replaces the first.
    const replaced = await answerTo(page, () =>
      rowOf(page, name)
        .getByLabel(`Replace ${name}`, { exact: true })
        .setInputFiles(upload('export.csv', renamed(files[name], column, 'zzz'))),
    );
    expect(replaced.blocked_by).toEqual(needed ? [name] : []);
    await expect(rowOf(page, name)).toContainText('To fix');
    await press(rowOf(page, name).getByRole('button', { name: `See what to fix in ${name}` }));
    const detail = page.getByRole('group', { name, exact: true });
    await expect(detail.locator('summary').first()).toBeFocused();
    await expect(detail).toContainText('have no column yet');
    await detail.getByRole('combobox', { name: /^zzz/ }).selectOption(column);
    const mapped = await answerTo(page, () =>
      press(detail.getByRole('button', { name: 'Check the file with this mapping' })),
    );
    // Read through the mapping it is the file it was.
    expect(mapped.result).toEqual(whole.result);
    await shows(page, mapped);

    await press(tab(page, /^Files/));
    await press(page.getByRole('button', { name: `Remove ${name}`, exact: true }));
    await expect(page.getByText(`${name} was removed.`)).toBeVisible();
    await expect(rowOf(page, name)).toContainText('Waiting');
    await expect(page.getByLabel(`Choose ${name}`, { exact: true })).toBeFocused();
    await settled(page);
  });
}

test('a file that does not link names the wrong column, and the right one', async ({ page }) => {
  const files = await sample(page);
  // The accounts' own IDs in a column of another name, and something else under account_id.
  const [header = '', ...rows] = files.nps_surveys.trim().split(/\r?\n/);
  const at = header.split(',').indexOf('account_id');
  const wrong = [
    `${header},customer code`,
    ...rows.map((row) => {
      const cells = row.split(',');
      const id = cells[at] ?? '';
      return [...cells.map((cell, i) => (i === at ? `CRM/${id}` : cell)), id].join(',');
    }),
  ].join('\n');
  await open(page);
  const answer = await answerTo(page, () =>
    drop(page).setInputFiles(
      uploads({
        accounts: files.accounts,
        subscriptions: files.subscriptions,
        nps_surveys: wrong,
      }),
    ),
  );
  const link = answer.result?.links.find(({ file }) => file === 'nps_surveys');
  expect(link).toMatchObject({ state: 'not_linked', better_column: { name: 'customer code' } });
  await press(page.getByRole('button', { name: 'See what to fix in nps_surveys' }));
  const detail = page.getByRole('group', { name: 'nps_surveys', exact: true });
  await expect(detail).toContainText('its column account_id holds other IDs');
  await expect(detail).toContainText('in its column customer code: read the account from there');
  await detail.getByRole('combobox', { name: /^account_id/ }).selectOption('');
  await detail.getByRole('combobox', { name: /^customer code/ }).selectOption('account_id');
  const mended = await answerTo(page, () =>
    press(detail.getByRole('button', { name: 'Check the file with this mapping' })),
  );
  expect(mended.result?.links.find(({ file }) => file === 'nps_surveys')?.state).toBe('whole');
});

test('what cannot be taken is told before anything is sent', async ({ page }) => {
  const sent = recordApi(page);
  await open(page);
  await drop(page).setInputFiles([
    upload('customers.csv', 'a\n1\n'),
    upload('accounts.xlsx', 'a'),
    upload('invoices.csv', 'a\n1\n'),
    upload('INVOICES.CSV', 'a\n2\n'),
    upload('Nps_Surveys.CSV', 'a\n1\n'),
  ]);
  for (const words of [
    'customers.csv was not added: its name is not one of the seven.',
    'accounts.xlsx was not added: it is not a CSV file.',
    'Two files named invoices came together, so neither was added.',
  ])
    await expect(page.getByText(words)).toBeVisible();
  await expect(where(page)).toContainText('1 of 7 files added');
  await expect(rowOf(page, 'nps_surveys')).toContainText('Added');
  await expect(rowOf(page, 'invoices')).toContainText('Waiting');
  // Any name will do in a file's own row, but one file is not two of them.
  const mine = upload('my export.csv', 'a\n1\n');
  await page.getByLabel('Choose invoices', { exact: true }).setInputFiles(mine);
  await expect(rowOf(page, 'invoices')).toContainText('Added');
  await drop(page).setInputFiles(upload('usage_weekly.csv', Buffer.alloc(5 * 1_048_576, 'x')));
  await expect(page.getByText(/^Nothing was added: together the files would be/)).toContainText(
    'the limit is 5 MB',
  );
  await expect(where(page)).toContainText('2 of 7 files added');
  await wearsTheLook(page, 'refused files');
  expect(sentCount(sent, 'POST', FILES)).toBe(0);
});

test('the example and the reader’s own files are never held together', async ({ page }) => {
  test.setTimeout(60_000);
  const files = await sample(page);
  await open(page);
  await answerTo(page, () =>
    press(page.getByRole('button', { name: 'Use the seven example files' })),
  );
  // Refused as it is, the file closes nothing.
  await drop(page).setInputFiles(upload('customers.csv', 'a\n1\n'));
  await expect(where(page)).toContainText('7 of 7 files added');
  await drop(page).setInputFiles(upload('accounts.csv', files.accounts));
  await expect(
    page.getByText('The example is closed. From here on only your own files are checked.'),
  ).toBeVisible();
  await expect(where(page)).toContainText('1 of 7 files added');
  await expect(where(page)).toContainText('One required file is missing: subscriptions.');
  const own = await answerTo(page, () =>
    drop(page).setInputFiles(upload('subscriptions.csv', files.subscriptions)),
  );
  expect(own.example).toBe(false);
  expect(own.missing_files).toHaveLength(5);
  await shows(page, own);
});

test('discarded, everything goes and the reader stands at the files; a late answer changes nothing', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const files = await sample(page);
  const both = uploads({ accounts: files.accounts, subscriptions: files.subscriptions });
  await open(page);
  const files2 = page.getByRole('heading', { level: 2, name: 'Files', exact: true });
  await drop(page).setInputFiles(both[0] ?? []);
  await press(page.getByRole('button', { name: 'Discard the files' }));
  await expect(files2).toBeFocused();

  // Discarded while the answer is on its way: it comes to nothing.
  const release = await hold(page, (url) => url.pathname === FILES);
  await drop(page).setInputFiles(both);
  await expect(where(page)).toContainText('Checking the files.');
  const gone = page.waitForEvent('requestfailed', (r) => new URL(r.url()).pathname === FILES);
  await page.getByRole('button', { name: 'Discard the files' }).click();
  await gone;
  release();
  await expect(files2).toBeFocused();
  await expect(where(page)).toContainText('0 of 7 files added');

  // From another part as well, with everything in place.
  await answerTo(page, () => drop(page).setInputFiles(both));
  await press(tab(page, PARTS[0]));
  await press(page.getByRole('button', { name: 'Discard now' }));
  await expect(files2).toBeFocused();
  await expect(page).toHaveURL(PAGE);
  for (const part of PARTS) {
    await press(tab(page, part));
    await expect(page.getByText('No file has been added')).toBeVisible();
  }

  // Leaving the page gives the request up.
  await press(tab(page, /^Files/));
  const again = await hold(page, (url) => url.pathname === FILES);
  await drop(page).setInputFiles(both);
  await expect(where(page)).toContainText('Checking the files.');
  const left = page.waitForEvent('requestfailed', (r) => new URL(r.url()).pathname === FILES);
  await page.getByRole('link', { name: 'Accounts', exact: true }).click();
  await left;
  again();
  await settled(page);
  await page.goBack();
  await expect(where(page)).toContainText('0 of 7 files added');
});

test('without an answer the page says so, and asks again when it is told to', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of (503|422)/, /^\/api\/v2\/imports\/example$/);
  let status = 503;
  await page.route(
    (url) => url.pathname === EXAMPLE,
    (route) =>
      status === 200
        ? route.continue()
        : route.fulfill({ status, json: { error: 'refused', detail: 'by a test', problems: [] } }),
  );
  await open(page);
  await press(page.getByRole('button', { name: 'Use the seven example files' }));
  const failed = page.getByRole('alert');
  await expect(failed).toBeVisible();
  await wearsTheLook(page, 'failed');
  for (const part of PARTS) {
    await press(tab(page, part));
    await expect(failed).toBeVisible();
    await wearsTheLook(page, `failed, ${String(part)}`);
  }
  status = 200;
  await answerTo(page, () => press(failed.getByRole('button', { name: 'Try again' })));
  await expect(failed).toHaveCount(0);
  await expect(page.getByText('How the tables link')).toBeVisible();
});

test('it is used with the keyboard alone', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const example = page.getByRole('button', { name: 'Use the seven example files' });
  await example.focus();
  await answerTo(page, () => example.press('Enter'));
  await expect(where(page)).toBeFocused();
  const files = tab(page, /^Files/);
  await files.focus();
  await files.press('ArrowRight');
  const checks = tab(page, PARTS[0]);
  await expect(checks).toBeFocused();
  await checks.press('Enter');
  const why = page.getByRole('table', { name: 'Data checks' }).locator('button[aria-expanded]');
  await why.first().focus();
  await why.first().press('Enter');
  await expect(why.first()).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/can be read as 3 April or as 4 March/)).toBeVisible();
  const day = page.getByRole('button', { name: 'Day first', exact: true });
  await day.focus();
  await answerTo(page, () => day.press('Space'));
  // The choice is made where it stands: the button keeps the reader.
  await expect(day).toBeFocused();
  await press(tab(page, PARTS[1]));
  const reader = page.getByRole('slider', { name: 'Read usage coverage by week' });
  await reader.focus();
  const first = await reader.getAttribute('aria-valuetext');
  await reader.press('ArrowRight');
  await expect(reader).not.toHaveAttribute('aria-valuetext', first ?? '');
});

for (const lang of LANGS) {
  for (const width of [1440, 768, 375, 320] as const) {
    test(`every part fits and wears the look, empty, loading and ready, in ${lang} at ${String(width)} px`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width < 600 ? 812 : 900 });
      await rememberLanguage(page, lang);
      const words = async (at: string) => {
        if (lang === 'az') expect.soft(await englishInAzerbaijani(page), at).toEqual([]);
        if (lang === 'ru') expect.soft(await latinWords(page), at).toEqual([]);
      };
      await open(page);
      const tabs = page.getByRole('tab');
      const every = async (state: string) => {
        for (let i = 0; i < 4; i += 1) {
          // While an answer is held back the page is never at rest, as ``press`` waits for.
          if (state === 'loading') await tabs.nth(i).click();
          else await press(tabs.nth(i));
          const at = `part ${String(i + 1)}, ${state}`;
          if (state === 'loading') await wearsItNow(page, at);
          else await wearsTheLook(page, at);
          await fits(page, at);
          // The reader's own column names, in closed rows too, stand all over the second part:
          // its words are the unit tests'.
          if (i !== 1 || state === 'empty') await words(at);
        }
        await tabs.first().click();
      };
      await every('empty');
      const release = await hold(page, (url) => url.pathname === EXAMPLE);
      await press(page.locator('#files-where button').first());
      await every('loading');
      await answerTo(page, () => {
        release();
        return Promise.resolve();
      });
      await every('the example');

      // The reader's own, with a file to map, one that cannot be read, and every detail open.
      const files = await sample(page);
      await answerTo(page, () =>
        page.locator('input[type="file"][multiple]').setInputFiles([
          ...uploads({
            accounts: files.accounts,
            subscriptions: files.subscriptions,
            usage_weekly: files.usage_weekly,
            invoices: renamed(files.invoices, 'amount', 'zzz'),
          }),
          upload('nps_surveys.csv', Buffer.from([0xff, 0xfe, 0, 1])),
        ]),
      );
      await press(tabs.nth(1));
      const details = page.locator('main details:not([open]) > summary');
      for (let left = await details.count(); left > 0; left = await details.count())
        await details.first().click();
      for (const row of await page.locator('main [role="table"] button[aria-expanded]').all())
        await press(row);
      await wearsTheLook(page, 'every detail open');
      await fits(page, 'every detail open');
      // No word of a drawing leaves the card it stands in.
      await press(tabs.nth(2));
      const out = await page.getByRole('tabpanel').evaluate((panel) =>
        Array.from(panel.querySelectorAll('svg text'))
          .filter((el) => {
            const box = el.getBoundingClientRect();
            const card = (el.closest('section') ?? panel).getBoundingClientRect();
            return box.width > 0 && (box.left < card.left - 0.5 || box.right > card.right + 0.5);
          })
          .map((el) => el.textContent),
      );
      expect.soft(out, 'words past their card').toEqual([]);
    });
  }
}

for (const lang of LANGS) {
  test(`the tabs and the notes fit between the widths above too, in ${lang}`, async ({ page }) => {
    await rememberLanguage(page, lang);
    await open(page);
    // To 1100: the menu opens at 861 and takes 208 of the page.
    for (let width = 320; width <= 1100; width += 12) {
      await page.setViewportSize({ width, height: 812 });
      await fits(page, `${String(width)} px`);
    }
  });
}
