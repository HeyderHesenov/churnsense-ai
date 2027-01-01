/**
 * Cohorts, V2.5 release 2 (``/v2/cohorts``): how long customers stay and how recurring revenue
 * moved, in three parts. Retention by the quarter joined, customer lifetime, and what came in
 * and what left. The part, and what is chosen in it, are in the address. Each part asks the API
 * for its own answer; the page words a sentence only where the figures of that answer say it.
 */
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { param, useParams } from '../../../app/params';
import { Header } from '../../../components/shell/Header';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Page } from '../../../components/ui/Page';
import { PageTabs, pageTabs } from '../../../components/ui/PageTabs';
import { Skeleton } from '../../../components/ui/States';
import { useCustomerLifetime, useRetentionByQuarter, useRevenueMovement } from '../../api';
import { SECTION } from '../../copy';
import { PageTop } from '../../DataLine';
import styles from './Cohorts.module.css';
import { LAST_MONTH } from './figures';
import { Lifetime } from './Lifetime';
import { t } from './messages';
import { Retention } from './Retention';
import { Revenue } from './Revenue';

const TABS = pageTabs([
  { value: 'retention', label: 'Retention', hint: 'By quarter joined' },
  { value: 'lifetime', label: 'Customer lifetime', hint: 'Months {0} to {1}' },
  { value: 'revenue', label: 'Revenue movement', hint: 'What came in, what left' },
]);
const TITLE_ID = 'cohorts-title';

const PARAMS = {
  ...TABS.schema,
  /** What the lines of the lifetime compare. */
  by: param.choice(['billing', 'segment'], 'billing'),
  currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }),
  month: param.text({ pattern: /^\d{4}-\d{2}$/, maxLength: 7 }),
};

export default function CohortsPage() {
  const [{ tab, by, currency, month }, set] = useParams(PARAMS);
  return (
    <>
      <Header section={t(SECTION)} page={t('Cohorts')} />
      <Page>
        <PageTop
          title={
            <span id={TITLE_ID} tabIndex={-1}>
              {t('How long do customers stay?')}
            </span>
          }
        >
          {t('Grouped by when they joined, how they are billed and how large they are.')}
        </PageTop>
        <div className={styles.tabs}>
          <PageTabs
            def={{
              ...TABS,
              tabs: TABS.tabs.map((each) => ({
                ...each,
                label: t(each.label),
                hint: t(each.hint, 0, LAST_MONTH),
              })),
            }}
            hinted
            label={t('Cohort sections')}
            value={tab}
            onChange={(next) => {
              if (next !== tab) set({ tab: next });
            }}
          >
            {tab === 'retention' ? (
              <RetentionPart />
            ) : tab === 'lifetime' ? (
              <LifetimePart by={by} onBy={(next) => set({ by: next })} />
            ) : (
              <RevenuePart
                currency={currency}
                month={month}
                onCurrency={(next) => set({ currency: next })}
                onMonth={(next) => set({ month: next })}
              />
            )}
          </PageTabs>
        </div>
      </Page>
    </>
  );
}

function RetentionPart() {
  const answer = useRetentionByQuarter();
  return (
    <Answered answer={answer} part="retention" empty={(data) => data.quarters.length === 0}>
      {(data) => <Retention data={data} />}
    </Answered>
  );
}

function LifetimePart(choice: Omit<Parameters<typeof Lifetime>[0], 'data'>) {
  const answer = useCustomerLifetime();
  return (
    <Answered answer={answer} part="lifetime" empty={(data) => data.customers === 0}>
      {(data) => <Lifetime data={data} {...choice} />}
    </Answered>
  );
}

function RevenuePart(choice: Omit<Parameters<typeof Revenue>[0], 'data'>) {
  const answer = useRevenueMovement();
  return (
    <Answered
      answer={answer}
      part="revenue"
      empty={(data) => data.currencies.every((each) => each.months.length === 0)}
    >
      {(data) => <Revenue data={data} {...choice} />}
    </Answered>
  );
}

/** How many blocks each part has. */
const BLOCKS = { retention: 3, lifetime: 2, revenue: 4 } as const;

/** A part once its answer is here; before that its places, and without it the reason. */
function Answered<T>({
  answer,
  part,
  empty,
  children,
}: {
  answer: UseQueryResult<T>;
  part: keyof typeof BLOCKS;
  empty: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (answer.isPending) {
    return (
      <div className={styles.loading} data-part={part}>
        <Skeleton label={t('Loading the cohorts')} rows={BLOCKS[part]} />
      </div>
    );
  }
  if (answer.isError) {
    const retry = () => {
      void answer.refetch();
      // This part goes while it is asked for again; the page's title stays.
      document.getElementById(TITLE_ID)?.focus();
    };
    return (
      <section role="alert" className={styles.failed}>
        <h2>{t('Something went wrong')}</h2>
        <p>{t('The cohorts could not be loaded. Nothing was changed.')}</p>
        <Button variant="primary" onClick={retry}>
          {t('Try again')}
        </Button>
      </section>
    );
  }
  if (empty(answer.data)) {
    return (
      <section aria-labelledby="empty-title" className={styles.failed}>
        <h2 id="empty-title">{t('Not enough history for cohorts')}</h2>
        <p>
          {t(
            'Cohorts need a start date and an end date on subscriptions, over enough weeks to follow a group of customers.',
          )}
        </p>
        <ButtonLink to="/v2/data-hub" variant="primary">
          {t('Open Data Hub')}
        </ButtonLink>
      </section>
    );
  }
  return children(answer.data);
}
