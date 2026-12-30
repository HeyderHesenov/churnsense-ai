/** Which day the figures below are of, and in the same line that newer ones are on their way. */
import { shortDate } from '../../format';
import { t } from './messages';
import styles from './Page.module.css';

export function AsOf({ day, waiting }: { day: string; waiting: boolean }) {
  return (
    <p className={styles.asOf}>
      {t('As of {0}', shortDate(day))} <span role="status">{waiting && t('Loading…')}</span>
    </p>
  );
}
