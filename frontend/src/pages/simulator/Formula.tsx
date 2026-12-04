/**
 * The formula block: how the API works the money out, as its documentation
 * states it. Shown in the Advanced controls and on the Method tab.
 */
import { t } from './messages';
import styles from './Simulator.module.css';

/** How the API works the money out, as its documentation states it. */
export function Formula() {
  return (
    <div className={styles.formula}>
      <p className={styles.formulaTitle}>{t('How the API works the money out')}</p>
      <p>
        <span>{t('value')}</span> {t('= monthly charges × horizon × margin')}
      </p>
      <p>
        <span>{t('retained')}</span> {t('= Σ flagged churners × value × success')}
      </p>
      <p>
        <span>{t('cost')}</span> {t('= flagged × offer')}
      </p>
      <p className={styles.formulaNet}>
        <span>{t('net')}</span> {t('= retained − cost')}
      </p>
    </div>
  );
}
