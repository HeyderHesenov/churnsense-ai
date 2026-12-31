/**
 * The Task page (V2.5, release 1) against the workflow API's own responses: what it shows
 * and from which field, what it sends, what a closed, a missing and a refused task say, and
 * that with the release closed there is no such page and the card opens above the list.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { JsonBodyType } from 'msw';
import type { Lang } from '../../i18n/lang';
import { englishWordsIn } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { ACCOUNT, accountDetail, v2Answer, v2Refuse } from '../test/v2Api';
import { fx, refuseChange, W, workflowApi, type Sent } from '../test/workflowApi';
import { nameOf } from '../names';
import type { TaskDetail, TaskRow, TaskTarget } from '../workflow/api';

type Data = ReturnType<typeof fx>;
const { task: proposed } = fx().proposedDetail;
const { task: completed } = fx().completedDetail;
const TASK = '/v2/actions/task';
/** Each save of a call has an ID of its own. */
const ID: unknown = expect.stringMatching(/^[0-9a-f-]{36}$/);

/** A task's row in the list, which says more than the task: whose it is, how much, its last call. */
const listed = (task: TaskDetail['task']): TaskRow => ({
  ...task,
  account_name: 'Synthetic Ember Systems #20641',
  mrr: '100.00',
  currency: 'USD',
  agreed: false,
  last_contact: null,
});
const account = () => ({ ...accountDetail(), account_id: proposed.account_id });

async function open(address: string, releases = '1') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../app/App');
  const { setLanguage } = await import('../../i18n/lang');
  const { missingMessages } = await import('../../i18n/translate');
  return {
    ...renderAt(<App />, address),
    speak: (lang: Lang) => act(() => setLanguage(lang)),
    missing: missingMessages,
  };
}

/** The page of the fixtures' proposed task, its data changed by ``change``. */
async function proposal(change: (data: Data) => void = () => undefined) {
  const data = fx();
  change(data);
  const sent: Sent[] = [];
  server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi(sent, data));
  const page = await open(`${TASK}?id=${data.proposedDetail.task.task_id}`);
  await screen.findByRole('list', { name: 'Task history' });
  return { sent, data, ...page };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** A link between the fixtures' completed task and an outcome, as Measure lists it. */
const association = {
  association_id: 'a0000000-0000-4000-8000-000000000001',
  task_id: completed.task_id,
  account_id: completed.account_id,
  playbook: completed.playbook,
  task_completed_on: '2026-10-28',
  outcome_status: 'churned',
  window_start: '2026-10-31',
  window_end: '2026-11-30',
} as unknown as Data['links']['associations'][number];

const step = () =>
  screen.getByRole('region', {
    name: /approval|ready to call|call go|Completed|Why|Zəng necə|Как прошёл/,
  });
const button = (name: string) => within(step()).getByRole('button', { name });

describe('the Task page', () => {
  it('shows the account and the task, each figure as the API gave it', async () => {
    await proposal((data) => {
      data.status.clock.today = '2026-11-03';
      data.proposedDetail.task.due_date = '2026-11-20';
      data.proposedDetail.task.evidence.assessment_as_of_date = '2026-10-31';
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Copper Works #188$/);
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent(`${proposed.account_id} · Mid-Market · Professional services`);
    expect(main).toHaveTextContent('Due Nov 20, 2026');
    expect(main).toHaveTextContent('Synthetic demo data');
    expect(main).toHaveTextContent('Today in this demo: Nov 3, 2026');
    const card = screen.getByRole('region', { name: 'Before the call' });
    expect(card).toHaveTextContent('€2,890.38');
    // Oct 31, 2026 in the fixture: before the workspace's date.
    expect(card).toHaveTextContent('the renewal date has passed');
    expect(within(card).getByRole('list', { name: 'What the rules see' })).toHaveTextContent(
      'Payment past due',
    );
    expect(card).toHaveTextContent('3 days old on the simulated date');
    expect(within(card).getByRole('list', { name: 'What to ask' })).toHaveTextContent(
      'Is something holding up the invoice on your side?',
    );
    expect(within(card).getByRole('link', { name: 'Open the account page' })).toHaveAttribute(
      'href',
      `/v2/account?id=${proposed.account_id}`,
    );
  });

  it('names a rule without a signal only when the rule was applied', async () => {
    const data = account();
    data.assessment.indicators = [];
    data.assessment.rules_not_applied = [{ rule: 'inactivity', reason: 'No date.' }];
    server.use(v2Answer('get', ACCOUNT, data), ...workflowApi());
    await open(`${TASK}?id=${proposed.task_id}`);
    const quiet = await screen.findByRole('list', { name: 'No signal from' });
    expect(
      within(quiet)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Renewal date', 'Fewer sessions', 'Fewer key actions', 'Few seats in use']);
  });

  it.each([
    ['2026-10-31', 'renews today'],
    ['2026-10-30', 'renews tomorrow'],
    ['2026-10-01', 'renews in 30 days'],
  ])('counts the renewal from the workspace’s date, %s: %s', async (today, words) => {
    await proposal((data) => {
      data.status.clock.today = today;
    });
    expect(screen.getByRole('region', { name: 'Before the call' })).toHaveTextContent(words);
  });

  it('says how many days ago an open task was due', async () => {
    await proposal((data) => {
      data.proposedDetail.task.due_date = '2026-10-30';
    });
    expect(screen.getByRole('main')).toHaveTextContent('Was due Oct 30, 2026, 1 day ago');
    expect(screen.queryByText(/The due date was set/)).toBeNull();
  });

  it('marks the demo’s own tasks as examples, and no task a visitor made', async () => {
    const { unmount } = await proposal();
    expect(screen.getByText(/This is an example task/)).toBeInTheDocument();
    unmount();
    await proposal((data) => {
      data.proposedDetail.task.task_id = '767ea225-afe1-45c5-8b89-8784fcc5c675';
    });
    expect(screen.queryByText(/This is an example task/)).toBeNull();
  });

  it('approves with one press, sends only the status, and puts focus on the answer', async () => {
    const { sent, data } = await proposal();
    expect(within(step()).queryByRole('button', { name: 'Start work' })).toBeNull();
    data.proposedDetail.task.status = 'approved';
    data.proposedDetail.next_statuses = ['in_progress', 'cancelled'];
    await userEvent.click(button('Approve'));
    const said = await screen.findByText('Approved.');
    await waitFor(() => expect(said).toHaveFocus());
    expect(said).toHaveAttribute('role', 'status');
    expect(screen.getByRole('heading', { name: 'Approved, ready to call' })).toBeInTheDocument();
    expect(button('Start work')).toBeEnabled();
    expect(sent).toEqual([
      {
        method: 'POST',
        path: `${W}/tasks/${proposed.task_id}/transitions`,
        body: { to_status: 'approved' },
      },
    ]);
  });

  it('the second click of a double one takes no second step', async () => {
    const { sent, data } = await proposal();
    data.proposedDetail.task.status = 'approved';
    data.proposedDetail.next_statuses = ['in_progress', 'cancelled'];
    const approve = button('Approve');
    act(() => {
      approve.click();
      approve.click();
    });
    await screen.findByText('Approved.');
    // The next step stands where the last one did, and the slow second click falls on it.
    fireEvent.click(button('Start work'), { detail: 2 });
    await act(() => Promise.resolve());
    expect(sent.map(({ body }) => body)).toEqual([{ to_status: 'approved' }]);
    fireEvent.click(button('Start work'), { detail: 1 });
    await waitFor(() => expect(sent).toHaveLength(2));
  });

  it.each<[TaskTarget, string, string, string]>([
    ['dismissed', 'Dismiss', 'Why is this task not needed?', 'Dismiss the task'],
    ['cancelled', 'Cancel task', 'Why is the task cancelled?', 'Cancel the task'],
  ])(
    '%s needs a reason, and keeps what was typed until it is sent',
    async (to, ask, title, send) => {
      const { sent } = await proposal();
      await userEvent.click(button(ask));
      expect(screen.getByRole('heading', { name: title })).toHaveFocus();
      await userEvent.click(button(send));
      expect(screen.getByRole('alert')).toHaveTextContent('Write a reason first.');
      const field = screen.getByLabelText('Reason (required)');
      expect(field).toHaveFocus();
      expect(field).toHaveAccessibleDescription('Write a reason first.');
      expect(sent).toEqual([]);
      await userEvent.click(button('Planned by mistake'));
      expect(field).toHaveValue('Planned by mistake');
      expect(button('Planned by mistake')).toHaveAttribute('aria-pressed', 'true');
      await userEvent.type(field, ', twice');
      await userEvent.click(button(send));
      await waitFor(() =>
        expect(sent.map(({ body }) => body)).toEqual([
          { to_status: to, reason: 'Planned by mistake, twice' },
        ]),
      );
    },
  );

  it('keeps the task when the reader thinks again', async () => {
    const { sent } = await proposal();
    await userEvent.click(button('Dismiss'));
    await userEvent.click(button('Keep the task'));
    expect(screen.getByRole('heading', { name: 'Waiting for approval' })).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('waits at the bottom edge of a phone, except while a reason is written', async () => {
    await proposal();
    expect(step()).toHaveAttribute('data-stick', 'yes');
    await userEvent.click(button('Dismiss'));
    expect(step()).not.toHaveAttribute('data-stick');
  });

  it('a refused move is told by its code, and the task stays as it was', async () => {
    server.use(
      refuseChange(`/tasks/${proposed.task_id}/transitions`, 409, 'transition_not_allowed'),
    );
    const data = fx();
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi([], data));
    server.use(
      refuseChange(`/tasks/${proposed.task_id}/transitions`, 409, 'transition_not_allowed'),
    );
    await open(`${TASK}?id=${proposed.task_id}`);
    await screen.findByRole('list', { name: 'Task history' });
    await userEvent.click(button('Approve'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The task cannot move to that status from where it is.',
    );
    expect(button('Approve')).toBeEnabled();
  });

  it('saves an assignee only once another is chosen', async () => {
    const { sent, data } = await proposal();
    expect(screen.queryByRole('button', { name: 'Save assignee' })).toBeNull();
    const select = screen.getByLabelText('Assignee');
    const [first] = data.status.assignees;
    await userEvent.selectOptions(select, first?.member_id ?? '');
    data.proposedDetail.task.assignee_id = first?.member_id ?? null;
    await userEvent.click(screen.getByRole('button', { name: 'Save assignee' }));
    await waitFor(() => expect(screen.getByText('Assignee saved.')).toHaveFocus());
    expect(select).toHaveValue(first?.member_id);
    expect(screen.queryByRole('button', { name: 'Save assignee' })).toBeNull();
    await userEvent.selectOptions(select, 'none');
    data.proposedDetail.task.assignee_id = null;
    await userEvent.click(screen.getByRole('button', { name: 'Save assignee' }));
    await waitFor(() =>
      expect(sent.map(({ body }) => body)).toEqual([
        { assignee_id: first?.member_id },
        { assignee_id: null },
      ]),
    );
    await screen.findByText('Assignee saved.');
  });

  it('tells every change, the newest first, with a person’s words as written', async () => {
    const data = fx();
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi([], data));
    await open(`${TASK}?id=${completed.task_id}`);
    const history = await screen.findByRole('list', { name: 'Task history' });
    const lines = within(history)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines).toHaveLength(data.completedEvents.events.length);
    expect(lines[0]).toMatch(/moved it from In progress to Completed/);
    expect(lines.at(-1)).toMatch(/proposed the task$/);
    expect(within(history).getByText(completed.completed?.note ?? '')).toHaveAttribute(
      'translate',
      'no',
    );
  });
});

describe('a closed task', () => {
  async function closed(change: (data: Data) => void = () => undefined) {
    const data = fx();
    change(data);
    const sent: Sent[] = [];
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi(sent, data));
    await open(`${TASK}?id=${data.completedDetail.task.task_id}`);
    await screen.findByRole('list', { name: 'Task history' });
    await screen.findByRole('link', { name: /^(Next:|No open task)/ });
    return { sent, data };
  }

  it.each(['completed', 'dismissed', 'cancelled'] as const)(
    '%s offers no change of the task, and says its record is final',
    async (status) => {
      await closed((data) => {
        Object.assign(data.completedDetail.task, {
          status,
          ...(status === 'completed'
            ? {}
            : { completed: null, closed: { ...completed.created, reason: 'Not needed.' } }),
        });
      });
      const main = screen.getByRole('main');
      expect(main).toHaveTextContent('This task is closed. Its record no longer changes.');
      expect(within(main).queryByRole('combobox')).toBeNull();
      expect(within(main).queryByRole('textbox')).toBeNull();
      const left = within(main)
        .queryAllByRole('button')
        // The frame's own: the menu, the sidebar and the language.
        .filter((b) => b.closest('header') === null)
        .map((b) => b.textContent);
      // Linking an outcome changes no task: it records an order in time.
      expect(left).toEqual(
        status === 'completed' ? ['Plan the next call', 'Link as an order in time'] : [],
      );
      expect(screen.getByRole('region', { name: 'Signals behind this task' })).toHaveTextContent(
        'Renewal approaching',
      );
      if (status !== 'completed') expect(main).toHaveTextContent('Not needed.');
    },
  );

  it('links an outcome as an order in time, and counts those it cannot', async () => {
    const { sent, data } = await closed((data) => {
      const [first] = data.candidates.candidates;
      if (!first) throw new Error('the fixture has no candidate');
      data.candidates.not_linkable = [
        { outcome_id: first.outcome.outcome_id, reason: 'outcome_not_observed' },
      ] as unknown as Data['candidates']['not_linkable'];
    });
    const card = screen.getByRole('region', { name: 'What happened afterwards' });
    expect(card).toHaveTextContent('1 outcome of this account cannot be linked.');
    expect(card).toHaveTextContent('It does not show that the task changed the outcome');
    // A made-up outcome is told as one.
    expect(
      within(card).getByRole('list', { name: 'Outcomes that can be linked' }),
    ).toHaveTextContent('Synthetic demo');
    await userEvent.click(within(card).getByRole('button', { name: 'Link as an order in time' }));
    await waitFor(() =>
      expect(sent.map(({ body }) => body)).toEqual([
        {
          task_id: completed.task_id,
          outcome_id: data.candidates.candidates[0]?.outcome.outcome_id,
        },
      ]),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'What happened afterwards' })).toHaveFocus(),
    );
  });

  it('links it once for two presses at once', async () => {
    const { sent } = await closed(() => undefined);
    const link = screen.getByRole('button', { name: 'Link as an order in time' });
    act(() => {
      link.click();
      link.click();
    });
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'What happened afterwards' })).toHaveFocus(),
    );
    expect(sent).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a linked outcome after the task, by date', async () => {
    await closed((data) => {
      data.candidates.linked = [association];
      data.candidates.candidates = [];
    });
    const list = screen.getByRole('list', { name: 'Linked outcomes' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Oct 28, 2026The task was completed',
      'Nov 30, 2026Outcome observed: Churned, window Oct 31, 2026 to Nov 30, 2026',
    ]);
    expect(screen.getByText(/It does not show that the call changed anything/)).toBeInTheDocument();
  });

  it('a task moved in another tab meanwhile is refused in the page’s words, with no server line', async () => {
    const { speak } = await proposal();
    speak('az');
    server.use(
      refuseChange(`/tasks/${proposed.task_id}/transitions`, 422, 'no_op_transition', [
        'the task is already approved: nothing would change',
      ]),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Təsdiqlə' }));
    const said = await screen.findByText('Tapşırıq artıq bu statusdadır.');
    expect(said.closest('[role="alert"]')).toHaveTextContent(/^Tapşırıq artıq bu statusdadır\.$/);
  });

  it('says that nothing is recorded yet, and what the call is not', async () => {
    await closed((data) => {
      Object.assign(data.candidates, { candidates: [], linked: [], not_linkable: [] });
    });
    expect(screen.getByText(/What was said on the call is not an outcome/)).toBeInTheDocument();
    // Where one is recorded, not the part Measure opens by itself.
    expect(screen.getByRole('link', { name: /^Record an outcome/ })).toHaveAttribute(
      'href',
      '/v2/measure?tab=outcomes',
    );
  });

  it('tells in the history from whom the task went to somebody else, and who was taken off', async () => {
    await closed((data) => {
      const { events } = data.completedEvents;
      const [base] = events;
      const [one, two] = data.status.assignees;
      if (!base || !one || !two) throw new Error('the fixture has no event or no people');
      const change = (n: number, more: Partial<typeof base>) => ({
        ...base,
        event_id: `${base.event_id.slice(0, -1)}${String(n)}`,
        reason: null,
        ...more,
      });
      data.completedEvents.events = [
        change(1, { action: 'task_assigned', assignee_id: one.member_id }),
        change(2, {
          action: 'task_assigned',
          assignee_id: two.member_id,
          previous_assignee_id: one.member_id,
        }),
        change(3, {
          action: 'task_unassigned',
          assignee_id: null,
          previous_assignee_id: two.member_id,
        }),
      ];
    });
    const lines = within(screen.getByRole('list', { name: 'Task history' })).getAllByRole(
      'listitem',
    );
    const [removed, moved, assigned] = lines.map((line) => line.textContent);
    expect(assigned).toContain('assigned it to Demo CSM 1');
    expect(moved).toMatch(/reassigned it from Demo CSM 1.* to Demo CSM 2/);
    expect(removed).toMatch(/removed the assignee, Demo CSM 2/);
  });

  it('names the next open task by due date, or the way back when there is none', async () => {
    const seen = recordRequests();
    const { data } = await closed();
    // The list read before the task was closed still has it first: it is not the next one.
    const [itself, next] = data.tasks.rows;
    expect(itself?.task_id).toBe(data.completedDetail.task.task_id);
    expect(
      screen.getByRole('link', { name: `Next: ${nameOf(next?.account_name ?? '')}` }),
    ).toHaveAttribute('href', `${TASK}?id=${next?.task_id ?? ''}`);
    const asked = seen.find((url) => url.pathname === `${W}/tasks`);
    expect(asked?.searchParams.getAll('status')).toEqual(['proposed', 'approved', 'in_progress']);
    expect(asked?.searchParams.get('sort')).toBe('call_day_asc');
  });

  it('goes on with another task than the next call just planned here', async () => {
    const { data } = await closed((data) => {
      const [planned] = data.tasks.rows;
      if (!planned) throw new Error('the fixture has no task');
      data.completedDetail.followed_by = {
        task_id: planned.task_id,
        status: 'approved',
        on: '2026-11-16',
        assignee_id: null,
      };
    });
    const [planned, other] = data.tasks.rows;
    expect(screen.getByRole('link', { name: /^Next call: / })).toHaveAttribute(
      'href',
      `${TASK}?id=${planned?.task_id ?? ''}`,
    );
    expect(screen.getByRole('link', { name: /^Next: / })).toHaveAttribute(
      'href',
      `${TASK}?id=${other?.task_id ?? ''}`,
    );
  });

  it('has a way back when no task is open', async () => {
    await closed((data) => {
      data.tasks.rows = [];
    });
    expect(
      screen.getByRole('link', { name: 'No open task left. Back to Actions' }),
    ).toHaveAttribute('href', '/v2/actions');
  });
});

describe('how the call went', () => {
  /** The fixtures' task in progress; ``change`` adds what a test needs. */
  const calling = (change: (data: Data) => void = () => undefined) =>
    proposal((data) => {
      data.status.clock.today = '2026-11-02';
      Object.assign(data.proposedDetail.task, { status: 'in_progress', due_date: '2026-11-20' });
      data.proposedDetail.next_statuses = ['completed', 'cancelled'];
      change(data);
    });
  /** What the API holds after ``count`` tries, the last without an answer. */
  const tried = (data: Data, count: number, next: string) => {
    data.proposedDetail.tries = { count, last: { on: '2026-11-02', result: 'no_answer' } };
    data.proposedDetail.task.next_call_on = next;
  };
  const day = () => screen.getByLabelText('Next call');
  const pick = (value: string) => fireEvent.change(day(), { target: { value } });
  const bodies = (sent: Sent[]) => sent.map(({ path, body }) => [path, body]);
  const calls = `${W}/tasks/${proposed.task_id}/calls`;

  it('asks for one of three answers, and needs nothing until one is chosen', async () => {
    await calling();
    expect(within(step()).getByRole('heading')).toHaveTextContent('How did the call go?');
    expect(
      within(step())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['We talked', 'Asked to call back', 'No answer', 'Cancel task']);
    expect(step()).toHaveAttribute('data-stick', 'yes');
    expect(step()).not.toHaveTextContent(/so far/);
    await userEvent.click(button('No answer'));
    expect(button('No answer')).toHaveAttribute('aria-pressed', 'true');
    expect(step()).not.toHaveAttribute('data-stick');
    expect(within(step()).queryByRole('button', { name: 'Cancel task' })).toBeNull();
    // The next working day is offered; any other is the person's to choose.
    expect(day()).toHaveValue('2026-11-03');
    expect(button('Next working day')).toHaveAttribute('aria-pressed', 'true');
    expect(within(step()).queryByRole('button', { name: 'No next call' })).toBeNull();
    expect(screen.queryByLabelText('Who calls')).toBeNull();
    expect(day()).toHaveAttribute('min', '2026-11-02');
    expect(day()).toHaveAttribute('max', '2027-11-03');
    await userEvent.click(button('No answer'));
    expect(screen.queryByLabelText('Next call')).toBeNull();
    expect(button('Cancel task')).toBeEnabled();
  });

  it.each([
    ['No answer', 'no_answer'],
    ['Asked to call back', 'call_back'],
  ])('%s needs a day from today to a year ahead', async (name, result) => {
    const { sent, data } = await calling();
    await userEvent.click(button(name));
    for (const [value, sentence] of [
      ['', 'Choose a day, today or later.'],
      ['2026-11-01', 'Choose a day, today or later.'],
      ['2027-11-04', 'Choose a day within a year.'],
    ] as const) {
      pick(value);
      await userEvent.click(button('Save this try'));
      expect(screen.getByRole('alert')).toHaveTextContent(sentence);
      expect(day()).toHaveFocus();
      expect(day()).toHaveAccessibleDescription(sentence);
    }
    expect(sent).toEqual([]);
    pick('2026-11-05');
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.type(screen.getByLabelText('Note (optional)'), ' Line busy. ');
    tried(data, 1, '2026-11-05');
    await userEvent.click(button('Save this try'));
    const back = 'Saved. The task comes back on Nov 5, 2026.';
    await waitFor(() => expect(screen.getByText(back)).toHaveFocus());
    expect(bodies(sent)).toEqual([
      [calls, { result, next_call_on: '2026-11-05', note: 'Line busy.', request_id: ID }],
    ]);
    // Still in progress, waiting for that day; and the next try starts afresh.
    expect(step()).toHaveTextContent(
      '1 try so far. Last: No answer, Nov 2, 2026. Next call: Nov 5, 2026.',
    );
    expect(screen.getByRole('main')).toHaveTextContent('In progressPayment resolution');
    expect(screen.getByText('Next call Nov 5, 2026')).toBeInTheDocument();
    expect(screen.queryByText(/^Due /)).toBeNull();
    await userEvent.click(button(name));
    expect(day()).toHaveValue(result === 'no_answer' ? '2026-11-03' : '2026-11-09');
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('');
    expect(screen.queryByText(back)).toBeNull();
  });

  it('a talk needs what they said, and completes the task', async () => {
    const { sent, data } = await calling();
    await userEvent.click(button('We talked'));
    // No next call is offered before it is known what they said.
    expect(screen.getByLabelText('Next call (optional)')).toHaveValue('');
    expect(button('No next call')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button('Save and finish the task'));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose what they said about staying.');
    expect(button('Plans to stay')).toHaveFocus();
    expect(sent).toEqual([]);
    await userEvent.click(button('Not sure yet'));
    expect(screen.queryByRole('alert')).toBeNull();
    const stamp = { by: data.status.principal.member_id, at: '2026-11-02T09:00:00Z' };
    Object.assign(data.proposedDetail.task, {
      status: 'completed',
      completed: { ...stamp, said: 'not_sure', note: 'Öz sözü.' },
    });
    data.proposedDetail.next_statuses = [];
    await userEvent.click(button('No next call'));
    await userEvent.click(button('Save and finish the task'));
    await waitFor(() => expect(screen.getByText('Moved to Completed.')).toHaveFocus());
    expect(bodies(sent)).toEqual([[calls, { result: 'talked', said: 'not_sure', request_id: ID }]]);
    expect(step()).toHaveTextContent('We talked · Not sure yet');
    expect(within(step()).getByText('Öz sözü.')).toHaveAttribute('translate', 'no');
    await screen.findByRole('link', { name: /^Next/ });
  });

  it('is saved once: nothing is changed or sent again while it is on its way', async () => {
    const { sent } = await calling();
    let arrive: () => void = () => undefined;
    const way = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    server.use(
      http.post(calls, async () => {
        await way;
        return undefined;
      }),
    );
    await userEvent.click(button('No answer'));
    pick('2026-11-05');
    await userEvent.click(button('Save this try'));
    expect(button('Save this try')).toBeDisabled();
    await userEvent.click(button('We talked'));
    expect(button('No answer')).toHaveAttribute('aria-pressed', 'true');
    arrive();
    await screen.findByText(/^Saved\. The task comes back/);
    expect(sent).toHaveLength(1);
  });

  it('another answer forgets what was said, and keeps the note', async () => {
    await calling();
    await userEvent.click(button('We talked'));
    await userEvent.click(button('Plans to leave'));
    await userEvent.type(screen.getByLabelText(/What was said/), 'Price');
    await userEvent.click(button('No answer'));
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('Price');
    await userEvent.click(button('We talked'));
    expect(button('Plans to leave')).toHaveAttribute('aria-pressed', 'false');
  });

  it('says nothing of a renewal that has passed', async () => {
    await calling();
    await userEvent.click(button('Asked to call back'));
    pick('2026-12-01');
    expect(screen.queryByText(/The renewal is on/)).toBeNull();
  });

  it.each([
    ['2026-11-09', null],
    ['2026-11-10', 'The renewal is on Nov 10, 2026, the day of this call.'],
    ['2026-11-11', 'The renewal is on Nov 10, 2026, before this call.'],
  ])('with a renewal on Nov 10, a call on %s is told: %s', async (value, sentence) => {
    const facts = account();
    facts.subscription.renewal_date = '2026-11-10';
    const data = fx();
    data.status.clock.today = '2026-11-02';
    data.proposedDetail.task.status = 'in_progress';
    data.proposedDetail.next_statuses = ['completed', 'cancelled'];
    const sent: Sent[] = [];
    server.use(v2Answer('get', ACCOUNT, facts), ...workflowApi(sent, data));
    await open(`${TASK}?id=${proposed.task_id}`);
    await screen.findByRole('list', { name: 'Task history' });
    await userEvent.click(button('No answer'));
    pick(value);
    if (sentence) expect(screen.getByText(sentence)).toHaveAttribute('role', 'status');
    else expect(screen.queryByText(/The renewal is on/)).toBeNull();
    await userEvent.click(button('Save this try'));
    // The customer named the day: it is saved, also on or after the renewal.
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({ result: 'no_answer', next_call_on: value, request_id: ID });
    await screen.findByText(/^Saved\. The task comes back/);
  });

  it('counts a late call from its own day, not from the due date', async () => {
    await calling((data) => {
      tried(data, 2, '2026-11-01');
    });
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent('The call was due Nov 1, 2026, 1 day ago');
    expect(main).toHaveTextContent('2 tries so far.');
  });

  it('offers "no answer" as a reason to cancel after several tries only', async () => {
    const reasons = () =>
      within(screen.getByRole('group', { name: 'Common reasons' }))
        .getAllByRole('button')
        .map((b) => b.textContent);
    const { unmount } = await calling((data) => {
      tried(data, 1, '2026-11-05');
    });
    await userEvent.click(button('Cancel task'));
    expect(reasons()).toEqual(['Somebody is already in touch', 'The account asked for no calls']);
    unmount();
    await calling((data) => {
      tried(data, 2, '2026-11-05');
    });
    await userEvent.click(button('Cancel task'));
    expect(reasons()).toEqual(['No answer after several tries', 'Somebody is already in touch']);
  });

  it('tells each try in the history, with its answer, its day and the note', async () => {
    await calling((data) => {
      const [first] = data.proposedEvents.events;
      if (!first) throw new Error('the fixture has no event');
      const event = { ...first, action: 'contact_tried' as const, to_status: null };
      data.proposedEvents.events = [
        { ...event, event_id: 'a', result: 'no_answer', next_call_on: '2026-11-05', reason: 'Hm.' },
        { ...event, event_id: 'b', result: 'talked', said: 'plans_to_leave' },
      ];
    });
    const lines = within(screen.getByRole('list', { name: 'Task history' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(lines[0]).toMatch(/recorded a tryWe talked · Plans to leave$/);
    expect(lines[1]).toMatch(/recorded a tryNo answer · next call Nov 5, 2026Hm\.$/);
  });

  it('a task completed without a result shows none', async () => {
    const data = fx();
    const { completedDetail: detail, completedEvents: history } = data;
    if (!detail.task.completed) throw new Error('the fixture is not completed');
    detail.task.completed.said = null;
    Object.assign(detail, { tries: { count: 0, last: null }, last_contact: null });
    history.events = history.events.filter(({ action }) => action !== 'contact_tried');
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi([], data));
    await open(`${TASK}?id=${completed.task_id}`);
    await screen.findByRole('list', { name: 'Task history' });
    expect(completed.completed?.note).toBeTruthy();
    expect(step()).not.toHaveTextContent(/We talked|No answer|Plans to|Not sure/);
    await screen.findByRole('link', { name: /^Next/ });
  });

  it('the API’s refusal is told by its code, beside the form as it was', async () => {
    await calling();
    server.use(refuseChange(`/tasks/${proposed.task_id}/calls`, 422, 'next_call_in_past'));
    await userEvent.click(button('No answer'));
    pick('2026-11-05');
    await userEvent.click(button('Save this try'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Choose a day, today or later.');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(day()).toHaveValue('2026-11-05');
  });
});

describe('the next call after a talk', () => {
  const day = () => screen.getByLabelText(/^Next call/);
  const who = () => screen.getByRole('combobox', { name: 'Who calls' });
  const calls = `${W}/tasks/${proposed.task_id}/calls`;
  const planned = `${W}/tasks/${proposed.task_id}/next-call`;
  const NEW = '767ea225-afe1-45c5-8b89-8784fcc5c675';

  /** The fixtures' task in progress, and what the API holds once its talk is saved. */
  async function talking(said: 'not_sure' | 'plans_to_leave' | 'plans_to_stay') {
    const page = await proposal((data) => {
      data.status.clock.today = '2026-11-02';
      Object.assign(data.proposedDetail.task, {
        status: 'in_progress',
        assignee_id: data.status.assignees[0]?.member_id,
      });
      data.proposedDetail.next_statuses = ['completed', 'cancelled'];
      const task = {
        ...data.proposedDetail.task,
        task_id: NEW,
        follows: proposed.task_id,
        due_date: '2026-11-16',
      };
      data.planned = { ...data.proposedDetail, task: { ...task, status: 'approved' } };
    });
    const save = () => {
      const { data } = page;
      const stamp = { by: data.status.principal.member_id, at: '2026-11-02T09:00:00Z' };
      Object.assign(data.proposedDetail.task, {
        status: 'completed',
        completed: { ...stamp, said, note: null },
      });
      data.proposedDetail.next_statuses = [];
    };
    await userEvent.click(button('We talked'));
    return { ...page, save, people: page.data.status.assignees.map((p) => p.member_id) };
  }

  it('is offered in two weeks when they are not sure, for whoever has the task', async () => {
    const { sent, data, save, people } = await talking('not_sure');
    expect(screen.queryByRole('combobox', { name: 'Who calls' })).toBeNull(); // no day yet
    await userEvent.click(button('Not sure yet'));
    expect(day()).toHaveValue('2026-11-16');
    expect(button('In two weeks')).toHaveAttribute('aria-pressed', 'true');
    expect(who()).toHaveValue(people[0]);
    save();
    data.proposedDetail.followed_by = {
      task_id: NEW,
      status: 'approved',
      on: '2026-11-16',
      assignee_id: people[0] ?? null,
    };
    await userEvent.click(button('Save and plan the next call'));
    await waitFor(() => expect(screen.getByText('Moved to Completed.')).toHaveFocus());
    expect(sent.map(({ path, body }) => [path, body])).toEqual([
      [calls, { result: 'talked', said: 'not_sure', request_id: ID }],
      [planned, { due_date: '2026-11-16', assignee_id: people[0], request_id: ID }],
    ]);
    const next = await screen.findByRole('link', { name: /^Next call: Nov 16, 2026 · Demo CSM 1/ });
    expect(next).toHaveAttribute('href', `${TASK}?id=${NEW}`);
    expect(within(step()).queryByRole('button', { name: 'Plan the next call' })).toBeNull();
  });

  it('is saved with its talk as one act: nothing is read between the two, or needed after', async () => {
    const { save, people } = await talking('not_sure');
    await userEvent.click(button('Not sure yet'));
    save();
    // The reads that follow are still on their way: what the two answers said is on the page.
    let arrive: () => void = () => undefined;
    const way = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    server.use(
      http.get(`${W}/*`, async () => {
        await way;
        return undefined;
      }),
    );
    const asked: string[] = [];
    server.events.on('request:start', ({ request }) => {
      asked.push(`${request.method} ${new URL(request.url).pathname}`);
    });
    await userEvent.click(button('Save and plan the next call'));
    const next = await screen.findByRole('link', { name: /^Next call: Nov 16, 2026/ });
    expect(next).toHaveAttribute('href', `${TASK}?id=${NEW}`);
    expect(next).toHaveTextContent('Demo CSM 1');
    expect(people[0]).toBeDefined();
    expect(within(step()).queryByRole('button', { name: 'Plan the next call' })).toBeNull();
    expect(asked.slice(0, 2)).toEqual([`POST ${calls}`, `POST ${planned}`]);
    expect(new Set(asked).size, 'nothing is asked twice').toBe(asked.length);
    arrive();
  });

  it('is planned also when the person leaves the page at once', async () => {
    const { sent, save, unmount } = await talking('not_sure');
    await userEvent.click(button('Not sure yet'));
    save();
    let arrive: () => void = () => undefined;
    const way = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    server.use(
      http.post(calls, async () => {
        await way;
        return undefined;
      }),
    );
    await userEvent.click(button('Save and plan the next call'));
    unmount();
    arrive();
    await waitFor(() => expect(sent.map(({ path }) => path)).toEqual([calls, planned]));
  });

  it('is offered the next working day, by the account manager, when they plan to leave', async () => {
    const { people } = await talking('plans_to_leave');
    await userEvent.click(button('Plans to leave'));
    expect(day()).toHaveValue('2026-11-03');
    expect(who()).toHaveValue(people[2]);
    expect(screen.getByText(/goes to the account manager/)).toHaveAttribute('role', 'status');
    await userEvent.selectOptions(who(), people[1] ?? '');
    expect(screen.queryByText(/goes to the account manager/)).toBeNull();
    // A person's choice stays when what was said is corrected; what was offered does not.
    await userEvent.click(button('Not sure yet'));
    expect(who()).toHaveValue(people[1]);
    expect(day()).toHaveValue('2026-11-16');
  });

  it('is not offered when they plan to stay, and one press plans it', async () => {
    await talking('plans_to_stay');
    await userEvent.click(button('Plans to stay'));
    expect(day()).toHaveValue('');
    expect(button('Save and finish the task')).toBeEnabled();
    await userEvent.click(button('In a week'));
    expect(day()).toHaveValue('2026-11-09');
    expect(button('Save and plan the next call')).toBeEnabled();
    fireEvent.change(day(), { target: { value: '2026-11-01' } });
    await userEvent.click(button('Save and plan the next call'));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a day, today or later.');
    expect(day()).toHaveFocus();
  });

  it('half a date is asked about, and "No next call" takes it away', async () => {
    const { sent } = await talking('plans_to_stay');
    await userEvent.click(button('Plans to stay'));
    // A browser gives no value for a date half typed, and says so in its validity.
    let half = true;
    const field = day() as HTMLInputElement;
    Object.defineProperty(field, 'validity', { get: () => ({ badInput: half }) });
    Object.defineProperty(field, 'value', {
      get: () => '',
      set() {
        half = false;
      },
      configurable: true,
    });
    await userEvent.click(button('Save and finish the task'));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a day, today or later.');
    expect(sent).toEqual([]);
    await userEvent.click(button('No next call'));
    await userEvent.click(button('Save and finish the task'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({ result: 'talked', said: 'plans_to_stay', request_id: ID });
  });

  it('waits as chosen when only the talk could be saved', async () => {
    const { sent, save, people } = await talking('not_sure');
    await userEvent.click(button('Not sure yet'));
    await userEvent.click(button('In a month'));
    await userEvent.selectOptions(who(), people[1] ?? '');
    save();
    server.use(refuseChange(`/tasks/${proposed.task_id}/next-call`, 409, 'duplicate_open_task'));
    await userEvent.click(button('Save and plan the next call'));
    await screen.findByText('This account already has an open task from this playbook.');
    // The talk is not asked for again; its next call is, with the same day and person.
    expect(step()).toHaveTextContent('We talked · Not sure yet');
    expect(day()).toHaveValue('2026-12-02');
    expect(who()).toHaveValue(people[1]);
    server.use(...workflowApi(sent, fx()));
    await userEvent.click(button('Plan the next call'));
    await waitFor(() => expect(sent.at(-1)?.path).toBe(planned));
    expect(sent.at(-1)?.body).toEqual({
      due_date: '2026-12-02',
      assignee_id: people[1],
      request_id: ID,
    });
  });

  it('can be planned later from the finished talk, and never from a task without one', async () => {
    const change = (said: 'not_sure' | null) => (data: Data) => {
      data.status.clock.today = '2026-11-06';
      const stamp = { by: data.status.principal.member_id, at: '2026-11-02T09:00:00Z' };
      Object.assign(data.proposedDetail.task, {
        status: 'completed',
        completed: { ...stamp, said, note: null },
      });
      data.proposedDetail.next_statuses = [];
    };
    const { unmount } = await proposal(change(null));
    expect(within(step()).queryByRole('button', { name: 'Plan the next call' })).toBeNull();
    unmount();
    const { sent } = await proposal(change('not_sure'));
    await userEvent.click(button('Plan the next call'));
    expect(day()).toHaveValue('2026-11-13');
    expect(step()).toHaveTextContent('It starts from the talk, so old data does not stop it.');
    await userEvent.selectOptions(who(), 'none');
    await userEvent.click(button('Plan the next call'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      path: planned,
      body: { due_date: '2026-11-13', assignee_id: null, request_id: ID },
    });
    // The form is gone: what has the focus says what became of it.
    const said = await screen.findByText('The next call is planned: Nov 13, 2026.');
    await waitFor(() => expect(said).toHaveFocus());
  });

  it('is a task that tells what was said last time and leads back to the talk', async () => {
    await proposal((data) => {
      data.status.clock.today = '2026-11-03';
      const { task } = data.proposedDetail;
      Object.assign(task, {
        status: 'approved',
        due_date: '2026-11-16',
        follows: completed.task_id,
      });
      data.proposedDetail.next_statuses = ['in_progress', 'cancelled'];
      data.proposedDetail.last_contact = { on: '2026-11-02', result: 'talked', said: 'not_sure' };
      Object.assign(data.completedDetail.task.completed ?? {}, { note: 'Qiymət barədə.' });
      const [first] = data.proposedEvents.events;
      if (!first) throw new Error('the fixture has no event');
      data.proposedEvents.events = [
        first,
        {
          ...first,
          event_id: NEW,
          sequence: 2,
          action: 'status_changed',
          from_status: 'proposed',
          to_status: 'approved',
        },
      ];
    });
    const main = screen.getByRole('main');
    expect(main).toHaveTextContent('Next call Nov 16, 2026');
    expect(main).not.toHaveTextContent('Due Nov 16');
    const back = screen.getByRole('link', {
      name: 'Last time, Nov 2, 2026: We talked · Not sure yet',
    });
    expect(back).toHaveAttribute('href', `${TASK}?id=${completed.task_id}`);
    expect(await screen.findByText('Qiymət barədə.')).toHaveAttribute('translate', 'no');
    const history = screen.getByRole('list', { name: 'Task history' });
    const [approved, proposed, ...more] = within(history).getAllByRole('listitem');
    expect(approved).toHaveTextContent('moved it from Proposed to Approved');
    expect(proposed).toHaveTextContent('planned the next call');
    expect(more).toEqual([]);
  });

  it('opened before its own read is answered, the talk is not read a second time', async () => {
    let answer: () => void = () => undefined;
    const awaited = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const seen = recordRequests();
    const data = fx();
    Object.assign(data.proposedDetail.task, { status: 'approved', follows: completed.task_id });
    data.proposedDetail.last_contact = { on: '2026-11-02', result: 'talked', said: 'not_sure' };
    server.use(
      http.get(`${W}/tasks/${completed.task_id}`, async () => {
        await awaited;
        return HttpResponse.json(data.completedDetail);
      }),
      v2Answer('get', ACCOUNT, account()),
      ...workflowApi([], data),
    );
    await open(`${TASK}?id=${proposed.task_id}`);
    const reads = () => seen.filter((url) => url.pathname === `${W}/tasks/${completed.task_id}`);
    await userEvent.click(await screen.findByRole('link', { name: /^Last time, / }));
    expect(reads()).toHaveLength(1);
    answer();
    expect(await screen.findByRole('heading', { name: /^Completed/ })).toBeInTheDocument();
    expect(reads()).toHaveLength(1);
  });

  it.each(['az', 'ru'] as const)('every word of it is in %s', async (lang) => {
    const page = await talking('plans_to_leave');
    await userEvent.click(button('Plans to leave'));
    page.speak(lang);
    expect(page.missing()).toEqual([]);
    expect(step().textContent).not.toContain('..');
    if (lang === 'ru') expect(englishWordsIn(step().textContent, ['CSM'])).toEqual([]);
  });
});

describe('when the network fails while a person writes', () => {
  /** Every request of the workflow fails until the returned function is called. */
  function cut() {
    let down = true;
    server.use(http.all(`${W}/*`, () => (down ? HttpResponse.error() : undefined)));
    return () => {
      down = false;
    };
  }

  it('the reason stays, and is sent when asked again', async () => {
    const { sent } = await proposal();
    await userEvent.click(button('Dismiss'));
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Əvvəl yazılan söz');
    const mend = cut();
    await userEvent.click(button('Dismiss the task'));
    const alert = await screen.findByText(/No answer came back, so this may already be saved/);
    await waitFor(() => expect(alert.closest('[role=alert]')).toHaveFocus());
    // The reads after it fail too, their one retry included; the form is still there.
    await screen.findByText('The task could not be loaded.', undefined, {
      timeout: 4000,
    });
    expect(screen.getByLabelText('Reason (required)')).toHaveValue('Əvvəl yazılan söz');
    expect(sent).toEqual([]);
    mend();
    await userEvent.click(button('Dismiss the task'));
    await waitFor(() =>
      expect(sent.map(({ body }) => body)).toEqual([
        { to_status: 'dismissed', reason: 'Əvvəl yazılan söz' },
      ]),
    );
    await screen.findByText('Moved to Dismissed.');
  });

  it('the note of a call stays, with its answer and its day', async () => {
    const { sent } = await proposal((data) => {
      data.proposedDetail.task.status = 'in_progress';
      data.proposedDetail.next_statuses = ['completed', 'cancelled'];
    });
    await userEvent.click(button('Asked to call back'));
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'After lunch');
    fireEvent.change(screen.getByLabelText('Next call'), { target: { value: '2026-11-20' } });
    const mend = cut();
    await userEvent.click(button('Save this try'));
    await screen.findByText(/No answer came back, so this may already be saved/);
    await screen.findByText('The task could not be loaded.', undefined, {
      timeout: 4000,
    });
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('After lunch');
    expect(screen.getByLabelText('Next call')).toHaveValue('2026-11-20');
    expect(button('Asked to call back')).toHaveAttribute('aria-pressed', 'true');
    mend();
    await userEvent.click(button('Save this try'));
    await screen.findByText('Saved. The task comes back on Nov 20, 2026.');
    expect(sent.map(({ body }) => body)).toEqual([
      { result: 'call_back', next_call_on: '2026-11-20', note: 'After lunch', request_id: ID },
    ]);
  });
});

describe('when a save is written and its answer is lost', () => {
  const LOST =
    'No answer came back, so this may already be saved. Save it again: the same call is never written twice.';
  const NEW = '767ea225-afe1-45c5-8b89-8784fcc5c675';
  const step = () => within(screen.getByRole('region', { name: /did the call go|Completed/ }));
  type Body = { request_id?: string; [field: string]: unknown };

  /**
   * A task in progress behind an API that keeps its promise about ``request_id``: a request
   * whose ID it has seen writes nothing. ``lose`` names the requests whose answer is lost.
   */
  async function losing(lose: { calls?: number; next?: number; reads?: boolean }) {
    const page = await proposal((data) => {
      data.status.clock.today = '2026-11-02';
      data.proposedDetail.task.status = 'in_progress';
      data.proposedDetail.next_statuses = ['completed', 'cancelled'];
    });
    const { data } = page;
    const detail = data.proposedDetail;
    const left = { calls: lose.calls ?? 0, next: lose.next ?? 0 };
    const got = { calls: [] as Body[], next: [] as Body[] };
    const written = { calls: [] as Body[], next: [] as Body[] };
    const stamp = { by: data.status.principal.member_id, at: '2026-11-02T09:00:00Z' };
    let readable = !(lose.reads ?? false);
    const take = (to: 'calls' | 'next', body: Body) => {
      got[to].push(body);
      if (!written[to].some(({ request_id: id }) => id !== undefined && id === body.request_id))
        written[to].push(body);
      left[to] -= 1;
      return left[to] >= 0;
    };
    server.use(
      http.get(`${W}/*`, () => (readable ? undefined : HttpResponse.error())),
      http.post(`${W}/tasks/${proposed.task_id}/calls`, async ({ request }) => {
        const body = (await request.json()) as Body;
        // The ID it knows with other content: refused, and nothing is written.
        const same = written.calls.find(({ request_id: id }) => id === body.request_id);
        if (same && JSON.stringify(same) !== JSON.stringify(body)) {
          got.calls.push(body);
          return HttpResponse.json(
            { error: 'request_id_reused', detail: 'Refused by a test.', problems: [] },
            { status: 409 },
          );
        }
        const lost = take('calls', body);
        const last = written.calls.at(-1);
        detail.tries = {
          count: written.calls.length,
          last: { on: '2026-11-02', result: last?.['result'], said: last?.['said'] ?? null },
        } as typeof detail.tries;
        if (last?.['result'] === 'talked') {
          detail.task.status = 'completed';
          detail.next_statuses = [];
          detail.task.completed = { ...stamp, said: 'not_sure', note: null };
        }
        return lost ? HttpResponse.error() : HttpResponse.json(detail);
      }),
      http.post(`${W}/tasks/${proposed.task_id}/next-call`, async ({ request }) => {
        const body = (await request.json()) as Body;
        const lost = take('next', body);
        const day = String(body['due_date']);
        const who = (body['assignee_id'] ?? null) as string | null;
        detail.followed_by = { task_id: NEW, status: 'approved', on: day, assignee_id: who };
        const task = { ...detail.task, task_id: NEW, due_date: day, assignee_id: who };
        const made = { ...detail, followed_by: null, task: { ...task, status: 'approved' } };
        return lost ? HttpResponse.error() : HttpResponse.json(made, { status: 201 });
      }),
    );
    const mend = () => {
      readable = true;
    };
    return { ...page, got, written, mend };
  }

  it.each([
    ['No answer', 'no_answer'],
    ['Asked to call back', 'call_back'],
  ])('%s: pressed again, it is the same save', async (name, result) => {
    const { got, written } = await losing({ calls: 1 });
    await userEvent.click(button(name));
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'After lunch');
    await userEvent.click(button('Save this try'));
    const alert = await screen.findByText(LOST);
    await waitFor(() => expect(alert).toHaveFocus());
    // The page read the task again: the try is there, and the form still holds its words.
    expect(await screen.findByText(/1 try so far\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('After lunch');
    await userEvent.click(button('Save this try'));
    await screen.findByText(/^Saved\. The task comes back on /);
    expect(screen.queryByText(LOST)).toBeNull();
    expect(screen.getByText(/1 try so far\./)).toBeInTheDocument();
    expect(got.calls).toHaveLength(2);
    expect(got.calls[1]).toEqual(got.calls[0]);
    expect(got.calls[0]).toMatchObject({ result, note: 'After lunch' });
    expect(got.calls[0]?.request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(written.calls).toHaveLength(1);
  });

  const REUSED =
    'Your earlier save went through, so the changed one was not saved. Read the last try above. Save again only if this was another call.';
  const note = () => screen.getByLabelText('Note (optional)');

  it('a form changed after a lost answer is not written as a second try in silence', async () => {
    const { got, written } = await losing({ calls: 1 });
    await userEvent.click(button('No answer'));
    await userEvent.type(note(), 'One');
    await userEvent.click(button('Save this try'));
    await screen.findByText(LOST);
    await userEvent.type(note(), ' more');
    await userEvent.click(button('Save this try'));
    const told = await screen.findByText(REUSED);
    await waitFor(() => expect(told).toHaveFocus());
    expect(await screen.findByText(/1 try so far\./)).toBeInTheDocument();
    expect(note()).toHaveValue('One more');
    expect(got.calls).toHaveLength(2);
    expect(got.calls[1]?.request_id).toBe(got.calls[0]?.request_id);
    expect(written.calls.map((body) => body['note'])).toEqual(['One']);
    // Pressed again, the person says that it was another call.
    await userEvent.click(button('Save this try'));
    await screen.findByText(/^Saved\./);
    expect(await screen.findByText(/2 tries so far\./)).toBeInTheDocument();
    expect(written.calls.map((body) => body['note'])).toEqual(['One', 'One more']);
  });

  it('a changed form is written, once, when the first one never arrived', async () => {
    const { got, written } = await losing({});
    server.use(
      http.post(`${W}/tasks/${proposed.task_id}/calls`, () => HttpResponse.error(), {
        once: true,
      }),
    );
    await userEvent.click(button('Asked to call back'));
    await userEvent.type(note(), 'One');
    await userEvent.click(button('Save this try'));
    await screen.findByText(LOST);
    await userEvent.type(note(), ' more');
    await userEvent.click(button('Save this try'));
    await screen.findByText(/^Saved\./);
    expect(got.calls).toHaveLength(1);
    expect(written.calls.map((body) => body['note'])).toEqual(['One more']);
  });

  it('another answer chosen after a lost one is not a second try in silence either', async () => {
    const { written } = await losing({ calls: 1 });
    await userEvent.click(button('No answer'));
    await userEvent.click(button('Save this try'));
    await screen.findByText(LOST);
    await userEvent.click(button('Asked to call back'));
    await userEvent.click(button('Save this try'));
    await screen.findByText(REUSED);
    expect(written.calls.map((body) => body['result'])).toEqual(['no_answer']);
  });

  it('the same words saved later are another call', async () => {
    const { written } = await losing({});
    for (const time of [1, 2]) {
      await userEvent.click(button('No answer'));
      await userEvent.type(note(), 'After lunch');
      await userEvent.click(button('Save this try'));
      await screen.findByText(/^Saved\./);
      await waitFor(() => expect(button('No answer')).toHaveAttribute('aria-pressed', 'false'));
      expect(written.calls).toHaveLength(time);
    }
    expect(new Set(written.calls.map(({ request_id: id }) => id)).size).toBe(2);
  });

  it.each([
    ['taken back and opened again', ['No answer', 'No answer']],
    ['left for another answer and opened again', ['We talked', 'No answer']],
  ])('a form %s is another save, also with the same words', async (_, presses) => {
    const { got, written } = await losing({ calls: 1 });
    await userEvent.click(button('No answer'));
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'After lunch');
    await userEvent.click(button('Save this try'));
    await screen.findByText(LOST);
    expect(await screen.findByText(/1 try so far\./)).toBeInTheDocument();
    for (const name of presses) await userEvent.click(button(name));
    expect(screen.queryByText(LOST)).toBeNull();
    const note = screen.getByLabelText('Note (optional)');
    await userEvent.clear(note);
    await userEvent.type(note, 'After lunch');
    await userEvent.click(button('Save this try'));
    await screen.findByText(/^Saved\. The task comes back on /);
    expect(await screen.findByText(/2 tries so far\./)).toBeInTheDocument();
    const [first, second] = got.calls.map(({ request_id: id, ...content }) => ({ id, content }));
    expect(second?.content).toEqual(first?.content);
    expect(second?.id).not.toBe(first?.id);
    expect(written.calls).toHaveLength(2);
  });

  it('a talk found saved is told as saved, without an error beside it', async () => {
    const { got } = await losing({ calls: 1 });
    await userEvent.click(button('We talked'));
    await userEvent.click(button('Not sure yet'));
    await userEvent.click(button('No next call'));
    await userEvent.click(button('Save and finish the task'));
    await waitFor(() => expect(screen.getByText('Moved to Completed.')).toHaveFocus());
    expect(step().queryByRole('alert')).toBeNull();
    expect(got.calls).toHaveLength(1);
    expect(got.next).toHaveLength(0);
  });

  it('a talk found saved keeps the next call that was chosen with it, to be sent', async () => {
    const { got, written } = await losing({ calls: 1 });
    await userEvent.click(button('We talked'));
    await userEvent.click(button('Not sure yet'));
    fireEvent.change(screen.getByLabelText(/^Next call/), { target: { value: '2026-11-19' } });
    await userEvent.click(button('Save and plan the next call'));
    const told = await screen.findByText('The talk is saved. Its next call is not planned yet.');
    await waitFor(() => expect(told).toHaveFocus());
    expect(step().queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Next call')).toHaveValue('2026-11-19');
    await userEvent.click(button('Plan the next call'));
    expect(await screen.findByRole('link', { name: /^Next call: Nov 19, 2026/ })).toHaveAttribute(
      'href',
      `${TASK}?id=${NEW}`,
    );
    expect(got.calls).toHaveLength(1);
    expect(written.next).toMatchObject([{ due_date: '2026-11-19' }]);
  });

  it('both are sent again as they were when the page could not read either', async () => {
    const { got, written, mend } = await losing({ calls: 1, next: 1, reads: true });
    await userEvent.click(button('We talked'));
    await userEvent.click(button('Not sure yet'));
    await userEvent.click(button('Save and plan the next call'));
    await screen.findByText(LOST);
    await screen.findAllByText('The task could not be loaded.', undefined, { timeout: 4000 });
    await userEvent.click(button('Save and plan the next call'));
    // Now the talk is answered and the next call is not.
    await waitFor(() => expect(got.next).toHaveLength(1));
    await userEvent.click(await screen.findByRole('button', { name: 'Plan the next call' }));
    await screen.findByRole('link', { name: /^Next call: Nov 16, 2026/ });
    mend();
    expect(got.calls).toHaveLength(2);
    expect(got.calls[1]).toEqual(got.calls[0]);
    expect(got.next).toHaveLength(2);
    expect(got.next[1]).toEqual(got.next[0]);
    expect(got.next[0]?.request_id).not.toBe(got.calls[0]?.request_id);
    expect([written.calls.length, written.next.length]).toEqual([1, 1]);
  });

  it('a next call found planned is shown, without an error beside it', async () => {
    const { got } = await losing({ next: 1 });
    await userEvent.click(button('We talked'));
    await userEvent.click(button('Not sure yet'));
    await userEvent.click(button('Save and plan the next call'));
    await screen.findByRole('link', { name: /^Next call: Nov 16, 2026/ });
    await waitFor(() => expect(step().queryByRole('alert')).toBeNull());
    await waitFor(() => expect(screen.getByText('Moved to Completed.')).toHaveFocus());
    expect(got.next).toHaveLength(1);
  });

  it('half an answer is no answer: the page does not call it refused', async () => {
    await losing({});
    server.use(
      http.post(
        `${W}/tasks/${proposed.task_id}/calls`,
        () => new HttpResponse('{"task":', { headers: { 'Content-Type': 'application/json' } }),
      ),
    );
    await userEvent.click(button('No answer'));
    await userEvent.click(button('Save this try'));
    expect(await screen.findByText(LOST)).toBeInTheDocument();
  });

  it.each([
    ['az', 'Cavab gəlmədi, ona görə bu artıq yazılmış ola bilər.'],
    ['ru', 'Ответ не пришёл, поэтому запись, возможно, уже сделана.'],
  ] as const)('is said in %s', async (lang, words) => {
    const { speak, missing } = await losing({ calls: 1 });
    await userEvent.click(button('No answer'));
    await userEvent.click(button('Save this try'));
    await screen.findByText(LOST);
    speak(lang);
    expect(await screen.findByText((text) => text.startsWith(words))).toBeInTheDocument();
    expect(missing()).toEqual([]);
  });
});

describe('without a task to show', () => {
  const figures = /\d{2,}|€|\$/;

  it('an address without an ID says that no task is chosen', async () => {
    server.use(...workflowApi());
    await open(TASK);
    expect(await screen.findByText('No task chosen')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Actions' })).toHaveAttribute(
      'href',
      '/v2/actions',
    );
  });

  it.each(['no-such-id', '00000000-0000-4000-8000-000000000000'])(
    'a task that does not exist is told so: %s',
    async (id) => {
      server.use(
        http.get(`${W}/tasks/:id`, () =>
          HttpResponse.json({ error: 'not_found', detail: 'x', problems: [] } as JsonBodyType, {
            status: 404,
          }),
        ),
        ...workflowApi(),
      );
      await open(`${TASK}?id=${id}`);
      expect(await screen.findByText('There is no such task')).toBeInTheDocument();
      expect(screen.getByText('It no longer exists, or never did.')).toBeInTheDocument();
      expect(screen.getByRole('main').textContent).not.toMatch(figures);
    },
  );

  it('a failure shows no figure, and asks again with focus kept on the page', async () => {
    let down = true;
    server.use(
      http.get(`${W}/tasks/${proposed.task_id}`, () =>
        down
          ? HttpResponse.json({ error: 'internal', detail: 'x', problems: [] }, { status: 500 })
          : HttpResponse.json(fx().proposedDetail as unknown as JsonBodyType),
      ),
      v2Answer('get', ACCOUNT, account()),
      ...workflowApi(),
    );
    await open(`${TASK}?id=${proposed.task_id}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('The task could not be loaded.');
    expect(screen.getByRole('main').textContent).not.toMatch(figures);
    down = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(await screen.findByRole('list', { name: 'Task history' })).toBeInTheDocument();
  });

  it('works without the account’s facts, and shows none of them', async () => {
    server.use(v2Refuse('get', ACCOUNT, 500, 'internal'), ...workflowApi());
    await open(`${TASK}?id=${proposed.task_id}`);
    expect(await screen.findByText('The account’s facts could not be loaded.')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Before the call' });
    expect(within(card).queryByText('MRR')).toBeNull();
    expect(within(card).queryByRole('list', { name: 'No signal from' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(proposed.account_id);
    expect(button('Approve')).toBeEnabled();
    await screen.findByRole('list', { name: 'Task history' });
  });
});

describe('where the page is reached from', () => {
  it('an address of before leads here, and Back does not return to it', async () => {
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi());
    const before = window.history.length;
    await open(`/v2/actions?task=${proposed.task_id}`);
    await screen.findByRole('list', { name: 'Task history' });
    expect(window.location.pathname + window.location.search).toBe(
      `${TASK}?id=${proposed.task_id}`,
    );
    expect(window.history.length).toBe(before);
  });

  it('a row of the list opens the page, whose way back is the list as it was', async () => {
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi());
    await open('/v2/actions?sort=newest&status=proposed');
    const table = await screen.findByRole('table', { name: 'Retention tasks' });
    await userEvent.click(
      within(table).getByRole('link', { name: (name) => name.endsWith(proposed.account_id) }),
    );
    await screen.findByRole('list', { name: 'Task history' });
    const main = screen.getByRole('main');
    const back = within(main).getByRole('link', { name: 'Actions' });
    expect(back).toHaveAttribute('href', '/v2/actions?sort=newest&status=proposed');
    await userEvent.click(back);
    await screen.findByRole('table', { name: 'Retention tasks' });
    expect(window.location.search).toBe('?sort=newest&status=proposed');
  });

  it('after one task and the next, the way back is still the list as it was', async () => {
    const data = fx();
    data.tasks.rows = [
      listed(data.completedDetail.task),
      ...data.tasks.rows.filter(({ task_id }) => task_id !== completed.task_id),
    ];
    server.use(v2Answer('get', ACCOUNT, account()), ...workflowApi([], data));
    const address = '/v2/actions?sort=newest&page=1';
    await open(address);
    const table = await screen.findByRole('table', { name: 'Retention tasks' });
    await userEvent.click(
      within(table).getByRole('link', { name: (name) => name.endsWith(completed.account_id) }),
    );
    data.tasks.rows = [listed(data.proposedDetail.task)];
    await userEvent.click(await screen.findByRole('link', { name: /^Next: / }));
    await screen.findByRole('button', { name: 'Approve' });
    const back = within(screen.getByRole('main')).getByRole('link', { name: 'Actions' });
    expect(back).toHaveAttribute('href', expect.stringContaining('sort=newest'));
    await userEvent.click(back);
    await screen.findByRole('table', { name: 'Retention tasks' });
    expect(window.location.search).toContain('sort=newest');
  });

  it('Measure names the task of a link', async () => {
    const data = fx();
    data.links = { ...data.links, associations: [association], total: 1 };
    server.use(...workflowApi([], data));
    await open('/v2/measure?tab=outcomes');
    const list = await screen.findByRole('list', { name: 'Task-outcome links' });
    expect(within(list).getAllByRole('link')[0]).toHaveAttribute(
      'href',
      `${TASK}?id=${completed.task_id}`,
    );
  });
});

describe('in another language', () => {
  it.each(['az', 'ru'] as const)(
    'a call half written stays, and every word of it is in %s',
    async (lang) => {
      const page = await proposal((data) => {
        Object.assign(data.proposedDetail.task, {
          status: 'in_progress',
          next_call_on: '2026-10-30',
        });
        data.proposedDetail.next_statuses = ['completed', 'cancelled'];
        data.proposedDetail.tries = { count: 2, last: { on: '2026-10-29', result: 'call_back' } };
      });
      const [talked, , none] = within(step()).getAllByRole('button');
      await userEvent.click(talked as HTMLElement);
      await userEvent.type(within(step()).getByRole('textbox'), 'Öz sözüm');
      page.speak(lang);
      const read = () => {
        const text = step().textContent;
        expect(text).not.toContain('..');
        expect(page.missing()).toEqual([]);
        if (lang === 'ru') expect(englishWordsIn(text, [])).toEqual([]);
      };
      read();
      expect(talked).toHaveAttribute('aria-pressed', 'true');
      expect(within(step()).getByRole('textbox')).toHaveValue('Öz sözüm');
      await userEvent.click(none as HTMLElement);
      const field = step().querySelector('input[type="date"]') as HTMLInputElement;
      fireEvent.change(field, { target: { value: '' } });
      fireEvent.submit(within(step()).getByRole('textbox').closest('form') as HTMLFormElement);
      expect(within(step()).getByRole('alert')).toBeInTheDocument();
      read();
    },
  );

  it.each(['az', 'ru'] as const)('every word is translated in %s', async (lang) => {
    const page = await proposal();
    await userEvent.click(button('Dismiss'));
    await userEvent.type(screen.getByLabelText('Reason (required)'), 'Öz sözüm');
    page.speak(lang);
    expect(screen.getByRole('textbox')).toHaveValue('Öz sözüm');
    page.speak('en');
    await userEvent.click(button('Keep the task'));
    page.speak(lang);
    expect(page.missing()).toEqual([]);
    if (lang === 'ru') {
      const text = screen.getByRole('main').textContent;
      expect(englishWordsIn(text, ['MRR', 'CSM', 'DEMO', 'ACC', 'Copper', 'Works'])).toEqual([]);
    }
  });
});

describe('with release 1 closed', () => {
  it('the address has no page', async () => {
    await open(`${TASK}?id=${proposed.task_id}`, '');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/no .*page/i);
  });

  it('the list opens the card above it, and an account’s page and Measure lead there', async () => {
    const data = fx();
    data.links = { ...data.links, associations: [association], total: 1 };
    server.use(...workflowApi([], data));
    const { unmount } = await open(`/v2/actions?task=${proposed.task_id}`, '');
    expect(
      await screen.findByRole('region', { name: (name) => name.endsWith(proposed.account_id) }),
    ).toBeInTheDocument();
    expect(window.location.search).toBe(`?task=${proposed.task_id}`);
    const table = await screen.findByRole('table', { name: 'Retention tasks' });
    for (const link of within(table).getAllByRole('link')) {
      expect(link.getAttribute('href')).toMatch(/^\/v2\/actions\?task=/);
    }
    await screen.findByRole('list', { name: 'Task history' });
    unmount();
    await open('/v2/measure', '');
    const links = await screen.findByRole('list', { name: 'Task-outcome links' });
    expect(within(links).queryByRole('link')).toBeNull();
  });
});
