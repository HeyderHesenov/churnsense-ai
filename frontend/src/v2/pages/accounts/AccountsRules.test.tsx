/**
 * Accounts of V2.5 (release 1) against the API's responses: what it asks for, which field each
 * figure is, what a row says of its task, what a plan sends, and that the list is read and
 * keeps its place whatever the workspace answers.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { Lang } from '../../../i18n/lang';
import { renderAt } from '../../../test/render';
import { recordRequests, server } from '../../../test/server';
import type { AccountPage, AccountRow, Indicator } from '../../api';
import {
  ACCOUNTS,
  accountPage,
  accountRow,
  pausedRow,
  renewalIndicator,
  SUMMARY,
  summary,
  v2Answer,
  v2Refuse,
  v2Respond,
  workflowOff,
} from '../../test/v2Api';
import { fx, refuseChange, W, workflowApi, type Sent } from '../../test/workflowApi';

type Data = ReturnType<typeof fx>;
const PAGE = '/v2/accounts';
const [OPEN_TASK] = fx().tasks.rows.filter((task) => task.status === 'proposed') as [
  Data['tasks']['rows'][number],
];

const signal = (code: Indicator['code'], severity: Indicator['severity'] = 'attention') => ({
  ...renewalIndicator(),
  code,
  severity,
});
function row(id: string, over: Partial<AccountRow> & { signals?: Indicator[] } = {}): AccountRow {
  const base = accountRow();
  const { signals = [renewalIndicator()], ...rest } = over;
  return {
    ...base,
    account_id: `DEMO-ACC-${id}`,
    account_name: `Synthetic Test Works #${String(Number(id))}`,
    call_group: 3,
    ...rest,
    assessment: { ...base.assessment, indicators: signals, ...rest.assessment },
  };
}
const quiet = (id: string) =>
  row(id, {
    signals: [],
    call_group: null,
    assessment: { ...accountRow().assessment, level: 'no_signals', indicators: [] },
  });

/** The first page of the calls' order, each group counted over all the pages. */
function calls(over: Partial<AccountPage> = {}): AccountPage {
  return accountPage({
    sort: 'call_order',
    groups: [
      { level: 'attention', call_group: 1, accounts: 33 },
      { level: 'attention', call_group: 2, accounts: 41 },
      { level: 'attention', call_group: 3, accounts: 28 },
      { level: 'attention', call_group: 4, accounts: 82 },
      { level: 'watch', call_group: null, accounts: 79 },
      { level: 'no_signals', call_group: null, accounts: 132 },
      { level: null, call_group: null, accounts: 105 },
    ],
    rows: [
      row('000404', {
        call_group: 1,
        signals: [signal('renewal_due'), signal('sessions_decline')],
      }),
      row('000188', {}),
      quiet('000053'),
      { ...pausedRow(), call_group: null },
    ],
    ...over,
  });
}

async function open(address = PAGE, releases = '1') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../../app/App');
  const { setLanguage } = await import('../../../i18n/lang');
  const { missingMessages } = await import('../../../i18n/translate');
  const page = renderAt(<App />, address);
  return {
    ...page,
    speak: (lang: Lang) => act(() => setLanguage(lang)),
    missing: missingMessages,
  };
}

/** The page with its list, and with a workspace changed by ``change``. */
async function list({
  address = PAGE,
  answer = calls(),
  change = () => undefined,
}: { address?: string; answer?: AccountPage; change?: (data: Data) => void } = {}) {
  const data = fx();
  data.tasks.rows = [];
  change(data);
  const sent: Sent[] = [];
  server.use(
    v2Answer('get', SUMMARY, summary()),
    v2Answer('get', ACCOUNTS, answer),
    ...workflowApi(sent, data),
  );
  const page = await open(address);
  const table = await screen.findByRole('table', { name: 'Accounts' });
  return { ...page, table, data, sent };
}

const rowOf = (name: RegExp) => screen.getByRole('row', { name });
const plan = (n: number) =>
  screen.findByRole('button', { name: `Plan a call with Test Works #${String(n)}` });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the list', () => {
  it('asks for the calls’ order and shows its headings with the API’s own counts', async () => {
    const asked = recordRequests();
    const { table } = await list();
    const query = asked.find((url) => url.pathname === ACCOUNTS);
    expect(query?.searchParams.get('sort')).toBe('call_order');
    // Four headings of the seven: the others have no row on this page.
    expect(
      within(table)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual([
      'Attention Renewal close, and another signal',
      'Attention Renewal close, nothing else',
      'No signals ',
      'Not assessed ',
    ]);
    for (const [heading, accounts] of [
      [/and another signal/, 33],
      [/nothing else/, 28],
      [/^No signals/, 132],
      [/^Not assessed.*accounts/, 105],
    ] as const) {
      expect(rowOf(heading)).toHaveTextContent(`${String(accounts)} accounts`);
    }
  });

  it('writes each row in the API’s values, the name without its first word, the ID in the link', async () => {
    await list({
      answer: calls({
        rows: [
          row('000316', {
            call_group: 1,
            status: 'past_due',
            mrr: '507.75',
            renewal_date: '2026-11-03',
            days_to_renewal: 3,
            signals: [renewalIndicator(), signal('inactivity'), signal('low_active_user_coverage')],
          }),
        ],
      }),
    });
    const account = rowOf(/Test Works #316/);
    expect(account).toHaveTextContent('Mid-Market · Professional services');
    expect(account).toHaveTextContent('No recent activity, few seats in use');
    expect(account).toHaveTextContent('Nov 3, 2026 in 3 days');
    expect(account).toHaveTextContent('€507.75 Past due');
    expect(account).not.toHaveTextContent('Synthetic');
    expect(within(account).getByRole('link', { name: /Test Works #316/ })).toHaveAttribute(
      'href',
      '/v2/account?id=DEMO-ACC-000316',
    );
    // The days are the data's, not the workspace's, and the page says from when.
    expect(screen.getByRole('main')).toHaveTextContent(
      'Days to renewal are counted from October 31, 2026, the date of the data.',
    );
  });

  it('in another order each row names its level, and no heading stands', async () => {
    const { table } = await list({
      address: `${PAGE}?sort=priority`,
      answer: calls({ sort: 'priority', groups: null }),
    });
    expect(within(table).queryAllByRole('heading')).toEqual([]);
    expect(rowOf(/#404/)).toHaveTextContent('AttentionFewer sessions');
    expect(rowOf(/#188/)).toHaveTextContent('AttentionRenewal only');
    expect(rowOf(/#53/)).toHaveTextContent('No signalsNothing');
    expect(rowOf(/Pine Labs/)).toHaveTextContent('Not assessedPaused');
    const order = screen.getByRole('group', { name: 'Order' });
    expect(within(order).getByRole('button', { name: 'Priority' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('offers “Priority” only to an address that has it, and MRR only in one currency', async () => {
    await list();
    const order = screen.getByRole('group', { name: 'Order' });
    expect(within(order).queryByRole('button', { name: 'Priority' })).toBeNull();
    expect(within(order).getByRole('button', { name: 'MRR' })).toBeDisabled();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'EUR' }));
    await user.click(within(order).getByRole('button', { name: 'MRR' }));
    expect(window.location.search).toBe('?currency=EUR&sort=mrr_desc');
    const currency = screen.getByRole('group', { name: 'Currency' });
    await user.click(within(currency).getByRole('button', { name: 'All' }));
    expect(window.location.search).toBe('');
  });
});

describe('the five views and the filters', () => {
  it('count what the summary counts', async () => {
    const answer = summary();
    answer.total_accounts = 499;
    answer.levels = { attention: 181, watch: 78, no_signals: 131 };
    answer.renewals = [{ from_days: 0, to_days: 30, severity: 'attention', accounts: 47 }];
    answer.rule_counts = [{ code: 'payment_past_due', accounts: 43 }];
    server.use(v2Answer('get', ACCOUNTS, calls()), v2Answer('get', SUMMARY, answer), workflowOff());
    await open();
    const views = await screen.findByRole('group', { name: 'View' });
    await waitFor(() => expect(views).toHaveTextContent('499'));
    expect(
      within(views)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      '499All accountsin this demo',
      '181Attentiona rule asks for a look now',
      '47Renew within 30 daysby their renewal date',
      '43Payment past duean invoice is not paid',
      '131No signalsno rule fired',
    ]);
  });

  it('set their own keys and leave the other filters', async () => {
    await list({ address: `${PAGE}?currency=EUR&sort=renewal_asc&page=3` });
    const user = userEvent.setup();
    const view = (name: RegExp) =>
      within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name });
    await user.click(view(/Payment past due/));
    expect(window.location.search).toBe('?currency=EUR&sort=renewal_asc&status=past_due');
    expect(view(/Payment past due/)).toHaveAttribute('aria-pressed', 'true');
    await user.click(view(/Renew within/));
    expect(window.location.search).toBe('?currency=EUR&sort=renewal_asc&renewal_within_days=30');
    await user.click(view(/All accounts/));
    expect(window.location.search).toBe('?currency=EUR&sort=renewal_asc');
  });

  it('says how many filters it does not show, and shows them on request', async () => {
    await list({ address: `${PAGE}?level=watch&renewal_within_days=45&segment=smb` });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'More filters (3 on)' }));
    expect(screen.getByRole('button', { name: 'Fewer filters (3 on)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '45 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Watch/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', { name: /Segment/ })).toHaveValue('SMB');
  });

  it('a segment typed by its name in the language is asked for, and addressed, by the API’s value', async () => {
    const asked = recordRequests();
    const { speak } = await list();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    speak('az');
    const field = document.querySelector<HTMLInputElement>('main input[maxlength="64"]');
    if (!field) throw new Error('no field for the segment');
    await user.type(field, 'Kiçik biznes');
    await waitFor(() => expect(window.location.search).toBe('?segment=SMB'));
    await waitFor(() =>
      expect(
        asked
          .filter((url) => url.pathname === ACCOUNTS)
          .at(-1)
          ?.searchParams.get('segment'),
      ).toBe('SMB'),
    );
    expect(field).toHaveValue('Kiçik biznes');
  });

  it('“/” goes to the search, but not from a field nor with Ctrl, Cmd or Alt', async () => {
    await list();
    const user = userEvent.setup();
    const search = screen.getByRole('searchbox', { name: 'Search ID or name' });
    expect(search).toHaveAttribute('aria-keyshortcuts', '/');
    for (const key of ['{Control>}/{/Control}', '{Meta>}/{/Meta}', '{Alt>}/{/Alt}']) {
      await user.keyboard(key);
      expect(search).not.toHaveFocus();
    }
    await user.keyboard('/');
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
    await user.keyboard('/');
    expect(search).toHaveValue('/');
  });
});

describe('the task of a row', () => {
  const tasks = (data: Data, ...rows: Partial<Data['tasks']['rows'][number]>[]) => {
    data.tasks.rows = rows.map((r) => ({
      ...OPEN_TASK,
      account_id: 'DEMO-ACC-000404',
      ...r,
    }));
  };

  it('is asked for once for the whole list, the open ones only', async () => {
    const asked = recordRequests();
    await list();
    await plan(404);
    const queries = asked.filter((url) => url.pathname === `${W}/tasks`);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.searchParams.getAll('status')).toEqual([
      'proposed',
      'approved',
      'in_progress',
    ]);
    expect(queries[0]?.searchParams.get('page_size')).toBe('100');
    expect(asked.filter((url) => url.pathname.endsWith('/playbooks'))).toEqual([]);
  });

  it('is the nearest of several, with its day or its status', async () => {
    await list({
      change: (data) =>
        tasks(
          data,
          { task_id: 'far', status: 'proposed', due_date: '2026-11-20', next_call_on: null },
          {
            task_id: 'near',
            status: 'in_progress',
            due_date: '2026-11-30',
            next_call_on: '2026-11-04',
          },
          {
            task_id: 'other',
            account_id: 'DEMO-ACC-000188',
            status: 'approved',
            next_call_on: null,
          },
        ),
    });
    const link = await screen.findByRole('link', { name: /open the task: Test Works #404/ });
    expect(link).toHaveTextContent('Call Nov 4, 2026');
    expect(link).toHaveAttribute('href', '/v2/actions/task?id=near');
    expect(
      screen.getByRole('link', { name: 'Approved, open the task: Test Works #188' }),
    ).toHaveAttribute('href', '/v2/actions/task?id=other');
  });

  it('is not offered where no rule fired or none applies, and the row says so', async () => {
    await list();
    await plan(404);
    for (const name of [/#53/, /Pine Labs/]) {
      expect(rowOf(name)).toHaveTextContent('Nothing to plan from');
      expect(within(rowOf(name)).queryByRole('button')).toBeNull();
    }
  });

  it('cannot start from evidence that is too old', async () => {
    await list({
      change: (data) => {
        data.status.evidence = { ...data.status.evidence, stale: true, age_days: 31 };
      },
    });
    await waitFor(() => expect(rowOf(/#404/)).toHaveTextContent('Data too old'));
    expect(screen.queryByRole('button', { name: /Plan a call/ })).toBeNull();
    expect(screen.getByText(/more than 30 days old, so no new task starts/)).toBeVisible();
  });

  it('never holds the list back, nor takes the way to plan when it fails', async () => {
    let answer: (response: Response) => void = () => undefined;
    server.use(
      v2Answer('get', SUMMARY, summary()),
      v2Answer('get', ACCOUNTS, calls()),
      http.get(`${W}/tasks`, () => new Promise<Response>((resolve) => (answer = resolve)), {
        once: true,
      }),
      ...workflowApi(),
    );
    const asked = recordRequests();
    await open();
    await screen.findByRole('table', { name: 'Accounts' });
    await waitFor(() => expect(asked.some((url) => url.pathname === `${W}/tasks`)).toBe(true));
    expect(screen.queryByRole('button', { name: /Plan a call/ })).toBeNull();
    answer(HttpResponse.json({ error: 'invalid', detail: 'x', problems: [] }, { status: 400 }));
    await plan(404);
    expect(screen.getByText('The tasks could not be loaded.')).toBeVisible();
  });

  it('is no part of a preview whose workflow is off', async () => {
    server.use(
      v2Answer('get', SUMMARY, summary()),
      v2Answer('get', ACCOUNTS, calls()),
      workflowOff(),
    );
    await open();
    const table = await screen.findByRole('table', { name: 'Accounts' });
    await waitFor(() => expect(within(table).getAllByRole('columnheader')).toHaveLength(4));
    expect(screen.queryByText('Nothing to plan from')).toBeNull();
    expect(screen.queryByRole('button', { name: /Plan a call/ })).toBeNull();
  });
});

describe('a plan', () => {
  const several = (data: Data) => {
    const [first] = data.accountPlaybooks.applicable;
    if (!first) throw new Error('no playbook in the fixtures');
    data.accountPlaybooks.applicable = [
      first,
      {
        ...first,
        playbook: {
          ...first.playbook,
          playbook_id: 'payment_resolution',
          title: 'Payment resolution',
        },
      },
    ];
  };

  it('is filled in, keeps the keyboard, and sends what was chosen', async () => {
    const { sent, data } = await list({ change: several });
    const user = userEvent.setup();
    await user.click(await plan(404));
    const form = screen.getByRole('group', { name: 'Plan a call with Test Works #404' });
    const playbook = await within(form).findByRole('combobox', { name: 'Playbook' });
    expect(playbook).toHaveFocus();
    expect(playbook).toHaveDisplayValue('Payment resolution');
    expect(within(form).getByRole('combobox', { name: 'Assignee' })).toHaveDisplayValue(
      'Nobody yet',
    );
    // The row renews today, 31 October: no day before it is left.
    expect(within(form).getByLabelText('Due date')).toHaveValue('2026-10-31');
    await user.selectOptions(playbook, 'Renewal readiness');
    // The list is read again once the task is there.
    data.tasks.rows = [{ ...OPEN_TASK, account_id: 'DEMO-ACC-000404' }];
    await user.click(within(form).getByRole('button', { name: 'Plan a call' }));
    const link = await screen.findByRole('link', { name: /open the task: Test Works #404/ });
    expect(sent).toEqual([
      {
        method: 'POST',
        path: `${W}/tasks`,
        body: {
          account_id: 'DEMO-ACC-000404',
          playbook_id: 'renewal_readiness',
          assignee_id: null,
          due_date: '2026-10-31',
        },
      },
    ]);
    expect(screen.queryByRole('group', { name: /Plan a call with/ })).toBeNull();
    expect(link).toHaveFocus();
    expect(screen.getByText(/The call is planned/)).toBeInTheDocument();
  });

  it('is sent by Enter from the first field, once', async () => {
    const { sent } = await list();
    const user = userEvent.setup();
    await user.click(await plan(188));
    // One playbook: no list of it, and the first field is the next one.
    const assignee = await screen.findByRole('combobox', { name: 'Assignee' });
    expect(assignee).toHaveFocus();
    expect(screen.queryByRole('combobox', { name: 'Playbook' })).toBeNull();
    expect(screen.getByText('Renewal readiness')).toBeVisible();
    // Twice before the page is drawn again, then once more.
    const form = assignee.closest('form') as HTMLFormElement;
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('link', { name: 'Open task' })).toBeVisible();
    expect(sent).toHaveLength(1);
  });

  it('tells the row once it is made, also when the account answers first', async () => {
    const { data } = await list();
    const user = userEvent.setup();
    await user.click(await plan(404));
    await screen.findByRole('combobox', { name: 'Assignee' });
    data.accountPlaybooks.tasks = [{ ...OPEN_TASK, account_id: 'DEMO-ACC-000404' }];
    data.tasks.rows = data.accountPlaybooks.tasks as Data['tasks']['rows'];
    let last: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (last = resolve));
    server.use(
      http.get(`${W}/tasks`, async () => {
        await gate;
        return HttpResponse.json(data.tasks);
      }),
    );
    const asked = recordRequests();
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(asked.some((url) => url.pathname.endsWith('/playbooks'))).toBe(true),
    );
    // The form neither goes nor tells of a second task while the list is on its way.
    await expect(
      screen.findByText('This account already has an open task.', {}, { timeout: 200 }),
    ).rejects.toThrow();
    last();
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /^Proposed, open the task/ })).toHaveFocus(),
    );
  });

  it('is left with Escape or Cancel, and the button has the focus again', async () => {
    const { sent } = await list();
    const user = userEvent.setup();
    const button = await plan(404);
    await user.click(button);
    await screen.findByRole('combobox', { name: 'Assignee' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: 'Assignee' })).toBeNull();
    expect(button).toHaveFocus();
    await user.click(button);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(button).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('says why the API refused it, and keeps what was chosen', async () => {
    await list();
    server.use(refuseChange('/tasks', 409, 'duplicate_open_task'));
    const user = userEvent.setup();
    await user.click(await plan(404));
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Assignee' }),
      'Demo CSM 2 (fictional)',
    );
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/open task/i);
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveDisplayValue(
      'Demo CSM 2 (fictional)',
    );
  });

  it('refuses a day before today before anything is sent', async () => {
    const { sent } = await list();
    const user = userEvent.setup();
    await user.click(await plan(404));
    const day = await screen.findByLabelText('Due date');
    await user.clear(day);
    await user.type(day, '2026-10-30');
    await user.click(screen.getByRole('button', { name: 'Plan a call' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a day, today or later.');
    expect(day).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('leads to a task the list did not hold instead of asking for a second', async () => {
    const { sent } = await list({
      change: (data) => {
        const [first] = data.accountPlaybooks.applicable;
        if (first) first.open_task_id = 'beyond-the-hundred';
      },
    });
    const user = userEvent.setup();
    await user.click(await plan(404));
    expect(await screen.findByText('This account already has an open task.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open task' })).toHaveAttribute(
      'href',
      '/v2/actions/task?id=beyond-the-hundred',
    );
    expect(sent).toEqual([]);
  });
});

describe('without a list', () => {
  it('says what found no account, and clears it', async () => {
    server.use(
      v2Answer('get', SUMMARY, summary()),
      v2Respond('get', ACCOUNTS, (request) =>
        new URL(request.url).searchParams.has('q')
          ? calls({ total: 0, pages: 0, rows: [] })
          : calls(),
      ),
      ...workflowApi(),
    );
    await open(`${PAGE}?level=attention&q=nobody`);
    expect(await screen.findByRole('heading', { name: 'No account matches' })).toBeVisible();
    expect(screen.getByText(/No account under “Attention” matches/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Clear the filters' }));
    expect(window.location.search).toBe('');
    expect(await screen.findByRole('table', { name: 'Accounts' })).toBeVisible();
  });

  it('shows the API’s reasons for a refused filter, and tries again after a failure', async () => {
    server.use(
      v2Answer('get', SUMMARY, summary()),
      ...workflowApi(),
      v2Refuse('get', ACCOUNTS, 422, 'invalid_request', ['page is past the last page.']),
    );
    await open(`${PAGE}?page=99`);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The server refused these filters.');
    expect(alert).toHaveTextContent('page is past the last page.');
  });

  it('tries again after a failure', async () => {
    server.use(
      v2Answer('get', SUMMARY, summary()),
      ...workflowApi(),
      v2Refuse('get', ACCOUNTS, 400, 'bad'),
    );
    await open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed.');
    server.use(v2Answer('get', ACCOUNTS, calls()));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Accounts' })).toBeVisible();
    expect(screen.getByText('Accounts', { selector: 'h1 *' })).toHaveFocus();
  });
});

it('is told whole in Azerbaijani and Russian', async () => {
  const { speak, missing } = await list({ address: `${PAGE}?segment=smb` });
  const user = userEvent.setup();
  await user.click(await plan(404));
  await screen.findByRole('combobox', { name: 'Assignee' });
  await user.click(screen.getByRole('button', { name: /More filters/ }));
  for (const lang of ['az', 'ru'] as const) {
    speak(lang);
    expect(missing(), lang).toEqual([]);
  }
});

it('with the release closed is the page as it was', async () => {
  server.use(v2Answer('get', SUMMARY, summary()), v2Answer('get', ACCOUNTS, accountPage()));
  const asked = recordRequests();
  await open(PAGE, '');
  expect(await screen.findByRole('table')).toBeVisible();
  expect(screen.queryByRole('group', { name: 'View' })).toBeNull();
  const query = asked.find((url) => url.pathname === ACCOUNTS);
  expect(query?.searchParams.get('sort')).toBe('priority');
});
