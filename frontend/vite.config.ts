/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite';
import { parseReleases, RELEASES_SWITCH } from './src/app/releaseList.ts';

// The API the dev and preview servers forward to: `make api` (or `make api API_PORT=8001`).
const apiPort = process.env.API_PORT ?? '8000';

// changeOrigin stays false: the API sees the dev server's own host and
// origin, which its same-origin check accepts like the built app's.
const proxy: Record<string, ProxyOptions> = {
  '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false },
};

/** The V2 Preview build's own folder: ignored by Git, and outside the Docker build context. */
const V2_PREVIEW_OUT = resolve(import.meta.dirname, '../build/v2-preview');
/** The public V2 demo build's own folder: ignored by Git, and outside the Docker build context. */
const PUBLIC_V2_OUT = resolve(import.meta.dirname, '../build/public-v2');

/** The three builds, each by the switch it is made with: never two switches at once. */
type Profile = 'default' | 'v2-preview' | 'public-v2';

/**
 * The profile ``env`` selects, or an error when it selects two. Each switch is on only
 * when exactly ``1``; the local preview and the public demo can never both be on.
 */
export function profileOf(env: Readonly<Record<string, string | undefined>>): Profile {
  const preview = env['VITE_CHURNSENSE_V2_PREVIEW'] === '1';
  const publicV2 = env['VITE_CHURNSENSE_V2_PUBLIC'] === '1';
  if (preview && publicV2) {
    throw new Error(
      'VITE_CHURNSENSE_V2_PREVIEW=1 and VITE_CHURNSENSE_V2_PUBLIC=1 are both set: the local ' +
        'V2 Preview and the public V2 demo are separate builds. Unset one of them.',
    );
  }
  return preview ? 'v2-preview' : publicV2 ? 'public-v2' : 'default';
}

/** Where each profile may be written, and the command that writes it there. */
const OUT: Record<Exclude<Profile, 'default'>, { dir: string; command: string }> = {
  'v2-preview': { dir: V2_PREVIEW_OUT, command: '`make v2-preview-build`' },
  'public-v2': { dir: PUBLIC_V2_OUT, command: '`npm run build:public-v2`' },
};

/**
 * Refuses a build whose folder and profile disagree, before anything is written:
 * `dist` - what the API serves and every deployment ships - never receives a build with
 * a V2 switch on, wherever the switch was set (the shell, CI or an .env file); each V2
 * folder receives its own profile's build only; and a dev server or build with both
 * switches on is refused outright.
 */
const v2BuildsApart: Plugin = {
  name: 'v2-builds-apart',
  configResolved({ env, root, build, command }) {
    const profile = profileOf(env);
    // A value that is no list of releases stops here, before anything is written.
    parseReleases(env[RELEASES_SWITCH] as string | undefined);
    if (command !== 'build') return;
    const out = resolve(root, build.outDir);
    if (profile === 'default') {
      for (const { dir, command: make } of Object.values(OUT)) {
        if (out === dir) {
          throw new Error(`${dir} holds its own V2 build only: run ${make}.`);
        }
      }
      return;
    }
    const { dir, command: make } = OUT[profile];
    if (out !== dir) {
      throw new Error(
        profile === 'v2-preview'
          ? 'VITE_CHURNSENSE_V2_PREVIEW=1 is set: the V2 Preview is built with `make v2-preview-build`, ' +
              'never into another folder. Unset it for the default build.'
          : `VITE_CHURNSENSE_V2_PUBLIC=1 is set: the public V2 demo is built with ${make}, ` +
              'never into another folder. Unset it for the default build.',
      );
    }
  },
};

/**
 * Writes into a build which wording it has (``src/app/words``), as a constant the bundler
 * can work out: the words of the other one are left out of the files.
 */
const v25Words: Plugin = {
  name: 'v25-words',
  apply: 'build',
  config(config, { mode }) {
    const env = loadEnv(mode, config.envDir ?? config.root ?? import.meta.dirname);
    const open = parseReleases(env[RELEASES_SWITCH]);
    return {
      define: {
        'import.meta.env.V25_WORDS': JSON.stringify(open.has(1)),
        'import.meta.env.V25_HISTORY': JSON.stringify(open.has(2)),
      },
    };
  },
};

/**
 * Names in a build's page the releases it opens, so that the check of a deployment
 * (``scripts/verify_deploy_bundle.py``) can hold them against the accounts the server shows.
 * A build that opens none names none: its page is what it was before there were releases.
 */
const v25Named: Plugin = {
  name: 'v25-named',
  apply: 'build',
  transformIndexHtml() {
    const open = [...opened].sort().join(',');
    return open === ''
      ? []
      : [{ tag: 'meta', attrs: { name: 'churnsense:releases', content: open }, injectTo: 'head' }];
  },
  configResolved({ env }) {
    opened = parseReleases(env[RELEASES_SWITCH] as string | undefined);
  },
};
let opened: ReturnType<typeof parseReleases> = new Set();

export default defineConfig({
  plugins: [react(), v2BuildsApart, v25Words, v25Named],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // Every asset is a file of its own: the CSP allows `data:` only for images.
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        // Third-party code in one chunk, so the app's own chunks are what the
        // wording check reads and a deploy of the app leaves it cached.
        codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    fs: {
      // This folder, and the repository's synthetic fixtures: the batch page's
      // demo is imported from there with ?raw, which Vite admits only from an
      // allowed directory. Both are found from this file, never from where the
      // server was started, so the repository root - which holds data/raw and
      // artifacts - is never allowed.
      allow: [import.meta.dirname, resolve(import.meta.dirname, '../tests/fixtures')],
    },
    proxy,
  },
  // `vite preview`, for the V2 Preview build only (`make v2-preview-serve`). Stated
  // here rather than inherited from `server`, so neither can change the other.
  preview: {
    host: '127.0.0.1',
    proxy,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Vitest's persistent module cache keeps a transformed test's `import.meta.glob`
    // file list: a guard that globs (the dictionaries, noInlineStyle, the V2 source
    // scan) would keep checking an old set of files. Every run reads the tree as it is.
    fsModuleCache: false,
    // Scoped, as in the build: two modules' `.hideSm` must not meet in a test either.
    css: {
      // Both sets of values as written, for the contrast test (styles/contrast.test.ts);
      // every other stylesheet stays empty in a test, as before.
      include: [/\/src\/styles\/(tokens|v25)\.css/],
      modules: { classNameStrategy: 'scoped' },
    },
    include: ['src/**/*.test.{ts,tsx}'],
    // A test that waits on a lazily loaded page and mocked responses can take past the
    // default 5 s when the machine is busy (load averages past 30 with another suite
    // running beside this one): 2 of 20 such runs failed that way and no other. A test
    // that hangs still fails, later.
    testTimeout: 15_000,
  },
});
