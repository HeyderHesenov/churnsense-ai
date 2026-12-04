/**
 * Where each figure comes from: the three partitions and what each decided,
 * whether a test evaluation is recorded, and the artifact the figures
 * describe. A reason the server gives is shown as it gives it, with its
 * backticked commands set as code.
 */
import type { ModelInfo, Performance } from '../../api/queries';
import { Card, CardHeader, Tag } from '../../components/ui/Surface';
import { evaluatedOn, ROLES, shortSha } from './copy';
import { t } from './messages';
import { Coded, Withheld } from './Unavailable';
import styles from './Performance.module.css';

interface Props {
  model: ModelInfo;
  figures: Performance;
}

export function Provenance({ model, figures }: Props) {
  const test = figures.test;
  const verified = model.provenance?.verified;
  const sha = figures.model_sha256 ?? model.model_sha256 ?? null;
  return (
    <Card titleId="evidence-title" variant="dense">
      <CardHeader id="evidence-title" title={t('Where each figure comes from')} />
      <dl className={styles.evidence}>
        <div className={styles.partition}>
          <dt>
            <Tag>{t('TRAIN · CV')}</Tag>
          </dt>
          <dd>
            <span className={styles.partitionSize}>{t('{0} customers', model.n_train)}</span>
            <span className={styles.partitionRole}>{t(ROLES.train)}</span>
          </dd>
        </div>
        <div className={styles.partition}>
          <dt>
            <Tag>{t('VALIDATION')}</Tag>
          </dt>
          <dd>
            <span className={styles.partitionSize}>{t('{0} customers', model.n_validation)}</span>
            <span className={styles.partitionRole}>{t(ROLES.validation)}</span>
          </dd>
        </div>
        <div className={styles.partition}>
          <dt>
            <Tag>{t('TEST')}</Tag>
          </dt>
          <dd>
            {test ? (
              <>
                <span className={styles.partitionSize}>
                  {t('Recorded {=0}', evaluatedOn(test.evaluated_at))}
                </span>
                <span className={styles.partitionRole}>{t(ROLES.recorded)}</span>
              </>
            ) : (
              <>
                <span className={styles.partitionSize}>{t('Not shown')}</span>
                <span className={styles.partitionRole}>
                  {figures.test_reason && <Coded text={figures.test_reason} />}
                </span>
              </>
            )}
          </dd>
        </div>
        <div className={styles.partition}>
          <dt>
            <Tag>{t('ARTIFACT')}</Tag>
          </dt>
          <dd>
            <span className={styles.mono}>{sha ? shortSha(sha) : t('unknown')}</span>
            <span className={styles.partitionRole}>
              {t(
                verified === undefined
                  ? 'Data provenance not served.'
                  : verified
                    ? 'The data and the split match the ones it was trained on.'
                    : 'The data or the split differ from the ones it was trained on.',
              )}
            </span>
          </dd>
        </div>
      </dl>
      {figures.withheld_reason && (
        <p role="note" className={styles.withheld}>
          <Withheld reason={figures.withheld_reason} />
        </p>
      )}
    </Card>
  );
}
