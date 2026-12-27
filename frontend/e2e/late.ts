/**
 * Answers that come late. What a page already shows may not move when the rest of it
 * arrives: a hand is on its way to a button by then. ``lateAnswers`` finds the page's own
 * reads by itself, so a request added to a page is checked without a word in any test. While
 * an answer is awaited, what a control says it controls has to be there too.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
import { expect, settled, type Match } from './fixtures';

/** Long enough that everything else on the page has answered and been drawn. */
const LATE_MS = 700;

/** Every answer to what ``url`` matches comes late, until the returned function is called. */
export async function late(page: Page, url: Match, ms = LATE_MS): Promise<() => Promise<void>> {
  const handler = async (route: Route) => {
    // eslint-disable-next-line no-restricted-syntax -- the answer's own lateness, never a test's wait
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.fallback();
  };
  await page.route(url, handler);
  return () => page.unroute(url, handler);
}

interface Mark {
  el: Element;
  what: string;
  left: number;
  top: number;
}
type Marked = Window & { __marks?: Mark[] };

/** Remembers where everything stands that shows words or can be used, placeholders aside. */
function mark(): number {
  const seen = (el: Element) => {
    const { width, height } = el.getBoundingClientRect();
    // A screen reader's text is a pixel in a corner: nobody reaches for it.
    return width > 1 && height > 1 && el.checkVisibility({ visibilityProperty: true });
  };
  const words = (el: Element) =>
    Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.nodeValue?.trim()),
    );
  const marks = Array.from(document.body.querySelectorAll('*'))
    .filter((el) => el.matches('a, button, input, select, textarea, summary') || words(el))
    // A status is the message of the wait itself; it goes when the answer comes.
    .filter((el) => !el.closest('[role="status"], option, svg') && seen(el))
    .map((el) => {
      const { left, top } = el.getBoundingClientRect();
      const name = (el.textContent || (el.getAttribute('aria-label') ?? '')).trim().slice(0, 60);
      const what = `${el.tagName.toLowerCase()} "${name}"`;
      return { el, what, left: left + window.scrollX, top: top + window.scrollY };
    });
  (window as Marked).__marks = marks;
  return marks.length;
}

/** What of it stands elsewhere now. What the answer replaced is no longer there to move. */
function moved(): string[] {
  return ((window as Marked).__marks ?? []).flatMap(({ el, what, left, top }) => {
    if (!el.isConnected || !el.checkVisibility({ visibilityProperty: true })) return [];
    const now = el.getBoundingClientRect();
    const [x, y] = [now.left + window.scrollX - left, now.top + window.scrollY - top];
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return [];
    return [`${what} by ${String(Math.round(x))}, ${String(Math.round(y))} px`];
  });
}

/** ``page``'s API reads that have not been answered, and every one it has sent. */
function reads(page: Page) {
  const open = new Set<unknown>();
  const sent = new Set<string>();
  page.on('request', (request) => {
    const { pathname, search } = new URL(request.url());
    if (request.method() !== 'GET' || !pathname.startsWith('/api/')) return;
    open.add(request);
    sent.add(pathname + search);
  });
  const answered = (request: unknown) => open.delete(request);
  page.on('requestfinished', answered);
  page.on('requestfailed', answered);
  return { open, sent };
}

/** One of a page's reads, what moved when its answer came, and what pointed nowhere before. */
export interface Late {
  read: string;
  moved: string[];
  nowhere: string[];
}

/** The controls whose ``aria-controls`` and the like name nothing on the page as it stands. */
async function nowhere(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withRules(['aria-valid-attr-value'])
    .analyze();
  return violations.flatMap(({ nodes }) => nodes.map(({ html }) => html.slice(0, 160)));
}

/**
 * Opens the page once to see what it reads, then once more for each of those reads with that
 * answer held back until everything else stands; then it comes, and what moved is told.
 * With ``then``, only what that step reads is held: the page's own reads are the page's test.
 */
export async function lateAnswers(
  page: Page,
  address: string,
  then?: (page: Page) => Promise<void>,
): Promise<Late[]> {
  const { open: unanswered, sent } = reads(page);
  /** Nothing but ``left`` reads on their way, and none begun by the last answer. */
  const quiet = async (left: number) => {
    let since = Date.now();
    await expect
      .poll(
        () => {
          if (unanswered.size > left) since = Date.now();
          return Date.now() - since;
        },
        { intervals: [25] },
      )
      .toBeGreaterThan(150);
  };
  const stands = () => settled(page);
  await page.goto(address);
  await stands();
  if (then) {
    sent.clear();
    await then(page);
    await stands();
  }

  const found: Late[] = [];
  for (const read of [...sent].sort()) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = 0;
    const url = (at: URL) => at.pathname + at.search === read;
    const hold = async (route: Route) => {
      held += 1;
      await gate;
      await route.fallback();
    };
    if (then) {
      await page.goto(address);
      await stands();
    }
    await page.route(url, hold);
    if (then) await then(page);
    else await page.goto(address);
    await expect.poll(() => held, `${read} is asked again`).toBeGreaterThan(0);
    await quiet(held);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(mark), 'something stands while it waits').toBeGreaterThan(0);
    const lost = await nowhere(page);
    release();
    await stands();
    found.push({ read, moved: await page.evaluate(moved), nowhere: lost });
    await page.unroute(url, hold);
  }
  return found;
}
