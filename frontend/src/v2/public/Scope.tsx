/**
 * Around the public demo's pages: how its workflow reads behave.
 *
 * - A read refused by the session layer (``copy.PUBLIC_REFUSALS``: a full workspace, a busy
 *   one, a spent budget, no capacity) is never retried by itself: the page says why, and the
 *   visitor retries once the server's ``Retry-After`` has passed. Any other failure is
 *   retried as everywhere else (``api/queries.shouldRetry``).
 * - When a refused session was replaced by a new one (``session``), everything read from the
 *   old workspace is read again, from the new one.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { shouldRetry } from '../../api/queries';
import { workflowKeys } from '../workflow/api';
import { publicRefusalOf } from './Problem';
import { onSessionReplaced } from './session';

function retry(failures: number, error: unknown): boolean {
  return publicRefusalOf(error) === null && shouldRetry(failures, error);
}

export function PublicSessionScope({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  // Set while rendering, before any page below asks: the pages' queries start in their own
  // effects, which run before this component's. Setting the same defaults again is a no-op.
  client.setQueryDefaults(workflowKeys.all, { retry });
  useEffect(
    () =>
      onSessionReplaced(() => {
        // A read already under way (a change's own refresh) is not sent again.
        void client.invalidateQueries({ queryKey: workflowKeys.all }, { cancelRefetch: false });
      }),
    [client],
  );
  return <>{children}</>;
}
