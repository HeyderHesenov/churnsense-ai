/** What to break churn down by: rows, columns, the measure shown, and four suggested views. */
import { icons } from '../../components/icons';
import { IconButton } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { Segmented, ToggleChip } from '../../components/ui/Toggle';
import { DIMENSIONS, tLabel } from '../../lib/labels';
import { measureOptions } from './copy';
import { t } from './messages';
import { NONE, SUGGESTED, type Measure, type View } from './patterns';
import styles from './Patterns.module.css';

interface Props {
  view: View;
  measure: Measure;
  onView: (view: View) => void;
  onMeasure: (measure: Measure) => void;
}

export function Controls({ view, measure, onView, onMeasure }: Props) {
  const rowOptions = DIMENSIONS.map(([value, label]) => ({ value, label: tLabel(label) }));
  // A dimension is never crossed with itself: the columns offer every other one.
  const columnOptions = [
    { value: NONE, label: t('None (one attribute)') },
    ...rowOptions.filter((o) => o.value !== view.rows),
  ];
  return (
    <section className={styles.controls} aria-label={t('Breakdown controls')}>
      <div className={styles.pickers}>
        <Select
          label={t('Rows')}
          value={view.rows}
          options={rowOptions}
          onChange={(rows) => onView({ rows, cols: rows === view.cols ? null : view.cols })}
        />
        <IconButton
          label={t('Swap rows and columns')}
          size="md"
          disabled={view.cols === null}
          onClick={() => view.cols !== null && onView({ rows: view.cols, cols: view.rows })}
        >
          <icons.swap size={14} />
        </IconButton>
        <Select
          label={t('Columns')}
          value={view.cols ?? NONE}
          options={columnOptions}
          onChange={(cols) => onView({ rows: view.rows, cols: cols === NONE ? null : cols })}
        />
        <Segmented
          label={t('Show')}
          options={measureOptions()}
          value={measure}
          onChange={onMeasure}
          small
        />
      </div>
      <div role="group" aria-label={t('Suggested views')} className={styles.suggested}>
        {SUGGESTED.map((s) => (
          <ToggleChip
            key={s.label}
            variant="preset"
            pressed={s.rows === view.rows && s.cols === view.cols}
            onToggle={() => onView({ rows: s.rows, cols: s.cols })}
          >
            {t(s.label)}
          </ToggleChip>
        ))}
      </div>
    </section>
  );
}
