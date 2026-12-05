/** How the cached attributions were measured, in the served figures. */
import type { GlobalExplanation } from '../../api/queries';
import { StatTile } from '../../components/ui/Surface';
import { int, pct } from '../../lib/format';
import { additivity, backgroundNote, explainedSub, METHOD_NOTES } from './copy';
import { t } from './messages';
import styles from './Explain.module.css';

export function MethodStrip({ global }: { global: GlobalExplanation }) {
  return (
    <section aria-label={t('Method')} className={styles.method}>
      <StatTile
        compact
        label={t('Base value')}
        value={pct(global.base_value)}
        sub={t(METHOD_NOTES.base)}
      />
      <StatTile
        compact
        label={t('Explained customers')}
        value={int(global.n_explained)}
        sub={explainedSub(global)}
      />
      <StatTile
        compact
        label={t('Background')}
        value={int(global.n_background)}
        sub={backgroundNote(global)}
      />
      <StatTile
        compact
        label={t('Orderings per customer')}
        value={int(global.permutations)}
        sub={t(METHOD_NOTES.orderings)}
      />
      <StatTile
        compact
        label={t('Additivity')}
        value={additivity(global.max_additivity_gap)}
        sub={t(METHOD_NOTES.additivity)}
      />
    </section>
  );
}
