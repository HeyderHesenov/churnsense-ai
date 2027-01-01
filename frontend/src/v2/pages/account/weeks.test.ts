/** What the block of the last 52 weeks works out from the API's answer. */
import {
  blankYear,
  isAway,
  isDrawn,
  isUnknown,
  lastSeats,
  monthsOf,
  placeOf,
  runs,
  seatPath,
  topOf,
  usePath,
  WEEKS_AHEAD,
  within,
  type YearWeek,
} from './weeks';

const week = (state: YearWeek['state'], users: number | null, seats: number | null = null) => ({
  ...{ starts_on: '2026-01-05', state, active_users: users, seats },
  ...{ sessions: users, key_actions: users },
});
/** A trial, a week it paid, one without data, a real zero, and gone. */
const WEEKS: YearWeek[] = [
  week('trial', 3),
  week('customer', 4, 10),
  week('customer', null, 10),
  week('customer', 0, 12),
  week('ended', 2),
  week('none', null),
];

describe('a week without a figure', () => {
  it('is unknown of a customer or a trial, and nobody’s of the others', () => {
    expect(WEEKS.map(isUnknown)).toEqual([false, false, true, false, false, false]);
    expect(WEEKS.map(isAway)).toEqual([false, false, false, false, true, true]);
  });

  it('breaks the line, where a zero does not', () => {
    expect(WEEKS.map(isDrawn)).toEqual([true, true, false, true, false, false]);
    expect(runs(WEEKS, isDrawn)).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: 4 },
    ]);
    // A week alone has no line: a dot of the line's own width.
    expect(usePath(WEEKS, 10)).toBe('M0.5 70.00L1.5 60.00M3.5 100.00h0');
  });
});

describe('the seats', () => {
  it('begin with the payments, step, and stop when the customer leaves', () => {
    expect(seatPath(WEEKS, 20)).toBe('M1 50.00L2 50.00L2 50.00L3 50.00L3 40.00L4 40.00');
    expect(lastSeats(WEEKS)).toBe(3);
    expect(lastSeats([week('none', null)])).toBe(-1);
  });

  it('and the users fit under the top, which is never nothing', () => {
    expect(topOf(WEEKS)).toBeGreaterThan(12);
    expect(topOf([week('none', null)])).toBeGreaterThan(0);
  });
});

describe('the axis', () => {
  it('ends weeks after today, which stands where the weeks shown end', () => {
    const { period } = blankYear('2026-10-25');
    expect(period.starts).toBe('2025-10-27');
    expect(placeOf(period.starts, period.starts, 52)).toBe(0);
    expect(placeOf('2026-10-26', period.starts, 52)).toBeCloseTo((52 / (52 + WEEKS_AHEAD)) * 100);
  });

  it('names each month that begins on it', () => {
    expect(monthsOf({ starts: '2025-11-15', ends: '2026-02-01' })).toEqual([
      '2025-12-01',
      '2026-01-01',
      '2026-02-01',
    ]);
  });

  it('gives a week what happened from its Monday to its Sunday', () => {
    const on = (day: string) => day;
    const days = ['2026-01-04', '2026-01-05', '2026-01-11', '2026-01-12'];
    expect(within('2026-01-05', days, on)).toEqual(['2026-01-05', '2026-01-11']);
  });
});
