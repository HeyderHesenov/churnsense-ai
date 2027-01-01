/**
 * The local workflow, end to end (project ``v2-workflow`` only): the Vite dev
 * server with the V2 Preview on, forwarding to an API server with both V2
 * switches on and its SQLite file in a temporary folder of this run
 * (playwright.config.ts). The journeys that change that state, in this order
 * (the simulated date only moves forward, and evidence older than 30 days on it
 * is stale, so the ones that enroll come before the ones that move it far):
 *
 * - A, Act: an account's signals -> a proposed task -> assigned -> approved by
 *   keyboard (focus lands on the announcement) -> started -> completed, kept
 *   across a reload with its five audit events; on a phone too.
 * - O, One at a time: an account in one experiment is refused by another whose
 *   outcome window overlaps (409, naming neither), and is free once its window
 *   has ended.
 * - B, Measure: an experiment declared, accounts enrolled by the server, the
 *   simulated date moved past the window, synthetic outcomes generated and the
 *   descriptive analysis shown with the synthetic banner.
 * - C, Connect: a completed task linked to a later observed outcome, described as
 *   an order in time.
 * - T, Time: the simulated date stays where it is across a wait, a reload and a
 *   second API process on the same file (a restart).
 *
 * The isolation journey (D) is in v2-off.spec.ts (the served build has no
 * workflow page), global-setup.ts (the public demo and the default server answer
 * 404 for every V2 route) and the Python suites.
 */
import AxeBuilder from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { demoDate, HISTORY, skipAhead } from './demoDay';
import { expect, press, readEnded, settled, test } from './fixtures';
import { chooseLanguage, overflow, sidewaysInside } from './languages';
import { late } from './late';
import type { Schemas } from './publicV2';

/** Release 1 of V2.5 changes some words (src/app/words.ts); the run is told as its servers are. */
const OPEN = parseReleases(process.env[RELEASES_SWITCH]).has(1);

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const W = '/api/v2/workflow';

async function axe(page: Page): Promise<string[]> {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id} (${v.impact ?? 'n/a'}): ${node.target.join(' ')}`),
  );
}

/** Every body the page sent to the workflow, for checking what it carried. */
function recordChanges(page: Page): { path: string; body: string }[] {
  const sent: { path: string; body: string }[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(W) && request.method() === 'POST') {
      sent.push({ path: pathname, body: request.postData() ?? '' });
    }
  });
  return sent;
}

/** Fields only the server sets: no body the page sends may hold one. */
const SERVER_FIELDS =
  /"(actor_id|created_at|updated_at|recorded_at|assigned_at|evidence|level|mrr|baseline_mrr|arm|source_system|provenance|status)"/;

interface Playbooks {
  applicable: { playbook: { playbook_id: string }; open_task_id: string | null }[];
}

/** An attention account with a playbook that has no open task yet: Journey A's own. */
async function freshAccount(api: APIRequestContext): Promise<string> {
  const page = await api.get('/api/v2/accounts?level=attention&page_size=100');
  const rows = ((await page.json()) as { rows: { account_id: string }[] }).rows;
  for (const { account_id: id } of rows) {
    const found = (await (await api.get(`${W}/accounts/${id}/playbooks`)).json()) as Playbooks;
    if (found.applicable.some((a) => a.open_task_id === null)) return id;
  }
  throw new Error('no attention account has a playbook without an open task');
}

/** The enroll action's words in each language (src/v2/workflow/messages.ts). */
const ENROLL = OPEN
  ? {
      en: 'Enroll the next 50 accounts',
      az: 'Növbəti 50 hesabı qoş',
      ru: 'Включить следующие 50 аккаунтов',
    }
  : {
      en: 'Enroll the next eligible accounts',
      az: 'Növbəti uyğun hesabları qeydiyyata al',
      ru: 'Включить следующие подходящие аккаунты',
    };

/** Before release 1: a playbook's own button in the account's task card. */
async function proposeAsBefore(page: Page): Promise<void> {
  const card = page.getByRole('region', { name: 'Retention tasks' });
  const lead = card.getByText('Manual, and approved first.');
  await expect(lead).toBeVisible();
  const playbooks = card.getByRole('list', { name: 'Playbooks that apply' });
  // The playbook cards line up with the text above them: their list has no browser indent.
  const left = async (locator: Locator) => (await locator.boundingBox())?.x ?? Number.NaN;
  expect(Math.round(await left(playbooks)), 'the playbook list starts where the text does').toBe(
    Math.round(await left(lead)),
  );
  const offer = playbooks.getByRole('listitem');
  const open = offer.filter({ has: page.getByRole('button', { name: 'Propose a task' }) }).first();
  await press(open.getByRole('button', { name: 'Propose a task' }));
  await expect(card.getByText('Task proposed. It waits for a person to approve it.')).toBeVisible();
  expect(await axe(page), 'account with its tasks').toEqual([]);
  await card.getByRole('link', { name: 'Open task' }).last().click();
}

test.describe.configure({ mode: 'serial' });

test('Journey A: from an account’s signals to a completed task, kept across a reload', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const sent = recordChanges(page);
  const account = await freshAccount(request);

  await page.goto(`/v2/account?id=${account}`);
  await settled(page);
  if (OPEN) {
    // The first field has the focus, everything is filled in: Enter plans the call.
    await press(page.getByRole('button', { name: 'Plan a call' }));
    await expect(page.getByLabel('Due date', { exact: true })).not.toHaveValue('');
    expect(await axe(page), 'account with the form of a call').toEqual([]);
    await page.keyboard.press('Enter');
    const planned = page.getByRole('link', { name: 'Task: Proposed' });
    await expect(planned).toBeFocused();
    await page.getByText('All tasks of this account (1)').click();
    await expect(page.getByText('Manual, and approved first.')).toBeVisible();
    expect(await axe(page), 'account with its tasks').toEqual([]);
    await planned.click();
  } else await proposeAsBefore(page);
  await settled(page);

  // With release 1 open the task has a page of its own; before it, a card above the list.
  const shown = () => page.getByRole(OPEN ? 'main' : 'region', OPEN ? {} : { name: account });
  const task = shown();
  if (OPEN) await expect(page).toHaveURL(/\/v2\/actions\/task\?id=[0-9a-f-]{36}$/);
  await expect(task.getByText('Proposed', { exact: true }).first()).toBeVisible();
  // Work never starts before a person approves.
  await expect(task.getByRole('button', { name: 'Start work' })).toHaveCount(0);

  // Assigned to a fictional demo assignee.
  await task.getByRole('combobox', { name: 'Assignee' }).selectOption({ index: 1 });
  await press(task.getByRole('button', { name: 'Save assignee' }));
  await expect(task.getByText('Assignee saved.')).toBeVisible();

  // Approved from the keyboard: Tab to the button, Enter; the button is gone after the
  // move, so focus lands on the announcement, and Tab goes on from there.
  const approve = task.getByRole('button', { name: 'Approve' });
  for (
    let i = 0;
    i < 40 && !(await approve.evaluate((b) => b === document.activeElement));
    i += 1
  ) {
    await page.keyboard.press('Tab');
  }
  await expect(approve).toBeFocused();
  await press(approve, 'Enter');
  const said = task
    .getByRole('status')
    .filter({ hasText: OPEN ? 'Approved.' : 'Moved to Approved.' });
  await expect(said).toBeFocused();
  await expect(task.getByText('Approved', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() =>
      document.activeElement?.closest('section')?.getAttribute('aria-labelledby'),
    ),
    'focus stays in the task after Tab',
  ).toBe(OPEN ? 'step-title' : 'task-title');

  await press(task.getByRole('button', { name: 'Start work' }));
  await expect(task.getByText('Moved to In progress.')).toBeFocused();
  // The task's own page completes a task by what was said on the call.
  if (OPEN) {
    await press(task.getByRole('button', { name: 'We talked' }));
    await press(task.getByRole('button', { name: 'Not sure yet' }));
    // A next call is offered; Journey A ends with this talk.
    await press(task.getByRole('button', { name: 'No next call' }));
    await press(task.getByRole('button', { name: 'Save and finish the task' }));
  } else await press(task.getByRole('button', { name: 'Mark completed' }));
  await expect(task.getByText('Moved to Completed.')).toBeFocused();
  await expect(task.getByText('This task is closed. Its record no longer changes.')).toBeVisible();

  // State is the server's: a reload reads the same task and its whole history.
  await page.reload();
  await settled(page);
  const again = shown();
  await expect(again.getByText('Completed', { exact: true }).first()).toBeVisible();
  const history = again.getByRole('list', { name: 'Task history' }).getByRole('listitem');
  const told = [
    'Local demo reviewer proposed the task',
    'Local demo reviewer assigned it to Demo',
    'from Proposed to Approved',
    'from Approved to In progress',
    ...(OPEN ? ['We talked · Not sure yet'] : []),
    'from In progress to Completed',
  ];
  await expect(history).toHaveCount(told.length);
  // The task's own page tells the newest first.
  for (const [i, line] of (OPEN ? told.toReversed() : told).entries()) {
    await expect(history.nth(i)).toContainText(line);
  }
  expect(await axe(page), 'actions').toEqual([]);

  for (const { body } of sent) expect(body, 'a server-derived field').not.toMatch(SERVER_FIELDS);
  expect(sent.map((s) => s.path.replace(/[0-9a-f-]{36}/, '{id}'))).toEqual([
    `${W}/tasks`,
    `${W}/tasks/{id}/assignee`,
    `${W}/tasks/{id}/transitions`,
    `${W}/tasks/{id}/transitions`,
    `${W}/tasks/{id}/${OPEN ? 'calls' : 'transitions'}`,
  ]);

  // On a phone: no sideways scroll, on the task or the list.
  await page.setViewportSize({ width: 375, height: 812 });
  await settled(page);
  expect(await overflow(page), 'actions at 375px').toBeLessThanOrEqual(0);
});

/** Declare an experiment through the page; its ID is the one the page then shows. */
/** Where the experiments are, and their card: a part of its own on Measure with release 1. */
const EXPERIMENTS = OPEN ? '/v2/measure?tab=experiments' : '/v2/measure';
const experiments = (page: Page) =>
  page.getByRole('region', { name: OPEN ? 'Your experiments' : 'Experiments' });
const enrollTen = (trials: Locator) =>
  trials.getByRole('button', {
    name: OPEN ? 'Enroll the next 10 accounts' : 'Enroll the next eligible accounts',
  });

async function declare(page: Page, trials: Locator, name: string, days: string): Promise<string> {
  // The new experiment's own form: the one for a new version has the same fields.
  const form = OPEN
    ? trials.getByRole('form', { name: 'Declare a new experiment' })
    : trials.locator('details', { has: page.getByText('Declare a new experiment') });
  if (OPEN) {
    // It closes with a declaration.
    await press(trials.getByRole('button', { name: 'Declare a new experiment' }));
  } else if (!(await form.evaluate((details) => (details as HTMLDetailsElement).open))) {
    // Opened once: its summary toggles, and it stays open after a declaration.
    await form.getByText('Declare a new experiment').click();
  }
  // By role: the label's text holds what was typed before, and the field's name does not.
  const field = (label: string) => form.getByRole('textbox', { name: label, exact: true });
  await field('Name').fill(name);
  await field('Objective').fill('Describe logo retention by assigned arm.');
  await field('Hypothesis').fill('The arms show different logo retention.');
  await field('Outcome window, days').fill(days);
  const before = page.url();
  await press(form.getByRole('button', { name: 'Declare the experiment' }));
  await expect(
    OPEN
      ? trials.getByRole('heading', { level: 3, name })
      : trials.locator('span[translate="no"]', { hasText: name }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(before);
  await expect(page).toHaveURL(/trial=[0-9a-f-]{36}/);
  return new URL(page.url()).searchParams.get('trial') ?? '';
}

/**
 * A request from the page itself (its origin, its proxy), answered as status and text; a read
 * after the page's own read of the same.
 */
async function send(
  page: Page,
  path: string,
  body?: unknown,
): Promise<{ status: number; text: string }> {
  if (body === undefined) await readEnded(page, `${W}${path}`);
  return page.evaluate(
    async ([url, json]) => {
      const answer = await fetch(url, {
        method: json === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json === undefined ? undefined : JSON.stringify(json),
      });
      return { status: answer.status, text: await answer.text() };
    },
    [`${W}${path}`, body] as const,
  );
}

async function moveForward(page: Page, days: 1 | 7 | 30): Promise<void> {
  const shown = await demoDate(page).innerText();
  await skipAhead(page, days);
  await expect(demoDate(page)).not.toHaveText(shown);
  await settled(page);
}

test('Journey O: one experiment at a time per account, free again once its window ends', async ({
  page,
  guard,
}) => {
  test.setTimeout(120_000);
  // The two refusals this journey asks for on purpose: the browser logs each 409.
  guard.allowConsole(
    /status of 409/,
    /^\/api\/v2\/workflow\/experiments\/[0-9a-f-]{36}\/versions\/1\/assignments$/,
  );
  await page.goto(EXPERIMENTS);
  await settled(page);
  const trials = experiments(page);
  const first = `E2E first ${String(Date.now())}`;
  const firstId = await declare(page, trials, first, '7');
  await press(enrollTen(trials));
  await expect(trials.getByText(/10 accounts enrolled/)).toBeVisible();
  const enrolled = JSON.parse(
    (await send(page, `/experiments/${firstId}/versions/1/assignments?page_size=100`)).text,
  ) as { rows: { account_id: string }[] };
  const account = enrolled.rows[0]?.account_id ?? '';
  expect(account).toMatch(/^(DEMO-ACC|SYN)-\d+$/);

  // A second experiment: the account is not offered, and asking for it anyway is refused.
  const secondId = await declare(page, trials, `E2E second ${String(Date.now())}`, '7');
  const left = trials.getByText(/Not offered:/);
  await expect(left).toBeVisible();
  const overlapping = Number(
    /(\d+) in an experiment whose outcome window overlaps/.exec(await left.innerText())?.[1],
  );
  expect(overlapping).toBeGreaterThanOrEqual(10);
  const refused = await send(page, `/experiments/${secondId}/versions/1/assignments`, {
    account_ids: [account],
  });
  expect(refused.status).toBe(409);
  expect((JSON.parse(refused.text) as { error: string }).error).toBe('enrolled_elsewhere');
  expect(refused.text).not.toContain(first);
  expect(refused.text).not.toContain(firstId);

  // Its 7-day window still meets a new one on its last day; the day after, it is free.
  await moveForward(page, 7);
  const third = await declare(page, trials, `E2E third ${String(Date.now())}`, '7');
  const stillRefused = await send(page, `/experiments/${third}/versions/1/assignments`, {
    account_ids: [account],
  });
  expect(stillRefused.status).toBe(409);
  await moveForward(page, 1);
  const later = await declare(page, trials, `E2E later ${String(Date.now())}`, '7');
  const accepted = await send(page, `/experiments/${later}/versions/1/assignments`, {
    account_ids: [account],
  });
  expect(accepted.status, accepted.text).toBe(201);
  expect(await axe(page), 'measure after the overlap journey').toEqual([]);
});

test('Journey B: an experiment declared, enrolled, matured and described', async ({ page }) => {
  test.setTimeout(120_000);
  const sent = recordChanges(page);
  await page.goto(EXPERIMENTS);
  await settled(page);
  await expect(
    page
      .getByText('Synthetic demo outcomes — illustrative only, not real customer results.')
      .first(),
  ).toBeVisible();
  const trials = experiments(page);
  await expect(
    trials.getByText(
      OPEN ? /runs no statistical test and calls no arm better/ : 'Descriptive only.',
    ),
  ).toBeVisible();

  // The declared design is the one shown (its name is also an option of the chooser).
  await declare(page, trials, `E2E pilot ${String(Date.now())}`, '14');

  // Its enrollment is open now, so its longest action is on the page: at 320 px, in every
  // language, nothing reaches past the window and nothing inside it scrolls sideways.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 800 });
  for (const lang of ['ru', 'az', 'en'] as const) {
    await chooseLanguage(page, lang);
    await settled(page);
    // The action is there, and whole inside the 320 px window, before anything is measured.
    const enroll = page.getByRole('button', { name: ENROLL[lang], exact: true });
    await enroll.scrollIntoViewIfNeeded();
    await expect(enroll, `the enroll action, ${lang} at 320px`).toBeVisible();
    await expect(enroll, `the enroll action, ${lang} at 320px`).toBeInViewport({ ratio: 1 });
    expect(await overflow(page), `measure, enrollment open, ${lang} at 320px`).toBeLessThanOrEqual(
      0,
    );
    expect(await sidewaysInside(page), `measure, enrollment open, ${lang} at 320px`).toEqual([]);
  }
  if (wide) await page.setViewportSize(wide);

  await press(enrollTen(trials));
  await expect(
    trials.getByText(/10 accounts enrolled; the server assigned each arm at random\./),
  ).toBeVisible();
  await press(trials.getByRole('button', { name: 'Generate synthetic outcomes' }));
  await expect(
    trials.getByText(/0 recorded, 0 left missing on purpose, 10 not yet matured/),
  ).toBeVisible();

  // Move the simulated date past the 14-day window, then the outcomes can be drawn.
  await skipAhead(page, 30);
  await settled(page);
  await press(trials.getByRole('button', { name: 'Generate synthetic outcomes' }));
  const result = trials.getByRole('status').filter({ hasText: /recorded,/ });
  await expect(result).toContainText(/0 not yet matured/);
  await expect(
    OPEN
      ? trials.getByText('The demo makes them up. No customer is behind them.')
      : result.getByText(/illustrative only, not real customer results/),
  ).toBeVisible();

  const arms = trials.getByRole('table', { name: 'Assigned accounts by arm' });
  await expect(arms).toBeVisible();
  await expect(arms.getByRole('row')).toHaveCount(3);
  const text = (await page.locator('main').innerText()).toLowerCase();
  for (const claim of ['treatment caused', 'improved retention', 'proven impact', 'winner']) {
    expect(text, claim).not.toContain(claim);
  }
  expect(await axe(page), 'measure').toEqual([]);
  // The design names its arms (a person's choice of what to compare); no account's arm is
  // ever sent - the server draws it at enrollment, from a body of account IDs only.
  const [design, ...rest] = sent;
  expect(design?.path).toBe(`${W}/experiments`);
  expect(Object.keys(JSON.parse(design?.body ?? '{}') as object).sort()).toEqual([
    'analysis_principle',
    'arms',
    'enrollment_end',
    'enrollment_start',
    'hypothesis',
    'name',
    'objective',
    'outcome_window_days',
    'primary_metric',
    'randomization_unit',
  ]);
  const enroll = rest.find((s) => s.path.endsWith('/assignments'));
  expect(Object.keys(JSON.parse(enroll?.body ?? '{}') as object)).toEqual(['account_ids']);
  for (const { body } of rest) expect(body, 'a server-derived field').not.toMatch(SERVER_FIELDS);

  await page.setViewportSize({ width: 375, height: 812 });
  await settled(page);
  expect(await overflow(page), 'measure at 375px').toBeLessThanOrEqual(0);
});

test('Journey C: a completed task linked to a later observed outcome, as an order in time', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // The list comes late: counted before it is there, it has no rows and no task to link.
  await late(page, (url) => url.pathname === `${W}/tasks`);
  await page.goto('/v2/actions?status=completed');
  await settled(page);
  // With release 1 open the finished tasks are a list of their own.
  const rows = page.getByRole('table', { name: /^(Retention|Finished) tasks$/ }).getByRole('row');
  await expect(rows.nth(1)).toBeVisible(); // the list has come: row 0 is its head
  const count = await rows.count();
  let linked = false;
  for (let i = 1; i < count && !linked; i += 1) {
    // Whether the task has an outcome to link is the API's to say, not a button's not yet drawn.
    const answer = page.waitForResponse((r) => r.url().endsWith('/outcome-candidates'));
    await rows.nth(i).getByRole('link').click();
    const { candidates } = (await (await answer).json()) as Schemas['TaskLinkCandidates'];
    await settled(page);
    const button = page.getByRole('button', { name: 'Link as an order in time' }).first();
    if (OPEN) {
      await expect(page.getByRole('region', { name: 'What happened afterwards' })).toBeVisible();
      if (candidates.length === 0) {
        // Back finds the list with its filter.
        await page.goBack();
        await expect(page).toHaveURL(/\/v2\/actions\?status=completed$/);
        await settled(page);
        await expect(rows).toHaveCount(count);
        continue;
      }
      await expect(page.getByText(/It does not show that the task changed/)).toBeVisible();
    } else {
      // The filter stays as it was, and the task's outcomes have been read.
      await expect(page).toHaveURL(/status=completed/);
      await expect(page.getByText('Observed outcomes after this task')).toBeVisible();
      if (candidates.length === 0) continue;
      await expect(page.getByText('An order in time, not an effect.').first()).toBeVisible();
    }
    await press(button);
    await expect(page.getByRole('list', { name: 'Linked outcomes' })).toBeVisible();
    linked = true;
  }
  expect(linked, 'a completed task with a linkable outcome').toBe(true);

  await page.goto(OPEN ? '/v2/measure?tab=outcomes' : '/v2/measure');
  await settled(page);
  const links = page.getByRole('region', { name: 'Tasks and outcomes, in time' });
  await expect(
    links.getByRole('list', { name: 'Task-outcome links' }).getByRole('listitem'),
  ).not.toHaveCount(0);
  await expect(links.getByText(/does not show that the task changed the outcome/)).toBeVisible();
});

test('Journey T: the simulated date stays put across a wait, a reload and an API restart', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const database = process.env['E2E_V2_WORKFLOW_DB'];
  expect(database, 'the run’s own temporary workflow file').toBeTruthy();
  await page.goto('/v2/actions');
  await settled(page);
  const shown = await demoDate(page).innerText();
  const clock = async () =>
    (JSON.parse((await send(page, '/status')).text) as { clock: unknown }).clock;
  const before = await clock();

  // Waiting moves nothing: the date is the file's, never the machine's.
  // eslint-disable-next-line no-restricted-syntax -- the server's clock is asked about, and no page's clock moves it
  await new Promise((resolve) => setTimeout(resolve, 2_000));
  expect(await clock()).toEqual(before);
  await page.reload();
  await settled(page);
  await expect(demoDate(page)).toHaveText(shown);
  expect(await clock()).toEqual(before);

  // A restart: a second API process reads the same file and tells the same date.
  const port = Number(process.env['E2E_V2_RESTART_PORT'] ?? 8781);
  const busy = await request.get(`http://127.0.0.1:${String(port)}/`).then(
    () => true,
    () => false,
  );
  expect(busy, `port ${String(port)} must be free`).toBe(false);
  // It shows the same accounts too: a server of others refuses the file, and rightly.
  const config = testInfo.outputPath('config.yaml');
  const stated = readFileSync('../configs/config.yaml', 'utf8');
  const accounts = `deployment:\n  v2_accounts: ${HISTORY ? 'saas_history' : 'generated'}\n`;
  expect(stated.split('deployment:\n')).toHaveLength(2);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- this test's own folder
  writeFileSync(config, stated.replace('deployment:\n', accounts));
  const api = spawn(
    '../.venv/bin/python',
    ['-m', 'uvicorn', 'churnsense.api.main:app', '--host', '127.0.0.1', '--port', String(port)],
    {
      env: {
        ...process.env,
        CHURNSENSE_CONFIG: config,
        CHURNSENSE_V2_DATA_HUB_PREVIEW: '1',
        CHURNSENSE_V2_WORKFLOW_PREVIEW: '1',
        CHURNSENSE_V2_WORKFLOW_DB: database,
      },
      stdio: 'ignore',
    },
  );
  try {
    const again = async () => {
      const address = `http://127.0.0.1:${String(port)}${W}/status`;
      const answer = await request.get(address).catch(() => null);
      return answer?.ok() ? ((await answer.json()) as { clock: unknown }).clock : null;
    };
    await expect
      .poll(again, { message: 'the restarted API’s date', timeout: 60_000 })
      .toEqual(before);
  } finally {
    api.kill('SIGTERM');
  }
  await page.reload();
  await settled(page);
  await expect(demoDate(page)).toHaveText(shown);
});
