/**
 * Measure in V2.5, release 1: which part an address opens, how many customers stayed, the
 * outcomes with their corrections, and the way on when the workspace cannot be read. Every
 * figure is the API's: change the answer and the page says the other one. The API here writes
 * a correction once for each ``request_id`` and refuses one that did not see the last.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { Lang } from '../../i18n/lang';
import { expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { MAIN_ID } from '../../components/shell/Shell';
import type { FactCorrection } from '../workflow/api';
import { fx, refuseChange, W, workflowApi, type Sent } from '../test/workflowApi';

type Data = ReturnType<typeof fx>;

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function open(address = '', change: (data: Data) => void = () => undefined, releases = '1') {
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const data = fx();
  change(data);
  const sent: Sent[] = [];
  server.use(...workflowApi(sent, data));
  const { App } = await import('../../app/App');
  renderAt(<App />, `/v2/measure${address}`);
  return { data, sent };
}
/** Two presses, the second while the first is on its way: its answer comes after both. */
async function pressTwice(control: HTMLElement) {
  let answer: () => void = () => undefined;
  const awaited = new Promise<void>((resolve) => (answer = resolve));
  // Answered by the handler below this one, once it may.
  server.use(http.post(`${W}/*`, () => awaited));
  await userEvent.dblClick(control);
  answer();
}
/** Two presses before the page is drawn again, as a fast hand's or a broken mouse's are. */
const pressAtOnce = (control: HTMLElement) =>
  act(() => {
    control.click();
    control.click();
  });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tab = (name: string) =>
  screen.findByRole('tab', { name: (all) => all.startsWith(`${name} `) });

describe('the part an address opens', () => {
  it.each([
    ['', 'Retention'],
    ['?window=2026-10-01_2026-10-31', 'Retention'],
    ['?trial=7e779f13-a644-597a-bc89-8c467613db45', 'Experiments'],
    ['?version=1', 'Experiments'],
    ['?page=1', 'Outcomes'],
    // Together: an experiment before a page, a page before a window, and a named tab before all.
    ['?window=2026-10-01_2026-10-31&page=1', 'Outcomes'],
    ['?page=1&version=1', 'Experiments'],
    ['?tab=outcomes&version=1&window=2026-10-01_2026-10-31', 'Outcomes'],
    ['?tab=outcomes&trial=7e779f13-a644-597a-bc89-8c467613db45', 'Outcomes'],
    // What no link of this page ever said is as if it were not there.
    ['?tab=lists', 'Retention'],
    ['?tab=&window=yesterday&trial=1&version=x&page=0', 'Retention'],
    ['?window=1999-01-01_1999-01-31', 'Retention'],
  ])('%s opens %s', async (address, part) => {
    await open(address);
    expect(await tab(part)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the arrow keys move between the parts, and the address says which', async () => {
    await open();
    (await tab('Retention')).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(await tab('Experiments')).toHaveFocus();
    expect(window.location.search).toBe('?tab=experiments');
    await userEvent.keyboard('{End}');
    expect(window.location.search).toBe('?tab=outcomes');
    expect(await screen.findByRole('table', { name: 'Recorded outcomes' })).toBeInTheDocument();
  });
});

describe('Retention', () => {
  const table = () => screen.findByRole('table', { name: 'Retention by currency' });

  it('says of how many customers the share is, and hides no unknown amount', async () => {
    const { data } = await open();
    const eur = data.measures.revenue[0];
    if (!eur) throw new Error('no currency');
    expect(
      await screen.findByText(
        'From Oct 1, 2026 to Oct 31, 2026, 90.1% of the 405 customers with a known outcome stayed.',
      ),
    ).toBeInTheDocument();
    const cards = within(screen.getByRole('tabpanel')).getAllByRole('term').slice(0, 4);
    expect(cards.map((term) => term.parentElement?.textContent)).toEqual([
      'Customers at the start425all currencies',
      'Stayed36590.1% of the 405 with a known outcome',
      'Left40by the end of the window',
      'Known outcomes95.2%20 unknown, 0 not yet observed',
    ]);
    const row = within(await table()).getByRole('row', { name: /^EUR/ });
    const cells = within(row).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent.replace(/^\D*?(?=[\d€])/, ''))).toEqual([
      '90.4%',
      '88.7%',
      '88.7%',
      '87',
      '€858,912.20 unknown: €34,104.37',
    ]);
    // One row for each currency and none for all of them.
    expect(within(await table()).getAllByRole('row')).toHaveLength(
      1 + data.measures.revenue.length,
    );
  });

  it('shows what the API answers, not what it answered in the design', async () => {
    await open('', ({ measures }) => {
      Object.assign(measures.logo_retention, { numerator: 7, denominator: 9, percent: '77.7' });
      Object.assign(measures.coverage.counts, { retained: 7, churned: 2, unknown: 1 });
      const [eur] = measures.revenue;
      if (eur) Object.assign(eur.logo_retention, { percent: '12.5' });
    });
    expect(
      await screen.findByText(/, 77\.7% of the 9 customers with a known outcome stayed\.$/),
    ).toBeInTheDocument();
    expect(screen.getByText('77.7% of the 9 with a known outcome')).toBeInTheDocument();
    expect(within(await table()).getByText('12.5%')).toBeInTheDocument();
  });

  it('one customer is one customer', async () => {
    await open('', ({ measures }) => {
      Object.assign(measures.logo_retention, { numerator: 1, denominator: 1, percent: '100.0' });
    });
    expect(
      await screen.findByText(/100\.0% of the 1 customer with a known outcome stayed\.$/),
    ).toBeInTheDocument();
  });

  it('a window that is not over has no share, and says why', async () => {
    await open('', ({ measures, windows }) => {
      const nothing = { numerator: 0, denominator: 0, percent: null };
      Object.assign(measures.logo_retention, nothing);
      for (const each of measures.revenue)
        for (const ratio of [each.logo_retention, each.grr, each.nrr]) ratio.percent = null;
      const [first] = windows.windows;
      if (first) first.window_end = '2026-11-30';
    });
    const why =
      'The window ends on Nov 30, 2026, after the workflow’s date: its outcomes are not mature yet.';
    expect((await screen.findAllByText(why)).length).toBeGreaterThan(1);
    expect(screen.queryByText(/customers with a known outcome stayed/)).toBeNull();
  });

  it('a currency without a known outcome says so of itself, not of the window', async () => {
    await open('', ({ measures }) => {
      const [eur] = measures.revenue;
      if (eur) for (const ratio of [eur.logo_retention, eur.grr, eur.nrr]) ratio.percent = null;
    });
    const row = within(await table()).getByRole('row', { name: /^EUR/ });
    expect(within(row).getAllByText('No known outcome in this currency.')).toHaveLength(3);
    expect(screen.queryByText(/^No matured account in this window/)).toBeNull();
  });

  it('the three measures explain themselves by the keyboard and by touch', async () => {
    await open();
    await table();
    const grr = button('What is GRR?');
    grr.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/Growth is left out, so it cannot exceed 100%\./)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(button('What is NRR?'));
    expect(await screen.findByText(/so it can exceed 100%\./)).toBeVisible();
    await userEvent.click(button('What is “Customers kept”?'));
    expect(await screen.findByText(/^Of the customers with a known outcome/)).toBeVisible();
  });

  it('offers a choice only between windows, and asks for the one chosen', async () => {
    await open();
    await table();
    expect(screen.queryByRole('combobox', { name: 'Outcome window' })).toBeNull();
  });

  it('asks for the window that is chosen, and the address keeps it', async () => {
    const seen = recordRequests();
    await open('', ({ windows }) => {
      const [first] = windows.windows;
      if (!first) throw new Error('no window');
      windows.windows.push({ ...first, window_start: '2026-08-01', window_end: '2026-08-31' });
      windows.total = 2;
    });
    const select = await screen.findByRole('combobox', { name: 'Outcome window' });
    await userEvent.selectOptions(select, 'Aug 1, 2026 to Aug 31, 2026');
    await screen.findByText(/^From Aug 1, 2026 to Aug 31, 2026,/);
    expect(window.location.search).toContain('window=2026-08-01_2026-08-31');
    const asked = seen.filter((url) => url.pathname.endsWith('/retention-metrics'));
    expect(asked.at(-1)?.search).toContain('window_start=2026-08-01');
  });

  it('a definition the page does not know is shown under the API’s own name', async () => {
    await open('', ({ measures }) => {
      Object.assign(measures.definitions, { new_measure: 'What the API says of it.' });
    });
    await table();
    await userEvent.click(screen.getByText('How these are measured'));
    expect(screen.getByText('new_measure')).toBeVisible();
    expect(screen.getByText(/What the API says of it\./)).toBeVisible();
  });
});

describe('an experiment', () => {
  const arms = () => screen.findByRole('table', { name: 'Assigned accounts by arm' });
  const cells = async (arm: string) =>
    within(within(await arms()).getByRole('row', { name: (name) => name.startsWith(arm) }))
      .getAllByRole('cell')
      .map((cell) => cell.lastChild?.textContent);

  it('has one count of what is not known, recorded as unknown or never recorded', async () => {
    await open('?tab=experiments', ({ analysis }) => {
      Object.assign(analysis.control, { unknown: 2, missing: 1 });
      Object.assign(analysis.treatment, { unknown: 0, missing: 4 });
      for (const [code, message] of [
        ['missing_outcomes', 'Missing: treatment 4.'],
        ['unknown_outcomes', 'Unknown: control 2.'],
      ] as const)
        if (!analysis.limitations.some((l) => l.code === code))
          analysis.limitations.push({ code, message });
    });
    expect((await cells('Control'))[4]).toBe('3');
    expect((await cells('Treatment'))[4]).toBe('4');
    await userEvent.click(screen.getByText('Limitations and the diagnostic'));
    expect(
      screen.getByText('Assigned accounts without a known outcome: control: 3, treatment: 4.'),
    ).toBeVisible();
    const said = screen.getByRole('tabpanel').textContent;
    expect(said).not.toMatch(/Missing|missing: |never recorded/);
  });

  it('hides the arms’ figures while accounts are listed, also when one arm has none left', async () => {
    await open('?tab=experiments', ({ analysis }) => {
      Object.assign(analysis.control, { unknown: 0, missing: 0 });
    });
    expect((await cells('Control'))[4]).toBe('0');
    await userEvent.click(button('Record the unknown outcomes'));
    await screen.findByRole('list', { name: 'Accounts without a known outcome' });
    expect(await cells('Control')).toEqual(['38', '38', 'hidden', 'hidden', 'hidden', 'hidden']);
    expect((await cells('Treatment')).slice(2)).toEqual(Array(4).fill('hidden'));
    await userEvent.click(screen.getByText('Limitations and the diagnostic'));
    expect(
      screen.getByText(
        'Hidden while the list of accounts is open: these figures could tell an arm.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Limitations' })).toBeNull();
    await userEvent.click(button('Close the list'));
    expect((await cells('Control'))[4]).toBe('0');
  });

  it('is declared once however often the button is pressed, and then shown', async () => {
    const { sent, data } = await open('?tab=experiments');
    await userEvent.click(await screen.findByRole('button', { name: 'Declare a new experiment' }));
    const form = within(screen.getByRole('form', { name: 'Declare a new experiment' }));
    await userEvent.type(form.getByLabelText('Name'), 'Second pilot');
    await userEvent.type(form.getByLabelText('Objective'), 'To see');
    await userEvent.type(form.getByLabelText('Hypothesis'), 'More stay');
    await userEvent.selectOptions(form.getByLabelText('Control share'), '30% control');
    await pressTwice(form.getByRole('button', { name: 'Declare the experiment' }));
    await waitFor(() => expect(screen.queryByRole('form')).toBeNull());
    expect(sent.map(({ path }) => path)).toEqual([`${W}/experiments`]);
    expect(sent[0]?.body).toMatchObject({
      name: 'Second pilot',
      enrollment_start: '2026-10-31',
      enrollment_end: '2026-11-06',
      outcome_window_days: 30,
      arms: [
        { arm: 'control', allocation_percent: 30 },
        { arm: 'treatment', allocation_percent: 70 },
      ],
    });
    const id = data.trials.experiments[0]?.definition.experiment_id ?? '';
    expect(window.location.search).toContain(`trial=${id}`);
    await waitFor(() => expect(screen.getByRole('heading', { level: 3 })).toHaveFocus());
  });

  it('a design that cannot be right is not sent, and the field to change is focused', async () => {
    const { sent } = await open('?tab=experiments');
    await userEvent.click(await screen.findByRole('button', { name: 'Declare a new experiment' }));
    const form = within(screen.getByRole('form', { name: 'Declare a new experiment' }));
    const declare = () =>
      userEvent.click(form.getByRole('button', { name: 'Declare the experiment' }));
    const field = (label: string) => form.getByLabelText(label);
    await userEvent.type(field('Name'), 'Second pilot');
    await userEvent.type(field('Hypothesis'), 'More stay');
    await declare();
    expect(form.getByRole('alert')).toHaveTextContent(
      /^Write a name, an objective and a hypothesis\.$/,
    );
    expect(field('Objective')).toHaveFocus();
    await userEvent.type(field('Objective'), 'To see');
    for (const days of ['6', '367', 'ten']) {
      await userEvent.clear(field('Outcome window, days'));
      await userEvent.type(field('Outcome window, days'), days);
      await declare();
      expect(form.getByRole('alert')).toHaveTextContent(
        /^Write the outcome window in whole days, 7 to 366\.$/,
      );
      expect(field('Outcome window, days')).toHaveFocus();
    }
    fireEvent.change(field('Enrollment ends'), { target: { value: '2027-11-02' } });
    await declare();
    expect(form.getByRole('alert')).toHaveTextContent(/^Enrollment lasts at most 366 days\.$/);
    fireEvent.change(field('Enrollment starts'), { target: { value: '2027-11-03' } });
    await declare();
    expect(form.getByRole('alert')).toHaveTextContent(/^Enrollment cannot end before it starts\.$/);
    expect(field('Enrollment ends')).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('a new version is based on the one that was read', async () => {
    const { sent } = await open('?tab=experiments');
    await userEvent.click(await screen.findByRole('button', { name: 'Declare a new version' }));
    await userEvent.click(button('Declare version 2'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.path).toMatch(/\/experiments\/[0-9a-f-]+\/versions$/);
    expect(sent[0]?.body).toMatchObject({ base_version: 1 });
  });

  it('enrolls the next accounts, and says why others are not offered', async () => {
    const { sent, data } = await open('?tab=experiments', (d) => {
      for (const version of [...d.trials.experiments, ...d.trialDetail.versions]) {
        version.definition.enrollment_end = '2026-11-06';
      }
    });
    await pressTwice(await screen.findByRole('button', { name: 'Enroll the next 10 accounts' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({
      account_ids: data.eligible.rows.slice(0, 10).map((row) => row.account_id),
    });
    expect(screen.getByText(/^\d+ eligible accounts? not yet enrolled\./)).toHaveTextContent(
      /Not offered: \d+ not paying, \d+ already in this version, \d+ in an experiment whose outcome window overlaps, \d+ on stale evidence\./,
    );
  });

  it('reads who can be enrolled once for a new day, and again after an enrollment', async () => {
    const seen = recordRequests();
    const reads = () => seen.filter((url) => url.pathname.endsWith('/eligible-accounts')).length;
    const { data, sent } = await open('?tab=experiments', (d) => {
      for (const version of [...d.trials.experiments, ...d.trialDetail.versions]) {
        version.definition.enrollment_end = '2026-11-06';
      }
    });
    const enroll = await screen.findByRole('button', { name: 'Enroll the next 10 accounts' });
    expect(reads()).toBe(1);
    server.use(
      http.post(`${W}/clock/advance`, () => {
        data.status.clock.today = '2026-11-01';
        return HttpResponse.json(data.status.clock);
      }),
    );
    await userEvent.click(button('1 day'));
    expect(await screen.findByText('Nov 1, 2026')).toBeVisible();
    await waitFor(() => expect(enroll).toBeEnabled());
    // Not the day before's once more: nobody will be shown that list again.
    expect(reads()).toBe(2);
    await userEvent.click(enroll);
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(reads()).toBe(3));
  });

  it('says that generated outcomes are made up, and how many there were', async () => {
    const { sent } = await open('?tab=experiments');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Generate synthetic outcomes' }),
    );
    expect(
      await screen.findByText(
        '4 recorded, 1 left missing on purpose, 0 not yet matured, 75 already recorded.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The demo makes them up. No customer is behind them.')).toBeVisible();
    expect(sent).toHaveLength(1);
  });
});

type Body = {
  request_id: string;
  corrections_seen: number;
  status: 'retained' | 'churned';
  ending_mrr: string;
  reason: string;
};
/** The outcomes as the server keeps them: append-only, once for each ID, and only if up to date. */
function correcting(data: Data, lose = 0) {
  const got: Body[] = [];
  let left = lose;
  const write = (id: string, body: Body, by = data.status.principal.member_id) => {
    const row = data.facts.rows.find((each) => each.outcome_id === id);
    if (!row) throw new Error('no outcome');
    const mine = data.facts.corrections.filter((c) => c.outcome_id === id);
    if (mine.length === 0) data.facts.first_records.push(structuredClone(row));
    const correction: FactCorrection = {
      correction_id: body.request_id,
      outcome_id: id,
      sequence: mine.length + 1,
      status: body.status,
      ending_mrr: body.ending_mrr,
      observed_on: '2026-10-31',
      reason: body.reason,
      provenance: {
        source_system: 'manual_import',
        recorded: { by, at: '2026-10-31T09:15:00Z' },
      },
    };
    data.facts.corrections.push(correction);
    Object.assign(row, { status: body.status, ending_mrr: body.ending_mrr });
  };
  server.use(
    http.post(`${W}/outcomes/:id/corrections`, async ({ request, params }) => {
      const body = (await request.json()) as Body;
      const id = String(params.id);
      got.push(body);
      const known = data.facts.corrections.some((c) => c.correction_id === body.request_id);
      const count = data.facts.corrections.filter((c) => c.outcome_id === id).length;
      if (!known && body.corrections_seen !== count)
        return HttpResponse.json(
          { error: 'outcome_changed', detail: 'Refused by a test.', problems: [] },
          { status: 409 },
        );
      if (!known) write(id, body);
      left -= 1;
      if (left >= 0) return HttpResponse.error();
      return HttpResponse.json(data.facts.rows.find((row) => row.outcome_id === id) ?? null);
    }),
  );
  return { got, write };
}

describe('a recorded outcome', () => {
  const NAME = 'Maple Analytics #1';
  const other = 'Cedar Systems #2';
  const start = async (change?: (data: Data) => void, lose = 0) => {
    const { data } = await open('?tab=outcomes', change);
    const api = correcting(data, lose);
    await screen.findByRole('table', { name: 'Recorded outcomes' });
    return { data, ...api };
  };
  const correct = () => userEvent.click(button(`Correct: ${NAME}`));
  const form = () => within(screen.getByRole('form', { name: `Correct: ${NAME}` }));
  const say = async (reason: string) => {
    const field = form().getByLabelText('Reason (required)');
    await userEvent.clear(field);
    await userEvent.type(field, reason);
  };
  const save = () => userEvent.click(form().getByRole('button', { name: 'Save the correction' }));
  const history = () => screen.getByRole('list', { name: 'First record and corrections' });
  const lines = () =>
    within(history())
      .getAllByRole('listitem')
      .map((item) => item.textContent);

  it('a read refused among too many says so, and not that a change was refused', async () => {
    let refused = true;
    await open();
    server.use(
      http.get(`${W}/task-outcome-links`, () =>
        refused
          ? HttpResponse.json({ error: 'too_many_in_flight', detail: 'Refused.' }, { status: 429 })
          : undefined,
      ),
    );
    await userEvent.click(await tab('Outcomes'));
    expect(await screen.findByText(/^Too many requests in a short time/)).toBeInTheDocument();
    expect(screen.queryByText('The change was refused.')).toBeNull();
    refused = false;
    await userEvent.click(button('Try again'));
    expect(await screen.findByRole('link', { name: /Open Actions/ })).toBeInTheDocument();
  });

  it('stands under its account’s name with its amounts, window and source', async () => {
    await start();
    const row = screen.getByRole('row', { name: (name) => name.startsWith(NAME) });
    expect(within(row).getByRole('rowheader')).toHaveTextContent(`${NAME}DEMO-ACC-000001`);
    expect(row).toHaveTextContent(/Retained.*\$528\.07.*\$528\.07.*Oct 1, 2026 to Oct 31, 2026/);
    expect(screen.getByText('425 records, newest window first')).toBeInTheDocument();
  });

  it('is corrected with a reason: from what, to what, by whom, when and why', async () => {
    const { got } = await start();
    await correct();
    expect(form().getByRole('button', { name: 'Churned' })).toHaveFocus();
    await save(); // no reason yet
    expect(form().getByRole('alert')).toHaveTextContent('Write why it is corrected.');
    expect(form().getByLabelText('Reason (required)')).toHaveFocus();
    await say('  The last invoice was refunded.  ');
    await save();
    const told = await screen.findByText('The correction is saved. The first record stays below.');
    await waitFor(() => expect(told).toHaveFocus());
    expect(got).toMatchObject([
      {
        corrections_seen: 0,
        status: 'churned',
        ending_mrr: '0',
        reason: 'The last invoice was refunded.',
      },
    ]);
    // Only what is right, why, and what was seen: nothing of the record's own.
    expect(Object.keys(got[0] ?? {}).sort()).toEqual([
      'corrections_seen',
      'ending_mrr',
      'reason',
      'request_id',
      'status',
    ]);
    expect(lines()).toEqual([
      expect.stringMatching(
        /^Oct 31, 2026, .*First record: Retained, \$528\.07 \(Synthetic demo\)$/,
      ),
      'Oct 31, 2026, Local demo reviewerCorrection: Retained, $528.07 → Churned, $0.00 Reason: The last invoice was refunded.',
    ]);
  });

  it('retained again asks for its MRR, and every step before stays to be read', async () => {
    const { data, write } = await start();
    const id = data.facts.rows[0]?.outcome_id ?? '';
    const first = { request_id: 'a', corrections_seen: 0, status: 'churned' } as const;
    write(id, { ...first, ending_mrr: '0', reason: 'One.' });
    await userEvent.click(button('Record an outcome')); // nothing read again yet
    await correct();
    // Another tab was first: refused, and what it wrote is shown before the second press.
    await say('Two.');
    await save();
    expect(await form().findByRole('alert')).not.toBeEmptyDOMElement();
    await waitFor(() => expect(lines()).toHaveLength(2));
    await userEvent.click(form().getByRole('button', { name: 'Retained' }));
    await save();
    expect(form().getAllByRole('alert')[0]).toHaveTextContent(
      'Write an amount above zero, with a point: 1250.50.',
    );
    await userEvent.type(form().getByLabelText(/^MRR on Oct 31, 2026, in USD$/), '500.25');
    await save();
    await waitFor(() => expect(lines()).toHaveLength(3));
    expect(lines()[2]).toContain('Churned, $0.00 → Retained, $500.25 Reason: Two.');
  });

  it('two presses write one correction', async () => {
    const { got } = await start();
    await correct();
    await say('Twice.');
    await pressTwice(form().getByRole('button', { name: 'Save the correction' }));
    await waitFor(() => expect(lines()).toHaveLength(2));
    expect(got).toHaveLength(1);
  });

  it('two presses at once send one request', async () => {
    const { got } = await start();
    await correct();
    await say('Twice.');
    pressAtOnce(form().getByRole('button', { name: 'Save the correction' }));
    await waitFor(() => expect(lines()).toHaveLength(2));
    expect(got).toHaveLength(1);
  });

  it('refused as busy after another tab’s correction, it still has to be told of that one', async () => {
    const { data, got, write } = await start();
    const id = data.facts.rows[0]?.outcome_id ?? '';
    await correct();
    await say('Mine.');
    write(id, {
      request_id: 'other',
      corrections_seen: 0,
      status: 'churned',
      ending_mrr: '0',
      reason: 'Theirs.',
    });
    server.use(
      http.post(
        `${W}/outcomes/:id/corrections`,
        () =>
          HttpResponse.json(
            { error: 'too_many_in_flight', detail: 'Refused by a test.', problems: [] },
            { status: 429 },
          ),
        { once: true },
      ),
    );
    await save();
    expect(await form().findByRole('alert')).toHaveTextContent(/^Too many requests/);
    await waitFor(() => expect(lines()).toHaveLength(2)); // the other tab's is on the page
    await save();
    await waitFor(() =>
      expect(form().getByRole('alert')).toHaveTextContent(/was corrected in the meantime/),
    );
    expect(got.map((body) => body.corrections_seen)).toEqual([0]);
    expect(lines()).toHaveLength(2);
  });

  it('a lost answer that was written is told as saved', async () => {
    const { got } = await start(undefined, 1);
    await correct();
    await say('Lost.');
    await save();
    await screen.findByText('The correction is saved. The first record stays below.');
    expect(got).toHaveLength(1);
    expect(lines()).toHaveLength(2);
  });

  it('sent again after a lost answer, it has the same ID; another content has its own', async () => {
    const { got } = await start(undefined, 1);
    server.use(http.get(`${W}/outcomes`, () => HttpResponse.error()));
    await correct();
    await say('Lost.');
    await save();
    await waitFor(() =>
      expect(form().getByRole('alert')).toHaveTextContent(/^No answer came back/),
    );
    await save();
    await waitFor(() => expect(got).toHaveLength(2));
    expect(got[1]).toEqual(got[0]);
    await correct();
    await say('Another reason.');
    await save();
    await waitFor(() => expect(got).toHaveLength(3));
    expect(got[2]?.request_id).not.toBe(got[0]?.request_id);
  });

  /** Leave the part of the page the outcomes are on, and come back to it. */
  const awayAndBack = async () => {
    await userEvent.click(await tab('Retention'));
    expect(screen.queryByRole('table', { name: 'Recorded outcomes' })).toBeNull();
    await userEvent.click(await tab('Outcomes'));
    await screen.findByRole('table', { name: 'Recorded outcomes' });
  };
  const reason = () => form().getByLabelText('Reason (required)');

  it('a correction left unsaved waits in its own form, and goes once saved or given up', async () => {
    const { got } = await start();
    const others = () => within(screen.getByRole('form', { name: `Correct: ${other}` }));
    await correct();
    await userEvent.click(form().getByRole('button', { name: 'Retained' }));
    await userEvent.type(form().getByLabelText(/^MRR on/), '500.25');
    await say('About the first.');
    // Another record's form never has these words, nor does its own take them away.
    await userEvent.click(button(`Correct: ${other}`));
    expect(others().getByLabelText('Reason (required)')).toHaveValue('');
    await awayAndBack();
    expect(reason()).toHaveValue('About the first.');
    expect(form().getByLabelText(/^MRR on/)).toHaveValue('500.25');
    expect(screen.queryByRole('form', { name: `Correct: ${other}` })).toBeNull();
    // Nobody pressed anything here: the focus is not taken into the form.
    expect(await tab('Outcomes')).toHaveFocus();
    await save();
    await screen.findByText('The correction is saved. The first record stays below.');
    expect(got).toMatchObject([{ reason: 'About the first.', ending_mrr: '500.25' }]);
    await correct();
    expect(reason()).toHaveValue('');
    await say('Given up.');
    await userEvent.click(form().getByRole('button', { name: 'Cancel' }));
    await awayAndBack();
    expect(screen.queryByRole('form', { name: /^Correct/ })).toBeNull();
    await correct();
    expect(reason()).toHaveValue('');
  });

  it('left while another tab corrected it, it says what it said and is told of that one', async () => {
    const { data, got, write } = await start();
    await correct(); // it offers Churned
    await say('Mine.');
    write(data.facts.rows[0]?.outcome_id ?? '', {
      request_id: 'other',
      corrections_seen: 0,
      status: 'churned',
      ending_mrr: '0',
      reason: 'Theirs.',
    });
    // Another correction is saved, so the page reads the records again.
    await userEvent.click(button(`Correct: ${other}`));
    const others = within(screen.getByRole('form', { name: `Correct: ${other}` }));
    await userEvent.type(others.getByLabelText('Reason (required)'), 'Another.');
    await userEvent.click(others.getByRole('button', { name: 'Save the correction' }));
    await screen.findByText('The correction is saved. The first record stays below.');
    await waitFor(() =>
      expect(screen.getAllByRole('list', { name: 'First record and corrections' })).toHaveLength(2),
    );
    got.length = 0;
    await awayAndBack();
    expect(form().getByRole('button', { name: 'Churned' })).toHaveAttribute('aria-pressed', 'true');
    await save();
    await waitFor(() =>
      expect(form().getByRole('alert')).toHaveTextContent(/was corrected in the meantime/),
    );
    expect(got.map((body) => body.corrections_seen)).toEqual([0]);
    expect(reason()).toHaveValue('Mine.');
  });

  it('saved again on return after a lost answer, it has the same ID', async () => {
    const { got } = await start(undefined, 1);
    await correct();
    await say('Lost.');
    // Nothing is read again before the page is left, so it cannot tell that it was written.
    server.use(http.get(`${W}/outcomes`, () => HttpResponse.error()));
    await save();
    await waitFor(() =>
      expect(form().getByRole('alert')).toHaveTextContent(/^No answer came back/),
    );
    await awayAndBack();
    await save();
    await waitFor(() => expect(got).toHaveLength(2));
    expect(got[1]).toEqual(got[0]);
  });

  it('an earlier correction without a reason says so', async () => {
    await start((data) => {
      const [row] = data.facts.rows;
      if (!row) throw new Error('no outcome');
      data.facts.first_records.push({
        ...structuredClone(row),
        status: 'unknown',
        ending_mrr: null,
      });
      data.facts.corrections.push({
        correction_id: 'old',
        outcome_id: row.outcome_id,
        sequence: 1,
        status: 'retained',
        ending_mrr: '528.07',
        observed_on: '2026-10-31',
        reason: null,
        provenance: row.provenance,
      });
    });
    expect(lines()[1]).toMatch(/Unknown → Retained, \$528\.07 No reason was written\.$/);
  });

  it('is recorded by hand with every field, once for two presses', async () => {
    const { sent } = await open('?tab=outcomes');
    await userEvent.click(await screen.findByRole('button', { name: 'Record an outcome' }));
    const fields = within(screen.getByRole('form', { name: 'Record an outcome' }));
    await userEvent.type(fields.getByLabelText('Account ID'), ' DEMO-ACC-000002 ');
    await userEvent.type(fields.getByLabelText('Starting MRR'), '10.50');
    await userEvent.type(fields.getByLabelText('Ending MRR'), '9.25');
    await pressTwice(fields.getByRole('button', { name: 'Record the outcome' }));
    expect(
      await screen.findByText('Recorded as a manual import.', { selector: '[role="status"]' }),
    ).toBeInTheDocument();
    expect(sent.map(({ body }) => body)).toEqual([
      {
        outcomes: [
          {
            account_id: 'DEMO-ACC-000002',
            window_start: '2026-10-01',
            window_end: '2026-10-31',
            observed_on: '2026-10-31',
            status: 'retained',
            currency: 'USD',
            starting_mrr: '10.50',
            ending_mrr: '9.25',
          },
        ],
      },
    ]);
  });
});

describe('an outcome written by hand that cannot be recorded', () => {
  const NAMES = {
    en: ['Record an outcome', 'Account ID', 'Window ends (observed on)', 'Currency'],
    az: ['Nəticə qeyd et', 'Hesab ID-si', 'Pəncərə bitir (müşahidə tarixi)', 'Valyuta'],
  } as const;
  async function form() {
    const page = await open('?tab=outcomes');
    await userEvent.click(await screen.findByRole('button', { name: NAMES.en[0] }));
    const fields = within(screen.getByRole('form', { name: NAMES.en[0] }));
    const write = async (label: string, text: string) => {
      const field = fields.getByLabelText(label);
      await userEvent.clear(field);
      if (text) await userEvent.type(field, text);
    };
    const save = () => userEvent.click(fields.getByRole('button', { name: 'Record the outcome' }));
    return { ...page, fields, write, save };
  }

  it('says what to write, one thing at a time, and sends nothing', async () => {
    const { sent, fields, write, save } = await form();
    const said = async (label: string, words: RegExp) => {
      await save();
      expect(fields.getByRole('alert')).toHaveTextContent(words);
      expect(fields.getByLabelText(label)).toHaveFocus();
    };
    await said('Account ID', /^Write the ID of the account\.$/);
    await write('Account ID', 'DEMO-ACC-000002');
    const end = fields.getByLabelText('Window ends (observed on)');
    fireEvent.change(end, { target: { value: '2026-10-01' } });
    await said('Window ends (observed on)', /^The window must end after it starts\.$/);
    fireEvent.change(end, { target: { value: '2026-11-01' } });
    await said('Window ends (observed on)', /^The window cannot end after today .*Oct 31, 2026\.$/);
    fireEvent.change(end, { target: { value: '2026-10-31' } });
    await write('Currency', 'E1');
    await said('Currency', /^Write the currency in three letters: USD\.$/);
    await write('Currency', 'eur');
    for (const wrong of ['', '897,21', '-5', '1e5', '1.23456', '1234567890123']) {
      await write('Starting MRR', wrong);
      await said('Starting MRR', /^Write the starting MRR with a point: 1250\.50\.$/);
    }
    await write('Starting MRR', '0');
    for (const wrong of ['', '0', '897,21', '1.23456']) {
      await write('Ending MRR', wrong);
      await said('Ending MRR', /^Write an amount above zero, with a point: 1250\.50\.$/);
    }
    expect(sent).toEqual([]);
    await write('Ending MRR', '9.25');
    await save();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(fields.queryByRole('alert')).toBeNull();
  });

  it.each([
    [
      'outcomes_refused',
      'outcome 1: this account and measurement window already have an outcome',
      'Bu hesabın bu pəncərə üçün nəticəsi artıq var. Onu siyahıda düzəldin.',
    ],
    [
      'contradicts_snapshot',
      'outcome 1: the account bills in EUR, not USD',
      'Hesab USD ilə yox, EUR ilə ödəyir.',
    ],
    [
      'contradicts_snapshot',
      "outcome 1: the account's snapshot of 2026-10-01 shows a starting MRR of 897.21 GBP",
      '1 okt 2026 tarixində hesabın MRR-i belə idi: 897,21\u00a0£.',
    ],
    [
      'outcomes_refused',
      "outcome 1: the outcome's starting MRR 10.00 is not the assignment's baseline MRR 897.21 (experiment assignment of this window)",
      'Eksperimentdə bu hesabın başlanğıc MRR-i belədir: 897,21.',
    ],
  ])('%s: the API’s reason in the reader’s language', async (code, reason, words) => {
    const { write, save } = await form();
    server.use(refuseChange('/outcomes', 422, code, [reason]));
    await write('Account ID', 'DEMO-ACC-000002');
    await write('Starting MRR', '10');
    await write('Ending MRR', '10');
    await save();
    const alert = await screen.findByRole('alert');
    const { setLanguage } = await import('../../i18n/lang');
    act(() => setLanguage('az'));
    const said = within(alert).getByRole('listitem');
    expect(said.textContent).toBe(words);
    expect(said).not.toHaveAttribute('lang');
  });

  it('a lost answer is not told as a workflow that cannot be reached', async () => {
    const { write, save } = await form();
    server.use(http.post(`${W}/outcomes`, () => HttpResponse.error()));
    await write('Account ID', 'DEMO-ACC-000002');
    await write('Starting MRR', '10');
    await write('Ending MRR', '10');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^No answer came back, so this may already be saved\. Look whether it is on the page/,
    );
  });
});

describe('a workspace that cannot be read', () => {
  const failing = (answers: (() => Response)[]) => {
    let asked = 0;
    server.use(
      http.get(`${W}/status`, () => {
        const answer = answers[Math.min(asked, answers.length - 1)];
        asked += 1;
        return answer?.();
      }),
    );
    return () => asked;
  };
  const down = () => HttpResponse.json({ error: 'unavailable', detail: 'Down.' }, { status: 503 });

  it.each(['/v2/measure', '/v2/actions'])(
    '%s: one press asks once, and the button stays until the answer',
    async (address) => {
      vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
      vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', '1');
      const data = fx();
      server.use(...workflowApi([], data));
      let go: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (go = resolve));
      let asked = 0;
      server.use(
        http.get(`${W}/status`, async () => {
          asked += 1;
          if (asked === 1) return down();
          await gate;
          return asked === 2 ? down() : HttpResponse.json(data.status);
        }),
      );
      const { App } = await import('../../app/App');
      renderAt(<App />, address);
      expect(await screen.findByText('The workflow is not available.')).toBeInTheDocument();
      const again = button('Try again');
      await userEvent.dblClick(again);
      await waitFor(() => expect(asked).toBe(2));
      expect(again).toBeInTheDocument();
      expect(again).toHaveFocus();
      expect(again).toHaveAttribute('aria-disabled', 'true');
      go();
      // Refused again: the same button, still focused, ready for another press.
      await waitFor(() => expect(button('Try again')).toHaveAttribute('aria-disabled', 'false'));
      expect(button('Try again')).toHaveFocus();
      expect(asked).toBe(2);
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(screen.queryByText('The workflow is not available.')).toBeNull());
      expect(asked).toBe(3);
      await waitFor(() => expect(document.getElementById(MAIN_ID)).toHaveFocus());
    },
  );

  it('has no button while the release is closed', async () => {
    failing([down]);
    vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
    vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', '');
    const { App } = await import('../../app/App');
    renderAt(<App />, '/v2/measure');
    expect(await screen.findByText('The workflow is not available.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('in another language', () => {
  it.each([
    ['az', '17,5 f.b.', '-3,2 f.b.'],
    ['ru', '17,5 п.п.', '-3,2 п.п.'],
  ] as const)('the differences between the arms have a comma in %s', async (lang, itt, seen) => {
    useLanguageInTest(lang);
    await open('?tab=experiments', ({ analysis }) => {
      analysis.itt_retention_rate_difference.treatment_minus_control_pp = '17.5';
      analysis.observed_outcome_difference.treatment_minus_control_pp = '-3.2';
    });
    expect(await screen.findByText(itt)).toBeVisible();
    for (const each of document.querySelectorAll('summary')) await userEvent.click(each);
    expect(screen.getByText(seen)).toBeVisible();
  });

  const press = async (names: readonly RegExp[]) => {
    for (const name of names)
      for (const each of screen.queryAllByRole('button', { name })) await userEvent.click(each);
  };
  it.each(
    (['az', 'ru'] as Lang[]).flatMap((lang) =>
      ['retention', 'experiments', 'outcomes'].map((part) => [part, lang] as const),
    ),
  )('%s has every word in %s, its forms open', async (part, lang) => {
    useLanguageInTest(lang);
    const { data } = await open(`?tab=${part}`, (d) => {
      const [row] = d.facts.rows;
      if (row)
        d.facts.first_records.push({
          ...structuredClone(row),
          status: 'unknown',
          ending_mrr: null,
        });
      if (row)
        d.facts.corrections.push({
          correction_id: 'old',
          outcome_id: row.outcome_id,
          sequence: 1,
          status: 'retained',
          ending_mrr: '528.07',
          observed_on: '2026-10-31',
          reason: null,
          provenance: row.provenance,
        });
    });
    const main = await screen.findByRole('tabpanel');
    await waitFor(() => expect(within(main).queryAllByRole('table').length).toBeGreaterThan(0));
    // Every form of the part, and every closed list.
    await press([/Maple Analytics #1$/]);
    for (const each of within(main).queryAllByRole('button', { expanded: false }))
      await userEvent.click(each);
    for (const each of main.querySelectorAll('summary')) await userEvent.click(each);
    // Every message of a wait ends so, in each language.
    await waitFor(() => expect(main.textContent).not.toContain('…'));
    expect(data.facts.corrections).toHaveLength(1);
    expectNothingUntranslated();
  });
});
