/**
 * The local workflow preview's requests: M3's retention tasks and M4's outcomes,
 * retention measures and experiments, all under ``/api/v2/workflow``. Typed by the
 * schema the API exports with both preview switches on (``npm run openapi:v2``)
 * and sent through the app's one client, so errors, aborts and the same-origin
 * rules are the other pages' own.
 *
 * A request names only what a person chooses: an account, a playbook, an
 * assignee, a due date, a target status and its reason, outcome facts, an
 * experiment design, accounts to enroll. Never a status the server sets, an
 * actor, a time, risk evidence, MRR or an arm: the API derives those and refuses
 * a body that carries them. Every figure shown is the API's.
 */
import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { ApiError, request as direct } from '../../api/client';
import type { components, operations } from '../../api/v2.schema';
import { releaseOpen } from '../../app/releases';
import { V2_PUBLIC } from '../flag';
import { sessionRequest } from '../public/session';
import { retryBusy, workspaceRequest } from '../public/workspace';

type Schemas = components['schemas'];

/**
 * What the workflow says it is: the local preview's file, or - in the public demo - the
 * workspace of the visitor's own session. The generated schema is the local preview's
 * (``npm run openapi:v2``); the public answer (the API's ``PublicWorkflowStatus``) differs
 * only in these fields, and no page reads one without checking ``mode`` first.
 */
export type WorkflowStatus =
  | Schemas['WorkflowStatus']
  | (Omit<Schemas['WorkflowStatus'], 'mode' | 'authentication' | 'storage'> & {
      mode: 'public_demo';
      authentication: 'anonymous_session';
      workspace_isolation: 'per_session';
      storage: 'ephemeral_session_sqlite';
      /** The visitor's own workspace, or the shared copy that is read before there is one. */
      workspace: 'own' | 'shared';
    });
export type DemoClock = Schemas['DemoClock'];
export type DemoPerson = Schemas['DemoPerson'];
export type TaskCounts = Schemas['TaskStatusCounts'];
export type AccountPlaybooks = Schemas['AccountPlaybooks'];
export type ApplicablePlaybook = Schemas['ApplicablePlaybook'];
export type Playbook = Schemas['Playbook'];
export type PlaybookId = Playbook['playbook_id'];
export type TaskPage = Schemas['TaskPage'];
export type Task = Schemas['RetentionTask'];
/** A task in a list, with what the API derives from its calls. */
export type TaskRow = Schemas['TaskRow'];
export type PeriodEvent = Schemas['PeriodEvent'];
export type PeriodEventPage = Schemas['PeriodEventPage'];
export type TaskStatus = Task['status'];
export type TaskTarget = Schemas['TransitionTaskRequest']['to_status'];
export type TaskDetail = Schemas['TaskDetail'];
export type CallAnswer = Schemas['RecordCallRequest'];
export type NextCallPlan = Schemas['PlanNextCallRequest'];
export type CallResult = CallAnswer['result'];
export type CustomerSaid = NonNullable<CallAnswer['said']>;
export type TaskEventPage = Schemas['TaskEventPage'];
export type TaskEvent = Schemas['TaskAuditEvent'];
export type LinkCandidates = Schemas['TaskLinkCandidates'];
export type Association = Schemas['TaskOutcomeAssociation'];
export type AssociationList = Schemas['AssociationList'];
export type RecordedFact = Schemas['AccountOutcome'];
/** An outcome in the list: as it counts now, with its account's name. */
export type FactRow = Schemas['OutcomeRow'];
export type FactCorrection = Schemas['OutcomeCorrection'];
export type CorrectionAsked = Schemas['CorrectOutcomeRequest'];
export type FactPage = Schemas['OutcomePage'];
export type FactSubmission = Schemas['OutcomeSubmission'];
export type FactWindow = Schemas['OutcomeWindow'];
export type FactWindows = Schemas['OutcomeWindows'];
export type RetentionMeasures = Schemas['RetentionMetrics'];
export type CountRatio = Schemas['CountRatio'];
export type AmountRatio = Schemas['AmountRatio'];
export type CurrencyRetention = Schemas['CurrencyRevenueRetention'];
export type TrialOverview = Schemas['ExperimentOverview'];
export type TrialVersion = Schemas['ExperimentVersionSummary'];
export type TrialDetail = Schemas['ExperimentDetail'];
export type TrialDesign = Schemas['CreateExperimentRequest'];
export type EligiblePage = Schemas['EligibleAccountPage'];
export type Freshness = Schemas['EvidenceFreshness'];
export type Enrollment = Schemas['EnrollmentResult'];
export type SyntheticResult = Schemas['SyntheticOutcomeResult'];
export type TrialAnalysis = Schemas['ExperimentAnalysis'];
export type ArmSummary = Schemas['ArmSummary'];
export type NotKnownPage = Schemas['NotKnownPage'];
export type NotKnownAccount = Schemas['NotKnownAccount'];
export type KnownStatus = Schemas['RecordNotKnownRequest']['status'];
export type SmallestDifference = Schemas['SmallestDifference'];
export type PlanQuery = Schemas['PlanQuery'];

/** The task list's query string, exactly as the API declares it. */
export type TaskQuery = NonNullable<
  operations['tasks_api_v2_workflow_tasks_get']['parameters']['query']
>;

/**
 * Every workflow request: as it is in the local preview, and on the visitor's anonymous
 * session in the public demo (``public/session``: the session first, and a request refused
 * for it sent again once). With V2.5 release 1 only a change needs a session, and a read
 * opens none (``public/workspace``). The other V2 requests (the Data Hub, the Workbench)
 * never do.
 */
const onSession = releaseOpen(1) ? workspaceRequest : sessionRequest;
const request: typeof direct = V2_PUBLIC ? onSession : direct;

export const WORKFLOW_ROOT = '/v2/workflow';
const P = {
  status: `${WORKFLOW_ROOT}/status`,
  clock: `${WORKFLOW_ROOT}/clock/advance`,
  tasks: `${WORKFLOW_ROOT}/tasks`,
  counts: `${WORKFLOW_ROOT}/tasks/counts`,
  events: `${WORKFLOW_ROOT}/events`,
  accounts: `${WORKFLOW_ROOT}/accounts`,
  facts: `${WORKFLOW_ROOT}/outcomes`,
  windows: `${WORKFLOW_ROOT}/outcome-windows`,
  measures: `${WORKFLOW_ROOT}/retention-metrics`,
  trials: `${WORKFLOW_ROOT}/experiments`,
  links: `${WORKFLOW_ROOT}/task-outcome-links`,
  smallest: `${WORKFLOW_ROOT}/smallest-difference`,
} as const;

/** Every workflow path this front end requests (an ID or version fills each ``{…}``). */
export const WORKFLOW_API_PATHS = [
  P.status,
  P.clock,
  P.tasks,
  P.counts,
  P.events,
  `${P.tasks}/{task_id}`,
  `${P.tasks}/{task_id}/events`,
  `${P.tasks}/{task_id}/assignee`,
  `${P.tasks}/{task_id}/transitions`,
  `${P.tasks}/{task_id}/calls`,
  `${P.tasks}/{task_id}/outcome-candidates`,
  `${P.accounts}/{account_id}/playbooks`,
  P.facts,
  `${P.facts}/{outcome_id}/corrections`,
  P.windows,
  P.measures,
  P.trials,
  `${P.trials}/{experiment_id}`,
  `${P.trials}/{experiment_id}/versions`,
  `${P.trials}/{experiment_id}/versions/{version}/eligible-accounts`,
  `${P.trials}/{experiment_id}/versions/{version}/assignments`,
  `${P.trials}/{experiment_id}/versions/{version}/synthetic-outcomes`,
  `${P.trials}/{experiment_id}/versions/{version}/analysis`,
  `${P.trials}/{experiment_id}/versions/{version}/accounts-without-outcome`,
  P.smallest,
  P.links,
] as const;

const id = encodeURIComponent;

export const workflowKeys = {
  all: ['v2', 'workflow'] as const,
  status: ['v2', 'workflow', 'status'] as const,
  tasks: (query: TaskQuery) => ['v2', 'workflow', 'tasks', query] as const,
  counts: ['v2', 'workflow', 'task-counts'] as const,
  week: (days: Days | null, page: number) => ['v2', 'workflow', 'week', days, page] as const,
  task: (taskId: string) => ['v2', 'workflow', 'task', taskId] as const,
  events: (taskId: string) => ['v2', 'workflow', 'events', taskId] as const,
  candidates: (taskId: string) => ['v2', 'workflow', 'candidates', taskId] as const,
  account: (accountId: string) => ['v2', 'workflow', 'account', accountId] as const,
  windows: ['v2', 'workflow', 'windows'] as const,
  measures: (start: string, end: string, asOf: string) =>
    ['v2', 'workflow', 'measures', start, end, asOf] as const,
  facts: (page: number) => ['v2', 'workflow', 'facts', page] as const,
  trials: ['v2', 'workflow', 'trials'] as const,
  trial: (trialId: string) => ['v2', 'workflow', 'trial', trialId] as const,
  eligible: (trialId: string, version: number, day?: string) =>
    ['v2', 'workflow', 'eligible', trialId, version, ...(day ? [day] : [])] as const,
  analysis: (trialId: string, version: number, asOf: string) =>
    ['v2', 'workflow', 'analysis', trialId, version, asOf] as const,
  links: ['v2', 'workflow', 'links'] as const,
  notKnown: (trialId: string, version: number) =>
    ['v2', 'workflow', 'not-known', trialId, version] as const,
  smallest: (plan: PlanQuery | null) => ['v2', 'workflow', 'smallest', plan] as const,
};

// --- reads ---------------------------------------------------------------------------------

const STATUS = {
  queryKey: workflowKeys.status,
  queryFn: ({ signal }: { signal: AbortSignal }) => request<WorkflowStatus>(P.status, { signal }),
};

export function useWorkflowStatus(): UseQueryResult<WorkflowStatus> {
  return useQuery(STATUS);
}

/** Reads the status once more, and once only: a person asked, and can ask again. */
export function useReadStatusAgain(): () => Promise<unknown> {
  const client = useQueryClient();
  return () => client.query({ ...STATUS, retry: false }).catch(() => null);
}

export function useTasks(query: TaskQuery, enabled = true): UseQueryResult<TaskPage> {
  return useQuery({
    enabled,
    queryKey: workflowKeys.tasks(query),
    queryFn: ({ signal }) => request<TaskPage>(P.tasks, { query, signal }),
    placeholderData: keepPreviousData,
  });
}

export function useTaskCounts(enabled = true): UseQueryResult<TaskCounts> {
  return useQuery({
    enabled,
    queryKey: workflowKeys.counts,
    queryFn: ({ signal }) => request<TaskCounts>(P.counts, { signal }),
  });
}

/** A period, both days included. */
interface Days {
  first: string;
  last: string;
}

/**
 * The calls recorded in 7 days, a page at a time; ``null`` is the 7 days that end on the
 * workspace's date, which the API knows. ``current`` says which of the two an answer is, also
 * while it still stands for the next one.
 */
export function useWeek(
  days: Days | null,
  page: number,
): UseQueryResult<PeriodEventPage & { current: boolean }> {
  return useQuery({
    queryKey: workflowKeys.week(days, page),
    queryFn: async ({ signal }) => {
      const query = {
        calls_only: true,
        page,
        ...(days && { first_day: days.first, last_day: days.last }),
      };
      const found = await request<PeriodEventPage>(P.events, { query, signal });
      return { ...found, current: days === null };
    },
    placeholderData: keepPreviousData,
  });
}

export function useTask(taskId: string | null): UseQueryResult<TaskDetail> {
  return useQuery({
    queryKey: workflowKeys.task(taskId ?? ''),
    queryFn:
      taskId === null
        ? skipToken
        : ({ signal }) => request<TaskDetail>(`${P.tasks}/${id(taskId)}`, { signal }),
  });
}

export function useTaskEvents(taskId: string | null): UseQueryResult<TaskEventPage> {
  return useQuery({
    queryKey: workflowKeys.events(taskId ?? ''),
    queryFn:
      taskId === null
        ? skipToken
        : ({ signal }) =>
            request<TaskEventPage>(`${P.tasks}/${id(taskId)}/events`, {
              query: { page_size: 100 },
              signal,
            }),
  });
}

export function useLinkCandidates(taskId: string | null): UseQueryResult<LinkCandidates> {
  return useQuery({
    queryKey: workflowKeys.candidates(taskId ?? ''),
    queryFn:
      taskId === null
        ? skipToken
        : ({ signal }) =>
            request<LinkCandidates>(`${P.tasks}/${id(taskId)}/outcome-candidates`, { signal }),
  });
}

export function useAccountPlaybooks(accountId: string | null): UseQueryResult<AccountPlaybooks> {
  return useQuery({
    queryKey: workflowKeys.account(accountId ?? ''),
    queryFn:
      accountId === null
        ? skipToken
        : ({ signal }) =>
            request<AccountPlaybooks>(`${P.accounts}/${id(accountId)}/playbooks`, { signal }),
    retry: retryBusy,
  });
}

export function useFactWindows(): UseQueryResult<FactWindows> {
  return useQuery({
    queryKey: workflowKeys.windows,
    queryFn: ({ signal }) => request<FactWindows>(P.windows, { signal }),
  });
}

/**
 * A measurement date after the workflow's date means the page holds an old date (the
 * file was reset elsewhere, say): the date is read again, and the page asks with it.
 */
function onLaterDate(client: ReturnType<typeof useQueryClient>): (error: unknown) => never {
  return (error) => {
    if (error instanceof ApiError && error.code === 'as_of_after_today') {
      void client.invalidateQueries({ queryKey: workflowKeys.status });
    }
    throw error;
  };
}

export function useRetentionMeasures(
  window: { start: string; end: string } | null,
  asOf: string | null,
): UseQueryResult<RetentionMeasures> {
  const client = useQueryClient();
  return useQuery({
    queryKey: workflowKeys.measures(window?.start ?? '', window?.end ?? '', asOf ?? ''),
    queryFn:
      window === null || asOf === null
        ? skipToken
        : ({ signal }) =>
            request<RetentionMeasures>(P.measures, {
              query: { window_start: window.start, window_end: window.end, as_of: asOf },
              signal,
            }).catch(onLaterDate(client)),
  });
}

export function useFacts(page: number): UseQueryResult<FactPage> {
  return useQuery({
    queryKey: workflowKeys.facts(page),
    queryFn: ({ signal }) => request<FactPage>(P.facts, { query: { page, page_size: 10 }, signal }),
    placeholderData: keepPreviousData,
  });
}

export function useTrials(): UseQueryResult<TrialOverview> {
  return useQuery({
    queryKey: workflowKeys.trials,
    queryFn: ({ signal }) => request<TrialOverview>(P.trials, { signal }),
  });
}

/** Every version of one experiment, oldest first: each readable, only the newest enrolls. */
export function useTrial(trialId: string | null): UseQueryResult<TrialDetail> {
  return useQuery({
    queryKey: workflowKeys.trial(trialId ?? ''),
    queryFn:
      trialId === null
        ? skipToken
        : ({ signal }) => request<TrialDetail>(`${P.trials}/${id(trialId)}`, { signal }),
  });
}

/**
 * Who a version may enroll. The API reads it on the workflow's date; a page that keeps what it
 * shows until a new day is answered gives that ``day``, so an earlier answer is never the new one's.
 */
export function useEligible(
  trialId: string | null,
  version: number,
  day?: string,
): UseQueryResult<EligiblePage> {
  return useQuery({
    queryKey: workflowKeys.eligible(trialId ?? '', version, day),
    queryFn:
      trialId === null
        ? skipToken
        : ({ signal }) =>
            request<EligiblePage>(
              `${P.trials}/${id(trialId)}/versions/${String(version)}/eligible-accounts`,
              { query: { page_size: 100 }, signal },
            ),
  });
}

export function useTrialAnalysis(
  trialId: string | null,
  version: number,
  asOf: string | null,
): UseQueryResult<TrialAnalysis> {
  const client = useQueryClient();
  return useQuery({
    queryKey: workflowKeys.analysis(trialId ?? '', version, asOf ?? ''),
    queryFn:
      trialId === null || asOf === null
        ? skipToken
        : ({ signal }) =>
            request<TrialAnalysis>(
              `${P.trials}/${id(trialId)}/versions/${String(version)}/analysis`,
              { query: { as_of: asOf }, signal },
            ).catch(onLaterDate(client)),
    retry: retryBusy,
  });
}

export function useAssociations(): UseQueryResult<AssociationList> {
  return useQuery({
    queryKey: workflowKeys.links,
    queryFn: ({ signal }) => request<AssociationList>(P.links, { signal }),
  });
}

/** How many of the accounts without a known outcome are shown at once: the first ones. */
export const NOT_KNOWN_SHOWN = 6;

/** A version's accounts whose outcome is due and not known: the API does not say their arm. */
export function useNotKnown(
  trialId: string,
  version: number,
  enabled: boolean,
): UseQueryResult<NotKnownPage> {
  return useQuery({
    enabled,
    queryKey: workflowKeys.notKnown(trialId, version),
    queryFn: ({ signal }) =>
      request<NotKnownPage>(
        `${P.trials}/${id(trialId)}/versions/${String(version)}/accounts-without-outcome`,
        { query: { page_size: NOT_KNOWN_SHOWN }, signal },
      ),
  });
}

/** How small a difference a design can show; ``null`` while the design is not complete. */
export function useSmallestDifference(plan: PlanQuery | null): UseQueryResult<SmallestDifference> {
  return useQuery({
    queryKey: workflowKeys.smallest(plan),
    queryFn:
      plan === null
        ? skipToken
        : ({ signal }) => request<SmallestDifference>(P.smallest, { query: { ...plan }, signal }),
    placeholderData: keepPreviousData,
  });
}

// --- changes: each refreshes every workflow read, since one change moves several ------------

function useChange<A, R>(send: (args: A) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSettled: () => client.invalidateQueries({ queryKey: workflowKeys.all }),
  });
}

export function useAdvanceClock() {
  return useChange((days: number) =>
    request<DemoClock>(P.clock, { method: 'POST', json: { days } }),
  );
}

/**
 * Skip ahead ``days`` from the day the page shows. That day goes with the request, so the same
 * step asked for twice, or again after its answer was lost, moves the date once.
 */
export function useSkipAhead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (step: Schemas['AdvanceClockRequest'] & { from_day: string }) =>
      request<DemoClock>(P.clock, { method: 'POST', json: step }),
    // Who may be enrolled is kept for one day (useEligible) and asked at one address: the day
    // before's, read once more, would only be in the way of the new day's.
    onSettled: () =>
      client.invalidateQueries({
        queryKey: workflowKeys.all,
        predicate: ({ queryKey }) => queryKey[2] !== 'eligible',
      }),
  });
}

export interface ProposeArgs {
  account_id: string;
  playbook_id: PlaybookId;
  assignee_id?: string | null;
  due_date?: string | null;
}

export function usePropose() {
  return useChange((body: ProposeArgs) =>
    request<TaskDetail>(P.tasks, { method: 'POST', json: body }),
  );
}

export function useAssign() {
  return useChange(({ taskId, assignee }: { taskId: string; assignee: string | null }) =>
    request<TaskDetail>(`${P.tasks}/${id(taskId)}/assignee`, {
      method: 'POST',
      json: { assignee_id: assignee },
    }),
  );
}

interface MoveArgs {
  taskId: string;
  to: TaskTarget;
  reason?: string | undefined;
}

function move({ taskId, to, reason }: MoveArgs): Promise<TaskDetail> {
  return request<TaskDetail>(`${P.tasks}/${id(taskId)}/transitions`, {
    method: 'POST',
    json: reason === undefined ? { to_status: to } : { to_status: to, reason },
  });
}

export function useMove() {
  return useChange(move);
}

/**
 * A change made on the task's own page, beside words a person has typed. Its answer is the
 * task itself, so the page has it even when the reads after it fail; and without a network it
 * fails at once, to be sent again by the person, instead of waiting unseen for the network.
 */
function useTaskChange<A>(send: (args: A) => Promise<TaskDetail>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    networkMode: 'always',
    onSuccess: (detail) => client.setQueryData(workflowKeys.task(detail.task.task_id), detail),
    // Not waited for: what the person is told does not hang on the reads that follow.
    onSettled: () => void client.invalidateQueries({ queryKey: workflowKeys.all }),
  });
}

export function useTaskMove() {
  return useTaskChange(move);
}

/** What a saved call left: the task, and why its next call was not planned, if it was not. */
export interface Recorded {
  detail: TaskDetail;
  refused?: unknown;
}

const planNext = (taskId: string, next: NextCallPlan) =>
  request<TaskDetail>(`${P.tasks}/${id(taskId)}/next-call`, { method: 'POST', json: next });

/** The talk with the next call the API just planned after it, as its own next read names it. */
function followed(talk: TaskDetail, { task }: TaskDetail): TaskDetail {
  const { task_id, status, due_date: on, assignee_id } = task;
  return on === null ? talk : { ...talk, followed_by: { task_id, status, on, assignee_id } };
}

/**
 * Write down a call and, after a talk, plan the next one: one act of the person, so the page
 * reads again once, after both, and the next call is planned also when they have left the page.
 * A talk that was saved stays saved when its next call is refused.
 */
export function useRecordCall() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      taskId,
      call,
      next,
    }: {
      taskId: string;
      call: CallAnswer;
      next: NextCallPlan | null;
    }): Promise<Recorded> => {
      const path = `${P.tasks}/${id(taskId)}/calls`;
      const detail = await request<TaskDetail>(path, { method: 'POST', json: call });
      if (next === null) return { detail };
      try {
        return { detail: followed(detail, await planNext(taskId, next)) };
      } catch (refused) {
        return { detail, refused };
      }
    },
    networkMode: 'always',
    onSuccess: ({ detail }) => client.setQueryData(workflowKeys.task(detail.task.task_id), detail),
    onSettled: () => void client.invalidateQueries({ queryKey: workflowKeys.all }),
  });
}

/** The next call of a talk that is already saved: a new task, which the talk then names. */
export function usePlanNextCall() {
  const client = useQueryClient();
  return useTaskChange(async ({ talk, next }: { talk: TaskDetail; next: NextCallPlan }) => {
    const planned = await planNext(talk.task.task_id, next);
    client.setQueryData(workflowKeys.task(talk.task.task_id), followed(talk, planned));
    return planned;
  });
}

export function useLink() {
  return useChange(({ taskId, factId }: { taskId: string; factId: string }) =>
    request<Association>(P.links, {
      method: 'POST',
      json: { task_id: taskId, outcome_id: factId },
    }),
  );
}

export function useRecordFacts() {
  return useChange((facts: FactSubmission[]) =>
    request<Schemas['OutcomeImportResult']>(P.facts, {
      method: 'POST',
      json: { outcomes: facts },
    }),
  );
}

/**
 * Says what is right about a recorded outcome. As with an unknown one, without a network it
 * fails at once, to be sent again under the same ``request_id``, which the API writes once.
 */
export function useCorrectFact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ factId, body }: { factId: string; body: CorrectionAsked }) =>
      request<FactRow>(`${P.facts}/${id(factId)}/corrections`, { method: 'POST', json: body }),
    networkMode: 'always',
    onSettled: () => client.invalidateQueries({ queryKey: workflowKeys.all }),
  });
}

export function useCreateTrial() {
  return useChange((design: TrialDesign) =>
    request<TrialDetail>(P.trials, { method: 'POST', json: design }),
  );
}

/** A changed design, declared as the experiment's next version; the earlier ones stay as they are. */
/** The next version of ``baseVersion``: refused (409) if a newer one was declared meanwhile. */
export function useReviseTrial() {
  return useChange(
    ({
      trialId,
      baseVersion,
      design,
    }: {
      trialId: string;
      baseVersion: number;
      design: TrialDesign;
    }) =>
      request<TrialDetail>(`${P.trials}/${id(trialId)}/versions`, {
        method: 'POST',
        json: { ...design, base_version: baseVersion },
      }),
  );
}

export function useEnroll() {
  return useChange(
    ({ trialId, version, accounts }: { trialId: string; version: number; accounts: string[] }) =>
      request<Enrollment>(`${P.trials}/${id(trialId)}/versions/${String(version)}/assignments`, {
        method: 'POST',
        json: { account_ids: accounts },
      }),
  );
}

export function useGenerateSynthetic() {
  return useChange(({ trialId, version }: { trialId: string; version: number }) =>
    request<SyntheticResult>(
      `${P.trials}/${id(trialId)}/versions/${String(version)}/synthetic-outcomes`,
      { method: 'POST' },
    ),
  );
}

/**
 * What a person found out about one account of that list. Without a network it fails at once,
 * to be sent again under the same ``request_id``, which the API writes once; the row leaves
 * the list with the answer, before the reads that follow.
 */
export function useRecordNotKnown() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      trialId,
      version,
      body,
    }: {
      trialId: string;
      version: number;
      body: Schemas['RecordNotKnownRequest'];
    }) =>
      request<Schemas['RecordedNotKnown']>(
        `${P.trials}/${id(trialId)}/versions/${String(version)}/accounts-without-outcome`,
        { method: 'POST', json: body },
      ),
    networkMode: 'always',
    onSuccess: (done, { trialId, version }) => {
      client.setQueryData<NotKnownPage>(
        workflowKeys.notKnown(trialId, version),
        (list) =>
          list && {
            ...list,
            total: done.remaining,
            rows: list.rows.filter((row) => row.account_id !== done.account_id),
          },
      );
    },
    onSettled: () => void client.invalidateQueries({ queryKey: workflowKeys.all }),
  });
}
