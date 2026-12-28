/**
 * What has changed in an account (V2.5, release 1): the snapshots of ``history``, 30 days
 * apart, the last beside the one before it. The numbers are the API's; the page works out only
 * how far one is from the other.
 */
import type { AccountDetail, HistoryEntry } from '../../api';
import { LEVEL_LABEL } from '../../copy';
import { amount, count, shortDate } from '../../format';
import { daysBetween } from '../../workflow/parts';
import { Dot } from '../accounts/Dot';
import { percentText } from '../workbench/signals';
import styles from './Account.module.css';
import { t } from './messages';

type Snapshot = HistoryEntry['snapshot'];

const ROWS: readonly {
  name: string;
  value: (snapshot: Snapshot) => number | null | undefined;
}[] = [
  { name: 'Active users', value: (s) => s.active_users },
  { name: 'Sessions', value: (s) => s.sessions_30d },
  { name: 'Key actions', value: (s) => s.key_actions_30d },
  { name: 'Seats', value: (s) => s.seats_purchased },
];

/** An exact amount ("507.75") in its smallest unit, so that no rounding enters a comparison. */
const minor = (mrr: string) => Math.round(Number(mrr) * 100);

/** "+8.6%", "−100.0%", "same"; from nothing there is no percentage, so what it was is said. */
export function change(before: number, now: number): string {
  if (before === now) return t('same');
  if (before <= 0) return t('was {0}', count(before));
  // Whole tenths of a percent, the rest left out, as the rules do: one fall is one number on
  // the page, here and among its signals.
  const tenths = Math.floor((Math.abs(now - before) * 1000) / before);
  const text = `${String(Math.floor(tenths / 10))}.${String(tenths % 10)}`;
  return `${now > before ? '+' : '−'}${percentText(text)}`;
}

export function Changed({ history }: { history: AccountDetail['history'] }) {
  const last = history.at(-1);
  const before = history.at(-2);
  if (!last) return null;
  const said = !before
    ? t('Only one snapshot, so there is nothing to compare with.')
    : daysBetween(before.snapshot.as_of_date, last.snapshot.as_of_date) === 30
      ? t('Now, against 30 days before. Sessions and key actions are of 30 days.')
      : t(
          'Now, against {0}. Sessions and key actions are of 30 days.',
          shortDate(before.snapshot.as_of_date),
        );
  const mrr = history.map(({ snapshot }) => minor(snapshot.mrr));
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
          const values = history.map(({ snapshot }) => value(snapshot) ?? null);
          const now = values.at(-1) ?? null;
          const then = values.at(-2) ?? null;
          return (
            <Row
              key={name}
              name={t(name)}
              values={values}
              now={now === null ? '—' : count(now)}
              change={now === null || then === null ? '—' : change(then, now)}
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
              ? change(minor(before.snapshot.mrr), minor(last.snapshot.mrr))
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
    </section>
  );
}

function Row({
  name,
  values,
  heard = values.map((v) => (v === null ? t('not recorded') : count(v))),
  now,
  change,
}: {
  name: string;
  /** What the line is drawn from. */
  values: readonly (number | null)[];
  /** The same values as a screen reader says them. */
  heard?: readonly string[];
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
