import type { LevelKey } from './state';
import styles from './Accounts.module.css';

/** The mark of a level: filled, a ring, grey. The level's name always stands beside it. */
export function Dot({ level }: { level: LevelKey }) {
  return <i className={styles.dot} data-level={level} aria-hidden="true" />;
}
