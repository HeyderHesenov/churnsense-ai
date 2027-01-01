/** Why the files could not be checked at all, in the page's words, and a way on. */
import { ApiError } from '../../../api/client';
import { Button } from '../../../components/ui/Button';
import { COPY } from '../../profile';
import { ServerReasons } from '../dataHub/Failure';
import styles from './DataFiles.module.css';
import { MAX_MEGABYTES } from './seven';
import { t } from './messages';

/** "the files have more than 150,000 data rows together": the limit, in the server's figure. */
function rowLimit(error: ApiError): number | null {
  for (const problem of error.problems) {
    const limit = /more than ([\d,]+) data rows together/.exec(problem)?.[1];
    if (limit !== undefined) return Number(limit.replaceAll(',', ''));
  }
  return null;
}

export function Failure({
  error,
  onRetry,
  focusTo,
}: {
  error: unknown;
  onRetry: () => void;
  /** Where the reader is put: the button goes with the failure. */
  focusTo: string;
}) {
  const status = error instanceof ApiError ? error.status : 0;
  const rows = error instanceof ApiError ? rowLimit(error) : null;
  const again = status !== 413 && status !== 422;
  return (
    <div role="alert" className={styles.failure}>
      <p>
        {status === 413
          ? t('Together the files are larger than {0} MB. Nothing was checked.', MAX_MEGABYTES)
          : rows !== null
            ? t('Together the files have more than {0} rows. Check a smaller part of them.', rows)
            : status === 422
              ? t('The server could not read these files.')
              : status === 404
                ? t(COPY.unavailable)
                : status === 429 || status === 503
                  ? t(COPY.busy)
                  : t('The files could not be checked. The server may be unreachable.')}
      </p>
      {rows === null && <ServerReasons error={error} />}
      {again && (
        <Button
          onClick={() => {
            onRetry();
            document.getElementById(focusTo)?.focus();
          }}
        >
          {t('Try again')}
        </Button>
      )}
    </div>
  );
}
