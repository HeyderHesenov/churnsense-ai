/**
 * The surfaces figures sit on: a card (a named region with its heading), a
 * stat tile, and the small tags that qualify a figure.
 */
import { useId, type ReactNode } from 'react';
import { Link } from '../../app/router';
import { cx } from '../../lib/style';
import { icons } from '../icons';
import styles from './Surface.module.css';
import { t } from '../../i18n/shared';

interface CardProps {
  /** The id of the card's heading, which names the region. */
  titleId: string;
  children: ReactNode;
  /** dense: the explorer's tighter padding; sim: simulated money; flush: a table edge to edge. */
  variant?: 'standard' | 'dense' | 'sim' | 'flush';
  className?: string | undefined;
  /** On a phone the card waits at the bottom edge until its own place is reached (its class says how). */
  stick?: boolean;
}

export function Card({
  titleId,
  children,
  variant = 'standard',
  className,
  stick = false,
}: CardProps) {
  return (
    // data-rise: the card rises into place as its page opens (styles/base.css, lib/motion).
    <section
      aria-labelledby={titleId}
      className={cx(styles.card, styles[variant], className)}
      data-rise=""
      data-stick={stick ? 'yes' : undefined}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  id: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned: a tag, a toggle or a legend. */
  aside?: ReactNode;
  /** 3 for a card under a section's own heading. */
  level?: 2 | 3;
  /** The heading can take focus, for a page that sends the reader here. */
  focusable?: boolean;
}

export function CardHeader({
  id,
  title,
  subtitle,
  aside,
  level = 2,
  focusable = false,
}: CardHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className={styles.header}>
      <div className={styles.heading}>
        <Heading
          id={id}
          tabIndex={focusable ? -1 : undefined}
          className={cx(styles.title, level === 3 && styles.minor)}
        >
          {title}
        </Heading>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}

interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  /**
   * A tile that is also a way into the figure: where it goes, and what following
   * it does. The tile's visible text is the link's name (WCAG 2.5.3, label in
   * name); ``description`` is read after it.
   */
  link?: { to: string; description: string; onFollow?: () => void };
  /**
   * A small drawing beside the value (a sparkline, a ring, a stacked bar).
   * Presentation only: it draws figures the caller already has from the API
   * and computes none, and it is hidden from screen readers - the label, the
   * value and the caption say what the tile says.
   */
  visual?: ReactNode;
  /** The accent line along the top: the tile the page is about. */
  accent?: boolean;
  compact?: boolean;
}

export function StatTile({
  label,
  value,
  sub,
  link,
  visual,
  accent = false,
  compact = false,
}: StatTileProps) {
  const descriptionId = useId();
  const classes = cx(
    styles.tile,
    compact && styles.compact,
    accent && styles.accent,
    link && styles.linkTile,
  );
  const body = (
    <>
      <span className={styles.tileLabel}>
        {label}
        {link && <icons.arrowUpRight size={14} />}
      </span>
      {visual ? (
        <span className={styles.tileRow}>
          <span className={styles.tileValue}>{value}</span>
          <span className={styles.tileVisual} aria-hidden="true">
            {visual}
          </span>
        </span>
      ) : (
        <span className={styles.tileValue}>{value}</span>
      )}
      {sub && <span className={styles.tileSub}>{sub}</span>}
    </>
  );
  if (!link)
    return (
      <div className={classes} data-rise="">
        {body}
      </div>
    );
  return (
    <Link
      to={link.to}
      aria-describedby={descriptionId}
      className={classes}
      onClick={link.onFollow}
      data-rise=""
    >
      {body}
      <span id={descriptionId} hidden>
        {link.description}
      </span>
    </Link>
  );
}

/** A small uppercase qualifier: "TRAIN · 4,225", "TEST", "NOT SCANNED". */
export function Tag({ tone = 'meta', children }: { tone?: 'meta' | 'sim'; children: ReactNode }) {
  return <span className={cx(styles.tag, tone === 'sim' && styles.simTag)}>{children}</span>;
}

/** Every money figure that rests on assumptions says so. */
export function SimulatedBadge() {
  return <Tag tone="sim">{t('SIMULATED')}</Tag>;
}
