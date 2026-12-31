/**
 * Before any test: prove each server is the one its project expects, then pay
 * the explainer's first-call cost once, so no test's timing depends on it.
 *
 * - ``chromium``: the synthetic "dataset" server, whose customers are all ``E2E-``.
 * - ``public-demo``: the server started as the public demo with the V2 gate shut. It says its
 *   customers are synthetic, lists only generated ``DEMO-`` customers, and
 *   knows no ``E2E-`` customer at all.
 * - ``v2-preview``: the Vite dev server, forwarding to a synthetic "dataset"
 *   server (as ``chromium``'s) that has the V2 Preview routes on, whose
 *   Workbench serves the synthetic portfolio.
 * - ``v2-built``: the same, behind the server of the V2 Preview's own build.
 * - ``v2-workflow``: the dev server again, for the workflow's journeys only.
 * - ``public-v2``: the public demo's server with the public synthetic V2 gate open: its
 *   customers are the public demo's, its V2 portfolio is synthetic, and its workflow is
 *   the public one - refused without a session. No session is opened here.
 */
import { request, type FullConfig } from '@playwright/test';
import type { components } from '../src/api/schema';

type CustomerPage = components['schemas']['CustomerPage'];
type ModelInfo = components['schemas']['ModelInfoResponse'];

/** The prefix scripts/e2e_server.py gives every customer of its "dataset". */
export const DATASET_PREFIX = 'E2E-';
/** The prefix of a generated demo customer (src/churnsense/demo/customers.py). */
export const DEMO_PREFIX = 'DEMO-';
export const PUBLIC_PROJECT = 'public-demo';
export const V2_PROJECT = 'v2-preview';
export const V2_BUILT_PROJECT = 'v2-built';
/** The workflow's journeys, on the dev server, after the projects above (they change state). */
export const V2_WORKFLOW_PROJECT = 'v2-workflow';
/** The public V2 demo, as built (build/public-v2) and served behind the public API. */
export const PUBLIC_V2_PROJECT = 'public-v2';
/** That project, or it in another engine (``playwright.engines.config.ts``). */
export const isPublicV2 = (project: string) =>
  project === PUBLIC_V2_PROJECT || project.startsWith(`${PUBLIC_V2_PROJECT}-`);

/** The V2 Workbench is on, and serves the synthetic portfolio only. */
async function proveV2(baseURL: string): Promise<void> {
  const api = await request.newContext({
    baseURL,
    ignoreHTTPSErrors: baseURL.startsWith('https:'),
  });
  try {
    const summary = await api.get('/api/v2/portfolio/summary');
    if (!summary.ok()) {
      throw new Error(`${baseURL} has no V2 Workbench: ${String(summary.status())}`);
    }
    const { dataset } = (await summary.json()) as { dataset: { source: string } };
    if (dataset.source !== 'synthetic') {
      throw new Error(`${baseURL}: its V2 portfolio is ${dataset.source}, not synthetic`);
    }
    // The local workflow is on too, as a local preview with its own file.
    const workflow = await api.get('/api/v2/workflow/status');
    if (!workflow.ok()) {
      throw new Error(`${baseURL} has no V2 workflow: ${String(workflow.status())}`);
    }
    const { mode } = (await workflow.json()) as { mode: string };
    if (mode !== 'local_preview') throw new Error(`${baseURL}: its workflow is ${mode}`);
  } finally {
    await api.dispose();
  }
}

/**
 * The public V2 demo: its Workbench serves the synthetic portfolio without a session, and
 * its workflow is the public one, refused without a session; the local preview's switch
 * plays no part in it.
 */
async function provePublicV2(baseURL: string): Promise<void> {
  const api = await request.newContext({
    baseURL,
    ignoreHTTPSErrors: baseURL.startsWith('https:'),
  });
  try {
    const summary = await api.get('/api/v2/portfolio/summary');
    if (!summary.ok()) {
      throw new Error(`${baseURL} has no public V2 Workbench: ${String(summary.status())}`);
    }
    const { dataset } = (await summary.json()) as { dataset: { source: string } };
    if (dataset.source !== 'synthetic') {
      throw new Error(`${baseURL}: its V2 portfolio is ${dataset.source}, not synthetic`);
    }
    const workflow = await api.get('/api/v2/workflow/status');
    const { error } = (await workflow.json()) as { error?: string };
    if (workflow.status() !== 401 || error !== 'session_required') {
      throw new Error(
        `${baseURL}: its workflow answered ${String(workflow.status())} without a session`,
      );
    }
  } finally {
    await api.dispose();
  }
}

/** A public demo serves no V2 route, the workflow's included. */
async function proveNoV2(baseURL: string): Promise<void> {
  const api = await request.newContext({
    baseURL,
    ignoreHTTPSErrors: baseURL.startsWith('https:'),
  });
  try {
    for (const path of ['/api/v2/portfolio/summary', '/api/v2/workflow/status']) {
      const answer = await api.get(path);
      if (answer.status() !== 404) {
        throw new Error(`${baseURL}${path} answered ${String(answer.status())}, not 404`);
      }
    }
  } finally {
    await api.dispose();
  }
}

async function prove(baseURL: string, publicDemo: boolean): Promise<void> {
  const api = await request.newContext({
    baseURL,
    ignoreHTTPSErrors: baseURL.startsWith('https:'),
  });
  try {
    const page = await api.get('/api/customers?page_size=50');
    if (!page.ok()) throw new Error(`${baseURL} did not list customers: ${String(page.status())}`);
    const ids = ((await page.json()) as CustomerPage).rows.map((row) => row.id);
    const expected = publicDemo ? DEMO_PREFIX : DATASET_PREFIX;
    if (ids.length === 0 || !ids.every((id) => id.startsWith(expected))) {
      throw new Error(`${baseURL}: its customers are not all ${expected}… IDs`);
    }
    const info = (await (await api.get('/api/model-info')).json()) as ModelInfo;
    const records = info.data_source?.customer_records;
    if (records !== (publicDemo ? 'synthetic' : 'dataset')) {
      throw new Error(`${baseURL}: it says its customer records are ${String(records)}`);
    }
    if (publicDemo) {
      const known = await api.get(`/api/customers?q=${DATASET_PREFIX}`);
      if (((await known.json()) as CustomerPage).total !== 0) {
        throw new Error(`${baseURL}: a public demo lists a ${DATASET_PREFIX} customer`);
      }
    }
    // A write needs the page's own origin (the API's TrustedHosts check).
    const warm = await api.post('/api/explain', {
      data: { customer_ids: ids.slice(0, 8) },
      headers: { Origin: baseURL },
    });
    if (!warm.ok()) throw new Error(`the explainer did not warm up: ${String(warm.status())}`);
  } finally {
    await api.dispose();
  }
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  for (const project of config.projects) {
    const baseURL = project.use.baseURL;
    if (!baseURL) throw new Error(`playwright.config.ts sets no baseURL for ${project.name}`);
    await prove(baseURL, project.name === PUBLIC_PROJECT || isPublicV2(project.name));
    if ([V2_PROJECT, V2_BUILT_PROJECT, V2_WORKFLOW_PROJECT].includes(project.name))
      await proveV2(baseURL);
    else if (isPublicV2(project.name)) await provePublicV2(baseURL);
    else await proveNoV2(baseURL);
  }
}
