import { screen, waitFor, within } from '@testing-library/react';
import type { Overview } from '../../api/queries';
import { App } from '../../app/App';
import { overview } from '../../test/overviewFixtures';
import { contractByTenure, hidden, patternsApi, reported } from '../../test/patternsApi';
import { renderAt } from '../../test/render';
import { answer, recordRequests, refuse, server } from '../../test/server';

/**
 * The tenure and watch cards moved from the overview to the patterns page
 * (v80 E-4). They read the overview's cached figures and the page's default
 * Contract × tenure breakdown: no request of their own beyond those.
 */
/**
 * A card by its heading, once its figures (or its refusal) have arrived. The
 * card is looked up afresh each time: a loaded card replaces the waiting one.
 */
async function card(name: string): Promise<HTMLElement> {
  // The whole page renders first, which is slow under jsdom: allow it the time.
  return waitFor(
    () => {
      const found = screen.getByText(name, { selector: 'h2' }).closest('section');
      if (!found) throw new Error(`${name} is not a card`);
      expect(found.querySelector('[role="status"]')).toBeNull();
      return found;
    },
    { timeout: 6000 },
  );
}

function showPatterns(book: Overview = overview()) {
  server.use(...patternsApi(), answer('get', '/api/overview', book));
  return renderAt(<App />, '/patterns');
}

describe('Patterns: segments to watch', () => {
  it('shows the API’s ranked groups in its order, the first four, with its lift and size', async () => {
    const seen = recordRequests();
    const ranked = [
      reported('Month-to-month', '0-3', 400, 240),
      reported('Month-to-month', '4-72', 1040, 280),
      reported('One year', '0-3', 100, 20),
      reported('One year', '4-72', 988, 148),
      reported('Two year', '4-72', 1000, 50),
    ];
    server.use(...patternsApi(), answer('get', '/api/overview', overview()));
    // Added after, so it answers first.
    server.use(answer('get', '/api/segments', contractByTenure({ ranked })));
    renderAt(<App />, '/patterns');
    const watch = await card('Segments to watch');
    expect(watch).toHaveAccessibleName('Segments to watch');
    const items = within(watch).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent(
      'Contract Month-to-month, tenure 0–3 months60.0%2.4× avg · n 400',
    );
    expect(items[3]).toHaveTextContent('Contract One year, tenure 4–72 months');
    expect(watch).toHaveTextContent('TRAIN · 4,000');
    expect(watch).toHaveTextContent('20 or more customers each');
    // The card shares the page's default breakdown: one request, not two.
    const asked = seen.filter((url) => url.pathname === '/api/segments');
    expect(asked).toHaveLength(1);
    expect(asked[0]?.searchParams.get('rows')).toBe('Contract');
    expect(asked[0]?.searchParams.get('cols')).toBe('tenure');
    // It lives on the patterns page now, so it links nowhere else.
    expect(within(watch).queryByRole('link', { name: /All patterns/ })).toBeNull();
  });

  it('says outcomes are withheld, with the overview’s reason, when the overview withholds them', async () => {
    showPatterns(overview({ withheld_reason: 'the split is unverified.' }));
    // Looked up afresh: once the overview says so, the withheld card replaces the listing.
    await waitFor(
      () =>
        expect(
          screen.getByText('Segments to watch', { selector: 'h2' }).closest('section'),
        ).toHaveTextContent('Observed outcomes are withheld: the split is unverified.'),
      { timeout: 6000 },
    );
  });

  it('shows neither card when the API withholds the breakdown, the page saying why once', async () => {
    server.use(
      refuse('get', '/api/segments', 503, 'outcomes_withheld'),
      answer('get', '/api/overview', overview()),
    );
    renderAt(<App />, '/patterns');
    expect(
      await screen.findByText('Observed outcomes are withheld', {}, { timeout: 6000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Segments to watch')).toBeNull();
    expect(screen.queryByText('Churn by tenure')).toBeNull();
  });
});

describe('Patterns: churn by tenure', () => {
  it('names the tenure card by what it shows, drawing no trend of its own', async () => {
    showPatterns(overview({ lifecycle: null, withheld_reason: 'the split is unverified.' }));
    expect(await card('Churn by tenure')).toHaveAccessibleName('Churn by tenure');
  });

  it('shows when in the relationship customers left', async () => {
    showPatterns();
    const tenure = await card('Churn by tenure');
    const table = within(tenure).getByRole('table', {
      name: 'Observed churn by tenure, training partition',
    });
    // Every reported bucket at or below the one before: the title may say churn falls.
    expect(tenure).not.toHaveTextContent(/front-loaded/i);
    expect(tenure).toHaveTextContent('median 10 mo churned · 37 stayed');
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('0–3 months56.3% (360 of 640)');
    expect(tenure).toHaveTextContent('avg 25.0%');
    expect(within(tenure).getByText('TRAIN · 4,200')).toBeInTheDocument();
  });

  it('names the card by what its figures show, and breaks the line at a hidden bucket', async () => {
    const book = overview();
    const lifecycle = book.lifecycle;
    if (!lifecycle) throw new Error('the fixture has a lifecycle');
    showPatterns({
      ...book,
      lifecycle: {
        ...lifecycle,
        buckets: [
          reported('0-3', null, 640, 360),
          hidden('4-6', null, 12),
          reported('7-12', null, 560, 400),
        ],
      },
    });
    const tenure = await card('Churn by tenure');
    expect(tenure).toHaveTextContent('hidden');
    // Two dots, no area under a broken line.
    expect(tenure.querySelectorAll('circle')).toHaveLength(2);
    expect(tenure.querySelector('path[fill^="url("]')).toBeNull();
    const path = tenure.querySelector('path')?.getAttribute('d') ?? '';
    expect(path.match(/M/g)).toHaveLength(2);
  });

  it('offers a retry in place when the overview fails', async () => {
    server.use(...patternsApi(), refuse('get', '/api/overview', 500, 'internal_error'));
    renderAt(<App />, '/patterns');
    expect(await screen.findByRole('button', { name: /Retry|Try again/ })).toBeInTheDocument();
  });
});
