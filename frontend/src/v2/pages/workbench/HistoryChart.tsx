/**
 * An account's snapshots, oldest first, as the API returned them: one usage
 * count per snapshot drawn as a bar (heights scaled to the largest count
 * shown - drawing only), over the level the rules gave each snapshot then,
 * and the same rows as a table. Amounts are not drawn: an amount is the API's
 * exact decimal text and is shown only as text, in the table.
 */
/* The table carries its table roles explicitly (see the table below); the lint rules call
   them redundant, or wrongly treat table cells as interactive. */
/* eslint-disable jsx-a11y-x/no-redundant-roles, jsx-a11y-x/no-interactive-element-to-noninteractive-role */
import { ChartFrame } from '../../../components/charts/ChartFrame';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { Segmented } from '../../../components/ui/Toggle';
import { cx } from '../../../lib/style';
import type { AccountDetail, HistoryEntry } from '../../api';
import { LEVEL_LABEL, STATUS_LABEL } from '../../copy';
import { amount, count, shortDate } from '../../format';
import { LevelBadge } from '../../parts';
import { USE_METRICS, used, metricName, type Used, type UseMetric } from '../../usage';
import styles from '../../V2.module.css';
import { t } from './messages';
import { signalTitle } from './signals';
import w from './Workbench.module.css';

export const HISTORY_METRICS = USE_METRICS;
export type HistoryMetric = UseMetric;

/** The switch's short names; the chart and its table use the full ones (``metricName``). */
const SHORT: Readonly<Record<HistoryMetric, string>> = {
  sessions_30d: 'Sessions',
  key_actions_30d: 'Key actions',
  active_users: 'Active users',
};

function titles(entry: HistoryEntry): string {
  return entry.assessment.indicators.map((i) => signalTitle(i)).join(', ');
}

export function HistoryChart({
  data,
  metric,
  onMetric,
}: {
  data: AccountDetail;
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
}) {
  const { history } = data;
  const full = (m: HistoryMetric) => t(metricName(m, history.at(-1)?.snapshot));
  const name = full(metric);
  const values = history.map((entry) => used(entry.snapshot, metric));
  const top = Math.max(1, ...values.map((v) => v?.size ?? 0));
  const shown = (v: Used | null) => v?.text ?? t('not recorded');
  return (
    <Card titleId="history-title">
      <CardHeader
        id="history-title"
        title={t('Snapshot history')}
        subtitle={t(
          '{0} {0|snapshot|snapshots}, each with the level the rules gave it then.',
          history.length,
        )}
        aside={
          <Segmented
            label={t('Metric')}
            small
            value={metric}
            onChange={onMetric}
            options={HISTORY_METRICS.map((m) => ({ value: m, label: t(SHORT[m]) }))}
          />
        }
      />
      {history.length > 0 && (
        <ChartFrame
          label={t(
            '{0} at each snapshot: {1}',
            name,
            history
              .map(
                (entry, i) => `${shortDate(entry.snapshot.as_of_date)} ${shown(values[i] ?? null)}`,
              )
              .join(', '),
          )}
          table={{
            caption: t('{0} at each snapshot', name),
            columns: [t('Snapshot'), name, t('Level')],
            rows: history.map((entry, i) => [
              shortDate(entry.snapshot.as_of_date),
              shown(values[i] ?? null),
              t(LEVEL_LABEL[entry.assessment.level ?? 'not_assessed']),
            ]),
          }}
        >
          <div className={w.history}>
            {history.map((entry, i) => {
              const value = values[i] ?? null;
              const height = value === null ? 0 : (value.size / top) * 100;
              const level = entry.assessment.level ?? 'not_assessed';
              return (
                <div key={entry.snapshot.as_of_date} className={w.historyColumn}>
                  <span className={w.historyValue}>{value?.text ?? '—'}</span>
                  <svg className={w.historyBar} viewBox="0 0 10 100" preserveAspectRatio="none">
                    <rect
                      x="0"
                      y={100 - height}
                      width="10"
                      height={height}
                      className={w.historyFill}
                      data-level={level}
                      data-grow="y"
                    />
                  </svg>
                  <span className={w.historyNode} data-level={level} />
                  <span className={w.historyDate}>{shortDate(entry.snapshot.as_of_date)}</span>
                  {/* LevelBadge's look, with the name in a span of its own that can end in an ellipsis. */}
                  <span className={cx(styles.level, w.historyLevel)} data-level={level}>
                    <span className={w.historyLevelName}>{t(LEVEL_LABEL[level])}</span>
                  </span>
                  <span className={w.historyTitles}>
                    {entry.assessment.indicators.length > 0
                      ? titles(entry)
                      : entry.assessment.eligibility === 'not_assessed'
                        ? t('Not assessed')
                        : t('No signal')}
                  </span>
                </div>
              );
            })}
          </div>
        </ChartFrame>
      )}
      <HistoryTable history={history} />
    </Card>
  );
}

/**
 * Every snapshot in full: what was known on its date, and what the rules said then. Cards in a
 * narrow frame (Workbench.module.css, `.historyFrame`): the roles keep it a table for screen
 * readers, since a changed `display` drops the native semantics.
 */
export function HistoryTable({
  history,
  seats = false,
}: {
  history: AccountDetail['history'];
  /** With the seats paid for, where no other part of the page shows them by date. */
  seats?: boolean;
}) {
  const full = (m: HistoryMetric) => t(metricName(m, history.at(-1)?.snapshot));
  return (
    <div className={cx(styles.tableWrap, w.historyFrame)}>
      <table
        role="table"
        aria-label={t('Snapshot history table')}
        className={cx(styles.table, w.historyTable)}
      >
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              {t('Snapshot')}
            </th>
            <th scope="col" role="columnheader">
              {t('Status')}
            </th>
            <th scope="col" role="columnheader" className={styles.num}>
              MRR
            </th>
            {seats && (
              <th scope="col" role="columnheader" className={styles.num}>
                {t('Seats purchased')}
              </th>
            )}
            <th scope="col" role="columnheader" className={styles.num}>
              {full('active_users')}
            </th>
            <th scope="col" role="columnheader" className={styles.num}>
              {full('sessions_30d')}
            </th>
            <th scope="col" role="columnheader" className={styles.num}>
              {full('key_actions_30d')}
            </th>
            <th scope="col" role="columnheader">
              {t('Level')}
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {history.map((entry) => {
            const { snapshot, assessment } = entry;
            return (
              <tr role="row" key={snapshot.as_of_date}>
                <th scope="row" role="rowheader">
                  {shortDate(snapshot.as_of_date)}
                </th>
                <td role="cell" data-label={t('Status')}>
                  {t(STATUS_LABEL[snapshot.status])}
                </td>
                <td role="cell" className={styles.num} data-label="MRR">
                  {amount(snapshot.mrr, snapshot.currency)}
                </td>
                {seats && (
                  <td role="cell" className={styles.num} data-label={t('Seats purchased')}>
                    {typeof snapshot.seats_purchased === 'number'
                      ? count(snapshot.seats_purchased)
                      : '—'}
                  </td>
                )}
                <td role="cell" className={styles.num} data-label={full('active_users')}>
                  {used(snapshot, 'active_users')?.text ?? '—'}
                </td>
                <td role="cell" className={styles.num} data-label={full('sessions_30d')}>
                  {used(snapshot, 'sessions_30d')?.text ?? '—'}
                </td>
                <td role="cell" className={styles.num} data-label={full('key_actions_30d')}>
                  {used(snapshot, 'key_actions_30d')?.text ?? '—'}
                </td>
                <td role="cell" data-label={t('Level')}>
                  <LevelBadge level={assessment.level} />
                  {assessment.indicators.length > 0 && (
                    <span className={styles.cellNote}>{titles(entry)}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
