/**
 * What was said in the last 7 days (V2.5, release 1): how many customers were talked to, how
 * many calls ended without a talk, and how each call went, newest first. The API counts over
 * the whole period (``GET /workflow/events``), whichever page of the list is shown.
 *
 * What a customer said is not an outcome: it is never made into a rate here, and a link opens
 * Measure for who really stayed.
 */
import type { ReactNode } from 'react';
import { Link } from '../../../app/router';
import { Pagination } from '../../../components/ui/Pagination';
import { ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { count, shortDate } from '../../format';
import { nameOf } from '../../names';
import styles from '../../V2.module.css';
import { useTaskCounts, useWeek, type PeriodEvent, type TaskCounts } from '../../workflow/api';
import { RESULT, SAID } from '../../workflow/copy';
import { t } from '../../workflow/messages';
import { addDays, WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import f from '../../workflow/Workflow.module.css';

/** How many weeks back an address may name: ten years. */
export const MAX_BACK = 520;

const SAID_COUNT = [
  ['plans_to_stay', 'Plans to stay: {0}'],
  ['not_sure', 'Not sure yet: {0}'],
  ['plans_to_leave', 'Plans to leave: {0}'],
] as const;

export function LastWeek({
  back,
  page,
  onChoose,
  onAgreed,
  today,
  people,
}: {
  /** How many weeks before the one that ends today. */
  back: number;
  page: number;
  onChoose: (change: { back?: number; wpage: number }) => void;
  /** Open the task list with the agreed calls only. */
  onAgreed: () => void;
  today: string;
  people: ReadonlyMap<string, string>;
}) {
  const last = addDays(today, -7 * back);
  const week = useWeek(back === 0 ? null : { first: addDays(last, -6), last }, page);
  // The two figures of today: what is agreed and open now was not so in an earlier week.
  const counts = useTaskCounts(back === 0);
  const now = week.data?.current ? counts : null;
  const loading = week.isPending || Boolean(now?.isPending);
  const calls = week.data?.calls;

  return (
    <>
      <Card titleId="week-title">
        <CardHeader
          id="week-title"
          focusable
          title={
            // Said again when another week takes its place under the same buttons.
            <span aria-live="polite">
              {t(
                '{0} to {1}',
                shortDate(week.data?.first_day ?? addDays(last, -6)),
                shortDate(week.data?.last_day ?? last),
              )}
            </span>
          }
          subtitle={t('Calls written down in tasks, the made-up examples included.')}
        />
        {loading ? (
          <Skeleton label={t('Loading the calls…')} rows={1} rowHeight={57} />
        ) : week.isError ? (
          <ErrorState inline onRetry={() => void week.refetch()} focusTo="week-title">
            <WorkflowRefusal error={week.error} />
          </ErrorState>
        ) : (
          calls && (
            <dl className={f.figures}>
              <Figure value={calls.accounts_talked_to}>
                {t('{0|customer|customers} talked to', calls.accounts_talked_to)}
              </Figure>
              <Figure value={calls.by_result.no_answer + calls.by_result.call_back}>
                {t(
                  '{0|call|calls} without a talk',
                  calls.by_result.no_answer + calls.by_result.call_back,
                )}
              </Figure>
              {now?.data && <OfToday counts={now.data} />}
            </dl>
          )
        )}
        {now?.isError && (
          <ErrorState inline onRetry={() => void counts.refetch()} focusTo="week-title">
            <WorkflowRefusal error={counts.error} />
          </ErrorState>
        )}
        {/* They come with the figures, which take more or less room above them. */}
        {!loading && (
          <div className={f.weekLinks}>
            {back < MAX_BACK && (
              <button
                type="button"
                className={f.textButton}
                onClick={() => onChoose({ back: back + 1, wpage: 1 })}
              >
                {t('Earlier 7 days')}
              </button>
            )}
            {back > 0 && (
              <button
                type="button"
                className={f.textButton}
                onClick={() => {
                  onChoose({ back: back - 1, wpage: 1 });
                  // The button goes with the last step forward: the week it opened takes focus.
                  if (back === 1) document.getElementById('week-title')?.focus();
                }}
              >
                {t('Later 7 days')}
              </button>
            )}
            {Boolean(now?.data?.agreed) && (
              <button type="button" className={f.textButton} onClick={onAgreed}>
                {t('Show the agreed calls')}
              </button>
            )}
          </div>
        )}
      </Card>
      {!week.isError &&
        (loading ? (
          <Card titleId="week-title">
            <Skeleton label={t('Loading the calls…')} rows={4} rowHeight={62} />
          </Card>
        ) : week.data.total === 0 ? (
          <Card titleId="calls-title">
            <div className={f.nothing}>
              <h2 id="calls-title">{t('Nothing was written down in these days')}</h2>
              <p>{t('When a call is made, its result is written in the task.')}</p>
            </div>
          </Card>
        ) : (
          <Card titleId="calls-title">
            <CardHeader
              id="calls-title"
              title={t('How each one went')}
              subtitle={
                SAID_COUNT.filter(([said]) => week.data.calls.by_said[said] > 0)
                  .map(([said, text]) => t(text, week.data.calls.by_said[said]))
                  .join(' · ') || t('Nobody has said yet whether they plan to stay.')
              }
            />
            <ul aria-labelledby="calls-title" className={f.calls}>
              {week.data.rows.map((row) => (
                <Call key={row.event.event_id} row={row} people={people} />
              ))}
            </ul>
            {week.data.pages > 1 && (
              <Pagination
                page={week.data.page}
                pages={week.data.pages}
                onPage={(wpage) => onChoose({ wpage })}
                note={t('{0} {0|call|calls} shown of {1}', week.data.rows.length, week.data.total)}
              />
            )}
          </Card>
        ))}
      {!loading && (
        <p className={f.afterWeek}>
          {t('This is what customers said. Who really stayed is seen later.')}{' '}
          <Link to="/v2/measure?tab=outcomes" className={styles.link}>
            {t('See the outcomes in Measure')} <span aria-hidden="true">→</span>
          </Link>
        </p>
      )}
    </>
  );
}

/** What is agreed and what is open on the workspace's date, whatever the week shown. */
function OfToday({ counts }: { counts: TaskCounts }) {
  const open = counts.proposed + counts.approved + counts.in_progress;
  return (
    <>
      <Figure value={counts.agreed}>
        {counts.agreed_overdue > 0
          ? t('agreed next {0|call|calls}, {1} overdue', counts.agreed, counts.agreed_overdue)
          : t('agreed next {0|call|calls}', counts.agreed)}
      </Figure>
      <Figure value={open}>
        {counts.overdue > 0
          ? t('{0|task|tasks} still open, {1} overdue', open, counts.overdue)
          : t('{0|task|tasks} still open', open)}
      </Figure>
    </>
  );
}

/** A figure over its words; read out the other way round, the words first. */
function Figure({ value, children }: { value: number; children: ReactNode }) {
  return (
    <div>
      <dt>{children}</dt>
      <dd>{count(value)}</dd>
    </div>
  );
}

function Call({
  row: { account_id, account_name, assigned_to, event },
  people,
}: {
  row: PeriodEvent;
  people: ReadonlyMap<string, string>;
}) {
  return (
    <li>
      <Link to={taskAddress(event.task_id)}>
        <strong translate="no">{nameOf(account_name ?? account_id)}</strong>
        <small>{assigned_to ? (people.get(assigned_to) ?? '—') : t('Nobody yet')}</small>
      </Link>
      <span className={f.went}>
        {event.result && t(RESULT[event.result])}
        {event.said && ` · ${t(SAID[event.said])}`}
      </span>
      {/* A person's own words: kept as written, never machine-translated. */}
      {event.reason ? <span translate="no">{event.reason}</span> : <small>{t('No note')}</small>}
      <time dateTime={event.occurred_at}>{shortDate(event.occurred_at.slice(0, 10))}</time>
    </li>
  );
}
