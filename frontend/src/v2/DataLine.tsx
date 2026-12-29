/**
 * What the figures of a page are made from, in one line (V2.5, release 1): synthetic data, how
 * many paying accounts, and its date; and the day of the demo once that has moved on from the
 * date of the data. ``PageTop`` sets it beside the title.
 */
import type { ReactNode } from 'react';
import { PageHeader } from '../components/ui/PageHeader';
import { usePortfolioSummary } from './api';
import styles from './DataLine.module.css';
import { longDate, shortDate } from './format';
import { t } from './messages';
import type { useWorkflowStatus } from './workflow/api';
import { isGone } from './workflow/parts';

/** The workspace's day; ``undefined`` while it is awaited, ``null`` where there is none to tell. */
type Today = string | null | undefined;

/**
 * The day on a page that lives by it. One that cannot be read leaves the rest of the line, and
 * so does the day of a workspace that has ended: it is of nothing the page shows.
 */
export const dayOf = ({ data, error, isPending }: ReturnType<typeof useWorkflowStatus>): Today =>
  isPending ? undefined : ((isGone(error) ? null : data?.clock.today) ?? null);

export function DataLine({ today }: { today: Today }) {
  const { data } = usePortfolioSummary();
  return (
    <p role="note" aria-label={t('About this data')} className={styles.data}>
      {/* Told in one piece: a line that grew would move its own beginning. */}
      {data && today !== undefined && (
        <>
          <span>{t('Synthetic demo data')}</span>{' '}
          <span className={styles.accounts}>
            {t('{0} {0|paying account|paying accounts}', data.eligible_accounts)}
          </span>{' '}
          <span>{longDate(data.dataset.as_of_date)}</span>{' '}
          {today !== null && today !== data.dataset.as_of_date && (
            <span>{t('Today in this demo: {0}', shortDate(today))}</span>
          )}
        </>
      )}
    </p>
  );
}

/** The top of a list page: its title, a sentence under it, and the line on the data beside them. */
export function PageTop({
  title,
  today = null,
  children,
}: {
  title: ReactNode;
  today?: Today;
  children: string;
}) {
  return (
    <div className={styles.top}>
      <PageHeader title={title}>{children}</PageHeader>
      <DataLine today={today} />
    </div>
  );
}
