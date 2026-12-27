/**
 * What an experiment can say on Measure (V2.5, release 1): the range of an arm with unknown
 * outcomes, the list that completes them, the first record beside its correction, and what a
 * design can show. Every figure is the API's: change the answer and the page says the other
 * one. The API here keeps its promise about ``request_id``.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { Lang } from '../../i18n/lang';
import { expectNothingUntranslated } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { fx, W, workflowApi } from '../test/workflowApi';

const MEASURE = '/v2/measure';
const LIST = 'Record the unknown outcomes';
const LOST = /^No answer came back, so this may already be saved\./;

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

type Data = ReturnType<typeof fx>;
async function open(change: (data: Data) => void = () => undefined, releases = '1') {
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const data = fx();
  change(data);
  server.use(...workflowApi([], data));
  const { App } = await import('../../app/App');
  const { setLanguage } = await import('../../i18n/lang');
  renderAt(<App />, MEASURE);
  await screen.findByRole('table', { name: 'Assigned accounts by arm' });
  return { data, say: (lang: Lang) => setLanguage(lang) };
}
const arms = () => within(screen.getByRole('table', { name: 'Assigned accounts by arm' }));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const accounts = () =>
  within(screen.getByRole('list', { name: 'Accounts without a known outcome' }));

type Body = { request_id: string; account_id: string; status: string; ending_mrr: string };
/** The list as the server keeps it: an outcome is written once, and its row then leaves. */
function keeping(data: Data, lose = 0) {
  const got: Body[] = [];
  const written: Body[] = [];
  let left = lose;
  server.use(
    http.post(`${W}/experiments/:id/versions/:v/accounts-without-outcome`, async ({ request }) => {
      const body = (await request.json()) as Body;
      got.push(body);
      if (!written.some(({ request_id: id }) => id === body.request_id)) {
        written.push(body);
        data.notKnown.rows = data.notKnown.rows.filter((r) => r.account_id !== body.account_id);
        data.notKnown.total -= 1;
        data.analysis.control.missing -= 1;
      }
      left -= 1;
      if (left >= 0) return HttpResponse.error();
      const { account_id, status, ending_mrr } = body;
      const answer = { account_id, status, ending_mrr, currency: 'USD' };
      return HttpResponse.json({ ...answer, remaining: data.notKnown.total }, { status: 201 });
    }),
  );
  return { got, written };
}

describe('the range of an arm', () => {
  it('shows both ends as the API gives them, and what they do not say', async () => {
    await open();
    expect(arms().getByText('73.6% to 78.9%')).toBeInTheDocument();
    expect(arms().getByText('88.0% to 95.2%')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The two ranges do not overlap: the 5 accounts without a known outcome cannot explain the whole difference. Chance still can. No test is run and no arm is called better.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/This is not a confidence interval/)).toBeInTheDocument();
  });

  it('says another answer when the API gives another', async () => {
    await open(({ analysis }) => {
      analysis.control.retention_range = { lowest_percent: '61.0', highest_percent: '90.7' };
      analysis.ranges_overlap = true;
    });
    expect(arms().getByText('61.0% to 90.7%')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The two ranges overlap: the 5 accounts without a known outcome could explain the whole difference.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Chance still can/)).toBeNull();
  });

  it('shows one rate, and no list, when every outcome is known', async () => {
    await open(({ analysis }) => {
      for (const arm of [analysis.control, analysis.treatment]) {
        Object.assign(arm, { retention_range: null, unknown: 0, missing: 0 });
        Object.assign(arm.itt_retention_rate, { percent: '80.5', unavailable: null });
      }
      analysis.ranges_overlap = null;
    });
    expect(arms().getAllByText('80.5%')).toHaveLength(2);
    expect(screen.queryByText(/two ranges/)).toBeNull();
    expect(screen.queryByText(/confidence interval/)).toBeNull();
    expect(screen.queryByRole('button', { name: LIST })).toBeNull();
  });

  it.each([
    ['az', '73,6–78,9%', /İki aralıq üst-üstə düşmür: nəticəsi bilinməyən 5 hesab/],
    ['ru', '73,6–78,9\u00a0%', /Два диапазона не пересекаются/],
  ] as const)('reads in %s, and the open list stays as it was', async (lang, range, sentence) => {
    const { say } = await open();
    await userEvent.click(button(LIST));
    await userEvent.click(await screen.findByRole('button', { name: /^Retained: .*#11$/ }));
    await userEvent.type(screen.getByLabelText(/^MRR on .*, in USD$/), '12.5');
    say(lang);
    expect(await screen.findByText(sentence)).toBeInTheDocument();
    // Written with its own no-break space, which the matcher would fold.
    expect(document.body.textContent).toContain(range);
    expect(screen.getByRole('textbox', { name: /^MRR.*USD/ })).toHaveValue('12.5');
    expectNothingUntranslated();
  });

  it('is not on the page while the release is closed', async () => {
    const seen = recordRequests();
    await open(undefined, '');
    expect(screen.queryByText(/two ranges/)).toBeNull();
    expect(screen.queryByRole('button', { name: LIST })).toBeNull();
    expect(screen.getAllByText(/^Incomplete: /)).toHaveLength(2);
    await userEvent.click(screen.getByText('Declare a new experiment'));
    expect(screen.queryByText(/will probably not show/)).toBeNull();
    expect(seen.map((url) => url.pathname).join()).not.toMatch(/without-outcome|smallest/);
  });
});

describe('the accounts without a known outcome', () => {
  it('are asked for once the list is opened, six at most, and never by arm', async () => {
    const seen = recordRequests();
    await open();
    const asked = () => seen.filter((url) => url.pathname.endsWith('/accounts-without-outcome'));
    expect(asked()).toHaveLength(0);
    await userEvent.click(button(LIST));
    expect(accounts().getAllByRole('listitem')).toHaveLength(5);
    expect(asked().map((url) => url.search)).toEqual(['?page_size=6']);
    const shown = screen.getByRole('list', { name: 'Accounts without a known outcome' });
    expect(shown.textContent).not.toMatch(/control|treatment|unknown|missing/i);
    expect(screen.getByText(/The arm is not shown/)).toHaveTextContent(
      '5 accounts without a known outcome. The arm is not shown, so that it cannot influence the answer.',
    );
    await userEvent.click(button('Close the list'));
    expect(screen.queryByRole('list', { name: 'Accounts without a known outcome' })).toBeNull();
  });

  it.each(['full', 'empty', 'refused'])(
    'the button names only what is on the page: the wait, then the list (%s)',
    async (state) => {
      const { data } = await open();
      let answer: () => void = () => undefined;
      const awaited = new Promise<void>((resolve) => {
        answer = resolve;
      });
      server.use(
        http.get(`${W}/experiments/:id/versions/:v/accounts-without-outcome`, async () => {
          await awaited;
          if (state === 'full') return HttpResponse.json(data.notKnown);
          if (state === 'empty') return HttpResponse.json({ ...data.notKnown, rows: [], total: 0 });
          return HttpResponse.json({ error: 'not_found', detail: 'gone' }, { status: 404 });
        }),
      );
      const named = () =>
        button('Close the list')
          .getAttribute('aria-controls')
          ?.split(' ')
          .map((id) => {
            const place = document.getElementById(id);
            return place === null ? 'nothing' : place.textContent;
          });
      await userEvent.click(button(LIST));
      expect(named()).toEqual(['Loading the accounts…']);
      answer();
      if (state === 'empty') {
        // Nothing is left to record, so there is no button that could name anything.
        await screen.findByText('No account without a known outcome is left.');
        expect(screen.queryByRole('button', { name: 'Close the list' })).toBeNull();
      } else if (state === 'full') {
        await screen.findByRole('list', { name: 'Accounts without a known outcome' });
        expect(named()?.[0]).toContain('DEMO-ACC-');
      } else {
        await screen.findByRole('button', { name: 'Try again' });
        expect(named()?.[0]).toContain('Try again');
      }
    },
  );

  it('say that six are shown when there are more', async () => {
    await open((data) => {
      data.notKnown.total = 9;
    });
    await userEvent.click(button(LIST));
    expect(
      await screen.findByText(
        /^9 accounts .* The first 6 are shown, and a recorded one makes room/,
      ),
    ).toBeInTheDocument();
  });

  it('a retained one asks for its MRR, and never fills in the starting one', async () => {
    const { data } = await open();
    const { got } = keeping(data);
    await userEvent.click(button(LIST));
    await userEvent.click(await screen.findByRole('button', { name: /^Retained: .*#11$/ }));
    const field = screen.getByLabelText(/^MRR on Oct 31, 2026, in USD$/);
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue('');
    expect(screen.getByText('MRR on Oct 1, 2026: $4,615.21')).toBeInTheDocument();
    for (const wrong of ['', '0', '0.00', '1,250', '-5', '1.2.3', 'ten']) {
      await userEvent.clear(field);
      if (wrong) await userEvent.type(field, wrong);
      await userEvent.click(button('Save as retained'));
      expect(screen.getByText('Write an amount above zero, with a point: 1250.50.')).toBeVisible();
      expect(field).toHaveFocus();
    }
    expect(got).toHaveLength(0);
    await userEvent.clear(field);
    await userEvent.type(field, '4000.50');
    await userEvent.click(button('Save as retained'));
    const told = await screen.findByText(/^Recorded for Synthetic Lumen Learning #11: retained\./);
    expect(told).toHaveTextContent('4 accounts without a known outcome.');
    await waitFor(() => expect(told).toHaveFocus());
    expect(got).toMatchObject([
      { account_id: 'DEMO-ACC-000011', status: 'retained', ending_mrr: '4000.50' },
    ]);
    expect(Object.keys(got[0] ?? {}).sort()).toEqual([
      'account_id',
      'ending_mrr',
      'request_id',
      'status',
    ]);
    expect(accounts().getAllByRole('listitem')).toHaveLength(4);
  });

  it('a churned one takes a second step too, and is sent with zero', async () => {
    const { data } = await open();
    const { got } = keeping(data);
    await userEvent.click(button(LIST));
    const churned = await screen.findByRole('button', { name: /^Churned: .*#12$/ });
    await userEvent.click(churned);
    expect(screen.getByText('Its MRR on Oct 31, 2026 is recorded as zero.')).toBeInTheDocument();
    await userEvent.click(button('Cancel'));
    expect(churned).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Save as churned' })).toBeNull();
    expect(got).toHaveLength(0);
    await userEvent.click(churned);
    await userEvent.click(button('Save as churned'));
    await screen.findByText(/^Recorded for .*#12: churned\./);
    expect(got).toMatchObject([{ status: 'churned', ending_mrr: '0' }]);
  });

  it('a lost answer found written is told as recorded, and nothing is sent twice', async () => {
    const { data } = await open();
    const { got, written } = keeping(data, 1);
    await userEvent.click(button(LIST));
    await userEvent.click(await screen.findByRole('button', { name: /^Churned: .*#12$/ }));
    await userEvent.click(button('Save as churned'));
    const told = await screen.findByText(/^The outcome of .*#12 is recorded\./);
    await waitFor(() => expect(told).toHaveFocus());
    expect(screen.queryByText(LOST)).toBeNull();
    expect([got.length, written.length]).toEqual([1, 1]);
  });

  it('while the list cannot be read again, the same account keeps its ID, also when changed', async () => {
    const { data } = await open();
    const { got, written } = keeping(data, 2);
    await userEvent.click(button(LIST));
    await userEvent.click(await screen.findByRole('button', { name: /^Retained: .*#12$/ }));
    server.use(
      http.get(`${W}/experiments/:id/versions/:v/accounts-without-outcome`, () =>
        HttpResponse.error(),
      ),
    );
    const field = screen.getByLabelText(/^MRR on .*, in USD$/);
    await userEvent.type(field, '5');
    await userEvent.click(button('Save as retained'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
    expect(screen.getByRole('alert')).toHaveTextContent(LOST);
    expect(field).toHaveValue('5');
    await userEvent.type(field, '0');
    await userEvent.click(button('Save as retained'));
    await waitFor(() => expect(got).toHaveLength(2));
    await userEvent.click(button(/^Churned: .*#12$/));
    await userEvent.click(button('Save as churned'));
    await waitFor(() => expect(got).toHaveLength(3));
    expect(new Set(got.map(({ request_id: id }) => id)).size).toBe(1);
    expect(written).toHaveLength(1);
  });

  it('a refusal is told in the page’s words, and the form stays', async () => {
    await open();
    server.use(
      http.post(`${W}/experiments/:id/versions/:v/accounts-without-outcome`, () =>
        HttpResponse.json(
          { error: 'outcome_known', detail: 'Refused by a test.', problems: [] },
          { status: 409 },
        ),
      ),
    );
    await userEvent.click(button(LIST));
    await userEvent.click(await screen.findByRole('button', { name: /^Churned: .*#12$/ }));
    await userEvent.click(button('Save as churned'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The outcome of this account is already known.',
    );
    expect(button('Save as churned')).toBeEnabled();
  });

  it('an older version is only read: its range is there, the list is not', async () => {
    const { data } = await open((d) => {
      const [first] = d.trialDetail.versions;
      if (!first) throw new Error('no version');
      const second = structuredClone(first);
      second.definition.version = 2;
      d.trialDetail.versions = [first, second];
      d.trials.experiments = [second];
    });
    expect(data.trialDetail.versions).toHaveLength(2);
    expect(button(LIST)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Version'), '1');
    expect(
      await screen.findByText(
        'Read only. A newer version was declared, so this one changes no more.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('73.6% to 78.9%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: LIST })).toBeNull();
  });
});

describe('a corrected outcome', () => {
  it('stands beside its first record in the list of outcomes', async () => {
    await open((data) => {
      const [row] = data.facts.rows;
      if (!row) throw new Error('no outcome');
      const first = structuredClone(row);
      Object.assign(first, { status: 'unknown', ending_mrr: null });
      first.provenance.recorded.at = '2026-10-31T09:15:00Z';
      row.provenance.recorded.at = '2026-11-04T09:00:00Z';
      data.facts.first_records = [first];
    });
    const table = await screen.findByRole('table', { name: 'Recorded outcomes' });
    expect(within(table).getAllByText(/First record/)).toHaveLength(1);
    expect(within(table).getByText(/First record/)).toHaveTextContent(
      'First record: unknown, Oct 31, 2026Correction: Nov 4, 2026',
    );
  });
});

describe('what a design can show, before it is declared', () => {
  const sentence = () => screen.queryByText(/(will|would) probably not show/);

  it('is asked for when the form is opened, once for each complete design', async () => {
    const seen = recordRequests();
    const { data } = await open();
    const asked = () =>
      seen.filter((url) => url.pathname.endsWith('/smallest-difference')).map((url) => url.search);
    expect(asked()).toEqual([]);
    const form = screen.getByText('Declare a new experiment').closest('details');
    if (!form) throw new Error('no form');
    form.open = true;
    fireEvent(form, new Event('toggle'));
    const said = (await within(form).findByText(/will probably not show/)).closest('p');
    const { smallest } = data;
    expect(said).toHaveTextContent(
      `A difference under about ${smallest.smallest_points ?? ''} points will probably not show. In the last window of the same length, 9.8% of customers left. That window is Oct 1, 2026 to Oct 31, 2026: 40 left of 405 with a known outcome. This counts every account that can be enrolled on Oct 31, 2026, ${String(smallest.accounts)} in all, at 80% power and a 5% level.`,
    );
    expect(asked()).toEqual([
      '?enrollment_start=2026-10-31&outcome_window_days=30&control_percent=50',
    ]);
    const days = within(form).getByLabelText('Outcome window, days');
    fireEvent.change(days, { target: { value: '3' } }); // no design yet, so no question
    expect(sentence()).toBeNull();
    fireEvent.change(days, { target: { value: '90' } });
    await waitFor(() => expect(asked()).toHaveLength(2));
  });

  it('says so when not even a treatment arm that nobody leaves would show', async () => {
    await open((data) => Object.assign(data.smallest, { accounts: 60, smallest_points: null }));
    const form = screen.getByText('Declare a new experiment').closest('details');
    if (!form) throw new Error('no form');
    form.open = true;
    fireEvent(form, new Event('toggle'));
    const said = await within(form).findByText(
      'Even if nobody in the treatment arm left, the difference would probably not show.',
    );
    expect(said.closest('p')).toHaveTextContent(/9\.8% of customers left.* 60 in all/);
    expect(within(form).queryByText(/With fewer accounts/)).toBeNull();
  });

  it.each([
    ['there is no such window', { expected: null, smallest_points: null }],
    ['nobody can be enrolled', { accounts: 0, smallest_points: null }],
  ])('says nothing when %s', async (_, change) => {
    await open((data) => Object.assign(data.smallest, change));
    const form = screen.getByText('Declare a new experiment').closest('details');
    if (!form) throw new Error('no form');
    form.open = true;
    fireEvent(form, new Event('toggle'));
    await waitFor(() => expect(screen.queryByText(/Working out/)).toBeNull());
    expect(sentence()).toBeNull();
    expect(within(form).getByRole('button', { name: 'Declare the experiment' })).toBeEnabled();
  });
});
