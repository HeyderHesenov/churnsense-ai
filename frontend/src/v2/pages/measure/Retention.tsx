/**
 * Measure, first part: how many customers stayed in one window, and how much of each
 * currency's MRR. The answer is one sentence; the API works out every figure, always of the
 * accounts whose outcome is known, and the page says so beside it.
 */
import { useMemo, type ReactNode } from 'react';
import { Link } from '../../../app/router';
import { V25_HISTORY } from '../../../app/words';
import { Select } from '../../../components/ui/Field';
import { Disclosure } from '../../../components/ui/Disclosure';
import { EmptyState, ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { TermTip } from '../../../components/ui/TermTip';
import { localDigits } from '../../../lib/format';
import { mostAccountsFirst } from '../../currencies';
import { amount, count, shortDate } from '../../format';
import v2 from '../../V2.module.css';
import {
  useFactWindows,
  useRetentionMeasures,
  type AmountRatio,
  type CountRatio,
  type FactWindow,
  type RetentionMeasures,
} from '../../workflow/api';
import { ServerSentence, WorkflowRefusal } from '../../workflow/parts';
import { AsOf } from './AsOf';
import { useHeld } from './held';
import { ListedOf } from './ListedOf';
import { t } from './messages';
import styles from './Page.module.css';

const keyOf = (w: FactWindow) => `${w.window_start}_${w.window_end}`;
const percent = (value: string) => t('{0}%', localDigits(value));

/** How each measure is defined, named and worded by the page; the API's own text otherwise. */
const DEFINITIONS: Readonly<Record<string, { label: string; text?: string }>> = {
  starting_cohort: { label: 'Starting cohort' },
  matured: {
    label: 'Matured',
    text: 'The outcome window ended on or before the measurement date, and the outcome was observed on or before it.',
  },
  logo_retention: { label: 'Customers kept' },
  grr: { label: 'GRR' },
  nrr: { label: 'NRR' },
  coverage: { label: 'Known outcomes' },
  rounding: { label: 'Rounding' },
};

export function Retention({
  today,
  chosen,
  onWindow,
}: {
  today: string;
  chosen: string;
  onWindow: (window: string) => void;
}) {
  const windows = useFactWindows();
  const list = windows.data?.windows ?? [];
  const current = list.find((w) => keyOf(w) === chosen) ?? list[0];
  const measures = useRetentionMeasures(
    current ? { start: current.window_start, end: current.window_end } : null,
    today,
  );
  const answer = measures.data;
  const { shown, waiting } = useHeld(
    useMemo(() => (current && answer ? { window: current, answer } : null), [current, answer]),
  );
  // An answer that failed is asked for again; what was read before it stays below the reason.
  const failed = windows.isError ? windows : measures.isError ? measures : null;
  return (
    <div className={styles.part}>
      <h2 id="retention-title" tabIndex={-1} className="sr">
        {t('Retention')}
      </h2>
      {failed && (
        <ErrorState onRetry={() => void failed.refetch()} focusTo="retention-title">
          <WorkflowRefusal error={failed.error} />
        </ErrorState>
      )}
      {windows.data && list.length === 0 ? (
        <EmptyState title={t('No outcome is recorded yet')}>
          {t('Record one under Outcomes, or generate synthetic outcomes for an experiment.')}
        </EmptyState>
      ) : shown ? (
        <>
          <div className={styles.answer}>
            <Answer window={shown.window} answer={shown.answer} />
            {current && list.length > 1 && (
              <Select
                label={t('Outcome window')}
                value={keyOf(current)}
                options={list.map((w) => ({
                  value: keyOf(w),
                  label: t('{0} to {1}', shortDate(w.window_start), shortDate(w.window_end)),
                }))}
                onChange={onWindow}
              />
            )}
          </div>
          <AsOf day={shown.answer.coverage.as_of} waiting={waiting && !failed} />
          <Figures window={shown.window} answer={shown.answer} waiting={waiting} />
        </>
      ) : (
        !failed && <Loading />
      )}
      {windows.data && <ListedOf shown={list.length} total={windows.data.total} />}
    </div>
  );
}

function Loading() {
  return (
    <>
      <Skeleton label={t('Loading the measures…')} rows={1} rowHeight={64} />
      <Skeleton label={t('Loading the measures…')} rows={1} rowHeight={122} />
      <Skeleton label={t('Loading the measures…')} rows={1} rowHeight={330} />
    </>
  );
}

/** Why a measure has no value: its window is not over, or nothing in it was observed. */
function noValue(window: FactWindow, asOf: string): string {
  return window.window_end > asOf
    ? t(
        'The window ends on {0}, after the workflow’s date: its outcomes are not mature yet.',
        shortDate(window.window_end),
      )
    : t('No matured account in this window has an observed outcome.');
}

/** The answer, and what it is a share of: an unknown outcome is neither stayed nor left. */
function Answer({ window, answer }: { window: FactWindow; answer: RetentionMeasures }) {
  const kept = answer.logo_retention;
  return (
    <p className={styles.find} aria-live="polite">
      {kept.percent === null
        ? noValue(window, answer.coverage.as_of)
        : t(
            'From {0} to {1}, {2} of the {3} {3|customer|customers} with a known outcome stayed.',
            shortDate(window.window_start),
            shortDate(window.window_end),
            percent(kept.percent),
            kept.denominator,
          )}
    </p>
  );
}

function Figures({
  window,
  answer,
  waiting,
}: {
  window: FactWindow;
  answer: RetentionMeasures;
  waiting: boolean;
}) {
  const { counts } = answer.coverage;
  const kept = answer.logo_retention;
  const known = counts.coverage.percent;
  return (
    <div className={styles.part} aria-busy={waiting}>
      <dl className={styles.tiles}>
        <Tile label={t('Customers at the start')} value={count(counts.eligible)}>
          {t('all currencies')}
        </Tile>
        <Tile label={t('Stayed')} value={count(counts.retained)}>
          {kept.percent === null
            ? t('No share yet')
            : t('{0} of the {1} with a known outcome', percent(kept.percent), kept.denominator)}
        </Tile>
        <Tile label={t('Left')} value={count(counts.churned)}>
          {t('by the end of the window')}
        </Tile>
        <Tile label={t('Known outcomes')} value={known === null ? '—' : percent(known)}>
          {t('{0} unknown, {1} not yet observed', counts.unknown, counts.not_yet_observed)}
        </Tile>
      </dl>
      <Card titleId="currency-title" variant="flush">
        <div className={styles.cardHead}>
          <CardHeader
            id="currency-title"
            title={t('Retention by currency')}
            subtitle={t(
              '{0} to {1}. Currencies are never added.',
              shortDate(window.window_start),
              shortDate(window.window_end),
            )}
          />
        </div>
        {answer.revenue.length > 0 && <Currencies window={window} answer={answer} />}
        <div className={styles.cardFoot}>
          <p className={styles.small}>
            {t(
              '{0} {0|record|records} in this window: {1} manual, {2} synthetic.',
              window.records,
              window.manual_import,
              window.synthetic_demo,
            )}
          </p>
          <Measured answer={answer} />
          <p className={styles.small}>
            {t('This is what happened, not why accounts stayed or left.')}
          </p>
          {V25_HISTORY && (
            <Link to="/v2/cohorts" className={styles.cohorts}>
              {t('See the history in Cohorts')} <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </Card>
    </div>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children: string }) {
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        <span>{children}</span>
      </dd>
    </div>
  );
}

function Currencies({ window, answer }: { window: FactWindow; answer: RetentionMeasures }) {
  const share = (ratio: CountRatio | AmountRatio): ReactNode =>
    ratio.percent === null ? (
      <span className={styles.small}>
        {window.window_end > answer.coverage.as_of
          ? noValue(window, answer.coverage.as_of)
          : t('No known outcome in this currency.')}
      </span>
    ) : (
      percent(ratio.percent)
    );
  return (
    <div
      role="table"
      aria-label={t('Retention by currency')}
      className={`${styles.table} ${styles.currencies}`}
    >
      <div role="row" className={styles.columns}>
        <span role="columnheader">{t('Currency')}</span>
        {/* On a phone the names of the columns go, and these three stay for their explanation. */}
        <span role="columnheader" className={styles.explained}>
          {t('Customers kept')}
          <TermTip term={t('Customers kept')} label={t('What is “Customers kept”?')}>
            {t('Of the customers with a known outcome, the share that stayed, whatever they pay.')}
          </TermTip>
        </span>
        <span role="columnheader" className={styles.explained}>
          GRR
          <TermTip term="GRR" label={t('What is GRR?')}>
            {t(
              'The starting MRR that was kept. Growth is left out, so it cannot exceed {0}.',
              percent('100'),
            )}
          </TermTip>
        </span>
        <span role="columnheader" className={styles.explained}>
          NRR
          <TermTip term="NRR" label={t('What is NRR?')}>
            {t(
              'The MRR of the same accounts at the end, with growth and cuts included, so it can exceed {0}.',
              percent('100'),
            )}
          </TermTip>
        </span>
        <span role="columnheader">{t('Accounts at the start')}</span>
        <span role="columnheader">{t('Starting MRR, observed')}</span>
      </div>
      {mostAccountsFirst(answer.revenue, (r) => r.counts.eligible).map((r) => (
        <div role="row" key={r.currency} className={styles.row}>
          <span role="rowheader" translate="no">
            {r.currency}
          </span>
          <span role="cell" className={styles.figure}>
            <Label>{t('Customers kept')}</Label>
            {share(r.logo_retention)}
          </span>
          <span role="cell" className={styles.figure}>
            <Label>GRR</Label>
            {share(r.grr)}
          </span>
          <span role="cell" className={styles.figure}>
            <Label>NRR</Label>
            {share(r.nrr)}
          </span>
          <span role="cell">
            <Label>{t('Accounts at the start')}</Label>
            {count(r.counts.eligible)}
          </span>
          <span role="cell">
            <Label>{t('Starting MRR, observed')}</Label>
            {amount(r.grr.denominator, r.currency)}{' '}
            <small>{t('unknown: {0}', amount(r.unknown_starting_mrr, r.currency))}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The column's name where its heading is out of sight; a screen reader has the heading. */
function Label({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className={styles.label}>
      {children}
    </span>
  );
}

function Measured({ answer }: { answer: RetentionMeasures }) {
  return (
    <Disclosure summary={t('How these are measured')}>
      <ul className={v2.list}>
        {Object.entries(answer.definitions).map(([name, text]) => {
          const known = DEFINITIONS[name];
          return (
            <li key={name}>
              <strong translate={known ? undefined : 'no'}>{known ? t(known.label) : name}</strong>:{' '}
              {known?.text ? t(known.text) : <ServerSentence text={text} />}
            </li>
          );
        })}
        {answer.notes.map((note) => (
          <li key={note}>
            <ServerSentence text={note} />
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
