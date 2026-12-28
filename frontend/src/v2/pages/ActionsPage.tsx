/**
 * Actions (M3, local workflow preview): the retention tasks, filtered by status,
 * and one task at a time - its evidence, its playbook's steps, its assignee, the
 * moves its lifecycle allows, its audit history, and the observed outcomes it may
 * be linked to as an order in time. The API decides every status, time, actor
 * and piece of evidence; this page asks for a move and shows what it answered.
 */
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { param, useParams, type Values } from '../../app/params';
import { releaseOpen } from '../../app/releases';
import { Link, navigate } from '../../app/router';
import { Header } from '../../components/shell/Header';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { InfoNote } from '../../components/ui/InfoNote';
import { Page } from '../../components/ui/Page';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageTabs, pageTabs } from '../../components/ui/PageTabs';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { Card, CardHeader } from '../../components/ui/Surface';
import { ToggleChip } from '../../components/ui/Toggle';
import { SECTION } from '../copy';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import { amount, count, shortDate } from '../format';
import { LevelBadge } from '../parts';
import styles from '../V2.module.css';
import {
  useAssign,
  useLink,
  useLinkCandidates,
  useMove,
  useTask,
  useTaskCounts,
  useTaskEvents,
  useTasks,
  type DemoPerson,
  type Task,
  type TaskDetail,
  type TaskEvent,
  type TaskStatus,
  type TaskTarget,
  type WorkflowStatus,
} from '../workflow/api';
import { FACT_STATUS_LABEL, MOVE_LABEL, STATUS_LABEL, TEMPORAL_LINK } from '../workflow/copy';
import { t } from '../workflow/messages';
import {
  EvidenceAge,
  ExpiredWorkspace,
  LocalNote,
  ServerSentence,
  StatusBadge,
  WithWorkflow,
  WorkflowRefusal,
  WorkspaceBar,
  personName,
} from '../workflow/parts';
import { taskAddress } from '../workflow/taskAddress';
import f from '../workflow/Workflow.module.css';
import { PAGE_SIZE, STATUSES } from './actions/list';
import { ContinueFirst } from './actions/ContinueFirst';
import { LastWeek, MAX_BACK } from './actions/LastWeek';
import { TaskTable } from './actions/TaskTable';
import { WorkList } from './actions/WorkList';
import { signalTitle } from './workbench/signals';

const ID = /^[0-9a-f-]{36}$/;
const TABS = pageTabs([
  { value: 'tasks', label: 'Tasks', hint: '' },
  { value: 'week', label: 'Last 7 days', hint: '' },
]);
const ACTIONS_PARAMS = {
  status: param.list(STATUSES, [] as readonly TaskStatus[]),
  page: param.int({ min: 1, max: 10_000, fallback: 1 }),
  task: param.text({ pattern: ID, maxLength: 36 }),
  // V2.5, release 1 (``WorkList``): the order, one assignee, and the finished tasks.
  sort: param.choice(['due', 'newest'], 'due'),
  assignee: param.text({ pattern: ID, maxLength: 36 }),
  finished: param.optional(['shown']),
  calls: param.optional(['agreed', 'overdue']),
  fpage: param.int({ min: 1, max: 10_000, fallback: 1 }),
  // The page's two parts, and the week shown in the second (``LastWeek``).
  ...TABS.schema,
  back: param.int({ min: 0, max: MAX_BACK, fallback: 0 }),
  wpage: param.int({ min: 1, max: 10_000, fallback: 1 }),
};

const NOBODY = 'none';

export default function ActionsPage() {
  const [{ task }] = useParams(ACTIONS_PARAMS);
  if (releaseOpen(1) && task) return <ToTask taskId={task} />;
  return (
    <>
      <Header section={t(SECTION)} page={t('Actions')} />
      <Page>
        <PageHeader eyebrow={t(COPY.actionsEyebrow)} title={t('Retention tasks')}>
          {t(
            'Propose a task from an account’s signals, approve it, do the work by hand and record that it was done. Every move is checked by the server and kept in the task’s history.',
          )}
        </PageHeader>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
        <WithWorkflow>{(status) => <Body status={status} />}</WithWorkflow>
      </Page>
    </>
  );
}

/**
 * ``/v2/actions?task=…``, an address from before the task had a page of its own: the same
 * entry of the history becomes that page, so Back does not return here.
 */
function ToTask({ taskId }: { taskId: string }) {
  useEffect(() => navigate(taskAddress(taskId), { replace: true }), [taskId]);
  return (
    <Page>
      <Skeleton label={t('Loading the task…')} rows={3} />
    </Page>
  );
}

/** V2.5, release 1: the tasks, and what was said in the last 7 days. */
function Parts({
  state,
  set,
  status,
  people,
}: {
  state: Values<typeof ACTIONS_PARAMS>;
  set: (change: Partial<Values<typeof ACTIONS_PARAMS>>) => void;
  status: WorkflowStatus;
  people: Map<string, string>;
}) {
  const [toList, setToList] = useState(false);
  // Both parts show these counts: held here, a read under way goes on when the part changes.
  useTaskCounts(state.tab === 'tasks' || state.back === 0);
  return (
    <PageTabs
      def={{ ...TABS, tabs: TABS.tabs.map((tab) => ({ ...tab, label: t(tab.label) })) }}
      label={t('Actions sections')}
      value={state.tab}
      onChange={(tab) => {
        if (tab !== state.tab) set({ tab });
      }}
    >
      {state.tab === 'tasks' ? (
        <Work
          choice={state}
          onChoose={set}
          status={status}
          people={people}
          focus={toList}
          onFocused={() => setToList(false)}
        />
      ) : (
        <LastWeek
          back={state.back}
          page={state.wpage}
          onChoose={set}
          onAgreed={() => {
            // Exactly the agreed calls: whatever else the list was filtered by is let go.
            set({
              tab: 'tasks',
              calls: 'agreed',
              status: [],
              assignee: '',
              sort: 'due',
              finished: null,
              page: 1,
              fpage: 1,
            });
            setToList(true);
          }}
          today={status.clock.today}
          people={people}
        />
      )}
    </PageTabs>
  );
}

/** What to continue first, and the list below it. */
function Work({
  focus,
  onFocused,
  ...props
}: ComponentProps<typeof WorkList> & {
  /** The reader was sent to the list: its title takes focus once it stands in its place. */
  focus: boolean;
  onFocused: () => void;
}) {
  const { choice, status, people } = props;
  // Beside one person's tasks the block of everybody would only confuse.
  const everybody = !status.assignees.some((p) => p.member_id === choice.assignee);
  // The API's largest page: more calls than this at once are found in the list below.
  const first = useTasks({ to_continue: true, sort: 'call_day_asc', page_size: 100 }, everybody);
  const counts = useTaskCounts();
  const waiting = counts.isPending || (everybody && first.isPending);
  useEffect(() => {
    if (!focus || waiting) return;
    document.getElementById('tasks-title')?.focus();
    onFocused();
  }, [focus, waiting, onFocused]);
  return (
    <>
      {everybody && <ContinueFirst tasks={first} people={people} today={status.clock.today} />}
      {/* The list waits for the block above it and for its own counts, reading its rows
          meanwhile: coming later, they would push it down under a hand. */}
      {waiting && (
        <Card titleId="tasks-title">
          <Skeleton label={t('Loading the tasks…')} rows={4} />
        </Card>
      )}
      <div hidden={waiting}>
        <WorkList {...props} />
      </div>
    </>
  );
}

function Body({ status }: { status: WorkflowStatus }) {
  const [state, set] = useParams(ACTIONS_PARAMS);
  const people = new Map<string, string>(
    [status.principal, ...status.assignees].map((p) => [p.member_id, personName(p)]),
  );
  return (
    <div className={`${styles.stack} ${f.fitControls}`}>
      <WorkspaceBar status={status} line={PUBLIC_PARTS?.firstPlan?.()} />
      <ExpiredWorkspace status={status} />
      <LocalNote />
      {state.task && (
        <TaskCard
          key={state.task}
          taskId={state.task}
          status={status}
          people={people}
          onClose={() => set({ task: '' })}
        />
      )}
      {releaseOpen(1) ? (
        <Parts state={state} set={set} status={status} people={people} />
      ) : (
        <TaskList
          statuses={state.status}
          page={state.page}
          people={people}
          selected={state.task}
          onStatuses={(next) => set({ status: next, page: 1 })}
          onPage={(page) => set({ page })}
        />
      )}
    </div>
  );
}

// --- the list -------------------------------------------------------------------------------

function TaskList({
  statuses,
  page,
  people,
  selected,
  onStatuses,
  onPage,
}: {
  statuses: readonly TaskStatus[];
  page: number;
  people: Map<string, string>;
  selected: string;
  onStatuses: (next: TaskStatus[]) => void;
  onPage: (page: number) => void;
}) {
  const counts = useTaskCounts();
  const tasks = useTasks({
    status: [...statuses],
    page,
    page_size: PAGE_SIZE,
    sort: 'created_desc',
  });
  const toggle = (value: TaskStatus) =>
    onStatuses(
      statuses.includes(value) ? statuses.filter((s) => s !== value) : [...statuses, value],
    );
  return (
    <Card titleId="tasks-title" variant="flush">
      <div className={f.flushHeader}>
        <CardHeader
          id="tasks-title"
          title={t('Tasks')}
          subtitle={
            counts.data
              ? t('{0} {0|task|tasks} in the workflow', counts.data.total)
              : t('Loading the tasks…')
          }
        />
      </div>
      <div className={styles.inset}>
        <div className={styles.chips} role="group" aria-label={t('Filter by status')}>
          {STATUSES.map((value) => (
            <ToggleChip
              key={value}
              pressed={statuses.includes(value)}
              onToggle={() => toggle(value)}
              {...(counts.data ? { count: count(counts.data[value]) } : {})}
            >
              {t(STATUS_LABEL[value])}
            </ToggleChip>
          ))}
        </div>
      </div>
      {tasks.isPending ? (
        <Skeleton label={t('Loading the tasks…')} rows={4} />
      ) : tasks.isError ? (
        <div className={styles.inset}>
          <ErrorState onRetry={() => void tasks.refetch()} focusTo="tasks-title">
            <WorkflowRefusal error={tasks.error} />
          </ErrorState>
        </div>
      ) : tasks.data.rows.length === 0 ? (
        <EmptyState title={t('No task matches')}>
          {t('Propose a task from an account’s page, or clear the status filter.')}
        </EmptyState>
      ) : (
        <>
          <TaskTable
            caption={t('Retention tasks')}
            tasks={tasks.data.rows}
            people={people}
            selected={selected}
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
      )}
    </Card>
  );
}

// --- one task -------------------------------------------------------------------------------

function TaskCard({
  taskId,
  status,
  people,
  onClose,
}: {
  taskId: string;
  status: WorkflowStatus;
  people: Map<string, string>;
  onClose: () => void;
}) {
  const detail = useTask(taskId);
  return (
    <Card titleId="task-title">
      <CardHeader
        id="task-title"
        title={detail.data ? <span translate="no">{detail.data.task.account_id}</span> : t('Task')}
        subtitle={detail.data ? <ServerSentence text={detail.data.playbook.title} /> : undefined}
        aside={
          <Button size="xs" variant="ghost" onClick={onClose}>
            {t('Close')}
          </Button>
        }
      />
      {detail.isPending ? (
        <Skeleton label={t('Loading the task…')} rows={3} />
      ) : detail.isError ? (
        <WorkflowRefusal error={detail.error} />
      ) : (
        <TaskBody detail={detail.data} status={status} people={people} />
      )}
    </Card>
  );
}

/** What a person's last change did, said once; focus goes there only when they asked for it. */
interface Said {
  text: string;
  focus: boolean;
  n: number;
}

function TaskBody({
  detail,
  status,
  people,
}: {
  detail: TaskDetail;
  status: WorkflowStatus;
  people: Map<string, string>;
}) {
  const { task, playbook } = detail;
  const terminal = detail.next_statuses.length === 0;
  // Held here, not in the buttons: a move that closes the task removes them, and the
  // answer must still be told and focus must still land somewhere meaningful.
  const move = useMove();
  const [said, setSaid] = useState<Said | null>(null);
  const announcement = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (said?.focus) announcement.current?.focus();
  }, [said]);
  const tell = (text: string, focus: boolean) =>
    setSaid((last) => ({ text, focus, n: (last?.n ?? 0) + 1 }));
  return (
    <div className={styles.stack}>
      <p ref={announcement} role="status" tabIndex={-1} className={`${f.done} ${f.announce}`}>
        {said?.text}
      </p>
      <div className={styles.row}>
        <StatusBadge status={task.status} />
        <LevelBadge level={task.evidence.account_level} />
        <EvidenceAge
          asOf={task.evidence.assessment_as_of_date}
          today={status.clock.today}
          max={status.evidence_max_age_days}
        />
        <Link className={styles.link} to={`/v2/account?id=${encodeURIComponent(task.account_id)}`}>
          {t('Open the account')}
        </Link>
      </div>
      <div className={styles.grid2}>
        <div className={styles.stack}>
          <p className={styles.legend}>{t('Signals behind this task')}</p>
          <ul aria-label={t('Signals behind this task')} className={styles.list}>
            {task.evidence.indicators.map((indicator) => (
              <li key={indicator.code}>
                <span className={styles.strong}>{signalTitle(indicator)}</span>{' '}
                <span className={styles.mono} translate="no">
                  ({indicator.code})
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.legend}>{t('Playbook steps, done by a person')}</p>
          <ol className={f.steps}>
            {playbook.steps.map((step) => (
              <li key={step.position}>
                <span className={styles.strong}>
                  <ServerSentence text={step.title} />
                </span>{' '}
                <ServerSentence text={step.detail} />
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.stack}>
          <dl className={styles.facts}>
            <div>
              <dt>{t('Assignee')}</dt>
              <dd>{task.assignee_id ? (people.get(task.assignee_id) ?? '—') : t('Nobody yet')}</dd>
            </div>
            <div>
              <dt>{t('Due')}</dt>
              <dd>{task.due_date ? shortDate(task.due_date) : '—'}</dd>
            </div>
            <div>
              <dt>{t('Proposed')}</dt>
              <dd>
                {shortDate(task.created.at.slice(0, 10))} · {people.get(task.created.by) ?? '—'}
              </dd>
            </div>
            {task.closed && (
              <div>
                <dt>{t('Reason')}</dt>
                {/* A person's own words: kept as written, never machine-translated. */}
                <dd className={f.wrap} translate="no">
                  {task.closed.reason}
                </dd>
              </div>
            )}
          </dl>
          {!terminal && (
            <AssignForm
              task={task}
              assignees={status.assignees}
              onSaved={() => tell(t('Assignee saved.'), false)}
            />
          )}
          {!terminal && (
            <Moves
              taskId={task.task_id}
              next={detail.next_statuses}
              move={move}
              onMoved={(to) => tell(t('Moved to {0}.', t(STATUS_LABEL[to])), true)}
            />
          )}
          {terminal && (
            <p className={styles.muted}>
              {t('This task is closed. Its record no longer changes.')}
            </p>
          )}
        </div>
      </div>
      <History taskId={task.task_id} people={people} />
      {task.status === 'completed' && <Links taskId={task.task_id} />}
    </div>
  );
}

function AssignForm({
  task,
  assignees,
  onSaved,
}: {
  task: Task;
  assignees: readonly DemoPerson[];
  onSaved: () => void;
}) {
  const assign = useAssign();
  const [choice, setChoice] = useState<string>(task.assignee_id ?? NOBODY);
  return (
    <form
      className={f.form}
      onSubmit={(event) => {
        event.preventDefault();
        assign.mutate(
          { taskId: task.task_id, assignee: choice === NOBODY ? null : choice },
          { onSuccess: onSaved },
        );
      }}
    >
      <Select
        layout="stacked"
        label={t('Assignee')}
        value={choice}
        options={[
          { value: NOBODY, label: t('Nobody yet') },
          ...assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
        ]}
        onChange={setChoice}
      />
      <Button type="submit" size="sm" variant="secondary" disabled={assign.isPending}>
        {t('Save assignee')}
      </Button>
      {assign.isError && (
        <span role="alert" className={f.formWide}>
          <WorkflowRefusal error={assign.error} />
        </span>
      )}
    </form>
  );
}

const NEEDS_REASON: ReadonlySet<TaskTarget> = new Set(['dismissed', 'cancelled']);

function Moves({
  taskId,
  next,
  move,
  onMoved,
}: {
  taskId: string;
  next: readonly TaskTarget[];
  move: ReturnType<typeof useMove>;
  onMoved: (to: TaskTarget) => void;
}) {
  const [closing, setClosing] = useState<TaskTarget | null>(null);
  const [reason, setReason] = useState('');
  const forward = next.filter((s) => !NEEDS_REASON.has(s));
  const closes = next.filter((s) => NEEDS_REASON.has(s));
  return (
    <div className={styles.stack}>
      <div className={styles.row} role="group" aria-label={t('Move the task')}>
        {forward.map((to) => (
          <Button
            key={to}
            size="sm"
            variant="primary"
            disabled={move.isPending}
            onClick={() => move.mutate({ taskId, to }, { onSuccess: () => onMoved(to) })}
          >
            {t(MOVE_LABEL[to])}
          </Button>
        ))}
        {closes.map((to) => (
          <Button
            key={to}
            size="sm"
            variant="outline"
            aria-pressed={closing === to}
            onClick={() => setClosing(closing === to ? null : to)}
          >
            {t(MOVE_LABEL[to])}
          </Button>
        ))}
      </div>
      {closing && (
        <form
          className={styles.stack}
          onSubmit={(event) => {
            event.preventDefault();
            move.mutate({ taskId, to: closing, reason }, { onSuccess: () => onMoved(closing) });
          }}
        >
          <label className={styles.label}>
            {t('Reason (required)')}
            <textarea
              className={f.textarea}
              value={reason}
              maxLength={500}
              required
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className={styles.row}>
            <Button type="submit" size="sm" variant="primary" disabled={move.isPending}>
              {t('Confirm: {0}', t(MOVE_LABEL[closing]))}
            </Button>
          </div>
        </form>
      )}
      {move.isError && (
        <div role="alert">
          <WorkflowRefusal error={move.error} />
        </div>
      )}
    </div>
  );
}

function eventLine(event: TaskEvent, people: Map<string, string>): string {
  const who = people.get(event.actor_id) ?? '—';
  switch (event.action) {
    case 'task_proposed':
      return t('{0} proposed the task', who);
    case 'task_assigned':
      return event.previous_assignee_id
        ? t(
            '{0} reassigned it from {1} to {2}',
            who,
            people.get(event.previous_assignee_id) ?? '—',
            people.get(event.assignee_id ?? '') ?? '—',
          )
        : t('{0} assigned it to {1}', who, people.get(event.assignee_id ?? '') ?? '—');
    case 'task_unassigned':
      return event.previous_assignee_id
        ? t('{0} removed the assignee, {1}', who, people.get(event.previous_assignee_id) ?? '—')
        : t('{0} removed the assignee', who);
    case 'contact_tried':
      return t('{0} recorded a try', who);
    default:
      return t(
        '{0} moved it from {1} to {2}',
        who,
        t(STATUS_LABEL[event.from_status ?? 'proposed']),
        t(STATUS_LABEL[event.to_status ?? 'proposed']),
      );
  }
}

function History({ taskId, people }: { taskId: string; people: Map<string, string> }) {
  const events = useTaskEvents(taskId);
  if (!events.data) return null;
  return (
    <div className={styles.stack}>
      <p className={styles.legend}>{t('History (append-only)')}</p>
      <ol aria-label={t('Task history')} className={f.timeline}>
        {events.data.events.map((event) => (
          <li key={event.event_id}>
            <span className={styles.mono}>{shortDate(event.occurred_at.slice(0, 10))}</span>{' '}
            {eventLine(event, people)}
            {event.reason && (
              <>
                {' · '}
                <span className={f.wrap} translate="no">
                  {event.reason}
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Links({ taskId }: { taskId: string }) {
  const found = useLinkCandidates(taskId);
  const link = useLink();
  if (!found.data) return null;
  const { candidates, linked, not_linkable: refused } = found.data;
  return (
    <div className={styles.stack}>
      <p className={styles.legend}>{t('Observed outcomes after this task')}</p>
      <InfoNote title={t(TEMPORAL_LINK.title)}>{t(TEMPORAL_LINK.body)}</InfoNote>
      {linked.length > 0 && (
        <ul aria-label={t('Linked outcomes')} className={styles.list}>
          {linked.map((a) => (
            <li key={a.association_id}>
              {t(
                'Linked: {0}, window {1} to {2}',
                t(FACT_STATUS_LABEL[a.outcome_status]),
                shortDate(a.window_start),
                shortDate(a.window_end),
              )}
            </li>
          ))}
        </ul>
      )}
      {candidates.length === 0 && linked.length === 0 && (
        <p className={styles.muted}>
          {t('No observed outcome of this account can be linked to this task yet.')}
        </p>
      )}
      {candidates.length > 0 && (
        <ul aria-label={t('Outcomes that can be linked')} className={f.options}>
          {candidates.map(({ outcome: fact }) => (
            <li key={fact.outcome_id} className={f.option}>
              <span className={styles.row}>
                <span className={styles.strong}>{t(FACT_STATUS_LABEL[fact.status])}</span>
                <span className={styles.muted}>
                  {t(
                    'Window {0} to {1}, observed {2}',
                    shortDate(fact.window_start),
                    shortDate(fact.window_end),
                    shortDate(fact.observed_on),
                  )}
                </span>
                <span className={styles.muted}>
                  {t(
                    'MRR {0} → {1}',
                    amount(fact.starting_mrr, fact.currency),
                    fact.ending_mrr === null ? '—' : amount(fact.ending_mrr, fact.currency),
                  )}
                </span>
                <span className={f.code} translate="no">
                  {fact.provenance.source_system}
                </span>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={link.isPending}
                  onClick={() => link.mutate({ taskId, factId: fact.outcome_id })}
                >
                  {t('Link as an order in time')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {refused.length > 0 && (
        <p className={styles.muted}>
          {t('{0} {0|outcome|outcomes} of this account cannot be linked.', refused.length)}
        </p>
      )}
      {link.isError && (
        <div role="alert">
          <WorkflowRefusal error={link.error} />
        </div>
      )}
    </div>
  );
}
