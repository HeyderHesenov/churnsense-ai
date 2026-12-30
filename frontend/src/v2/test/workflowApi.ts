/**
 * The local workflow API as the component tests see it: responses captured
 * from the real service (``workflow_api``) on a fresh temporary database with
 * the deterministic demo scenario (simulated date 31 October 2026), typed by
 * the V2 schema, and handlers that answer them and record what was sent.
 * Regenerate with ``.venv/bin/python scripts/capture_v2_workflow_fixtures.py``.
 */
import type { JsonBodyType } from 'msw';
import { http, HttpResponse } from 'msw/http';
import type {
  AccountPlaybooks,
  AssociationList,
  EligiblePage,
  FactPage,
  FactWindows,
  LinkCandidates,
  NotKnownPage,
  PeriodEventPage,
  RetentionMeasures,
  SmallestDifference,
  TaskCounts,
  TaskDetail,
  TaskEventPage,
  TaskPage,
  TrialAnalysis,
  TrialDetail,
  TrialOverview,
  WorkflowStatus,
} from '../workflow/api';
import { SUMMARY, summary, v2Answer } from './v2Api';
import captured from './workflow.fixtures.json';

interface Fixtures {
  status: WorkflowStatus;
  counts: TaskCounts;
  tasks: TaskPage;
  week: PeriodEventPage;
  completedDetail: TaskDetail;
  proposedDetail: TaskDetail;
  /** The task a planned next call is answered with. */
  planned?: TaskDetail;
  proposedEvents: TaskEventPage;
  completedEvents: TaskEventPage;
  candidates: LinkCandidates;
  accountPlaybooks: AccountPlaybooks;
  windows: FactWindows;
  measures: RetentionMeasures;
  trials: TrialOverview;
  trialDetail: TrialDetail;
  eligible: EligiblePage;
  analysis: TrialAnalysis;
  facts: FactPage;
  links: AssociationList;
  notKnown: NotKnownPage;
  smallest: SmallestDifference;
}

/** A fresh deep copy each time, so no test changes another's fixture. */
export function fx(): Fixtures {
  return structuredClone(captured) as unknown as Fixtures;
}

export const W = '/api/v2/workflow';

/** A request body the page sent, with the path it went to. */
export interface Sent {
  method: string;
  path: string;
  body: unknown;
}

function json(body: unknown, status = 200) {
  return HttpResponse.json(body as JsonBodyType, { status });
}

/**
 * Every workflow read answered from the fixtures, and every change recorded and
 * answered as the API would (a task move returns the detail it was given).
 */
export function workflowApi(sent: Sent[] = [], data: Fixtures = fx()) {
  const record = async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.text();
    sent.push({ method: request.method, path: url.pathname, body: text ? JSON.parse(text) : null });
  };
  return [
    // The line on the data beside the title of the list and of a task (V2.5, release 1).
    v2Answer('get', SUMMARY, summary()),
    http.get(`${W}/status`, () => json(data.status)),
    http.get(`${W}/tasks/counts`, () => json(data.counts)),
    http.get(`${W}/tasks`, () => json(data.tasks)),
    http.get(`${W}/events`, () => json(data.week)),
    http.get(`${W}/tasks/:id/events`, ({ params }) =>
      json(
        params.id === data.completedDetail.task.task_id
          ? data.completedEvents
          : data.proposedEvents,
      ),
    ),
    http.get(`${W}/tasks/:id/outcome-candidates`, () => json(data.candidates)),
    http.get(`${W}/tasks/:id`, ({ params }) =>
      json(
        params.id === data.completedDetail.task.task_id
          ? data.completedDetail
          : data.proposedDetail,
      ),
    ),
    http.get(`${W}/accounts/:id/playbooks`, () => json(data.accountPlaybooks)),
    http.get(`${W}/outcome-windows`, () => json(data.windows)),
    http.get(`${W}/retention-metrics`, () => json(data.measures)),
    http.get(`${W}/outcomes`, () => json(data.facts)),
    http.get(`${W}/experiments`, () => json(data.trials)),
    http.get(`${W}/experiments/:id`, () => json(data.trialDetail)),
    http.get(`${W}/experiments/:id/versions/:v/eligible-accounts`, () => json(data.eligible)),
    http.get(`${W}/experiments/:id/versions/:v/analysis`, () => json(data.analysis)),
    http.get(`${W}/experiments/:id/versions/:v/accounts-without-outcome`, () =>
      json(data.notKnown),
    ),
    http.get(`${W}/smallest-difference`, () => json(data.smallest)),
    http.get(`${W}/task-outcome-links`, () => json(data.links)),
    http.post(`${W}/tasks`, async ({ request }) => {
      await record(request);
      return json(data.proposedDetail, 201);
    }),
    http.post(`${W}/tasks/:id/transitions`, async ({ request }) => {
      await record(request);
      return json(data.proposedDetail);
    }),
    http.post(`${W}/tasks/:id/calls`, async ({ request }) => {
      await record(request);
      return json(data.proposedDetail);
    }),
    http.post(`${W}/tasks/:id/next-call`, async ({ request }) => {
      await record(request);
      return json(data.planned ?? data.proposedDetail, 201);
    }),
    http.post(`${W}/tasks/:id/assignee`, async ({ request }) => {
      await record(request);
      return json(data.proposedDetail);
    }),
    http.post(`${W}/clock/advance`, async ({ request }) => {
      await record(request);
      return json(data.status.clock);
    }),
    http.post(`${W}/task-outcome-links`, async ({ request }) => {
      await record(request);
      return json(data.links.associations[0] ?? {}, 201);
    }),
    http.post(`${W}/outcomes`, async ({ request }) => {
      await record(request);
      return json({ recorded: [] }, 201);
    }),
    http.post(`${W}/experiments`, async ({ request }) => {
      await record(request);
      return json(
        {
          experiment_id: data.trials.experiments[0]?.definition.experiment_id,
          notes: [],
          versions: [],
        },
        201,
      );
    }),
    http.post(`${W}/experiments/:id/versions`, async ({ request }) => {
      await record(request);
      return json(data.trialDetail, 201);
    }),
    http.post(`${W}/experiments/:id/versions/:v/assignments`, async ({ request }) => {
      await record(request);
      return json({ assignments: [] }, 201);
    }),
    http.post(`${W}/experiments/:id/versions/:v/synthetic-outcomes`, async ({ request }) => {
      await record(request);
      return json({
        recorded: 4,
        left_missing: 1,
        immature: 0,
        already_recorded: 75,
        banner: 'Synthetic demo outcomes — illustrative only, not real customer results.',
      });
    }),
  ];
}

/** A change refused in the API's error shape. */
export function refuseChange(path: string, status: number, error: string, problems: string[] = []) {
  return http.post(`${W}${path}`, () =>
    json({ error, detail: 'Refused by a test.', problems }, status),
  );
}
