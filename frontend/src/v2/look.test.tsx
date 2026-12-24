/** The V2.5 look comes with release 1, on the workspace's pages only. */
import { screen } from '@testing-library/react';
import { overviewApi } from '../test/overviewApi';
import { renderAt } from '../test/render';
import { server } from '../test/server';
import { summary, v2Answer } from './test/v2Api';

async function appBuiltWith(releases: string) {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  return (await import('../app/App')).App;
}

const look = () => document.querySelector('[data-look]')?.getAttribute('data-look') ?? null;

beforeEach(() =>
  server.use(...overviewApi(), v2Answer('get', '/api/v2/portfolio/summary', summary())),
);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  ['', '/v2/portfolio', null],
  ['1', '/v2/portfolio', 'v25'],
  ['1', '/v2/no-such-page', 'v25'],
  ['2', '/v2/portfolio', null],
  ['1', '/', null],
])('releases %j: %s has the look %j', async (releases, path, expected) => {
  const App = await appBuiltWith(releases);
  renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1 });
  expect(look()).toBe(expected);
});
