/**
 * The paying accounts as dots, one for each or for several (``perDot``), their levels side by
 * side. One image for a screen reader, which hears the three counts; the same counts stand under
 * it as links.
 */
import styles from './Portfolio.module.css';
import { COLUMNS, dots, dotsOf, perDot, rowsFor, STEP, type LevelCounts } from './figures';
import { t } from './messages';

interface DotsProps {
  counts: LevelCounts;
  /** Every paying account, of all currencies: a chosen currency keeps the rows it gives. */
  of: number;
}

export function Dots({ counts, of }: DotsProps) {
  const per = perDot(of);
  const rows = rowsFor(Math.ceil(of / per));
  const drawn = dots(dotsOf(counts, per), rows);
  return (
    <svg
      role="img"
      aria-label={t(
        'Attention {0}, Watch {1}, No signals {2}',
        counts.attention,
        counts.watch,
        counts.no_signals,
      )}
      className={styles.dots}
      viewBox={`0 0 ${String(COLUMNS * STEP)} ${String(rows * STEP)}`}
    >
      <path d={drawn.no_signals} data-level="no_signals" />
      <path d={drawn.watch} data-level="watch" />
      {/* The ground inside each ring. */}
      <path d={drawn.watch} data-level="hole" />
      <path d={drawn.attention} data-level="attention" />
    </svg>
  );
}
