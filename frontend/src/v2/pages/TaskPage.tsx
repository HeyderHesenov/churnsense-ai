/**
 * Task (V2.5, release 1): one retention task at an address of its own, ``?id=…`` - the
 * account and what the rules see of it, the one step that is next, and the task's record.
 * The API decides every status, time and actor; the page asks for a move and shows what it
 * answered. The account's facts come from ``GET /api/v2/accounts/{id}``, everything else
 * from ``/api/v2/workflow``.
 */
import { useEffect, useRef } from 'react';
import { ApiError } from '../../api/client';
import { param, useParams } from '../../app/params';
import { goBack, Link, opensHere, useCameFrom } from '../../app/router';
import { Header } from '../../components/shell/Header';
import { ButtonLink } from '../../components/ui/Button';
import { Page } from '../../components/ui/Page';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { Card, CardHeader } from '../../components/ui/Surface';
import { arrive } from '../../lib/arrive';
import { useAccount, type AccountDetail } from '../api';
import { SECTION } from '../copy';
import { longDate, shortDate } from '../format';
import { PUBLIC_PARTS } from '../public/parts';
import styles from '../V2.module.css';
import { useTask, useWorkflowStatus, type TaskDetail, type WorkflowStatus } from '../workflow/api';
import { REFUSAL, RESULT, SAID } from '../workflow/copy';
import {
  daysBetween,
  ExpiredWorkspace,
  isGone,
  personName,
  ServerSentence,
  StatusBadge,
  WithWorkflow,
  WorkflowRefusal,
} from '../workflow/parts';
import { taskAddress } from '../workflow/taskAddress';
import { isOpen } from './actions/list';
import { Afterwards } from './task/Afterwards';
import { t } from './task/messages';
import { NextStep } from './task/NextStep';
import { Prepare, Signals } from './task/Prepare';
import { Assignee, History, Steps } from './task/Record';
import f from './task/Task.module.css';

const ID = /^[0-9a-f-]{36}$/;
/** Any ID an address names is read, so that one no task can have is told as such. */
const TASK_PARAMS = { id: param.text({ pattern: /^[^\p{Cc}]*$/u, maxLength: 200 }) };
const TITLE_ID = 'task-title';

/** The demo's own tasks are written with name-based IDs (version 5); a visitor's are random. */
const isExample = (taskId: string) => taskId[14] === '5';

/** "Synthetic Copper Works #188" -> "Copper Works #188": the page says once that all is synthetic. */
const nameOf = (name: string) => name.replace(/^Synthetic /, '');

export default function TaskPage() {
  const [{ id }] = useParams(TASK_PARAMS);
  const status = useWorkflowStatus();
  const task = useTask(status.data && ID.test(id) ? id : null);
  // ``LastTime`` shows this one. Held here as well, its read goes on when its link is followed.
  useTask(task.data?.task.follows ?? null);
  const account = useAccount(task.data?.task.account_id ?? null);
  const title = useRef<HTMLHeadingElement>(null);
  // From one task to the next the address keeps its path, so the shell sees no new page.
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current === id) return undefined;
    shown.current = id;
    return arrive(title.current);
  }, [id]);
  // One moment for the whole page: no heading or figure stands there before its facts, nor
  // after the workspace they were in is gone.
  const gone = isGone(status.error);
  const ready = !gone && status.data && task.data && !account.isPending;
  const waiting = status.isLoading || task.isLoading || account.isLoading;
  const name = ready && nameOf(account.data?.account_name ?? task.data.task.account_id);
  return (
    <>
      <Header section={t(SECTION)} page={name || t('Task')} pageAsWritten={Boolean(name)} />
      <Page>
        <div className={f.top}>
          <BackLink />
          {/* Told in one piece: a line that grew would move its own beginning, and the title. */}
          <p role="note" aria-label={t('About this data')} className={f.data}>
            {!waiting && <span>{t('Synthetic demo data')}</span>}
            {ready && account.data && (
              <span>{t('{0} generated accounts', account.data.dataset.accounts)}</span>
            )}
            {ready && <span>{longDate(status.data.clock.today)}</span>}
          </p>
        </div>
        <section>
          {/* Here in every state, so a retry leaves focus somewhere that stays. */}
          <h1
            ref={title}
            id={TITLE_ID}
            tabIndex={-1}
            className={f.title}
            translate={name ? 'no' : undefined}
          >
            {name || t('Task')}
          </h1>
          {ready && <Facts detail={task.data} status={status.data} account={account.data} />}
        </section>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice key={id} />}
        {/* Kept while its data is known: a lost network never takes what is typed on it. */}
        <WithWorkflow keep>
          {(workspace) =>
            id === '' ? (
              <Nothing title={t('No task chosen')}>
                {t('Open a task to prepare the call, make it, and write down how it went.')}
              </Nothing>
            ) : !ID.test(id) || (task.error instanceof ApiError && task.error.status === 404) ? (
              <Nothing title={t('There is no such task')}>{t(REFUSAL['not_found'] ?? '')}</Nothing>
            ) : task.isError && (!task.data || isGone(task.error)) ? (
              <ErrorState onRetry={() => void task.refetch()} focusTo={TITLE_ID}>
                <Failed error={task.error} />
              </ErrorState>
            ) : ready ? (
              <>
                <ExpiredWorkspace status={workspace} />
                <Body key={id} detail={task.data} status={workspace} account={account} />
              </>
            ) : (
              <Skeleton label={t('Loading the task')} rows={3} rowHeight={200} />
            )
          }
        </WithWorkflow>
      </Page>
    </>
  );
}

/** Where a reader may have come from; from anywhere else, the task list. */
const ACTIONS = { path: '/v2/actions', label: 'Actions' };
const ORIGINS = [
  ACTIONS,
  { path: '/v2/account', label: 'The account' },
  { path: '/v2/measure', label: 'Measure' },
];

/**
 * The way back. When the reader came from the page it names, by one task or by several, it is
 * the browser's own Back, so a list is found as it was left: its filters, its page and its
 * place.
 */
function BackLink() {
  const from = useCameFrom();
  const origin = ORIGINS.find(({ path }) => from?.split('?', 1)[0] === path);
  const { path, label } = origin ?? ACTIONS;
  return (
    <Link
      className={f.link}
      to={origin && from ? from : path}
      onClick={(event) => {
        if (!origin || !opensHere(event)) return;
        event.preventDefault();
        goBack();
      }}
    >
      <span aria-hidden="true">←</span> {t(label)}
    </Link>
  );
}

function Nothing({ title, children }: { title: string; children: string }) {
  return (
    <>
      <EmptyState title={title}>{children}</EmptyState>
      <div className={f.center}>
        <ButtonLink to="/v2/actions" variant="primary">
          {t('Open Actions')}
        </ButtonLink>
      </div>
    </>
  );
}

/** A failure to reach the API, or its refusal (too many requests, say) in the page's words. */
function Failed({ error }: { error: Error }) {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 ? (
    <WorkflowRefusal error={error} />
  ) : (
    <>{t('The task could not be loaded.')}</>
  );
}

/** Days an open task is past its day - of the next call, else its due date; 0 for any other. */
function lateBy({ task }: TaskDetail, status: WorkflowStatus): number {
  const day = task.next_call_on ?? task.due_date;
  if (!day || !isOpen(task.status)) return 0;
  return Math.max(0, daysBetween(day, status.clock.today));
}

/** The day an open task waits for: its next call once a try set one, else its due date. */
function dayLine(detail: TaskDetail, status: WorkflowStatus): string {
  const { due_date: due } = detail.task;
  // A task planned after a talk is itself the next call: its due date is the agreed day.
  const next = detail.task.next_call_on ?? (detail.task.follows ? due : null);
  const late = lateBy(detail, status);
  if (next && isOpen(detail.task.status)) {
    return late > 0
      ? t('The call was due {0}, {1} {1|day|days} ago', shortDate(next), late)
      : t('Next call {0}', shortDate(next));
  }
  return late > 0
    ? t('Was due {0}, {1} {1|day|days} ago', shortDate(due ?? ''), late)
    : t('Due {0}', due ? shortDate(due) : '—');
}

function Facts({
  detail,
  status,
  account,
}: {
  detail: TaskDetail;
  status: WorkflowStatus;
  account: AccountDetail | undefined;
}) {
  const { task, playbook } = detail;
  const profile = [account?.latest.segment, account?.latest.industry].filter(Boolean);
  return (
    <>
      <p className={f.profile}>
        <span translate="no">{task.account_id}</span>
        {profile.map((word) => ` · ${t.known(word ?? '')}`)}
      </p>
      <div className={f.facts}>
        <StatusBadge status={task.status} />
        <span>
          <ServerSentence text={playbook.title} />
        </span>
        <span>{dayLine(detail, status)}</span>
      </div>
      {isExample(task.task_id) && (
        <p className={`${f.small} ${f.example}`}>
          {t('This is an example task. Its people, steps and notes are made up.')}
        </p>
      )}
    </>
  );
}

/** What was said in the talk this call follows, and the way to it. */
function LastTime({ detail: { task, last_contact: last } }: { detail: TaskDetail }) {
  const talk = useTask(task.follows ?? null);
  if (!last || !task.follows) return null;
  const note = talk.data?.task.completed?.note;
  const how = last.said
    ? `${t(RESULT[last.result])} · ${t(SAID[last.said])}`
    : t(RESULT[last.result]);
  return (
    <div className={f.last}>
      <Link className={f.link} to={taskAddress(task.follows)} through>
        {t('Last time, {0}: {1}', shortDate(last.on), how)} <span aria-hidden="true">→</span>
      </Link>
      {/* A person's own words: kept as written, never machine-translated. */}
      {note && (
        <p className={f.quote} translate="no">
          {note}
        </p>
      )}
    </div>
  );
}

function Body({
  detail,
  status,
  account,
}: {
  detail: TaskDetail;
  status: WorkflowStatus;
  account: ReturnType<typeof useAccount>;
}) {
  const { task, playbook } = detail;
  const open = isOpen(task.status);
  const people = new Map<string, string>(
    [status.principal, ...status.assignees].map((p) => [p.member_id, personName(p)]),
  );
  return (
    <div className={f.columns}>
      {open && (
        <Prepare
          task={task}
          status={status}
          account={account.data}
          last={task.follows && detail.tries.count === 0 ? <LastTime detail={detail} /> : null}
          failed={account.isError}
          onRetry={() => void account.refetch()}
        />
      )}
      <NextStep
        detail={detail}
        today={status.clock.today}
        renewal={account.data?.subscription.renewal_date ?? null}
        assignees={status.assignees}
      />
      <div className={f.more}>
        {task.status === 'completed' && <Afterwards task={task} />}
        {open && (
          <Assignee task={task} assignees={status.assignees} late={lateBy(detail, status) > 0} />
        )}
        {!open && (
          <Card titleId="signals-title">
            <CardHeader id="signals-title" title={t('Signals behind this task')} />
            <div className={styles.stack}>
              <Signals
                codes={task.evidence.indicators.map(({ code }) => code)}
                task={task}
                status={status}
                labelledBy="signals-title"
              />
            </div>
          </Card>
        )}
        <Steps playbook={playbook} />
        <History taskId={task.task_id} planned={Boolean(task.follows)} people={people} />
      </div>
    </div>
  );
}
