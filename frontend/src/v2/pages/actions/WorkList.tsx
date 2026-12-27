/**
 * The task list in the order of work (V2.5, release 1): the open tasks by the day of their
 * next call, else their due date, then the finished ones on demand. The API orders by the
 * day whatever the status, so the two are asked for apart, each with its own pages.
 * "Newest first" is one list of every status.
 */
import { useId, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { Pagination } from '../../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { Segmented, ToggleChip } from '../../../components/ui/Toggle';
import { count } from '../../format';
import styles from '../../V2.module.css';
import {
  useTaskCounts,
  useTasks,
  type TaskQuery,
  type TaskStatus,
  type WorkflowStatus,
} from '../../workflow/api';
import { STATUS_LABEL } from '../../workflow/copy';
import { t } from '../../workflow/messages';
import { personName, WorkflowRefusal } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';
import { FINISHED_STATUSES, isOpen, OPEN_STATUSES, PAGE_SIZE, STATUSES } from './list';
import { TaskTable } from './TaskTable';

/** What the address holds of the list. */
export interface ListChoice {
  status: readonly TaskStatus[];
  page: number;
  task: string;
  sort: 'due' | 'newest';
  assignee: string;
  finished: 'shown' | null;
  /** Only the calls agreed with a customer, or only the overdue ones. */
  calls: 'agreed' | 'overdue' | null;
  fpage: number;
}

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
  people: Map<string, string>;
}) {
  const counts = useTaskCounts();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filters = useId();
  const { sort, calls } = choice;
  // An agreed or an overdue call is an open one: beside them no finished status counts.
  const chosen = calls === null ? choice.status : choice.status.filter(isOpen);
  // An address may name anybody; only a person this workspace has is a filter.
  const assignee = status.assignees.find((p) => p.member_id === choice.assignee)?.member_id;

  const byDue = sort === 'due';
  const open = chosen.length === 0 ? OPEN_STATUSES : chosen.filter(isOpen);
  const finished =
    calls !== null
      ? []
      : chosen.length === 0
        ? FINISHED_STATUSES
        : chosen.filter((s) => !isOpen(s));
  // A finished status chosen by name is shown at once; otherwise the finished wait.
  const finishedShown = chosen.length > 0 || choice.finished === 'shown';
  // The API counts the tasks of everybody: beside one person's tasks no count is right.
  const all = assignee === undefined ? counts.data : undefined;
  const finishedCount = all && FINISHED_STATUSES.reduce((sum, s) => sum + all[s], 0);

  const choose = (change: Partial<ListChoice>) => onChoose({ ...change, page: 1, fpage: 1 });
  const toggle = (value: TaskStatus) =>
    choose({
      status: chosen.includes(value) ? chosen.filter((s) => s !== value) : [...chosen, value],
      // A finished task is neither an agreed call nor an overdue one.
      ...(isOpen(value) ? {} : { calls: null }),
    });
  const shared = {
    people,
    selected: choice.task,
    today: status.clock.today,
    filtered: chosen.length > 0 || calls !== null || assignee !== undefined,
    calls,
    ...(assignee === undefined ? {} : { assignee }),
  };
  // What stands below the open tasks waits for them: their rows take more room than the wait.
  const openListed = byDue && open.length > 0;
  const openTasks = useTasks(
    query({ statuses: open, sort: 'call_day_asc', page: choice.page, assignee, calls }),
    openListed,
  );
  const on = chosen.length + (calls === null ? 0 : 1);
  return (
    <Card titleId="tasks-title" variant="flush">
      <div className={f.flushHeader}>
        <CardHeader
          id="tasks-title"
          title={t('Tasks')}
          focusable
          subtitle={
            counts.data ? (
              <>
                {t('{0} {0|task|tasks} in the workflow', counts.data.total)}
                {byDue && (
                  <>
                    <br />
                    {t('Finished tasks come last.')}
                  </>
                )}
              </>
            ) : (
              t('Loading the tasks…')
            )
          }
          aside={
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
          }
        />
      </div>
      <div className={f.filterBar}>
        <Button
          className={f.more}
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
        <div id={filters} className={f.filters} data-open={filtersOpen || undefined}>
          <Segmented
            label={t('Order')}
            value={sort}
            options={[
              { value: 'due', label: t('Due date') },
              { value: 'newest', label: t('Newest first') },
            ]}
            onChange={(value) => choose({ sort: value })}
          />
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
      {!byDue ? (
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
              sort="call_day_asc"
              page={choice.page}
              onPage={(page) => onChoose({ page })}
            />
          )}
          <div hidden={openListed && openTasks.isPending}>
            {chosen.length === 0 && calls === null && finishedCount !== 0 && (
              <div className={f.finished}>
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
                sort="due_date_asc"
                page={choice.fpage}
                onPage={(fpage) => onChoose({ fpage })}
              />
            )}
          </div>
        </>
      )}
    </Card>
  );
}

interface Asked {
  statuses: readonly TaskStatus[];
  assignee?: string | undefined;
  calls: ListChoice['calls'];
  sort: NonNullable<TaskQuery['sort']>;
  page: number;
}

const query = ({ statuses, assignee, calls, sort, page }: Asked): TaskQuery => ({
  status: [...statuses],
  page,
  page_size: PAGE_SIZE,
  sort,
  ...(assignee === undefined ? {} : { assignee_id: assignee }),
  ...(calls === null ? {} : { [calls]: true }),
});

/** One of the lists: what it asks for, and its rows, or why there are none. */
function Tasks({
  caption,
  statuses,
  assignee,
  calls,
  sort,
  page,
  onPage,
  people,
  selected,
  today,
  filtered,
}: Asked & {
  caption: string;
  onPage: (page: number) => void;
  people: Map<string, string>;
  selected: string;
  today: string;
  filtered: boolean;
}) {
  const tasks = useTasks(query({ statuses, page, sort, assignee, calls }));
  if (tasks.isPending) return <Skeleton label={t('Loading the tasks…')} rows={4} />;
  if (tasks.isError) {
    return (
      <div className={styles.inset}>
        <ErrorState onRetry={() => void tasks.refetch()} focusTo="tasks-title">
          <WorkflowRefusal error={tasks.error} />
        </ErrorState>
      </div>
    );
  }
  if (tasks.data.rows.length === 0) {
    return filtered ? (
      <EmptyState title={t('No task matches')}>{t('No task fits the filters chosen.')}</EmptyState>
    ) : (
      <EmptyState title={t('No open task left')}>
        {t('Propose a task from an account’s page.')}
      </EmptyState>
    );
  }
  return (
    <>
      <TaskTable
        caption={caption}
        tasks={tasks.data.rows}
        people={people}
        selected={selected}
        today={today}
      />
      <div className={styles.inset}>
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
