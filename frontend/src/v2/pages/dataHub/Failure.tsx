/**
 * Why a check could not finish, in the page's own words: a refused file, a
 * file too large, the preview switched off, a busy or unreachable server.
 * The one server text shown is a 422's list of reasons, which names the
 * reader's own columns: it has no codes, so it is shown as the server wrote
 * it, marked as English, under the page's own sentence.
 */
import { ApiError } from '../../../api/client';
import { Button } from '../../../components/ui/Button';
import { language } from '../../../i18n/lang';
import styles from '../../V2.module.css';
import own from './DataHub.module.css';
import { t } from './messages';

type Kind = 'refused' | 'too_large' | 'switched_off' | 'busy' | 'unreachable';

function kindOf(error: unknown): Kind {
  if (!(error instanceof ApiError)) return 'unreachable';
  if (error.status === 422) return 'refused';
  if (error.status === 413) return 'too_large';
  if (error.status === 404) return 'switched_off';
  if (error.status === 429 || error.status === 503) return 'busy';
  return 'unreachable';
}

const LABEL: Record<Kind, string> = {
  refused: '422 · file refused',
  too_large: '413 · too large',
  switched_off: '404 · preview switch off',
  busy: '429 / 503 · busy',
  unreachable: 'Unreachable',
};

/** A 422's reasons, as the server wrote them; nothing for any other failure. */
export function ServerReasons({ error }: { error: unknown }) {
  if (!(error instanceof ApiError) || error.status !== 422 || error.problems.length === 0) {
    return null;
  }
  const lang = language() === 'en' ? undefined : 'en';
  return (
    <>
      <ul aria-label={t('Reasons, as the server wrote them')} className={styles.list}>
        {error.problems.map((problem, i) => (
          <li key={`${String(i)}-${problem}`} lang={lang} translate="no">
            {problem}
          </li>
        ))}
      </ul>
      {error.problemsOmitted > 0 && (
        <p className={styles.muted}>{t('…and {0} more.', error.problemsOmitted)}</p>
      )}
    </>
  );
}

/** The first check of a file failed: why, and a way on. */
export function FirstFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const kind = kindOf(error);
  return (
    <div role="alert" className={own.refused} data-kind={kind}>
      <span className={own.stateLabel}>{t(LABEL[kind])}</span>
      {kind === 'refused' && (
        <>
          <p className={styles.strong}>{t('The server could not read this file.')}</p>
          <ServerReasons error={error} />
          <p className={styles.muted}>{t('Fix the file and choose it again.')}</p>
        </>
      )}
      {kind === 'too_large' && (
        <>
          <p className={styles.strong}>{t('The file is larger than the local server accepts.')}</p>
          <p className={styles.muted}>{t('Split it, or check a smaller sample first.')}</p>
        </>
      )}
      {kind === 'switched_off' && (
        <>
          <p className={styles.strong}>
            {t('The local server does not have the Data Hub preview on.')}
          </p>
          <p className={styles.muted}>
            {t.rich(
              'Start the API with {=0} in a local deployment, then try again.',
              <code className={styles.mono} translate="no">
                CHURNSENSE_V2_DATA_HUB_PREVIEW=1
              </code>,
            )}
          </p>
        </>
      )}
      {(kind === 'busy' || kind === 'unreachable') && (
        <>
          <p className={styles.strong}>{t('Something went wrong')}</p>
          <p className={styles.muted}>
            {kind === 'busy'
              ? t('The local server is busy with other checks. Try again in a moment.')
              : t('The file could not be checked. The local server may be unreachable.')}
          </p>
          <div>
            <Button size="sm" onClick={onRetry}>
              {t('Try again')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** A check with the reader's mapping failed; the last result stays below it. */
export function MappingFailure({ error }: { error: unknown }) {
  const kind = kindOf(error);
  return (
    <div role="alert" className={own.refused} data-kind={kind}>
      <span className={own.stateLabel}>{t(LABEL[kind])}</span>
      {kind === 'refused' ? (
        <>
          <p className={styles.strong}>{t('The server refused this mapping.')}</p>
          <ServerReasons error={error} />
        </>
      ) : (
        <p className={styles.strong}>
          {kind === 'too_large'
            ? t('The file is larger than the local server accepts.')
            : kind === 'switched_off'
              ? t('The local server does not have the Data Hub preview on.')
              : kind === 'busy'
                ? t('The local server is busy with other checks. Try again in a moment.')
                : t('The file could not be checked. The local server may be unreachable.')}
        </p>
      )}
    </div>
  );
}
