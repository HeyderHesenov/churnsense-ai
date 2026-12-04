/**
 * Precision against recall across the validation sweep's cuts, both axes
 * 0 to 1. A cut that flags nobody has no precision and is not drawn; the
 * no-skill line is the precision of flagging everyone (the sweep's cut at 0),
 * which is the churn rate. The F1 contours are geometry, not data.
 *
 * Hover reads a cut and a click loads it into the fader beside it, the
 * keyboard control; the table says what the picture shows. A cut is read as
 * flagged, precision, recall and F1: no cell of a validation table is shown.
 */
import { useState, type MouseEvent } from 'react';
import type { Performance } from '../../api/queries';
import { ChartFrame } from '../../components/charts/ChartFrame';
import { ChartTooltip, TipLine } from '../../components/charts/ChartTooltip';
import { Card, CardHeader, Tag } from '../../components/ui/Surface';
import { cut, cutKey, decimal, int } from '../../lib/format';
import { PR_HINT, prLabel } from './copy';
import { t } from './messages';
import { Unavailable } from './Unavailable';
import {
  contour,
  f1Of,
  indexOfLabel,
  nearestCut,
  PR,
  precisionOf,
  prX,
  prY,
  recallOf,
  score,
  sweepPath,
  tabledCuts,
} from './performance';
import styles from './Performance.module.css';
import { useSweepNote } from '../../components/ui/DataSourceNote';

const TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];
const CONTOURS = [0.5, 0.6, 0.7];

interface Props {
  figures: Performance;
  /** The explored point, or -1. */
  index: number;
  onPick: (index: number) => void;
}

function fractions(event: MouseEvent<HTMLDivElement>): [number, number] {
  const box = event.currentTarget.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return [0, 0];
  return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
}

export function PrCurve({ figures, index, onPick }: Props) {
  const sweepNote = useSweepNote();
  const [hover, setHover] = useState<number>(-1);
  const curve = figures.validation;

  const header = (
    <CardHeader
      id="pr-title"
      title={t('Precision against recall')}
      subtitle={t('What each extra churner flagged costs in precision, at every validation cut.')}
      aside={<Tag>{t('VALIDATION')}</Tag>}
    />
  );
  if (!curve) {
    return (
      <Card titleId="pr-title" className={styles.card}>
        {header}
        <Unavailable withheldReason={figures.withheld_reason} sweepNote={sweepNote} />
      </Card>
    );
  }

  const points = curve.points;
  const servedIndex = indexOfLabel(points, cutKey(figures.threshold));
  const served = points[servedIndex];
  const current = points[index];
  const shown = points[hover];
  const everyone = points[0];
  const noSkill =
    everyone && everyone.threshold === 0 && everyone.flagged === curve.customers
      ? everyone.precision
      : null;
  const mark = (i: number) =>
    [i === servedIndex && t('served'), i === index && i !== servedIndex && t('explored')]
      .filter(Boolean)
      .join(', ');
  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const [fx, fy] = fractions(event);
    return nearestCut(points, fx, fy);
  };

  return (
    <Card titleId="pr-title" className={styles.card}>
      {header}
      <ChartFrame
        wide
        label={prLabel(served, current, curve.churners)}
        table={{
          caption: t('Validation precision and recall by cut'),
          columns: [t('Cut'), t('Flagged'), t('Precision'), t('Recall'), 'F1', t('Marked')],
          rows: tabledCuts(points, [servedIndex, index]).map((p) => {
            const i = points.indexOf(p);
            return [
              cut(p.threshold),
              int(p.flagged),
              precisionOf(p.flagged, p.precision),
              recallOf(curve.churners, p.recall),
              f1Of(p.flagged, curve.churners, p.f1),
              mark(i),
            ];
          }),
        }}
        overlay={
          <>
            <div
              aria-hidden="true"
              data-testid="pr-capture"
              className={styles.prCapture}
              onPointerMove={(event) => setHover(pick(event))}
              onPointerDown={(event) => setHover(pick(event))}
              onPointerLeave={() => setHover(-1)}
              onClick={(event) => {
                const i = pick(event);
                if (i >= 0) onPick(i);
              }}
            />
            <ChartTooltip
              visible={shown !== undefined}
              x={shown ? prX(shown.recall) / PR.width : 0}
              y={shown ? prY(shown.precision) / PR.height : 0}
              flip={shown !== undefined && prX(shown.recall) / PR.width > 0.6}
              title={shown ? t('cut {0}', cut(shown.threshold)) : ''}
            >
              {shown && (
                <>
                  <TipLine>
                    {t(
                      'P {0} · R {1} · F1 {2}',
                      precisionOf(shown.flagged, shown.precision),
                      recallOf(curve.churners, shown.recall),
                      f1Of(shown.flagged, curve.churners, shown.f1),
                    )}
                  </TipLine>
                  <TipLine>{t('{0} flagged', shown.flagged)}</TipLine>
                </>
              )}
            </ChartTooltip>
          </>
        }
        legend={
          <>
            <span className={styles.legendItem}>
              <span className={styles.curveKey} aria-hidden="true" />
              {t('validation cuts that flag someone')}
            </span>
            {served && (
              <span className={styles.legendItem}>
                <span className={styles.servedKey} aria-hidden="true" />
                {t('served cut {0}', cut(served.threshold))}
              </span>
            )}
            {current && current !== served && (
              <span className={styles.legendItem}>
                <span className={styles.currentKey} aria-hidden="true" />
                {t('explored cut {0}', cut(current.threshold))}
              </span>
            )}
            {noSkill !== null && (
              <span className={styles.legendItem}>
                <span className={styles.noSkillKey} aria-hidden="true" />
                {t('no skill: the churn rate, {0}', score(noSkill))}
              </span>
            )}
            <span className={styles.legendItem}>
              <span className={styles.contourKey} aria-hidden="true" />
              {t('equal-F1 contours')}
            </span>
          </>
        }
      >
        <svg viewBox={`0 0 ${PR.width} ${PR.height}`}>
          {TICKS.map((tick) => (
            <g key={tick}>
              <line
                className={styles.grid}
                x1={prX(tick)}
                x2={prX(tick)}
                y1={PR.top}
                y2={PR.bottom}
              />
              <line
                className={styles.grid}
                x1={PR.left}
                x2={PR.right}
                y1={prY(tick)}
                y2={prY(tick)}
              />
              <text className={styles.tick} x={prX(tick)} y={PR.bottom + 16} textAnchor="middle">
                {tick === 0 ? '0' : decimal(tick, 1)}
              </text>
              <text className={styles.tick} x={PR.left - 8} y={prY(tick) + 4} textAnchor="end">
                {tick === 0 ? '0' : decimal(tick, 1)}
              </text>
            </g>
          ))}
          <line className={styles.axis} x1={PR.left} x2={PR.right} y1={PR.bottom} y2={PR.bottom} />
          <line className={styles.axis} x1={PR.left} x2={PR.left} y1={PR.top} y2={PR.bottom} />
          {CONTOURS.map((f) => (
            <g key={f}>
              <path className={styles.contour} d={contour(f)} />
              <text
                className={styles.contourLabel}
                x={prX(1) - 4}
                y={prY(f / (2 - f)) - 5}
                textAnchor="end"
              >
                F1 {decimal(f, 1)}
              </text>
            </g>
          ))}
          {noSkill !== null && (
            <line
              className={styles.noSkill}
              x1={PR.left}
              x2={PR.right}
              y1={prY(noSkill)}
              y2={prY(noSkill)}
            />
          )}
          <path className={styles.curve} d={sweepPath(points)} />
          {served && served.flagged > 0 && (
            <circle
              className={styles.servedMark}
              cx={prX(served.recall)}
              cy={prY(served.precision)}
              r={6.5}
            />
          )}
          {current && current.flagged > 0 && (
            <circle
              className={styles.currentMark}
              cx={prX(current.recall)}
              cy={prY(current.precision)}
              r={4.5}
            />
          )}
          {shown && (
            <circle
              className={styles.hoverMark}
              cx={prX(shown.recall)}
              cy={prY(shown.precision)}
              r={4}
            />
          )}
          <text
            className={styles.axisTitle}
            x={(PR.left + PR.right) / 2}
            y={PR.height - 4}
            textAnchor="middle"
          >
            {t('Recall: share of churners flagged')}
          </text>
          <text
            className={styles.axisTitle}
            transform={`translate(12 ${(PR.top + PR.bottom) / 2}) rotate(-90)`}
            textAnchor="middle"
          >
            {t('Precision: flagged who churned')}
          </text>
        </svg>
      </ChartFrame>
      <p className={styles.note}>{t(PR_HINT)}</p>
    </Card>
  );
}
