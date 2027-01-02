/**
 * Browser tests of the built app, served by the real API on a synthetic book,
 * model and SHAP cache (../scripts/e2e_server.py). Nothing here reaches the real
 * dataset: the server builds everything in a temporary folder, and the global
 * setup refuses any server whose customers are not the synthetic ones.
 *
 * Two servers, two projects. ``chromium`` runs every spec but one against the
 * server that lists its synthetic "dataset". ``public-demo`` runs
 * ``public-demo.spec.ts`` against a second server started as the public demo with
 * the V2 gate shut (``--public``): generated customers listed, its "dataset" deleted
 * before it serves.
 *
 * A third, ``v2-preview``, runs ``v2-preview.spec.ts`` against the Vite dev
 * server built with the V2 Preview on (VITE_CHURNSENSE_V2_PREVIEW=1), which
 * forwards /api to a third API server with its V2 routes on
 * (CHURNSENSE_V2_DATA_HUB_PREVIEW=1). The preview is local only: the served
 * build (``dist``) has no V2 code, which ``chromium`` checks.
 *
 * A fourth, ``v2-built``, runs that spec and ``v2-built.spec.ts`` against the V2
 * Preview's own build (``build/v2-preview``), served as ``make v2-preview-serve``
 * serves it, by the same script, in front of the same third API server.
 *
 * The third API server has the local workflow on as well
 * (CHURNSENSE_V2_WORKFLOW_PREVIEW=1), its SQLite file in a new temporary folder of
 * this run (never the preview's own ``.local`` file), removed by the global teardown
 * unless E2E_KEEP_WORKFLOW_DB=1. ``v2-workflow.spec.ts`` - the journeys that change
 * that state - is a project of its own, ``v2-workflow``, which starts only once
 * ``v2-preview`` and ``v2-built`` (whose ``v2-i18n.spec.ts`` reads the workflow's
 * pages) have finished, so nothing reads the state while the journeys change it.
 *
 * A sixth, ``public-v2``, runs ``public-v2*.spec.ts`` against the public V2 demo's own build
 * (``build/public-v2``, ``npm run build:public-v2``), served by a fourth API server started
 * with ``--public-v2``: the deployed demo's configuration, the public synthetic V2 gate
 * open, in that server's temporary configuration only, its visitors' workspaces in a folder
 * of its own temporary folder (scripts/e2e_server.py). Its tests keep no trace: a trace
 * holds the requests' cookies, and a visitor's session cookie is kept out of every report.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { WORKFLOW_FOLDER_PREFIX } from './e2e/global-teardown';
import { parseReleases, RELEASES_SWITCH } from './src/app/releaseList';

// Every server below runs on it; a new git worktree has none until it is installed.
// eslint-disable-next-line security/detect-non-literal-fs-filename -- one fixed path of this repository
if (!existsSync(fileURLToPath(new URL('../.venv/bin/python', import.meta.url)))) {
  throw new Error('No .venv in this folder: run make setup first.');
}
const port = Number(process.env['E2E_PORT'] ?? 8799);
// 127.0.0.1, never localhost: Node may resolve that to ::1, where nothing listens.
const baseURL = `http://127.0.0.1:${String(port)}`;
const publicPort = Number(process.env['E2E_PUBLIC_PORT'] ?? port - 1);
const publicURL = `http://127.0.0.1:${String(publicPort)}`;
/** The spec that runs against the public server, and only against it. */
const PUBLIC_SPEC = /public-demo\.spec\.ts$/;
const v2ApiPort = Number(process.env['E2E_V2_API_PORT'] ?? port - 2);
const v2Port = Number(process.env['E2E_V2_PORT'] ?? 5178);
const v2URL = `http://127.0.0.1:${String(v2Port)}`;
/** The specs that run against the V2 Preview, on its dev server and as built. */
const V2_SPEC = /v2-(preview|i18n)\.spec\.ts$/;
/**
 * The workflow's journeys: they change its state (tasks, experiments, the date), so they run
 * in a project of their own, after every project that reads the same API has finished: a
 * page checked in another language or width never sees a journey's state half-way.
 */
const V2_WORKFLOW_SPEC = /v2-workflow\.spec\.ts$/;
// One new file per run, named once: the workers inherit the name from this process. Only
// named here, never made: loading the config (``playwright test --list``, an editor's
// test explorer) leaves nothing behind. The API server the V2 projects start creates the
// folder, owner-only, when it opens the file; the name is a random UUID, so no other run
// shares it, and e2e/global-teardown.ts removes it (E2E_KEEP_WORKFLOW_DB=1 keeps it, to
// look at a failure).
if (!process.env['E2E_V2_WORKFLOW_DB']) {
  process.env['E2E_V2_WORKFLOW_DB'] = join(
    tmpdir(),
    `${WORKFLOW_FOLDER_PREFIX}${randomUUID()}`,
    'workflow.sqlite3',
  );
  // The process that named it: only its own teardown removes the folder (global-teardown.ts).
  process.env['E2E_V2_WORKFLOW_DB_MADE'] = String(process.pid);
}
const v2WorkflowDb = process.env['E2E_V2_WORKFLOW_DB'];
const publicV2Port = Number(process.env['E2E_PUBLIC_V2_PORT'] ?? port - 3);
const publicV2URL = `http://127.0.0.1:${String(publicV2Port)}`;
/** The specs that run against the public V2 demo, and only against it. */
export const PUBLIC_V2_SPEC =
  /public-v2(-account|-accounts|-actions|-cohorts|-errors|-experiment|-files|-forms|-isolation|-journeys|-late|-look|-measure|-menu|-portfolio|-reading|-still|-strip|-task|-week|-widths|-words|-year)?\.spec\.ts$/;
const v2BuiltPort = Number(process.env['E2E_V2_BUILT_PORT'] ?? 5177);
const v2BuiltURL = `http://127.0.0.1:${String(v2BuiltPort)}`;
/** The spec that runs against the V2 Preview as built, and only against it. */
const V2_BUILT_SPEC = /v2-built\.spec\.ts$/;
/**
 * The accounts V2 shows, as the front end was built for them: release 2 speaks of the generated
 * history (``make saas-site`` makes its file first), any other build of the 500 accounts.
 */
export const V2_ACCOUNTS = parseReleases(process.env[RELEASES_SWITCH]).has(2)
  ? 'saas_history'
  : 'generated';
const server = {
  // Never another server on the port: it could be serving the real book.
  reuseExistingServer: false,
  timeout: 240_000,
  stdout: 'pipe',
  stderr: 'pipe',
  gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
} as const;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  // The server explains three customers at a time; two workers stay within that.
  workers: 2,
  fullyParallel: false,
  retries: 0,
  forbidOnly: Boolean(process.env['CI']),
  timeout: 30_000,
  expect: { timeout: 10_000 },
  // The audit reporter prints the run's API response ledger (e2e/responseBodies.ts).
  reporter: [
    ['list'],
    ['./e2e/audit-reporter.ts'],
    ...(process.env['CI'] ? [['html', { open: 'never' }] as const] : []),
  ],
  use: {
    baseURL,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'dark',
    // No transition in flight when axe measures contrast or a layout is read.
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    // Synthetic data only, so a failure's trace and screenshot may be kept.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: [PUBLIC_SPEC, V2_SPEC, V2_BUILT_SPEC, V2_WORKFLOW_SPEC, PUBLIC_V2_SPEC],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'public-demo',
      testMatch: PUBLIC_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: publicURL },
    },
    {
      name: 'v2-preview',
      testMatch: V2_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: v2URL },
    },
    {
      name: 'v2-built',
      testMatch: [V2_SPEC, V2_BUILT_SPEC],
      use: { ...devices['Desktop Chrome'], baseURL: v2BuiltURL },
    },
    {
      name: 'v2-workflow',
      testMatch: V2_WORKFLOW_SPEC,
      dependencies: ['v2-preview', 'v2-built'],
      use: { ...devices['Desktop Chrome'], baseURL: v2URL },
    },
    {
      name: 'public-v2',
      testMatch: PUBLIC_V2_SPEC,
      // No trace, even of a failure: it would hold the session cookie each request sent.
      use: { ...devices['Desktop Chrome'], baseURL: publicV2URL, trace: 'off' },
    },
  ],
  webServer: [
    {
      ...server,
      command: `../.venv/bin/python ../scripts/e2e_server.py --port ${String(port)}`,
      // 200 only once the model and the book are loaded; /health answers before.
      url: `${baseURL}/api/overview`,
    },
    {
      ...server,
      command: `../.venv/bin/python ../scripts/e2e_server.py --public --port ${String(publicPort)}`,
      url: `${publicURL}/api/overview`,
    },
    {
      ...server,
      command: `../.venv/bin/python ../scripts/e2e_server.py --port ${String(v2ApiPort)} --v2-accounts ${V2_ACCOUNTS}`,
      // Ready as the others are; that its V2 routes are on, global-setup proves.
      url: `http://127.0.0.1:${String(v2ApiPort)}/api/overview`,
      env: {
        CHURNSENSE_V2_DATA_HUB_PREVIEW: '1',
        CHURNSENSE_V2_WORKFLOW_PREVIEW: '1',
        CHURNSENSE_V2_WORKFLOW_DB: v2WorkflowDb,
      },
    },
    {
      ...server,
      command: `npx vite --port ${String(v2Port)} --strictPort`,
      url: v2URL,
      env: { VITE_CHURNSENSE_V2_PREVIEW: '1', API_PORT: String(v2ApiPort) },
    },
    {
      ...server,
      // Started after the API above is ready (Playwright starts them in order): the
      // script refuses to serve without it, and without the V2 Preview build.
      command: `../.venv/bin/python ../scripts/v2_preview.py serve --api-port ${String(v2ApiPort)} --web-port ${String(v2BuiltPort)}`,
      url: v2BuiltURL,
    },
    {
      ...server,
      // The public V2 demo: build/public-v2 (npm run build:public-v2) behind the public API.
      command: `../.venv/bin/python ../scripts/e2e_server.py --public-v2 --port ${String(publicV2Port)} --v2-accounts ${V2_ACCOUNTS}`,
      url: `${publicV2URL}/api/overview`,
    },
  ],
});
