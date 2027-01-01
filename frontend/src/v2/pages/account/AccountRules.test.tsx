/**
 * Account of V2.5 (release 1) against the API's response: the sentence at the top, each
 * signal on its rule's scale, what stands when an account is canceled, not assessed or not
 * there, what has changed, and the call with the account's tasks.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Lang } from '../../../i18n/lang';
import { renderAt } from '../../../test/render';
import { recordRequests, server } from '../../../test/server';
import type { AccountDetail, Assessment, Indicator } from '../../api';
import {
  ACCOUNT,
  accountDetail,
  renewalIndicator,
  v2Answer,
  v2Refuse,
  workflowOff,
} from '../../test/v2Api';
import { fx, W, workflowApi, type Sent } from '../../test/workflowApi';
import { change } from './Changed';

type Data = ReturnType<typeof fx>;
const PAGE = '/v2/account';
const HERE = `${PAGE}?id=DEMO-ACC-000188`;
const [OPEN_TASK] = fx().tasks.rows.filter((task) => task.status === 'proposed') as [
  Data['tasks']['rows'][number],
];

async function open(address = HERE, releases = '1') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../../app/App');
  const { setLanguage } = await import('../../../i18n/lang');
  const { missingMessages } = await import('../../../i18n/translate');
  return {
    ...renderAt(<App />, address),
    speak: (lang: Lang) => act(() => setLanguage(lang)),
    missing: missingMessages,
  };
}

async function account(
  edit: (detail: AccountDetail) => void = () => undefined,
  change: (data: Data) => void = () => undefined,
) {
  const detail = accountDetail();
  edit(detail);
  const data = fx();
  change(data);
  const sent: Sent[] = [];
  server.use(v2Answer('get', ACCOUNT, detail), ...workflowApi(sent, data));
  const page = await open();
  await screen.findByRole('region', { name: 'What the rules see' });
  return { ...page, data, sent };
}

const main = () => screen.getByRole('main');
const headline = () => main().querySelector('h2');
const region = (name: string) => screen.getByRole('region', { name });
const only = (indicator: Partial<Indicator>) => (detail: AccountDetail) => {
  detail.assessment.indicators = [{ ...renewalIndicator(), ...indicator }];
};
const fact = (term: string) =>
  within(region('Contract and use')).getByText(term, { selector: 'dt' }).nextElementSibling;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the sentence at the top', () => {
  it.each<[Partial<Indicator>, string]>([
    [{ observed: '10' }, 'The contract renews in 10 days.'],
    [{ observed: '1' }, 'The contract renews tomorrow.'],
    [{ observed: '0' }, 'The contract renews today.'],
    [{ code: 'payment_past_due', observed: null, unit: null }, 'An invoice is not paid.'],
    [{ code: 'inactivity', observed: '53' }, 'No user has been active for 53 days.'],
    [{ code: 'sessions_decline', observed: '45.3', unit: 'percent' }, 'Sessions fell by 45.3%.'],
    [
      { code: 'key_actions_decline', observed: '30.0', unit: 'percent' },
      'Key actions fell by 30.0%.',
    ],
    [
      { code: 'low_active_user_coverage', observed: '8.1', unit: 'percent' },
      '8.1% of the seats are in use.',
    ],
  ])('says the strongest signal in words: %o', async (indicator, sentence) => {
    await account(only(indicator));
    expect(headline()).toHaveTextContent(sentence);
    expect(main()).toHaveTextContent('No other rule fired.');
    expect(main()).toHaveTextContent('as of October 31, 2026, the date of the data');
  });

  it('names the other signals under it, in the API’s order', async () => {
    await account((detail) => {
      detail.assessment.indicators = [
        renewalIndicator(),
        { ...renewalIndicator(), code: 'low_active_user_coverage' },
        { ...renewalIndicator(), code: 'sessions_decline' },
      ];
    });
    expect(headline()).toHaveTextContent('The contract renews today.');
    expect(main()).toHaveTextContent('The rules also see: few seats in use, fewer sessions.');
  });

  it('says that no rule fired, and claims six rules only when six were checked', async () => {
    const quiet = (detail: AccountDetail, skipped: Assessment['rules_not_applied']) => {
      Object.assign(detail.assessment, {
        level: 'no_signals',
        indicators: [],
        rules_not_applied: skipped,
      });
    };
    const first = await account((detail) => quiet(detail, []));
    expect(headline()).toHaveTextContent('No rule fired here.');
    expect(main()).toHaveTextContent('inside the limits of the six rules');
    first.unmount();
    await account((detail) =>
      quiet(detail, [{ rule: 'sessions_decline', reason: 'No earlier snapshot.' }]),
    );
    expect(main()).not.toHaveTextContent('six rules');
    expect(main()).toHaveTextContent('Fewer sessions, not checked: No earlier snapshot.');
  });

  it.each([
    ['trialing', 'The account is on a trial, so the rules do not assess it.'],
    ['paused', 'The account is paused, so the rules do not assess it.'],
    ['canceled', 'The account is canceled, so the rules do not assess it.'],
  ] as const)('of an account that is %s', async (status, sentence) => {
    await account((detail) => {
      detail.subscription.status = status;
      Object.assign(detail.assessment, {
        eligibility: 'not_assessed',
        level: null,
        indicators: [],
        not_assessed_reason: 'Not under these rules.',
      });
    });
    expect(headline()).toHaveTextContent(sentence);
    expect(region('What the rules see')).toHaveTextContent('Not under these rules.');
    expect(region('What the rules see')).not.toHaveTextContent('No signal from');
  });
});

describe('what the rules see', () => {
  const marker = () => region('What the rules see').querySelector('line')?.getAttribute('x1');

  it.each<[Partial<Indicator>, string]>([
    [{ observed: '45' }, '50'],
    [{ observed: '0' }, '0.6'],
    [
      {
        code: 'inactivity',
        observed: '30',
        rule: 'Attention when no user has been active for 30 days or more; watch at 14 to 29 days.',
      },
      '50',
    ],
    [
      {
        code: 'low_active_user_coverage',
        observed: '10.0',
        unit: 'percent',
        rule: 'Active users as a share of purchased seats: attention below 10%; watch from 10% to below 25%.',
      },
      '20',
    ],
  ])('marks the value on the scale of its rule: %o', async (indicator, at) => {
    await account(only(indicator));
    expect(marker()).toBe(at);
  });

  it('draws no scale for a rule whose limits it does not know', async () => {
    await account(
      only({ rule: 'Attention when the renewal is 0 to 45 days away; watch at 46 to 90 days.' }),
    );
    expect(marker()).toBeUndefined();
    expect(region('What the rules see')).toHaveTextContent('Renews today');
  });

  it('gives the two counts of a fall, and the evidence and the rule on demand', async () => {
    await account(
      only({
        code: 'sessions_decline',
        observed: '45.3',
        unit: 'percent',
        rule: 'A rule on sessions.',
        compared_with: '2026-10-01',
        evidence: [
          { field: 'sessions_30d', as_of_date: '2026-10-01', value: 1870 },
          { field: 'sessions_30d', as_of_date: '2026-10-31', value: 1023 },
        ],
      }),
    );
    const rules = region('What the rules see');
    expect(rules).toHaveTextContent('−45.3%');
    expect(rules).toHaveTextContent('30 days before1,870Last 30 days1,023');
    const evidence = within(rules).getByText('Evidence and the rule');
    expect(evidence.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(evidence);
    expect(evidence.closest('details')).toHaveAttribute('open');
    expect(evidence.closest('details')).toHaveTextContent('sessions_30d · Oct 31, 20261,023');
    expect(evidence.closest('details')).toHaveTextContent('Rule: A rule on sessions.');
  });
});

describe('the contract and the changes', () => {
  it('are the API’s fields', async () => {
    await account();
    expect(fact('Status')).toHaveTextContent('Active');
    expect(fact('MRR')).toHaveTextContent('€2,890.38');
    expect(fact('Renewal')).toHaveTextContent('Oct 31, 2026today');
    expect(fact('Customer since')).toHaveTextContent('Oct 31, 2025365 days');
    expect(fact('Seats in use')).toHaveTextContent('129 of 267 (48.3%)');
    expect(fact('Last activity')).toHaveTextContent('Oct 29, 2026');
    expect(screen.queryByText('Cancellation reason')).toBeNull();
  });

  it('say one share of the seats, as the rules do', async () => {
    // One of 36 is 2.77…%: the rules cut it to 2.7, and a page that rounds would say 2.8.
    await account((detail) => {
      Object.assign(detail.latest, { active_users: 1, seats_purchased: 36 });
    });
    expect(fact('Seats in use')).toHaveTextContent('1 of 36 (2.7%)');
  });

  it('of a canceled account hold the day and the reason', async () => {
    await account((detail) => {
      Object.assign(detail.subscription, {
        status: 'canceled',
        canceled_at: '2026-09-15',
        cancellation_reason: 'support_experience',
        renewal_date: null,
        days_to_renewal: null,
      });
    });
    expect(fact('Canceled')).toHaveTextContent('Sep 15, 2026');
    expect(fact('Cancellation reason')).toHaveTextContent('Support experience');
    expect(fact('Renewal')).toHaveTextContent('No renewal date');
  });

  it('compare the last snapshot with the one before it', async () => {
    await account();
    // The fixture's two snapshots are 60 days apart, and the page says from which day.
    const changed = region('What has changed');
    expect(changed).toHaveTextContent('Now, against Sep 1, 2026.');
    expect(within(changed).getByRole('row', { name: /^Sessions/ })).toHaveTextContent('1,594+2.9%');
    expect(within(changed).getByRole('row', { name: /^Seats/ })).toHaveTextContent('267same');
    expect(within(changed).getByRole('row', { name: /^MRR/ })).toHaveTextContent(
      /^MRR€2,890\.38, €2,890\.38€2,890\.38same$/,
    );
    expect(within(changed).getByRole('row', { name: /^Rules said/ })).toHaveTextContent(
      'Sep 1, 2026: No signalsOct 31, 2026: AttentionAttention',
    );
  });

  it('never compare two currencies, nor a count that was not recorded', async () => {
    await account((detail) => {
      const [before] = detail.history;
      Object.assign(before?.snapshot ?? {}, { currency: 'USD', active_users: null });
    });
    const changed = region('What has changed');
    expect(within(changed).getByRole('row', { name: /^MRR/ })).toHaveTextContent('€2,890.38—');
    expect(within(changed).getByRole('row', { name: /^Active users/ })).toHaveTextContent('129—');
  });

  it.each([
    [100, 100, 'same'],
    [0, 0, 'same'],
    [0, 12, 'was 0'],
    [198, 0, '−100.0%'],
    [1548, 1594, '+2.9%'], // 2.97: the rest is left out, as in the rules
    [1199, 873, '−27.1%'], // 27.19, and the rule's own figure for it is 27.1
    [313, 171, '−45.3%'],
    [16, 15, '−6.2%'],
    [100, 250, '+150.0%'],
  ])('from %i to %i: %s', (before, now, said) => {
    expect(change(before, now)).toBe(said);
  });

  it('keep it with release 2 open too, where the data has no year of weeks', async () => {
    const asked = recordRequests();
    server.use(v2Answer('get', ACCOUNT, accountDetail()), ...workflowApi([], fx()));
    await open(HERE, '1,2');
    expect(await screen.findByRole('region', { name: /history/i })).toBeVisible();
    expect(screen.queryByRole('heading', { name: /^The last \d+ weeks$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show the table' })).toBeNull();
    expect(within(region('Contract and use')).queryByText('Billing')).toBeNull();
    expect(asked.filter((request) => JSON.stringify(request).includes('/year'))).toEqual([]);
  });

  it('keep the history with its measure in the address', async () => {
    server.use(v2Answer('get', ACCOUNT, accountDetail()), ...workflowApi());
    await open(`${HERE}&metric=active_users`);
    const history = await screen.findByRole('region', { name: 'Snapshot history' });
    const measure = within(history).getByRole('group', { name: 'Metric' });
    expect(within(measure).getByRole('button', { name: 'Active users' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(measure).getByRole('button', { name: 'Key actions' }));
    expect(window.location.search).toBe('?id=DEMO-ACC-000188&metric=key_actions_30d');
    expect(within(history).getByRole('table', { name: 'Snapshot history table' })).toBeVisible();
  });
});

describe('the call and the tasks', () => {
  it('plans from the page, and the button then opens the task', async () => {
    const { data, sent } = await account();
    const user = userEvent.setup();
    const planButton = await screen.findByRole('button', { name: 'Plan a call' });
    expect(screen.getByText('All tasks of this account (0)')).toBeVisible();
    await user.click(planButton);
    expect(await screen.findByRole('combobox', { name: 'Assignee' })).toHaveFocus();
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-10-31');
    data.accountPlaybooks.tasks = [OPEN_TASK];
    data.accountPlaybooks.tasks_total = 1;
    await user.keyboard('{Enter}');
    const link = await screen.findByRole('link', { name: 'Task: Proposed' });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute('href', `/v2/actions/task?id=${OPEN_TASK.task_id}`);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({
      account_id: 'DEMO-ACC-000188',
      playbook_id: 'renewal_readiness',
    });
    expect(screen.getByText('All tasks of this account (1)')).toBeVisible();
  });

  it('has the focus also when the task is known before the plan is done', async () => {
    const { data } = await account();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Plan a call' }));
    await screen.findByRole('combobox', { name: 'Assignee' });
    data.accountPlaybooks.tasks = [OPEN_TASK];
    data.accountPlaybooks.tasks_total = 1;
    // What the change makes the page read again: the account answers first, the workspace last.
    let last: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (last = resolve));
    server.use(
      http.get(`${W}/status`, async () => {
        await gate;
        return HttpResponse.json(data.status);
      }),
    );
    await user.keyboard('{Enter}');
    const link = await screen.findByRole('link', { name: 'Task: Proposed' });
    last();
    await waitFor(() => expect(link).toHaveFocus());
    expect(screen.queryByRole('combobox', { name: 'Assignee' })).toBeNull();
  });

  it('says that the call is planned when the tasks cannot be read again', async () => {
    const { sent } = await account();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Plan a call' }));
    await screen.findByRole('combobox', { name: 'Assignee' });
    server.use(v2Refuse('get', `${W}/accounts/{account_id}/playbooks` as never, 400, 'bad'));
    await user.keyboard('{Enter}');
    expect(
      await screen.findByText(/^The call is planned/, { selector: 'p:not(.sr)' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open task' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/v2\/actions\/task\?id=./),
    );
    expect(sent).toHaveLength(1);
  });

  it('lists every task of the account, without a button to show them first', async () => {
    const asked = recordRequests();
    await account(undefined, (data) => {
      data.accountPlaybooks.tasks = [
        { ...OPEN_TASK, task_id: 'one', next_call_on: '2026-11-04', status: 'in_progress' },
        { ...OPEN_TASK, task_id: 'two', status: 'completed' },
      ];
      data.accountPlaybooks.tasks_total = 7;
    });
    expect(await screen.findByRole('link', { name: 'Call Nov 4, 2026' })).toHaveAttribute(
      'href',
      '/v2/actions/task?id=one',
    );
    expect(screen.queryByRole('button', { name: /tasks/i })).toBeNull();
    await userEvent.click(screen.getByText('All tasks of this account (7)'));
    const tasks = screen.getByRole('list', { name: 'Tasks for this account' });
    expect(
      within(tasks)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/v2/actions/task?id=one', '/v2/actions/task?id=two']);
    expect(main()).toHaveTextContent('The newest 2 of 7 tasks are shown.');
    expect(asked.filter((url) => url.pathname.endsWith('/playbooks'))).toHaveLength(1);
  });

  it.each<[string, (data: Data) => void, RegExp]>([
    ['no rule fired', (data) => (data.accountPlaybooks.applicable = []), /^No rule fired, so/],
    [
      'the rules do not assess it',
      (data) => Object.assign(data.accountPlaybooks, { assessed: false, applicable: [] }),
      /^The rules do not assess this account, so/,
    ],
    [
      'the evidence is too old',
      (data) => (data.accountPlaybooks.evidence.stale = true),
      /^The data is more than 30 days old/,
    ],
  ])('offers no call when %s, and says why', async (_why, edit, reason) => {
    await account(undefined, edit);
    expect(await screen.findByText(reason)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Plan a call' })).toBeNull();
  });

  it('is no part of a preview whose workflow is off', async () => {
    server.use(v2Answer('get', ACCOUNT, accountDetail()), workflowOff());
    await open();
    await screen.findByRole('region', { name: 'What the rules see' });
    expect(screen.queryByRole('button', { name: 'Plan a call' })).toBeNull();
    expect(screen.queryByText(/All tasks/)).toBeNull();
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
  });

  it('that cannot be read leave the account, and can be read again', async () => {
    server.use(
      v2Answer('get', ACCOUNT, accountDetail()),
      v2Refuse('get', `${W}/accounts/{account_id}/playbooks` as never, 400, 'bad'),
      ...workflowApi(),
    );
    await open();
    expect(await screen.findByText('The tasks could not be loaded.')).toBeVisible();
    expect(region('Contract and use')).toBeVisible();
    server.use(...workflowApi());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Plan a call' })).toBeVisible();
  });
});

describe('without an account', () => {
  it('says that the ID is not in the demo data', async () => {
    server.use(v2Refuse('get', ACCOUNT, 404, 'not_found'), ...workflowApi());
    await open(`${PAGE}?id=NO-SUCH-1`);
    expect(
      await screen.findByRole('heading', { name: 'This account is not in the demo data' }),
    ).toBeVisible();
    expect(main()).toHaveTextContent('No account in the demo data has the ID NO-SUCH-1.');
    expect(screen.getByRole('link', { name: 'Open Accounts' })).toHaveAttribute(
      'href',
      '/v2/accounts',
    );
  });

  it('asks for nothing without an ID', async () => {
    const asked = recordRequests();
    server.use(...workflowApi());
    await open(PAGE);
    expect(await screen.findByRole('heading', { name: 'No account chosen' })).toBeVisible();
    expect(asked.filter((url) => url.pathname.startsWith('/api/v2/accounts'))).toEqual([]);
  });

  it('tries again after a failure, the focus on the title', async () => {
    server.use(v2Refuse('get', ACCOUNT, 400, 'bad'), ...workflowApi());
    await open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was changed.');
    server.use(v2Answer('get', ACCOUNT, accountDetail()));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Copper Works #188'),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });
});

it('is told whole in Azerbaijani and Russian', async () => {
  const { speak, missing } = await account((detail) => {
    detail.assessment.indicators = [
      renewalIndicator(),
      { ...renewalIndicator(), code: 'low_active_user_coverage', observed: '8.1', unit: 'percent' },
    ];
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Plan a call' }));
  await screen.findByRole('combobox', { name: 'Assignee' });
  for (const lang of ['az', 'ru'] as const) {
    speak(lang);
    expect(missing(), lang).toEqual([]);
  }
});
