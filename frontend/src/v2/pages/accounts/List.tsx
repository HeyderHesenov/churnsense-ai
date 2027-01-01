/**
 * The list of Accounts (V2.5, release 1). Ordered by the calls it stands under headings, each
 * with the API's own count over every account that matches (``groups``); a heading with no row
 * on this page is not shown. In another order each row names its level itself. The task of a
 * row comes later, from the workspace, and nothing here waits for it or moves when it comes.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { V25_HISTORY } from '../../../app/words';
import { Link } from '../../../app/router';
import { Button } from '../../../components/ui/Button';
import { cx } from '../../../lib/style';
import type { AccountPage as Listing, AccountRow } from '../../api';
import { LEVEL_LABEL, STATUS_LABEL } from '../../copy';
import { amount, shortDate } from '../../format';
import { nameOf } from '../../names';
import { PUBLIC_PARTS } from '../../public/parts';
import { profileLine } from '../../segments';
import type { Task } from '../../workflow/api';
import { STATUS_LABEL as TASK_STATUS } from '../../workflow/copy';
import { forgetForm, unsavedOf } from '../../workflow/form/unsaved';
import type { Planning } from '../../workflow/plan/offer';
import { PLAN_FORM, PlanCall } from '../../workflow/plan/PlanCall';
import { taskAddress } from '../../workflow/taskAddress';
import { phrase, SIGNAL_SHORT } from '../workbench/short';
import styles from './Accounts.module.css';
import { Dot } from './Dot';
import { t } from './messages';

type Group = NonNullable<Listing['groups']>[number];

/** Whom to call first inside Attention, by the API's number of the group. */
const CALL_GROUP = {
  1: 'Renewal close, and another signal',
  2: 'Payment past due',
  3: 'Renewal close, nothing else',
  4: 'Other signals',
} as const;

const nameFor = (row: AccountRow) => nameOf(row.account_name ?? row.account_id);
const planId = (accountId: string) => `plan-${accountId}`;

/** The rows under the headings they stand with, in the order they came. */
function grouped(listing: Listing): { group: Group | null; rows: AccountRow[] }[] {
  const parts: { group: Group | null; rows: AccountRow[] }[] = [];
  for (const row of listing.rows) {
    const { level } = row.assessment;
    const call = row.call_group ?? null;
    const group = listing.groups?.find((g) => g.level === level && g.call_group === call) ?? null;
    const last = parts.at(-1);
    if (last?.group === group) last.rows.push(row);
    else parts.push({ group, rows: [row] });
  }
  return parts;
}

export function List({
  listing,
  stale,
  planning,
  lines,
  onClear,
  footer,
}: {
  listing: Listing;
  /** The rows are still those of the question before. */
  stale: boolean;
  planning: Planning;
  lines: ReactNode;
  /** Null while no filter is on. */
  onClear: (() => void) | null;
  footer: ReactNode;
}) {
  // A plan begun and not sent stands open again.
  const [open, setOpen] = useState(() => unsavedOf(PLAN_FORM));
  const [planned, setPlanned] = useState<string | null>(null);
  const { absent, status, tasks } = planning;
  const close = (accountId: string) => {
    setOpen(null);
    document.getElementById(planId(accountId))?.focus();
  };
  return (
    <section aria-labelledby="list-title" className={styles.list}>
      <div className={styles.head}>
        <div>
          <h2 id="list-title" aria-live="polite">
            {t('{0} {0|account|accounts}', listing.total)}
          </h2>
          {lines}
          {!absent && <Say planning={planning} />}
        </div>
        {onClear && (
          <button type="button" className={styles.link} onClick={onClear}>
            {t('Clear the filters')}
          </button>
        )}
      </div>
      <p role="status" className="sr">
        {planned !== null &&
          tasks?.has(planned) &&
          t('The call is planned. It waits for a person to approve it.')}
      </p>
      <div
        role="table"
        aria-label={t('Accounts')}
        aria-busy={stale}
        data-tasks={absent ? 'no' : undefined}
        className={styles.table}
      >
        <div role="rowgroup">
          <div role="row" className={cx(styles.row, styles.columns)}>
            <span role="columnheader">{t('Account')}</span>
            <span role="columnheader">{t('Rules see')}</span>
            <span role="columnheader">{t('Renewal')}</span>
            <span role="columnheader">MRR</span>
            {!absent && (
              <span role="columnheader">
                <span className="sr">{t('Task')}</span>
              </span>
            )}
          </div>
        </div>
        {grouped(listing).map(({ group, rows }) => (
          <div role="rowgroup" key={group ? `${group.level ?? ''}-${group.call_group ?? ''}` : 0}>
            {group && <Heading group={group} columns={absent ? 4 : 5} />}
            {rows.map((row) => {
              const id = row.account_id;
              const task = tasks?.get(id) ?? null;
              const done = planned === id && task !== null;
              return (
                <Fragment key={id}>
                  <div role="row" className={cx(styles.row, styles.account)}>
                    <Facts row={row} level={group === null} />
                    {!absent && (
                      <span role="cell" className={styles.task}>
                        <Offer
                          row={row}
                          task={task}
                          planning={planning}
                          open={open === id && !done}
                          arrived={done}
                          onOpen={() => {
                            setPlanned(null);
                            const closes = open === id && !done;
                            if (closes) forgetForm(PLAN_FORM + id);
                            setOpen(closes ? null : id);
                          }}
                        />
                      </span>
                    )}
                  </div>
                  {open === id && !done && status && (
                    <div role="row" className={styles.plan}>
                      <div role="cell" aria-colspan={5}>
                        <PlanCall
                          accountId={id}
                          name={nameFor(row)}
                          renewal={row.renewal_date}
                          status={status}
                          onClose={() => close(id)}
                          onPlanned={() => setPlanned(id)}
                        />
                      </div>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        ))}
      </div>
      {footer}
    </section>
  );
}

/**
 * One line about the tasks: they could not be read, the data is too old for a new one, or the
 * first plan opens a workspace. The line keeps its place when none of them holds.
 */
function Say({ planning: { status, failed, retry } }: { planning: Planning }) {
  const old = status?.evidence.stale ?? false;
  const shared = status?.mode === 'public_demo' && status.workspace === 'shared';
  return (
    <p className={cx(styles.small, styles.say)}>
      <span className={failed ? undefined : styles.away}>
        {t('The tasks could not be loaded.')}{' '}
        <button type="button" onClick={retry}>
          {t('Try again')}
        </button>
      </span>
      <span className={old && !failed ? undefined : styles.away}>
        {t(
          'The data is more than {0} {0|day|days} old, so no new task starts from it.',
          status?.evidence.max_age_days ?? 0,
        )}
      </span>
      {PUBLIC_PARTS?.firstPlan && (
        <span className={shared && !old && !failed ? undefined : styles.away}>
          {PUBLIC_PARTS.firstPlan()}
        </span>
      )}
    </p>
  );
}

function Heading({ group, columns }: { group: Group; columns: number }) {
  const level = group.level ?? 'not_assessed';
  return (
    <div role="row" className={styles.group}>
      <div role="rowheader" aria-colspan={columns - 1}>
        <h3>
          <span className={styles.level}>
            <Dot level={level} />
            {t(LEVEL_LABEL[level])}
          </span>{' '}
          {group.call_group !== null && <span>{t(CALL_GROUP[group.call_group])}</span>}
        </h3>
      </div>
      <span role="cell" className={styles.small}>
        {t('{0} {0|account|accounts}', group.accounts)}
      </span>
    </div>
  );
}

function Facts({ row, level }: { row: AccountRow; level: boolean }) {
  const shown = row.assessment.level ?? 'not_assessed';
  const days = row.days_to_renewal;
  return (
    <>
      <span role="rowheader">
        <Link to={`/v2/account?id=${encodeURIComponent(row.account_id)}`} className={styles.name}>
          <span translate="no">{nameFor(row)}</span>
          <small>{profileLine(row.segment, row.industry)}</small>
        </Link>
      </span>
      <span role="cell" className={styles.see}>
        {level && (
          <span className={styles.level}>
            <Dot level={shown} />
            {t(LEVEL_LABEL[shown])}
          </span>
        )}
        <span>{seen(row, level)}</span>
      </span>
      <span role="cell" className={styles.renewal}>
        {row.renewal_date
          ? shortDate(row.renewal_date)
          : V25_HISTORY && row.billing_interval === 'monthly'
            ? t('Pays monthly')
            : t('No renewal date')}{' '}
        {days !== null && (
          <small>
            {days === 0 ? t('today') : days === 1 ? t('tomorrow') : t('in {0} days', days)}
          </small>
        )}
      </span>
      <span role="cell" className={styles.mrr}>
        {amount(row.mrr, row.currency)}{' '}
        {row.status === 'past_due' && <small>{t(STATUS_LABEL.past_due)}</small>}
      </span>
    </>
  );
}

/** What the rules see but for the renewal, whose date stands in the next column. */
function seen({ assessment, status }: AccountRow, level: boolean): string {
  if (assessment.eligibility === 'not_assessed') {
    const why = t(STATUS_LABEL[status]);
    return level ? why : `${t(LEVEL_LABEL.not_assessed)}: ${why.toLocaleLowerCase()}`;
  }
  const codes = assessment.indicators.map(({ code }) => code);
  const others = codes.filter((code) => code !== 'renewal_due');
  if (others.length > 0) return phrase(others.map((code) => t(SIGNAL_SHORT[code])));
  return codes.length > 0 ? t('Renewal only') : t('Nothing');
}

/** The account's open task, or the way to plan one, or a word on why there is none to plan. */
function Offer({
  row,
  task,
  planning: { status, tasks, failed },
  open,
  arrived,
  onOpen,
}: {
  row: AccountRow;
  task: Task | null;
  planning: Planning;
  open: boolean;
  /** The task was planned here a moment ago: its link takes the focus of the form. */
  arrived: boolean;
  onOpen: () => void;
}) {
  // Not known yet, or not to be had: the row stays as it is, and as high.
  if (!status || (tasks === null && !failed)) return null;
  if (task) return <TaskLink task={task} name={nameFor(row)} focus={arrived} />;
  if (row.assessment.indicators.length === 0) return <small>{t('Nothing to plan from')}</small>;
  if (status.evidence.stale) return <small>{t('Data too old')}</small>;
  return (
    <Button
      id={planId(row.account_id)}
      size="xs"
      aria-label={t('Plan a call with {0}', nameFor(row))}
      aria-expanded={open}
      onClick={onOpen}
    >
      {t('Plan')}
    </Button>
  );
}

function TaskLink({ task, name, focus }: { task: Task; name: string; focus: boolean }) {
  const link = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (focus) link.current?.querySelector('a')?.focus();
  }, [focus]);
  const words = task.next_call_on
    ? t('Call {0}', shortDate(task.next_call_on))
    : t(TASK_STATUS[task.status]);
  return (
    <span ref={link}>
      <Link
        className={styles.link}
        to={taskAddress(task.task_id)}
        aria-label={t('{0}, open the task: {1}', words, name)}
      >
        {words}
      </Link>
    </span>
  );
}
