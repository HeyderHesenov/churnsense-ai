/**
 * Method: how the figures are made, in the API's and the model card's own
 * terms. The formula as the API documents it, who is measured (the
 * response's counts), how the served cut was set (``/model-info``'s
 * ``threshold_source``), the bounds and defaults it serves, what the
 * simulation leaves out (in the response's own counts at the cut on screen),
 * and the two readings of the recommendation.
 */
import type { ModelInfo, Sweep, SweepPoint } from '../../api/queries';
import { Card, CardHeader, Tag } from '../../components/ui/Surface';
import { language } from '../../i18n/lang';
import { cut, months } from '../../lib/format';
import { cx } from '../../lib/style';
import { fieldLabel, FORMULA_NOTE, fieldValue, provenance, rangeText, t } from './copy';
import { ForAssumptions } from './ForAssumptions';
import { Formula } from './Formula';
import { FIELDS, type Bounds, type Echo } from './simulator';
import styles from './Simulator.module.css';

interface MethodProps {
  model: ModelInfo;
  bounds: Bounds;
  defaults: Echo;
  /** The response on screen, when there is one. */
  sweep: Sweep | undefined;
  /** The point at the cut on screen, when one can be drawn. */
  point?: SweepPoint | undefined;
  /** The response's figures are not for the assumptions set. */
  stale?: boolean;
}

export function HowMade({ model, bounds, defaults, sweep, point, stale = false }: MethodProps) {
  const currency = defaults.currency;
  return (
    <div className={styles.methodGrid}>
      <Card titleId="made-title" className={styles.panel}>
        <CardHeader
          id="made-title"
          title={t('How the net benefit is built')}
          subtitle={t(FORMULA_NOTE)}
          aside={<Tag tone="sim">{t('ASSUMED')}</Tag>}
        />
        <Formula />
        {sweep && <p className={styles.methodText}>{provenance(sweep)}</p>}
      </Card>
      <Card titleId="served-cut-title" className={styles.panel}>
        <CardHeader id="served-cut-title" title={t('The served cut-off')} />
        <p className={styles.methodCut}>{cut(model.threshold)}</p>
        {/* The API's own sentence: shown as it wrote it, marked as English. */}
        <p className={styles.methodText} lang={language() === 'en' ? undefined : 'en'}>
          <Coded text={model.threshold_source} />
        </p>
      </Card>
      {sweep && point && <LeftOut sweep={sweep} point={point} stale={stale} />}
      <Card titleId="bounds-title" className={cx(styles.panel, styles.methodWide)}>
        <CardHeader
          id="bounds-title"
          title={t('What the API accepts')}
          subtitle={t(
            'The bounds and defaults the served configuration names; a value outside them is refused before it is sent.',
          )}
        />
        {/* A table that scrolls sideways must take the keyboard's focus, or its hidden
            columns are out of reach (axe scrollable-region-focusable): nothing inside is focusable. */}
        {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex */}
        <div role="region" aria-label={t('Bounds table')} tabIndex={0} className={styles.tableWrap}>
          <table className={styles.boundsTable}>
            <caption className="sr">{t('Assumption bounds and defaults')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('Assumption')}</th>
                <th scope="col">{t('Accepted')}</th>
                <th scope="col">{t('Default')}</th>
              </tr>
            </thead>
            <tbody>
              {FIELDS.map((spec) => (
                <tr key={spec.key}>
                  <th scope="row">{fieldLabel(spec.key)}</th>
                  <td>{rangeText(spec, bounds[spec.assumption], currency)}</td>
                  <td>{fieldValue(spec, defaults[spec.assumption], currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** The API's sentence as it wrote it, its `backticked` names set as code. */
function Coded({ text }: { text: string }) {
  return (
    <>{text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part))}</>
  );
}

/** The simulation's simplifications, each with the response's own count where it has one. */
function LeftOut({ sweep, point, stale }: { sweep: Sweep; point: SweepPoint; stale: boolean }) {
  const items = [
    {
      title: t('One success rate for everyone.'),
      text: t(
        'The model ranks who is likely to leave, not who an offer would persuade. A customer certain to leave may be the hardest to keep.',
      ),
    },
    {
      title: t('Offers to stayers are pure cost.'),
      text:
        point.flagged === 0
          ? t('Nobody is flagged at this cut, so no offer is sent.')
          : t(
              '{0} of the {1} offers go to customers who would have stayed anyway; they pay the full offer price and add nothing.',
              point.false_positives,
              point.flagged,
            ),
    },
    {
      title: t('A kept customer stays the whole horizon.'),
      text: t(
        'No discounting, no price change and no second churn inside {0}.',
        months(sweep.assumptions.expected_horizon_months),
      ),
    },
    {
      title: t('Counts come from the validation partition.'),
      text: t('{0} customers the model did not train on, not the whole book.', sweep.customers),
    },
  ];
  return (
    <Card
      titleId="left-out-title"
      className={cx(styles.panel, styles.methodWide, stale && styles.stale)}
    >
      <CardHeader
        id="left-out-title"
        title={t('What the simulation leaves out')}
        subtitle={t('At {0}, the cut on screen.', cut(point.threshold))}
      />
      <ForAssumptions echo={sweep.assumptions} stale={stale} />
      <ul className={styles.leftOut}>
        {items.map((item) => (
          <li key={item.title}>
            <b>{item.title}</b> {item.text}
          </li>
        ))}
      </ul>
    </Card>
  );
}
