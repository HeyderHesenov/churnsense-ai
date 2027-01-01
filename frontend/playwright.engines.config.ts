/**
 * The public V2 demo in the engines of Safari and Firefox: the tests of ``public-v2``
 * (playwright.config.ts), against a server of its own that answers over HTTPS. The session
 * cookie is ``Secure``, and WebKit keeps no such cookie from http://127.0.0.1. ``public-v2-chromium``
 * is there to compare with: what is red in all three is no matter of an engine.
 *
 * CI runs the tests tagged ``@engines`` in Firefox and WebKit: every page opens, and one
 * journey from its first page to its last. The rest is run by hand before a release.
 *
 *     npm run build:public-v2
 *     npx playwright test -c playwright.engines.config.ts --project=public-v2-webkit
 */
import { defineConfig, devices } from '@playwright/test';
import base, { PUBLIC_V2_SPEC, V2_ACCOUNTS } from './playwright.config';

const port = Number(process.env['E2E_ENGINES_PORT'] ?? 8795);
const baseURL = `https://127.0.0.1:${String(port)}`;
const ENGINES = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export default defineConfig({
  ...base,
  // The certificate is made for the run, and no one has signed it.
  use: { ...base.use, baseURL, ignoreHTTPSErrors: true, trace: 'off' },
  projects: Object.entries(ENGINES).map(([engine, device]) => ({
    name: `public-v2-${engine}`,
    testMatch: PUBLIC_V2_SPEC,
    use: device,
  })),
  webServer: {
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: 'pipe',
    stderr: 'pipe',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    ignoreHTTPSErrors: true,
    command: `../.venv/bin/python ../scripts/e2e_server.py --public-v2 --tls --port ${String(port)} --v2-accounts ${V2_ACCOUNTS}`,
    url: `${baseURL}/api/overview`,
  },
});
