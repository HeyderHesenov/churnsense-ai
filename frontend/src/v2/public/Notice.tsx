/**
 * V2.5, release 1: what a page says of the demo's workspace (``workspace``). One that is gone
 * is told in place of what stood in it, with the way to a new one; one that could not be
 * opened for a change is told at the top of a page that is still read; and until there is one,
 * a quiet line says when it opens.
 */
import { useEffect, useId, useSyncExternalStore, type ReactNode } from 'react';
import type { ApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { MAIN_ID } from '../../components/shell/Shell';
import { cx } from '../../lib/style';
import { t } from '../messages';
import type { WorkflowStatus } from '../workflow/api';
import v2 from '../V2.module.css';
import { PROBLEM, SESSION_COPY } from './copy';
import styles from './Notice.module.css';
import {
  NewSessionButton,
  publicRefusalOf,
  PublicRefusalText,
  useCooldown,
  useNewSession,
  Wait,
} from './Problem';
import { isSessionError } from './session';
import { onOpeningRefusal, openingRefusal, tellRefusal } from './workspace';

function useOpeningRefusal(): unknown {
  return useSyncExternalStore(onOpeningRefusal, openingRefusal);
}

function Told({ error, children }: { error: unknown; children?: ReactNode }) {
  const title = useId();
  const code = publicRefusalOf(error);
  if (code === null) return null;
  return (
    <div role="alert" aria-labelledby={title} className={styles.notice} data-refusal={code}>
      <h2 id={title}>{t(PROBLEM[code].title)}</h2>
      <p>{t(PROBLEM[code].body)}</p>
      {children}
    </div>
  );
}

/** The workspace is gone. Nothing is left in it to lose, so the button asks nothing first. */
function Ended({ error }: { error: ApiError }) {
  const renew = useNewSession();
  // Kept beside the session, so it stays when the page reads again and draws this anew.
  const refused = publicRefusalOf(useOpeningRefusal());
  return (
    <Told error={error}>
      <div className={styles.on}>
        {renew.isPending ? (
          <span role="status" className={v2.muted}>
            {t(SESSION_COPY.starting)}
          </span>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              // The button goes with the notice; focus waits where the new page will stand.
              document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
              renew.mutate();
            }}
          >
            {t(SESSION_COPY.newSession)}
          </Button>
        )}
      </div>
      {!renew.isPending && (refused ?? renew.isError) && (
        <p>
          {refused
            ? `${t(PROBLEM[refused].title)} ${t(PROBLEM[refused].body)}`
            : t(SESSION_COPY.failed)}
        </p>
      )}
    </Told>
  );
}

/** A workflow read refused for its session: ``Problem.SessionProblem`` in this release. */
export function WorkspaceProblem({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const left = useCooldown(error);
  if (isSessionError(error)) return <Ended error={error} />;
  return (
    <Told error={error}>
      <div className={styles.on}>
        {publicRefusalOf(error) === 'workspace_full' ? (
          <NewSessionButton />
        ) : (
          <>
            <Button variant="primary" disabled={left > 0} onClick={onRetry}>
              {t(SESSION_COPY.tryAgain)}
            </Button>
            <Wait left={left} />
          </>
        )}
      </div>
    </Told>
  );
}

/**
 * At the top of a page, above what can still be read: no workspace could be opened, so the
 * change just asked for was not made. It goes with the next change, or with the page.
 */
export function OpeningNotice() {
  const error = useOpeningRefusal();
  const left = useCooldown(error);
  useEffect(() => () => tellRefusal(null), []);
  if (error === null) return null;
  return (
    <Told error={error}>
      <Wait left={left} />
    </Told>
  );
}

/** A refused change, where it was asked for: what the notice above says is not said twice. */
export function RefusalText({ error }: { error: ApiError }) {
  if (useOpeningRefusal() === error) return <>{t(SESSION_COPY.toldAbove)}</>;
  return <PublicRefusalText error={error} />;
}

/**
 * The way to a new workspace, once there is one of the visitor's own; until then the place it
 * will take, with ``line`` in it. Nothing around it moves when the workspace opens.
 */
export function WorkspaceSlot({
  status,
  line,
}: {
  status: WorkflowStatus;
  line?: string | undefined;
}) {
  const own = status.mode === 'public_demo' && status.workspace === 'own';
  return (
    <span className={styles.slot}>
      {line && <span className={cx(styles.line, own && styles.away)}>{line}</span>}
      <span className={cx(styles.start, !own && styles.away)}>
        <NewSessionButton variant="quiet" size="md" />
      </span>
    </span>
  );
}

export const firstPlan = () => t(SESSION_COPY.firstPlan);
