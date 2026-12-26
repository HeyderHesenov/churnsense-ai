/**
 * The test object every spec imports. Besides the page, each test gets a guard
 * that fails it for what no page may ever do, whatever the test itself checks:
 *
 * - an uncaught page error, or a console error the test did not provoke;
 * - a Content-Security-Policy violation;
 * - a request to another origin, or a failed one (navigation and the app's own
 *   cancellation abort requests; those are expected);
 * - the same request sent again by one document while the first is in flight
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
import { expect, test as base, type Page, type Request, type Route } from '@playwright/test';
import type { components } from '../src/api/schema';
import {
  DATASET_PREFIX,
  PUBLIC_PROJECT,
  PUBLIC_V2_PROJECT,
  V2_PROJECT,
  V2_WORKFLOW_PROJECT,
} from './global-setup';
import { AUDIT_ATTACHMENT, ResponseBodies, type Body } from './responseBodies';

export type ErrorResponse = components['schemas']['ErrorResponse'];

/**
 * How long the checks wait for the API requests still in flight when a test ends, so
 * that a response finishing just then is read and checked too; one that never finishes
 * is not waited for past it, and fails the test.
 */
const SETTLE_MS = 3_000;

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

/**
 * Waits until the page has its heading and no placeholder is left: a Skeleton
 * (src/components/ui/States.tsx) is a status whose blocks are hidden from
 * assistive technology, whatever it says.
 */
export async function settled(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('[role="status"] > [aria-hidden="true"]')).toHaveCount(0);
}

/** What the document each guarded page shows is reading at this moment. */
const READING = new WeakMap<Page, Set<Request>>();

/**
 * Waits until ``page`` itself is no longer reading ``path`` (with its query), or anything of
 * the API. After a save the page reads again at once. A test that then asks for the same, or
 * saves again sooner than a person could, must come after those reads: the guard below would
 * rightly call its request, or the page's new read, a repeat.
 */
export async function readEnded(page: Page, path?: string): Promise<void> {
  const reading = () =>
    [...(READING.get(page) ?? [])]
      .map((request) => new URL(request.url()))
      .map(({ pathname, search }) => pathname + search)
      .filter((read) => (path === undefined ? read.startsWith('/api/') : read === path));
  await expect.poll(reading, { message: `the page has read ${path ?? 'all'}` }).toEqual([]);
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

export const test = base.extend<{ guard: Guard }>({
  guard: [
    async ({ page, baseURL }, use, testInfo) => {
      const origin = new URL(baseURL ?? '').origin;
      const problems: string[] = [];
      const allowedConsole: { text: RegExp; path: RegExp | null }[] = [];
      const allowedFailures: RegExp[] = [];
      const allowedCsp: string[] = [];
      const inFlight = new Map<string, number>();
      const keys = new WeakMap<Request, string>();
      const reading = new Set<Request>();
      READING.set(page, reading);
      // The V2 Preview runs on the Vite dev server, under StrictMode's double mount.
      const devServer = [V2_PROJECT, V2_WORKFLOW_PROJECT].includes(testInfo.project.name);
      // Per request: its repeats while in flight, and its copies the page cancelled.
      const resent = new Map<string, { problem: string; times: number }>();
      const cancelled = new Map<string, number>();
      const key = (method: string, url: string, data: string | null) =>
        `${method} ${url} ${data ?? ''}`;

      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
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
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const report = (window as unknown as { __e2eCspViolation: (text: string) => void })
            .__e2eCspViolation;
          report(event.effectiveDirective);
        });
      });

      // A duplicate is two of one document's requests at once. Each request is
      // counted under the document that sent it: a new one begins when the main
      // frame commits the address its navigation request asked for. The app
      // writing its state to the address (pushState) fires framenavigated too,
      // but sends no navigation request, so its requests stay in one document.
      let generation = 0;
      let navigation: string | null = null;
      const withoutHash = (url: string) => url.split('#')[0] ?? url;
      page.on('framenavigated', (frame) => {
        if (frame !== page.mainFrame() || withoutHash(frame.url()) !== navigation) return;
        navigation = null;
        generation += 1;
        reading.clear(); // the document before is gone, and how its reads ended may never be told
      });
      const responses = new ResponseBodies({
        document: () => generation,
        closed: () => page.isClosed(),
      });
      const isApi = (url: string) => new URL(url).pathname.startsWith('/api/');
      page.on('request', (request) => {
        const url = request.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) return;
        if (new URL(url).origin !== origin) problems.push(`request to another origin: ${url}`);
        if (request.isNavigationRequest()) {
          if (request.frame() === page.mainFrame()) navigation = withoutHash(url);
          return;
        }
        if (isApi(url)) responses.sent(request);
        const sent = key(request.method(), url, request.postData());
        const counted = `${String(generation)} ${sent}`;
        if (inFlight.has(counted)) {
          const problem = `sent again while in flight: ${sent}`;
          if (devServer && request.method() === 'GET') {
            resent.set(counted, { problem, times: (resent.get(counted)?.times ?? 0) + 1 });
          } else problems.push(problem);
        }
        inFlight.set(counted, (inFlight.get(counted) ?? 0) + 1);
        keys.set(request, counted);
        if (request.method() === 'GET') reading.add(request);
      });
      const settle = (request: Request) => {
        reading.delete(request);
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
        if (counted !== undefined && request.failure()?.errorText === 'net::ERR_ABORTED') {
          cancelled.set(counted, (cancelled.get(counted) ?? 0) + 1);
        }
        settle(request);
        const url = request.url();
        const failure = request.failure()?.errorText ?? 'failed';
        // Navigating away, or the app cancelling a superseded query, aborts a request.
        const aborted = failure === 'net::ERR_ABORTED' && url.startsWith(origin);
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
      const publicDemo = [PUBLIC_PROJECT, PUBLIC_V2_PROJECT].includes(testInfo.project.name);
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
