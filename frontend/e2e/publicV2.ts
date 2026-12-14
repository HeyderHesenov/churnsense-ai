/**
 * What the public V2 specs share: the session cookie's name and how it is looked at
 * without its value ever reaching a report, the API requests a page sends, and the words
 * a public page must never show (the local preview's).
 */
import type { BrowserContext, Cookie, Page } from '@playwright/test';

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

export const SESSION = '/api/v2/session';
export const STATUS = '/api/v2/workflow/status';
export const W = '/api/v2/workflow';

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
