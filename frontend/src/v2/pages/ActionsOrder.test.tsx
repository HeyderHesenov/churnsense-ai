/**
 * Actions in the order of work (V2.5, release 1): the open tasks by due date, the finished
 * ones after them and only on demand, what is overdue said in words, one assignee's tasks,
 * and "Newest first" as before. The API here filters, orders and pages as the real one does
 * (``workflow.py``), so a test sees the rows a wrong request would bring.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { delay, type JsonBodyType } from 'msw';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { fx, W, workflowApi } from '../test/workflowApi';
import type { TaskRow, TaskStatus } from '../workflow/api';

const OPEN = ['proposed', 'approved', 'in_progress'];
const FINISHED = ['completed', 'dismissed', 'cancelled'];

/** The fixture's tasks with these due dates, and the workspace's date. */
function workspace(
  today: string,
  tasks: [status: TaskStatus, due: string | null][],
  change: (rows: TaskRow[]) => void = () => undefined,
) {
  const data = fx();
  data.status.clock.today = today;
  const [first] = data.tasks.rows;
  if (!first) throw new Error('the fixture has no task');
  const rows: TaskRow[] = tasks.map(([status, due], n) => ({
    ...first,
    task_id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    account_id: `ACC-${String(n)}`,
    account_name: `Synthetic Ember Works #${String(n)}`,
    status,
    due_date: due,
    assignee_id: data.status.assignees[n % 2]?.member_id ?? null,
    next_call_on: null,
    agreed: false,
    last_contact: null,
    created: { ...first.created, at: `2026-10-${String(10 + n)}T09:00:00Z` },
  }));
  change(rows);
  const day = (row: TaskRow) => row.next_call_on ?? row.due_date ?? '9999';
  const late = (row: TaskRow) => OPEN.includes(row.status) && day(row) < today;
  data.counts.agreed = rows.filter((row) => row.agreed).length;
  data.counts.overdue = rows.filter(late).length;
  for (const status of [...OPEN, ...FINISHED] as TaskStatus[]) {
    data.counts[status] = rows.filter((row) => row.status === status).length;
  }
  data.counts.total = rows.length;
  server.use(
    http.get(`${W}/tasks`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const statuses = query.getAll('status');
      const assignee = query.get('assignee_id');
      const size = Number(query.get('page_size') ?? 25);
      const newest = query.get('sort') === 'created_desc';
      const found = rows
        .filter((row) => statuses.length === 0 || statuses.includes(row.status))
        .filter((row) => assignee === null || row.assignee_id === assignee)
        .filter((row) => query.get('agreed') === null || row.agreed)
        .filter((row) => query.get('overdue') === null || late(row))
        .filter((row) => query.get('to_continue') === null || late(row) || row.next_call_on)
        .sort((a, b) =>
          newest
            ? b.created.at.localeCompare(a.created.at)
            : query.get('sort') === 'call_day_asc'
              ? day(a).localeCompare(day(b))
              : (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'),
        );
      const pages = Math.max(1, Math.ceil(found.length / size));
      const page = Math.min(Number(query.get('page') ?? 1), pages);
      return HttpResponse.json({
        ...data.tasks,
        total: found.length,
        page,
        page_size: size,
        pages,
        rows: found.slice((page - 1) * size, page * size),
      } as JsonBodyType);
    }),
    ...workflowApi([], data),
  );
  return data;
}

const MIXED: [TaskStatus, string | null][] = [
  ['completed', '2026-11-01'],
  ['proposed', '2026-11-17'],
  ['approved', '2026-11-10'],
  ['in_progress', '2026-11-09'],
  ['dismissed', '2026-11-02'],
  ['proposed', null],
];

async function actions(releases: string, address = '/v2/actions') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../app/App');
  return renderAt(<App />, address);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const list = (name = 'Retention tasks') => screen.findByRole('table', { name });
const accounts = (table: HTMLElement) =>
  within(table)
    .getAllByRole('rowheader')
    // The account's name stands first, its ID (in the closed release the only text) last.
    .map((cell) => /ACC-\d+$/.exec(cell.textContent)?.[0]);
const row = (table: HTMLElement, account: string) =>
  within(table)
    .getByRole('rowheader', { name: (name) => name.endsWith(account) })
    .closest('[role="row"], tr');
const listRequests = (seen: URL[]) =>
  seen.filter((url) => url.pathname === `${W}/tasks` && !url.searchParams.has('to_continue'));

describe('Actions in the order of work', () => {
  /** ACC-1 was asked to be called back, nobody answered at ACC-2, ACC-3 is just late. */
  const called = (rows: TaskRow[]) => {
    Object.assign(rows[1] ?? {}, {
      status: 'in_progress',
      next_call_on: '2026-11-10',
      agreed: true,
      last_contact: { on: '2026-11-05', result: 'call_back', said: null },
    });
    Object.assign(rows[2] ?? {}, {
      status: 'in_progress',
      next_call_on: '2026-11-11',
      last_contact: { on: '2026-11-06', result: 'no_answer', said: null },
    });
  };

  it('opens with the open tasks by due date, and asks for no finished one', async () => {
    workspace('2026-11-10', MIXED);
    const seen = recordRequests();
    await actions('1');
    expect(accounts(await list())).toEqual(['ACC-3', 'ACC-2', 'ACC-1', 'ACC-5']);
    expect(listRequests(seen).map((url) => url.searchParams.getAll('status'))).toEqual([OPEN]);
    expect(screen.queryByRole('table', { name: 'Finished tasks' })).toBeNull();
  });

  it('shows the finished tasks after the open ones when asked, and hides them again', async () => {
    workspace('2026-11-10', MIXED);
    await actions('1');
    const open = await list();
    await userEvent.click(screen.getByRole('button', { name: 'Show finished tasks (2)' }));
    const finished = await list('Finished tasks');
    expect(accounts(finished)).toEqual(['ACC-0', 'ACC-4']);
    expect(open.compareDocumentPosition(finished)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(screen.getByRole('button', { name: 'Hide finished tasks' }));
    expect(screen.queryByRole('table', { name: 'Finished tasks' })).toBeNull();
  });

  it('says in words how many days a task is overdue on the workspace’s date', async () => {
    workspace('2026-11-10', MIXED);
    await actions('1');
    const open = await list();
    expect(row(open, 'ACC-3')).toHaveTextContent('Nov 9, 2026 1 day overdue');
    // Due today, due later, and no due date at all: not overdue.
    for (const account of ['ACC-2', 'ACC-1', 'ACC-5']) {
      expect(row(open, account)).not.toHaveTextContent('overdue');
    }
    // A finished task is never overdue, however old its date.
    await userEvent.click(screen.getByRole('button', { name: /^Show finished tasks/ }));
    expect(await list('Finished tasks')).not.toHaveTextContent('overdue');
  });

  it('counts the days from the workspace’s date, not from the clock of the computer', async () => {
    workspace('2026-11-17', MIXED);
    await actions('1');
    const open = await list();
    expect(row(open, 'ACC-3')).toHaveTextContent('8 days overdue');
    expect(row(open, 'ACC-2')).toHaveTextContent('7 days overdue');
    expect(row(open, 'ACC-1')).not.toHaveTextContent('overdue');
  });

  it('keeps one assignee’s tasks, open and finished, and leaves out counts of everybody', async () => {
    const data = workspace('2026-11-10', MIXED);
    const seen = recordRequests();
    await actions('1');
    await list();
    const [first] = data.status.assignees;
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Assignee' }),
      first?.display_name ?? '',
    );
    await waitFor(async () => expect(accounts(await list())).toEqual(['ACC-2']));
    expect(listRequests(seen).at(-1)?.searchParams.get('assignee_id')).toBe(first?.member_id);
    expect(screen.getByRole('button', { name: 'Proposed' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show finished tasks' }));
    expect(accounts(await list('Finished tasks'))).toEqual(['ACC-0', 'ACC-4']);
  });

  it('"Newest first" is the one list of before: every status, by the day proposed', async () => {
    workspace('2026-11-10', MIXED);
    const seen = recordRequests();
    await actions('1');
    await list();
    await userEvent.click(screen.getByRole('button', { name: 'Newest first' }));
    await waitFor(async () =>
      expect(accounts(await list())).toEqual([
        'ACC-5',
        'ACC-4',
        'ACC-3',
        'ACC-2',
        'ACC-1',
        'ACC-0',
      ]),
    );
    const last = listRequests(seen).at(-1)?.searchParams;
    expect(last?.get('sort')).toBe('created_desc');
    expect(last?.getAll('status')).toEqual([]);
    expect(row(await list(), 'ACC-3')).toHaveTextContent('1 day overdue');
    expect(screen.queryByRole('button', { name: /finished tasks/ })).toBeNull();
  });

  it('a status chosen shows its tasks at once, an open one without the finished', async () => {
    workspace('2026-11-10', MIXED);
    await actions('1');
    await list();
    await userEvent.click(screen.getByRole('button', { name: 'Proposed 2' }));
    await waitFor(async () => expect(accounts(await list())).toEqual(['ACC-1', 'ACC-5']));
    expect(screen.queryByRole('button', { name: /finished tasks/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Completed 1' }));
    expect(accounts(await list('Finished tasks'))).toEqual(['ACC-0']);
    await userEvent.click(screen.getByRole('button', { name: 'Proposed 2' }));
    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Retention tasks' })).toBeNull(),
    );
    expect(accounts(await list('Finished tasks'))).toEqual(['ACC-0']);
  });

  it('pages the open and the finished tasks apart', async () => {
    workspace('2026-11-10', [
      ...Array.from({ length: 26 }, (): [TaskStatus, string] => ['proposed', '2026-11-20']),
      ...Array.from({ length: 26 }, (): [TaskStatus, string] => ['completed', '2026-11-20']),
    ]);
    await actions('1', '/v2/actions?finished=shown&fpage=2');
    expect(accounts(await list())).toHaveLength(25);
    expect(accounts(await list('Finished tasks'))).toHaveLength(1);
  });

  it('says that no open task is left, and that no task fits what was chosen', async () => {
    workspace('2026-11-10', [['completed', '2026-11-01']]);
    const { unmount } = await actions('1');
    expect(await screen.findByText('No open task left')).toBeInTheDocument();
    unmount();
    await actions('1', '/v2/actions?status=approved');
    expect(await screen.findByText('No task fits the filters chosen.')).toBeInTheDocument();
  });

  it('on a phone the order and the statuses wait behind "More filters", which counts them', async () => {
    workspace('2026-11-10', MIXED);
    await actions('1', '/v2/actions?status=proposed');
    await list();
    const more = screen.getByRole('button', { name: 'More filters (1 on)' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Fewer filters (1 on)' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('lets the order by amount go with its currency when the filters are cleared', async () => {
    workspace('2026-10-31', [['proposed', '2026-11-06']]);
    const user = userEvent.setup();
    await actions('1', '/v2/actions?currency=GBP&sort=mrr&calls=overdue');
    await user.click(await screen.findByRole('button', { name: 'Clear the filters' }));
    expect(await screen.findByRole('link', { name: /Ember Works #0/ })).toBeVisible();
    expect(window.location.search).toBe('');
  });

  it('tells no day of a workspace that has ended', async () => {
    workspace('2026-11-07', [['proposed', '2026-11-13']]);
    const user = userEvent.setup();
    await actions('1');
    const line = await screen.findByRole('note', { name: 'About this data' });
    await waitFor(() => expect(line).toHaveTextContent('Today in this demo: Nov 7, 2026'));
    const gone = () => HttpResponse.json({ detail: 'gone' }, { status: 404 });
    server.use(http.get(`${W}/status`, gone), http.post(`${W}/clock/advance`, gone));
    await user.click(await screen.findByRole('button', { name: '1 day' }));
    await waitFor(() => expect(line).not.toHaveTextContent('Today in this demo'));
    expect(line).toHaveTextContent('paying accounts');
  });

  it('reads an order or a person it does not know as none chosen', async () => {
    workspace('2026-11-10', MIXED);
    const seen = recordRequests();
    await actions('1', '/v2/actions?sort=mrr&assignee=00000000-0000-4000-8000-0000000000ff');
    expect(accounts(await list())).toEqual(['ACC-3', 'ACC-2', 'ACC-1', 'ACC-5']);
    expect(listRequests(seen)[0]?.searchParams.has('assignee_id')).toBe(false);
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveDisplayValue('Everyone');
  });

  it.each(['az', 'ru'] as const)('leaves no English in %s', async (lang) => {
    // Every way a call can have gone, and every word said about its day.
    workspace('2026-11-17', MIXED, (rows) => {
      called(rows);
      Object.assign(rows[3] ?? {}, {
        last_contact: { on: '2026-11-04', result: 'talked', said: 'plans_to_leave' },
      });
    });
    const { container } = await actions('1', '/v2/actions?finished=shown');
    await list('Finished tasks');
    await screen.findByRole('list', { name: 'Continue these first' });
    // The app was loaded afresh, and its language with it.
    const { expectNothingUntranslated, useLanguageInTest } = await import('../../test/i18n');
    useLanguageInTest(lang);
    expect(container).toHaveTextContent(
      lang === 'az' ? 'Vaxtı 8 gün keçib' : 'Просрочено на 8 дней',
    );
    expectNothingUntranslated();
    useLanguageInTest('en');
  });

  it('orders by the day of the next call, and says who gave it', async () => {
    workspace('2026-11-10', MIXED, called);
    const seen = recordRequests();
    await actions('1');
    const open = await list();
    expect(accounts(open)).toEqual(['ACC-3', 'ACC-1', 'ACC-2', 'ACC-5']);
    expect(listRequests(seen)[0]?.searchParams.get('sort')).toBe('call_day_asc');
    expect(row(open, 'ACC-1')).toHaveTextContent('Today agreed with the customer');
    expect(row(open, 'ACC-2')).toHaveTextContent('Nov 11, 2026 to try again');
    expect(row(open, 'ACC-3')).not.toHaveTextContent(/agreed|try again/);
  });

  it('puts above the list what to continue first, with what happened last time', async () => {
    workspace('2026-11-10', MIXED, called);
    await actions('1');
    const first = await screen.findByRole('list', { name: 'Continue these first' });
    expect(
      within(first)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringMatching(/^Ember Works #3.*Not called yetNov 9, 2026, overdue$/),
      expect.stringMatching(/^Ember Works #1.*Asked to call back, Nov 5, 2026Today$/),
      expect.stringMatching(/^Ember Works #2.*No answer, Nov 6, 2026Nov 11, 2026$/),
    ]);
    expect(within(first).getAllByRole('link')[0]).toHaveAttribute(
      'href',
      '/v2/actions/task?id=00000000-0000-4000-8000-000000000003',
    );
    // Beside one person's tasks it would be everybody's.
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Assignee' }),
      'Demo CSM 1 (fictional)',
    );
    expect(screen.queryByRole('list', { name: 'Continue these first' })).toBeNull();
  });

  it('comes with the rows below it, never after them, and is asked for beside them', async () => {
    workspace('2026-11-10', MIXED, called);
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.get(`${W}/tasks`, async ({ request }) => {
        if (new URL(request.url).searchParams.has('to_continue')) await held;
      }),
    );
    const seen = recordRequests();
    await actions('1');
    await waitFor(() => expect(listRequests(seen)).toHaveLength(1));
    await act(() => delay(200)); // the rows' own answer is in by now
    expect(screen.queryByRole('table')).toBeNull();
    answer();
    await list();
    expect(screen.getByRole('list', { name: 'Continue these first' })).toBeInTheDocument();
  });

  it('is not there when nothing is to be continued', async () => {
    workspace('2026-11-01', MIXED);
    await actions('1');
    await list();
    await waitFor(() => expect(screen.queryByText('Continue these first')).toBeNull());
  });

  it.each([
    [/^Agreed calls\s*1$/, 'agreed', ['ACC-1']],
    [/^Overdue\s*1$/, 'overdue', ['ACC-3']],
  ])('%s shows exactly those, by the API’s count', async (name, key, found) => {
    workspace('2026-11-10', MIXED, called);
    const seen = recordRequests();
    await actions('1');
    await list();
    await userEvent.click(screen.getByRole('button', { name }));
    await waitFor(async () => expect(accounts(await list())).toEqual(found));
    expect(listRequests(seen).at(-1)?.searchParams.get(key)).toBe('true');
    expect(window.location.search).toContain(`calls=${key}`);
    expect(screen.queryByRole('button', { name: /finished tasks/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name }));
    await waitFor(async () => expect(accounts(await list())).toHaveLength(4));
  });

  it('an agreed call and a finished status leave each other, never an empty page', async () => {
    workspace('2026-11-10', MIXED, called);
    // Only an address can name both: a finished task is never an agreed call.
    await actions('1', '/v2/actions?calls=agreed&status=completed');
    expect(accounts(await list())).toEqual(['ACC-1']);
    const completed = screen.getByRole('button', { name: /^Completed/ });
    expect(completed).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(completed);
    expect(accounts(await list('Finished tasks'))).toEqual(['ACC-0']);
    expect(window.location.search).not.toContain('calls=');
    await userEvent.click(screen.getByRole('button', { name: /^Agreed calls/ }));
    expect(accounts(await list())).toEqual(['ACC-1']);
    expect(completed).toHaveAttribute('aria-pressed', 'false');
  });

  it('with the release closed the page is the one of before', async () => {
    workspace('2026-11-17', MIXED);
    const seen = recordRequests();
    await actions('', '/v2/actions?sort=due&assignee=x&finished=shown');
    expect(accounts(await list())).toHaveLength(6);
    const [only, ...more] = listRequests(seen);
    expect(more).toEqual([]);
    expect(only?.searchParams.get('sort')).toBe('created_desc');
    expect(document.body).not.toHaveTextContent('overdue');
    expect(screen.queryByRole('button', { name: /Newest first|filters|finished/ })).toBeNull();
  });
});
