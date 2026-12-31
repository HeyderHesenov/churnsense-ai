/**
 * The guard's ledger of API responses (responseBodies.ts): every API request ends in one
 * category; a body is excused from the checks only when Playwright said the browser
 * discarded it and the page had in fact moved on or closed; a read that fails otherwise,
 * times out, or ends too late, and a request still in flight or sent after the checks,
 * fail the test; and the counts reach the run's summary.
 *
 * Time is a ``FakeClock`` the test moves by hand: each race is played in the order the
 * test sets, with no real wait and no timing to be lucky with. Most cases drive the
 * ledger with stand-ins for Playwright's request and response, since a browser cannot be
 * made to lose a body on demand; the last one runs it on a real page.
 */
import { expect, test } from '@playwright/test';
import AuditReporter from './audit-reporter';
import { leaks } from './fixtures';
import {
  AUDIT_ATTACHMENT,
  CATEGORIES,
  errorKind,
  ResponseBodies,
  summarize,
  type Clock,
  type PageState,
  type RequestLike,
  type ResponseLike,
  type Timing,
} from './responseBodies';

const TIMING: Timing = {
  graceMs: 250,
  readTimeoutMs: 10_000,
  quietMs: 100,
  busyMs: 1_600,
  pollMs: 10,
};
const LIMIT = 3_000;
const URL_WITH_SECRET = 'http://127.0.0.1:1/api/customers?token=SECRET';

/** Lets every callback already due run: the microtask queue is empty when it resolves. */
const flush = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

interface Timer {
  at: number;
  resolve: () => void;
  live: boolean;
}

interface Scheduled {
  at: number;
  run: () => void;
}

const earliest = <T extends { at: number }>(items: readonly T[]): T | null =>
  items.reduce<T | null>(
    (first, item) => (first === null || item.at < first.at ? item : first),
    null,
  );

/**
 * Time that moves only when ``run`` moves it: to the next timer or scheduled event, once
 * everything due has run. Events run before timers due at the same moment.
 */
class FakeClock implements Clock {
  private time = 0;
  private timers: Timer[] = [];
  private readonly events: Scheduled[] = [];

  now(): number {
    return this.time;
  }

  sleep(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise<void>((resolve) => {
      const timer = { at: this.time + ms, resolve, live: true };
      this.timers.push(timer);
      signal?.addEventListener('abort', () => {
        timer.live = false;
      });
    });
  }

  /** ``run`` happens when the clock reaches ``at``. */
  at(at: number, run: () => void): void {
    this.events.push({ at, run });
  }

  /** Plays ``work`` to its end; fails if it would wait for something that never comes. */
  async run<T>(work: Promise<T>): Promise<T> {
    let ended: { value: T } | { error: unknown } | null = null;
    work.then(
      (value) => {
        ended = { value };
      },
      (error: unknown) => {
        ended = { error };
      },
    );
    for (;;) {
      await flush();
      const outcome = ended as { value: T } | { error: unknown } | null;
      if (outcome !== null) {
        if ('error' in outcome) throw outcome.error;
        return outcome.value;
      }
      this.timers = this.timers.filter((timer) => timer.live);
      const event = earliest(this.events);
      const timer = earliest(this.timers);
      if (event !== null && (timer === null || event.at <= timer.at)) {
        this.events.splice(this.events.indexOf(event), 1);
        this.time = Math.max(this.time, event.at);
        event.run();
      } else if (timer !== null) {
        this.timers.splice(this.timers.indexOf(timer), 1);
        this.time = Math.max(this.time, timer.at);
        timer.resolve();
      } else throw new Error('the work waits for something that never comes');
    }
  }
}

/** A page whose document and closing a test moves by hand. */
function fakePage(): PageState & { navigate(): void; close(): void } {
  let document = 0;
  let closed = false;
  return {
    document: () => document,
    closed: () => closed,
    navigate: () => {
      document += 1;
    },
    close: () => {
      closed = true;
    },
  };
}

function fakeResponse(text: () => Promise<string>, status = 200): ResponseLike {
  return {
    url: () => URL_WITH_SECRET,
    status: () => status,
    headers: () => ({ 'content-type': 'application/json' }),
    text,
  };
}

function fakeRequest(
  response: ResponseLike | null | (() => Promise<ResponseLike | null>),
  method = 'GET',
): RequestLike {
  return {
    method: () => method,
    url: () => URL_WITH_SECRET,
    response: typeof response === 'function' ? response : () => Promise.resolve(response),
  };
}

/** A promise the test settles by hand. */
function gate<T>(): { promise: Promise<T>; open(value: T): void } {
  let open!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

const never = () => new Promise<never>(() => undefined);

/** Playwright's own words for a body the browser discarded (with what the error quoted). */
const DISCARDED =
  'Protocol error (Network.getResponseBody): No resource with given identifier found {"secret": "SECRET"}\n' +
  'Response body is not available for a response that was navigated away from. Read response.body() before triggering any navigation.';
const discardedRead = () => Promise.reject(new Error(DISCARDED));
/** Any other failure of a read, quoting what it failed on. */
const otherFailure = () => Promise.reject(new Error('read failed: {"secret": "SECRET"}'));

function ledger() {
  const clock = new FakeClock();
  const page = fakePage();
  return { clock, page, responses: new ResponseBodies(page, TIMING, clock) };
}

const categories = (responses: ResponseBodies) => responses.entries.map((entry) => entry.category);

test.describe('the guard reads every API body, or fails the test unless it may not', () => {
  test('a body that is read is checked, and a leak in it is found', async () => {
    const { clock, responses } = ledger();
    // A held-out customer's outcome: what no response may ever hold.
    const leaking = JSON.stringify({ partition: 'test', outcome: 'churned' });
    responses.finished(fakeRequest(fakeResponse(() => Promise.resolve(leaking))));
    await clock.run(responses.settle(LIMIT));
    const audit = responses.audit();
    expect(audit.problems).toEqual([]);
    expect(audit.counts.checked).toBe(1);
    expect(responses.bodies.flatMap(leaks)).toEqual([
      '/api/customers: a held-out customer\'s outcome ("churned")',
    ]);
  });

  test('a read that fails while its document is shown fails the test, named safely', async () => {
    const { clock, responses } = ledger();
    responses.finished(fakeRequest(fakeResponse(otherFailure, 429), 'POST'));
    await clock.run(responses.settle(LIMIT));
    const { problems, notes } = responses.audit();
    expect(notes).toEqual([]);
    expect(problems).toEqual(['API body not checked: POST /api/customers 429: unreadable; Error']);
    // Method, path and status only: never the query, nor what the error quoted.
    expect(JSON.stringify(responses.audit())).not.toContain('SECRET');
  });

  test('a body Playwright calls discarded, on a document still shown, fails the test', async () => {
    const { clock, responses } = ledger();
    responses.finished(fakeRequest(fakeResponse(discardedRead)));
    await clock.run(responses.settle(LIMIT));
    expect(responses.audit().problems).toEqual([
      'API body not checked: GET /api/customers 200: unreadable; Error: body discarded',
    ]);
  });

  test('a finished request with no response is not skipped', async () => {
    const { clock, responses } = ledger();
    responses.finished(fakeRequest(null));
    await clock.run(responses.settle(LIMIT));
    expect(responses.audit().problems).toEqual([
      'API body not checked: GET /api/customers no status: unreadable; Error',
    ]);
  });

  test('a read that never ends times out at its limit, even if the page moves on', async () => {
    const { clock, page, responses } = ledger();
    responses.finished(fakeRequest(fakeResponse(never)));
    clock.at(5_000, () => {
      page.navigate();
    });
    await clock.run(responses.settle(LIMIT));
    expect(clock.now()).toBe(TIMING.readTimeoutMs);
    expect(responses.audit().problems).toEqual([
      'API body not checked: GET /api/customers 200: unreadable; TimeoutError',
    ]);
  });

  test('a response that never comes times out at its limit too', async () => {
    const { clock, responses } = ledger();
    responses.finished(fakeRequest(never));
    await clock.run(responses.settle(LIMIT));
    expect(clock.now()).toBe(TIMING.readTimeoutMs);
    expect(categories(responses)).toEqual(['unreadable']);
  });

  test('a body discarded with its document is excused, and named', async () => {
    const { clock, page, responses } = ledger();
    responses.finished(
      fakeRequest(
        fakeResponse(() => {
          page.navigate();
          return discardedRead();
        }),
      ),
    );
    await clock.run(responses.settle(LIMIT));
    expect(responses.audit()).toMatchObject({
      problems: [],
      notes: ['GET /api/customers 200: navigated; Error: body discarded'],
    });
  });

  for (const [at, category] of [
    [TIMING.graceMs - 1, 'navigated'],
    [TIMING.graceMs, 'navigated'],
    [TIMING.graceMs + 1, 'unreadable'],
  ] as const) {
    test(`a navigation reported ${String(at)} ms after the failed read: ${category}`, async () => {
      const { clock, page, responses } = ledger();
      responses.finished(fakeRequest(fakeResponse(discardedRead)));
      clock.at(at, () => {
        page.navigate();
      });
      await clock.run(responses.settle(LIMIT));
      expect(categories(responses)).toEqual([category]);
    });
  }

  test('any other failure after a navigation is never excused by it', async () => {
    const { clock, page, responses } = ledger();
    responses.finished(
      fakeRequest(
        fakeResponse(() => {
          page.navigate();
          return otherFailure();
        }),
      ),
    );
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['unreadable']);
  });

  test('a body gone with the closed page is excused, and named', async () => {
    const { clock, page, responses } = ledger();
    responses.finished(
      fakeRequest(
        fakeResponse(() => {
          page.close();
          return Promise.reject(new Error('Target page, context or browser has been closed'));
        }),
      ),
    );
    await clock.run(responses.settle(LIMIT));
    expect(responses.audit()).toMatchObject({
      problems: [],
      notes: ['GET /api/customers 200: closed; Error: target closed'],
    });
  });

  test('a redirect is counted and named, and no body is asked of it', async () => {
    const { clock, responses } = ledger();
    let asked = false;
    responses.finished(
      fakeRequest(
        fakeResponse(() => {
          asked = true;
          return otherFailure();
        }, 307),
      ),
    );
    await clock.run(responses.settle(LIMIT));
    expect(asked).toBe(false);
    expect(responses.audit()).toMatchObject({
      problems: [],
      notes: ['GET /api/customers 307: redirect'],
    });
  });

  test('a 304 is not a redirect: the cached body it stands for was never checked', async () => {
    const { clock, responses } = ledger();
    responses.finished(
      fakeRequest(
        fakeResponse(
          () => Promise.reject(new Error('Response body is unavailable for redirect responses')),
          304,
        ),
      ),
    );
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['unreadable']);
  });

  test('a cancelled or failed request has no body, and is counted', async () => {
    const { clock, responses } = ledger();
    const cancelled = fakeRequest(null);
    const failed = fakeRequest(null, 'POST');
    responses.sent(cancelled);
    responses.sent(failed);
    responses.failed(cancelled, true);
    responses.failed(failed, false);
    await clock.run(responses.settle(LIMIT));
    const audit = responses.audit();
    expect([audit.problems, audit.notes]).toEqual([[], []]);
    expect([audit.counts.aborted, audit.counts.failed]).toEqual([1, 1]);
  });

  test('a request that finishes while the checks wait is read before they run', async () => {
    const { clock, responses } = ledger();
    const request = fakeRequest(fakeResponse(() => Promise.resolve('{"late": true}')));
    responses.sent(request);
    clock.at(1_200, () => {
      responses.finished(request);
    });
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['checked']);
    expect(clock.now()).toBe(1_200 + TIMING.quietMs);
  });

  test('a request sent just after the test ended is waited for too', async () => {
    const { clock, responses } = ledger();
    const request = fakeRequest(fakeResponse(() => Promise.resolve('"after"')));
    clock.at(TIMING.quietMs - 1, () => {
      responses.sent(request);
    });
    clock.at(2_000, () => {
      responses.finished(request);
    });
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['checked']);
  });

  test('a page told that its workspace is busy asks again later, and that is waited for', async () => {
    const { clock, responses } = ledger();
    const busy = () => Promise.resolve('{"error": {"code": "workspace_busy"}}');
    const again = fakeRequest(fakeResponse(() => Promise.resolve('"again"')));
    responses.finished(fakeRequest(fakeResponse(busy, 409)));
    clock.at(1_500, () => {
      responses.sent(again);
    });
    clock.at(1_700, () => {
      responses.finished(again);
    });
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['checked', 'checked']);
    expect(clock.now()).toBe(1_700 + TIMING.quietMs);
  });

  test('a request sent while a read is awaited is waited for, within the limit', async () => {
    const { clock, responses } = ledger();
    const body = gate<string>();
    const second = fakeRequest(fakeResponse(() => Promise.resolve('"second"')));
    responses.finished(fakeRequest(fakeResponse(() => body.promise)));
    // The first read ends after the quiet wait; just then the page sends another request.
    clock.at(500, () => {
      responses.sent(second);
      body.open('"first"');
    });
    clock.at(900, () => {
      responses.finished(second);
    });
    await clock.run(responses.settle(LIMIT));
    expect(categories(responses)).toEqual(['checked', 'checked']);
  });

  test('a read that starts while another is awaited is awaited too', async () => {
    const { clock, responses } = ledger();
    const second = fakeRequest(fakeResponse(() => Promise.resolve('"second"')));
    const first = fakeRequest(
      fakeResponse(async () => {
        responses.finished(second);
        await clock.sleep(20);
        return '"first"';
      }),
    );
    responses.finished(first);
    await clock.run(responses.drain());
    expect(responses.bodies.map((body) => body.text)).toEqual(['"second"', '"first"']);
  });

  test('a request still in flight at the limit fails the test, and is not waited for', async () => {
    const { clock, responses } = ledger();
    const request = fakeRequest(null, 'PATCH');
    responses.sent(request);
    await clock.run(responses.settle(LIMIT));
    expect(clock.now()).toBe(LIMIT);
    responses.finished(request); // ending later changes nothing: it was never checked
    expect(responses.audit().problems).toEqual([
      'API body not checked: PATCH /api/customers no status: in flight',
    ]);
  });

  test('a request its document left with no end at all is excused, and not waited for', async () => {
    const { clock, page, responses } = ledger();
    const left = fakeRequest(null);
    responses.sent(left);
    page.navigate(); // the browser dropped it with the document, and said nothing
    const current = fakeRequest(fakeResponse(() => Promise.resolve('{}')));
    responses.sent(current);
    clock.at(40, () => {
      responses.finished(current);
    });
    await clock.run(responses.settle(LIMIT));
    expect(clock.now()).toBe(40 + TIMING.quietMs);
    expect(responses.audit()).toMatchObject({
      problems: [],
      notes: ['GET /api/customers no status: navigated; never ended'],
    });
  });

  test('a request still open when the page closed is excused as closed', async () => {
    const { clock, page, responses } = ledger();
    responses.sent(fakeRequest(null));
    page.close();
    await clock.run(responses.settle(LIMIT));
    expect(clock.now()).toBe(0);
    expect(categories(responses)).toEqual(['closed']);
  });

  test('a request sent after the checks began fails the test', async () => {
    const { clock, responses } = ledger();
    await clock.run(responses.settle(LIMIT));
    const late = fakeRequest(fakeResponse(() => Promise.resolve('"late"')));
    responses.sent(late);
    responses.finished(late);
    responses.finished(
      fakeRequest(
        fakeResponse(() => Promise.resolve('"unseen"')),
        'DELETE',
      ),
    );
    expect(responses.bodies).toEqual([]);
    expect(responses.audit().problems).toEqual([
      'API body not checked: GET /api/customers no status: after the checks',
      'API body not checked: DELETE /api/customers no status: after the checks',
    ]);
  });

  test('a request the ledger never saw sent is still counted when it ends', async () => {
    const { clock, responses } = ledger();
    responses.finished(fakeRequest(fakeResponse(() => Promise.resolve('{}'))));
    responses.failed(fakeRequest(null), true);
    await clock.run(responses.settle(LIMIT));
    expect(responses.audit().counts).toMatchObject({ checked: 1, aborted: 1 });
  });

  test('a ledger read before the wait has ended is incomplete, and fails the test', () => {
    const { responses } = ledger();
    responses.sent(fakeRequest(null));
    expect(responses.audit().problems).toEqual([
      'the API response ledger is incomplete: 0 of 1 requests ended',
    ]);
  });

  test('every request ends in exactly one category', async () => {
    const { clock, responses } = ledger();
    const ok = fakeRequest(fakeResponse(() => Promise.resolve('{}')));
    const moved = fakeRequest(fakeResponse(otherFailure, 307));
    const broken = fakeRequest(fakeResponse(otherFailure));
    const cancelled = fakeRequest(null);
    for (const request of [ok, moved, broken, cancelled]) responses.sent(request);
    for (const request of [ok, moved, broken, ok]) responses.finished(request); // ok twice
    responses.failed(cancelled, true);
    responses.failed(ok, true); // already finished: still one entry
    await clock.run(responses.settle(LIMIT));
    const audit = responses.audit();
    expect(responses.entries).toHaveLength(4);
    expect(Object.values(audit.counts).reduce((a, b) => a + b, 0)).toBe(4);
    expect(audit.unchecked.map((entry) => entry.category).sort()).toEqual([
      'aborted',
      'redirect',
      'unreadable',
    ]);
  });

  test('an error is reported by its kind, never by its message', () => {
    expect(errorKind(new Error('{"customer": "SECRET"} has been closed'))).toBe(
      'Error: target closed',
    );
    expect(errorKind(new Error('{"customer": "SECRET"}'))).toBe('Error');
    expect(errorKind('SECRET')).toBe('string');
  });
});

test.describe("the run's summary shows what was checked, and what was not", () => {
  test('totals by category, and each unchecked request grouped, path only', async () => {
    const { clock, page, responses } = ledger();
    responses.finished(fakeRequest(fakeResponse(() => Promise.resolve('{}'))));
    responses.finished(
      fakeRequest(
        fakeResponse(() => {
          page.navigate();
          return discardedRead();
        }),
      ),
    );
    responses.finished(fakeRequest(fakeResponse(otherFailure)));
    await clock.run(responses.settle(LIMIT));
    const { counts, unchecked } = responses.audit();
    const lines = summarize([
      { title: 'a', counts, unchecked },
      { title: 'b', counts, unchecked },
    ]);
    expect(lines).toEqual([
      'API response audit: 6 requests in 2 tests; 2 bodies checked, 2 unchecked for an expected reason, 2 unchecked unexpectedly',
      '  checked 2 · redirect 0 · aborted 0 · failed 0 · navigated 2 · closed 0 · unreadable 2 · in flight 0 · after the checks 0',
      '  navigated: GET /api/customers 200 ×2',
      '  unreadable: GET /api/customers 200 ×2',
    ]);
    expect(lines.join('\n')).not.toContain('SECRET');
  });

  test("the reporter prints it from the tests' attachments, and nothing without them", () => {
    const reporter = new AuditReporter();
    const printed: string[] = [];
    const log = console.log;
    console.log = (line: string) => printed.push(line);
    try {
      reporter.onEnd();
      expect(printed).toEqual([]);
      const counts = Object.fromEntries(CATEGORIES.map((category) => [category, 0]));
      const attachment = {
        name: AUDIT_ATTACHMENT,
        contentType: 'application/json',
        body: Buffer.from(JSON.stringify({ counts: { ...counts, checked: 3 }, unchecked: [] })),
      };
      const testCase = { titlePath: () => ['', 'chromium', 'spec', 'a test'] };
      reporter.onTestEnd(testCase as never, { attachments: [attachment] } as never);
      reporter.onEnd();
    } finally {
      console.log = log;
    }
    expect(printed[0]).toBe(
      'API response audit: 3 requests in 1 tests; 3 bodies checked, 0 unchecked for an expected reason, 0 unchecked unexpectedly',
    );
  });
});

test('on a real page, a response that ends after the test body is still read', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  let document = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) document += 1;
  });
  const responses = new ResponseBodies({
    document: () => document,
    closed: () => page.isClosed(),
  });
  const api = (url: string) => new URL(url).pathname.startsWith('/api/');
  page.on('request', (request) => {
    if (api(request.url())) responses.sent(request);
  });
  page.on('requestfinished', (request) => {
    if (api(request.url())) responses.finished(request);
  });
  page.on('requestfailed', (request) => {
    if (api(request.url())) responses.failed(request, false);
  });
  // Nothing reaches a server: the page and its API answer are both served by the route,
  // and the answer waits until the test lets it go.
  const answer = gate<undefined>();
  const asked = gate<undefined>();
  await page.route(`${origin}/e2e-probe`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>probe</title>' }),
  );
  await page.route(`${origin}/api/e2e-probe**`, async (route) => {
    asked.open(undefined);
    await answer.promise;
    await route.fulfill({ json: { partition: 'test', outcome: 'churned' } });
  });
  await page.goto(`${origin}/e2e-probe`);
  // Sent, not awaited: the test body ends while the response is still on its way.
  await page.evaluate(() => {
    void fetch('/api/e2e-probe?token=SECRET');
  });
  await asked.promise;
  const settled = responses.settle(30_000);
  answer.open(undefined);
  await settled;
  const audit = responses.audit();
  expect(audit.problems).toEqual([]);
  expect(audit.counts.checked).toBe(1);
  expect(responses.bodies.flatMap(leaks)).toEqual([
    '/api/e2e-probe: a held-out customer\'s outcome ("churned")',
  ]);
});
