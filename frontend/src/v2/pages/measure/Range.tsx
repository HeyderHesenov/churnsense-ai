/**
 * An arm's retention as the API gives it: one rate when every outcome is known, and the
 * lowest and highest possible one while some are not. Whether the two arms' ranges meet is
 * the API's answer, from the exact shares: nothing here compares two percentages.
 */
import { localDigits } from '../../../lib/format';
import type { ArmSummary, TrialAnalysis } from '../../workflow/api';
import { t } from './messages';
import styles from './Measure.module.css';

/** How many of the version's accounts are due and have no known outcome, in both arms. */
export const notKnownIn = ({ control, treatment }: TrialAnalysis): number =>
  control.unknown + control.missing + treatment.unknown + treatment.missing;

/** The arm's rate or its range; ``null`` when it has neither. */
export function rateOf(arm: ArmSummary): string | null {
  const { percent } = arm.itt_retention_rate;
  if (percent !== null) return t('{0}%', localDigits(percent));
  const range = arm.retention_range;
  if (!range) return null;
  return t('{0}% to {1}%', localDigits(range.lowest_percent), localDigits(range.highest_percent));
}

/** What the two ranges say about the difference between the arms, and what they do not. */
export function RangesMeet({ analysis }: { analysis: TrialAnalysis }) {
  const meet = analysis.ranges_overlap;
  if (meet === null || meet === undefined) return null;
  const left = notKnownIn(analysis);
  return (
    <p className={styles.say}>
      {meet
        ? t(
            'The two ranges overlap: the {0} {0|account|accounts} without a known outcome could explain the whole difference.',
            left,
          )
        : `${t(
            'The two ranges do not overlap: the {0} {0|account|accounts} without a known outcome cannot explain the whole difference.',
            left,
          )} ${t('Chance still can.')} ${t('No test is run and no arm is called better.')}`}
    </p>
  );
}

/** Under the table: how the ends of a range are counted, and where the demo's outcomes come from. */
export function RangeNotes({ analysis }: { analysis: TrialAnalysis }) {
  const ranged = [analysis.control, analysis.treatment].some((arm) => arm.retention_range);
  return (
    <p className={styles.small}>
      {ranged &&
        `${t('The lowest rate counts every account without a known outcome as left, the highest counts all of them as retained. This is not a confidence interval: it says nothing about chance.')} `}
      {t(
        'The outcomes the demo made up are drawn in the same way for both arms, so any difference between them is chance.',
      )}
    </p>
  );
}
