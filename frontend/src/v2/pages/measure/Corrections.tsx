/**
 * What was recorded first about an outcome and each correction since, oldest first: when, by
 * whom, from what to what, and why. The first says where it came from: a corrected record
 * counts as written by hand, whatever it was. One made before a reason was asked for says it has none.
 */
import { amount, shortDate } from '../../format';
import type { FactCorrection, RecordedFact } from '../../workflow/api';
import { FACT_STATUS_LABEL, SOURCE_LABEL } from '../../workflow/copy';
import { t } from './messages';
import styles from './Page.module.css';

export function Corrections({
  first,
  corrections,
  people,
}: {
  first: RecordedFact;
  corrections: readonly FactCorrection[];
  people: ReadonlyMap<string, string>;
}) {
  const told = ({ status, ending_mrr: ending }: Pick<RecordedFact, 'status' | 'ending_mrr'>) =>
    ending === null
      ? t(FACT_STATUS_LABEL[status])
      : `${t(FACT_STATUS_LABEL[status])}, ${amount(ending, first.currency)}`;
  // Who wrote it; of what the demo made up, or a file brought in, where it came from.
  const stamp = ({ provenance }: Pick<RecordedFact, 'provenance'>) =>
    `${shortDate(provenance.recorded.at.slice(0, 10))}, ${
      people.get(provenance.recorded.by) ?? t(SOURCE_LABEL[provenance.source_system])
    }`;
  return (
    <ol aria-label={t('First record and corrections')} className={styles.history}>
      <li>
        <span>{stamp(first)}</span>
        <span>
          {t('First record')}: <strong>{told(first)}</strong> (
          {t(SOURCE_LABEL[first.provenance.source_system])})
        </span>
      </li>
      {corrections.map((c, index) => (
        <li key={c.correction_id}>
          <span>{stamp(c)}</span>
          <span>
            {t('Correction')}:{' '}
            <strong>
              {told(corrections[index - 1] ?? first)} → {told(c)}
            </strong>{' '}
            {c.reason ? (
              <>
                {t('Reason')}: <q translate="no">{c.reason}</q>
              </>
            ) : (
              t('No reason was written.')
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
