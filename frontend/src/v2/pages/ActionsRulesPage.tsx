/**
 * Actions, V2.5 release 1 (``/v2/actions``): the calls that are planned, in the order of the
 * work, and what was said in the last 7 days. A task opens on a page of its own (``TaskPage``).
 * The API decides every status, count, order and amount shown here.
 */
import { useEffect, useState, type ComponentProps } from 'react';
import { param, useParams, type Values } from '../../app/params';
import { navigate } from '../../app/router';
import { Header } from '../../components/shell/Header';
import { Page } from '../../components/ui/Page';
import { PageTabs, pageTabs } from '../../components/ui/PageTabs';
import { Skeleton } from '../../components/ui/States';
import { Card } from '../../components/ui/Surface';
import { SECTION } from '../copy';
import { dayOf, PageTop } from '../DataLine';
import { PUBLIC_PARTS } from '../public/parts';
import styles from '../V2.module.css';
import {
  useTaskCounts,
  useTasks,
  useWorkflowStatus,
  type TaskStatus,
  type WorkflowStatus,
} from '../workflow/api';
import { DemoDay } from '../workflow/DemoDay';
import { t } from '../workflow/messages';
import { ExpiredWorkspace, personName, WithWorkflow } from '../workflow/parts';
import { taskAddress } from '../workflow/taskAddress';
import f from '../workflow/Workflow.module.css';
import { ContinueFirst } from './actions/ContinueFirst';
import { LastWeek, MAX_BACK } from './actions/LastWeek';
import { STATUSES } from './actions/list';
import { WorkList } from './actions/WorkList';

const ID = /^[0-9a-f-]{36}$/;
const TABS = pageTabs([
  { value: 'tasks', label: 'Tasks', hint: '' },
  { value: 'week', label: 'Last 7 days', hint: '' },
]);
const ACTIONS_PARAMS = {
  status: param.list(STATUSES, [] as readonly TaskStatus[]),
  page: param.int({ min: 1, max: 10_000, fallback: 1 }),
  task: param.text({ pattern: ID, maxLength: 36 }),
  // The list (``WorkList``): the order, one assignee, one currency, and the finished tasks.
  sort: param.choice(['due', 'newest', 'mrr'], 'due'),
  assignee: param.text({ pattern: ID, maxLength: 36 }),
  currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }),
  finished: param.optional(['shown']),
  calls: param.optional(['agreed', 'overdue']),
  fpage: param.int({ min: 1, max: 10_000, fallback: 1 }),
  // The page's two parts, and the week shown in the second (``LastWeek``).
  ...TABS.schema,
  back: param.int({ min: 0, max: MAX_BACK, fallback: 0 }),
  wpage: param.int({ min: 1, max: 10_000, fallback: 1 }),
};
type State = Values<typeof ACTIONS_PARAMS>;

export default function ActionsRulesPage() {
  const [{ task }] = useParams(ACTIONS_PARAMS);
  const status = useWorkflowStatus();
  if (task) return <ToTask taskId={task} />;
  return (
    <>
      <Header section={t(SECTION)} page={t('Actions')} />
      <Page>
        <PageTop title={t('Retention tasks')} today={dayOf(status)}>
          {t('Plan a call, make it, and write down how it went.')}
        </PageTop>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
        {/* Kept while its data is known: a lost network leaves the list, and the day to try again. */}
        <WithWorkflow keep>{(workspace) => <Body status={workspace} />}</WithWorkflow>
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

function Body({ status }: { status: WorkflowStatus }) {
  const [state, set] = useParams(ACTIONS_PARAMS);
  const people = new Map<string, string>(
    [status.principal, ...status.assignees].map((p) => [p.member_id, personName(p)]),
  );
  return (
    <div className={`${styles.stack} ${f.fitControls}`}>
      <ExpiredWorkspace status={status} />
      <Parts state={state} set={set} status={status} people={people} />
      {/* Each part's own end: it waits for what stands above it. */}
      <DemoDay key={state.tab} status={status} />
    </div>
  );
}

function Parts({
  state,
  set,
  status,
  people,
}: {
  state: State;
  set: (change: Partial<State>) => void;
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
              currency: '',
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
  // Beside one person's tasks the block of everybody would only confuse. A currency filters
  // the list alone: what was begun is to be continued, in whatever currency it pays.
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
