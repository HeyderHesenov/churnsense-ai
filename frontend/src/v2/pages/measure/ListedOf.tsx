/** Said when a list holds only the latest of more records than it shows. */
import { count } from '../../format';
import { t } from './messages';
import styles from './Page.module.css';

export function ListedOf({ shown, total }: { shown: number; total: number }) {
  if (total <= shown) return null;
  return (
    <p className={styles.small}>
      {t('The latest {0} of {1} are listed here.', count(shown), count(total))}
    </p>
  );
}
