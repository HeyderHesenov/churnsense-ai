/**
 * "Campaign at 0.36": the simulated money at the shipped threshold, on the
 * validation partition, with every assumption it rests on. The sparkline is
 * the validation sweep the API returns; the page draws it and computes
 * nothing but the gap between two of its figures.
 */
import { scaleLinear } from 'd3-scale';
import type { Overview } from '../../api/queries';
import { useSweepNote } from '../../components/ui/DataSourceNote';
import { ChartFrame } from '../../components/charts/ChartFrame';
import { icons } from '../../components/icons';
import { ButtonLink } from '../../components/ui/Button';
import { Card, CardHeader, SimulatedBadge } from '../../components/ui/Surface';
import { cut, int, money, probability } from '../../lib/format';
import { cx } from '../../lib/style';
import { assumptionsNote, campaignCaption, campaignLabel } from './copy';
import { ServerText } from '../../components/ui/ServerText';
import { t } from './messages';
import styles from './Campaign.module.css';

type Campaign = NonNullable<Overview['campaign']>;

const WIDTH = 260;
const HEIGHT = 64;

interface CampaignCardProps {
  campaign: Campaign | null;
  /** The summary's tile: the net benefit, the curve and the assumptions, without the four figures. */
  compact?: boolean;
  className?: string | undefined;
}

export function CampaignCard({ campaign, compact = false, className }: CampaignCardProps) {
  const sweepNote = useSweepNote();
  const classes = cx(styles.card, compact && styles.compact, className);
  // The overview keeps a visited tab mounted, so the summary's tile and the
  // distribution's card can both be in the page: each has its own heading id.
  const titleId = compact ? 'campaign-summary' : 'campaign';
  if (!campaign) {
    return (
      <Card titleId={titleId} variant="sim" className={classes}>
        <CardHeader id={titleId} title={t('Campaign')} aside={<SimulatedBadge />} />
        <p className={styles.note}>
          {sweepNote === null ? (
            t(
              'The simulated campaign needs observed outcomes on the validation partition, which are withheld while the partitions cannot be verified.',
            )
          ) : (
            <ServerText text={sweepNote} />
          )}
        </p>
      </Card>
    );
  }
  return (
    <Card titleId={titleId} variant="sim" className={classes}>
      <CardHeader
        id={titleId}
        title={t('Campaign at {0}', cut(campaign.threshold))}
        aside={<SimulatedBadge />}
      />
      <div>
        <div className={styles.net}>{money(campaign.net_benefit)}</div>
        <div className={styles.label}>
          {t('net benefit on validation, {0} offers', campaign.flagged)}
        </div>
      </div>
      <Sparkline campaign={campaign} />
      {!compact && (
        <dl className={styles.stats}>
          <div>
            <dt>{t('Flagged')}</dt>
            <dd>
              <span>{int(campaign.flagged)}</span>{' '}
              <span className={styles.of}>/ {int(campaign.customers)}</span>
            </dd>
          </div>
          <div>
            <dt>{t('Precision · recall')}</dt>
            <dd>
              {probability(campaign.precision)} · {probability(campaign.recall)}
            </dd>
          </div>
          <div>
            <dt>{t('Campaign cost')}</dt>
            <dd>{money(campaign.intervention_cost)}</dd>
          </div>
          <div>
            <dt>{t('Retained value')}</dt>
            <dd>{money(campaign.retained_value)}</dd>
          </div>
        </dl>
      )}
      <p className={styles.assumed}>{assumptionsNote(campaign.assumptions)}</p>
      <ButtonLink to="/simulator" variant="sim" size="lg" className={styles.open}>
        {t('Plan a campaign')}
        <icons.arrowRight size={15} />
      </ButtonLink>
    </Card>
  );
}

function Sparkline({ campaign }: { campaign: Campaign }) {
  const values = campaign.curve.map((point) => point.net_benefit);
  const x = scaleLinear().domain([0, 1]).range([0, WIDTH]);
  const y = scaleLinear()
    .domain([Math.min(...values), Math.max(...values)])
    .range([60, 6]);
  const path = campaign.curve
    .map(
      (point, i) =>
        `${i === 0 ? 'M' : 'L'}${x(point.threshold).toFixed(1)} ${y(point.net_benefit).toFixed(1)}`,
    )
    .join(' ');
  const [low, high] = y.domain() as [number, number];
  const zero = low <= 0 && high >= 0 ? y(0) : null;
  return (
    <ChartFrame
      className={styles.figure}
      label={campaignLabel(campaign)}
      table={{
        caption: t('Simulated net benefit on validation'),
        columns: [t('Point'), t('Threshold'), t('Net benefit')],
        rows: [
          [t('Shipped'), cut(campaign.threshold), money(campaign.net_benefit)],
          [t('Peak'), cut(campaign.peak_threshold), money(campaign.peak_net_benefit)],
        ],
      }}
      legend={
        <span className={styles.caption}>
          <span>
            <span className={styles.shippedDot} aria-hidden="true">
              ●{' '}
            </span>
            <span>{campaignCaption(campaign)}</span>
          </span>
          <span className={styles.axisNote}>{t('threshold 0 → 1')}</span>
        </span>
      }
    >
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {zero !== null && <line className={styles.zero} x1={0} x2={WIDTH} y1={zero} y2={zero} />}
        <line
          className={styles.shippedLine}
          x1={x(campaign.threshold)}
          x2={x(campaign.threshold)}
          y1={0}
          y2={60}
        />
        <path className={styles.curve} d={path} />
        <circle
          className={styles.peak}
          cx={x(campaign.peak_threshold)}
          cy={y(campaign.peak_net_benefit)}
          r={3.5}
        />
        <circle
          className={styles.shipped}
          cx={x(campaign.threshold)}
          cy={y(campaign.net_benefit)}
          r={4}
        />
      </svg>
    </ChartFrame>
  );
}
