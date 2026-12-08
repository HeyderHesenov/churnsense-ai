/**
 * The V2 workflow file of an e2e run (playwright.config.ts, global-teardown.ts): loading
 * the config makes nothing, and a run removes only the folder it named itself, never
 * another run's, a given file's or one of the older runs' folders.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { ownFolder, WORKFLOW_FOLDER_PREFIX } from './global-teardown';

const FRONTEND = join(import.meta.dirname, '..');

test('listing the tests leaves no workflow folder behind', () => {
  test.setTimeout(120_000);
  // A temporary folder of its own, so a folder the listing made could not hide among others.
  const temporary = mkdtempSync(join(tmpdir(), 'churnsense-e2e-list-check-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, TMPDIR: temporary };
    delete env['E2E_V2_WORKFLOW_DB'];
    delete env['E2E_V2_WORKFLOW_DB_MADE'];
    const cli = join(FRONTEND, 'node_modules', '@playwright', 'test', 'cli.js');
    const listed = execFileSync(process.execPath, [cli, 'test', '--list'], {
      cwd: FRONTEND,
      env,
      encoding: 'utf-8',
    });
    expect(listed).toContain('workflow-db.spec.ts');
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the folder this test just made
    const made = readdirSync(temporary).filter((name) => name.startsWith(WORKFLOW_FOLDER_PREFIX));
    expect(made, 'folders the listing made').toEqual([]);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test.describe('the teardown removes only the folder its own run named', () => {
  const temporary = '/tmp/e2e-temporary';
  const pid = 4242;
  const folder = join(temporary, `${WORKFLOW_FOLDER_PREFIX}${randomUUID()}`);
  const own = {
    E2E_V2_WORKFLOW_DB: join(folder, 'workflow.sqlite3'),
    E2E_V2_WORKFLOW_DB_MADE: '4242',
  };

  test('its own folder', () => {
    expect(ownFolder(own, pid, temporary)).toBe(folder);
  });

  test('never one another process named, nor one with no maker', () => {
    expect(ownFolder({ ...own, E2E_V2_WORKFLOW_DB_MADE: '4243' }, pid, temporary)).toBeNull();
    // The marker the config wrote before it recorded its process.
    expect(ownFolder({ ...own, E2E_V2_WORKFLOW_DB_MADE: '1' }, pid, temporary)).toBeNull();
    expect(ownFolder({ E2E_V2_WORKFLOW_DB: own.E2E_V2_WORKFLOW_DB }, pid, temporary)).toBeNull();
  });

  test('never one kept on purpose', () => {
    expect(ownFolder({ ...own, E2E_KEEP_WORKFLOW_DB: '1' }, pid, temporary)).toBeNull();
  });

  test('never a folder not named the config’s way, directly in the temporary folder', () => {
    const named = (path: string) => ownFolder({ ...own, E2E_V2_WORKFLOW_DB: path }, pid, temporary);
    // An older run's folder (mkdtemp's six characters).
    expect(
      named(join(temporary, `${WORKFLOW_FOLDER_PREFIX}0P8IUu`, 'workflow.sqlite3')),
    ).toBeNull();
    expect(
      named(join('/elsewhere', `${WORKFLOW_FOLDER_PREFIX}${randomUUID()}`, 'workflow.sqlite3')),
    ).toBeNull();
    expect(named(join(folder, 'nested', 'workflow.sqlite3'))).toBeNull();
    expect(named(join(folder, 'other.sqlite3'))).toBeNull();
    expect(named(join(temporary, 'workflow', 'workflow.sqlite3'))).toBeNull();
  });
});
