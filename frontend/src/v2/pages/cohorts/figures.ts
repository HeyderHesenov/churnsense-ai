/**
 * What the Cohorts page (V2.5, release 2) works out from the API's answers: places for drawing,
 * and which of its sentences the figures allow. Every figure it writes is the API's own, as the
 * API cut it; an amount only ever meets another amount of its currency.
 */
import { scaleLinear } from 'd3-scale';
import type {
  CurrencyMovement,
  CustomerLifetime,
  LifetimePoint,
  RetentionByQuarter,
  RevenueMonth,
} from '../../api';

type Quarter = RetentionByQuarter['quarters'][number];
type Split = CustomerLifetime['splits'][number];
type Parts = RevenueMonth['parts'];

/** The digits of ``value``, as an SVG length in percent. */
export const percentOf = (value: number, whole = 100): string =>
  `${String(whole > 0 ? (value / whole) * 100 : 0)}%`;

// --- retention by the quarter joined ---------------------------------------------------------------

/** "2025-Q1" -> its quarter, 1 to 4, and its year. */
export function quarterOf(name: string): { quarter: number; year: string } {
  const [year = '', quarter = ''] = name.split('-Q');
  return { quarter: Number(quarter), year };
}

/** The quarters that have a cell in some row: the table's columns. */
export const quartersLater = (rows: readonly Quarter[]): number[] =>
  Array.from({ length: Math.max(0, ...rows.map((row) => row.cells.length)) }, (_, i) => i + 1);

/** The ends of the colours' scale: the shares shown, out to whole percents. */
export function heatScale(rows: readonly Quarter[]): { low: number; high: number } {
  const shares = rows.flatMap((row) => row.cells.map((cell) => Number(cell.percent)));
  if (shares.length === 0) return { low: 0, high: 100 };
  return { low: Math.floor(Math.min(...shares)), high: Math.ceil(Math.max(...shares)) };
}

export const heat = (percent: string, { low, high }: { low: number; high: number }): number =>
  high > low ? (Number(percent) - low) / (high - low) : 1;

/** The quarter after joining in which the share falls most, on the average of the groups. */
export function steepest(rows: readonly Quarter[]): number | null {
  let most: { quarter: number; fall: number } | null = null;
  for (const quarter of quartersLater(rows)) {
    const falls = rows.flatMap(({ cells }) => {
      const now = cells[quarter - 1];
      const before = quarter === 1 ? '100' : cells[quarter - 2]?.percent;
      return now && before !== undefined ? [Number(before) - Number(now.percent)] : [];
    });
    const fall = falls.reduce((sum, each) => sum + each, 0) / falls.length;
    if (fall > (most?.fall ?? 0)) most = { quarter, fall };
  }
  return most?.quarter ?? null;
}

// --- customer lifetime -----------------------------------------------------------------------------

/**
 * How far the lines are drawn, in months: past the third annual renewal, where the last reading
 * stands. The API follows the oldest customers for a year longer.
 */
export const LAST_MONTH = 37;
const WEEKS_A_MONTH = 365.25 / 12 / 7;
export const weekOfMonth = (month: number): number => Math.round(month * WEEKS_A_MONTH);
export const monthsAt = (week: number): number => week / WEEKS_A_MONTH;
export const LAST_WEEK = weekOfMonth(LAST_MONTH);
/** The months named under the lines. */
export const MONTHS_NAMED = [0, 6, 12, 18, 24, 30, 36] as const;
/** The weeks in which an annual contract comes up for renewal. */
export const RENEWALS = [52, 104, 156] as const;

export const drawnWeeks = (weeks: readonly LifetimePoint[]): LifetimePoint[] =>
  weeks.filter(({ week }) => week <= LAST_WEEK);

/** A share that holds from one week to the next, and then steps: the corners of its line. */
function corners(
  weeks: readonly LifetimePoint[],
  share: 'percent' | 'low' | 'high',
): [number, number][] {
  const found: [number, number][] = [];
  let held: number | null = null;
  weeks.forEach((point, i) => {
    const y = 100 - Number(point[share]);
    if (y === held && i < weeks.length - 1) return;
    if (held !== null) found.push([point.week, held]);
    found.push([point.week, y]);
    held = y;
  });
  return found;
}

const path = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${String(x)} ${y.toFixed(1)}`).join('');

/** The line of a group, in weeks across and percents down. */
export const stepped = (weeks: readonly LifetimePoint[]): string => path(corners(weeks, 'percent'));
/** The area between the two ends of its 95% range. */
export const band = (weeks: readonly LifetimePoint[]): string =>
  `${path([...corners(weeks, 'high'), ...corners(weeks, 'low').reverse()])}Z`;

/** Where the names at the ends of the lines stand: each at its line, never on one another. */
export function apart(places: readonly number[], gap: number, last: number): number[] {
  const order = places.map((place, i) => ({ place, i })).sort((a, b) => a.place - b.place);
  order.forEach((each, n) => {
    const above = order[n - 1];
    if (above) each.place = Math.max(each.place, above.place + gap);
  });
  for (let n = order.length - 1, floor = last; n >= 0; n -= 1, floor -= gap) {
    const each = order[n];
    if (each) each.place = Math.min(each.place, floor);
  }
  return [...order].sort((a, b) => a.i - b.i).map(({ place }) => place);
}

/** Whether each group keeps a larger share than the one after it, at every reading. */
export function inOrder(groups: readonly Split['groups'][number][]): boolean {
  return groups.every((group, i) => {
    const next = groups[i + 1];
    return (
      !next ||
      group.readings.every((r, n) => Number(r.percent) > Number(next.readings[n]?.percent ?? 100))
    );
  });
}

/** How many months old the customers of ``joined`` were when the data started. */
export const ageAtStart = (joined: string, starts: string): number =>
  Math.round(monthsAt((Date.parse(starts) - Date.parse(joined)) / (7 * 86_400_000)));

// --- the movement of recurring revenue -------------------------------------------------------------

export type Part = keyof Parts;
/** What came in, then what left, in the order they are drawn and listed. */
export const CAME_IN = ['new', 'expansion', 'price_rise', 'returned'] as const;
export const LEFT = ['departures', 'contraction'] as const;

/** The part that brought the most, or nothing where nothing came in. */
export function largestIn(parts: Parts): (typeof CAME_IN)[number] | null {
  const [most] = [...CAME_IN].sort((a, b) => Number(parts[b]) - Number(parts[a]));
  return most && Number(parts[most]) > 0 ? most : null;
}

/** The month shown: the one the address names, else one in which more left, else the newest. */
export function monthShown(
  { months, total }: CurrencyMovement,
  named: string,
): RevenueMonth | undefined {
  const find = (name: string | undefined) => months.find(({ month }) => month === name);
  return find(named) ?? find(total.months_more_left[0]) ?? months.at(-1);
}

export interface Step {
  from: number;
  to: number;
}

/** Where each part starts and ends between the start and the end, in the order listed. */
export function steps(start: string, parts: Parts): Record<Part, Step> {
  let at = Number(start);
  const places = {} as Record<Part, Step>;
  for (const part of [...CAME_IN, ...LEFT]) {
    const from = at;
    at += Number(parts[part]);
    places[part] = { from, to: at };
  }
  return places;
}

/** The scale of the months' bars: room above and below for their names, and the amounts named. */
export function monthScale(months: readonly RevenueMonth[]): {
  top: number;
  bottom: number;
  ticks: number[];
} {
  const up = Math.max(0, ...months.map((m) => Number(m.came_in)));
  const down = Math.max(0, ...months.map((m) => -Number(m.left)));
  const ticks = scaleLinear().domain([-down, up]).ticks(5);
  return { top: up * 1.12 || 1, bottom: -down * 1.12 || -1, ticks: up + down > 0 ? ticks : [0] };
}

/** The line of 100% stands here in each bar of the year, and a point is this wide at most. */
export const WHOLE_AT = 78;
const POINT = 4;

/** How wide one point is drawn: the same in every bar, and the longest still fits. */
export function pointWidth(shares: readonly string[]): number {
  const away = shares.map((share) => Number(share) - 100);
  const less = Math.max(0, ...away.map((d) => -d));
  const more = Math.max(0, ...away);
  return Math.min(
    POINT,
    less > 0 ? WHOLE_AT / less : POINT,
    more > 0 ? (100 - WHOLE_AT) / more : POINT,
  );
}

/** Of every currency's accounts of a year ago, the share that left: counts may be added. */
export function leftInAYear(currencies: readonly CurrencyMovement[]): number {
  const sum = (of: 'accounts' | 'kept') => currencies.reduce((n, { year }) => n + year[of], 0);
  return sum('accounts') > 0 ? 1 - sum('kept') / sum('accounts') : 0;
}
