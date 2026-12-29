/**
 * The workspace's date as a page of the workflow tells and moves it: the strip at the end of
 * the page in release 1, the bar at its top while the release is closed. One place for both, so
 * that a journey reads the same with the switch open and closed.
 */
import type { Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { press } from './fixtures';

const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);

/** The strip or the bar: the date, the steps, the way to a new session and what was refused. */
export const demoTime = (page: Page): Locator =>
  page.getByRole('region', { name: OPEN ? 'Time in this demo' : 'Workflow workspace' });

/** The line that says which day it is there. */
export const demoDate = (page: Page): Locator =>
  demoTime(page).getByText(OPEN ? /^Today in this demo: / : /^Simulated date/);

/** 31 October 2026, the scenario's first day, as that line writes it. */
export const FIRST_DAY = OPEN ? 'Oct 31, 2026' : 'October 31, 2026';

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
