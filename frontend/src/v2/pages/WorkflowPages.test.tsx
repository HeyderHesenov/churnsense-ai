/**
 * The local workflow pages - Actions, Measure and an account's tasks - against
 * the workflow API's own responses (``test/workflowApi``): what they show, what
 * they send (only what a person chooses), how a refusal is told, and that each
 * reads in Azerbaijani and Russian.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { useLanguage } from '../../i18n/lang';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { ACCOUNT, accountDetail, v2Answer, workflowOff } from '../test/v2Api';
import { fx, refuseChange, workflowApi, type Sent } from '../test/workflowApi';
import type { TrialVersion } from '../workflow/api';
import { REFUSAL, SYNTHETIC_FACTS_BANNER } from '../workflow/copy';
import { V2_SHARED } from '../messages';
import { WORKFLOW } from '../workflow/messages';
import Workspace from '../Workspace';

function Root() {
  useLanguage();
  return <Workspace />;
}

const data = fx();
const proposed = data.proposedDetail.task;
const completed = data.completedDetail.task;

/** Fields the server derives: no request body may carry one. */
const SERVER_FIELDS = [
  'actor_id',
  'created',
  'created_at',
  'updated_at',
  'recorded_at',
  'evidence',
  'level',
  'mrr',
  'baseline_mrr',
  'arm',
  'source_system',
  'provenance',
  'assigned_at',
];

function expectOnlyChoices(sent: Sent[]) {
  for (const { body } of sent) {
    if (body === null) continue;
    const keys = JSON.stringify(body).match(/"([a-z_]+)":/g) ?? [];
    for (const key of keys) expect(SERVER_FIELDS).not.toContain(key.slice(1, -2));
  }
}

describe('Actions', () => {
  it('lists the tasks with their counts, and a status filter goes to the API', async () => {
    const seen = recordRequests();
    server.use(...workflowApi());
    renderAt(<Root />, '/v2/actions');
    const table = await screen.findByRole('table', { name: 'Retention tasks' });
    expect(within(table).getAllByRole('row')).toHaveLength(1 + data.tasks.rows.length);
    expect(within(table).getByText(proposed.account_id)).toBeInTheDocument();
    expect(screen.getByText('6 tasks in the workflow')).toBeInTheDocument();
    expect(screen.getByText(/Simulated date/)).toHaveTextContent('October 31, 2026');
    expect(screen.getByText(/Acting as/)).toHaveTextContent('Local demo reviewer');
    await userEvent.click(screen.getByRole('button', { name: /^Completed/ }));
    await waitFor(() =>
      expect(
        seen.some(
          (url) =>
            url.pathname === '/api/v2/workflow/tasks' &&
            url.searchParams.getAll('status').join() === 'completed',
        ),
      ).toBe(true),
    );
  });

  it('a proposed task shows its evidence and steps, and only approval moves it forward', async () => {
    const sent: Sent[] = [];
    server.use(...workflowApi(sent));
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    expect(within(card).getByText('Signals behind this task')).toBeInTheDocument();
    expect(within(card).getByRole('list', { name: 'Signals behind this task' })).toHaveTextContent(
      proposed.evidence.trigger_codes[0] ?? '',
    );
    expect(within(card).getByText(/0 days old on the simulated date/)).toBeInTheDocument();
    expect(within(card).getAllByRole('listitem').length).toBeGreaterThan(3);
    expect(within(card).queryByRole('button', { name: 'Start work' })).toBeNull();
    expect(within(card).queryByRole('button', { name: 'Mark completed' })).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      method: 'POST',
      path: `/api/v2/workflow/tasks/${proposed.task_id}/transitions`,
      body: { to_status: 'approved' },
    });
    expect(within(card).getByRole('list', { name: 'Task history' })).toHaveTextContent(
      'Local demo reviewer proposed the task',
    );
  });

  it('dismissing asks for a reason and sends it', async () => {
    const sent: Sent[] = [];
    server.use(...workflowApi(sent));
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    await userEvent.click(within(card).getByRole('button', { name: 'Dismiss' }));
    await userEvent.type(within(card).getByLabelText('Reason (required)'), 'Covered by billing.');
    await userEvent.click(within(card).getByRole('button', { name: 'Confirm: Dismiss' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({ to_status: 'dismissed', reason: 'Covered by billing.' });
    expectOnlyChoices(sent);
  });

  it('a refusal is told in the page’s words, by its code', async () => {
    server.use(
      refuseChange(`/tasks/${proposed.task_id}/transitions`, 422, 'approval_required', [
        'A task must be approved before work starts.',
      ]),
      ...workflowApi(),
    );
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    await userEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    const alert = await within(card).findByRole('alert');
    expect(alert).toHaveTextContent(REFUSAL.approval_required ?? '');
    expect(alert).toHaveTextContent('A task must be approved before work starts.');
  });

  it('a completed task links to a later outcome as an order in time, and says what that is not', async () => {
    const sent: Sent[] = [];
    server.use(...workflowApi(sent));
    renderAt(<Root />, `/v2/actions?task=${completed.task_id}`);
    const card = await screen.findByRole('region', { name: completed.account_id });
    expect(
      within(card).getByText('This task is closed. Its record no longer changes.'),
    ).toBeInTheDocument();
    expect(
      await within(card).findByText(/does not show that the task changed the outcome/),
    ).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Link as an order in time' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const candidate = data.candidates.candidates[0]?.outcome.outcome_id;
    expect(sent[0]?.body).toEqual({ task_id: completed.task_id, outcome_id: candidate });
  });

  it('moving the simulated date sends only the number of days', async () => {
    const sent: Sent[] = [];
    server.use(...workflowApi(sent));
    renderAt(<Root />, '/v2/actions');
    await screen.findByRole('table', { name: 'Retention tasks' });
    await userEvent.click(screen.getByRole('button', { name: 'Move forward' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      method: 'POST',
      path: '/api/v2/workflow/clock/advance',
      body: { days: 7 },
    });
  });

  it('a server without the workflow switch is said plainly', async () => {
    server.use(workflowOff());
    renderAt(<Root />, '/v2/actions');
    expect(await screen.findByText('The workflow is not available.')).toBeInTheDocument();
  });
});

describe('an account’s tasks', () => {
  it('offers the playbooks the API says apply, and a proposal names only the choices', async () => {
    const sent: Sent[] = [];
    const option = data.accountPlaybooks.applicable[0];
    server.use(v2Answer('get', ACCOUNT, accountDetail()), ...workflowApi(sent));
    renderAt(<Root />, '/v2/account?id=DEMO-ACC-000188');
    const card = await screen.findByRole('region', { name: 'Retention tasks' });
    const offered = await within(card).findByRole('list', { name: 'Playbooks that apply' });
    expect(offered).toHaveTextContent(option?.playbook.title ?? '');
    expect(within(card).getByText(/0 days old on the simulated date/)).toBeInTheDocument();
    await userEvent.selectOptions(
      within(card).getByLabelText('Assignee (optional)'),
      data.status.assignees[0]?.member_id ?? '',
    );
    await userEvent.click(within(card).getByRole('button', { name: 'Propose a task' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    // The page's own account: the one in its address.
    expect(sent[0]?.body).toEqual({
      account_id: 'DEMO-ACC-000188',
      playbook_id: option?.playbook.playbook_id,
      assignee_id: data.status.assignees[0]?.member_id,
      due_date: null,
    });
    expectOnlyChoices(sent);
    expect(
      await within(card).findByText(/It waits for a person to approve it\./),
    ).toBeInTheDocument();
  });

  it('is not there when the workflow is off', async () => {
    server.use(v2Answer('get', ACCOUNT, accountDetail()), workflowOff());
    renderAt(<Root />, '/v2/account?id=DEMO-ACC-000188');
    await screen.findByRole('heading', { name: 'Why this level' });
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Retention tasks' })).toBeNull(),
    );
  });
});

describe('Measure', () => {
  it('shows retention per currency, the synthetic banner word for word, and the ITT description', async () => {
    server.use(...workflowApi());
    renderAt(<Root />, '/v2/measure');
    expect((await screen.findAllByText(SYNTHETIC_FACTS_BANNER)).length).toBeGreaterThan(0);
    const table = await screen.findByRole('table', { name: 'Revenue retention by currency' });
    for (const currency of ['EUR', 'GBP', 'USD']) {
      expect(within(table).getByText(currency)).toBeInTheDocument();
    }
    const usd = data.measures.revenue.find((r) => r.currency === 'USD');
    expect(within(table).getAllByText(`${usd?.grr.percent ?? ''}%`).length).toBeGreaterThan(0);
    expect(screen.getByText(`${data.measures.logo_retention.percent ?? ''}%`)).toBeInTheDocument();
    const arms = await screen.findByRole('table', { name: 'Assigned accounts by arm' });
    expect(arms).toHaveTextContent(/No outcome is imputed, so there is no ITT rate/);
    expect(screen.getByText('Descriptive only.')).toBeInTheDocument();
    const page = screen.getByRole('main').textContent;
    expect(page).not.toMatch(/\b(winner|significant|proven|caused|lift)\b/i);
  });

  it('enrolls the eligible accounts the API listed, and asks for synthetic outcomes with no body', async () => {
    const sent: Sent[] = [];
    const open = fx();
    for (const version of [open.trials.experiments[0], open.trialDetail.versions[0]]) {
      if (!version) continue;
      version.definition.enrollment_start = open.status.clock.today;
      version.definition.enrollment_end = open.status.clock.today;
    }
    server.use(...workflowApi(sent, open));
    renderAt(<Root />, '/v2/measure');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Enroll the next eligible accounts' }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({ account_ids: open.eligible.rows.map((r) => r.account_id) });
    await userEvent.click(screen.getByRole('button', { name: 'Generate synthetic outcomes' }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.body).toBeNull();
    expect(await screen.findByText(/4 recorded, 1 left missing on purpose/)).toBeInTheDocument();
    expectOnlyChoices(sent);
  });

  it('records an outcome by hand with no source, recorder or time in the request', async () => {
    const sent: Sent[] = [];
    server.use(...workflowApi(sent));
    renderAt(<Root />, '/v2/measure');
    const card = await screen.findByRole('region', { name: 'Record an outcome' });
    await userEvent.type(within(card).getByLabelText('Account ID'), 'DEMO-ACC-000001');
    await userEvent.type(within(card).getByLabelText('Starting MRR'), '100.00');
    await userEvent.type(within(card).getByLabelText('Ending MRR'), '90.00');
    await userEvent.click(within(card).getByRole('button', { name: 'Record the outcome' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const body = sent[0]?.body as { outcomes: Record<string, unknown>[] };
    expect(Object.keys(body.outcomes[0] ?? {}).sort()).toEqual([
      'account_id',
      'currency',
      'ending_mrr',
      'observed_on',
      'starting_mrr',
      'status',
      'window_end',
      'window_start',
    ]);
    expectOnlyChoices(sent);
  });
});

describe('every refusal in the reader’s language', () => {
  it('has Azerbaijani and Russian words for each code the workflow API sends', () => {
    const untranslated = Object.entries(REFUSAL).filter(([, english]) => {
      // The workflow's words, then the V2 words its ``t`` reads next (the local preview's
      // own file refusals are there, with the rest of the profile's sentences).
      const words = WORKFLOW[english] ?? V2_SHARED[english];
      return words?.length !== 2 || words.some((w) => w.trim() === '' || w === english);
    });
    expect(untranslated).toEqual([]);
  });
});

describe('in Azerbaijani and Russian', () => {
  /** Codes, identifiers, units and names kept as the API sent them. */
  const KEPT = [
    /^DEMO$/,
    /^ACC$/,
    'MRR',
    'ITT',
    'GRR',
    'NRR',
    'EUR',
    'GBP',
    'USD',
    'CSM',
    'SQLite',
    'API',
    'ID',
    'Synthetic',
    'min',
  ];

  function shown(): string {
    const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
    for (const kept of main.querySelectorAll('[lang="en"], [translate="no"]')) kept.remove();
    const texts: string[] = [];
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
    return texts.join(' ');
  }

  it.each(['az', 'ru'] as const)('Actions reads in %s, with a task open', async (lang) => {
    server.use(...workflowApi());
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    await screen.findByRole('region', { name: proposed.account_id });
    await screen.findByRole('list', { name: 'Task history' });
    useLanguageInTest(lang);
    expectNothingUntranslated();
    if (lang === 'ru') expect(englishWordsIn(shown(), KEPT)).toEqual([]);
  });

  it.each(['az', 'ru'] as const)('Measure reads in %s', async (lang) => {
    server.use(...workflowApi());
    renderAt(<Root />, '/v2/measure');
    await screen.findByRole('table', { name: 'Assigned accounts by arm' });
    await screen.findByRole('table', { name: 'Recorded outcomes' });
    useLanguageInTest(lang);
    expectNothingUntranslated();
    expect(
      screen.getAllByText(
        lang === 'az'
          ? 'Sintetik demo nəticələri — yalnız nümunə üçündür, real müştəri nəticələri deyil.'
          : 'Синтетические демо-исходы — только для иллюстрации, не реальные результаты клиентов.',
      ).length,
    ).toBeGreaterThan(0);
    if (lang === 'ru') expect(englishWordsIn(shown(), KEPT)).toEqual([]);
  });
});

/** The fixtures 31 days after the snapshot: its evidence is stale on the simulated date. */
function monthLater() {
  const later = fx();
  later.status.clock.today = '2026-12-01';
  later.status.clock.now = '2026-12-01T09:00:00Z';
  later.accountPlaybooks.evidence = {
    ...later.accountPlaybooks.evidence,
    age_days: 31,
    stale: true,
  };
  return later;
}

describe('focus after a move, and the age of the evidence', () => {
  it('a keyboard approval is announced, focus lands on the announcement, and Tab goes on', async () => {
    server.use(...workflowApi());
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    const approve = within(card).getByRole('button', { name: 'Approve' });
    for (let i = 0; i < 80 && document.activeElement !== approve; i += 1) await userEvent.tab();
    expect(approve).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const said = await within(card).findByText('Moved to Approved.');
    expect(said).toHaveAttribute('role', 'status');
    await waitFor(() => expect(said).toHaveFocus());
    await userEvent.tab();
    expect(document.activeElement).not.toBe(document.body);
    expect(card).toContainElement(document.activeElement as HTMLElement);
  });

  it('a background refresh never takes focus', async () => {
    server.use(...workflowApi());
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    const close = within(card).getByRole('button', { name: 'Close' });
    close.focus();
    await userEvent.click(screen.getByRole('button', { name: 'Move forward' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move forward' })).toBeEnabled());
    expect(within(card).queryByText(/^Moved to/)).toBeNull();
  });

  it('evidence older than the API’s limit is marked stale on an open task', async () => {
    server.use(...workflowApi([], monthLater()));
    renderAt(<Root />, `/v2/actions?task=${proposed.task_id}`);
    const card = await screen.findByRole('region', { name: proposed.account_id });
    expect(within(card).getByText('31 days old: stale')).toBeInTheDocument();
    expect(
      within(card).getByText(/Evidence from the rules as of Oct 31, 2026/),
    ).toBeInTheDocument();
  });

  it('an account on stale evidence keeps its playbooks readable and proposes nothing', async () => {
    server.use(v2Answer('get', ACCOUNT, accountDetail()), ...workflowApi([], monthLater()));
    renderAt(<Root />, '/v2/account?id=DEMO-ACC-000188');
    const card = await screen.findByRole('region', { name: 'Retention tasks' });
    expect(await within(card).findByText('Stale evidence.')).toBeInTheDocument();
    expect(within(card).getByRole('list', { name: 'Playbooks that apply' })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Propose a task' })).toBeNull();
    expect(
      within(card).getByText(
        'No task is proposed on stale evidence. Newer evidence is needed first.',
      ),
    ).toBeInTheDocument();
  });

  it('a busy local file is told as a moment to wait', async () => {
    server.use(refuseChange('/clock/advance', 503, 'workflow_storage_busy'), ...workflowApi());
    renderAt(<Root />, '/v2/actions');
    await screen.findByRole('table', { name: 'Retention tasks' });
    await userEvent.click(screen.getByRole('button', { name: 'Move forward' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(REFUSAL.workflow_storage_busy ?? '');
  });
});

describe('a page holding an old date', () => {
  it('reads the date again when the API says the measurement date is after it', async () => {
    const data = fx();
    const today = data.status.clock.today;
    const later = structuredClone(data.status);
    later.clock.today = '2026-11-07'; // what the page saw before the file was reset elsewhere
    let statusReads = 0;
    const seen = recordRequests();
    server.use(
      http.get('/api/v2/workflow/status', () => {
        statusReads += 1;
        return HttpResponse.json(statusReads === 1 ? later : data.status);
      }),
      http.get('/api/v2/workflow/retention-metrics', ({ request }) => {
        const asOf = new URL(request.url).searchParams.get('as_of') ?? '';
        return asOf > today
          ? HttpResponse.json(
              { error: 'as_of_after_today', detail: 'Refused by a test.', problems: [] },
              { status: 422 },
            )
          : HttpResponse.json(data.measures);
      }),
      ...workflowApi([], data),
    );
    renderAt(<Root />, '/v2/measure');
    await waitFor(() => {
      expect(statusReads).toBeGreaterThanOrEqual(2);
    });
    await waitFor(() => {
      expect(
        seen.some(
          (u) => u.pathname.endsWith('/retention-metrics') && u.searchParams.get('as_of') === today,
        ),
      ).toBe(true);
    });
  });
});

/** The pilot as two versions: the first, kept as declared, and a newer one that enrolls. */
function twoVersions() {
  const both = fx();
  const first = both.trialDetail.versions[0] as TrialVersion;
  const second = structuredClone(first);
  second.definition.version = 2;
  second.definition.name = 'Renewal check-in pilot, revised (synthetic)';
  second.definition.enrollment_start = both.status.clock.today;
  second.definition.enrollment_end = both.status.clock.today;
  second.definition.outcome_window_days = 14;
  second.assigned = 6;
  second.control = 3;
  second.treatment = 3;
  both.trialDetail.versions = [first, second];
  both.trials.experiments = [second];
  return both;
}

describe('experiment versions', () => {
  it('shows the newest version as the one that enrolls, and a historical one read only', async () => {
    const seen = recordRequests();
    const both = twoVersions();
    server.use(...workflowApi([], both));
    renderAt(<Root />, '/v2/measure');
    const choose = await screen.findByLabelText('Version');
    expect(
      within(choose)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Version 1 · superseded', 'Version 2 · enrolls']);
    expect(screen.getByText('Newest version: the one that enrolls')).toBeInTheDocument();
    expect(screen.getByText('6 · control 3, treatment 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enroll the next eligible accounts' })).toBeEnabled();
    await waitFor(() =>
      expect(seen.some((url) => url.pathname.endsWith('/versions/2/analysis'))).toBe(true),
    );
    await userEvent.selectOptions(choose, '1');
    expect(await screen.findByText('Superseded: read only')).toBeInTheDocument();
    expect(screen.getByText('80 · control 38, treatment 42')).toBeInTheDocument();
    expect(screen.getByText('30 days after assignment')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enroll the next eligible accounts' })).toBeNull();
    expect(screen.getByText(/Only the newest version enrolls accounts/)).toBeInTheDocument();
    await waitFor(() =>
      expect(seen.some((url) => url.pathname.endsWith('/versions/1/analysis'))).toBe(true),
    );
    expect(
      await screen.findByText('Version 1: intention-to-treat description as of Oct 31, 2026'),
    ).toBeInTheDocument();
    expect(window.location.search).toContain('version=1');
  });

  it('revising sends the changed design as the next version, naming no arm assignment', async () => {
    const sent: Sent[] = [];
    const data2 = fx();
    for (const version of [data2.trials.experiments[0], data2.trialDetail.versions[0]]) {
      if (!version) continue;
      version.definition.enrollment_start = data2.status.clock.today;
      version.definition.enrollment_end = data2.status.clock.today;
    }
    server.use(...workflowApi(sent, data2));
    renderAt(<Root />, '/v2/measure');
    await userEvent.click(await screen.findByText('Revise as version 2'));
    const form = screen.getByRole('button', { name: 'Declare version 2' }).closest('form');
    if (!form) throw new Error('no form');
    const days = within(form).getByLabelText('Outcome window, days');
    await userEvent.clear(days);
    await userEvent.type(days, '14');
    await userEvent.click(within(form).getByRole('button', { name: 'Declare version 2' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const pilot = data2.trialDetail.versions[0]?.definition;
    expect(sent[0]?.path).toBe(
      `/api/v2/workflow/experiments/${pilot?.experiment_id ?? ''}/versions`,
    );
    const body = sent[0]?.body as Record<string, unknown>;
    expect(body.name).toBe(pilot?.name);
    expect(body.outcome_window_days).toBe(14);
    expect(body.base_version).toBe(pilot?.version); // the version the reviewer read
    expect(body).not.toHaveProperty('version');
    expect(body).not.toHaveProperty('experiment_id');
  });

  it('eligibility shows the snapshot’s date and age, who is left out, and stale evidence', async () => {
    const stale = fx();
    for (const version of [stale.trials.experiments[0], stale.trialDetail.versions[0]]) {
      if (!version) continue;
      version.definition.enrollment_start = stale.status.clock.today;
      version.definition.enrollment_end = stale.status.clock.today;
    }
    stale.eligible = {
      ...stale.eligible,
      total: 0,
      pages: 0,
      rows: [],
      excluded: {
        not_paying: 105,
        already_in_this_version: 0,
        overlapping_assignment: 4,
        stale_assessment: 321,
      },
    };
    server.use(...workflowApi([], stale));
    renderAt(<Root />, '/v2/measure');
    expect(await screen.findByText(/0 eligible accounts not yet enrolled/)).toBeInTheDocument();
    expect(
      screen.getByText(
        'Not offered: 105 not paying, 0 already in this version, 4 in an experiment whose outcome window overlaps, 321 on stale evidence.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Stale evidence.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Enroll the next eligible accounts' }),
    ).toBeDisabled();
  });

  it('eligible accounts carry their baseline snapshot’s date and age', async () => {
    const open = fx();
    for (const version of [open.trials.experiments[0], open.trialDetail.versions[0]]) {
      if (!version) continue;
      version.definition.enrollment_start = open.status.clock.today;
      version.definition.enrollment_end = open.status.clock.today;
    }
    server.use(...workflowApi([], open));
    renderAt(<Root />, '/v2/measure');
    expect(
      await screen.findByText(
        /Baseline snapshot of Oct 31, 2026: 0 days old on the simulated date \(the limit is 30\)/,
      ),
    ).toBeInTheDocument();
  });
});

/**
 * An analysis that needs every sentence the page builds: immature, missing and unknown
 * accounts, an arm with no matured assignment, no observed outcome in one arm, records
 * no assignment uses, and a measure with no value yet.
 */
function everyLimitation() {
  const all = fx();
  const a = all.analysis;
  a.control.immature = 2;
  a.control.itt_retention_rate = {
    ...a.control.itt_retention_rate,
    percent: null,
    unavailable: 'no_matured_assignments',
    unavailable_reason: 'No assignment in this arm has a matured outcome window as of as_of.',
  };
  a.treatment.observed_outcome_diagnostic.observed = 0;
  a.observed_outcome_difference = {
    ...a.observed_outcome_difference,
    treatment_minus_control_pp: null,
    unavailable_reason:
      'The observed-outcome diagnostic needs an observed outcome in both arms; treatment has none.',
  };
  a.outcomes_not_used = 3;
  a.treatment.matured = 12;
  a.limitations = [
    ...a.limitations,
    {
      code: 'small_arm',
      message:
        'Arms with fewer than 30 matured accounts (12 treatment): each account moves the rate by several points.',
    },
    {
      code: 'immature_assignments',
      message:
        'Assigned accounts (2 control) have an outcome window that ends after as_of, so they are not yet in the matured population.',
    },
    { code: 'outcomes_not_used', message: '3 outcome record(s) match no assignment.' },
  ];
  all.measures.logo_retention = {
    ...all.measures.logo_retention,
    percent: null,
    unavailable_reason:
      'The window ends on 2026-11-30, after as_of (2026-10-31): its outcomes are not mature.',
  };
  all.windows.windows = all.windows.windows.map((w) => ({ ...w, window_end: '2026-11-30' }));
  return all;
}

describe('Measure in Azerbaijani and Russian: every dynamic sentence', () => {
  it('in English, the page builds the sentences from the codes and counts', async () => {
    server.use(...workflowApi([], everyLimitation()));
    renderAt(<Root />, '/v2/measure');
    const limits = await screen.findByRole('list', { name: 'Limitations' });
    expect(limits).toHaveTextContent(
      'Not yet in the matured population, as their outcome window ends after the measurement date: control: 2.',
    );
    expect(limits).toHaveTextContent(
      'Assigned accounts with no outcome recorded and observed by the measurement date: control: 2.',
    );
    expect(limits).toHaveTextContent(
      'Assigned accounts with an outcome recorded as unknown: treatment: 3.',
    );
    expect(limits).toHaveTextContent(
      'The comparison needs a complete-data ITT retention rate in both arms. Not available for: control and treatment.',
    );
    expect(limits).toHaveTextContent(/not in this analysis: 3\./);
    // Only the arm under 30 matured accounts is named, with its own count.
    expect(limits).toHaveTextContent(
      'Arms with fewer than 30 matured accounts: treatment: 12. Each account moves the rate by several points.',
    );
    expect(screen.getByText('No assignment in this arm has matured yet.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The diagnostic needs an observed outcome in both arms. None for: treatment.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/after the workflow’s date: its outcomes are not mature yet/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('main').textContent).not.toMatch(/as_of/);
  });

  /** English words that never belong on an Azerbaijani page (its own words are Latin too). */
  const ENGLISH =
    /\b(the|and|of|outcome|outcomes|missing|unknown|matured|window|accounts?|control|treatment|retention|evidence|version|days?)\b/gi;

  it.each(['az', 'ru'] as const)('%s: nothing is left in English, marked or not', async (lang) => {
    server.use(...workflowApi([], everyLimitation()));
    renderAt(<Root />, '/v2/measure');
    await screen.findByRole('list', { name: 'Limitations' });
    await screen.findByRole('table', { name: 'Recorded outcomes' });
    useLanguageInTest(lang);
    expectNothingUntranslated();
    const main = screen.getByRole('main');
    // Nothing falls back to the API's English: no sentence is shown marked as English.
    expect([...main.querySelectorAll('[lang="en"]')].map((e) => e.textContent)).toEqual([]);
    const clone = main.cloneNode(true) as HTMLElement;
    for (const kept of clone.querySelectorAll('[translate="no"]')) kept.remove();
    const parts: string[] = [];
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) parts.push(walker.currentNode.textContent ?? '');
    const text = parts.join(' ');
    expect(text).not.toMatch(/as_of/);
    if (lang === 'az') expect(text.match(ENGLISH) ?? []).toEqual([]);
    else
      expect(
        englishWordsIn(text, [
          /^DEMO$/,
          /^ACC$/,
          'MRR',
          'ITT',
          'GRR',
          'NRR',
          'EUR',
          'GBP',
          'USD',
          'CSM',
          'SQLite',
          'API',
          'ID',
          'Synthetic',
          'min',
        ]),
      ).toEqual([]);
  });

  it.each(['az', 'ru'] as const)(
    '%s: a historical version reads in the language too',
    async (lang) => {
      server.use(...workflowApi([], twoVersions()));
      renderAt(<Root />, '/v2/measure?version=1');
      await screen.findByText('Superseded: read only');
      useLanguageInTest(lang);
      expectNothingUntranslated();
      expect(
        screen.getByText(
          lang === 'az' ? 'Əvəz olunub: yalnız oxumaq üçün' : 'Заменена: только для чтения',
        ),
      ).toBeInTheDocument();
    },
  );
});

describe('a workspace whose evidence has expired', () => {
  /** A file migrated from version 1 on 5 December: 35 days after the snapshot. */
  function expired(origin: 'scenario' | 'migrated_from_v1') {
    const all = fx();
    all.status.clock.today = '2026-12-05';
    all.status.clock_origin = origin;
    all.status.evidence = { ...all.status.evidence, age_days: 35, stale: true };
    return all;
  }

  it.each(['/v2/actions', '/v2/measure'])(
    '%s says so once, keeps the records readable and names the reset as the way back',
    async (path) => {
      server.use(...workflowApi([], expired('migrated_from_v1')));
      renderAt(<Root />, path);
      const note = await screen.findByRole('note', {
        name: 'This workspace’s evidence has expired.',
      });
      expect(note).toHaveTextContent(
        'The synthetic snapshot of October 31, 2026 is 35 days old on the simulated date, past the 30-day limit',
      );
      expect(note).toHaveTextContent(
        /first keeps a whole copy of this workspace beside the local file, then erases every record from the file and starts the demo scenario again on October 31, 2026\./,
      );
      expect(note).toHaveTextContent(
        /every task with its audit history, every outcome, experiment version and assignment/,
      );
      expect(within(note).getByText('make v2-preview-backup')).toHaveAttribute('translate', 'no');
      expect(within(note).getByText('make v2-preview-restore')).toHaveAttribute('translate', 'no');
      expect(note).toHaveTextContent(/carried over from an earlier preview version/);
      expect(within(note).getByText('make v2-preview-reset')).toHaveAttribute('translate', 'no');
      expect(screen.getAllByRole('note', { name: /evidence has expired/ })).toHaveLength(1);
    },
  );

  it('a workspace that reached the date by moving forward is not called carried over', async () => {
    server.use(...workflowApi([], expired('scenario')));
    renderAt(<Root />, '/v2/actions');
    const note = await screen.findByRole('note', {
      name: 'This workspace’s evidence has expired.',
    });
    expect(note).not.toHaveTextContent(/carried over/);
  });

  it('fresh evidence shows no such note', async () => {
    server.use(...workflowApi([], fx()));
    renderAt(<Root />, '/v2/actions');
    await screen.findByRole('region', { name: 'Workflow workspace' });
    expect(screen.queryByRole('note', { name: /evidence has expired/ })).toBeNull();
  });

  it.each(['az', 'ru'] as const)('%s: the note reads in the language', async (lang) => {
    server.use(...workflowApi([], expired('migrated_from_v1')));
    renderAt(<Root />, '/v2/actions');
    await screen.findByRole('note', { name: 'This workspace’s evidence has expired.' });
    useLanguageInTest(lang);
    expectNothingUntranslated();
    const note = screen.getByRole('note', {
      name:
        lang === 'az'
          ? 'Bu iş sahəsinin sübutunun müddəti bitib.'
          : 'Срок данных этой рабочей области истёк.',
    });
    expect(note).toHaveTextContent(lang === 'az' ? /35 gün köhnədir/ : /35 дней/);
    expect(note).toHaveTextContent('make v2-preview-reset');
    expect(note).toHaveTextContent('make v2-preview-restore');
  });
});
