/**
 * Before an experiment is declared: how small a difference a design like this can show. The
 * API works it out, from the accounts its own rules would enroll and the last window of the
 * same length; without such a window there is no sentence.
 */
import { localDigits } from '../../../lib/format';
import { Skeleton } from '../../../components/ui/States';
import { shortDate } from '../../format';
import { useSmallestDifference } from '../../workflow/api';
import { t } from './messages';
import styles from './Measure.module.css';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function SmallestDifference({
  start,
  days,
  control,
}: {
  start: string;
  days: string;
  control: string;
}) {
  const length = /^\d{1,3}$/.test(days.trim()) ? Number(days) : 0;
  const complete = ISO_DATE.test(start) && length >= 7 && length <= 366;
  const found = useSmallestDifference(
    complete
      ? { enrollment_start: start, outcome_window_days: length, control_percent: Number(control) }
      : null,
  );
  if (!complete) return null;
  if (found.isPending) {
    return (
      <div className={styles.plan}>
        <Skeleton label={t('Working out what this design can show…')} rows={1} rowHeight={42} />
      </div>
    );
  }
  const answer = found.data;
  // An answer that could not be read says nothing: the form declares without it.
  if (!answer?.expected || answer.expected.churned === 0 || answer.accounts === 0) return null;
  const { expected, query, smallest_points: points } = answer;
  return (
    <p
      className={`${styles.say} ${styles.plan}`}
      aria-live="polite"
      aria-busy={found.isPlaceholderData}
    >
      <strong>
        {points === null
          ? t('Even if nobody in the treatment arm left, the difference would probably not show.')
          : t('A difference under about {0} points will probably not show.', localDigits(points))}
      </strong>{' '}
      {t(
        'In the last window of the same length, {0} of customers left.',
        t('{0}%', localDigits(expected.percent)),
      )}{' '}
      {t(
        'That window is {0} to {1}: {2} left of {3} with a known outcome.',
        shortDate(expected.window_start),
        shortDate(expected.window_end),
        expected.churned,
        expected.observed,
      )}{' '}
      {t(
        'This counts every account that can be enrolled on {0}, {1} in all, at {2}% power and a {3}% level.',
        shortDate(query.enrollment_start),
        answer.accounts,
        answer.power_percent,
        answer.level_percent,
      )}
      {points !== null && ` ${t('With fewer accounts only a bigger difference can show.')}`}
    </p>
  );
}
