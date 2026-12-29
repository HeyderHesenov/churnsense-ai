/**
 * Two visitors of the public V2 demo, each in a browser context of their own: each gets an
 * anonymous session and a workspace of its own, and what one changes - a task proposed, a
 * task approved, the simulated date - is in that workspace alone, read back from the
 * server's own state in both. Then one visitor starts a new session: a new, empty
 * workspace, the old one gone, and the other visitor's untouched.
 */
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { expect, follow, press, settled, test } from './fixtures';
import { count, READING, recordApi, SESSION, sessionCookie, W, type Sent } from './publicV2';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);

interface Visitor {
  context: BrowserContext;
  page: Page;
  sent: Sent[];
}

interface TaskPage {
  total: number;
  rows: { task_id: string; status: string }[];
}

interface Playbooks {
  applicable: { playbook: { playbook_id: string }; open_task_id: string | null }[];
}

async function visitor(browser: Browser, baseURL: string | undefined): Promise<Visitor> {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  follow(page);
  const sent = recordApi(page);
  await page.goto('/v2/actions');
  await settled(page);
  await expect(page.getByRole('region', { name: 'Workflow workspace' })).toBeVisible();
  return { context, page, sent };
}

/**
 * ``GET path`` from the visitor's own page, as the page itself would send it: the browser
 * adds the session cookie, so no test code ever handles it, and no report of a failed
 * request can show it (a Playwright request's call log lists the headers it sent).
 */
async function get(page: Page, path: string): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ([url, reading]) => {
      const answer = await fetch(url, {
        credentials: 'same-origin',
        headers: { ...reading, Accept: 'application/json' },
      });
      // A refusal is read to its end too: until then the page has a request under way.
      const body = (await answer.json()) as unknown;
      return { status: answer.status, body: answer.ok ? body : null };
    },
    [path, READING] as const,
  );
}

async function read<T>(v: Visitor, path: string): Promise<T> {
  const { status, body } = await get(v.page, path);
  expect(status, path).toBe(200);
  return body as T;
}

/** A task as the visitor's own workspace holds it: its status, or the refusal's status. */
async function taskIn(v: Visitor, id: string): Promise<string> {
  const { status, body } = await get(v.page, `${W}/tasks/${id}`);
  return body === null
    ? `HTTP ${String(status)}`
    : (body as { task: { status: string } }).task.status;
}

async function tasks(v: Visitor, query = ''): Promise<TaskPage> {
  return read<TaskPage>(v, `${W}/tasks?page_size=100${query}`);
}

async function today(v: Visitor): Promise<string> {
  return (await read<{ clock: { today: string } }>(v, `${W}/status`)).clock.today;
}

/** An attention account with a playbook that has no open task yet, in ``v``'s workspace. */
async function freshAccount(v: Visitor): Promise<string> {
  const { rows } = await read<{ rows: { account_id: string }[] }>(
    v,
    '/api/v2/accounts?level=attention&page_size=100',
  );
  for (const { account_id: id } of rows) {
    const found = await read<Playbooks>(v, `${W}/accounts/${id}/playbooks`);
    if (found.applicable.some((a) => a.open_task_id === null)) return id;
  }
  throw new Error('no attention account has a playbook without an open task');
}

test.describe.configure({ mode: 'serial' });

test('D and E: two visitors have separate workspaces; a new session starts an empty one', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const a = await visitor(browser, baseURL);
  const b = await visitor(browser, baseURL);
  try {
    // Two anonymous sessions, each made once: by reading, or in release 1 by a first change.
    const made = OPEN ? 0 : 1;
    expect(count(a.sent, 'POST', SESSION)).toBe(made);
    expect(count(b.sent, 'POST', SESSION)).toBe(made);

    // Both start from the same seeded scenario, on the same date.
    const start = await today(a);
    expect(await today(b)).toBe(start);
    const proposed = (await tasks(a, '&status=proposed')).rows[0]?.task_id ?? '';
    expect(proposed).not.toBe('');
    expect(await taskIn(b, proposed)).toBe('proposed');
    const totalB = (await tasks(b)).total;

    // Visitor A proposes a new task, from an account's page.
    const account = await freshAccount(a);
    await a.page.goto(`/v2/account?id=${account}`);
    await settled(a.page);
    const card = OPEN
      ? a.page.getByRole('main')
      : a.page.getByRole('region', { name: 'Retention tasks' });
    if (OPEN) await press(card.getByRole('button', { name: 'Plan a call' }));
    else await card.getByRole('button', { name: 'Show retention tasks' }).click();
    const offer = OPEN
      ? card.getByRole('group', { name: /^Plan a call with/ })
      : card
          .getByRole('list', { name: 'Playbooks that apply' })
          .getByRole('listitem')
          .filter({ has: a.page.getByRole('button', { name: 'Propose a task' }) })
          .first();
    const proposal = a.page.waitForResponse(
      (r) => new URL(r.url()).pathname === `${W}/tasks` && r.request().method() === 'POST',
    );
    await press(offer.getByRole('button', { name: OPEN ? 'Plan a call' : 'Propose a task' }));
    const created = await proposal;
    expect(created.status()).toBe(201);
    const newTask = ((await created.json()) as { task: { task_id: string } }).task.task_id;
    await expect(
      card.getByText(
        `${OPEN ? 'The call is planned' : 'Task proposed'}. It waits for a person to approve it.`,
      ),
    ).toBeVisible();

    // ... approves a seeded task, and moves the simulated date forward.
    await a.page.goto(`/v2/actions?task=${proposed}`);
    await settled(a.page);
    await press(a.page.getByRole('button', { name: 'Approve', exact: true }));
    await expect(
      a.page.getByRole('status').filter({ hasText: OPEN ? 'Approved.' : 'Moved to Approved.' }),
    ).toBeVisible();
    // A task's own page (release 1) has no clock: the date moves on the list's.
    if (OPEN) await a.page.goto('/v2/actions');
    await press(a.page.getByRole('button', { name: 'Move forward' }));
    await expect.poll(() => today(a)).not.toBe(start);
    const movedA = await today(a);

    const cookieA = await sessionCookie(a.context);
    expect(cookieA).not.toBeNull();
    expect(count(b.sent, 'POST', SESSION)).toBe(made);

    // A's workspace holds all three changes ...
    expect(await taskIn(a, newTask)).toBe('proposed');
    expect(await taskIn(a, proposed)).toBe('approved');
    // ... and B's none of them: B cannot read A's task, and its own copy is unchanged.
    expect(await taskIn(b, newTask)).toBe('HTTP 404');
    expect(await taskIn(b, proposed)).toBe('proposed');
    expect((await tasks(b)).total).toBe(totalB);
    expect(await today(b)).toBe(start);
    // B's page, read again from its own workspace, shows the same.
    await b.page.goto(`/v2/actions?task=${proposed}`);
    await settled(b.page);
    await expect(b.page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    if (OPEN) await b.page.goto('/v2/actions');
    await expect(b.page.getByText(/^Simulated date/)).toContainText('October 31, 2026');

    // B changes its own date: A's does not move with it.
    await b.page.getByLabel('Move the date forward', { exact: true }).selectOption('1');
    await press(b.page.getByRole('button', { name: 'Move forward' }));
    await expect.poll(() => today(b)).not.toBe(start);
    const movedB = await today(b);
    expect(movedB).not.toBe(movedA);
    expect(await today(a)).toBe(movedA);
    const cookieB = await sessionCookie(b.context);
    expect(cookieB).not.toBeNull();
    expect(cookieA?.same(cookieB)).toBe(false);

    // E: A starts a new demo session from the page, and confirms it. What A's browser holds
    // now is kept aside, unread, to show afterwards that its session opens nothing any more.
    const before = await a.context.storageState();
    await a.page.goto('/v2/actions');
    await settled(a.page);
    const bar = a.page.getByRole('region', { name: 'Workflow workspace' });
    await press(bar.getByRole('button', { name: 'Start a new demo session' }));
    const ended = a.page.waitForResponse(
      (r) => new URL(r.url()).pathname === SESSION && r.request().method() === 'DELETE',
    );
    const begun = a.page.waitForResponse(
      (r) => new URL(r.url()).pathname === SESSION && r.request().method() === 'POST',
    );
    await press(bar.getByRole('button', { name: 'Discard and start again' }));
    expect((await ended).status()).toBe(204);
    if (!OPEN) expect((await begun).status()).toBe(201);
    // The page reads the new workspace: the scenario's first date again.
    await expect(a.page.getByText(/^Simulated date/)).toContainText('October 31, 2026');

    // None of A's changes are there ...
    if (OPEN) expect(await sessionCookie(a.context)).toBeNull();
    expect(await today(a)).toBe(start);
    expect(await taskIn(a, newTask)).toBe('HTTP 404');
    expect(await taskIn(a, proposed)).toBe('proposed');
    // With release 1 open the workspace itself comes with the next change, as a first one does.
    if (OPEN) {
      await press(bar.getByRole('button', { name: 'Move forward' }));
      expect((await begun).status()).toBe(201);
      await expect.poll(() => today(a)).toBe(movedA);
      expect(await taskIn(a, newTask)).toBe('HTTP 404');
    }
    // ... in a new workspace, under a new cookie ...
    const renewed = await sessionCookie(a.context);
    expect(renewed).not.toBeNull();
    expect(renewed?.same(cookieA)).toBe(false);
    // ... and the old session is gone: its cookie opens nothing any more.
    const stale = await browser.newContext({ baseURL, storageState: before });
    try {
      const page = await stale.newPage();
      await page.goto('/v2/about'); // the About page asks for nothing, a session least of all
      expect(await sessionCookie(stale)).not.toBeNull();
      expect((await get(page, `${W}/status`)).status).toBe(401);
    } finally {
      await stale.close();
    }
    // B's workspace is exactly as B left it.
    expect(cookieB?.same(await sessionCookie(b.context))).toBe(true);
    expect(await today(b)).toBe(movedB);
    expect(await taskIn(b, proposed)).toBe('proposed');
    expect((await tasks(b)).total).toBe(totalB);
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
