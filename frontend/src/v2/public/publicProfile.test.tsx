/**
 * The public V2 demo's build (``VITE_CHURNSENSE_V2_PUBLIC=1``, ``npm run build:public-v2``):
 * the same pages under its own words - a public synthetic demo, never the local preview -
 * with the stateless pages asking for no session, and the workflow pages starting one and
 * telling its refusals in the visitor's language. The local preview's own build is
 * ``gating.test.tsx``'s, and is unchanged by this one.
 */
import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { overviewApi } from '../../test/overviewApi';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { workflowApi, W } from '../test/workflowApi';
import { accountDetail, summary, v2Answer } from '../test/v2Api';

const PUBLIC = 'VITE_CHURNSENSE_V2_PUBLIC';
const PREVIEW = 'VITE_CHURNSENSE_V2_PREVIEW';

/** The app, and its language switch, as the public demo's build loads them. */
async function publicBuild() {
  vi.resetModules();
  vi.stubEnv(PUBLIC, '1');
  const { App } = await import('../../app/App');
  const { setLanguage } = await import('../../i18n/lang');
  return { App, setLanguage };
}

/** Words true of the local preview only: never on a page of the public demo. */
const LOCAL_ONLY = [
  'Local preview',
  'local switches',
  'Local workflow',
  'Local demo reviewer',
  'make v2-preview',
  'on this machine',
  'CHURNSENSE_V2_DATA_HUB_PREVIEW',
  'local_demo_principal',
];

function localWords(): string[] {
  const text = document.body.textContent;
  return LOCAL_ONLY.filter((word) => text.includes(word));
}

function sessionApi(calls: string[]) {
  return [
    http.post('/api/v2/session', () => {
      calls.push('POST /api/v2/session');
      return HttpResponse.json(
        { status: 'active', created: true, idle_seconds_left: 1800, seconds_left: 7200 },
        { status: 201 },
      );
    }),
    http.delete('/api/v2/session', () => {
      calls.push('DELETE /api/v2/session');
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

function refusing(status: number, error: string) {
  return http.get(`${W}/status`, () =>
    HttpResponse.json({ error, detail: 'Refused by a test.', problems: [] }, { status }),
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the public build’s switch', () => {
  it('cannot be on beside the local preview’s', async () => {
    vi.resetModules();
    vi.stubEnv(PUBLIC, '1');
    vi.stubEnv(PREVIEW, '1');
    await expect(import('../flag')).rejects.toThrow(/cannot be on in one build/);
  });

  it('a value other than 1 does not turn it on', async () => {
    vi.resetModules();
    vi.stubEnv(PUBLIC, 'true');
    const flag = await import('../flag');
    expect([flag.V2_PUBLIC, flag.V2_ON]).toEqual([false, false]);
  });
});

describe('the public demo', () => {
  it('has its own group in the dashboard’s navigation, marked as the demo', async () => {
    server.use(...overviewApi());
    const { App } = await publicBuild();
    renderAt(<App />, '/');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    const group = within(nav).getByRole('group', { name: 'V2 Prototype' });
    expect(within(group).getByText('demo')).toBeInTheDocument();
    expect(within(group).queryByText('local')).toBeNull();
    expect(within(group).getAllByRole('link')).toHaveLength(5);
  });

  it('/ is replaced by /v2, the demo’s home, keeping the query and the fragment', async () => {
    const seen = recordRequests();
    const { App } = await publicBuild();
    const entries = window.history.length;
    renderAt(<App />, '/?lang=az#top');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Retention workspace demo' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/v2');
    expect(window.location.search).toBe('?lang=az');
    expect(window.location.hash).toBe('#top');
    // The same entry, replaced: Back never returns to / to be sent on again.
    expect(window.history.length).toBe(entries);
    // The dashboard's overview is never loaded on the way: nothing is asked of its API.
    expect(seen.filter((url) => !url.pathname.startsWith('/api/v2/'))).toEqual([]);
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2/'))).toEqual([]);
  });

  it('lists no overview and no guide, and keeps the other dashboard pages', async () => {
    server.use(...overviewApi());
    const { App } = await publicBuild();
    renderAt(<App />, '/explorer');
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    expect(nav.querySelector('a[href="/"]')).toBeNull();
    expect(within(nav).queryByRole('link', { name: /^Executive overview:/ })).toBeNull();
    for (const page of ['/explorer', '/patterns', '/performance', '/simulator', '/batch']) {
      expect(nav.querySelector(`a[href="${page}"]`), page).not.toBeNull();
    }
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    expect(document.querySelector('a[href="/"]')).toBeNull();
  });

  it('an address no page has is the demo’s Not found, whose way back is /v2', async () => {
    const seen = recordRequests();
    const { App } = await publicBuild();
    renderAt(<App />, '/no-such-page');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'There is no demo page here' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Demo home' })).toHaveAttribute('href', '/v2');
    expect(document.querySelector('a[href="/"]')).toBeNull();
    expect(window.location.pathname).toBe('/no-such-page');
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2/'))).toEqual([]);
  });

  it('/v2 says what the demo is, and asks for no session', async () => {
    const seen = recordRequests();
    const { App } = await publicBuild();
    renderAt(<App />, '/v2');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Retention workspace demo' }),
    ).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Public demo' });
    expect(within(card).getByRole('link', { name: 'About this demo' })).toHaveAttribute(
      'href',
      '/v2',
    );
    const about = screen.getByRole('list', { name: 'How this demo works' });
    const points = within(about)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    for (const said of [
      'synthetic',
      'checked and discarded',
      'separate',
      'anonymous session',
      'temporary SQLite database on memory-backed storage',
      'no sign-in, account, organization or tenant',
    ]) {
      expect(
        points.some((point) => point.includes(said)),
        said,
      ).toBe(true);
    }
    // Never "only in memory": the workspace is a SQLite file on memory-backed storage.
    expect(document.body.textContent).not.toMatch(/only in (the app's )?memory/i);
    expect(localWords()).toEqual([]);
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2/'))).toEqual([]);
  });

  it('the portfolio is read without a session', async () => {
    const seen = recordRequests();
    server.use(v2Answer('get', '/api/v2/portfolio/summary', summary()));
    const { App } = await publicBuild();
    renderAt(<App />, '/v2/portfolio');
    expect(await screen.findByText('October 31, 2026')).toBeInTheDocument();
    expect(seen.map((url) => url.pathname)).toEqual(['/api/v2/portfolio/summary']);
  });

  it('an account’s tasks are read only when the visitor asks for them', async () => {
    const calls: string[] = [];
    const seen = recordRequests();
    server.use(
      v2Answer('get', '/api/v2/accounts/{account_id}', accountDetail()),
      ...sessionApi(calls),
      ...workflowApi(),
    );
    const { App } = await publicBuild();
    renderAt(<App />, '/v2/account?id=DEMO-ACC-000188');
    const show = await screen.findByRole('button', { name: 'Show retention tasks' });
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2/workflow'))).toEqual([]);
    expect(calls).toEqual([]);
    act(() => show.click());
    expect(await screen.findByRole('list', { name: 'Playbooks that apply' })).toBeInTheDocument();
    expect(calls).toEqual(['POST /api/v2/session']);
  });

  it('Actions starts a session first, and the person is the demo reviewer', async () => {
    const calls: string[] = [];
    const seen = recordRequests();
    server.use(...sessionApi(calls), ...workflowApi());
    const { App } = await publicBuild();
    renderAt(<App />, '/v2/actions');
    const bar = await screen.findByRole('region', { name: 'Workflow workspace' });
    expect(bar).toHaveTextContent('Demo workspace');
    expect(bar).toHaveTextContent('Acting as Demo reviewer');
    expect(within(bar).getByRole('button', { name: 'Start a new demo session' })).toBeEnabled();
    expect(seen[0]?.pathname).toBe('/api/v2/session');
    expect(seen.filter((url) => url.pathname === '/api/v2/session')).toHaveLength(1);
    expect(calls).toEqual(['POST /api/v2/session']);
    expect(localWords()).toEqual([]);
  });
});

describe('the session layer’s refusals, in the visitor’s language', () => {
  const WORDS = {
    en: { full: 'Your demo workspace is full.', renew: 'Start a new demo session' },
    az: { full: 'Demo iş sahəniz doludur.', renew: 'Yeni demo sessiyası başlat' },
    ru: { full: 'Ваша демо-область заполнена.', renew: 'Начать новую демо-сессию' },
  } as const;

  it.each(['en', 'az', 'ru'] as const)(
    'a full workspace offers a new session, never taken unasked (%s)',
    async (lang) => {
      const calls: string[] = [];
      server.use(...sessionApi(calls), refusing(507, 'workspace_full'));
      const { App, setLanguage } = await publicBuild();
      setLanguage(lang);
      renderAt(<App />, '/v2/actions');
      const alert = await screen.findByRole('alert', { name: WORDS[lang].full });
      expect(alert).toHaveAttribute('data-refusal', 'workspace_full');
      expect(within(alert).getByRole('button', { name: WORDS[lang].renew })).toBeEnabled();
      expect(calls).toEqual(['POST /api/v2/session']);
      expect(document.body.textContent).not.toContain('Refused by a test.');
    },
  );

  it.each([
    [409, 'workspace_busy', 'Your workspace is busy.'],
    [429, 'rate_limited', 'Too many requests.'],
    [503, 'db_capacity_exceeded', 'The demo is at capacity.'],
    [503, 'storage_unavailable', 'Demo workspaces are unavailable.'],
  ])('%i %s is told in the demo’s words, with a retry', async (status, code, title) => {
    server.use(...sessionApi([]), refusing(status, code));
    const { App } = await publicBuild();
    renderAt(<App />, '/v2/measure');
    const alert = await screen.findByRole('alert', { name: title });
    expect(alert).toHaveAttribute('data-refusal', code);
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Refused by a test.');
  });
});
