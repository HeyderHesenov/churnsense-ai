/**
 * The test object every spec imports. Besides the page, each test gets a guard
 * that fails it for what no page may ever do, whatever the test itself checks:
 *
 * - an uncaught page error, or a console error the test did not provoke;
 * - a Content-Security-Policy violation;
 * - a request to another origin, or a failed one (navigation and the app's own
 *   cancellation abort requests; those are expected);
 * - the same request sent again by one document while the first is in flight, but for
 *   ``/favicon.svg``, which a full browser asks for by itself
 *   (on the V2 Preview's dev server, a GET repeat is excused when a copy of it
 *   was cancelled, one repeat per cancelled copy: React's StrictMode mounts each
 *   component twice in a dev build, and the first mount's request is aborted as
 *   the second's is sent);
 * - an outcome of a held-out (test or unverified) customer, a figure of a
 *   suppressed group, or a final-evaluation figure in any API response, or an
 *   IBM Telco customer ID in any response or in the final page;
 * - on the public-demo server, a customer of its "dataset" (an ``E2E-`` ID) in
 *   any response or in the final page: that server may know none;
 * - an API request whose body would go unchecked (responseBodies.ts): one that
 *   cannot be read while its document is still shown, or times out; one the shown
 *   document sent that is still in flight when the bounded wait ends; one sent after
 *   the checks began. Every API
 *   request ends in one category of that ledger, counted in the test's attachment
 *   and printed for the run by audit-reporter.ts; a body discarded with its document
 *   (the page navigated on) or with the page, and a redirect, are expected, and
 *   named in the test's annotations too.
 */
import {
  expect,
  test as base,
  type Locator,
  type Page,
  type Request,
  type Route,
} from '@playwright/test';
import type { components } from '../src/api/schema';
import {
  DATASET_PREFIX,
  PUBLIC_PROJECT,
  isPublicV2,
  V2_PROJECT,
  V2_WORKFLOW_PROJECT,
} from './global-setup';
import { AUDIT_ATTACHMENT, ResponseBodies, type Body } from './responseBodies';

export type ErrorResponse = components['schemas']['ErrorResponse'];

/**
 * How long the checks wait for the API requests still in flight when a test ends, so
 * that a response finishing just then is read and checked too; one that never finishes
 * is not waited for past it, and fails the test. A read that a busy workspace refuses is
 * asked again four times, up to 1.5 seconds apart: all of them fit in it.
 */
const SETTLE_MS = 10_000;

/** The widths every page is laid out at: a narrow phone up to a desktop. */
export const WIDTHS = [320, 375, 768, 1024, 1440] as const;

/** The IBM Telco customer-ID format (tests/test_governance.py). */
const DATASET_ID = /\b[0-9]{4}-[A-Z]{5}\b/g;
/** The format hint the ID search box shows: the format, not a customer. */
const ID_FORMAT_HINT = '1234-ABCDE';

/** IBM Telco customer IDs in ``text``, the search box's format hint aside. */
export function datasetIds(text: string): string[] {
  return [...text.matchAll(DATASET_ID)].map(([id]) => id).filter((id) => id !== ID_FORMAT_HINT);
}

export interface Guard {
  /**
   * A console error this test provokes on purpose (a refusal it injects, say):
   * its text, and the path of the address it is about, so the same text about
   * any other address (a missing script, say) still fails the test. ``null``
   * allows it only from a message that names no address (an inline script).
   */
  allowConsole: (text: RegExp, path: RegExp | null) => void;
  /** A request this test makes fail on purpose. */
  allowFailedRequest: (pattern: RegExp) => void;
  /** A policy violation this test provokes on purpose (by its effective directive). */
  allowCspViolation: (directive: string) => void;
}

/** Splits one CSV line into its cells, honouring quotes ("" is a quote inside one). */
export function cells(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line.charAt(i);
    if (quoted && char === '"' && line.charAt(i + 1) === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      out.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  out.push(cell);
  return out;
}

/** Partitions whose customers' outcomes are never shown (src/churnsense/book.py). */
const HELD_OUT = new Set(['test', 'unknown']);
/** All a suppressed cell may say: where it is, how many, and why (SuppressedCell). */
const SUPPRESSED_KEYS = new Set(['row', 'column', 'n', 'reason', 'suppressed']);

function leaksInJson(value: unknown, at: string, found: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      leaksInJson(item, `${at}[${String(index)}]`, found);
    });
    return;
  }
  if (value === null || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  const outcome = record['outcome'];
  if (HELD_OUT.has(String(record['partition'])) && outcome != null && outcome !== 'withheld') {
    found.push(`${at}: a held-out customer's outcome (${JSON.stringify(outcome)})`);
  }
  if (record['suppressed'] === true) {
    const extra = Object.keys(record).filter((key) => !SUPPRESSED_KEYS.has(key));
    if (extra.length > 0) found.push(`${at}: a suppressed group's ${extra.join(', ')}`);
  }
  for (const key of ['test_metrics', 'test_evaluation']) {
    if (record[key] != null) found.push(`${at}.${key} is set`);
  }
  for (const [key, child] of Object.entries(record)) leaksInJson(child, `${at}.${key}`, found);
}

/**
 * What a response body must never hold: a held-out customer's outcome, a
 * suppressed group's figures, a final-evaluation figure (none is recorded for
 * the synthetic model), or an IBM Telco customer ID.
 */
export function leaks({ url, type, text }: Pick<Body, 'url' | 'type' | 'text'>): string[] {
  const found: string[] = [];
  const path = new URL(url).pathname;
  if (datasetIds(text).length > 0) found.push(`${path}: an IBM Telco customer ID`);
  if (type.includes('application/json')) {
    const body: unknown = JSON.parse(text);
    leaksInJson(body, path, found);
    if (path === '/api/performance' && (body as { test?: unknown }).test != null) {
      found.push(`${path}: a test evaluation`);
    }
  } else if (type.includes('text/csv')) {
    const [header = '', ...rows] = text.trim().split(/\r?\n/);
    const columns = cells(header);
    const partition = columns.indexOf('partition');
    const outcome = columns.indexOf('outcome');
    if (partition >= 0 && outcome >= 0) {
      for (const row of rows.map(cells)) {
        if (HELD_OUT.has(row[partition] ?? '') && row[outcome] !== 'withheld') {
          found.push(`${path}: a held-out customer's outcome in the CSV`);
        }
      }
    }
  }
  return found;
}

/** The ``error`` code of an ``ErrorResponse`` body, or what the body was instead. */
function refusal(text: string): string {
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed !== null && typeof parsed === 'object' && 'error' in parsed) {
      return String(parsed.error);
    }
  } catch {
    // not JSON: reported as it is below
  }
  return text.slice(0, 80);
}

/** What ``page.route`` matches: a glob, a pattern or a test of the URL. */
export type Match = string | RegExp | ((url: URL) => boolean);

/** What the document a page shows has asked of the API, answered or not. */
interface Asked {
  /** Which of the page's documents it is: a new one begins when the main frame commits. */
  document: number;
  /** Sent and not ended yet. */
  open: Set<Request>;
  /** How many were ever sent. */
  sent: number;
}
const ASKED = new WeakMap<Page, Asked>();
const isApi = (url: string) => new URL(url).pathname.startsWith('/api/');

/**
 * Keeps account of ``page``'s API requests from now on, for ``settled`` and ``readEnded``.
 * The guard follows the test's own page; a test that opens another follows it itself.
 */
export function follow(page: Page): Asked {
  const asked: Asked = { document: 0, open: new Set(), sent: 0 };
  ASKED.set(page, asked);
  // A new document begins when the main frame commits the address its navigation request
  // asked for. The app writing its state to the address (pushState) fires framenavigated
  // too, but sends no navigation request, so its requests stay in one document.
  let navigation: string | null = null;
  const withoutHash = (url: string) => url.split('#')[0] ?? url;
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame() || withoutHash(frame.url()) !== navigation) return;
    navigation = null;
    asked.document += 1;
    asked.open.clear(); // the document before is gone, and how its requests ended may never be told
  });
  page.on('request', (request) => {
    if (request.isNavigationRequest()) {
      if (request.frame() === page.mainFrame()) navigation = withoutHash(request.url());
    } else if (isApi(request.url())) {
      asked.open.add(request);
      asked.sent += 1;
    }
  });
  const ended = (request: Request) => asked.open.delete(request);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  return asked;
}

function askedBy(page: Page): Asked {
  const asked = ASKED.get(page);
  if (!asked) throw new Error('nobody follows this page: call follow(page) as it is opened');
  return asked;
}

const name = (request: Request) => {
  const { pathname, search } = new URL(request.url());
  return `${request.method()} ${pathname}${search}`;
};

/**
 * How often in a row a page has to be found at rest. An answer is drawn first, and what is
 * drawn may ask the API again: between the two nothing is on its way, and the page is not
 * done. Each look also waits for the page itself, so a busy one is given its time.
 */
const LOOKS = 4;
/** A first explanation takes seconds on a slow runner: the bound of the queue's own tests. */
const REST_MS = 15_000;

/**
 * Waits until ``page`` asks the API nothing, what the test itself holds back aside, and at the
 * same time shows nothing of ``gone``.
 */
async function atRest(page: Page, gone: string, held?: string): Promise<void> {
  const asked = askedBy(page);
  let looks = 0;
  let sent = -1;
  await expect
    .poll(
      async () => {
        const left = await page.locator(gone).count();
        const open = [...asked.open].map(name);
        const waits = open.filter((request) => request !== held);
        if (left > 0) waits.push(`${String(left)} of ${gone}`);
        if (held !== undefined && !open.includes(held)) waits.push(`${held}, to be held`);
        looks = waits.length === 0 && asked.sent === sent ? looks + 1 : 0;
        sent = asked.sent;
        return looks >= LOOKS ? 'at rest' : waits.join(', ') || 'it may ask again';
      },
      { message: 'the page is at rest', intervals: [40], timeout: REST_MS },
    )
    .toBe('at rest');
}

/**
 * The blocks that stand for what is still coming: empty, and hidden from assistive technology.
 * Those of a Skeleton (src/components/ui/States.tsx), and the pair in a row of the retention
 * queue, which asks for its explanations only 300 ms after it shows them. The icon of an empty
 * state, the mark of a verdict and the swatch of a band are hidden too, and stay.
 */
export const PLACEHOLDER = [
  '[role="status"] > span[aria-hidden="true"]:empty',
  '[role="cell"] > span[aria-hidden="true"]:empty + span[aria-hidden="true"]:empty',
].join(', ');
/** What no page has: only its requests are waited for. */
const NOTHING = 'html > html';

/**
 * Waits until the page is as a reader is left with it: it has its heading, every request it
 * sent the API has ended, those that followed from an answer too, and at that same time no
 * placeholder is left. A test of the wait itself uses ``stillLoading``.
 */
export async function settled(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await finished(page);
}

/** ``settled`` for a page whose heading is out of reach, behind an open menu say. */
export async function finished(page: Page): Promise<void> {
  await atRest(page, PLACEHOLDER);
}

/**
 * ``settled`` for a test of the wait itself: the page has read everything but the one answer the
 * test holds back, ``held`` ("POST /api/explain", its query included), and still waits for it.
 * The placeholder of that answer may be there.
 */
export async function stillLoading(page: Page, held: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await atRest(page, NOTHING, held);
}

/**
 * Waits until the page itself is no longer reading ``path`` (with its query), or without one,
 * until it asks the API nothing at all. After a save the page reads again at once. A test that
 * then asks for the same, or saves again sooner than a person could, must come after those
 * reads: the guard below would rightly call its request, or the page's new read, a repeat.
 */
export async function readEnded(page: Page, path?: string): Promise<void> {
  if (path === undefined) {
    await atRest(page, NOTHING);
    return;
  }
  const asked = askedBy(page);
  // Not by one look: after a save the page shows its message and reads again at the same
  // moment, and word of that read may come after the message (Firefox, #120, 2027-01-01).
  let looks = 0;
  await expect
    .poll(
      async () => {
        await page.locator(NOTHING).count();
        const open = [...asked.open].map(name).filter((read) => read === `GET ${path}`);
        looks = open.length === 0 ? looks + 1 : 0;
        return looks >= LOOKS ? 'read' : (open[0] ?? 'it may read it again');
      },
      { message: `the page has read ${path}`, intervals: [40], timeout: REST_MS },
    )
    .toBe('read');
}

/**
 * ``readEnded`` for every tab of the page's visitor. A page alone is waited for as there:
 * ``path``, or all it reads. Tabs have one workspace, and it refuses as busy some of what comes
 * while two of them read it. A page asks again for such a read; a test's own question, or a
 * change, is not repeated.
 */
export async function tabsEnded(page: Page, path?: string): Promise<void> {
  const tabs = page
    .context()
    .pages()
    .filter((tab) => ASKED.has(tab));
  if (tabs.length > 1) for (const tab of tabs) await readEnded(tab);
  else await readEnded(page, path);
}

/**
 * Lets ``ms`` go by for the page while nobody does anything, on its own clock: the test calls
 * ``page.clock.install()`` before it opens the page. What the page has set to happen by itself,
 * a retry say, happens, and what that asks of the API is answered.
 */
export async function timePasses(page: Page, ms: number): Promise<void> {
  await readEnded(page);
  await page.clock.runFor(ms);
  await readEnded(page);
}

/** A person's press: it comes once the page, and each other tab, has read what it had to. */
export async function press(control: Locator, key?: string): Promise<void> {
  await tabsEnded(control.page());
  if (key === undefined) await control.click();
  else await control.press(key);
}

type Segments = components['schemas']['SegmentsResponse'];

/** The suggested cross-tabs, in the order the patterns page offers them (src/pages/patterns/patterns.ts). */
const SUGGESTED = ['Internet × payment', 'Price × tenure', 'Tech support × contract'] as const;

/**
 * Opens the patterns page on the first suggested view that reports a group's churn.
 *
 * The suppression rule may hide every cell of a view on a small synthetic book
 * (the default Contract × tenure loses Two year to the cross-partition rule and
 * the rest to small or complementary groups), so a test of a reported group must
 * find one rather than assume the default shows it.
 */
export async function openReported(page: Page): Promise<Segments> {
  const isSegments = (r: { url(): string }) => new URL(r.url()).pathname === '/api/segments';
  const first = page.waitForResponse(isSegments);
  await page.goto('/patterns');
  let body = (await (await first).json()) as Segments;
  await settled(page);
  for (const label of SUGGESTED) {
    if (body.cells.some((cell) => !cell.suppressed)) return body;
    const next = page.waitForResponse(isSegments);
    await page.getByRole('button', { name: label, exact: true }).click();
    body = (await (await next).json()) as Segments;
    await settled(page);
  }
  if (body.cells.some((cell) => !cell.suppressed)) return body;
  throw new Error('no suggested view reports a group on this book');
}

/**
 * Answers every request ``url`` matches with ``status`` and ``body`` (the app
 * retries some failures by itself) until the returned function is called.
 */
export async function refuse(
  page: Page,
  url: Match,
  status: number,
  body: ErrorResponse,
  headers: Record<string, string> = {},
): Promise<() => Promise<void>> {
  const handler = (route: Route) => route.fulfill({ status, json: body, headers });
  await page.route(url, handler);
  return () => page.unroute(url, handler);
}

/**
 * Holds the next response ``url`` matches until the returned function is
 * called; the request itself reaches the server at once.
 */
export async function hold(page: Page, url: Match): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    url,
    async (route) => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  return () => {
    release();
  };
}

/** What Chromium, Firefox and WebKit (on macOS, on Linux) call a request the page gave up. */
const GIVEN_UP = ['net::ERR_ABORTED', 'NS_BINDING_ABORTED', 'cancelled', 'Load request cancelled'];
const isAborted = (text: string | undefined) => GIVEN_UP.includes(text ?? '');

/**
 * Firefox reports a font of ours it was still loading when the page went elsewhere, by the
 * number of NS_BINDING_ABORTED (0x804B0002). A font that is missing or refused has another.
 */
const fontLeftBehind = (text: string, origin: string) =>
  text.includes('downloadable font: download failed') &&
  text.includes(`status=${String(0x804b0002)} source: ${origin}/assets/`);

/**
 * WebKit draws every ``<select>`` with a style of its own, which the policy refuses: also in
 * an empty document, and with nothing lost to the eye. Its console says so without naming the
 * element, so there the event alone is judged, which does (``securitypolicyviolation``).
 */
const WEBKIT_STYLE_REFUSED = /^Refused to apply a stylesheet because its hash/;

/**
 * What WebKit says of a request whose page went elsewhere meanwhile: "Fetch API cannot load
 * https://… due to access control checks", or only its end. A request to the page's own origin
 * has no such checks; one to another origin is a problem of its own, whatever is said of it.
 */
const leftBehind = (text: string, origin: string) =>
  text.endsWith(' due to access control checks.') && text.includes(`/${new URL(origin).host}/`);

/** Set when the server holds each read of V2 for a time of its own (scripts/e2e_server.py). */
const LATE_READS = Boolean(process.env['E2E_DELAY_SEED']);

export const test = base.extend<{ guard: Guard }>({
  // The server draws those times by the test that asks, so this one alone meets the same again.
  extraHTTPHeaders: async ({ extraHTTPHeaders }, provide, testInfo) => {
    const name = `${testInfo.testId}-${String(testInfo.repeatEachIndex)}`;
    await provide(LATE_READS ? { ...extraHTTPHeaders, 'x-e2e-test': name } : extraHTTPHeaders);
  },
  guard: [
    async ({ page, baseURL, browserName }, use, testInfo) => {
      const origin = new URL(baseURL ?? '').origin;
      const problems: string[] = [];
      const allowedConsole: { text: RegExp; path: RegExp | null }[] = [];
      const allowedFailures: RegExp[] = [];
      const allowedCsp: string[] = [];
      const inFlight = new Map<string, number>();
      const keys = new WeakMap<Request, string>();
      // A duplicate is two of one document's requests at once: each is counted under the
      // document that sent it.
      const asked = follow(page);
      // The V2 Preview runs on the Vite dev server, under StrictMode's double mount.
      const devServer = [V2_PROJECT, V2_WORKFLOW_PROJECT].includes(testInfo.project.name);
      // Per request: its repeats while in flight, and its copies the page cancelled.
      const resent = new Map<string, { problem: string; times: number }>();
      const cancelled = new Map<string, number>();
      const key = (method: string, url: string, data: string | null) =>
        `${method} ${url} ${data ?? ''}`;

      const webkit = browserName === 'webkit';
      page.on('pageerror', (error) => {
        if (webkit && leftBehind(error.message, origin)) return;
        problems.push(`page error: ${error.message}`);
      });
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (webkit && (WEBKIT_STYLE_REFUSED.test(text) || leftBehind(text, origin))) return;
        if (browserName === 'firefox' && fontLeftBehind(text, origin)) return;
        const { url } = message.location();
        const path = URL.canParse(url) ? new URL(url).pathname : null;
        const allowed = allowedConsole.some(
          (allow) =>
            allow.text.test(text) &&
            (allow.path === null ? path === null : path !== null && allow.path.test(path)),
        );
        if (!allowed) problems.push(`console error: ${text} (${url || 'no address'})`);
      });
      await page.exposeBinding('__e2eCspViolation', (_source, directive: string) => {
        if (!allowedCsp.includes(directive)) problems.push(`CSP violation: ${directive}`);
      });
      await page.addInitScript((webkit) => {
        document.addEventListener('securitypolicyviolation', (event) => {
          // WebKit's own style of a select: one the page gave it would stand in its attribute.
          // Of an element that left the page meanwhile only the document is named; Chromium,
          // which runs these same tests, reports every style attribute there is.
          const { effectiveDirective: directive, target } = event;
          const own =
            target === document ||
            (target instanceof HTMLSelectElement && !target.hasAttribute('style'));
          if (webkit && directive === 'style-src-attr' && own) return;
          const report = (window as unknown as { __e2eCspViolation: (text: string) => void })
            .__e2eCspViolation;
          report(directive);
        });
      }, webkit);

      const responses = new ResponseBodies({
        document: () => asked.document,
        closed: () => page.isClosed(),
      });
      page.on('request', (request) => {
        const url = request.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) return;
        if (new URL(url).origin !== origin) problems.push(`request to another origin: ${url}`);
        if (request.isNavigationRequest()) return;
        if (isApi(url)) responses.sent(request);
        const sent = key(request.method(), url, request.postData());
        const counted = `${String(asked.document)} ${sent}`;
        // The browser asks for the site's icon by itself, once for each new page.
        const icon = request.method() === 'GET' && new URL(url).pathname === '/favicon.svg';
        if (inFlight.has(counted) && !icon) {
          const problem = `sent again while in flight: ${sent}`;
          if (devServer && request.method() === 'GET') {
            resent.set(counted, { problem, times: (resent.get(counted)?.times ?? 0) + 1 });
          } else problems.push(problem);
        }
        inFlight.set(counted, (inFlight.get(counted) ?? 0) + 1);
        keys.set(request, counted);
      });
      const settle = (request: Request) => {
        const counted = keys.get(request);
        if (counted === undefined) return;
        keys.delete(request);
        const left = (inFlight.get(counted) ?? 1) - 1;
        if (left > 0) inFlight.set(counted, left);
        else inFlight.delete(counted);
      };
      page.on('requestfinished', settle);
      page.on('requestfailed', (request) => {
        const counted = keys.get(request);
        if (counted !== undefined && isAborted(request.failure()?.errorText)) {
          cancelled.set(counted, (cancelled.get(counted) ?? 0) + 1);
        }
        settle(request);
        const url = request.url();
        const failure = request.failure()?.errorText ?? 'failed';
        // Navigating away, or the app cancelling a superseded query, aborts a request.
        const aborted = isAborted(failure) && url.startsWith(origin);
        if (isApi(url)) responses.failed(request, aborted);
        if (!aborted && !allowedFailures.some((p) => p.test(url))) {
          problems.push(`request failed (${failure}): ${url}`);
        }
      });
      // Every API body that reached the page is read and checked (responseBodies.ts).
      page.on('requestfinished', (request) => {
        if (isApi(request.url())) responses.finished(request);
      });

      await use({
        allowConsole: (text, path) => allowedConsole.push({ text, path }),
        allowFailedRequest: (pattern) => allowedFailures.push(pattern),
        allowCspViolation: (directive) => allowedCsp.push(directive),
      });

      // The responses finishing as the test ends are read too, and every read is waited
      // for; then the ledger is sealed: an API request after this fails the test.
      await responses.settle(SETTLE_MS);
      // Each repeat must be matched by a cancelled copy: StrictMode's double mount
      // sends a GET twice and cancels one. A third copy, or none cancelled, fails.
      for (const [counted, { problem, times }] of resent) {
        if (times > (cancelled.get(counted) ?? 0)) problems.push(problem);
      }
      const publicDemo =
        testInfo.project.name === PUBLIC_PROJECT || isPublicV2(testInfo.project.name);
      const refused = new Map<string, string>();
      for (const body of responses.bodies) {
        problems.push(...leaks(body));
        if (body.status === 429) refused.set(body.url, refusal(body.text));
        if (publicDemo && body.text.includes(DATASET_PREFIX)) {
          problems.push(`${new URL(body.url).pathname}: a customer of the dataset`);
        }
      }
      if (!page.isClosed()) {
        const content = await page.content();
        if (datasetIds(content).length > 0)
          problems.push('the page shows an IBM Telco customer ID');
        if (publicDemo && content.includes(DATASET_PREFIX)) {
          problems.push('the page shows a customer of the dataset');
        }
      }
      // The ledger, once the checks are done: a body unchecked for no expected reason
      // fails the test; the expected ones are named; the counts go to the reporter.
      const audit = responses.audit();
      problems.push(...audit.problems);
      for (const note of audit.notes) {
        testInfo.annotations.push({ type: 'API body not checked', description: note });
      }
      await testInfo.attach(AUDIT_ATTACHMENT, {
        body: JSON.stringify({ counts: audit.counts, unchecked: audit.unchecked }),
        contentType: 'application/json',
      });
      // A refusal the test did not expect names whose limit it was: a budget's
      // (rate_limited) or the in-flight cap's (too_many_in_flight).
      const named = problems.map((problem) => {
        for (const [url, code] of refused) {
          if (problem.includes(url)) return `${problem} [429 ${code}]`;
        }
        return problem;
      });
      expect(named, 'what no page may do').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
