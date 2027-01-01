/**
 * What has changed in an account (V2.5, release 1): the snapshots of ``history``, 30 days
 * apart (28 in the generated history), the last beside the one before it. The numbers are the
 * API's; the page works out only how far one is from the other.
 */
import { Button } from '../../../components/ui/Button';
import type { AccountDetail } from '../../api';
import { LEVEL_LABEL } from '../../copy';
import { amount, count, shortDate } from '../../format';
import { cents, cutPercent } from '../../percent';
import { isWeekly, used, type Snapshot, type Used } from '../../usage';
import { daysBetween } from '../../workflow/parts';
import { Dot } from '../accounts/Dot';
import styles from './Account.module.css';
import { t } from './messages';

const ROWS: readonly { name: string; value: (snapshot: Snapshot) => Used | null }[] = [
  { name: 'Active users', value: (s) => used(s, 'active_users') },
  { name: 'Sessions', value: (s) => used(s, 'sessions_30d') },
  { name: 'Key actions', value: (s) => used(s, 'key_actions_30d') },
  {
    name: 'Seats',
    value: ({ seats_purchased: seats }) =>
      typeof seats === 'number' ? { size: seats, text: count(seats) } : null,
  },
];

/** "+8.6%", "−100.0%", "same"; from nothing there is no percentage, so what it was is said. */
export function change(before: number, now: number, was = count(before)): string {
  if (before === now) return t('same');
  if (before <= 0) return t('was {0}', was);
  // Cut as the rules cut it: one fall is one number on the page, here and among its signals.
  return `${now > before ? '+' : '−'}${cutPercent(Math.abs(now - before), before)}`;
}

export function Changed({
  history,
  table,
}: {
  history: AccountDetail['history'];
  /** The button that shows every snapshot in full, where the page keeps the table closed. */
  table?: { id: string; shown: boolean; onShow: (shown: boolean) => void };
}) {
  const last = history.at(-1);
  const before = history.at(-2);
  if (!last) return null;
  const said = !before
    ? t('Only one snapshot, so there is nothing to compare with.')
    : isWeekly(last.snapshot) &&
        daysBetween(before.snapshot.as_of_date, last.snapshot.as_of_date) === 28
      ? t('Now, against 4 weeks before. Use is the average week of 4 weeks.')
      : daysBetween(before.snapshot.as_of_date, last.snapshot.as_of_date) === 30
        ? t('Now, against 30 days before. Sessions and key actions are of 30 days.')
        : t(
            'Now, against {0}. Sessions and key actions are of 30 days.',
            shortDate(before.snapshot.as_of_date),
          );
  const mrr = history.map(({ snapshot }) => cents(snapshot.mrr));
  // Amounts in two currencies are not compared.
  const oneCurrency = before?.snapshot.currency === last.snapshot.currency;
  return (
    <section aria-labelledby="changed-title" className={styles.card}>
      <div>
        <h2 id="changed-title">{t('What has changed')}</h2>
        <p className={styles.p}>{said}</p>
      </div>
      <div role="table" aria-labelledby="changed-title" className={styles.changed}>
        <div role="row" className={styles.dates}>
          <span role="columnheader">
            <span className="sr">{t('Metric')}</span>
          </span>
          <span role="columnheader">
            <span>{shortDate(history[0]?.snapshot.as_of_date ?? last.snapshot.as_of_date)}</span>
            <span>{shortDate(last.snapshot.as_of_date)}</span>
          </span>
          <span role="columnheader">
            <span className="sr">{t('Now')}</span>
          </span>
          <span role="columnheader">
            <span className="sr">{t('Change')}</span>
          </span>
        </div>
        {ROWS.map(({ name, value }) => {
          const values = history.map(({ snapshot }) => value(snapshot));
          const now = values.at(-1) ?? null;
          const then = values.at(-2) ?? null;
          return (
            <Row
              key={name}
              name={t(name)}
              values={values.map((v) => v?.size ?? null)}
              heard={values.map((v) => v?.text ?? t('not recorded'))}
              now={now?.text ?? '—'}
              change={now === null || then === null ? '—' : change(then.size, now.size, then.text)}
            />
          );
        })}
        <Row
          name="MRR"
          values={mrr}
          heard={history.map(({ snapshot }) => amount(snapshot.mrr, snapshot.currency))}
          now={amount(last.snapshot.mrr, last.snapshot.currency)}
          change={
            before && oneCurrency
              ? change(cents(before.snapshot.mrr), cents(last.snapshot.mrr))
              : '—'
          }
        />
        <div role="row">
          <span role="rowheader">{t('Rules said')}</span>
          <span role="cell" className={styles.levels}>
            {history.map(({ snapshot, assessment }) => {
              const level = assessment.level ?? 'not_assessed';
              return (
                <span key={snapshot.as_of_date}>
                  <Dot level={level} />
                  <span className="sr">
                    {shortDate(snapshot.as_of_date)}: {t(LEVEL_LABEL[level])}
                  </span>
                </span>
              );
            })}
          </span>
          <span role="cell" className={styles.now} data-wide="">
            {t(LEVEL_LABEL[last.assessment.level ?? 'not_assessed'])}
          </span>
        </div>
      </div>
      {table && (
        <Button
          className={styles.toggle}
          aria-expanded={table.shown}
          aria-controls={table.shown ? table.id : undefined}
          onClick={() => table.onShow(!table.shown)}
        >
          {table.shown ? t('Hide the table') : t('Show the table')}
        </Button>
      )}
    </section>
  );
}

function Row({
  name,
  values,
  heard,
  now,
  change,
}: {
  name: string;
  /** What the line is drawn from. */
  values: readonly (number | null)[];
  /** The same values as a screen reader says them. */
  heard: readonly string[];
  now: string;
  change: string;
}) {
  return (
    <div role="row">
      <span role="rowheader">{name}</span>
      <span role="cell">
        <Line values={values} />
        <span className="sr">{heard.join(', ')}</span>
      </span>
      <strong role="cell" className={styles.now}>
        {now}
      </strong>
      <span role="cell">{change}</span>
    </div>
  );
}

/** The values from nothing to their highest, joined where both ends are known. */
function Line({ values }: { values: readonly (number | null)[] }) {
  const top = Math.max(1, ...values.map((v) => v ?? 0));
  const x = (i: number) => (values.length < 2 ? 98 : 1 + (i / (values.length - 1)) * 97);
  const y = (v: number) => 28 - (v / top) * 24;
  const steps = values.map((v, i) => {
    if (v === null) return '';
    const joined = i > 0 && values[i - 1] !== null;
    return `${joined ? 'L' : 'M'}${String(x(i))} ${String(y(v))}`;
  });
  const last = values.at(-1) ?? null;
  const at = last === null ? '' : `M${String(x(values.length - 1))} ${String(y(last))}h0`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className={styles.spark}
    >
      <path d={steps.join('')} />
      {/* A line of no length with round ends: a dot that the stretched drawing keeps round. */}
      <path d={at} className={styles.end} />
    </svg>
  );
}
