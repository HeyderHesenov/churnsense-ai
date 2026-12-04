import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { Segments } from '../../api/queries';
import { App } from '../../app/App';
import { MAIN_ID } from '../../components/shell/Shell';
import { entriesAdded } from '../../test/history';
import { overview } from '../../test/overviewFixtures';
import { contractAlone, contractByTenure, patternsApi, reported } from '../../test/patternsApi';
import { renderAt } from '../../test/render';
import { answer, recordRequests, refuse, server } from '../../test/server';
import { ASSOCIATIONS, FAILED, RANKED, TITLE, WITHHELD } from './copy';

/** The page at ``path`` with the fixture API; ``handlers`` go first, so they answer. */
async function showPatterns(path = '/patterns', handlers: Parameters<typeof server.use> = []) {
  // The tenure card reads the overview's figures (a request the overview page makes too).
  server.use(...handlers, ...patternsApi(), answer('get', '/api/overview', overview()));
  const rendered = renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: TITLE });
  await waitFor(() => table());
  return rendered;
}

const user = () => userEvent.setup({ delay: null });
/** The breakdown's table: the tenure card below it has a table of its own. */
const table = () => within(screen.getByRole('region', { name: 'Breakdown' })).getByRole('table');
/** The page's one live region; a card waiting for its figures shows a status of its own. */
const announcer = () => {
  const found = screen.getAllByRole('status').filter((el) => el.tagName === 'P');
  expect(found).toHaveLength(1);
  return found[0] as HTMLElement;
};
/** A cell by the start of its sentence, which describes it; its figures are its name. */
const cell = (name: string) =>
  within(table()).getByRole('button', { description: (text) => text.startsWith(name) });
const segmentRequests = (seen: URL[]) =>
  seen.filter((u) => u.pathname === '/api/segments').map((u) => u.search);
const ranked = () => screen.getByRole('region', { name: RANKED.title });
const associations = () => screen.getByRole('region', { name: ASSOCIATIONS.title });

/** A hold on the breakdown for ``rows``: answered with ``body`` only when released. */
function holdSegments(rows: string, body: Segments) {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const handler = http.get('/api/segments', async ({ request }) => {
    if (new URL(request.url).searchParams.get('rows') !== rows) return undefined;
    await gate;
    return HttpResponse.json(body);
  });
  return { handler, release: () => act(release) };
}

describe('Patterns: the breakdown', () => {
  it('crosses contract with tenure by default, from the training partition', async () => {
    const seen = recordRequests();
    await showPatterns();
    expect(segmentRequests(seen)).toEqual(['?rows=Contract&cols=tenure']);
    expect(
      screen.getByText(
        'Training partition · 4,000 of 7,000 customers · 1,000 churned · 25.0% observed churn',
      ),
    ).toBeInTheDocument();
    const headers = within(table()).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual([
      'All25.0%',
      '0–31,000 · 42.0%',
      '4–723,000 · 19.3%',
    ]);
    expect(within(table()).getByRole('rowheader', { name: /One year/ })).toHaveTextContent(
      'One year1,000 · 15.0%',
    );
  });

  it('shows a reported group with its rate and size', async () => {
    await showPatterns();
    const reported = cell('Contract One year, tenure 4–72 months');
    expect(reported).toHaveTextContent('15.0%n 988');
    // Label in name (WCAG 2.5.3): the figures shown name the cell; its sentence describes it.
    expect(reported).toHaveAccessibleName('15.0%n 988');
    expect(reported).toHaveAccessibleDescription(
      'Contract One year, tenure 4–72 months: 988 customers, 148 churned. 15.0% observed churn ' +
        '(95% interval 11.9–17.9%), 0.60× the 25.0% of all 4,000 training customers, these included.',
    );
  });

  it('never shows a hidden group’s churn, only its size and why', async () => {
    await showPatterns();
    expect(cell('Contract One year, tenure 0–3 months')).toHaveTextContent('—n<20');
    expect(cell('Contract Month-to-month, tenure 0–3 months')).toHaveTextContent('—held back');
    expect(cell('Contract Two year, tenure 0–3 months')).toHaveTextContent('—none');
    // The hidden groups' churn appears nowhere on the page: not in a cell, the ranking or a description.
    const main = screen.getByRole('main');
    for (const name of ['Month-to-month, tenure 0–3', 'One year, tenure 0–3']) {
      expect(within(ranked()).queryByText((text) => text.includes(name))).toBeNull();
      expect(cell(`Contract ${name}`)).not.toHaveAccessibleDescription(/churned|%/);
      expect(cell(`Contract ${name}`)).not.toHaveAccessibleName(/churned|%/);
    }
    expect(main).not.toHaveTextContent(/probabilit|risk band|predicted/i);
  });

  it('shows the size of every group, hidden ones too, on the customers measure', async () => {
    await showPatterns('/patterns?show=customers');
    expect(cell('Contract One year, tenure 0–3 months')).toHaveTextContent('12n 12');
    expect(cell('Contract One year, tenure 4–72 months')).toHaveTextContent('988n 988');
  });

  it('switches the measure in place, without a history entry', async () => {
    await showPatterns();
    const added = entriesAdded();
    await user().click(screen.getByRole('button', { name: 'Lift' }));
    expect(window.location.search).toBe('?show=lift');
    expect(added()).toBe(0);
    expect(cell('Contract One year, tenure 4–72 months')).toHaveTextContent('0.60×');
    expect(cell('Contract One year, tenure 0–3 months')).toHaveTextContent('—n<20');
  });
});

describe('Patterns: choosing a view', () => {
  it('asks for the rows and columns chosen and keeps them in the address', async () => {
    const seen = recordRequests();
    await showPatterns();
    const added = entriesAdded();
    await user().selectOptions(screen.getByRole('combobox', { name: 'Columns' }), 'PaymentMethod');
    await waitFor(() =>
      expect(segmentRequests(seen)).toContain('?rows=Contract&cols=PaymentMethod'),
    );
    expect(window.location.search).toBe('?cols=PaymentMethod');
    expect(added()).toBe(1);
  });

  it('breaks churn down by one attribute when the columns are none', async () => {
    const seen = recordRequests();
    await showPatterns('/patterns?cols=none');
    // The second is the segments-to-watch card's own view, contract by tenure.
    await waitFor(() =>
      expect(segmentRequests(seen)).toEqual(['?rows=Contract', '?rows=Contract&cols=tenure']),
    );
    expect(within(table()).getAllByRole('columnheader')[1]).toHaveTextContent('Churn rate');
    expect(cell('Contract Two year')).toHaveTextContent('5.0%n 1,000');
    expect(screen.getByRole('button', { name: 'Swap rows and columns' })).toBeDisabled();
  });

  it('swaps rows and columns', async () => {
    const seen = recordRequests();
    await showPatterns();
    await user().click(screen.getByRole('button', { name: 'Swap rows and columns' }));
    await waitFor(() => expect(segmentRequests(seen)).toContain('?rows=tenure&cols=Contract'));
    expect(window.location.search).toBe('?rows=tenure&cols=Contract');
  });

  it('opens a suggested view and marks the one shown', async () => {
    const seen = recordRequests();
    await showPatterns();
    const views = screen.getByRole('group', { name: 'Suggested views' });
    expect(within(views).getByRole('button', { name: 'Contract × tenure' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user().click(within(views).getByRole('button', { name: 'Internet × payment' }));
    await waitFor(() =>
      expect(segmentRequests(seen)).toContain('?rows=InternetService&cols=PaymentMethod'),
    );
  });

  it('never offers or asks for a dimension crossed with itself', async () => {
    const seen = recordRequests();
    await showPatterns('/patterns?rows=tenure&cols=tenure');
    // The second is the segments-to-watch card's own view, contract by tenure.
    await waitFor(() =>
      expect(segmentRequests(seen)).toEqual(['?rows=tenure', '?rows=Contract&cols=tenure']),
    );
    const columns = screen.getByRole('combobox', { name: 'Columns' });
    expect(within(columns).queryByRole('option', { name: 'Tenure (months)' })).toBeNull();
  });

  it('reads an address it does not understand as the default view', async () => {
    const seen = recordRequests();
    await showPatterns('/patterns?rows=gender&cols=Churn&show=probability');
    expect(segmentRequests(seen)).toEqual(['?rows=Contract&cols=tenure']);
  });

  it('keeps the last view, labelled as it is, while the next one loads', async () => {
    const hold = holdSegments('InternetService', contractByTenure({ rows: 'InternetService' }));
    await showPatterns('/patterns', [hold.handler]);
    await user().selectOptions(screen.getByRole('combobox', { name: 'Rows' }), 'InternetService');
    expect(
      await screen.findByText('Showing Contract × tenure while Internet × tenure loads.', {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Breakdown' })).toHaveAttribute('aria-busy', 'true');
    expect(within(table()).getByRole('rowheader', { name: /Month-to-month/ })).toBeInTheDocument();
    hold.release();
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Breakdown' })).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
  });
});

describe('Patterns: pinning a group', () => {
  it('pins a group, links its training customers in the explorer, and lets go on Escape', async () => {
    await showPatterns();
    const group = cell('Contract One year, tenure 4–72 months');
    await user().click(group);
    expect(group).toHaveAttribute('aria-pressed', 'true');
    expect(window.location.search).toBe('?pr=One+year&pc=4-72');
    const link = screen.getByRole('link', {
      name: 'Open these 988 training customers in the customer explorer',
    });
    expect(link).toHaveAttribute(
      'href',
      '/explorer?contract=One+year&tenure_min=4&tenure_max=72&part=train',
    );
    expect(announcer()).toHaveTextContent(/^Pinned: Contract One year/);

    await user().keyboard('{Escape}');
    expect(group).toHaveAttribute('aria-pressed', 'false');
    expect(window.location.search).toBe('');
    expect(screen.queryByRole('link', { name: /Open these/ })).toBeNull();
  });

  it('says a hidden group has no link from here, and that the explorer still lists customers', async () => {
    await showPatterns('/patterns?pr=Month-to-month&pc=0-3');
    expect(
      screen.getByText(
        "A group whose churn is hidden on this page has no link to the explorer from here. The explorer's own filters still list training customers with their outcomes.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open these/ })).toBeNull();
  });

  it('says which dimension the explorer cannot filter', async () => {
    await showPatterns('/patterns?rows=monthly&cols=StreamingTV&pr=%3C%2435&pc=No');
    expect(screen.getByText('The explorer cannot filter by monthly charges.')).toBeInTheDocument();
  });

  it('pins from the ranking, the same group as the table', async () => {
    await showPatterns();
    await user().click(
      within(ranked()).getByRole('button', { name: /^Contract Two year, tenure 4–72 months/ }),
    );
    expect(cell('Contract Two year, tenure 4–72 months')).toHaveAttribute('aria-pressed', 'true');
    await user().click(
      within(ranked()).getByRole('button', { name: /^Contract Two year, tenure 4–72 months/ }),
    );
    expect(cell('Contract Two year, tenure 4–72 months')).toHaveAttribute('aria-pressed', 'false');
  });

  it('lets go of the pin when the view changes', async () => {
    await showPatterns('/patterns?pr=One+year&pc=4-72');
    expect(cell('Contract One year, tenure 4–72 months')).toHaveAttribute('aria-pressed', 'true');
    await user().selectOptions(screen.getByRole('combobox', { name: 'Columns' }), 'none');
    await waitFor(() => expect(window.location.search).toBe('?cols=none'));
  });

  it('ignores a pin the shown view does not hold', async () => {
    await showPatterns('/patterns?pr=One+year&pc=13-24');
    expect(within(table()).queryByRole('button', { pressed: true })).toBeNull();
    expect(screen.queryByRole('link', { name: /Open these/ })).toBeNull();
  });
});

describe('Patterns: the reader keeps their place', () => {
  it('keeps focus on an association after the breakdown it opens arrives', async () => {
    await showPatterns();
    const u = user();
    await u.click(within(associations()).getByRole('button', { name: /^Contract/ }));
    await waitFor(() =>
      expect(within(table()).getAllByRole('columnheader')[1]).toHaveTextContent('Churn rate'),
    );
    const button = within(associations()).getByRole('button', { name: /^Contract/ });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(document.activeElement).toBe(button);
  });

  it('announces the view shown, a pin and its release, outside the busy region', async () => {
    await showPatterns();
    const status = announcer();
    expect(screen.getByRole('region', { name: 'Breakdown' })).not.toContainElement(status);
    expect(status).toHaveTextContent('Showing Contract × tenure.');
    await user().click(cell('Contract One year, tenure 4–72 months'));
    expect(status).toHaveTextContent(/^Pinned: Contract One year/);
    await user().keyboard('{Escape}');
    expect(status).toHaveTextContent('Showing Contract × tenure.');
  });

  it('lets go of a pin from the ranking with Escape too', async () => {
    await showPatterns('/patterns?pr=Two+year&pc=4-72');
    within(ranked())
      .getByRole('button', { name: /^Contract Two year, tenure 4–72 months/ })
      .focus();
    await user().keyboard('{Escape}');
    expect(window.location.search).toBe('');
  });

  it('keeps the pinned group when rows and columns swap', async () => {
    await showPatterns('/patterns?pr=One+year&pc=4-72');
    await user().click(screen.getByRole('button', { name: 'Swap rows and columns' }));
    expect(window.location.search).toBe('?rows=tenure&cols=Contract&pr=4-72&pc=One+year');
  });
});

describe('Patterns: the ranking and the associations', () => {
  it('ranks the highest reported groups with their intervals and sizes', async () => {
    await showPatterns();
    const rows = within(ranked()).getAllByRole('button');
    expect(rows.map((r) => r.textContent)).toEqual([
      'Contract Month-to-month, tenure 4–72 months26.9% 23.8–29.8% · n 1,040',
      'Contract One year, tenure 4–72 months15.0% 11.9–17.9% · n 988',
      'Contract Two year, tenure 4–72 months5.0% 1.9–7.9% · n 1,000',
    ]);
    expect(ranked()).toHaveTextContent(
      'The highest of 3 reported groups, 20 or more customers each.',
    );
  });

  it('opens an attribute the page breaks churn down by, and only those', async () => {
    const seen = recordRequests();
    await showPatterns();
    const list = associations();
    expect(within(list).queryByText(/gender/i)).toBeNull();
    expect(within(list).queryByRole('button', { name: /Online backup/ })).toBeNull();
    expect(within(list).getByText(/Online backup/)).toBeInTheDocument();
    await user().click(within(list).getByRole('button', { name: /^Contract/ }));
    await waitFor(() => expect(segmentRequests(seen)).toContain('?rows=Contract'));
    expect(window.location.search).toBe('?cols=none');
  });

  it('says so when the association ranking is not available', async () => {
    await showPatterns('/patterns', [
      http.get('/api/segments', () => HttpResponse.json(contractByTenure({ association: null }))),
    ]);
    expect(within(associations()).getByText(ASSOCIATIONS.unavailable)).toBeInTheDocument();
  });

  it('says so when no group has enough customers for a rate', async () => {
    await showPatterns('/patterns', [
      http.get('/api/segments', () => HttpResponse.json(contractAlone({ ranked: [] }))),
    ]);
    expect(within(ranked()).getByText(RANKED.empty)).toBeInTheDocument();
  });
});

describe('Patterns: the states of the page', () => {
  it('waits for the breakdown with a skeleton', async () => {
    const hold = holdSegments('Contract', contractByTenure());
    server.use(hold.handler, ...patternsApi(), answer('get', '/api/overview', overview()));
    renderAt(<App />, '/patterns');
    expect(await screen.findByText('Loading the breakdown')).toBeInTheDocument();
    hold.release();
    await waitFor(() => table());
  });

  it('offers a retry that keeps the reader on the page when the breakdown fails', async () => {
    const seen = recordRequests();
    server.use(
      refuse('get', '/api/segments', 500, 'internal_error'),
      answer('get', '/api/overview', overview()),
    );
    renderAt(<App />, '/patterns');
    expect(await screen.findByText(FAILED, {}, { timeout: 3000 })).toBeInTheDocument();
    server.resetHandlers();
    server.use(...patternsApi(), answer('get', '/api/overview', overview()));
    await user().click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => table());
    expect(document.activeElement).toBe(document.getElementById(MAIN_ID));
    expect(segmentRequests(seen).length).toBeGreaterThanOrEqual(3);
  });

  it('says outcomes are withheld, and asks no more', async () => {
    const seen = recordRequests();
    server.use(
      refuse('get', '/api/segments', 503, 'outcomes_withheld'),
      answer('get', '/api/overview', overview()),
    );
    renderAt(<App />, '/patterns');
    expect(await screen.findByText(WITHHELD.title)).toBeInTheDocument();
    expect(screen.getByText(WITHHELD.body)).toBeInTheDocument();
    expect(segmentRequests(seen)).toHaveLength(1);
    // The explorer is showing no outcome either, so the page must not point to one.
    expect(
      screen.getByText(/This is a display rule, not privacy protection\.$/),
    ).toBeInTheDocument();
  });
});

describe('Patterns: what each state of a group shows', () => {
  it('pins exactly one group, without a history entry for the pin or its release', async () => {
    await showPatterns();
    const added = entriesAdded();
    await user().click(cell('Contract Two year, tenure 4–72 months'));
    expect(within(table()).getAllByRole('button', { pressed: true })).toHaveLength(1);
    await user().keyboard('{Escape}');
    expect(added()).toBe(0);
  });

  it('marks the pinned group in the ranking too', async () => {
    await showPatterns('/patterns?pr=One+year&pc=4-72');
    const rows = within(ranked()).getAllByRole('button');
    expect(rows.map((r) => r.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
  });

  it('shows no pin and no explorer link while another view loads', async () => {
    const hold = holdSegments('InternetService', contractByTenure({ rows: 'InternetService' }));
    await showPatterns('/patterns?pr=One+year&pc=4-72', [hold.handler]);
    expect(screen.getByRole('link', { name: /Open these/ })).toBeInTheDocument();
    act(() => {
      window.history.pushState(null, '', '/patterns?rows=InternetService&pr=One+year&pc=4-72');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await screen.findByText(/while Internet × tenure loads/, { selector: '[role="status"]' });
    expect(screen.queryByRole('link', { name: /Open these/ })).toBeNull();
    expect(within(table()).queryByRole('button', { pressed: true })).toBeNull();
    expect(table().closest('[inert]')).not.toBeNull();
    expect(within(ranked()).getAllByRole('button')[0]?.closest('[inert]')).not.toBeNull();
    hold.release();
    await waitFor(() => expect(table().closest('[inert]')).toBeNull());
  });

  it('shades lift either side of 1× by its distance on a log scale', async () => {
    await showPatterns('/patterns?show=lift');
    const below = cell('Contract One year, tenure 4–72 months');
    expect(below).toHaveAttribute('data-side', 'below');
    const lift = 148 / 988 / 0.25;
    // Drawn in twenty steps by a class rule (no style): the step nearest the distance.
    expect(below).toHaveAttribute(
      'data-shade',
      String(Math.round((-Math.log(lift) / Math.log(5)) * 20)),
    );
    expect(below).not.toHaveAttribute('style');
    expect(cell('Contract Month-to-month, tenure 4–72 months')).toHaveAttribute(
      'data-side',
      'above',
    );
  });

  it('describes the group pointed at over the pinned one, then the pin again', async () => {
    await showPatterns('/patterns?pr=One+year&pc=4-72');
    const line = () => screen.getByText(/^(Pinned · )?Contract /, { selector: 'p' }).textContent;
    expect(line()).toMatch(/^Pinned · Contract One year/);
    fireEvent.pointerEnter(cell('Contract Two year, tenure 4–72 months'));
    expect(line()).toMatch(/^Contract Two year, tenure 4–72 months: 1,000/);
    fireEvent.pointerLeave(cell('Contract Two year, tenure 4–72 months'));
    expect(line()).toMatch(/^Pinned · Contract One year/);
  });

  it('keeps the pinned line while the pinned group itself is pointed at, so its link stays put', async () => {
    await showPatterns('/patterns?pr=One+year&pc=4-72');
    const line = () => screen.getByText(/^(Pinned · )?Contract /, { selector: 'p' }).textContent;
    const pinned = line();
    expect(pinned).toMatch(/^Pinned · Contract One year/);
    // Leaving the pinned cell for its explorer link must not reflow what sits above the link.
    fireEvent.pointerEnter(cell('Contract One year, tenure 4–72 months'));
    expect(line()).toBe(pinned);
    fireEvent.focus(cell('Contract One year, tenure 4–72 months'));
    expect(line()).toBe(pinned);
    fireEvent.pointerLeave(cell('Contract One year, tenure 4–72 months'));
    expect(line()).toBe(pinned);
  });
});

describe('Patterns: a new response starts clear', () => {
  it('forgets the group pointed at when the next view arrives', async () => {
    const seen = recordRequests();
    await showPatterns();
    fireEvent.pointerEnter(cell('Contract One year, tenure 4–72 months'));
    expect(
      screen.getByText(/^Contract One year, tenure 4–72 months: 988/, { selector: 'p' }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Columns' }), {
      target: { value: 'PaymentMethod' },
    });
    await waitFor(() =>
      expect(segmentRequests(seen)).toContain('?rows=Contract&cols=PaymentMethod'),
    );
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Breakdown' })).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
    expect(
      screen.getByText(/^Overall observed churn in the training partition/),
    ).toBeInTheDocument();
  });

  it('marks the association asked for while its breakdown loads', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const hold = http.get('/api/segments', async ({ request }) => {
      if (new URL(request.url).searchParams.has('cols')) return undefined;
      await gate;
      return HttpResponse.json(contractAlone());
    });
    await showPatterns('/patterns', [hold]);
    await user().click(within(associations()).getByRole('button', { name: /^Contract/ }));
    await screen.findByText(/while Contract loads/, { selector: '[role="status"]' });
    expect(within(associations()).getByRole('button', { name: /^Contract/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    act(release);
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Breakdown' })).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
  });
});

describe('Patterns, design v4: privacy and the served order', () => {
  // Contract by tenure: Month-to-month has 2,000 customers and 800 churned; its
  // 4–72 group (1,040, 280) is reported and its 0–3 group (960) held back. What a
  // subtraction would reveal of the held-back group: 520 churned, 54.2%.
  const LEAKED = /\b520\b|54\.[0-9]%|0\.54|2\.17×/;

  it.each(['rate', 'customers', 'lift'] as const)(
    'never shows what subtracting a reported group from its margin would reveal (%s)',
    async (show) => {
      await showPatterns(`/patterns?show=${show}`);
      const heldBack = cell('Contract Month-to-month, tenure 0–3 months');
      fireEvent.pointerEnter(heldBack);
      expect(document.body.textContent).not.toMatch(LEAKED);
      fireEvent.click(heldBack);
      expect(document.body.textContent).not.toMatch(LEAKED);
      // Every description a cell carries, read out to assistive technology, too.
      const described = within(table())
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-describedby') ?? '')
        .map((id) => document.getElementById(id)?.textContent ?? '');
      expect(described.join(' ')).not.toMatch(LEAKED);
    },
  );

  it('lists the ranking in the served order, not by rate, and cuts nothing off', async () => {
    const served = contractByTenure({
      ranked: [
        reported('Two year', '4-72', 1000, 50),
        reported('One year', '4-72', 99, 30),
        reported('Month-to-month', '4-72', 21, 15),
      ],
    });
    await showPatterns('/patterns', [http.get('/api/segments', () => HttpResponse.json(served))]);
    const items = within(ranked()).getAllByRole('listitem');
    // 5.0%, 30.3%, 71.4%: ascending, as served; groups of 99 and 21 are kept (no n ≥ 100 rule).
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('5.0%'),
      expect.stringContaining('30.3%'),
      expect.stringContaining('71.4%'),
    ]);
    expect(items[1]).toHaveTextContent('n 99');
    expect(items[2]).toHaveTextContent('n 21');
  });

  it('draws the ranking and associations as SVG from served figures, setting no style', async () => {
    await showPatterns();
    const first = within(ranked()).getAllByRole('listitem')[0];
    if (!first) throw new Error('item');
    const whisker = first.querySelectorAll('svg rect')[1];
    const dot = first.querySelector('svg circle');
    // Month-to-month 4–72: 280 / 1,040 with its served interval, on an axis to 30%.
    const served = reported('Month-to-month', '4-72', 1040, 280);
    const at = (v: number) => (v / 0.3) * 100;
    expect(parseFloat(whisker?.getAttribute('x') ?? '')).toBeCloseTo(at(served.rate_low), 9);
    expect(parseFloat(whisker?.getAttribute('width') ?? '')).toBeCloseTo(
      at(served.rate_high) - at(served.rate_low),
      9,
    );
    expect(parseFloat(dot?.getAttribute('cx') ?? '')).toBeCloseTo(at(served.rate), 9);
    const main = document.getElementById(MAIN_ID);
    expect(ranked().querySelector('[style]')).toBeNull();
    expect(associations().querySelector('[style]')).toBeNull();
    expect(table().querySelector('[style]')).toBeNull();
    expect(main).not.toBeNull();
  });

  it('names the view in the breakdown card, which keeps its region', async () => {
    await showPatterns();
    const breakdown = screen.getByRole('region', { name: 'Breakdown' });
    expect(
      within(breakdown).getByRole('heading', { level: 2, name: 'Contract × tenure' }),
    ).toBeVisible();
    expect(
      within(breakdown).getByText('Observed churn · training partition · as served'),
    ).toBeVisible();
    // The views sit beside it, each a card of its own.
    expect(within(breakdown).queryByRole('region', { name: RANKED.title })).toBeNull();
    expect(within(breakdown).queryByRole('region', { name: ASSOCIATIONS.title })).toBeNull();
  });

  it('asks for one breakdown per view, none for a measure, a pin or a pointer', async () => {
    const seen = recordRequests();
    await showPatterns();
    fireEvent.pointerEnter(cell('Contract One year, tenure 4–72 months'));
    fireEvent.click(cell('Contract One year, tenure 4–72 months'));
    await user().click(screen.getByRole('button', { name: 'Lift' }));
    expect(screen.getByRole('button', { name: 'Lift' })).toHaveAttribute('aria-pressed', 'true');
    expect(segmentRequests(seen)).toEqual(['?rows=Contract&cols=tenure']);
  });
});
