/**
 * How much an account used the product at a snapshot. The 500 generated accounts count 30 days;
 * the generated history (V2.5, release 2) gives the average week of the four weeks before, to
 * two decimals. A page asks here for a count's value and its name and need not know which.
 */
import { V25_HISTORY } from '../app/words';
import type { AccountDetail, AccountRow } from './api';
import { count, decimalText } from './format';
import { cents } from './percent';

export type Snapshot = AccountDetail['latest'];

export const USE_METRICS = ['sessions_30d', 'key_actions_30d', 'active_users'] as const;
export type UseMetric = (typeof USE_METRICS)[number];

const WEEKLY = {
  sessions_30d: 'sessions',
  key_actions_30d: 'key_actions',
  active_users: 'active_users',
} as const;

const NAMES: Readonly<Record<UseMetric, string>> = {
  sessions_30d: 'Sessions, 30 days',
  key_actions_30d: 'Key actions, 30 days',
  active_users: 'Active users',
};
const WEEKLY_NAMES: Readonly<Record<UseMetric, string>> = {
  sessions_30d: 'Sessions a week',
  key_actions_30d: 'Key actions a week',
  active_users: 'Active users a week',
};

/**
 * Whether the account pays month by month now. Who is billed monthly but is on a trial, never
 * paid or has left pays nothing.
 */
export function paysMonthly(account: {
  status: AccountRow['status'];
  billing_interval?: AccountRow['billing_interval'] | undefined;
}): boolean {
  return (
    V25_HISTORY &&
    account.billing_interval === 'monthly' &&
    (account.status === 'active' || account.status === 'past_due')
  );
}

export interface Used {
  /** To draw and to compare: the count, or the weekly average in whole hundredths. */
  size: number;
  /** As a reader sees it. */
  text: string;
}

/** Whether the snapshot counts weeks. */
export function isWeekly(snapshot: Snapshot): boolean {
  return V25_HISTORY && Boolean(snapshot.weekly);
}

/** The metric's full name, a dictionary key, as this snapshot counts it. */
export function metricName(metric: UseMetric, snapshot: Snapshot | undefined): string {
  return (snapshot && isWeekly(snapshot) ? WEEKLY_NAMES : NAMES)[metric];
}

export function used(snapshot: Snapshot, metric: UseMetric): Used | null {
  if (isWeekly(snapshot)) {
    const average = snapshot.weekly?.[WEEKLY[metric]] ?? null;
    return average === null ? null : { size: cents(average), text: decimalText(average) };
  }
  const value = snapshot[metric];
  return typeof value === 'number' ? { size: value, text: count(value) } : null;
}
