import type { components } from '../../../api/v2.schema';
import type { CurrencyMovement, LifetimePoint, RetentionByQuarter, RevenueMonth } from '../../api';
import {
  ageAtStart,
  apart,
  band,
  CAME_IN,
  drawnWeeks,
  heat,
  heatScale,
  inOrder,
  largestIn,
  LAST_WEEK,
  LEFT,
  leftInAYear,
  monthScale,
  monthShown,
  pointWidth,
  quarterOf,
  quartersLater,
  steepest,
  stepped,
  steps,
  weekOfMonth,
  WHOLE_AT,
} from './figures';

type Quarter = RetentionByQuarter['quarters'][number];
type Group = components['schemas']['LifetimeGroup'];

const quarter = (...percents: string[]): Quarter => ({
  quarter: '2031-Q3',
  joined: { starts: '2031-07-01', ends: '2031-09-30' },
  customers: 10,
  cells: percents.map((percent, i) => ({ months: (i + 1) * 3, percent, stayed: 1 })),
});
const point = (week: number, percent: string, low = percent, high = percent): LifetimePoint => ({
  ...{ week, percent, low, high, observed: 9 },
});
const PARTS = {
  ...{ new: '10.00', expansion: '4.00', price_rise: '0.00', returned: '2.00' },
  ...{ departures: '-7.00', contraction: '-1.00' },
};
const month = (name: string, over: Partial<RevenueMonth> = {}): RevenueMonth => ({
  ...{ month: name, start_mrr: '100.00', came_in: '16.00', left: '-8.00', end_mrr: '108.00' },
  ...{ parts: PARTS, more_left_than_came: false, largest_departure_week: null },
  ...over,
});

describe('the quarters', () => {
  it('are read from their name, and have as many columns as the longest row', () => {
    expect(quarterOf('2031-Q3')).toEqual({ quarter: 3, year: '2031' });
    expect(quartersLater([quarter('90.0', '80.0'), quarter('91.0'), quarter()])).toEqual([1, 2]);
    expect(quartersLater([])).toEqual([]);
  });

  it('are coloured between their own lowest and highest share', () => {
    const scale = heatScale([quarter('90.5', '80.2'), quarter('71.9')]);
    expect(scale).toEqual({ low: 71, high: 91 });
    expect(heat('71', scale)).toBe(0);
    expect(heat('91', scale)).toBe(1);
    // One share alone has no scale to stand on, and is not divided by nothing.
    expect(heat('80', { low: 80, high: 80 })).toBe(1);
    expect(heatScale([quarter()])).toEqual({ low: 0, high: 100 });
  });

  it('fall most in one of them, counted only over the groups that reached it', () => {
    expect(steepest([quarter('95.0', '80.0', '79.0'), quarter('96.0')])).toBe(2);
    expect(steepest([quarter('80.0', '79.0'), quarter('82.0')])).toBe(1);
    expect(steepest([quarter('100.0')])).toBeNull();
    expect(steepest([])).toBeNull();
  });
});

describe('the lines of the lifetime', () => {
  it('hold a share until the week it changes, and end at the last week', () => {
    const weeks = [point(0, '100.0'), point(1, '100.0'), point(2, '90.0'), point(3, '90.0')];
    expect(stepped(weeks)).toBe('M0 0.0L2 0.0L2 10.0L3 10.0L3 10.0');
    expect(band([point(0, '90.0', '80.0', '95.0')])).toBe('M0 5.0L0 20.0Z');
  });

  it('are drawn to the month their last reading stands at', () => {
    const weeks = [point(LAST_WEEK, '50.0'), point(LAST_WEEK + 1, '40.0')];
    expect(drawnWeeks(weeks).map(({ week }) => week)).toEqual([LAST_WEEK]);
    expect(weekOfMonth(12)).toBe(52);
  });

  it('have names that stand apart, in their order and inside the drawing', () => {
    expect(apart([10, 50], 5, 100)).toEqual([10, 50]);
    expect(apart([50, 48, 49], 5, 100)).toEqual([58, 48, 53]);
    const pushed = apart([99, 98, 97], 5, 100);
    expect(pushed).toEqual([100, 95, 90]);
  });

  it('keep an order only when they keep it at every reading', () => {
    const group = (...percents: string[]): Group => ({
      ...{ group: 'x', customers: 1, left: 0, weeks: [] },
      readings: percents.map((percent, i) => ({
        ...{ months: i, percent, low: percent, high: percent, observed: 1 },
      })),
    });
    expect(inOrder([group('90.0', '80.0'), group('85.0', '70.0')])).toBe(true);
    expect(inOrder([group('90.0', '70.0'), group('85.0', '70.0')])).toBe(false);
    expect(inOrder([group('90.0')])).toBe(true);
  });

  it('count an age in months of the calendar', () => {
    expect(ageAtStart('2030-01-07', '2031-01-06')).toBe(12);
  });
});

describe('the movement', () => {
  it('goes from the start to the end through each part', () => {
    const places = steps('100.00', PARTS);
    let at = 100;
    for (const part of [...CAME_IN, ...LEFT]) {
      expect(places[part].from, part).toBe(at);
      at = places[part].to;
    }
    expect(at).toBe(108);
  });

  it('names the part that brought the most, and none where nothing came in', () => {
    expect(largestIn(PARTS)).toBe('new');
    expect(largestIn({ ...PARTS, returned: '11.00' })).toBe('returned');
    const none = { new: '0.00', expansion: '0.00', price_rise: '0.00', returned: '0.00' };
    expect(largestIn({ ...PARTS, ...none })).toBeNull();
  });

  it('shows the month asked for, else one in which more left, else the newest', () => {
    const months = ['2031-01', '2031-02', '2031-03'].map((name) => month(name));
    const book = (worse: string[]) =>
      ({ months, total: { months_more_left: worse } }) as unknown as CurrencyMovement;
    expect(monthShown(book(['2031-02']), '2031-01')?.month).toBe('2031-01');
    expect(monthShown(book(['2031-02']), '1999-01')?.month).toBe('2031-02');
    expect(monthShown(book([]), '')?.month).toBe('2031-03');
  });

  it('has a scale that holds every month, also one with nothing in it', () => {
    const scale = monthScale([month('2031-01'), month('2031-02', { left: '-40.00' })]);
    expect(scale.top).toBeGreaterThan(16);
    expect(scale.bottom).toBeLessThan(-40);
    expect(scale.ticks).toContain(0);
    const empty = monthScale([month('2031-01', { came_in: '0.00', left: '0.00' })]);
    expect(empty).toEqual({ top: 1, bottom: -1, ticks: [0] });
  });

  it('draws a point equally wide in every bar of the year, and the longest inside it', () => {
    for (const shares of [['104.2', '88.0'], ['150.0', '99.0'], ['100.0'], ['1.0', '100.5']]) {
      const width = pointWidth(shares);
      for (const share of shares) {
        const end = WHOLE_AT + (Number(share) - 100) * width;
        expect(end, share).toBeGreaterThanOrEqual(-1e-9);
        expect(end, share).toBeLessThanOrEqual(100 + 1e-9);
      }
    }
  });

  it('adds the accounts of the currencies, never their amounts', () => {
    const year = (accounts: number, kept: number) =>
      ({ year: { accounts, kept } }) as unknown as CurrencyMovement;
    expect(leftInAYear([year(60, 50), year(40, 30)])).toBeCloseTo(0.2);
    expect(leftInAYear([])).toBe(0);
  });
});
