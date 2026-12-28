/**
 * "Read more": a summary that opens to show the detail under it. The browser's
 * own ``<details>``, so it opens from the keyboard (Enter or Space), a press
 * or a tap, says whether it is open to a screen reader, and works before any
 * script has run. The page does not own its state: it is the reader's.
 */
import type { ReactNode } from 'react';
import { cx } from '../../lib/style';
import { icons } from '../icons';
import styles from './Disclosure.module.css';

interface DisclosureProps {
  /** What opening it shows, e.g. "Required columns (18)". */
  summary: ReactNode;
  children: ReactNode;
  /** Open when first shown. */
  defaultOpen?: boolean;
  /** A row of a list, as wide as its panel, with a chevron at its end instead of the sign. */
  row?: boolean;
  className?: string | undefined;
}

export function Disclosure({
  summary,
  children,
  defaultOpen = false,
  row = false,
  className,
}: DisclosureProps) {
  return (
    <details
      className={cx(row ? styles.row : styles.disclosure, className)}
      open={defaultOpen || undefined}
    >
      <summary className={row ? styles.rowSummary : styles.summary}>
        {!row && <span className={styles.marker} aria-hidden="true" />}
        {summary}
        {row && <icons.chevronDown size={16} className={styles.chevron} />}
      </summary>
      <div className={row ? styles.rowBody : styles.body}>{children}</div>
    </details>
  );
}
