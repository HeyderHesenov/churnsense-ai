/**
 * The V2 Preview exists only in a build made with VITE_CHURNSENSE_V2_PREVIEW=1.
 * Off (the default, and every deployed build): no V2 link, no V2 page and no
 * V2 request; the dashboard is as it was. On: one link in the dashboard's
 * navigation, and the workspace under /v2.
 */
import { screen, within } from '@testing-library/react';
import { overviewApi } from '../test/overviewApi';
import { renderAt } from '../test/render';
import { recordRequests, server } from '../test/server';
import { accountDetail, summary, v2Answer, v2Refuse } from './test/v2Api';

const FLAG = 'VITE_CHURNSENSE_V2_PREVIEW';

/** The app as a build with the switch at ``value`` would load it. */
async function appBuiltWith(value: string | undefined) {
  vi.resetModules();
  if (value === undefined) vi.unstubAllEnvs();
  else vi.stubEnv(FLAG, value);
  return (await import('../app/App')).App;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('with the preview switch off (the default)', () => {
  beforeEach(() => server.use(...overviewApi()));

  it('is off in the test environment, as in a default build', () => {
    expect(import.meta.env[FLAG]).toBeUndefined();
  });

  it.each(['/v2', '/v2/data-hub', '/v2/portfolio', '/v2/accounts', '/v2/account?id=X'])(
    '%s is no page, and nothing is asked of /api/v2',
    async (path) => {
      const seen = recordRequests();
      const App = await appBuiltWith(undefined);
      renderAt(<App />, path);
      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
        'There is no page here',
      );
      expect(seen.filter((url) => url.pathname.startsWith('/api/v2'))).toEqual([]);
    },
  );

  it('the dashboard’s navigation has no V2 link', async () => {
    const App = await appBuiltWith(undefined);
    renderAt(<App />, '/');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    expect(within(nav).queryByRole('group', { name: 'V2 Prototype' })).toBeNull();
    expect(within(nav).queryByRole('link', { name: /^(Data Hub|Portfolio|Accounts):/ })).toBeNull();
    expect(nav.querySelector('a[href^="/v2"]')).toBeNull();
  });

  it('a value other than 1 does not turn it on', async () => {
    const App = await appBuiltWith('true');
    renderAt(<App />, '/v2');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'There is no page here',
    );
  });
});

describe('with the preview switch on', () => {
  it('the dashboard’s navigation has one group for the V2 Prototype, apart from V1', async () => {
    server.use(...overviewApi());
    const App = await appBuiltWith('1');
    renderAt(<App />, '/');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    const group = within(nav).getByRole('group', { name: 'V2 Prototype' });
    expect(within(group).getByText('local')).toBeInTheDocument();
    const links = within(group).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/v2/data-hub',
      '/v2/portfolio',
      '/v2/accounts',
      '/v2/actions',
      '/v2/measure',
    ]);
    // Every V2 link is in that group, none among the model's pages.
    expect(nav.querySelectorAll('a[href^="/v2"]')).toHaveLength(5);
    for (const v1 of ['Understand', 'Trust the model', 'Take action']) {
      expect(
        within(nav).getByRole('group', { name: v1 }).querySelector('a[href^="/v2"]'),
      ).toBeNull();
    }
    // A V1 page keeps its own footer: the model's disclaimer, not the preview's.
    expect(screen.getByText(/^Decision support, not a decision system\./)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Local preview' })).toBeNull();
    // Only the public demo's build makes /v2 the home: here / stays the overview, listed.
    expect(window.location.pathname).toBe('/');
    expect(within(nav).getByRole('link', { name: /^Executive overview:/ })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.getByRole('region', { name: 'Getting started' })).toBeInTheDocument();
  });

  it('/v2 is the preview, in the same sidebar, with its own footer', async () => {
    const App = await appBuiltWith('1');
    renderAt(<App />, '/v2');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Retention workspace preview' }),
    ).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    for (const name of [/^Data Hub:/, /^Portfolio:/, /^Accounts:/, /^Executive overview:/]) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    const card = screen.getByRole('region', { name: 'Local preview' });
    expect(within(card).getByRole('link', { name: 'About this preview' })).toHaveAttribute(
      'href',
      '/v2',
    );
    expect(
      screen.getByText(
        'Rules, not a model: a level says what was observed, not why an account may leave.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Decision support, not a decision system\./)).toBeNull();
  });

  it('an account lights up the account list', async () => {
    server.use(
      v2Answer('get', '/api/v2/accounts/{account_id}', accountDetail()),
      v2Refuse('get', '/api/v2/workflow/status', 404, 'not_found'),
    );
    const App = await appBuiltWith('1');
    renderAt(<App />, '/v2/account?id=DEMO-ACC-000188');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: /^Accounts:/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('a V1 page is unchanged beside it', async () => {
    server.use(...overviewApi());
    const App = await appBuiltWith('1');
    renderAt(<App />, '/explorer');
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByText('Customer explorer')).toHaveAttribute('aria-current', 'page');
  });

  it('an unknown /v2 address is the preview’s own Not found', async () => {
    const App = await appBuiltWith('1');
    renderAt(<App />, '/v2/nowhere');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'There is no preview page here',
    );
  });

  it('/v2/portfolio reads the summary', async () => {
    server.use(v2Answer('get', '/api/v2/portfolio/summary', summary()));
    const App = await appBuiltWith('1');
    renderAt(<App />, '/v2/portfolio');
    expect(await screen.findByText('October 31, 2026')).toBeInTheDocument();
  });
});
