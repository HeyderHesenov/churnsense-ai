/**
 * The top of the overview (what the page is, and the operating point on the
 * band scale) and its summary tab: the five key figures, then the bento -
 * risk at a glance, the briefing, the simulated campaign, the customers to
 * call first and quick actions. (The segments to watch and churn by tenure
 * are on the churn patterns page.) Every figure is the API's; the page
 * formats and places them.
 */
import type { ModelInfo, Overview } from '../../api/queries';
import { icons } from '../../components/icons';
import { BandSwatch } from '../../components/ui/Badges';
import { ButtonLink } from '../../components/ui/Button';
import { CountUp } from '../../components/ui/CountUp';
import { PageHeader } from '../../components/ui/PageHeader';
import { ServerText } from '../../components/ui/ServerText';
import { Card, StatTile } from '../../components/ui/Surface';
import { bandTop } from '../../lib/bands';
import { cut, int, money, pct } from '../../lib/format';
import { Briefing } from './Briefing';
import { CallFirst } from './CallFirst';
import { CampaignCard } from './Campaign';
import { bandName, scaleDescription, scaleLabel, SHOW_IN_QUEUE } from './copy';
import { BandRates, ChargeShares, MiniHistogram, ShareRing } from './KpiVisuals';
import { t } from './messages';
import { trackPercent } from './Meter';
import { QuickActions } from './QuickActions';
import { RiskDonut } from './RiskDonut';
import bento from './Bento.module.css';
import styles from './Overview.module.css';

export function Intro({ book, info }: { book: Overview; info: ModelInfo | undefined }) {
  return (
    <section className={styles.intro} aria-label={t('Overview')}>
      <PageHeader
        eyebrow={t('Executive overview')}
        title={t('Where retention risk sits in the book today')}
        className={styles.title}
      >
        {info?.calibrated
          ? t(
              '{0} customers, scored by one calibrated model through the same path the API uses.',
              book.customers,
            )
          : t(
              '{0} customers, scored by one model through the same path the API uses.',
              book.customers,
            )}{' '}
        {book.withheld_reason
          ? t.rich(
              'Observed outcomes are withheld: {0}',
              <ServerText text={book.withheld_reason} />,
            )
          : t(
              'Observed outcomes come from the train and validation partitions only; test outcomes stay withheld.',
            )}
      </PageHeader>
      <OperatingPoint book={book} />
    </section>
  );
}

/**
 * Where the threshold's chip is anchored: centred, or held inside the scale
 * near either end so it is never cut off. Drawing only.
 */
export function chipAnchor(threshold: number): 'start' | 'middle' | 'end' {
  return threshold < 0.12 ? 'start' : threshold > 0.88 ? 'end' : 'middle';
}

/** The chip's box, in pixels from the threshold: as wide as "flag ≥ 0.00" in the mono face. */
const CHIP = { width: 86, height: 18 };

/** The chip's width for ``text``: wider for a language whose words are longer. Drawing only. */
export function chipWidth(text: string): number {
  return Math.max(CHIP.width, Math.ceil(text.length * 7.2 + 6));
}

function OperatingPoint({ book }: { book: Overview }) {
  const threshold = cut(book.threshold);
  const anchor = chipAnchor(book.threshold);
  const chipText = t('flag ≥ {0}', threshold);
  const width = chipWidth(chipText);
  const chipX = anchor === 'start' ? -6 : anchor === 'end' ? 6 - width : -width / 2;
  return (
    <Card titleId="operating-point" className={styles.operating}>
      <div className={styles.operatingHead}>
        <div>
          <h2 id="operating-point" className={styles.operatingLabel}>
            {t('Operating point')}
          </h2>
          <div className={styles.operatingValue}>
            <span className={styles.threshold}>{threshold}</span>
            <span className={styles.muted}>
              {t('chosen on validation, stored with the artifact')}
            </span>
          </div>
        </div>
        <ButtonLink to="/simulator" variant="ghost" size="md">
          {t('Tune')}
          <icons.arrowRight size={14} />
        </ButtonLink>
      </div>
      <div
        className={styles.scale}
        role="img"
        aria-label={scaleDescription(book.bands, book.threshold)}
      >
        {/* No viewBox: percentages place the marks, and the chip keeps its pixel size. */}
        <svg className={styles.scaleSvg} aria-hidden="true" focusable="false">
          <svg y={26} height={12} width="100%">
            {book.bands.map((band) => (
              <rect
                key={band.name}
                data-band={band.name}
                className={styles.segment}
                x={trackPercent(band.min)}
                width={trackPercent(bandTop(band) - band.min)}
                height={12}
                rx={3}
              />
            ))}
            {book.bands.slice(1).map((band) => (
              <line
                key={band.name}
                className={styles.gap}
                x1={trackPercent(band.min)}
                x2={trackPercent(band.min)}
                y1={0}
                y2={12}
              />
            ))}
          </svg>
          <svg x={trackPercent(book.threshold)} overflow="visible">
            <rect
              className={styles.chip}
              x={chipX}
              y={0}
              width={width}
              height={CHIP.height}
              rx={5}
            />
            <text className={styles.chipText} x={chipX + width / 2} y={13} textAnchor="middle">
              {chipText}
            </text>
            <line className={styles.stem} x1={0} x2={0} y1={CHIP.height} y2={42} />
          </svg>
        </svg>
        <ul className={styles.legend}>
          {book.bands.map((band, i) => (
            <li key={band.name}>
              <BandSwatch band={band.name} />
              {bandName(band.name)} <span className={styles.range}>{scaleLabel(band, i)}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className={styles.note}>
        {t(
          'Bands are fixed ranges, independent of the threshold: retuning it never redefines what the team calls Critical.',
        )}
      </p>
    </Card>
  );
}

interface KeyFiguresProps {
  book: Overview;
  /** Addresses of the queue tab: on the riskiest bands, and on every flagged band. */
  links: { riskiest: string; flagged: string };
  /** Following a tile: the page then focuses the queue. */
  onQueue: () => void;
}

function KeyFigures({ book, links, onQueue }: KeyFiguresProps) {
  const threshold = cut(book.threshold);
  const share = (segment: Overview['flagged']) =>
    t(
      '{0} active, {1} status unknown · {2} / mo active',
      segment.in_queue_active,
      segment.in_queue_unknown,
      money(segment.in_queue_monthly),
    );
  const observed = book.observed;
  const withheld = observed?.rate == null;
  return (
    <section aria-label={t('Key figures')} className={styles.figures}>
      <StatTile
        label={t('Customers scored')}
        value={<CountUp value={book.customers} format={int} />}
        sub={t('every row, one prediction path')}
        visual={<MiniHistogram bins={book.histogram} />}
      />
      <StatTile
        label={t('Observed churn rate')}
        value={withheld ? t('Withheld') : <CountUp value={observed.rate} format={pct} />}
        sub={
          withheld || observed.churned === null ? (
            t('outcomes not shown')
          ) : (
            <>
              {t('{0} of {1}', observed.churned, observed.customers)} ·{' '}
              <span className={styles.partitionTag}>{t('TRAIN+VAL')}</span>
            </>
          )
        }
        visual={
          withheld || book.withheld_reason !== null ? undefined : <BandRates bands={book.bands} />
        }
      />
      <StatTile
        label={t('Monthly charges')}
        value={
          book.current_monthly_charges === null ? (
            t('Unavailable')
          ) : (
            <CountUp value={book.current_monthly_charges} format={money} />
          )
        }
        sub={
          book.unknown_customers === 0
            ? t('customers recorded active')
            : t(
                'customers recorded active; {0} with unknown status ({1}) not counted',
                book.unknown_customers,
                money(book.unknown_monthly_charges),
              )
        }
        visual={
          book.bands.every((band) => band.monthly_share !== null) ? (
            <ChargeShares bands={book.bands} />
          ) : undefined
        }
      />
      <StatTile
        label={t('High or Critical, in the queue')}
        value={<CountUp value={book.high_or_critical.in_queue} format={int} />}
        sub={share(book.high_or_critical)}
        link={{ to: links.riskiest, description: t(SHOW_IN_QUEUE), onFollow: onQueue }}
        visual={
          book.high_or_critical.in_queue_share === null ? undefined : (
            <ShareRing share={book.high_or_critical.in_queue_share} tone="violet" />
          )
        }
      />
      <StatTile
        label={t('Flagged at {0}, in the queue', threshold)}
        value={<CountUp value={book.flagged.in_queue} format={int} />}
        sub={share(book.flagged)}
        accent
        link={{ to: links.flagged, description: t(SHOW_IN_QUEUE), onFollow: onQueue }}
        visual={
          book.flagged.in_queue_share === null ? undefined : (
            <ShareRing share={book.flagged.in_queue_share} tone="accent" />
          )
        }
      />
    </section>
  );
}

interface SummaryTabProps {
  book: Overview;
  /** Addresses of the other tabs: the queue (as it opens, and on the riskiest bands) and the distribution. */
  links: { riskiest: string; flagged: string; queue: string; distribution: string };
  onQueue: () => void;
}

export function SummaryTab({ book, links, onQueue }: SummaryTabProps) {
  return (
    <div className={bento.tab}>
      <KeyFigures book={book} links={links} onQueue={onQueue} />
      <div className={bento.grid}>
        <RiskDonut book={book} more={links.distribution} className={bento.glance} />
        <Briefing
          book={book}
          links={{ queue: links.queue }}
          onQueue={onQueue}
          className={bento.briefing}
        />
        <CampaignCard campaign={book.campaign} compact className={bento.campaign} />
        <CallFirst book={book} queue={links.queue} onQueue={onQueue} className={bento.callFirst} />
        <QuickActions className={bento.quick} />
      </div>
    </div>
  );
}
