/**
 * What happened to the demo's workspace, above a page that is read without it (V2.5,
 * release 1): it ended, it cannot be read, or none could be opened for the call just planned.
 * The page below stays where it is and as it is.
 */
import { ApiError } from '../../../api/client';
import { PUBLIC_PARTS } from '../../public/parts';
import { ExpiredWorkspace, WorkflowRefusal } from '../parts';
import f from '../Workflow.module.css';
import type { Planning } from './offer';

export function WorkspaceNotices({
  planning: { status, error, retry },
}: {
  planning: Pick<Planning, 'status' | 'error' | 'retry'>;
}) {
  const refused =
    PUBLIC_PARTS && error instanceof ApiError && PUBLIC_PARTS.publicRefusalOf(error) ? error : null;
  return (
    <>
      {PUBLIC_PARTS && refused && <PUBLIC_PARTS.SessionProblem error={refused} onRetry={retry} />}
      {!refused && PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
      {error instanceof ApiError && error.code === 'other_accounts' && (
        <div role="alert" className={f.expired}>
          <WorkflowRefusal error={error} />
        </div>
      )}
      {status && <ExpiredWorkspace status={status} />}
    </>
  );
}
