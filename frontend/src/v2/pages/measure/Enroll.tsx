/**
 * Who may join an experiment and who may not, and joining them; and the demo's own made-up
 * outcomes. The page sends accounts only: the server draws each one's arm.
 */
import { Button } from '../../../components/ui/Button';
import { InfoNote } from '../../../components/ui/InfoNote';
import { shortDate } from '../../format';
import {
  useEnroll,
  useGenerateSynthetic,
  type EligiblePage,
  type TrialVersion,
} from '../../workflow/api';
import { STALE_EVIDENCE } from '../../workflow/copy';
import { useOnce } from '../../workflow/once';
import { WorkflowRefusal } from '../../workflow/parts';
import { t } from './messages';
import styles from './Page.module.css';

const SIZES = [10, 20, 50] as const;

export function Enroll({ version, eligible }: { version: TrialVersion; eligible: EligiblePage }) {
  const d = version.definition;
  const enroll = useEnroll();
  const once = useOnce();
  const none = eligible.rows.length === 0;
  const oldest = eligible.rows.reduce<EligiblePage['rows'][number] | null>(
    (found, row) =>
      found === null || row.snapshot_age_days > found.snapshot_age_days ? row : found,
    null,
  );
  const left = eligible.excluded;
  return (
    <div className={styles.part}>
      <div role="group" aria-label={t('Enroll the next eligible accounts')} className={styles.acts}>
        <span className={styles.text} aria-hidden="true">
          {t('Enroll the next eligible accounts')}
        </span>
        {SIZES.map((size) => (
          <Button
            key={size}
            aria-label={t('Enroll the next {0} accounts', size)}
            aria-disabled={enroll.isPending || none}
            onClick={() => {
              if (none) return;
              once((done) =>
                enroll.mutate(
                  {
                    trialId: d.experiment_id,
                    version: d.version,
                    accounts: eligible.rows.slice(0, size).map((r) => r.account_id),
                  },
                  { onSettled: done },
                ),
              );
            }}
          >
            {size}
          </Button>
        ))}
      </div>
      <p className={styles.small}>
        {t('{0} eligible {0|account|accounts} not yet enrolled.', eligible.total)}{' '}
        {oldest &&
          `${t(
            'Baseline snapshot of {0}: {1} {1|day|days} old on the simulated date (the limit is {2}).',
            shortDate(oldest.snapshot_date),
            oldest.snapshot_age_days,
            eligible.max_evidence_age_days,
          )} `}
        {t(
          'Not offered: {0} not paying, {1} already in this version, {2} in an experiment whose outcome window overlaps, {3} on stale evidence.',
          left.not_paying,
          left.already_in_this_version,
          left.overlapping_assignment,
          left.stale_assessment,
        )}
      </p>
      {left.stale_assessment > 0 && (
        <InfoNote title={t(STALE_EVIDENCE.title)}>
          {t(STALE_EVIDENCE.body, eligible.max_evidence_age_days)}
        </InfoNote>
      )}
      {enroll.isSuccess && (
        <p role="status" className={styles.done}>
          {t(
            '{0} {0|account|accounts} enrolled; the server assigned each arm at random.',
            enroll.data.assignments.length,
          )}
        </p>
      )}
      {enroll.isError && (
        <div role="alert" className={styles.text}>
          <WorkflowRefusal error={enroll.error} change />
        </div>
      )}
    </div>
  );
}

export function Generate({ version }: { version: TrialVersion }) {
  const d = version.definition;
  const generate = useGenerateSynthetic();
  const once = useOnce();
  return (
    <div className={styles.part}>
      <div className={styles.acts}>
        <Button
          aria-disabled={generate.isPending}
          onClick={() =>
            once((done) =>
              generate.mutate(
                { trialId: d.experiment_id, version: d.version },
                { onSettled: done },
              ),
            )
          }
        >
          {t('Generate synthetic outcomes')}
        </Button>
        <span className={styles.small}>
          {t('The demo makes them up. No customer is behind them.')}
        </span>
      </div>
      {generate.isSuccess && (
        <p role="status" className={styles.done}>
          {t(
            '{0} recorded, {1} left missing on purpose, {2} not yet matured, {3} already recorded.',
            generate.data.recorded,
            generate.data.left_missing,
            generate.data.immature,
            generate.data.already_recorded,
          )}
        </p>
      )}
      {generate.isError && (
        <div role="alert" className={styles.text}>
          <WorkflowRefusal error={generate.error} change />
        </div>
      )}
    </div>
  );
}
