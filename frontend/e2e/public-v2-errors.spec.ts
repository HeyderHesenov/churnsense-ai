/**
 * The public V2 demo's answers to its session layer's refusals, in the browser: a refused
 * session is started again once and the request sent again once, never in a loop - with V2.5
 * release 1 it is told as ended, and nothing is started; a busy
 * workspace and a spent budget wait for ``Retry-After`` and for the visitor - with release 1 a
 * read has been asked for four times more before a busy workspace is told; no capacity
 * says that nothing was made or saved; a full workspace offers a new session and never
 * takes one by itself. Another 409 keeps its own words. Each in English, Azerbaijani and
 * Russian.
 *
 * The first test's 401 is the real server's (the cookie is cleared); the others are
 * answered by the test (``page.route``) for one path, so each refusal is met exactly when
 * the test needs it.
 */
import type { Locator, Page, Route } from '@playwright/test';
import { expect, press, settled, test, timePasses, type Guard } from './fixtures';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { rememberLanguage, type Lang } from './languages';
import { count, recordApi, SESSION, STATUS, W } from './publicV2';

/** V2.5, release 1: a read opens no session, and nothing starts another unasked. */
const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
const CLOCK = `${W}/clock/advance`;
/** Long past every wait a refusal asks for: what the page would send by itself is sent by then. */
const MINUTE = 60_000;

function refusing(status: number, error: string, retryAfter?: number) {
  return (route: Route) =>
    route.fulfill({
      status,
      json: { error, detail: 'refused by the test', problems: [] },
      headers: retryAfter === undefined ? {} : { 'Retry-After': String(retryAfter) },
    });
}

const at = (path: string) => (url: URL) => url.pathname === path;

/** The browser logs each refused request; these are the ones this file provokes. */
function allowRefusals(guard: Guard): void {
  guard.allowConsole(
    /status of (401|409|429|503|507)/,
    /^\/api\/v2\/(session|workflow\/(status|clock\/advance))$/,
  );
}

async function openActions(page: Page): Promise<void> {
  await page.goto('/v2/actions');
  await settled(page);
}

/** How often the page asks a busy workspace before it says so: with release 1 four times more. */
const ASKED = OPEN ? 5 : 1;

/**
 * The page's own way to that notice: ``ASKED`` questions, and no notice before the last is
 * refused. ``page.clock`` is installed, so its waits are over here as fast as the page goes.
 */
async function untilBusyIsTold(page: Page, notice: Locator, asked: () => number): Promise<void> {
  for (let n = 1; n < ASKED; n += 1) {
    await expect.poll(asked).toBe(n);
    await expect(notice).toHaveCount(0);
    await page.clock.runFor(900); // too early for the next one, which waits a second or more
    expect(asked()).toBe(n);
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return asked();
      })
      .toBeGreaterThan(n);
  }
  await expect(notice).toBeVisible();
  expect(asked()).toBe(ASKED);
}

const bar = (page: Page) => page.getByRole('region', { name: 'Workflow workspace' });

test('F: a refused session is started again once, and the request is sent again once', async ({
  page,
  context,
  guard,
}) => {
  test.skip(OPEN, 'release 1 tells its end instead (public-v2-reading.spec.ts)');
  allowRefusals(guard);
  const sent = recordApi(page);
  await openActions(page);
  const date = page.getByText(/^Simulated date/);
  const shown = await date.innerText();
  // The session is gone (the cookie is cleared): the next change is refused for it.
  await context.clearCookies();
  await press(page.getByRole('button', { name: 'Move forward' }));
  await expect(date).not.toHaveText(shown);
  expect(sent.filter((s) => s.path === CLOCK).map((s) => s.status)).toEqual([401, 200]);
  expect(sent.filter((s) => s.path === SESSION).map((s) => s.status)).toEqual([201, 201]);
});

test('F: a session refused again is shown, not retried in a loop', async ({ page, guard }) => {
  allowRefusals(guard);
  const sent = recordApi(page);
  await page.route(at(STATUS), refusing(401, 'session_expired'));
  await page.clock.install();
  await page.goto('/v2/actions');
  const alert = page.getByRole('alert').filter({ hasText: 'Your demo session has expired.' });
  await expect(alert).toBeVisible();
  // Nothing more is sent by itself.
  await timePasses(page, MINUTE);
  expect(count(sent, 'GET', STATUS)).toBe(OPEN ? 1 : 2);
  expect(count(sent, 'POST', SESSION)).toBe(OPEN ? 0 : 2);
  const on = OPEN ? 'Start a new demo session' : 'Try again';
  await expect(alert.getByRole('button', { name: on })).toBeEnabled();
});

test('F: a busy workspace waits for Retry-After, then for the visitor', async ({ page, guard }) => {
  allowRefusals(guard);
  const sent = recordApi(page);
  const asked = () => count(sent, 'GET', STATUS);
  await page.route(at(STATUS), refusing(409, 'workspace_busy', 2), { times: ASKED });
  if (OPEN) await page.clock.install();
  await page.goto('/v2/actions');
  const alert = page.getByRole('alert').filter({ hasText: 'Your workspace is busy.' });
  await untilBusyIsTold(page, alert, asked);
  await expect(alert).toContainText('You can try again in');
  const retry = alert.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeDisabled();
  if (OPEN) await timePasses(page, MINUTE); // and nothing more is asked meanwhile
  await expect(retry).toBeEnabled({ timeout: 5_000 });
  expect(asked()).toBe(ASKED);
  await retry.click();
  await expect(bar(page)).toBeVisible();
  expect(asked()).toBe(ASKED + 1);
});

test('F: another conflict keeps its own words', async ({ page, guard }) => {
  allowRefusals(guard);
  await openActions(page);
  await page.route(at(CLOCK), refusing(409, 'conflict'), { times: 1 });
  await press(page.getByRole('button', { name: 'Move forward' }));
  await expect(bar(page)).toContainText('It conflicts with a record that already exists.');
  await expect(page.getByText('Your workspace is busy.')).toHaveCount(0);
});

test('F: too many requests: told to wait, never hammered', async ({ page, guard }) => {
  allowRefusals(guard);
  const sent = recordApi(page);
  await page.route(at(STATUS), refusing(429, 'rate_limited', 3), { times: 1 });
  await page.clock.install();
  await page.goto('/v2/actions');
  const alert = page.getByRole('alert').filter({ hasText: 'Too many requests.' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('You can try again in');
  await expect(alert.getByRole('button', { name: 'Try again' })).toBeDisabled();
  await timePasses(page, MINUTE);
  await expect(alert.getByRole('button', { name: 'Try again' })).toBeEnabled();
  expect(count(sent, 'GET', STATUS)).toBe(1);
});

test('F: no capacity: no workspace made, nothing saved, nothing retried', async ({
  page,
  guard,
}) => {
  allowRefusals(guard);
  const sent = recordApi(page);
  const session = at(SESSION);
  await page.route(session, refusing(503, 'session_capacity_exceeded', 30));
  await page.clock.install();
  await page.goto('/v2/actions');
  // Reading needs no session in release 1: it is the first change that finds no room.
  if (OPEN) {
    await settled(page);
    await press(page.getByRole('button', { name: 'Move forward' }));
  }
  const alert = page.getByRole('alert').filter({ hasText: 'The demo is at capacity.' });
  await expect(alert).toContainText('no workspace was created and nothing was saved');
  await timePasses(page, MINUTE);
  expect(count(sent, 'POST', SESSION)).toBe(1);
  // No workflow request is sent without a session, or no change is.
  if (OPEN) expect(count(sent, 'POST', CLOCK)).toBe(0);
  else expect(count(sent, 'GET', /^\/api\/v2\/workflow\//)).toBe(0);
  await page.unroute(session);

  // Storage unavailable: said as such.
  await page.route(at(STATUS), refusing(503, 'storage_unavailable'), { times: 1 });
  await page.goto('/v2/measure');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Demo workspaces are unavailable.' }),
  ).toContainText('nothing was saved');
});

test('F: a full workspace offers a new session, and never takes one by itself', async ({
  page,
  guard,
}) => {
  allowRefusals(guard);
  const sent = recordApi(page);
  await page.clock.install();
  await openActions(page);
  const date = page.getByText(/^Simulated date/);
  await press(page.getByRole('button', { name: 'Move forward' }));
  await expect(date).not.toContainText('October 31, 2026');
  const moved = await date.innerText();

  await page.route(at(CLOCK), refusing(507, 'workspace_full'), { times: 1 });
  await press(page.getByRole('button', { name: 'Move forward' }));
  const full = bar(page).getByText('Your demo workspace is full.');
  await expect(full).toBeVisible();
  // The workspace is kept as it was: nothing is reset unasked.
  await timePasses(page, MINUTE);
  expect(count(sent, 'DELETE', SESSION)).toBe(0);
  await expect(date).toHaveText(moved);

  // The visitor asks for a new session, and confirms it.
  const offer = bar(page).locator('[data-refusal="workspace_full"]');
  await press(offer.getByRole('button', { name: 'Start a new demo session' }));
  await press(offer.getByRole('button', { name: 'Discard and start again' }));
  await expect(date).toContainText('October 31, 2026');
  expect(
    sent.filter((s) => s.path === SESSION).map((s) => `${s.method} ${String(s.status)}`),
  ).toEqual(['POST 201', 'DELETE 204', ...(OPEN ? [] : ['POST 201'])]);
});

/** The refusals' titles, as each language says them (src/v2/profileMessages.ts). */
const TITLES: Record<Exclude<Lang, 'en'>, Record<string, string>> = {
  az: {
    workspace_busy: 'İş sahəniz məşğuldur.',
    rate_limited: 'Çox sayda sorğu.',
    session_capacity_exceeded: 'Demo tutum həddinə çatıb.',
    workspace_full: 'Demo iş sahəniz doludur.',
    newSession: 'Yeni demo sessiyası başlat',
  },
  ru: {
    workspace_busy: 'Ваша рабочая область занята.',
    rate_limited: 'Слишком много запросов.',
    session_capacity_exceeded: 'Демо достигло предела нагрузки.',
    workspace_full: 'Ваша демо-область заполнена.',
    newSession: 'Начать новую демо-сессию',
  },
};

for (const lang of ['az', 'ru'] as const) {
  test(`F: the refusals in ${lang}`, async ({ page, guard }) => {
    allowRefusals(guard);
    await rememberLanguage(page, lang);
    const words = TITLES[lang];
    const sent = recordApi(page);
    // One route for the whole test, only its answer changes. A route used up (``times: 1``)
    // makes Playwright stop intercepting in the background, and a new route added in that
    // moment is lost with it: the request then reaches the real server.
    let refuse = refusing(409, 'workspace_busy');
    if (OPEN) await page.clock.install();
    await page.route(at(STATUS), (route) => refuse(route));
    for (const [code, status] of [
      ['workspace_busy', 409],
      ['rate_limited', 429],
      ['session_capacity_exceeded', 503],
      ['workspace_full', 507],
    ] as const) {
      refuse = refusing(status, code);
      await page.goto('/v2/actions');
      const alert = page.locator(`[data-refusal="${code}"]`);
      if (code === 'workspace_busy') {
        await untilBusyIsTold(page, alert, () => count(sent, 'GET', STATUS));
      }
      await expect(alert, code).toContainText(words[code] ?? '');
      if (code === 'workspace_full') {
        await expect(alert.getByRole('button', { name: words['newSession'] ?? '' })).toBeVisible();
      }
    }
    // Each page asked once: no refusal was retried by itself, with release 1 but the busy one.
    expect(sent.filter((s) => s.path === STATUS).map((s) => s.status)).toEqual([
      ...Array<number>(ASKED).fill(409),
      429,
      503,
      507,
    ]);
  });
}
