/**
 * The task list in the order of work (V2.5, release 1): the open tasks by the day of their
 * next call, else their due date, or in one currency by amount; then the finished ones on
 * demand. The API orders whatever the status, so the two are asked for apart, each with its own
 * pages. "Newest first" is one list of every status.
 */
import { useId, useState } from 'react';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { Pagination } from '../../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../../components/ui/States';
import { Card } from '../../../components/ui/Surface';
import { Segmented, ToggleChip } from '../../../components/ui/Toggle';
import { usePortfolioSummary } from '../../api';
import { byAccounts } from '../../currencies';
import { count, longDate } from '../../format';
import {
  useTaskCounts,
  useTasks,
  type TaskQuery,
  type TaskStatus,
  type WorkflowStatus,
} from '../../workflow/api';
import { STATUS_LABEL } from '../../workflow/copy';
import { useStands } from '../../workflow/DemoDay';
import { t } from '../../workflow/messages';
import { personName, WorkflowRefusal } from '../../workflow/parts';
import styles from './Actions.module.css';
import { FINISHED_STATUSES, isOpen, OPEN_STATUSES, PAGE_SIZE, STATUSES } from './list';
import { TaskRows } from './TaskRows';

/** What the address holds of the list. */
export interface ListChoice {
  status: readonly TaskStatus[];
  page: number;
  sort: 'due' | 'newest' | 'mrr';
  assignee: string;
  /** Three capital letters, or none: every currency. */
  currency: string;
  finished: 'shown' | null;
  /** Only the calls agreed with a customer, or only the overdue ones. */
  calls: 'agreed' | 'overdue' | null;
  fpage: number;
}

const TITLE_ID = 'tasks-title';
const EVERYONE = 'everyone';
const CALLS = [
  ['agreed', 'Agreed calls'],
  ['overdue', 'Overdue'],
] as const;

export function WorkList({
  choice,
  onChoose,
  status,
  people,
}: {
  choice: ListChoice;
  onChoose: (change: Partial<ListChoice>) => void;
  status: WorkflowStatus;
  people: ReadonlyMap<string, string>;
}) {
  const counts = useTaskCounts();
  const summary = usePortfolioSummary();
  const currencies = byAccounts(summary.data?.currencies ?? []).map((c) => c.currency);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filters = useId();
  const stands = useStands();
  const { calls, currency } = choice;
  // One the address names stands with the others, when they do: they would push it aside.
  if (currency && !summary.isPending && !currencies.includes(currency)) currencies.push(currency);
  // Amounts are ordered within one currency only; without one the address names no such order.
  const sort = choice.sort === 'mrr' && !currency ? 'due' : choice.sort;
  // An agreed or an overdue call is an open one: beside them no finished status counts.
  const chosen = calls === null ? choice.status : choice.status.filter(isOpen);
  // An address may name anybody; only a person this workspace has is a filter.
  const assignee = status.assignees.find((p) => p.member_id === choice.assignee)?.member_id;

  const apart = sort !== 'newest';
  const open = chosen.length === 0 ? OPEN_STATUSES : chosen.filter(isOpen);
  const finished =
    calls !== null
      ? []
      : chosen.length === 0
        ? FINISHED_STATUSES
        : chosen.filter((s) => !isOpen(s));
  // A finished status chosen by name is shown at once; otherwise the finished wait.
  const finishedShown = chosen.length > 0 || choice.finished === 'shown';
  // The API counts the tasks of everybody, in every currency: beside one no count is right.
  const all = assignee === undefined && !currency ? counts.data : undefined;
  const finishedCount = all && FINISHED_STATUSES.reduce((sum, s) => sum + all[s], 0);

  const choose = (change: Partial<ListChoice>) => onChoose({ ...change, page: 1, fpage: 1 });
  const toggle = (value: TaskStatus) =>
    choose({
      status: chosen.includes(value) ? chosen.filter((s) => s !== value) : [...chosen, value],
      // A finished task is neither an agreed call nor an overdue one.
      ...(isOpen(value) ? {} : { calls: null }),
    });
  const clear = () => {
    choose({ status: [], calls: null, assignee: '', currency: '', sort: dated(sort) });
    // The button goes with the filters; the list it brings back has this title.
    document.getElementById(TITLE_ID)?.focus();
  };
  const shared = {
    people,
    today: status.clock.today,
    onClear: chosen.length > 0 || calls !== null || assignee || currency ? clear : null,
    calls,
    currency,
    ...(assignee === undefined ? {} : { assignee }),
  };
  const openSort = sort === 'mrr' ? 'mrr_desc' : 'call_day_asc';
  // What stands below the open tasks waits for them: their rows take more room than the wait.
  const openListed = apart && open.length > 0;
  const openTasks = useTasks(
    query({ statuses: open, sort: openSort, page: choice.page, assignee, currency, calls }),
    openListed,
  );
  // On a phone the button that hides these filters says how many are on.
  const on = chosen.length + (calls === null ? 0 : 1) + (currency ? 1 : 0);
  return (
    <Card titleId={TITLE_ID} variant="flush" className={styles.list}>
      <div className={styles.head}>
        <div className={styles.title}>
          <div>
            <h2 id={TITLE_ID} tabIndex={-1}>
              {counts.data ? t('{0} {0|task|tasks}', counts.data.total) : t('Tasks')}
            </h2>
            {Boolean(counts.data?.examples) && (
              <p>
                {t(
                  'The {0} example tasks and the people are made up. The accounts and amounts are from the demo data.',
                  counts.data?.examples ?? 0,
                )}
              </p>
            )}
            <p className={styles.order}>
              {apart ? t('Finished tasks come last.') : t('Finished tasks stand among the others.')}
              {!currency && ` ${t('Choose a currency to order by amount.')}`}
            </p>
          </div>
          <ButtonLink to="/v2/accounts" size="lg">
            {t('Choose whom to call')} <span aria-hidden="true">→</span>
          </ButtonLink>
          <Select
            layout="stacked"
            label={t('Assignee')}
            value={assignee ?? EVERYONE}
            options={[
              { value: EVERYONE, label: t('Everyone') },
              ...status.assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
            ]}
            onChange={(value) => choose({ assignee: value === EVERYONE ? '' : value })}
          />
        </div>
        <Button
          className={styles.more}
          aria-expanded={filtersOpen}
          aria-controls={filters}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          {filtersOpen
            ? on > 0
              ? t('Fewer filters ({0} on)', on)
              : t('Fewer filters')
            : on > 0
              ? t('More filters ({0} on)', on)
              : t('More filters')}
        </Button>
        <div id={filters} className={styles.filters} data-open={filtersOpen || undefined}>
          <div className={styles.controls}>
            <span className={styles.currency}>
              <Segmented
                label={t('Currency')}
                value={currency}
                options={[
                  { value: '', label: t('All') },
                  ...currencies.map((c) => ({ value: c, label: c })),
                ]}
                onChange={(value) => choose({ currency: value, sort: value ? sort : dated(sort) })}
              />
            </span>
            <span>
              <Segmented
                label={t('Order')}
                value={sort}
                options={[
                  { value: 'due', label: t('Due date') },
                  { value: 'newest', label: t('Newest first') },
                  { value: 'mrr', label: 'MRR', disabled: !currency },
                ]}
                onChange={(value) => choose({ sort: value })}
              />
            </span>
          </div>
          <div className={styles.chips} role="group" aria-label={t('Filter by status')}>
            {CALLS.map(([value, label]) => (
              <ToggleChip
                key={value}
                pressed={calls === value}
                onToggle={() => choose({ calls: calls === value ? null : value })}
                {...(all ? { count: count(all[value]) } : {})}
              >
                {t(label)}
              </ToggleChip>
            ))}
            {STATUSES.map((value) => (
              <ToggleChip
                key={value}
                pressed={chosen.includes(value)}
                onToggle={() => toggle(value)}
                {...(all ? { count: count(all[value]) } : {})}
              >
                {t(STATUS_LABEL[value])}
              </ToggleChip>
            ))}
          </div>
        </div>
      </div>
      {counts.data?.total === 0 ? (
        <EmptyState title={t('No task has been planned')}>
          {t('Plan a call from the list of accounts, or from one account.')}
        </EmptyState>
      ) : !apart ? (
        <Tasks
          key="newest"
          {...shared}
          caption={t('Retention tasks')}
          statuses={chosen}
          sort="created_desc"
          page={choice.page}
          onPage={(page) => onChoose({ page })}
        />
      ) : (
        <>
          {open.length > 0 && (
            <Tasks
              key="open"
              {...shared}
              caption={t('Retention tasks')}
              statuses={open}
              sort={openSort}
              page={choice.page}
              onPage={(page) => onChoose({ page })}
            />
          )}
          <div hidden={openListed && openTasks.isPending}>
            {chosen.length === 0 && calls === null && finishedCount !== 0 && (
              <div className={styles.finished}>
                <Button
                  aria-expanded={finishedShown}
                  onClick={() => onChoose({ finished: finishedShown ? null : 'shown', fpage: 1 })}
                >
                  {finishedShown
                    ? t('Hide finished tasks')
                    : finishedCount === undefined
                      ? t('Show finished tasks')
                      : t('Show finished tasks ({0})', finishedCount)}
                </Button>
              </div>
            )}
            {finished.length > 0 && finishedShown && (
              <Tasks
                key="finished"
                {...shared}
                caption={t('Finished tasks')}
                statuses={finished}
                sort={sort === 'mrr' ? 'mrr_desc' : 'due_date_asc'}
                page={choice.fpage}
                onPage={(fpage) => onChoose({ fpage })}
              />
            )}
          </div>
        </>
      )}
      <p className={styles.note} hidden={!stands}>
        {t(
          'MRR is the amount on {0}, the date of the data, not on the day a task was planned.',
          longDate(status.evidence.as_of_date),
        )}
      </p>
    </Card>
  );
}

/** The order left when the currency goes: amounts of several are never compared. */
const dated = (sort: ListChoice['sort']) => (sort === 'mrr' ? 'due' : sort);

interface Asked {
  statuses: readonly TaskStatus[];
  assignee?: string | undefined;
  currency: string;
  calls: ListChoice['calls'];
  sort: NonNullable<TaskQuery['sort']>;
  page: number;
}

const query = ({ statuses, assignee, currency, calls, sort, page }: Asked): TaskQuery => ({
  status: [...statuses],
  page,
  page_size: PAGE_SIZE,
  sort,
  ...(assignee === undefined ? {} : { assignee_id: assignee }),
  ...(currency && { currency }),
  ...(calls === null ? {} : { [calls]: true }),
});

/** One of the lists: what it asks for, and its rows, or why there are none. */
function Tasks({
  caption,
  onPage,
  people,
  today,
  onClear,
  ...asked
}: Asked & {
  caption: string;
  onPage: (page: number) => void;
  people: ReadonlyMap<string, string>;
  today: string;
  /** Lets the filters go; ``null`` when none is on. */
  onClear: (() => void) | null;
}) {
  const tasks = useTasks(query(asked));
  if (tasks.isPending) return <Skeleton label={t('Loading the tasks…')} rows={4} />;
  if (tasks.isError) {
    return (
      <div className={styles.inset}>
        <ErrorState onRetry={() => void tasks.refetch()} focusTo={TITLE_ID}>
          <WorkflowRefusal error={tasks.error} />
        </ErrorState>
      </div>
    );
  }
  if (tasks.data.rows.length === 0) {
    return onClear ? (
      <EmptyState
        title={t('No task matches')}
        action={{ label: t('Clear the filters'), onClick: onClear }}
      >
        {t('No task fits the filters chosen.')}
      </EmptyState>
    ) : (
      <EmptyState title={t('No open task left')}>
        {t('Plan a call from the list of accounts, or from one account.')}
      </EmptyState>
    );
  }
  return (
    <>
      <TaskRows caption={caption} tasks={tasks.data.rows} people={people} today={today} />
      <div className={styles.pages}>
        <Pagination
          page={tasks.data.page}
          pages={tasks.data.pages}
          onPage={onPage}
          note={t('{0} {0|task|tasks} shown of {1}', tasks.data.rows.length, tasks.data.total)}
        />
      </div>
    </>
  );
}
