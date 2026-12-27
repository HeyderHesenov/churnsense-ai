/**
 * The V2 Preview switch: off unless the build is made with
 * ``VITE_CHURNSENSE_V2_PREVIEW=1`` (``npm run dev`` for a local preview).
 *
 * Vite writes the value into the bundle at build time, so with the switch off
 * every branch it guards, and every V2 module only those branches load, is
 * left out of the build: no V2 page, link or request exists in a default (or
 * deployed) build. The one lazy import of the workspace (``app/App``) tests
 * ``import.meta.env`` itself rather than this constant: the bundler drops a
 * dynamic import only behind a condition it sees in the same module. The
 * built ``dist`` is checked for V2 code (``tests/test_workspace_workbench_api``).
 *
 * The API has its own switch as well (``CHURNSENSE_V2_DATA_HUB_PREVIEW=1``,
 * local deployments only); both must be on for the preview to work.
 */
export const V2_PREVIEW: boolean = import.meta.env.VITE_CHURNSENSE_V2_PREVIEW === '1';

/**
 * The public V2 demo switch: off unless the build is made with
 * ``VITE_CHURNSENSE_V2_PUBLIC=1`` (``npm run build:public-v2``, into ``build/public-v2``).
 *
 * The same eight pages as the local preview, for an anonymous visitor of the public
 * synthetic demo: the workflow pages run on a workspace of the visitor's own session
 * (``public/session``), and every sentence that is true only of a local preview has a
 * public counterpart (``profile``). Like ``V2_PREVIEW``, it is written into the bundle at
 * build time, so a build with it off holds none of what only it guards. The build refuses
 * both switches at once (``vite.config.ts``); so does this module, should a build ever
 * get past that.
 */
export const V2_PUBLIC: boolean = import.meta.env.VITE_CHURNSENSE_V2_PUBLIC === '1';

if (V2_PREVIEW && V2_PUBLIC) {
  throw new Error('the local V2 Preview and the public V2 demo cannot be on in one build');
}

/** Whether this build has the V2 workspace at all: the local preview's or the public demo's. */
export const V2_ON: boolean = V2_PREVIEW || V2_PUBLIC;

/** The address every V2 page lives under. */
export const V2_ROOT = '/v2';

/**
 * Where the workspace opens. The public demo opens on the Portfolio (``/`` and ``/v2`` lead
 * there); the local preview keeps its Preview home at ``/v2``.
 */
export const V2_HOME: string = V2_PUBLIC ? '/v2/portfolio' : V2_ROOT;

/**
 * Where "Back to SaaS workspace" leads from the dashboard's pages: the page ``/`` opens in the
 * public demo. In the local preview ``/`` is the dashboard's own overview, so there it is the
 * workspace's first page.
 */
export const V2_START: string = V2_PUBLIC ? V2_HOME : '/v2/portfolio';

/** The page that says what the workspace holds (``pages/HomePage``), at an address of its own. */
export const V2_ABOUT_PAGE = '/v2/about';

/**
 * Where the sidebar footer's "About this demo" (or preview) leads: the public demo's About
 * page, or the local preview's home, which says the same.
 */
export const V2_ABOUT: string = V2_PUBLIC ? V2_ABOUT_PAGE : V2_ROOT;

/** Whether ``pathname`` is a V2 page's address. */
export function isV2Path(pathname: string): boolean {
  return pathname === V2_ROOT || pathname.startsWith(`${V2_ROOT}/`);
}
