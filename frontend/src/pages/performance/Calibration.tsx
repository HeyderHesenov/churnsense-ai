/**
 * Does a probability mean what it says? The served model's validation
 * customers in tenths of probability, each bin's observed churn against its
 * mean stated probability, beside the diagonal where the two are equal. A bin
 * of fewer than 20 customers has no observed rate and is not drawn; a drawn
 * bin's dot is as large as its customers make it (drawing only). The ECE is
 * the served figure, in the header. Beside it, training's record: the
 * uncalibrated candidate and the served model at a cut of 0.50, and why
 * calibration was kept (or not).
 */
import type { Performance } from '../../api/queries';
import { ChartFrame } from '../../components/charts/ChartFrame';
import { Card, CardHeader, Tag } from '../../components/ui/Surface';
import { decimal, int } from '../../lib/format';
import {
  AT_HALF_CAVEAT,
  calibrationSubtitle,
  calibrationSentence,
  ECE_NOTE,
  notDrawn,
  SMALL,
} from './copy';
import { t } from './messages';
import { binLabel, binRadius, REL, relX, relY, score, type Bin } from './performance';
import { Unavailable } from './Unavailable';
import styles from './Performance.module.css';
import { useSweepNote } from '../../components/ui/DataSourceNote';

const TICKS = [0, 0.2, 0.4, 0.6, 0.8, 1];

function Reliability({ bins }: { bins: readonly Bin[] }) {
  const drawn = bins.filter((bin): bin is Bin & { rate: number } => bin.rate !== null);
  const line = drawn
    .map(
      (bin, i) =>
        `${i === 0 ? 'M' : 'L'}${relX(bin.mean_predicted).toFixed(1)} ${relY(bin.rate).toFixed(1)}`,
    )
    .join(' ');
  const hidden = bins.length - drawn.length;
  const radius = binRadius(drawn);
  return (
    <ChartFrame
      className={styles.reliability}
      wide
      label={
        hidden
          ? t(
              'Observed churn against mean stated probability in {0} validation bins; {1} with too few customers {1|is|are} not drawn.',
              drawn.length,
              hidden,
            )
          : t(
              'Observed churn against mean stated probability in {0} validation bins.',
              drawn.length,
            )
      }
      table={{
        caption: t('Observed churn by probability bin, validation'),
        columns: [t('Bin'), t('Customers'), t('Mean stated'), t('Observed')],
        rows: bins.map((bin) => [
          binLabel(bin),
          int(bin.customers),
          score(bin.mean_predicted),
          bin.rate === null ? t(SMALL) : score(bin.rate),
        ]),
      }}
      legend={
        <>
          <span className={styles.legendItem}>
            <span className={styles.binKey} aria-hidden="true" />
            {t('validation bin: mean stated against observed, sized by its customers')}
          </span>
          <span className={styles.legendItem}>
            <span className={styles.diagonalKey} aria-hidden="true" />
            {t('stated equals observed')}
          </span>
        </>
      }
    >
      <svg viewBox={`0 0 ${REL.width} ${REL.height}`}>
        {TICKS.map((tick) => (
          <g key={tick}>
            <line
              className={styles.grid}
              x1={relX(tick)}
              x2={relX(tick)}
              y1={REL.top}
              y2={REL.bottom}
            />
            <line
              className={styles.grid}
              x1={REL.left}
              x2={REL.right}
              y1={relY(tick)}
              y2={relY(tick)}
            />
            <text className={styles.tick} x={relX(tick)} y={REL.bottom + 16} textAnchor="middle">
              {tick === 0 ? '0' : decimal(tick, 1)}
            </text>
            <text className={styles.tick} x={REL.left - 8} y={relY(tick) + 4} textAnchor="end">
              {tick === 0 ? '0' : decimal(tick, 1)}
            </text>
          </g>
        ))}
        <line className={styles.diagonal} x1={relX(0)} y1={relY(0)} x2={relX(1)} y2={relY(1)} />
        <path className={styles.relLine} d={line} />
        {drawn.map((bin) => (
          <circle
            key={bin.low}
            className={styles.binMark}
            cx={relX(bin.mean_predicted)}
            cy={relY(bin.rate)}
            r={radius(bin.customers)}
          >
            <title>
              {t(
                '{0}: {1} customers, stated {2}, observed {3}',
                binLabel(bin),
                bin.customers,
                score(bin.mean_predicted),
                score(bin.rate),
              )}
            </title>
          </circle>
        ))}
        <text
          className={styles.axisTitle}
          x={(REL.left + REL.right) / 2}
          y={REL.height - 2}
          textAnchor="middle"
        >
          {t('Mean stated probability')}
        </text>
        <text
          className={styles.axisTitle}
          transform={`translate(10 ${(REL.top + REL.bottom) / 2}) rotate(-90)`}
          textAnchor="middle"
        >
          {t('Observed churn rate')}
        </text>
      </svg>
    </ChartFrame>
  );
}

export function Calibration({ figures }: { figures: Performance }) {
  const sweepNote = useSweepNote();
  const calibration = figures.calibration;
  const measured = figures.validation_evaluation;
  const rows: { label: string; key: 'precision' | 'recall' | 'brier' }[] = [
    { label: t('Precision'), key: 'precision' },
    { label: t('Recall'), key: 'recall' },
    { label: t('Brier'), key: 'brier' },
  ];
  const at = (side: 'uncalibrated' | 'calibrated', key: 'precision' | 'recall' | 'brier') => {
    const figuresAt = calibration[side];
    return figuresAt ? score(figuresAt[key]) : '—';
  };

  return (
    <Card titleId="calibration-title" className={styles.card}>
      <CardHeader
        id="calibration-title"
        title={t('Does a probability mean what it says?')}
        subtitle={calibrationSubtitle(measured?.reliability ?? null)}
        aside={
          <span className={styles.headStat}>
            {measured && <span className={styles.mono}>ECE {score(measured.ece)}</span>}
            <Tag>{t('VALIDATION')}</Tag>
          </span>
        }
      />
      <div className={styles.calLayout}>
        <div className={styles.calChart}>
          {measured ? (
            <>
              <Reliability bins={measured.reliability} />
              {notDrawn(measured.reliability) && (
                <p className={styles.note}>{notDrawn(measured.reliability)}</p>
              )}
              <p className={styles.note}>
                ECE {score(measured.ece)}. {t(ECE_NOTE)}
              </p>
            </>
          ) : (
            <Unavailable withheldReason={figures.withheld_reason} sweepNote={sweepNote} />
          )}
        </div>
        <div className={styles.calSide}>
          <table className={styles.halfTable}>
            <caption className={styles.tableCaption}>
              {t('At a cut of {0}', decimal(0.5, 2))}
            </caption>
            <thead>
              <tr>
                <td />
                <th scope="col">{t('Uncalibrated')}</th>
                <th scope="col">{t('Served')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td>{at('uncalibrated', row.key)}</td>
                  <td className={styles.servedCell}>{at('calibrated', row.key)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.note}>{t(AT_HALF_CAVEAT)}</p>
          <p className={styles.sentence}>{calibrationSentence(calibration)}</p>
        </div>
      </div>
    </Card>
  );
}
