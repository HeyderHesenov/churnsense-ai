/**
 * V2.5, release 1: a page reads its workspace again when another tab made it another one, and
 * is changed only once it shows it (``Scope``, ``workspace``).
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { ApiError } from '../../api/client';
import { createQueryClient } from '../../api/queries';
import { server } from '../../test/server';
import {
  useAccountPlaybooks,
  useTask,
  useTrialAnalysis,
  useWorkflowStatus,
  workflowKeys,
} from '../workflow/api';
import { forgetWorkspaceForTests, startOver, workspaceRequest } from './workspace';

vi.hoisted(() => {
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', '1');
  vi.stubEnv('VITE_CHURNSENSE_V2_PUBLIC', '1');
});
const { PublicSessionScope } = await import('./Scope');

const W = '/api/v2/workflow';

/** The server: the workspace the visitor has now, 0 for none, and what it does with a task's reads. */
let workspace = 0;
let refusals: Response[] = [];
let wait = 0;
/** The workspace each change was made in, and each thing asked of the session. */
let changed: number[] = [];
let asked: string[] = [];

const refusal = (status: number, error: string) =>
  HttpResponse.json(
    { error, detail: 'Refused by a test.', problems: [] },
    { status, headers: { 'Retry-After': '1' } },
  );

beforeEach(() => {
  forgetWorkspaceForTests();
  [workspace, wait, refusals, changed, asked] = [0, 0, [], [], []];
  server.use(
    http.get(`${W}/status`, async () => {
      const of = workspace;
      await delay(wait);
      return HttpResponse.json({ workspace: of > 0 ? 'own' : 'shared' });
    }),
    http.get(`${W}/tasks/:id`, async () => {
      const refused = refusals.shift();
      if (refused) return refused;
      const of = workspace;
      await delay(wait);
      return HttpResponse.json({ of });
    }),
    http.post(`${W}/tasks/:id/calls`, () => {
      changed.push(workspace);
      return HttpResponse.json({});
    }),
    http.post('/api/v2/session', () => {
      asked.push('open');
      const created = workspace === 0;
      if (created) workspace = 9;
      return HttpResponse.json({ created }, { status: created ? 201 : 200 });
    }),
    http.delete('/api/v2/session', () => {
      asked.push('end');
      workspace = 0;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});
afterEach(() => forgetWorkspaceForTests());

function Page() {
  const status = useWorkflowStatus();
  const task = useTask('X');
  const of = (task.data as { of: number } | undefined)?.of;
  return <p>{status.data && of !== undefined ? `of workspace ${String(of)}` : 'reading'}</p>;
}

async function shown() {
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <PublicSessionScope>
        <Page />
      </PublicSessionScope>
    </QueryClientProvider>,
  );
  await screen.findByText('of workspace 0');
  return client;
}

/** Another tab opened the visitor's workspace ``number``. */
function opened(number: number) {
  workspace = number;
  const tab = new BroadcastChannel('churnsense:workspace');
  tab.postMessage('opened');
  setTimeout(() => tab.close(), 100);
}

const call = () =>
  workspaceRequest('/v2/workflow/tasks/X/calls', { method: 'POST', json: {} }).then(
    () => 'saved',
    (error: unknown) => (error instanceof ApiError ? error.code : String(error)),
  );
const pause = (ms: number) => act(() => new Promise((go) => setTimeout(go, ms)));

it('a page refused while another tab reads the same workspace asks again, and shows it', async () => {
  await shown();
  refusals = [refusal(409, 'workspace_busy')];
  opened(1);
  await pause(300);
  expect(screen.getByText('of workspace 0')).toBeInTheDocument();
  // By itself: the visitor did nothing.
  await screen.findByText('of workspace 1', undefined, { timeout: 3000 });
  await waitFor(async () => expect(await call()).toBe('saved'));
  expect(changed).toEqual([1]);
});

it('a page refused as busy to the end is never changed', async () => {
  await shown();
  refusals = Array.from({ length: 50 }, () => refusal(409, 'workspace_busy'));
  opened(1);
  // Four times more, and no fifth.
  await waitFor(() => expect(50 - refusals.length).toBe(5), { timeout: 12_000 });
  await pause(1600);
  expect(50 - refusals.length).toBe(5);
  expect(screen.getByText('of workspace 0')).toBeInTheDocument();
  expect(await call()).toBe('workspace_opened');
  expect(changed).toEqual([]);
}, 20_000);

describe('the two reads with a rule of their own', () => {
  function Reads() {
    const { data: known, error: refused } = useAccountPlaybooks('A');
    const { data: worked, error: failed } = useTrialAnalysis('T', 1, '2026-11-01');
    const say = (data: unknown, error: Error | null) =>
      data !== undefined ? 'there' : error instanceof ApiError ? error.code : 'reading';
    return <p>{`playbooks ${say(known, refused)}, analysis ${say(worked, failed)}`}</p>;
  }

  it.each([
    [409, 'workspace_busy', 'there', 2],
    [503, 'storage_unavailable', 'storage_unavailable', 1],
    [409, 'conflict', 'conflict', 1],
    [500, 'internal_error', 'internal_error', 1], // any other read asks again for this one
  ])('are asked for again only when busy: %s %s', async (status, error, end, times) => {
    const sent = { playbooks: 0, analysis: 0 };
    const once = (which: keyof typeof sent) => () => {
      sent[which] += 1;
      return sent[which] === 1 ? refusal(status, error) : HttpResponse.json({});
    };
    server.use(
      http.get(`${W}/accounts/:id/playbooks`, once('playbooks')),
      http.get(`${W}/experiments/:id/versions/:version/analysis`, once('analysis')),
    );
    render(
      <QueryClientProvider client={createQueryClient()}>
        <PublicSessionScope>
          <Reads />
        </PublicSessionScope>
      </QueryClientProvider>,
    );
    await screen.findByText(`playbooks ${end}, analysis ${end}`, undefined, { timeout: 5000 });
    expect(sent).toEqual({ playbooks: times, analysis: times });
  });
});

it.each([
  [429, 'rate_limited', 300],
  [503, 'db_capacity_exceeded', 1500], // past the one retry
])(
  'a page that could not read it (%s %s) is never changed',
  async (status, error, ms) => {
    await shown();
    refusals = Array.from({ length: 50 }, () => refusal(status, error));
    opened(1);
    await pause(ms);
    expect(screen.getByText('of workspace 0')).toBeInTheDocument();
    expect(await call()).toBe('workspace_opened');
    expect(changed).toEqual([]);
  },
  10_000,
);

it('a second new workspace, told while the first is being read, is the one shown', async () => {
  await shown();
  wait = 400;
  opened(1);
  await pause(150);
  opened(2);
  await pause(1500);
  expect(screen.getByText('of workspace 2')).toBeInTheDocument();
  expect(await call()).toBe('saved');
  expect(changed).toEqual([2]);
});

it('keeps nothing of the other workspace for a page opened later', async () => {
  const client = await shown();
  const other = [...workflowKeys.all, 'a page left before'];
  client.setQueryData(other, 'of workspace 0');
  opened(1);
  await screen.findByText('of workspace 1');
  expect(client.getQueryData(other)).toBeUndefined();
});

it('a workspace that this page never showed is not ended, nor called a new one', async () => {
  await shown();
  refusals = Array.from({ length: 50 }, () => refusal(503, 'db_capacity_exceeded'));
  opened(1);
  await pause(1500);
  refusals = [];
  await expect(startOver()).rejects.toMatchObject({ code: 'workspace_opened' });
  expect(asked).toEqual([]);
  await screen.findByText('of workspace 1');
  // Now it is shown, and ended when the visitor asks.
  await act(() => startOver());
  expect(asked).toEqual(['end']);
});
