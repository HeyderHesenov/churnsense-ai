/** What the Portfolio page works out for itself: where a dot stands, an order, one share. */
import type { CurrencySummary, PortfolioSummary } from '../../api';
import { summary } from '../../test/v2Api';
import { byAccounts } from '../../currencies';
import { barWidth, COLUMNS, dots, exposedShare, rankedRules, rowsFor } from './figures';

const currency = (changes: Partial<CurrencySummary>): CurrencySummary => {
  const [first] = summary().currencies;
  if (!first) throw new Error('the fixture has a currency');
  return { ...first, ...changes };
};
const places = (path: string) =>
  [...path.matchAll(/M([\d.]+) ([\d.]+)h0/g)].map(([, x, y]) => `${x ?? ''},${y ?? ''}`);

describe('the dots', () => {
  it('are as many as the accounts of each level, no two in one place', () => {
    const counts = { attention: 184, watch: 79, no_signals: 132 };
    const rows = rowsFor(395);
    expect(rows).toBe(5);
    const drawn = dots(counts, rows);
    for (const level of ['attention', 'watch', 'no_signals'] as const) {
      expect(places(drawn[level])).toHaveLength(counts[level]);
    }
    const all = Object.values(drawn).flatMap(places);
    expect(new Set(all).size).toBe(395);
    // Attention first, watch from where it ends, column by column.
    expect(places(drawn.attention).slice(0, 2)).toEqual(['5.5,5.5', '5.5,16.5']);
    expect(places(drawn.watch)[0]).toBe('401.5,49.5');
  });

  it('need another row only when the 85 columns are full', () => {
    expect([1, COLUMNS, COLUMNS + 1, 425, 426].map(rowsFor)).toEqual([1, 1, 2, 5, 6]);
    expect(rowsFor(0)).toBe(1);
  });
});

describe('the currencies', () => {
  it('stand by their number of accounts, then by code, whatever they pay', () => {
    const given = [
      currency({ currency: 'EUR', accounts: 5, active_mrr: '999999.00' }),
      currency({ currency: 'USD', accounts: 5, active_mrr: '1.00' }),
      currency({ currency: 'GBP', accounts: 9, active_mrr: '2.00' }),
      currency({ currency: 'AZN', accounts: 5, active_mrr: '500.00' }),
    ];
    expect(byAccounts(given).map((c) => c.currency)).toEqual(['GBP', 'AZN', 'EUR', 'USD']);
    expect(given.map((c) => c.currency)).toEqual(['EUR', 'USD', 'GBP', 'AZN']);
  });

  it('have an exposed share only of their own active MRR, and none of nothing', () => {
    expect(exposedShare(currency({ exposed_mrr: '1237413.44', active_mrr: '2180361.10' }))).toBe(
      '56.7%',
    );
    // 0.57 * 1000 is 569.99… in floating point: the share is worked out in whole cents.
    expect(exposedShare(currency({ exposed_mrr: '0.57', active_mrr: '1.00' }))).toBe('57.0%');
    expect(exposedShare(currency({ exposed_mrr: '99999.99', active_mrr: '100000.00' }))).toBe(
      '99.9%',
    );
    expect(exposedShare(currency({ exposed_mrr: '0', active_mrr: '10.00' }))).toBe('0.0%');
    expect(exposedShare(currency({ exposed_mrr: '0', active_mrr: '0.00' }))).toBeNull();
  });
});

describe('the rules', () => {
  const rules = (rule_counts: NonNullable<PortfolioSummary['rule_counts']> | null) =>
    rankedRules({ ...summary(), rule_counts }).map((rule) => [rule.code, rule.accounts]);

  it('stand by how many accounts each marks', () => {
    expect(
      rules([
        { code: 'payment_past_due', accounts: 3 },
        { code: 'renewal_due', accounts: 8 },
      ]),
    ).toEqual([
      ['renewal_due', 8],
      ['payment_past_due', 3],
    ]);
  });

  it('without a count have none, not a zero, and come after a rule that has one', () => {
    expect(rankedRules(summary())[0]?.accounts).toBeUndefined();
    for (const none of [null, []]) {
      expect(rules(none)).toEqual([
        ['payment_past_due', undefined],
        ['renewal_due', undefined],
      ]);
    }
    expect(rules([{ code: 'renewal_due', accounts: 0 }])).toEqual([
      ['renewal_due', 0],
      ['payment_past_due', undefined],
    ]);
  });
});

it('a bar is as long as its figure beside the longest, and nothing beside nothing', () => {
  expect([barWidth(50, 50), barWidth(25, 100), barWidth(0, 100), barWidth(0, 0)]).toEqual([
    '100%',
    '25%',
    '0%',
    '0%',
  ]);
});
