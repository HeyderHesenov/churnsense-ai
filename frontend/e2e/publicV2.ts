/**
 * What the public V2 specs share: the session cookie's name and how it is looked at
 * without its value ever reaching a report, the API requests a page sends, and the words
 * a public page must never show (the local preview's).
 */
import { expect, type BrowserContext, type Cookie, type Page } from '@playwright/test';
import type { components } from '../src/api/v2.schema';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { press, tabsEnded } from './fixtures';

/** The anonymous session's cookie (src/churnsense/workspace/public_sessions.py). */
export const COOKIE = '__Host-churnsense-v2';

/** The session cookie's attributes, without its value: safe to compare and to report. */
export type Attributes = Omit<Cookie, 'value'>;

/** ``context``'s session cookie: its attributes, and a way to compare its value unseen. */
export interface SessionCookie {
  attributes: Attributes;
  /** Whether ``other`` holds the same value: a boolean, so no report shows either. */
  same: (other: SessionCookie | null) => boolean;
}

/** Each cookie's value, kept out of the object a test holds (and could print). */
const VALUES = new WeakMap<SessionCookie, string>();

export async function sessionCookie(context: BrowserContext): Promise<SessionCookie | null> {
  const found = (await context.cookies()).find((cookie) => cookie.name === COOKIE);
  if (!found) return null;
  const { value, ...attributes } = found;
  const held = (other: SessionCookie | null) => other !== null && VALUES.get(other) === value;
  const cookie: SessionCookie = { attributes, same: held };
  VALUES.set(cookie, value);
  return cookie;
}

/** One API request the page sent, and its answer: method, path and status only. */
export interface Sent {
  method: string;
  path: string;
  status: number | null;
}

/** Every API request ``page`` sends from now on, with its status once answered. */
export function recordApi(page: Page): Sent[] {
  const sent: Sent[] = [];
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (!url.pathname.startsWith('/api/')) return;
    sent.push({
      method: response.request().method(),
      path: url.pathname,
      status: response.status(),
    });
  });
  return sent;
}

export function count(sent: readonly Sent[], method: string, path: string | RegExp): number {
  return sent.filter(
    (s) => s.method === method && (typeof path === 'string' ? s.path === path : path.test(s.path)),
  ).length;
}

/** V2.5, release 1: reading opens no workspace, and the first change does. */
const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);
/** What a page of that release sends with a read before there is a workspace. */
export const READING: Record<string, string> = OPEN ? { 'X-ChurnSense-Workspace': 'shared' } : {};

export const SESSION = '/api/v2/session';
export const STATUS = '/api/v2/workflow/status';
export const W = '/api/v2/workflow';

const osIsMac = process.platform === 'darwin';

/**
 * One step on with the keyboard, or back. Safari on a Mac goes from field to field with Tab and
 * reaches buttons and links with Option as well, unless its reader chose otherwise.
 */
export async function tabKey(page: Page, back = false): Promise<void> {
  const mac = page.context().browser()?.browserType().name() === 'webkit' && osIsMac;
  await page.keyboard.press(`${mac ? 'Alt+' : ''}${back ? 'Shift+' : ''}Tab`);
}
/** Words true of the local preview only: never on a page of the public demo. */
export const LOCAL_ONLY = [
  'Local preview',
  'local switches',
  'Local workflow',
  'local server',
  'Local demo reviewer',
  'make v2-preview',
  'V2 preview switch',
  'on this machine',
  'local only',
  'CHURNSENSE_V2_DATA_HUB_PREVIEW',
  'local_demo_principal',
] as const;

/** The local-only words ``page`` shows, if any. */
export async function localWords(page: Page): Promise<string[]> {
  const text = await page.locator('body').innerText();
  return LOCAL_ONLY.filter((word) => text.includes(word));
}

export type Schemas = components['schemas'];

/**
 * ``path``'s answer, asked by the page itself: with its visitor's session. A read comes after
 * the page's own read of the same, if one is under way, and after every read of the visitor's
 * other tabs. A change, like the page's own first one, opens the workspace if there is none, and
 * tells the page as another tab would.
 */
export async function ask<T>(page: Page, path: string, body?: unknown): Promise<T> {
  if (body === undefined) await tabsEnded(page, path);
  return page.evaluate(
    async ([path, body, reading, session]) => {
      if (body !== undefined && Object.keys(reading).length > 0) {
        const opened = await fetch(session, { method: 'POST' });
        if (!opened.ok) throw new Error(`${String(opened.status)} for ${session}`);
        if (((await opened.json()) as { created: boolean }).created) {
          const tabs = new BroadcastChannel('churnsense:workspace');
          tabs.postMessage('opened');
          tabs.close();
        }
      }
      const answer = await fetch(
        path,
        body === undefined
          ? { headers: reading }
          : {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            },
      );
      if (!answer.ok) throw new Error(`${String(answer.status)} for ${path}`);
      return (await answer.json()) as unknown;
    },
    [path, body, READING, SESSION] as const,
  ) as Promise<T>;
}

/** The next step of a task's own page. */
export const step = (page: Page) => page.locator('section[aria-labelledby="step-title"]');
/** Presses a button of it, as a person does: not while the page still reads (``press``). */
export const act = (page: Page, name: string | RegExp, key?: string) =>
  press(step(page).getByRole('button', { name }), key);

export const plus = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Tasks due ``days`` after the workspace's date, on accounts that have none open; their accounts. */
export async function propose(page: Page, days: readonly number[]): Promise<string[]> {
  const { clock } = await ask<Schemas['WorkflowStatus']>(page, `${W}/status`);
  const list = await ask<Schemas['AccountPage']>(page, '/api/v2/accounts?page_size=100');
  const made: string[] = [];
  for (const { account_id } of list.rows) {
    const day = days[made.length];
    if (day === undefined) break;
    const offer = await ask<Schemas['AccountPlaybooks']>(
      page,
      `${W}/accounts/${account_id}/playbooks`,
    );
    const [first] = offer.applicable;
    if (!first || offer.tasks.length > 0) continue;
    await ask(page, `${W}/tasks`, {
      account_id,
      playbook_id: first.playbook.playbook_id,
      due_date: plus(clock.today, day),
    });
    made.push(account_id);
  }
  expect(made).toHaveLength(days.length);
  return made;
}
