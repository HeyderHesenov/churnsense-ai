/**
 * The list of Accounts in the address (V2.5, release 1). The keys, their bounds and what each
 * one asks for are those of the page before it, so an old address opens the same accounts.
 * Only the order an address leaves out is new: the order of the calls.
 */
import { param, type Values } from '../../../app/params';
import type { AccountQuery, PortfolioSummary } from '../../api';
import { V25_HISTORY } from '../../../app/words';
import { STATUSES as CONTRACT } from '../../fields';

/** The contract's statuses; the generated history (release 2) has one more. */
export const STATUSES = [...CONTRACT, ...(V25_HISTORY ? (['trial_ended'] as const) : [])];

export const LEVELS = ['attention', 'watch', 'no_signals', 'not_assessed'] as const;
export type LevelKey = (typeof LEVELS)[number];
/** Printable text, as the API's search and segment filters require. */
const PRINTABLE = /^[^\p{Cc}]*$/u;

export const LIST_PARAMS = {
  level: param.list(LEVELS, [] as readonly LevelKey[]),
  status: param.list(STATUSES, [] as readonly (typeof STATUSES)[number][]),
  currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }),
  segment: param.text({ pattern: PRINTABLE, maxLength: 64 }),
  renewal_within_days: param.optionalInt({ min: 0, max: 366 }),
  q: param.text({ pattern: PRINTABLE, maxLength: 100 }),
  sort: param.optional(['priority', 'renewal_asc', 'mrr_desc']),
  page: param.int({ min: 1, max: 10_000, fallback: 1 }),
  page_size: param.int({ min: 1, max: 100, fallback: 25 }),
};
export type State = Values<typeof LIST_PARAMS>;
export type Order = NonNullable<State['sort']> | 'call_order';

/** Amounts are ordered within one currency only; without one the address names no order. */
export function orderOf({ sort, currency }: Pick<State, 'sort' | 'currency'>): Order {
  return sort === null || (sort === 'mrr_desc' && !currency) ? 'call_order' : sort;
}

/** The API's query for this state: empty filters left out. */
export function listQuery(state: State): AccountQuery {
  return {
    ...(state.level.length > 0 && { level: [...state.level] }),
    ...(state.status.length > 0 && { status: [...state.status] }),
    ...(state.currency && { currency: state.currency }),
    ...(state.segment && { segment: state.segment }),
    ...(state.renewal_within_days !== null && { renewal_within_days: state.renewal_within_days }),
    ...(state.q && { q: state.q }),
    sort: orderOf(state),
    page: state.page,
    page_size: state.page_size,
  };
}

/** The keys a card of the page's top sets; it leaves the others as they are. */
type ViewKeys = Pick<State, 'level' | 'status' | 'renewal_within_days'>;
interface View {
  id: string;
  title: string;
  line: string;
  keys: ViewKeys;
  /** How many of all the accounts it holds, as the summary counts them. */
  count: (summary: PortfolioSummary) => number | undefined;
}

const NONE: ViewKeys = { level: [], status: [], renewal_within_days: null };
/** The window of the rule on renewals that asks for attention. */
const SOON = 30;

export const VIEWS: readonly View[] = [
  {
    id: 'all',
    title: 'All accounts',
    line: 'in this demo',
    keys: NONE,
    count: (s) => s.total_accounts,
  },
  {
    id: 'attention',
    title: 'Attention',
    line: 'a rule asks for a look now',
    keys: { ...NONE, level: ['attention'] },
    count: (s) => s.levels.attention,
  },
  {
    id: 'renewal',
    title: 'Renew within 30 days',
    line: 'by their renewal date',
    keys: { ...NONE, renewal_within_days: SOON },
    count: (s) => s.renewals.find((w) => w.from_days === 0 && w.to_days === SOON)?.accounts,
  },
  {
    id: 'late',
    title: 'Payment past due',
    line: 'an invoice is not paid',
    keys: { ...NONE, status: ['past_due'] },
    count: (s) => s.rule_counts?.find((rule) => rule.code === 'payment_past_due')?.accounts,
  },
  {
    id: 'quiet',
    title: 'No signals',
    line: 'no rule fired',
    keys: { ...NONE, level: ['no_signals'] },
    count: (s) => s.levels.no_signals,
  },
];

const same = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

/** The card whose view the address shows, whatever the other filters are. */
export function viewOf(state: ViewKeys): View | undefined {
  return VIEWS.find(
    ({ keys }) =>
      same(keys.level, state.level) &&
      same(keys.status, state.status) &&
      keys.renewal_within_days === state.renewal_within_days,
  );
}

/** The filters under "More filters" that are on and that no card at the top shows. */
export function hiddenFilters(state: State): number {
  const { level, status, renewal_within_days: days, segment } = state;
  const shown = viewOf(state) !== undefined;
  const own = shown
    ? 0
    : [level.length > 0, status.length > 0, days !== null].filter(Boolean).length;
  return own + (segment ? 1 : 0);
}
