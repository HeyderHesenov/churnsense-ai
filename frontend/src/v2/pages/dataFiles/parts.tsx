/** Small pieces the four parts share. */
import type { ReactNode } from 'react';
import { cx } from '../../../lib/style';
import { icons } from '../../../components/icons';
import type { ChoiceName } from '../../api';
import styles from './DataFiles.module.css';
import { t } from './messages';

/** A name the reader's data gives: a file, a column. Never translated. */
export const Name = ({ children }: { children: ReactNode }) => (
  <span translate="no">{children}</span>
);

/** A state in one or two words: its mark and its outline say it too, not the colour alone. */
export function State({
  mark,
  tone,
  children,
}: {
  mark: string;
  tone: 'done' | 'care' | 'open' | 'bad' | 'plain';
  children: ReactNode;
}) {
  return (
    <span className={styles.state} data-tone={tone}>
      <span aria-hidden="true">{mark}</span>
      {children}
    </span>
  );
}

export const NeverSaved = () => (
  <span className={styles.neverSaved}>
    <icons.shield size={13} />
    {t('Checked, never saved')}
  </span>
);

/** The note beside a figure that changes once the reader has chosen. */
export function Waits({
  on,
  className,
}: {
  on: readonly ChoiceName[];
  className?: string | undefined;
}) {
  if (on.length === 0) return null;
  return (
    <span className={cx(styles.small, className)}>
      {t('Without the rows that wait for your choice.')}
    </span>
  );
}

/** "accounts and usage_weekly", "a, b and c": names as they are, in the reader's grammar. */
export function NameList({ names }: { names: readonly string[] }) {
  const last = names.at(-1) ?? '';
  const head = names.slice(0, -1).join(', ');
  if (head === '') return <Name>{last}</Name>;
  return <>{t.rich('{0} and {1}', <Name key="0">{head}</Name>, <Name key="1">{last}</Name>)}</>;
}

/** A card with its title, as the board draws one. */
export function Panel({
  id,
  title,
  note,
  aside,
  flush = false,
  children,
  className,
}: {
  id: string;
  title: string;
  note?: ReactNode;
  aside?: ReactNode;
  /** A table inside runs from edge to edge. */
  flush?: boolean;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cx(styles.card, flush && styles.flush, className)}
      data-rise=""
    >
      <div className={styles.head}>
        <div>
          <h2 id={id}>{title}</h2>
          {note !== undefined && <p className={styles.text}>{note}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
