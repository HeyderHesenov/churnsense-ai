/**
 * Where a file comes in: a drop zone around the file input (a click, a key or
 * a drop reaches it), the contract it is checked against, and beside them
 * what happens to the file and that the Data Hub and the portfolio demo are
 * two separate tools.
 */
import { icons } from '../../../components/icons';
import { Disclosure } from '../../../components/ui/Disclosure';
import { InfoNote } from '../../../components/ui/InfoNote';
import { PREVIEW_PATH } from '../../api';
import { BOUNDARY, NOT_SAVED } from '../../copy';
import { CANONICAL_FIELDS, FIELD_LABELS, isRequired } from '../../fields';
import styles from '../../V2.module.css';
import own from './DataHub.module.css';
import { t } from './messages';

/** What happens to a file, step by step: the server's own handling, as the API documents it. */
const STEPS = [
  ['Sent to the local server', 'The file goes to {=0}; the browser never reads its contents.'],
  [
    'Personal columns dropped',
    'Columns named like contact data are removed before mapping and never read.',
  ],
  [
    'Mapped and checked',
    'Columns are matched to the contract; every row is checked and every problem listed.',
  ],
  ['Discarded with the response', 'Nothing is imported, stored or added to the portfolio demo.'],
] as const;

export function Upload({ onChoose, busy }: { onChoose: (file: File) => void; busy: boolean }) {
  return (
    <div className={own.uploadGrid}>
      <section aria-label={t('Upload')} className={own.panel}>
        <label className={own.drop} data-busy={busy}>
          <icons.upload size={28} className={own.dropIcon} />
          <span className={own.dropTitle}>{t('Choose a CSV file of account snapshots')}</span>
          <span className={styles.muted}>
            {t(
              'One header row, UTF-8, comma-separated. The local server’s size and row limits apply.',
            )}
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label={t('Choose a CSV file to check')}
            className={own.input}
            disabled={busy}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              // Emptied, so choosing the same file again is a choice too.
              event.target.value = '';
              if (file) onChoose(file);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const [file] = event.dataTransfer.files;
              if (file && !busy) onChoose(file);
            }}
          />
        </label>
        <InfoNote title={t(NOT_SAVED.title)}>{t(NOT_SAVED.body)}</InfoNote>
        <Disclosure
          summary={t('The account contract ({0} {0|field|fields})', CANONICAL_FIELDS.length)}
        >
          <ul aria-label={t('Contract fields')} className={own.fields}>
            {CANONICAL_FIELDS.map((field) => (
              <li key={field}>
                <span className={styles.mono} translate="no">
                  {field}
                </span>{' '}
                <span className={styles.muted}>{t(FIELD_LABELS[field])}</span>
                {isRequired(field) && <span className={own.tag}>{t('required')}</span>}
              </li>
            ))}
          </ul>
        </Disclosure>
      </section>
      <aside aria-label={t('How a check works')} className={styles.stack}>
        <section aria-labelledby="file-steps-title" className={own.panel}>
          <h2 id="file-steps-title" className={own.panelTitle}>
            {t('What happens to the file')}
          </h2>
          <ol className={own.steps}>
            {STEPS.map(([title, detail], i) => (
              <li key={title}>
                <span className={own.stepNumber} aria-hidden="true">
                  {i + 1}
                </span>
                <span className={own.stepText}>
                  <span className={styles.strong}>{t(title)}</span>
                  <span className={styles.muted}>
                    {i === 0
                      ? t.rich(
                          detail,
                          <code className={styles.mono} translate="no">
                            POST /api{PREVIEW_PATH}
                          </code>,
                        )
                      : t(detail)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
        <InfoNote title={t(BOUNDARY.title)}>{t(BOUNDARY.body)}</InfoNote>
      </aside>
    </div>
  );
}
