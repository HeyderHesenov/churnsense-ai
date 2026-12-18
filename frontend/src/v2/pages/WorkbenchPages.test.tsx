import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { navigate } from '../../app/router';
import { entriesAdded } from '../../test/history';
import { recordRequests, server } from '../../test/server';
import { renderV2 } from '../test/render';
import {
  ACCOUNT,
  accountDetail,
  accountPage,
  ACCOUNTS,
  SUMMARY,
  summary,
  v2Answer,
  v2Refuse,
  v2Respond,
  workflowOff,
} from '../test/v2Api';

/** The list's query strings, in the order the page asked. */
function listQueries(): URLSearchParams[] {
  const seen: URLSearchParams[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname === ACCOUNTS) seen.push(url.searchParams);
  });
  return seen;
}

// The preview's API without its workflow switch: the M2 pages as they were.
beforeEach(() => server.use(workflowOff()));

describe('the portfolio', () => {
  it('shows the synthetic dataset, its snapshot date and the API’s figures', async () => {
    server.use(v2Answer('get', SUMMARY, summary()));
    renderV2('/v2/portfolio');

    const banner = await screen.findByRole('note', { name: 'About this data' });
    expect(banner).toHaveTextContent('Synthetic demo data');
    expect(banner).toHaveTextContent('Snapshot October 31, 2026');
    expect(banner).toHaveTextContent('500 generated accounts');
    expect(banner).toHaveTextContent('Not your uploaded file, not real customers');

    // PO-1: the stacked level card, its total beside the level rows that link to the list.
    const levelCard = screen.getByRole('region', { name: 'Accounts by rule level' });
    expect(within(levelCard).getByText('500')).toBeInTheDocument();
    const tiles = within(levelCard).getByRole('group', { name: 'Accounts by rule level' });
    expect(within(tiles).getByText('Attention').closest('a')).toHaveAttribute(
      'href',
      '/v2/accounts?level=attention',
    );
    for (const figure of ['184', '79', '132', '105']) {
      expect(within(tiles).getByText(figure)).toBeInTheDocument();
    }
    expect(within(tiles).getByText('22 trialing · 29 paused · 54 canceled')).toBeInTheDocument();

    // PO-3: one card per currency, each with its own amounts.
    const usd = screen.getByRole('article', { name: 'USD recurring revenue' });
    expect(usd).toHaveTextContent('$2,180,361.10');
    expect(usd).toHaveTextContent('$1,237,413.44');
    const eur = screen.getByRole('article', { name: 'EUR recurring revenue' });
    expect(eur).toHaveTextContent('€364,090.44');
    expect(screen.getByText(/not a forecast of lost revenue/)).toBeInTheDocument();

    // PO-4: each renewal window under its level's badge, not the raw severity value.
    const [soon] = within(screen.getByRole('list', { name: 'Renewal windows' })).getAllByRole(
      'listitem',
    );
    expect(soon).toHaveTextContent(/^Attention50 accounts0–30 days to renewal$/);
    expect(screen.getByText(/not by a model: there is no probability/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Rules' })).toHaveTextContent('payment_past_due');
    expect(screen.getByText(/Synthetic preview data: every account/)).toBeInTheDocument();
  });

  it('lights the level a reader points at or tabs to, the bubble giving its count', async () => {
    server.use(v2Answer('get', SUMMARY, summary()));
    renderV2('/v2/portfolio');
    const levelCard = await screen.findByRole('region', { name: 'Accounts by rule level' });
    const rows = within(levelCard).getByRole('group', { name: 'Accounts by rule level' });
    const row = (name: string) => within(rows).getByText(name).closest('a') as HTMLElement;
    const bubble = levelCard.querySelector('[data-tip-show]') as HTMLElement;
    expect(bubble).toHaveAttribute('data-tip-show', 'false');

    // A row in keyboard focus.
    act(() => row('Watch').focus());
    expect(bubble).toHaveAttribute('data-tip-show', 'true');
    expect(bubble).toHaveAttribute('data-tip', 'Watch: 79 of 500');
    expect(row('Watch')).toHaveAttribute('data-dim', 'false');
    expect(row('Attention')).toHaveAttribute('data-dim', 'true');
    act(() => row('Watch').blur());
    expect(bubble).toHaveAttribute('data-tip-show', 'false');
    expect(row('Attention')).toHaveAttribute('data-dim', 'false');

    // A pointer over a segment of the bar.
    const segment = levelCard.querySelector('rect[data-level="attention"]') as SVGRectElement;
    await userEvent.hover(segment);
    expect(bubble).toHaveAttribute('data-tip', 'Attention: 184 of 500');
    expect(row('Watch')).toHaveAttribute('data-dim', 'true');
    await userEvent.unhover(segment);
    expect(bubble).toHaveAttribute('data-tip-show', 'false');
  });

  it('says so when the summary cannot be loaded, and loads it again', async () => {
    let calls = 0;
    server.use(
      http.get(SUMMARY, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { error: 'internal_error', detail: 'x', problems: [] },
              { status: 500 },
            )
          : HttpResponse.json(summary());
      }),
    );
    renderV2('/v2/portfolio');
    expect(await screen.findByText(/summary could not be loaded/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByRole('note', { name: 'About this data' })).toBeInTheDocument();
  });

  it('shows a placeholder while the summary loads', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      v2Respond('get', SUMMARY, async () => {
        await held;
        return summary();
      }),
    );
    renderV2('/v2/portfolio');
    expect(await screen.findByText('Loading the portfolio')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('note', { name: 'About this data' })).toBeInTheDocument();
  });
});

describe('the account list', () => {
  beforeEach(() => server.use(v2Answer('get', SUMMARY, summary())));

  it('shows the API’s rows: level, signals, amount, renewal and where to look', async () => {
    const queries = listQueries();
    server.use(v2Answer('get', ACCOUNTS, accountPage()));
    renderV2('/v2/accounts');

    const row = await screen.findByRole('row', { name: /Synthetic Copper Works #188/ });
    // The API's own page, pages and total.
    expect(screen.getByText('Page 1 of 20 · 500 accounts')).toBeInTheDocument();
    expect(within(row).getByText('Attention')).toBeInTheDocument();
    expect(within(row).getByText('Renewal approaching')).toBeInTheDocument();
    expect(within(row).getByText('€2,890.38')).toBeInTheDocument();
    expect(within(row).getByText('Oct 31, 2026')).toBeInTheDocument();
    // AC-3: a renewal on the snapshot date reads "today", as the artboard words it.
    expect(within(row).getByText('today')).toBeInTheDocument();
    expect(within(row).getByText(/Prepare for the renewal/)).toBeInTheDocument();
    expect(within(row).getByRole('link')).toHaveAttribute('href', '/v2/account?id=DEMO-ACC-000188');

    const paused = screen.getByRole('row', { name: /Synthetic Pine Labs #7/ });
    expect(within(paused).getAllByText('Not assessed')).toHaveLength(2);

    expect(screen.getByRole('note', { name: 'About this data' })).toHaveTextContent(
      'October 31, 2026',
    );
    expect(queries[0]?.toString()).toBe('sort=priority&page=1&page_size=25');
  });

  it('asks the API for each filter, sort and page the reader chooses', async () => {
    const queries = listQueries();
    server.use(v2Respond('get', ACCOUNTS, () => accountPage()));
    renderV2('/v2/accounts');
    await screen.findByRole('row', { name: /Synthetic Copper Works/ });

    // AC-1: each level chip carries the portfolio summary's own count.
    await userEvent.click(await screen.findByRole('button', { name: 'Attention 184' }));
    await waitFor(() => expect(queries.at(-1)?.getAll('level')).toEqual(['attention']));
    await userEvent.click(screen.getByRole('button', { name: 'Watch 79' }));
    await waitFor(() => expect(queries.at(-1)?.getAll('level')).toEqual(['attention', 'watch']));
    await userEvent.click(screen.getByRole('button', { name: 'Past due' }));
    await waitFor(() => expect(queries.at(-1)?.getAll('status')).toEqual(['past_due']));

    // Order, currency and renewal window are segmented controls (v85), one button each.
    const order = screen.getByRole('group', { name: 'Order' });
    const currency = screen.getByRole('group', { name: 'Currency' });
    const byMrr = within(order).getByRole('button', { name: 'Highest MRR' });
    expect(byMrr).toBeDisabled();
    await userEvent.click(within(currency).getByRole('button', { name: 'USD' }));
    await waitFor(() => expect(queries.at(-1)?.get('currency')).toBe('USD'));
    expect(within(currency).getByRole('button', { name: 'USD' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(byMrr).toBeEnabled();
    await userEvent.click(byMrr);
    await waitFor(() => expect(queries.at(-1)?.get('sort')).toBe('mrr_desc'));
    // A currency cleared takes the one-currency order with it.
    await userEvent.click(within(currency).getByRole('button', { name: 'All' }));
    // That view was loaded before, so it is shown from the cache rather than asked again.
    await waitFor(() =>
      expect(within(order).getByRole('button', { name: 'Priority' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(window.location.search).not.toMatch(/currency|sort/);

    await userEvent.click(
      within(screen.getByRole('group', { name: 'Renewing within' })).getByRole('button', {
        name: '90 days',
      }),
    );
    await waitFor(() => expect(queries.at(-1)?.get('renewal_within_days')).toBe('90'));

    await userEvent.type(screen.getByRole('searchbox', { name: /Search account/ }), 'Copper');
    await waitFor(() => expect(queries.at(-1)?.get('q')).toBe('Copper'));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Segment (whole name, any case)' }),
      'SMB',
    );
    await waitFor(() => expect(queries.at(-1)?.get('segment')).toBe('SMB'));

    await userEvent.click(screen.getByRole('button', { name: /Next page/ }));
    await waitFor(() => expect(queries.at(-1)?.get('page')).toBe('2'));
    expect(window.location.search).toContain('page=2');
  });

  it('leaves the page, the address and the API alone for a control’s chosen option', async () => {
    const queries = listQueries();
    server.use(v2Respond('get', ACCOUNTS, () => accountPage({ page: 4 })));
    renderV2('/v2/accounts?page=4');
    await screen.findByRole('row', { name: /Synthetic Copper Works/ });
    const asked = queries.length;
    const added = entriesAdded();

    const chosen = [
      ['Rows per page', '25'],
      ['Currency', 'All'],
      ['Order', 'Priority'],
      ['Renewing within', 'Any time'],
    ] as const;
    for (const [group, name] of chosen) {
      const button = within(screen.getByRole('group', { name: group })).getByRole('button', {
        name,
      });
      expect(button).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(button);
    }

    expect(window.location.search).toBe('?page=4');
    expect(added()).toBe(0);
    expect(screen.getByText('Page 4 of 20 · 500 accounts')).toBeInTheDocument();
    // A change would have asked at once; give it the chance before saying none was sent.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(queries).toHaveLength(asked);
  });

  it('reads a linked view from the address', async () => {
    const queries = listQueries();
    server.use(v2Answer('get', ACCOUNTS, accountPage()));
    renderV2('/v2/accounts?level=watch&status=active&currency=EUR&sort=mrr_desc&page_size=50');
    await screen.findByRole('row', { name: /Synthetic Copper Works/ });
    const query = queries[0];
    expect(query?.getAll('level')).toEqual(['watch']);
    expect(query?.getAll('status')).toEqual(['active']);
    expect(query?.get('currency')).toBe('EUR');
    expect(query?.get('sort')).toBe('mrr_desc');
    expect(query?.get('page_size')).toBe('50');
    // AC-1: with EUR chosen, the chip counts are the summary's EUR counts.
    expect(await screen.findByRole('button', { name: 'Watch 16' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('an empty result offers to clear the filters', async () => {
    server.use(
      v2Respond('get', ACCOUNTS, (request) =>
        new URL(request.url).searchParams.has('q')
          ? accountPage({ total: 0, pages: 0, rows: [] })
          : accountPage(),
      ),
    );
    renderV2('/v2/accounts?q=nothing');
    const empty = (await screen.findByText('No account matches')).closest('[role="status"]');
    expect(empty).not.toBeNull();
    // The filter bar offers it too (v85 artboard); the empty state's own button is the one here.
    expect(screen.getAllByRole('button', { name: 'Clear the filters' })).toHaveLength(2);
    await userEvent.click(
      within(empty as HTMLElement).getByRole('button', { name: 'Clear the filters' }),
    );
    expect(await screen.findByRole('row', { name: /Synthetic Copper Works/ })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('shows the reasons the API refused a filter', async () => {
    server.use(v2Refuse('get', ACCOUNTS, 422, 'invalid_input', ['sort=mrr_desc needs a currency']));
    renderV2('/v2/accounts?sort=mrr_desc');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The server refused these filters.');
    expect(alert).toHaveTextContent('sort=mrr_desc needs a currency');
  });

  it('says so when the list cannot be loaded, and loads it again', async () => {
    let calls = 0;
    server.use(
      http.get(ACCOUNTS, () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json(accountPage());
      }),
    );
    renderV2('/v2/accounts');
    expect(await screen.findByText(/accounts could not be loaded/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByRole('row', { name: /Synthetic Copper Works/ })).toBeInTheDocument();
  });
});

describe('an account', () => {
  it('shows the subscription, each signal with its evidence, and the history', async () => {
    let asked = '';
    server.use(
      v2Respond('get', ACCOUNT, (request) => {
        asked = new URL(request.url).pathname;
        return accountDetail();
      }),
    );
    renderV2('/v2/account?id=DEMO-ACC-000188');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Synthetic Copper Works #188' }),
    ).toBeInTheDocument();
    expect(asked).toBe('/api/v2/accounts/DEMO-ACC-000188');

    expect(screen.getByRole('note', { name: 'About this data' })).toHaveTextContent(
      'October 31, 2026',
    );
    // The API's sentences, with their ISO dates written as the page writes every date.
    expect(screen.getByText('Where to look first.').parentElement).toHaveTextContent(
      'Prepare for the renewal on October 31, 2026.',
    );
    const signals = screen.getByRole('list', { name: 'Signals' });
    expect(signals).toHaveTextContent('The next renewal is today, on October 31, 2026.');
    expect(screen.getByRole('main')).not.toHaveTextContent(/\b\d{4}-\d{2}-\d{2}\b/);
    expect(signals).toHaveTextContent('Renewal approaching');
    expect(signals).toHaveTextContent('0 days');
    expect(screen.getByLabelText('Evidence: Renewal approaching')).toHaveTextContent(
      'renewal_date · Oct 31, 2026',
    );
    expect(screen.getByRole('list', { name: 'Rules not applied' })).toHaveTextContent(
      'sessions_decline: No snapshot 30 to 45 days earlier to compare with.',
    );
    expect(screen.getByText('365 days')).toBeInTheDocument();

    // AD-5: the chart keeps its own screen-reader table; this is the visible history table.
    const history = screen.getByRole('table', { name: 'Snapshot history table' });
    const rows = within(history).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('Sep 1, 2026');
    expect(rows[1]).toHaveTextContent('No signals');
    expect(rows[2]).toHaveTextContent('Attention');
  });

  it('says so for an ID the dataset does not have', async () => {
    server.use(v2Refuse('get', ACCOUNT, 404, 'not_found'));
    renderV2('/v2/account?id=DEMO-ACC-999999');
    expect(await screen.findByText('There is no such account')).toBeInTheDocument();
    // The way back is in the top bar and under the message, as in the artboard.
    for (const back of screen.getAllByRole('link', { name: 'Back to the accounts' })) {
      expect(back).toHaveAttribute('href', '/v2/accounts');
    }
  });

  it('asks for nothing without an ID', async () => {
    const seen = recordRequests();
    renderV2('/v2/account');
    expect(await screen.findByText('No account chosen')).toBeInTheDocument();
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2'))).toEqual([]);
  });

  it('a server failure can be retried', async () => {
    let calls = 0;
    server.use(
      http.get('/api/v2/accounts/:id', () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json(accountDetail());
      }),
    );
    renderV2('/v2/account?id=DEMO-ACC-000188');
    expect(await screen.findByText(/account could not be loaded/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    // Focus stays on the page's heading while the account loads again, and after.
    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toHaveFocus();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Synthetic Copper Works #188' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toHaveFocus();
  });
});

describe('the requests the preview makes', () => {
  it('are the M1 and M2 routes, and on an account one probe of the workflow, which is off', async () => {
    const seen = recordRequests();
    server.use(
      v2Answer('get', SUMMARY, summary()),
      v2Answer('get', ACCOUNTS, accountPage()),
      v2Answer('get', ACCOUNT, accountDetail()),
    );
    renderV2('/v2');
    await screen.findByRole('heading', { level: 1, name: 'Retention workspace preview' });
    for (const [path, ready] of [
      ['/v2/data-hub', 'Choose a CSV file of account snapshots'],
      ['/v2/portfolio', 'Monthly recurring revenue by currency'],
      ['/v2/accounts', 'Account list'],
      ['/v2/account?id=DEMO-ACC-000188', 'Snapshot history'],
    ] as const) {
      act(() => navigate(path));
      expect(await screen.findByText(ready)).toBeInTheDocument();
    }
    const allowed = [
      /^\/api\/v2\/portfolio\/summary$/,
      /^\/api\/v2\/accounts$/,
      /^\/api\/v2\/accounts\/[^/]+$/,
      // The account page asks whether the workflow is on; off (404), it asks nothing more.
      /^\/api\/v2\/workflow\/status$/,
    ];
    expect(seen.length).toBeGreaterThan(0);
    for (const url of seen) {
      expect(
        allowed.some((pattern) => pattern.test(url.pathname)),
        url.pathname,
      ).toBe(true);
    }
  });
});
