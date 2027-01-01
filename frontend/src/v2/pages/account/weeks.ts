/**
 * What the block of an account's last 52 weeks (V2.5, release 2) works out from the API's
 * answer: places on its axis, and which weeks are drawn. A week without a figure is one of two
 * things, and the API's ``state`` says which: of a customer or a trial the data did not arrive,
 * and the line breaks; of anybody else there was no customer, and the week is marked as such.
 */
import type { AccountYear } from '../../api';
import { addDays, daysBetween } from '../../workflow/parts';

export type YearWeek = AccountYear['weeks'][number];

/** Weeks of the axis after today: room for a renewal that is near. */
export const WEEKS_AHEAD = 6;
/** Room above the highest line, for the words that stand there. */
const HEADROOM = 1.16;
/** How many weeks wide a span is that has its name inside it, also on a phone. */
export const NAMED_WEEKS = 24;

export interface Run {
  from: number;
  /** The week after its last. */
  to: number;
}

/** The runs of weeks for which ``of`` holds. */
export function runs(weeks: readonly YearWeek[], of: (week: YearWeek) => boolean): Run[] {
  const found: Run[] = [];
  weeks.forEach((week, i) => {
    if (!of(week)) return;
    const last = found.at(-1);
    if (last?.to === i) last.to = i + 1;
    else found.push({ from: i, to: i + 1 });
  });
  return found;
}

/** A customer or on a trial at the week's end: only then does its use say how the week went. */
export const isThere = ({ state }: YearWeek): boolean => state === 'customer' || state === 'trial';
export const isAway = (week: YearWeek): boolean => !isThere(week);
/** Somebody was there, and no data came. */
export const isUnknown = (week: YearWeek): boolean => isThere(week) && week.active_users === null;
export const isDrawn = (week: YearWeek): boolean => isThere(week) && week.active_users !== null;

/** The top of the scale: the most seats or users, with room above. */
export const topOf = (weeks: readonly YearWeek[]): number =>
  Math.max(1, ...weeks.map((w) => Math.max(w.seats ?? 0, isDrawn(w) ? (w.active_users ?? 0) : 0))) *
  HEADROOM;

const height = (value: number, top: number): string => (100 - (value / top) * 100).toFixed(2);

/** The line of use, broken where a week has none to draw; a week alone is a dot. */
export const usePath = (weeks: readonly YearWeek[], top: number): string =>
  runs(weeks, isDrawn)
    .map(({ from, to }) => {
      const points = weeks
        .slice(from, to)
        .map((week, i) => `${String(from + i + 0.5)} ${height(week.active_users ?? 0, top)}`);
      return points.length === 1 ? `M${String(points[0])}h0` : `M${points.join('L')}`;
    })
    .join('');

/** The seats paid for, level through each week, only where there were any. */
export const seatPath = (weeks: readonly YearWeek[], top: number): string =>
  runs(weeks, ({ seats }) => seats !== null)
    .map(({ from, to }) => {
      const steps = weeks.slice(from, to).map((week, i) => {
        const y = height(week.seats ?? 0, top);
        return `${String(from + i)} ${y}L${String(from + i + 1)} ${y}`;
      });
      return `M${steps.join('L')}`;
    })
    .join('');

/** The last week with seats, where their number is written. */
export const lastSeats = (weeks: readonly YearWeek[]): number =>
  weeks.findLastIndex(({ seats }) => seats !== null);

/** Where a date stands on the axis of ``weeks`` weeks and those ahead, as an SVG length. */
export function placeOf(date: string, starts: string, weeks: number): number {
  return (daysBetween(starts, date) / ((weeks + WEEKS_AHEAD) * 7)) * 100;
}

/** The first day of each month that begins on the axis, the weeks ahead included. */
export function monthsOf({ starts, ends: today }: AccountYear['period']): string[] {
  // The name of a month that begins in the last days would leave the drawing.
  const ends = addDays(today, (WEEKS_AHEAD - 3) * 7);
  const found: string[] = [];
  let [year = 0, month = 0] = starts.slice(0, 7).split('-').map(Number);
  for (;;) {
    const day = `${String(year)}-${String(month).padStart(2, '0')}-01`;
    if (day > ends) return found;
    if (day >= starts) found.push(day);
    [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
  }
}

/** What happened in the week that begins on ``starts``. */
export function within<T>(starts: string, all: readonly T[], on: (each: T) => string): T[] {
  const ends = addDays(starts, 6);
  return all.filter((each) => on(each) >= starts && on(each) <= ends);
}

/** A year with nothing in it: it holds the block's room until the answer is here. */
export function blankYear(ends: string, weeks = 52): Omit<AccountYear, 'dataset'> {
  const starts = addDays(ends, 1 - weeks * 7);
  // Dates as long as the real ones in each language; they are never shown.
  const [before, now] = [starts.slice(0, 4), ends.slice(0, 4)];
  return {
    account_id: '',
    account_name: '',
    period: { starts, ends },
    weeks: Array.from({ length: weeks }, (_, i) => ({
      ...{ starts_on: addDays(starts, i * 7), state: 'customer' as const, seats: null },
      ...{ active_users: null, sessions: null, key_actions: null },
    })),
    ...{ events: [], slow_tickets: [], late_invoices: [], rules: [], notes: [], definitions: {} },
    seasons: [
      { kind: 'holidays', starts: `${before}-12-22`, ends: `${now}-01-04` },
      { kind: 'august', starts: `${now}-08-03`, ends: `${now}-09-06` },
    ],
  };
}
