/**
 * Cohorts against answers of other books than the demo's: each sentence stands only where the
 * figures say it, in three languages; an empty answer and a failed one say so.
 */
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Lang } from '../../../i18n/lang';
import { renderAt } from '../../../test/render';
import { recordRequests, server } from '../../../test/server';
import type {
  CustomerLifetime,
  RetentionByQuarter,
  RevenueMonth,
  RevenueMovement,
} from '../../api';
import { dataset, summary, SUMMARY, v2Answer, v2Refuse } from '../../test/v2Api';

const RETENTION = '/api/v2/cohorts/retention';
const LIFETIME = '/api/v2/cohorts/lifetime';
const REVENUE = '/api/v2/cohorts/revenue';
const SAID = { dataset: dataset(), definitions: {}, notes: [] };

const retention = (over: Partial<RetentionByQuarter> = {}): RetentionByQuarter => ({
  ...SAID,
  data_starts: '2031-01-06',
  quarters: [
    {
      ...{ quarter: '2031-Q2', joined: { starts: '2031-04-01', ends: '2031-06-30' } },
      customers: 41,
      cells: [
        { months: 3, percent: '93.1', stayed: 38 },
        { months: 6, percent: '61.7', stayed: 25 },
      ],
    },
    {
      ...{ quarter: '2031-Q3', joined: { starts: '2031-07-01', ends: '2031-09-30' } },
      customers: 1,
      cells: [{ months: 3, percent: '100.0', stayed: 1 }],
    },
  ],
  returned: { returns: 1, customers: 1 },
  trials: { started: 20, converted: 11, ended_unpaid: 6, running: 3 },
  ...over,
});

const week = (n: number, percent: string) => ({
  ...{ week: n, percent, low: percent, high: percent, observed: 7 },
});
const group = (
  name: string,
  at: string[],
): CustomerLifetime['splits'][number]['groups'][number] => ({
  ...{ group: name, customers: 50, left: 9 },
  weeks: Array.from({ length: 162 }, (_, n) => week(n, n < 52 ? '100.0' : (at[0] ?? ''))),
  readings: [13, 25, 37].map((months, i) => ({
    ...{ months, percent: at[i] ?? '', low: at[i] ?? '', high: at[i] ?? '', observed: 7 },
  })),
});
const lifetime = (annual = ['82.3', '70.4', '60.5']): CustomerLifetime => ({
  ...SAID,
  ...{ data_starts: '2031-01-06', customers: 100 },
  before_data: {
    ...{ customers: 30, largest_week: { starts: '2030-07-01', ends: '2030-07-07' } },
    ...{ largest_week_customers: 12, largest_week_is_first: false },
  },
  splits: [
    {
      by: 'billing_interval',
      groups: [group('annual', annual), group('monthly', ['71.1', '55.2', '44.3'])],
    },
  ],
});

const PARTS = {
  ...{ new: '10.00', expansion: '4.00', price_rise: '1.00', returned: '2.00' },
  ...{ departures: '-7.00', contraction: '-1.00' },
};
const month = (name: string, over: Partial<RevenueMonth> = {}): RevenueMonth => ({
  ...{ month: name, start_mrr: '100.00', came_in: '17.00', left: '-8.00', end_mrr: '109.00' },
  ...{ parts: PARTS, more_left_than_came: false, largest_departure_week: null },
  ...over,
});
const share = (percent: string) => ({ percent, numerator: '1.00', denominator: '1.00' });
function revenue(nrr: string, months = [month('2031-01'), month('2031-02')]): RevenueMovement {
  const worse = months.filter((m) => m.more_left_than_came).map((m) => m.month);
  return {
    ...SAID,
    currencies: [
      {
        ...{ currency: 'EUR', months },
        total: {
          ...{ start_mrr: '100.00', came_in: '17.00', left: '-8.00', end_mrr: '109.00' },
          ...{ parts: PARTS, months: months.length, months_more_left: worse },
        },
        year: {
          ...{ starts: '2030-03-03', ends: '2031-03-02', accounts: 50, kept: 40 },
          ...{ start_mrr: '90.00', end_mrr: '95.00' },
          ...{ nrr: share(nrr), grr: share('81.2'), customers_kept: share('80.0') },
        },
      },
    ],
  };
}

async function open(tab: 'retention' | 'lifetime' | 'revenue', more = '') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PUBLIC', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', '1,2');
  const { App } = await import('../../../app/App');
  const { setLanguage, resetLanguage } = await import('../../../i18n/lang');
  const { missingMessages } = await import('../../../i18n/translate');
  resetLanguage();
  return {
    ...renderAt(<App />, `/v2/cohorts?tab=${tab}${more}`),
    speak: (lang: Lang) => act(() => setLanguage(lang)),
    missing: missingMessages,
  };
}

beforeEach(() => {
  server.use(
    v2Answer('get', SUMMARY, summary()),
    v2Answer('get', RETENTION, retention()),
    v2Answer('get', LIFETIME, lifetime()),
    v2Answer('get', REVENUE, revenue('104.9')),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  window.localStorage.clear();
});

const main = () => screen.getByRole('main');

describe('retention', () => {
  it('names the year and the quarters as each language does', async () => {
    const page = await open('retention');
    await screen.findByRole('table');
    const said = { az: '2031-ci ilin ikinci rübündə', ru: 'во втором квартале 2031 года' };
    for (const lang of ['az', 'ru'] as const) {
      page.speak(lang);
      expect(main()).toHaveTextContent(said[lang]);
      expect(main()).toHaveTextContent(lang === 'az' ? 'iki rübdən sonra' : 'через два квартала');
    }
  });

  it('says the longest followed group, and no zero for a quarter still to come', async () => {
    await open('retention');
    const table = await screen.findByRole('table');
    expect(main()).toHaveTextContent(
      'Of customers who joined in the second quarter of 2031, 61.7% are still here two quarters later.',
    );
    const last = within(table).getAllByRole('row').at(-1) as HTMLElement;
    expect(within(last).getByRole('rowheader')).toHaveTextContent('1 customer');
    expect(
      within(last)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['100.0%', 'Not reached yet']);
  });

  it('asks for the part it shows, and for no other', async () => {
    const seen = recordRequests();
    await open('retention');
    await screen.findByRole('table');
    expect(seen.map((url) => url.pathname).filter((path) => path.includes('cohorts'))).toEqual([
      RETENTION,
    ]);
  });
});

describe('the lifetime', () => {
  it('speaks of an order only where the lines keep one', async () => {
    const first = await open('lifetime');
    await screen.findByRole('slider');
    expect(main()).toHaveTextContent('Annual customers stay longer.');
    first.unmount();
    server.use(v2Answer('get', LIFETIME, lifetime(['60.0', '70.4', '40.0'])));
    await open('lifetime');
    await screen.findByRole('slider');
    expect(main()).not.toHaveTextContent('Annual customers stay longer.');
    expect(main()).toHaveTextContent('This is what was observed.');
  });

  it('does not call a week the first of the history when it is not', async () => {
    await open('lifetime');
    await screen.findByRole('slider');
    expect(main()).not.toHaveTextContent('where the generated history begins');
  });
});

describe('the revenue', () => {
  it('says that the rest pay more only where they do', async () => {
    const first = await open('revenue');
    await screen.findByRole('region', { name: 'The chosen month' });
    expect(screen.getByRole('heading', { name: /the rest now pay more/ })).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'In no month did more leave than come in' }),
    ).toBeVisible();
    first.unmount();
    server.use(v2Answer('get', REVENUE, revenue('97.4')));
    await open('revenue');
    await screen.findByRole('region', { name: 'The chosen month' });
    expect(screen.queryByRole('heading', { name: /the rest now pay more/ })).toBeNull();
  });

  it('opens at the month in which more left, and says whose departures they were', async () => {
    const bad = month('2031-01', {
      ...{ came_in: '5.00', left: '-9.00', end_mrr: '96.00', more_left_than_came: true },
      parts: { ...PARTS, new: '0.00', expansion: '3.00', price_rise: '0.00', departures: '-8.00' },
      largest_departure_week: {
        ...{ joined: { starts: '2030-07-01', ends: '2030-07-07' }, accounts: 3 },
        ...{ mrr: '-6.00', percent: '66.6', is_first: false },
      },
    });
    server.use(v2Answer('get', REVENUE, revenue('104.9', [bad, month('2031-02')])));
    await open('revenue');
    const chosen = await screen.findByRole('region', { name: 'The chosen month' });
    expect(within(chosen).getByRole('heading')).toHaveTextContent('January 2031');
    expect(main()).toHaveTextContent('66.6% of the MRR lost');
    expect(main()).toHaveTextContent('Only in January 2031 did more leave than come in');
    await userEvent.click(screen.getAllByRole('radio').at(-1) as HTMLElement);
    expect(within(chosen).getByRole('heading')).toHaveTextContent('February 2031');
    expect(main()).not.toHaveTextContent('of the MRR lost');
    expect(window.location.search).toContain('month=2031-02');
  });
});

describe('the page', () => {
  it.each(['retention', 'lifetime', 'revenue'] as const)(
    'says every word of %s in the three languages',
    async (tab) => {
      const page = await open(tab);
      await screen.findByRole('tabpanel');
      await screen.findByRole(
        tab === 'retention' ? 'table' : tab === 'lifetime' ? 'slider' : 'radiogroup',
      );
      for (const lang of ['az', 'ru'] as const) {
        page.speak(lang);
        expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('How long');
      }
      expect(page.missing()).toEqual([]);
    },
  );

  it('says why there is nothing to follow, and where to look', async () => {
    server.use(v2Answer('get', RETENTION, retention({ quarters: [] })));
    await open('retention');
    expect(await screen.findByText('Not enough history for cohorts')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Data Hub' })).toHaveAttribute(
      'href',
      '/v2/data-hub',
    );
  });

  it('keeps its place when a part failed, and asks again when told to', async () => {
    server.use(v2Refuse('get', REVENUE, 404, 'not_found'));
    await open('revenue');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The cohorts could not be loaded. Nothing was changed.');
    server.use(v2Answer('get', REVENUE, revenue('104.9')));
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('How long do customers stay?')).toHaveFocus();
    expect(await screen.findByRole('region', { name: 'The chosen month' })).toBeVisible();
  });
});
