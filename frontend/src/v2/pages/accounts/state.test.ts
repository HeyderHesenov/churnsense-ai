/**
 * Every address of the Accounts page before V2.5 asks for the same accounts on the new one:
 * the two pages read each address, and what they ask the API may differ in the order alone.
 */
import { ACCOUNT_PARAMS, accountQuery } from '../AccountsPage';
import type { Values } from '../../../app/params';
import { hiddenFilters, LIST_PARAMS, listQuery, viewOf, VIEWS, type State } from './state';

type Params = typeof LIST_PARAMS | typeof ACCOUNT_PARAMS;
function read<S extends Params>(params: S, address: string): Values<S> {
  const search = new URLSearchParams(address);
  const parse = Object.entries(params) as [string, Params[keyof Params]][];
  return Object.fromEntries(
    parse.map(([key, param]) => [key, param.parse(search.getAll(key))]),
  ) as unknown as Values<S>;
}
const state = (address: string): State => read(LIST_PARAMS, address);
const asked = (address: string) => listQuery(state(address));

const VALUES: Record<string, string[]> = {
  level: ['attention', 'watch', 'no_signals', 'not_assessed', 'attention&level=watch', 'bad'],
  status: ['trialing', 'active', 'past_due', 'paused', 'canceled', 'active&status=paused', 'x'],
  currency: ['EUR', 'GBP', 'USD', 'CHF', 'eur', ''],
  segment: ['SMB', 'enterprise', 'No%20such', '%00', 'x'.repeat(65)],
  renewal_within_days: ['0', '30', '45', '366', '367', '-1', '1.5', 'soon'],
  q: ['copper', 'DEMO-ACC-000188', '%25_', 'x'.repeat(101)],
  sort: ['priority', 'renewal_asc', 'mrr_desc', 'call_order', 'bad'],
  page: ['1', '2', '10000', '10001', '0'],
  page_size: ['1', '10', '25', '50', '100', '101'],
};
const single = Object.entries(VALUES).flatMap(([key, values]) =>
  values.map((value) => `${key}=${value}`),
);
/** Each value beside each value of every other key: a pair is enough for keys to interfere. */
const pairs = single.flatMap((a, i) =>
  single
    .slice(i + 1)
    .filter((b) => b.split('=')[0] !== a.split('=')[0])
    .map((b) => `${a}&${b}`),
);

describe('an address of the old Accounts page', () => {
  it('has the same keys as the new one’s', () => {
    expect(Object.keys(LIST_PARAMS)).toEqual(Object.keys(ACCOUNT_PARAMS));
    expect(Object.keys(VALUES)).toEqual(Object.keys(ACCOUNT_PARAMS));
  });

  it('asks for the same accounts, whatever its keys', () => {
    expect(pairs.length).toBeGreaterThan(900);
    for (const address of ['', ...single, ...pairs]) {
      const { sort: oldSort, ...before } = accountQuery(read(ACCOUNT_PARAMS, address));
      const { sort, ...after } = asked(address);
      expect(after, address).toEqual(before);
      // The order is the old one too, but where the address left it to the page.
      if (sort !== 'call_order') expect(sort, address).toBe(oldSort);
      else expect(address, address).not.toMatch(/sort=(priority|renewal_asc)/);
    }
  });

  it.each([
    ['', 'call_order'],
    ['sort=mrr_desc', 'call_order'],
    ['sort=mrr_desc&currency=EUR', 'mrr_desc'],
    ['sort=priority', 'priority'],
    ['sort=renewal_asc', 'renewal_asc'],
    ['sort=call_order', 'call_order'],
  ])('“%s” is ordered by %s', (address, sort) => {
    expect(asked(address).sort).toBe(sort);
  });

  it('is never given the new order: the API’s default stays another', () => {
    expect(LIST_PARAMS.sort.write(null)).toBeUndefined();
  });
});

describe('the five views', () => {
  it.each([
    ['', 'all'],
    ['currency=EUR&q=x&segment=SMB', 'all'],
    ['level=attention', 'attention'],
    ['renewal_within_days=30', 'renewal'],
    ['status=past_due', 'late'],
    ['level=no_signals&sort=priority', 'quiet'],
    ['level=attention&status=past_due', undefined],
    ['level=attention&level=watch', undefined],
    ['renewal_within_days=60', undefined],
  ])('“%s” is %s', (address, id) => {
    expect(viewOf(state(address))?.id).toBe(id);
  });

  it('are five, each found again by its own keys', () => {
    expect(VIEWS).toHaveLength(5);
    for (const view of VIEWS) expect(viewOf(view.keys)).toBe(view);
  });
});

describe('the filters no card shows', () => {
  it.each([
    ['', 0],
    ['level=attention&currency=EUR&q=x', 0],
    ['segment=SMB', 1],
    ['level=attention&segment=SMB', 1],
    ['renewal_within_days=60', 1],
    ['level=attention&status=past_due', 2],
    ['level=watch&status=active&renewal_within_days=90&segment=SMB', 4],
  ])('“%s”: %i', (address, count) => {
    expect(hiddenFilters(state(address))).toBe(count);
  });
});
