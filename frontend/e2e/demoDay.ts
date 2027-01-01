/**
 * The workspace's date as a page of the workflow tells and moves it: the strip at the end of
 * the page in release 1, the bar at its top while the release is closed. One place for both, so
 * that a journey reads the same with the switch open and closed.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { press } from './fixtures';
import { plus } from './publicV2';

const RELEASES = parseReleases(process.env[RELEASES_SWITCH]);
const OPEN = RELEASES.has(1);
/** Release 2 shows the generated history, whose last day is a Sunday; the 500 accounts end later. */
export const HISTORY = RELEASES.has(2);
/** Release 2 opens the Data Hub on seven files; the check of one is a part of its own there. */
export const ONE_FILE = HISTORY ? '/v2/data-hub?check=snapshot' : '/v2/data-hub';
const START = HISTORY ? '2026-10-25' : '2026-10-31';

/** The day this many days after the scenario's first one, or before it: "2026-10-31". */
export const day = (after: number): string => plus(START, after);
/** A day as the pages write it: "Oct 31, 2026", or "October 31, 2026". */
export const written = (iso: string, month: 'short' | 'long' = 'short'): string =>
  new Intl.DateTimeFormat('en-US', {
    month,
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
export const shortDay = (after: number): string => written(day(after));
export const longDay = (after: number): string => written(day(after), 'long');

/** The strip or the bar: the date, the steps, the way to a new session and what was refused. */
export const demoTime = (page: Page): Locator =>
  page.getByRole('region', { name: OPEN ? 'Time in this demo' : 'Workflow workspace' });

/** The line that says which day it is there. */
export const demoDate = (page: Page): Locator =>
  demoTime(page).getByText(OPEN ? /^Today in this demo: / : /^Simulated date/);

/** The scenario's first day, as that line writes it. */
export const FIRST_DAY = OPEN ? shortDay(0) : longDay(0);

/** Moves the date on by this many days, as a person does; what it brings is the caller's. */
export async function skipAhead(page: Page, days: 1 | 7 | 30 = 7): Promise<void> {
  const time = demoTime(page);
  if (OPEN) {
    const name = days === 1 ? '1 day' : `${String(days)} days`;
    await press(time.getByRole('button', { name, exact: true }));
    return;
  }
  await time.getByLabel('Move the date forward', { exact: true }).selectOption(String(days));
  await press(time.getByRole('button', { name: 'Move forward' }));
}

/** The rows of a list of tasks, its headings aside: a table by its roles or by its elements. */
export const taskRows = (table: Locator): Locator =>
  table.getByRole('row').filter({ has: table.page().getByRole('rowheader') });
