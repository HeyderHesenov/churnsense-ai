/**
 * Around the public demo's pages: how its workflow reads behave.
 *
 * - A read refused by the session layer (``copy.PUBLIC_REFUSALS``: a full workspace, a busy
 *   one, a spent budget, no capacity) is never retried by itself: the page says why, and the
 *   visitor retries once the server's ``Retry-After`` has passed. Any other failure is
 *   retried as everywhere else (``api/queries.shouldRetry``).
 * - When a refused session was replaced by a new one (``session``), everything read from the
 *   old workspace is read again, from the new one. With V2.5 release 1 the same is asked for
 *   when another tab opened or replaced the workspace (``workspace``). Both tabs then read it
 *   at once, and the server refuses some of that as busy: those reads alone are asked for
 *   again, a few times, since the page cannot be changed before it shows them. The tab that
 *   made the change reads beside them, and asks again for what it was refused in the same way.
 */
import { useQueryClient, type Query, type QueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { shouldRetry } from '../../api/queries';
import { releaseOpen } from '../../app/releases';
import { workflowKeys } from '../workflow/api';
import { publicRefusalOf } from './Problem';
import { isSessionError, onSessionReplaced } from './session';
import { onWorkspaceChanged } from './workspace';

function retry(failures: number, error: unknown): boolean {
  return publicRefusalOf(error) === null && shouldRetry(failures, error);
}

/** How often a busy workspace is asked again, and how long the page waits before each. */
const BUSY_TRIES = 4;
const BUSY_WAIT_MS = 1000;

const isBusy = ({ state }: Query) =>
  state.error instanceof ApiError && state.error.code === 'workspace_busy';

/** Not answered: what the page shows of it may be of another workspace. */
function isUnread({ state }: Query): boolean {
  // The page tells that the workspace is gone, or that it has no such task, by itself.
  if (isSessionError(state.error)) return false;
  if (state.error instanceof ApiError && state.error.status === 404) return false;
  return state.isInvalidated || state.error !== null;
}

/** Read everything on the page again; whether all of it is of the visitor's workspace now. */
async function readAgain(client: QueryClient, anew: boolean): Promise<boolean> {
  const all = { queryKey: workflowKeys.all };
  // What other pages left behind is of the other workspace, and would be shown first there.
  client.removeQueries({ ...all, type: 'inactive' });
  await client.invalidateQueries(all, { cancelRefetch: anew });
  await askBusyAgain(client);
  return !shown(client).some(isUnread);
}

const shown = (client: QueryClient) =>
  client.getQueryCache().findAll({ queryKey: workflowKeys.all, type: 'active' });

async function askBusyAgain(client: QueryClient): Promise<void> {
  for (let i = 0; i < BUSY_TRIES && shown(client).some(isBusy); i += 1) {
    await new Promise((go) => setTimeout(go, BUSY_WAIT_MS));
    await client.refetchQueries(
      { queryKey: workflowKeys.all, type: 'active', predicate: isBusy },
      { cancelRefetch: false },
    );
  }
}

/** Once a change is over, and with it its own reading of the page (``workflow/api``). */
function onChanged(client: QueryClient, then: () => void): () => void {
  return client.getMutationCache().subscribe((event) => {
    if (event.type !== 'updated') return;
    if (event.action.type === 'success' || event.action.type === 'error') then();
  });
}

export function PublicSessionScope({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  // Set while rendering, before any page below asks: the pages' queries start in their own
  // effects, which run before this component's. Setting the same defaults again is a no-op.
  client.setQueryDefaults(workflowKeys.all, { retry });
  useEffect(() => {
    if (!releaseOpen(1)) {
      return onSessionReplaced(() => {
        // A read already under way (a change's own refresh) is not sent again.
        void client.invalidateQueries({ queryKey: workflowKeys.all }, { cancelRefetch: false });
      });
    }
    const stops = [
      onWorkspaceChanged((anew) => readAgain(client, anew)),
      onChanged(client, () => void askBusyAgain(client)),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [client]);
  return <>{children}</>;
}
