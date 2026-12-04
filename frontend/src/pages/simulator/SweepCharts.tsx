/**
 * The response's sweep drawn: the simulated net at every cut, and what the
 * cut buys in precision and recall. The strip is the band of nets within one
 * offer of the peak (from ``band.floor`` to the peak's net): the cuts whose
 * nets fall in it qualify, and they need not sit side by side, so the strip
 * runs across the chart rather than between two cuts.
 *
 * The pointer layer is a shortcut for the eye and the mouse; the cut slider
 * beside the assumptions is the control, and the tables say what the
 * pictures show.
 */
import { scaleLinear } from 'd3-scale';
import { useState, type MouseEvent } from 'react';
import type { Sweep, SweepPoint } from '../../api/queries';
import { ChartFrame } from '../../components/charts/ChartFrame';
import { Card, CardHeader, SimulatedBadge } from '../../components/ui/Surface';
import { tabledCuts } from '../../lib/cuts';
import { cut, cutKey, decimal, int, moneyShort, signedMoney } from '../../lib/format';
import { cx } from '../../lib/style';
import { precisionText, recallText, t } from './copy';
import { ForAssumptions, STALE_MARK } from './ForAssumptions';
import type { Selection } from './simulator';
import styles from './Simulator.module.css';

const WIDTH = 760;
const LEFT = 60;
const RIGHT = 744;
const NET = { height: 262, top: 14, bottom: 232 };
const RATES = { height: 150, top: 10, bottom: 124 };
const X_TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];

const x = scaleLinear().domain([0, 1]).range([LEFT, RIGHT]);

/** The point nearest a pointer, from where it is across the plot. */
function nearest(points: readonly SweepPoint[], event: MouseEvent<HTMLDivElement>): number {
  const box = event.currentTarget.getBoundingClientRect();
  const at = box.width > 0 ? (event.clientX - box.left) / box.width : 0;
  const threshold = Math.min(1, Math.max(0, at));
  let best = 0;
  points.forEach((point, i) => {
    const gap = Math.abs(point.threshold - threshold);
    if (gap < Math.abs((points[best]?.threshold ?? 0) - threshold)) best = i;
  });
  return best;
}

/** A line through ``points``, broken where ``value`` has nothing to draw. */
function path(
  points: readonly SweepPoint[],
  value: (point: SweepPoint) => number | null,
  y: (v: number) => number,
): string {
  let d = '';
  let drawing = false;
  for (const point of points) {
    const v = value(point);
    if (v === null) {
      drawing = false;
      continue;
    }
    d += `${drawing ? 'L' : 'M'}${x(point.threshold).toFixed(1)} ${y(v).toFixed(1)} `;
    drawing = true;
  }
  return d.trim();
}

interface ChartsProps {
  sweep: Sweep;
  selected: Selection;
  /** The figures are not for the assumptions set (they are named in the results). */
  stale: boolean;
  onPick: (index: number) => void;
}

export function SweepCharts({ sweep, selected, stale, onPick }: ChartsProps) {
  const [hover, setHover] = useState<number | null>(null);
  const points = sweep.points;
  const currency = sweep.assumptions.currency;
  const peak = points.findIndex((p) => cutKey(p.threshold) === cutKey(sweep.peak.threshold));
  const marked = [selected.recommended, peak, selected.index];
  const nets = points.map((p) => p.net_benefit);
  const y = scaleLinear()
    .domain([Math.min(0, ...nets), Math.max(0, ...nets, sweep.peak.net_benefit)])
    .range([NET.bottom, NET.top])
    .nice(4);
  const ticks = y.ticks(4);
  const rate = scaleLinear().domain([0, 1]).range([RATES.bottom, RATES.top]);
  const at = (i: number) => points[i];
  const shown = hover === null ? undefined : at(hover);
  const selectedPoint = at(selected.index);
  const recommendedPoint = at(selected.recommended);
  const peakPoint = at(peak);
  /** Every mark a cut carries in the tables: "recommended, selected". */
  const label = (i: number) =>
    [
      i === selected.recommended && t('recommended'),
      i === peak && t('peak'),
      i === selected.index && t('selected'),
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <Card titleId="sweep-title" className={cx(styles.chartCard, stale && styles.stale)}>
      <CardHeader
        id="sweep-title"
        title={t('Net benefit across every cut')}
        subtitle={t('Where the campaign pays, and how flat the top is.')}
        aside={<SimulatedBadge />}
      />
      <ForAssumptions echo={sweep.assumptions} stale={stale} />
      <ChartFrame
        wide
        label={
          (stale ? `${t(STALE_MARK)} ` : '') +
          t(
            'Simulated net benefit at {0} cuts from 0 to 1 on validation customers. Recommended {1}, peak {2}, selected {3}.',
            points.length,
            recommendedPoint ? cut(recommendedPoint.threshold) : '—',
            peakPoint ? cut(peakPoint.threshold) : '—',
            selectedPoint ? cut(selectedPoint.threshold) : '—',
          )
        }
        table={{
          caption: t('Simulated net benefit by cut'),
          columns: [t('Cut'), t('Flagged'), t('Net benefit'), t('Marked')],
          rows: tabledCuts(sweep.points, marked).map((p) => {
            const i = points.indexOf(p);
            return [
              cut(p.threshold),
              int(p.flagged),
              signedMoney(p.net_benefit, currency),
              label(i),
            ];
          }),
        }}
        overlay={
          <>
            {/* Over the plot (LEFT to RIGHT, NET.top to NET.bottom), placed by the stylesheet. */}
            <div
              aria-hidden="true"
              className={styles.capture}
              onPointerMove={(event) => setHover(nearest(points, event))}
              onPointerDown={(event) => setHover(nearest(points, event))}
              onPointerLeave={() => setHover(null)}
              onClick={(event) => onPick(nearest(points, event))}
            />
            {/*
              The hovered cut's figures, for the eye only (the table and the
              fader say them to assistive technology). It sits in the plot's
              corner away from the pointer, placed by a class, so the page
              sets no style attribute.
            */}
            <div
              aria-hidden="true"
              className={cx(styles.hoverTip, shown && shown.threshold <= 0.5 && styles.hoverTipEnd)}
              data-visible={shown !== undefined}
            >
              {shown && (
                <>
                  <span className={styles.hoverTipTitle}>
                    {cut(shown.threshold)} · {signedMoney(shown.net_benefit, currency)}
                  </span>
                  <span className={styles.hoverTipLine}>
                    {t('flagged {0} · P {1}', shown.flagged, precisionText(shown))}
                  </span>
                  <span className={styles.hoverTipLine}>
                    {t(
                      'churners flagged {0} · R {1}',
                      shown.true_positives,
                      recallText(shown, sweep.churners),
                    )}
                  </span>
                </>
              )}
            </div>
          </>
        }
        legend={
          <>
            <span className={styles.legendItem}>
              <span className={styles.netKey} aria-hidden="true" />
              {t('simulated net benefit')}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.bandKey} aria-hidden="true" />
              {t(
                'nets within one offer of the peak ({0} to {1})',
                signedMoney(sweep.band.floor, currency),
                signedMoney(sweep.peak.net_benefit, currency),
              )}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.selectedKey} aria-hidden="true" />
              {t('selected cut')}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.recKey} aria-hidden="true" />
              {t('recommended')}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.peakKey} aria-hidden="true" />
              {t('peak')}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.servedKey} aria-hidden="true" />
              {t('served model’s cut {0}', cut(sweep.shipped_threshold))}
            </span>
          </>
        }
      >
        <svg viewBox={`0 0 ${WIDTH} ${NET.height}`}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={styles.grid} x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} />
              <text className={styles.tick} x={LEFT - 8} y={y(tick) + 4} textAnchor="end">
                {moneyShort(tick, currency)}
              </text>
            </g>
          ))}
          <rect
            className={styles.band}
            x={LEFT}
            width={RIGHT - LEFT}
            y={y(sweep.peak.net_benefit)}
            height={Math.max(0, y(sweep.band.floor) - y(sweep.peak.net_benefit))}
          />
          <line className={styles.zero} x1={LEFT} x2={RIGHT} y1={y(0)} y2={y(0)} />
          <line
            className={styles.served}
            x1={x(sweep.shipped_threshold)}
            x2={x(sweep.shipped_threshold)}
            y1={NET.top}
            y2={NET.bottom}
          />
          <path className={styles.netLine} d={path(points, (p) => p.net_benefit, y)} />
          {selectedPoint && (
            <line
              className={styles.selectedLine}
              x1={x(selectedPoint.threshold)}
              x2={x(selectedPoint.threshold)}
              y1={NET.top}
              y2={NET.bottom}
            />
          )}
          {peakPoint && (
            <circle
              className={styles.peak}
              cx={x(peakPoint.threshold)}
              cy={y(peakPoint.net_benefit)}
              r={5}
            />
          )}
          {recommendedPoint && (
            <circle
              className={styles.rec}
              cx={x(recommendedPoint.threshold)}
              cy={y(recommendedPoint.net_benefit)}
              r={6}
            />
          )}
          {shown && (
            <line
              className={styles.hoverLine}
              x1={x(shown.threshold)}
              x2={x(shown.threshold)}
              y1={NET.top}
              y2={NET.bottom}
            />
          )}
          {X_TICKS.map((tick) => (
            <text key={tick} className={styles.tick} x={x(tick)} y={252} textAnchor="middle">
              {tick === 0 ? '0' : decimal(tick, 1)}
            </text>
          ))}
        </svg>
      </ChartFrame>

      <h3 className={styles.subTitle}>{t('What the cut buys')}</h3>
      <ChartFrame
        wide
        label={
          (stale ? `${t(STALE_MARK)} ` : '') +
          (selectedPoint
            ? t(
                'Precision and recall at each cut, measured on validation customers; selected {0}.',
                cut(selectedPoint.threshold),
              )
            : t('Precision and recall at each cut, measured on validation customers.'))
        }
        table={{
          caption: t('Precision and recall by cut'),
          columns: [t('Cut'), t('Precision'), t('Recall')],
          rows: tabledCuts(sweep.points, marked).map((p) => [
            cut(p.threshold),
            precisionText(p),
            recallText(p, sweep.churners),
          ]),
        }}
        legend={
          <>
            <span className={styles.legendItem}>
              <span className={styles.precisionKey} aria-hidden="true" />
              {t('precision (none where nothing is flagged)')}
            </span>
            <span className={styles.legendItem}>
              <span className={styles.recallKey} aria-hidden="true" />
              {t('recall')}
            </span>
          </>
        }
      >
        <svg viewBox={`0 0 ${WIDTH} ${RATES.height}`}>
          {[0, 0.5, 1].map((tick) => (
            <g key={tick}>
              <line className={styles.grid} x1={LEFT} x2={RIGHT} y1={rate(tick)} y2={rate(tick)} />
              <text className={styles.tick} x={LEFT - 8} y={rate(tick) + 4} textAnchor="end">
                {tick === 0 ? '0' : decimal(tick, 1)}
              </text>
            </g>
          ))}
          <path
            className={styles.precisionLine}
            d={path(points, (p) => (p.flagged === 0 ? null : p.precision), rate)}
          />
          {sweep.churners > 0 && (
            <path className={styles.recallLine} d={path(points, (p) => p.recall, rate)} />
          )}
          {selectedPoint && (
            <line
              className={styles.selectedLine}
              x1={x(selectedPoint.threshold)}
              x2={x(selectedPoint.threshold)}
              y1={RATES.top}
              y2={RATES.bottom}
            />
          )}
          {X_TICKS.map((tick) => (
            <text key={tick} className={styles.tick} x={x(tick)} y={143} textAnchor="middle">
              {tick === 0 ? '0' : decimal(tick, 1)}
            </text>
          ))}
        </svg>
      </ChartFrame>
    </Card>
  );
}
