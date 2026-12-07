/**
 * After every test: remove the workflow file this run named for the V2 projects (its own
 * folder under the system's temporary folder, created by the API server that opened it),
 * so runs do not pile up there. A file named by E2E_V2_WORKFLOW_DB is someone else's and is
 * left alone; E2E_KEEP_WORKFLOW_DB=1 keeps this run's, to look at what a failed journey left.
 */
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname } from 'node:path';

/** The start of the folder's name; playwright.config.ts adds a random UUID. */
export const WORKFLOW_FOLDER_PREFIX = 'churnsense-e2e-workflow-';

const OWN_NAME = new RegExp(
  `^${WORKFLOW_FOLDER_PREFIX}[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`,
);

/**
 * The folder this run may remove, or null. playwright.config.ts names the file only when
 * none is given, and records the process that named it (E2E_V2_WORKFLOW_DB_MADE): a run
 * started from a shell where another run's variables were left (a nested or copied run)
 * never removes that run's folder, and neither does any folder not named the config's
 * way, directly in the temporary folder (the older runs' folders included).
 */
export function ownFolder(
  env: Readonly<Record<string, string | undefined>>,
  pid: number,
  temporary: string,
): string | null {
  const file = env['E2E_V2_WORKFLOW_DB'];
  if (!file || env['E2E_V2_WORKFLOW_DB_MADE'] !== String(pid)) return null;
  if (env['E2E_KEEP_WORKFLOW_DB'] === '1') return null;
  const folder = dirname(file);
  if (basename(file) !== 'workflow.sqlite3' || dirname(folder) !== temporary) return null;
  return OWN_NAME.test(basename(folder)) ? folder : null;
}

export default function globalTeardown(): void {
  const folder = ownFolder(process.env, process.pid, tmpdir());
  if (folder !== null) rmSync(folder, { recursive: true, force: true });
}
