/**
 * The public demo's session refusals, told in the page's own words (``copy``): what
 * happened, what was not saved, and the one way on - a retry the visitor makes, once the
 * server's ``Retry-After`` has passed, or, for a full workspace, a new session the visitor
 * starts. Nothing here retries by itself, and nothing starts a new session unasked.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { ApiError } from '../../api/client';
import { releaseOpen } from '../../app/releases';
import { MAIN_ID } from '../../components/shell/Shell';
import { Button } from '../../components/ui/Button';
import styles from '../V2.module.css';
import { t } from '../messages';
import { workflowKeys } from '../workflow/api';
import f from '../workflow/Workflow.module.css';
import { PROBLEM, PUBLIC_REFUSALS, SESSION_COPY, type PublicRefusal } from './copy';
import { startNewSession } from './session';
import { startOver } from './workspace';

/** The public refusal ``error`` is - its code at its own status - or ``null``. */
export function publicRefusalOf(error: unknown): PublicRefusal | null {
  if (!(error instanceof ApiError) || !Object.hasOwn(PUBLIC_REFUSALS, error.code)) return null;
  const code = error.code as PublicRefusal;
  return PUBLIC_REFUSALS[code] === error.status ? code : null;
}

/** The seconds left of a server's ``Retry-After``, counting down to 0; 0 without one. */
export function useCooldown(error: unknown): number {
  const seconds = error instanceof ApiError ? (error.retryAfter ?? 0) : 0;
  const [left, setLeft] = useState({ error, left: seconds });
  // A new error starts its own count.
  const current = left.error === error ? left.left : seconds;
  if (left.error !== error) setLeft({ error, left: seconds });
  useEffect(() => {
    if (current <= 0) return undefined;
    const timer = setTimeout(() => setLeft({ error, left: current - 1 }), 1000);
    return () => clearTimeout(timer);
  }, [current, error]);
  return current;
}

/**
 * End the visitor's session and start a new one; then every workflow read is dropped and
 * read again from the new workspace. Only from a button the visitor presses. With V2.5
 * release 1 none is started: what is read again is the shared copy (``startOver``).
 */
export function useNewSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await client.cancelQueries({ queryKey: workflowKeys.all });
      await (releaseOpen(1) ? startOver() : startNewSession());
    },
    // The workspace first, then what its page still lacks. All of them at once would be sent
    // twice: a page shows nothing until the workspace is there, so its reads are cancelled and
    // asked anew, and the server, still busy with the first ones, refuses some of the second.
    onSuccess: async () => {
      const { all, status } = workflowKeys;
      for (const query of client.getQueryCache().findAll({ queryKey: all })) query.reset();
      await client.refetchQueries({ queryKey: status });
      await client.refetchQueries(
        { queryKey: all, type: 'active', predicate: (query) => query.state.status === 'pending' },
        { cancelRefetch: false },
      );
    },
    // The workspace may be gone although no answer came: the page reads what there is.
    ...(releaseOpen(1) && {
      onError: () => client.invalidateQueries({ queryKey: workflowKeys.all }),
    }),
  });
}

/** The visitor's way to a new demo session: a button, then a confirmation, never a reset unasked. */
export function NewSessionButton({
  size = 'sm',
  variant = 'secondary',
}: {
  size?: 'sm' | 'md';
  variant?: 'secondary' | 'quiet';
}) {
  const renew = useNewSession();
  const [asking, setAsking] = useState(false);
  const question = useId();
  if (renew.isPending) {
    return (
      <span role="status" className={styles.muted}>
        {t(SESSION_COPY.starting)}
      </span>
    );
  }
  if (!asking) {
    return (
      <span className={styles.row}>
        <Button size={size} variant={variant} onClick={() => setAsking(true)}>
          {t(SESSION_COPY.newSession)}
        </Button>
        {renew.isError && (
          <span role="alert" className={styles.muted}>
            {t(SESSION_COPY.failed)}
          </span>
        )}
      </span>
    );
  }
  return (
    <span role="group" aria-labelledby={question} className={styles.row}>
      <span id={question} className={styles.muted}>
        {t(SESSION_COPY.confirm)}
      </span>
      <Button
        size={size}
        variant="primary"
        onClick={() => {
          setAsking(false);
          // The button goes with the workspace; focus waits where the page will stand.
          if (releaseOpen(1)) document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
          renew.mutate();
        }}
      >
        {t(SESSION_COPY.confirmYes)}
      </Button>
      <Button size={size} variant="secondary" onClick={() => setAsking(false)}>
        {t(SESSION_COPY.confirmNo)}
      </Button>
    </span>
  );
}

/** How long to wait, while the server's ``Retry-After`` lasts. */
export function Wait({ left }: { left: number }) {
  if (left <= 0) return null;
  return <span className={styles.muted}>{t(SESSION_COPY.wait, left)}</span>;
}

/**
 * A workflow read refused by the public session layer: what happened, and the visitor's
 * way on. ``onRetry`` asks again (after ``Retry-After``); a full workspace offers a new
 * session instead.
 */
export function SessionProblem({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const code = publicRefusalOf(error);
  const left = useCooldown(error);
  const title = useId();
  if (code === null) return null;
  const { title: head, body } = PROBLEM[code];
  return (
    <div role="alert" aria-labelledby={title} className={f.expired} data-refusal={code}>
      <p>
        <strong id={title}>{t(head)}</strong> {t(body)}
      </p>
      <p className={styles.row}>
        {code === 'workspace_full' ? (
          <NewSessionButton />
        ) : (
          <>
            <Button size="sm" variant="secondary" disabled={left > 0} onClick={onRetry}>
              {t(SESSION_COPY.tryAgain)}
            </Button>
            <Wait left={left} />
          </>
        )}
      </p>
    </div>
  );
}

/**
 * A change refused by the public session layer, inline where the change was asked for:
 * the same words, and for a full workspace the way to a new session. The visitor retries
 * a change by asking for it again.
 */
export function PublicRefusalText({ error }: { error: ApiError }) {
  const code = publicRefusalOf(error);
  const left = useCooldown(error);
  if (code === null) return null;
  const { title, body } = PROBLEM[code];
  return (
    <span className={f.refusal} data-refusal={code}>
      <span>
        <strong>{t(title)}</strong> {t(body)}
      </span>
      <Wait left={left} />
      {code === 'workspace_full' && <NewSessionButton />}
    </span>
  );
}
