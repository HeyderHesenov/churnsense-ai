/**
 * The guard's ledger of API responses (fixtures.ts): every API request the page sends
 * ends in exactly one category, every body that reached the page is read so that what no
 * response may hold is checked in it, and a request whose body went unchecked is counted
 * and named, never dropped without a word.
 *
 * The categories, and why each one may or may not end a passing test:
 *
 * - ``checked``: its body was read, and the guard checks every body read.
 * - ``redirect``: a 3xx with a ``Location``. Playwright gives no body for one; the API
 *   writes none (its only redirects are the framework's slash redirects), and the request
 *   it leads to is a request of its own, read and counted on its own. A 304 is not one:
 *   it would mean the page used a cached body no one checked, and the API forbids any
 *   cache (``Cache-Control: no-store``), so a 304 counts as ``unreadable``.
 * - ``aborted``: cancelled before a response (a navigation, or the app superseding a
 *   query): no body reached the page.
 * - ``failed``: failed before a response; no body reached the page, and the guard's own
 *   rule on failed requests decides whether that fails the test.
 * - ``navigated`` / ``closed``: the body was there, but the browser discarded it before it
 *   could be read: Playwright said so (its "navigated away" or "closed" error), and the
 *   page had in fact committed another document, or closed. Only that pair of facts
 *   excuses an unread body. Also a request sent by a document the page has since left
 *   that never ended (``never ended``): the browser sometimes drops such a request with
 *   no event at all, and its body, should one still come, has no document to reach.
 * - ``unreadable``: a read that failed for any other reason, timed out, or found no
 *   response, or a body discarded while its document was still shown. Fails the test.
 * - ``in flight``: sent by the document still shown, and unfinished when the bounded
 *   wait ended. Fails the test: its headers may already be on the page, and its body
 *   would never be checked.
 * - ``after the checks``: sent or ended after the checks began. Fails the test: the app
 *   does not poll, so nothing should, and its body would never be checked.
 *
 * Playwright reads a body only once its request has finished, whenever it is asked for
 * it, so a body is asked for on 'requestfinished', and every wait is bounded: a read by
 * ``readTimeoutMs``, the wait for requests still in flight by the caller's limit.
 *
 * Nothing a response holds is written into a report: a request is named by its method,
 * its path (never the query) and its status, and an error by its kind, never its message.
 * The time it waits comes from a ``Clock``, so the tests drive every race by hand.
 */

/** What is read from a response (fixtures.ts checks it). */
export interface Body {
  url: string;
  type: string;
  text: string;
  status: number;
}

/** The part of Playwright's ``Response`` this reader uses. */
export interface ResponseLike {
  url(): string;
  status(): number;
  headers(): Record<string, string>;
  text(): Promise<string>;
}

/** The part of Playwright's ``Request`` this reader uses. */
export interface RequestLike {
  method(): string;
  url(): string;
  response(): Promise<ResponseLike | null>;
}

/** What the reader needs to know of the page. */
export interface PageState {
  /** Bumped each time the main frame commits a new document. */
  document(): number;
  closed(): boolean;
}

/** Time, so that tests can drive it by hand. */
export interface Clock {
  now(): number;
  /** Resolves after ``ms``; never, once ``signal`` is aborted (its timer is cleared). */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
}

const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise<void>((resolve) => {
      // eslint-disable-next-line no-restricted-syntax -- the real clock behind the bounded waits of this file
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
      });
    }),
};

export const CATEGORIES = [
  'checked',
  'redirect',
  'aborted',
  'failed',
  'navigated',
  'closed',
  'unreadable',
  'in flight',
  'after the checks',
] as const;

export type Category = (typeof CATEGORIES)[number];

/** The categories a test may pass with: checked, or with no body the page could use unseen. */
export const EXPECTED: ReadonlySet<Category> = new Set<Category>([
  'checked',
  'redirect',
  'aborted',
  'failed',
  'navigated',
  'closed',
]);

/** Of those, the ones that had a body no one checked: named in the report, one by one. */
const NOTED: ReadonlySet<Category> = new Set<Category>(['redirect', 'navigated', 'closed']);

/** One API request, as the ledger ends it. */
export interface Entry {
  method: string;
  /** The path only: a query may carry what a report must not. */
  path: string;
  status: number | null;
  category: Category;
  /** The error's kind, never its message; ``null`` when there was none. */
  error: string | null;
}

/** One test's ledger, as fixtures.ts attaches it and audit-reporter.ts sums it. */
export interface Audit {
  counts: Record<Category, number>;
  /** Every request whose body was not checked, whatever the reason. */
  unchecked: Entry[];
}

/** The attachment that carries a test's ``Audit`` to the reporter. */
export const AUDIT_ATTACHMENT = 'api-response-audit';

export interface Timing {
  /** How long a discarded body waits for the navigation that discarded it to be reported. */
  graceMs: number;
  /** How long one read may take before it counts as failed (never a hang). */
  readTimeoutMs: number;
  /**
   * How long no API request may be in flight before the checks run: a request the page
   * sent just as the test ended is reported a moment later, and must be waited for too.
   */
  quietMs: number;
  /** How long after it was told that its workspace is busy the page may ask again. */
  busyMs: number;
  /** How often the wait looks again. */
  pollMs: number;
}

/**
 * ``quietMs`` outlasts the longest the app waits after the last action before it sends a
 * request: the customer page's two chained 250 ms settles (500 ms); the queue's 300 ms and
 * a typed draft's 250 ms are shorter. Doubled, so a request a test's last action causes is
 * sent, read and checked before the checks run. Should the app ever wait longer, that
 * request is ``after the checks`` and fails the test: never a silent gap.
 *
 * It does wait longer after one answer, ``workspace_busy``: a second and up to half a second
 * more (``busyDelay``, src/v2/public/workspace.ts). ``busyMs`` outlasts that one.
 */
const TIMING: Timing = {
  graceMs: 250,
  readTimeoutMs: 10_000,
  quietMs: 1_000,
  busyMs: 2_000,
  pollMs: 10,
};

const REDIRECTS: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
const NO_CONTENT = 204;

const pathOf = (url: string): string => (URL.canParse(url) ? new URL(url).pathname : '(no URL)');

const zero = () =>
  Object.fromEntries(CATEGORIES.map((category) => [category, 0])) as Record<Category, number>;

/** The kind of an error, from a closed set: no message, which may quote what it failed on. */
export function errorKind(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const message = error.message;
  if (/has been closed|Target closed/i.test(message)) return `${error.name}: target closed`;
  if (/navigated away/i.test(message)) return `${error.name}: body discarded`;
  return error.name;
}

/** Playwright's word that the browser discarded the body: the only failures a test may pass. */
const discarded = (kind: string) =>
  kind.endsWith(': body discarded') || kind.endsWith(': target closed');

/** One line for a report: method, path, status, category and the error's kind. */
export function describe(entry: Entry): string {
  const status = entry.status === null ? 'no status' : String(entry.status);
  const error = entry.error === null ? '' : `; ${entry.error}`;
  return `${entry.method} ${entry.path} ${status}: ${entry.category}${error}`;
}

/** ``promise``, or a ``TimeoutError`` once ``ms`` have passed on ``clock``. */
async function within<T>(promise: Promise<T>, ms: number, clock: Clock): Promise<T> {
  const done = new AbortController();
  const late = clock.sleep(ms, done.signal).then(() => {
    const error = new Error('the body was not read in time');
    error.name = 'TimeoutError';
    throw error;
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    done.abort();
  }
}

type State = 'open' | 'done';

export class ResponseBodies {
  /** The bodies read, in the order their reads ended: the guard checks every one. */
  readonly bodies: Body[] = [];
  /** Every request the ledger has ended, in the order it ended them. */
  readonly entries: Entry[] = [];
  private readonly reads: Promise<void>[] = [];
  private readonly state = new Map<RequestLike, State>();
  /** The document that sent each request. */
  private readonly sender = new Map<RequestLike, number>();
  private sealed = false;
  /** Until then the page may ask again what a busy workspace refused it. */
  private busyUntil = 0;

  constructor(
    private readonly page: PageState,
    private readonly timing: Timing = TIMING,
    private readonly clock: Clock = realClock,
  ) {}

  /** An API request the page sent: the checks wait for it to end (see ``settle``). */
  sent(request: RequestLike): void {
    if (this.state.has(request)) return;
    if (this.sealed) this.end(request, 'after the checks', null, null);
    else {
      this.state.set(request, 'open');
      this.sender.set(request, this.page.document());
    }
  }

  /** It failed before a response: ``aborted`` when the page or the app cancelled it. */
  failed(request: RequestLike, aborted: boolean): void {
    if (this.opened(request)) this.end(request, aborted ? 'aborted' : 'failed', null, null);
  }

  /** It finished: its body is read now, on the document the page shows now. */
  finished(request: RequestLike): void {
    if (!this.opened(request)) return;
    this.state.set(request, 'done');
    // Pushed at once, so a read that starts while ``drain`` waits is waited for too.
    this.reads.push(this.read(request, this.page.document()));
  }

  /** Whether ``request`` is open; one the ledger never saw is sent now (late, once sealed). */
  private opened(request: RequestLike): boolean {
    this.sent(request);
    return this.state.get(request) === 'open';
  }

  private end(
    request: RequestLike,
    category: Category,
    status: number | null,
    error: string | null,
  ): void {
    this.state.set(request, 'done');
    this.entries.push({
      method: request.method(),
      path: pathOf(request.url()),
      status,
      category,
      error,
    });
  }

  private async read(request: RequestLike, document: number): Promise<void> {
    let status: number | null = null;
    try {
      const response = await within(request.response(), this.timing.readTimeoutMs, this.clock);
      if (response === null) throw new Error('the finished request has no response');
      status = response.status();
      if (REDIRECTS.has(status)) {
        this.end(request, 'redirect', status, null);
        return;
      }
      // 204 No Content has no body to read (the public V2 session's DELETE): it is
      // checked as the empty body it is, never read and never counted as unreadable.
      if (status === NO_CONTENT) {
        this.bodies.push({ url: response.url(), type: '', text: '', status });
        this.end(request, 'checked', status, null);
        return;
      }
      const text = await within(response.text(), this.timing.readTimeoutMs, this.clock);
      this.bodies.push({
        url: response.url(),
        type: response.headers()['content-type'] ?? '',
        text,
        status,
      });
      if (status === 409 && text.includes('workspace_busy')) {
        this.busyUntil = this.clock.now() + this.timing.busyMs;
      }
      this.end(request, 'checked', status, null);
    } catch (error) {
      const kind = errorKind(error);
      this.end(request, await this.why(document, kind), status, kind);
    }
  }

  /** Why the body of a request finished on ``document`` could not be read. */
  private async why(document: number, kind: string): Promise<Category> {
    if (!discarded(kind)) return 'unreadable';
    for (let attempt = 0; ; attempt += 1) {
      if (this.page.closed()) return 'closed';
      if (this.page.document() !== document) return 'navigated';
      // The navigation that discarded it may be reported a moment after the failure.
      if (attempt > 0) return 'unreadable';
      await this.clock.sleep(this.timing.graceMs);
    }
  }

  /** Waits for every read, including those that start while it waits. */
  async drain(): Promise<void> {
    let waited = -1;
    while (waited !== this.reads.length) {
      waited = this.reads.length;
      await Promise.all(this.reads);
    }
  }

  /**
   * Before the checks: waits up to ``timeoutMs`` until no API request of the document
   * shown has been in flight for ``quietMs``, and for every read; then ends what is still
   * open (``in flight`` if the document shown sent it, ``navigated`` if one it replaced
   * did) and seals the ledger: whatever is sent or ends after this is
   * ``after the checks``. Never waits past the limit for a request that never finishes.
   */
  async settle(timeoutMs: number): Promise<void> {
    const deadline = this.clock.now() + timeoutMs;
    for (;;) {
      let quietSince: number | null = null;
      while (!this.page.closed() && this.clock.now() < deadline) {
        if (this.openCount() > 0) quietSince = null;
        else if (quietSince === null) quietSince = this.clock.now();
        else if (this.quiet(quietSince)) break;
        await this.clock.sleep(this.timing.pollMs);
      }
      await this.drain();
      // A request sent while the reads were awaited is waited for too, within the limit.
      if (this.openCount() === 0 || this.page.closed() || this.clock.now() >= deadline) break;
    }
    for (const [request, state] of this.state) {
      if (state !== 'open') continue;
      if (this.page.closed()) this.end(request, 'closed', null, 'never ended');
      else if (this.shown(request)) this.end(request, 'in flight', null, null);
      else this.end(request, 'navigated', null, 'never ended');
    }
    this.sealed = true;
  }

  /** Whether nothing was in flight since ``since`` for long enough, and nothing is to come. */
  private quiet(since: number): boolean {
    const now = this.clock.now();
    return now - since >= this.timing.quietMs && now >= this.busyUntil;
  }

  /** Whether the document that sent ``request`` is the one the page shows. */
  private shown(request: RequestLike): boolean {
    return this.sender.get(request) === this.page.document();
  }

  /** The requests of the document shown that are still open: those the checks wait for. */
  private openCount(): number {
    let open = 0;
    for (const [request, state] of this.state) {
      if (state === 'open' && this.shown(request)) open += 1;
    }
    return open;
  }

  /**
   * The ledger: how many requests ended in each category, and those whose body was not
   * checked. ``problems`` fail the test; ``notes`` name each expected unchecked body.
   * Called after ``settle`` and the checks, so that late requests are in it too.
   */
  audit(): Audit & { problems: string[]; notes: string[] } {
    const counts = zero();
    const problems: string[] = [];
    const notes: string[] = [];
    for (const entry of this.entries) {
      counts[entry.category] += 1;
      if (!EXPECTED.has(entry.category)) problems.push(`API body not checked: ${describe(entry)}`);
      else if (NOTED.has(entry.category)) notes.push(describe(entry));
    }
    // Every request the ledger saw ends in exactly one entry: anything else is a fault here.
    if (!this.sealed || this.entries.length !== this.state.size) {
      problems.push(
        `the API response ledger is incomplete: ${String(this.entries.length)} of ` +
          `${String(this.state.size)} requests ended`,
      );
    }
    const unchecked = this.entries.filter((entry) => entry.category !== 'checked');
    return { counts, unchecked, problems, notes };
  }
}

/** One test's audit, as the reporter receives it. */
export interface TestAudit extends Audit {
  title: string;
}

/**
 * The run's summary, a few lines for the terminal: the totals by category, then the
 * unchecked requests grouped by category, method, path and status, with how many times
 * each was seen. Paths only, as everywhere in the ledger.
 */
export function summarize(audits: readonly TestAudit[]): string[] {
  const totals = zero();
  const groups = new Map<string, number>();
  for (const audit of audits) {
    for (const category of CATEGORIES) totals[category] += audit.counts[category];
    for (const entry of audit.unchecked) {
      const status = entry.status === null ? '' : ` ${String(entry.status)}`;
      const group = `${entry.category}: ${entry.method} ${entry.path}${status}`;
      groups.set(group, (groups.get(group) ?? 0) + 1);
    }
  }
  const sum = (categories: readonly Category[]) =>
    categories.reduce((total, category) => total + totals[category], 0);
  const all = sum(CATEGORIES);
  const unexpected = sum(CATEGORIES.filter((category) => !EXPECTED.has(category)));
  const lines = [
    `API response audit: ${String(all)} requests in ${String(audits.length)} tests; ` +
      `${String(totals.checked)} bodies checked, ` +
      `${String(all - totals.checked - unexpected)} unchecked for an expected reason, ` +
      `${String(unexpected)} unchecked unexpectedly`,
    `  ${CATEGORIES.map((category) => `${category} ${String(totals[category])}`).join(' · ')}`,
  ];
  for (const [group, times] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`  ${group} ×${String(times)}`);
  }
  return lines;
}
