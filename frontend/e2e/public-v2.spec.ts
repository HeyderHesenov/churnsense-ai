/**
 * The public V2 demo as built (``build/public-v2``) and served behind the real public API
 * (``scripts/e2e_server.py --public-v2``): every V2 address opens directly as the public
 * demo, the stateless pages work with no session at all, and the workflow pages start one
 * anonymous session - its cookie set by the server, never readable by the page - and keep
 * it across a reload and a deep link.
 */
import type { components } from '../src/api/v2.schema';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, ONE_FILE, demoDate, skipAhead } from './demoDay';
import { expect, press, settled, test } from './fixtures';
import {
  ask,
  COOKIE,
  count,
  localWords,
  recordApi,
  SESSION,
  sessionCookie,
  STATUS,
  type Schemas,
} from './publicV2';

type AccountPage = components['schemas']['AccountPage'];

/** V2.5, release 1: the workspace has a menu of its own (``public-v2-menu.spec.ts``). */
const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);

const PAGES = [
  {
    path: '/v2/about',
    heading: OPEN ? 'A working demo with made-up customers' : 'Retention workspace demo',
  },
  { path: '/v2/data-hub', heading: 'Data Hub' },
  { path: '/v2/portfolio', heading: 'Portfolio' },
  { path: '/v2/accounts', heading: 'Accounts' },
  ...(HISTORY ? [{ path: '/v2/cohorts', heading: 'How long do customers stay?' }] : []),
  { path: '/v2/actions', heading: 'Retention tasks' },
  { path: '/v2/measure', heading: 'Measure' },
] as const;

async function someAccount(request: import('@playwright/test').APIRequestContext) {
  const list = (await (await request.get('/api/v2/accounts?page_size=1')).json()) as AccountPage;
  const id = list.rows[0]?.account_id ?? '';
  expect(id).not.toBe('');
  return id;
}

test(
  'A: every V2 address opens directly as the public demo, with no local-only words',
  {
    tag: '@engines',
  },
  async ({ page, request }) => {
    test.setTimeout(60_000);
    const account = await someAccount(request);
    const detail = (await (await request.get(`/api/v2/accounts/${account}`)).json()) as {
      account_name: string | null;
    };
    for (const { path, heading } of [
      ...PAGES,
      {
        path: `/v2/account?id=${account}`,
        heading: (detail.account_name ?? account).replace(OPEN ? /^Synthetic / : /^$/, ''),
      },
    ]) {
      const opened = await page.goto(path);
      expect(opened?.status(), path).toBe(200);
      await settled(page);
      await expect(page.getByRole('heading', { level: 1 }), path).toContainText(heading);
      // The public demo's own sidebar card, or menu, never the local preview's.
      const card = OPEN
        ? page.getByRole('complementary', { name: 'Navigation' })
        : page.getByRole('region', { name: 'Public demo' });
      await expect(card, path).toBeVisible();
      await expect(card.getByRole('link', { name: 'About this demo' })).toHaveAttribute(
        'href',
        '/v2/about',
      );
      expect(await localWords(page), path).toEqual([]);
    }
    // The About page says what the demo is, point by point.
    await page.goto('/v2/about');
    await settled(page);
    if (OPEN) {
      const main = page.locator('main');
      for (const said of [
        'every account is synthetic data',
        'checked and then deleted',
        ...(HISTORY
          ? [
              'Use synthetic or test files only.',
              'up to seven that link by account ID',
              'never become part of Portfolio or any other page',
            ]
          : [
              'Use a synthetic or test file only.',
              'never becomes part of Portfolio or any other page',
            ]),
        'kept apart from other visitors',
        'erased after 30 minutes without use, after four hours at most, or if the service restarts',
        'There is no account to create.',
      ]) {
        await expect(main).toContainText(said);
      }
      return;
    }
    const about = page.getByRole('list', { name: 'How this demo works' });
    await expect(about).toContainText('generated synthetic data, not real customer records');
    await expect(about).toContainText('checked and discarded, never imported or stored');
    await expect(about).toContainText('separate workspace for each session');
    await expect(about).toContainText('temporary SQLite database on memory-backed storage');
    await expect(about).toContainText('no sign-in, account, organization or tenant');
  },
);

for (const entry of ['/', '/v2']) {
  test(`A: ${entry} opens the Portfolio, asking nothing of the dashboard and starting no session`, async ({
    page,
    context,
  }) => {
    // From somewhere: not every engine keeps the empty first page of a tab as a place to go back to.
    await page.goto('/v2/about');
    await settled(page);
    const sent = recordApi(page);
    const opened = await page.goto(entry);
    // The server answers with the public build's shell; the build replaces it with the Portfolio.
    expect(opened?.status()).toBe(200);
    await page.waitForURL('**/v2/portfolio');
    await settled(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Portfolio');
    const card = OPEN
      ? page.getByRole('complementary', { name: 'Navigation' })
      : page.getByRole('region', { name: 'Public demo' });
    await expect(card.getByRole('link', { name: 'About this demo' })).toBeVisible();
    // The overview's own requests are never sent: / is no dashboard page here.
    expect(sent.filter((s) => !s.path.startsWith('/api/v2/'))).toEqual([]);
    expect(count(sent, 'POST', SESSION)).toBe(0);
    expect(await sessionCookie(context)).toBeNull();
    // The entry was replaced, not added: Back goes to where the visitor was, never returning to
    // be sent on.
    await page.goBack();
    await expect(page).toHaveURL('/v2/about');
  });
}

test('A: the dashboard pages stay, secondary, the overview at /overview, their API working', async ({
  page,
  request,
}) => {
  for (const path of ['/explorer', '/performance', '/overview']) {
    const opened = await page.goto(path);
    expect(opened?.status(), path).toBe(200);
    await settled(page);
  }
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Where retention risk');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.locator('a[href="/"]')).toHaveCount(0);
  await expect(nav.locator('a[href="/overview"][aria-current="page"]')).toHaveCount(1);
  await expect(nav.locator('a[href="/explorer"]')).toHaveCount(1);
  await expect(page.locator('a[href="/"]')).toHaveCount(0);
  const group = nav.getByRole('group', { name: OPEN ? 'SaaS workspace' : 'V2 Prototype' });
  await expect(
    group.getByText(OPEN ? 'Back to SaaS workspace' : 'demo', { exact: true }),
  ).toBeVisible();
  await expect(group.getByText('local', { exact: true })).toHaveCount(0);
  // A V1 page keeps its own footer, not the demo's.
  await expect(page.getByRole('region', { name: 'Public demo' })).toHaveCount(0);
  // The dashboard's API is served beside the demo's.
  for (const path of ['/api/ready', '/api/model-info']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('A: an address no page has is the demo’s Not found, its way back the Portfolio', async ({
  page,
  guard,
}) => {
  guard.allowConsole(/status of 404/, /^\/no-such-page$/);
  const opened = await page.goto('/no-such-page');
  expect(opened?.status()).toBe(404);
  await settled(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('There is no demo page here');
  await expect(
    page.locator('main').getByRole('link', { name: 'Portfolio', exact: true }),
  ).toHaveAttribute('href', '/v2/portfolio');
  await expect(page.locator('a[href="/"]')).toHaveCount(0);
});

test('B: the stateless pages work without a session, and start none', async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(60_000);
  const sent = recordApi(page);
  const account = await someAccount(request);
  for (const path of ['/v2/about', '/v2/portfolio', '/v2/accounts', `/v2/account?id=${account}`]) {
    await page.goto(path);
    await settled(page);
  }
  // The account page offers its tasks; it asks for none until the visitor does. In release 1
  // it reads them from the shared copy, which opens nothing.
  const offer = OPEN ? /^All tasks of this account/ : 'Show retention tasks';
  await expect(
    OPEN ? page.getByText(offer) : page.getByRole('button', { name: offer }),
  ).toBeVisible();

  // The Data Hub checks a synthetic file in memory and keeps nothing of it.
  const before = await (await request.get('/api/v2/portfolio/summary')).text();
  const missing = 'DEMO-ACC-999999';
  expect((await request.get(`/api/v2/accounts/${missing}`)).status()).toBe(404);
  await page.goto(ONE_FILE);
  await settled(page);
  await expect(page.getByText('Use synthetic or test files only')).toBeVisible();
  const csv = `account_external_id,as_of_date,status,mrr,currency\n${missing},2026-10-31,active,10.50,USD\n`;
  await page.getByLabel('Choose a CSV file to check', { exact: true }).setInputFiles({
    name: 'synthetic-accounts.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText('Every row passed')).toBeVisible();
  // Not imported: the portfolio and its accounts are exactly as they were.
  expect(await (await request.get('/api/v2/portfolio/summary')).text()).toBe(before);
  expect((await request.get(`/api/v2/accounts/${missing}`)).status()).toBe(404);

  // Every request those pages sent worked without a session, and none asked for one.
  expect(sent.filter((s) => s.path.startsWith('/api/v2/'))).not.toEqual([]);
  expect(sent.filter((s) => s.path.startsWith('/api/v2/') && s.status !== 200)).toEqual([]);
  expect(count(sent, 'POST', SESSION)).toBe(0);
  if (!OPEN) expect(count(sent, 'GET', /^\/api\/v2\/workflow\//)).toBe(0);
  expect(await sessionCookie(context)).toBeNull();
});

test('C: a workflow deep link shows the demo workspace, and one session is kept across a reload and another deep link', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const sent = recordApi(page);
  const status = page.waitForResponse((r) => new URL(r.url()).pathname === STATUS);
  await page.goto('/v2/actions');
  await settled(page);
  const answer = await status;
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as { mode: string; workspace_isolation: string };
  expect(body.mode).toBe('public_demo');
  expect(body.workspace_isolation).toBe('per_session');
  const whose = OPEN
    ? ['Demo workspace, acting as Demo reviewer.', 'ChurnSense sends nothing to a customer']
    : ['Demo workspace', 'Acting as Demo reviewer', 'Your anonymous demo workspace.'];
  for (const words of whose) await expect(page.locator('main')).toContainText(words);

  const date = demoDate(page);
  const first = await date.innerText();
  if (OPEN) {
    // Reading opened none; the first change does (public-v2-reading.spec.ts).
    expect(count(sent, 'POST', SESSION)).toBe(0);
    expect(await sessionCookie(context)).toBeNull();
    await skipAhead(page);
    await expect(date).not.toHaveText(first);
  }
  // One session, made once (201), however many workflow reads the page sent.
  expect(sent.filter((s) => s.path === SESSION)).toEqual([
    { method: 'POST', path: SESSION, status: 201 },
  ]);
  const cookie = await sessionCookie(context);
  expect(cookie, `the ${COOKIE} cookie`).not.toBeNull();
  expect(cookie?.attributes).toMatchObject({
    name: COOKIE,
    domain: '127.0.0.1', // host-only: no Domain attribute
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Strict',
  });
  // The page itself can never read it.
  expect(await page.evaluate(() => document.cookie)).toBe('');

  // The workspace's own state: the date moved here stays moved.
  const before = await date.innerText();
  await skipAhead(page);
  await expect(date).not.toHaveText(before);
  const moved = await date.innerText();

  await page.reload();
  await settled(page);
  await expect(date).toHaveText(moved);
  await page.goto('/v2/measure');
  await settled(page);
  await expect(date).toHaveText(moved);

  // Kept (200), or not even asked for again, never made again, and the same cookie throughout.
  expect(sent.filter((s) => s.path === SESSION).map((s) => s.status)).toEqual(
    OPEN ? [201] : [201, 200, 200],
  );
  expect(cookie?.same(await sessionCookie(context))).toBe(true);
  expect(await localWords(page)).toEqual([]);
});

/**
 * What may not change with a release: an address somebody keeps, a code the API is sent and a
 * column of somebody's file. CI runs this on a build with release 1 closed and on one with it
 * open, against the same lists, so the two are the same; ``OPEN`` stands only where the release
 * brings an address of its own.
 */
const ADDRESSES = [
  ...['/', '/overview', '/explorer', '/patterns', '/performance'],
  ...['/explainability', '/customer', '/simulator', '/batch'],
  ...['/v2', '/v2/about', '/v2/data-hub', '/v2/portfolio', '/v2/accounts', '/v2/account'],
  ...['/v2/actions', '/v2/measure'],
];
/** What each release adds: a page where it is open, and no page where it is not. */
const NEW_ADDRESSES = [
  { address: '/v2/actions/task', open: OPEN },
  { address: '/v2/cohorts', open: HISTORY },
];
const COLUMNS = [
  ...['account_external_id', 'as_of_date', 'status', 'mrr', 'currency', 'account_name'],
  ...['customer_since', 'renewal_date', 'canceled_at', 'cancellation_reason', 'segment'],
  ...['company_size_band', 'industry', 'active_users', 'seats_purchased', 'sessions_30d'],
  ...['key_actions_30d', 'last_activity_at', 'usage_period_start', 'usage_period_end'],
];

test('the addresses are the same in either build, but for the release’s own', async ({
  page,
  guard,
}) => {
  test.setTimeout(90_000);
  guard.allowConsole(/status of 404/, /^\/v2\/(actions\/task|cohorts)$/);
  const led = new Set<string>();
  await page.goto('/v2/accounts');
  await settled(page);
  const { rows } = await ask<Schemas['AccountPage']>(page, '/api/v2/accounts?page_size=1');
  const one = rows[0]?.account_id ?? '';
  const nowhere = page.getByRole('heading', { level: 1, name: /There is no demo page here/ });
  for (const address of ADDRESSES) {
    // An account's page is opened with one, as from the list.
    await page.goto(address === '/v2/account' ? `${address}?id=${one}` : address);
    await settled(page);
    await expect(nowhere, address).toHaveCount(0);
    const links = await page
      .locator('a[href^="/"]')
      .evaluateAll((all) => all.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    for (const path of links) led.add(path);
  }
  // Nor does any of these pages lead to an address the lists do not name.
  // The links that are a file: the customers as CSV, whose columns are the API's, and with
  // release 2 the small example of the seven files.
  const added = NEW_ADDRESSES.filter(({ open }) => open).map(({ address }) => address);
  const files = ['/api/customers/export', ...(HISTORY ? ['/api/v2/imports/example/files'] : [])];
  const known = [...ADDRESSES, ...added, ...files];
  expect([...led].filter((path) => !known.includes(path))).toEqual([]);
  for (const { address, open } of NEW_ADDRESSES) {
    await page.goto(address);
    await settled(page);
    await expect(nowhere, address).toHaveCount(open ? 0 : 1);
  }
});

test('the codes sent to the API are the same in either build', async ({ page }) => {
  test.setTimeout(60_000);
  const asked: URL[] = [];
  const bodies: unknown[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (request.method() === 'GET') asked.push(url);
    else if (url.pathname.startsWith('/api/v2/workflow/')) bodies.push(request.postDataJSON());
  });
  /** What the page asked ``path`` for, under each of ``keys``. */
  const codes = (path: string, ...keys: string[]) =>
    asked
      .filter((url) => url.pathname === path)
      .map((url) => keys.map((key) => url.searchParams.getAll(key).sort().join()));

  const levels = 'level=attention&level=watch&level=no_signals&level=not_assessed';
  const statuses = 'status=active&status=canceled&status=past_due&status=paused&status=trialing';
  for (const sort of ['mrr_desc', 'renewal_asc', 'priority']) {
    asked.length = 0;
    await page.goto(
      `/v2/accounts?${levels}&${statuses}&currency=EUR&renewal_within_days=90&sort=${sort}`,
    );
    await settled(page);
    const keys = ['level', 'status', 'currency', 'renewal_within_days', 'sort'];
    expect(codes('/api/v2/accounts', ...keys)).toEqual([
      [
        'attention,no_signals,not_assessed,watch',
        'active,canceled,past_due,paused,trialing',
        ...['EUR', '90', sort],
      ],
    ]);
  }
  for (const status of ['proposed', 'approved', 'in_progress', 'completed', 'dismissed']) {
    asked.length = 0;
    await page.goto(`/v2/actions?status=${status}`);
    await settled(page);
    expect(codes('/api/v2/workflow/tasks', 'status')).toContainEqual([status]);
  }

  // What a person decides about a task, in the API's own words.
  await page.goto('/v2/actions?status=proposed');
  await settled(page);
  await page.getByRole('table').getByRole('link').first().click();
  await settled(page);
  for (const [button, body] of [
    ['Approve', { to_status: 'approved' }],
    ['Start work', { to_status: 'in_progress' }],
  ] as const) {
    bodies.length = 0;
    await press(page.getByRole('button', { name: button, exact: true }));
    await expect.poll(() => bodies).toEqual([body]);
  }
});

test('the columns of a file are the same in either build', async ({ page }) => {
  const csv = (header: readonly string[], row: readonly string[]) => ({
    name: 'accounts.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header.join()}\n${row.join()}\n`),
  });
  const file = page.getByLabel('Choose a CSV file to check', { exact: true });
  await page.goto(ONE_FILE);
  await settled(page);
  // Read by its own names, whole: nothing is left to map.
  const row = [
    ...['A-1', '2026-10-31', 'active', '10.50', 'USD', 'Example', '2025-01-01', '2027-01-01'],
    ...['', '', 'SMB', '1-10', 'Software', '3', '5', '20', '40', '2026-10-30'],
    ...['2026-10-01', '2026-10-31'],
  ];
  expect(row).toHaveLength(COLUMNS.length);
  await file.setInputFiles(csv(COLUMNS, row));
  await expect(page.getByText('Every row passed')).toBeVisible();
  // And each of them can be chosen for a column of another name, in the same order.
  await page.goto(ONE_FILE);
  await settled(page);
  await file.setInputFiles(csv(['a', 'b'], ['1', '2']));
  await expect(page.getByText('Map the required fields')).toBeVisible();
  const choices = await page
    .locator('main select')
    .first()
    .locator('option')
    .evaluateAll((all) => all.map((option) => (option as HTMLOptionElement).value));
  expect(choices.filter(Boolean)).toEqual(COLUMNS);
});
