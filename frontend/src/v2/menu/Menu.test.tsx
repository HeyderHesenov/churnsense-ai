/**
 * The frame of V2.5 release 1: the workspace's own menu, and what the dashboard's sidebar
 * keeps of it. Until the release opens, both are as they were (``gating``, ``publicProfile``).
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetLanguage } from '../../i18n/lang';
import { overviewApi } from '../../test/overviewApi';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { accountDetail, summary, v2Answer, v2Refuse } from '../test/v2Api';

async function build(kind: 'PUBLIC' | 'PREVIEW', releases = '1') {
  vi.resetModules();
  vi.stubEnv(`VITE_CHURNSENSE_V2_${kind}`, '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../app/App');
  const { ROUTES } = await import('../../app/routes');
  const { v2RouteFor } = await import('../routes');
  return { App, ROUTES, v2RouteFor };
}

beforeEach(() =>
  server.use(...overviewApi(), v2Answer('get', '/api/v2/portfolio/summary', summary())),
);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  window.localStorage.clear();
  resetLanguage();
});

const pages = () => screen.findByRole('navigation', { name: 'Pages' });
const hrefs = (within_: HTMLElement) =>
  within(within_)
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);

describe('the workspace’s menu', () => {
  it('lists its five pages in the order of the work, and at its foot the two ways out', async () => {
    const { App, v2RouteFor } = await build('PUBLIC');
    renderAt(<App />, '/v2/about');
    const menu = await pages();
    expect(hrefs(menu)).toEqual([
      ['Portfolio', '/v2/portfolio'],
      ['Accounts', '/v2/accounts'],
      ['Actions', '/v2/actions'],
      ['Measure', '/v2/measure'],
      ['Data Hub', '/v2/data-hub'],
    ]);
    // The section's name, which a page's header gave before, is the menu's own.
    const frame = screen.getByRole('complementary', { name: 'Navigation' });
    expect(within(frame).getByText('SaaS workspace')).toBeVisible();
    const all = hrefs(frame);
    expect(all.slice(5)).toEqual([
      ['Telecom sample', '/overview'],
      ['About this demo', '/v2/about'],
    ]);
    // No entry leads to nothing: each is a page of this build.
    for (const [, path] of all) {
      expect(path === '/overview' || v2RouteFor(path ?? ''), path ?? '').toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'About this demo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it.each([
    ['/v2/portfolio', 'Portfolio'],
    ['/v2/account?id=DEMO-ACC-000188', 'Accounts'],
    ['/v2/actions/task', 'Actions'],
    ['/v2/data-hub', 'Data Hub'],
  ])('%s lights up %s', async (path, name) => {
    server.use(
      v2Answer('get', '/api/v2/accounts/{account_id}', accountDetail()),
      v2Refuse('get', '/api/v2/workflow/status', 404, 'not_found'),
    );
    const { App } = await build('PREVIEW');
    renderAt(<App />, path);
    const lit = within(await pages())
      .getAllByRole('link')
      .filter((link) => link.hasAttribute('aria-current'));
    expect(lit.map((link) => link.textContent)).toEqual([name]);
  });

  it('holds the only choice of language: a press changes words and keeps the page and focus', async () => {
    const { App } = await build('PUBLIC');
    renderAt(<App />, '/v2/portfolio?currency=USD');
    const group = await screen.findByRole('group', { name: 'Language' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['EN', 'AZ', 'RU']);
    expect(document.querySelector('[aria-haspopup="listbox"]')).toBeNull();
    expect(document.title).toBe('ChurnSense AI — Portfolio');
    await screen.findByText('October 31, 2026');
    const seen = recordRequests();
    await userEvent.click(within(group).getByRole('button', { name: 'RU, Русский' }));
    expect(document.documentElement.lang).toBe('ru');
    expect(document.title).toBe('ChurnSense AI — Портфель');
    expect(window.localStorage.getItem('churnsense:language')).toBe('ru');
    expect(window.location.search).toBe('?currency=USD');
    const chosen = within(screen.getByRole('group', { name: 'Язык' })).getAllByRole('button', {
      pressed: true,
    });
    expect(chosen.map((button) => button.textContent)).toEqual(['RU']);
    expect(chosen[0]).toHaveFocus();
    expect(seen).toEqual([]);
  });

  it('collapses to icons that keep their names, and is remembered', async () => {
    const { App } = await build('PUBLIC');
    const { unmount } = renderAt(<App />, '/v2/portfolio');
    await pages();
    await userEvent.click(screen.getByRole('button', { name: 'Collapse the menu' }));
    const wider = screen.getByRole('button', { name: 'Expand the menu' });
    expect(wider).toHaveFocus();
    expect(wider).toHaveAttribute('aria-expanded', 'false');
    for (const name of ['Portfolio', 'Measure', 'Go to Telecom sample', 'About this demo']) {
      const link = within(screen.getByRole('complementary')).getByRole('link', { name });
      expect(link).toHaveTextContent('');
    }
    unmount();
    renderAt(<App />, '/v2/accounts');
    expect(await screen.findByRole('button', { name: 'Expand the menu' })).toBeInTheDocument();
  });
});

describe('the page of the generated history', () => {
  it('stands after Accounts where release 2 is open, and is no page where it is not', async () => {
    const open = await build('PUBLIC', '1,2');
    renderAt(<open.App />, '/v2/about');
    expect(hrefs(await pages()).slice(1, 4)).toEqual([
      ['Accounts', '/v2/accounts'],
      ['Cohorts', '/v2/cohorts'],
      ['Actions', '/v2/actions'],
    ]);
    expect(open.v2RouteFor('/v2/cohorts')).toBeDefined();
    const closed = await build('PUBLIC', '1');
    expect(closed.v2RouteFor('/v2/cohorts')).toBeUndefined();
  });

  it('is counted in the data line with the accounts that pay', async () => {
    const { App } = await build('PUBLIC', '1,2');
    renderAt(<App />, '/v2/about');
    const line = await screen.findByRole('note', { name: 'About this data' });
    const { eligible_accounts } = summary();
    expect(await within(line).findByText(/paying accounts?$/)).toHaveTextContent(
      `${String(eligible_accounts)} paying account`,
    );
  });
});

describe('the page about the demo', () => {
  it('names the data it was given, and nothing of it before', async () => {
    const seen = recordRequests();
    const { App } = await build('PUBLIC');
    renderAt(<App />, '/v2/about');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'A working demo with made-up customers',
      }),
    ).toBeInTheDocument();
    const line = screen.getByRole('note', { name: 'About this data' });
    const { dataset } = summary();
    expect(await within(line).findByText('October 31, 2026')).toBeInTheDocument();
    expect(line).toHaveTextContent(`${String(dataset.accounts)} generated accounts`);
    expect(line).not.toHaveTextContent('paying');
    expect(line).toHaveTextContent(`${dataset.generator_version} · seed ${String(dataset.seed)}`);
    expect(document.title).toBe('ChurnSense AI — About this demo');
    // Its data line alone is asked for: no session starts.
    expect(seen.map((url) => url.pathname)).toEqual(['/api/v2/portfolio/summary']);
  });

  it('says only that the data is synthetic when the API gives no answer', async () => {
    server.use(v2Refuse('get', '/api/v2/portfolio/summary', 503, 'unavailable'));
    const { App } = await build('PUBLIC');
    renderAt(<App />, '/v2/about');
    const line = await screen.findByRole('note', { name: 'About this data' });
    expect(line).toHaveTextContent(/^Synthetic demo data$/);
  });

  it('stays the local preview’s own there', async () => {
    const { App } = await build('PREVIEW');
    renderAt(<App />, '/v2');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Retention workspace preview' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'About this preview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('the dashboard beside it', () => {
  it.each([
    ['PUBLIC', '/overview', 'About this demo', '/v2/about'],
    ['PREVIEW', '/', 'About this preview', '/v2'],
  ] as const)(
    '%s: keeps its eight pages, its guide and its header, and leads back to the workspace',
    async (kind, overview, about, aboutPath) => {
      const { App, ROUTES } = await build(kind);
      renderAt(<App />, overview);
      await screen.findByRole('heading', { level: 1 });
      const nav = screen.getByRole('navigation', { name: 'Sections' });
      expect(window.location.pathname).toBe(overview);
      const links = within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
      expect(links).toEqual([...ROUTES.map((route) => route.path), '/v2/portfolio', aboutPath]);
      const ways = within(nav).getByRole('group', { name: 'SaaS workspace' });
      expect(hrefs(ways)).toEqual([
        ['Back to SaaS workspace', '/v2/portfolio'],
        [about, aboutPath],
      ]);
      expect(screen.getByRole('region', { name: 'Getting started' })).toBeInTheDocument();
      // Its header still holds the language, so its sidebar has none.
      expect(document.querySelectorAll('[aria-haspopup="listbox"]')).toHaveLength(1);
      expect(screen.queryByRole('group', { name: 'Language' })).toBeNull();
      expect(document.querySelector('[data-look]')).toBeNull();
    },
  );

  it('going from one workspace to the other is a new page: focus is on it', async () => {
    const { App } = await build('PUBLIC');
    renderAt(<App />, '/v2/portfolio');
    await pages();
    await userEvent.click(screen.getByRole('link', { name: 'Go to Telecom sample' }));
    await screen.findByRole('navigation', { name: 'Sections' });
    expect(document.querySelector('main')).toHaveFocus();
  });
});
