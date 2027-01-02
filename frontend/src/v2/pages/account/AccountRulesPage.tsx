/**
 * Account, V2.5 release 1 (``/v2/account``): what the rules see in one account, what has
 * changed in it, and the call to plan. The account is ``GET /api/v2/accounts/{id}``, its tasks
 * the workspace's. The account is public: it is read whatever becomes of the workspace, and
 * never waits for it.
 */
import { useState, type ReactNode } from 'react';
import { ApiError } from '../../../api/client';
import { param, useParams } from '../../../app/params';
import { V25_HISTORY } from '../../../app/words';
import { Header } from '../../../components/shell/Header';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { CopyId } from '../../../components/ui/CopyId';
import { Page } from '../../../components/ui/Page';
import { Skeleton } from '../../../components/ui/States';
import { useAccount, type AccountDetail } from '../../api';
import { BackLink } from '../../BackLink';
import { CANCELLATION_REASON, LEVEL_LABEL, SECTION, STATUS_LABEL } from '../../copy';
import { V2_PUBLIC } from '../../flag';
import { amount, count, longDate, shortDate } from '../../format';
import { nameOf } from '../../names';
import { DatasetBanner, Notes } from '../../parts';
import { profileLine } from '../../segments';
import { isWeekly, used } from '../../usage';
import { useWorkspace } from '../../workflow/plan/offer';
import { WorkspaceNotices } from '../../workflow/plan/WorkspaceNotices';
import {
  HISTORY_METRICS,
  HistoryChart,
  HistoryTable,
  type HistoryMetric,
} from '../workbench/HistoryChart';
import { cutPercent } from '../../percent';
import styles from './Account.module.css';
import { Changed } from './Changed';
import { t } from './messages';
import { Rules } from './Rules';
import { headline } from './said';
import { Tasks } from './Tasks';
import { Year } from './Year';

/** An account ID as the contract allows one: printable, at most 128 characters. */
const ACCOUNT_PARAMS = {
  id: param.text({ pattern: /^[^\p{Cc}]*$/u, maxLength: 128 }),
  metric: param.choice(HISTORY_METRICS, 'sessions_30d'),
};

const TITLE_ID = 'account-title';

export default function AccountRulesPage() {
  const [{ id, metric }, set] = useParams(ACCOUNT_PARAMS);
  const account = useAccount(id || null);
  const workspace = useWorkspace();
  const data = id === '' ? undefined : account.data;
  const name = data && nameOf(data.account_name ?? data.account_id);
  return (
    <>
      <Header section={t(SECTION)} page={name ?? t('Account')} pageAsWritten={Boolean(name)} />
      <Page>
        <div className={styles.top}>
          <BackLink
            className={styles.back}
            home={{ path: '/v2/accounts', label: t('Accounts') }}
            origins={[
              { path: '/v2/actions/task', label: t('Task') },
              { path: '/v2/actions', label: t('Actions') },
              { path: '/v2/measure', label: t('Measure') },
            ]}
          />
          <p role="note" aria-label={t('About this data')} className={styles.data}>
            {data && (
              <>
                <span>{t('Synthetic demo data')}</span>
                <span>{longDate(data.dataset.as_of_date)}</span>
              </>
            )}
          </p>
        </div>
        <WorkspaceNotices planning={workspace} />
        <div className={styles.hero}>
          <div className={styles.who}>
            {/* Here in every state, so a retry leaves focus somewhere that stays. */}
            <h1 id={TITLE_ID} tabIndex={-1} translate={name ? 'no' : undefined}>
              {name ?? t('Account')}
            </h1>
            {data && <Profile data={data} />}
          </div>
          {data && (
            <div className={styles.side}>
              <p className={styles.mrr}>
                <span>MRR</span>{' '}
                <strong>{amount(data.subscription.mrr, data.subscription.currency)}</strong>
              </p>
              <Tasks key={data.account_id} account={data} workspace={workspace} />
            </div>
          )}
          {data && <Verdict data={data} />}
        </div>
        {id === '' ? (
          <Nothing title={t('No account chosen')}>
            {t('Open an account to see what the rules see and what has changed.')}
          </Nothing>
        ) : account.isPending ? (
          <Skeleton label={t('Loading the account')} rows={3} rowHeight={260} />
        ) : data ? (
          <Body
            key={data.account_id}
            data={data}
            metric={metric}
            onMetric={(next) => set({ metric: next })}
          />
        ) : account.error instanceof ApiError && account.error.status === 404 ? (
          <Nothing title={t('This account is not in the demo data')}>
            {t.rich(
              'No account in the demo data has the ID {0}. Check the ID, or find the account in the list.',
              <span key="id" translate="no">
                {id}
              </span>,
            )}
          </Nothing>
        ) : (
          <section role="alert" className={styles.failed}>
            <h2>{t('Something went wrong')}</h2>
            <p>{t('The account could not be loaded. Nothing was changed.')}</p>
            <Button
              variant="primary"
              onClick={() => {
                void account.refetch();
                // This part goes while the account is read again; the page's title stays.
                document.getElementById(TITLE_ID)?.focus();
              }}
            >
              {t('Try again')}
            </Button>
          </section>
        )}
      </Page>
    </>
  );
}

function Nothing({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section role="status" className={styles.failed}>
      <h2>{title}</h2>
      <p>{children}</p>
      <ButtonLink to="/v2/accounts" variant="primary">
        {t('Open Accounts')}
      </ButtonLink>
    </section>
  );
}

function Profile({ data: { account_id: id, latest } }: { data: AccountDetail }) {
  return (
    <div className={styles.profile}>
      <span translate="no">{id}</span>
      <CopyId id={id} />
      <span>{profileLine(latest.segment, latest.industry)}</span>
    </div>
  );
}

function Verdict({ data: { assessment, subscription } }: { data: AccountDetail }) {
  const { title, line } = headline(assessment, subscription.status);
  return (
    <div className={styles.verdict}>
      <p>
        {t(LEVEL_LABEL[assessment.level ?? 'not_assessed'])},{' '}
        {t('as of {0}, the date of the data', longDate(assessment.as_of_date))}
      </p>
      <h2>{title}</h2>
      {line !== null && <p>{line}</p>}
    </div>
  );
}

function Body({
  data,
  metric,
  onMetric,
}: {
  data: AccountDetail;
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
}) {
  const [table, setTable] = useState(false);
  // Only the generated history has a year of weeks; it alone says how an account is billed.
  const year = V25_HISTORY && Boolean(data.subscription.billing_interval);
  return (
    <>
      <Rules data={data} />
      <div className={styles.columns}>
        <Contract data={data} />
        <Changed
          history={data.history}
          {...(year && { table: { id: TABLE_ID, shown: table, onShow: setTable } })}
        />
      </div>
      {year ? (
        <>
          {table && <Snapshots history={data.history} />}
          <Year data={data} />
        </>
      ) : (
        <HistoryChart data={data} metric={metric} onMetric={onMetric} />
      )}
      <Notes notes={data.notes} />
      {/* Only here in the local preview, whose About page does not name the generator. */}
      {!V2_PUBLIC && <DatasetBanner dataset={data.dataset} />}
    </>
  );
}

const TABLE_ID = 'snapshots';

function Snapshots({ history }: { history: AccountDetail['history'] }) {
  return (
    <section id={TABLE_ID} aria-labelledby="snapshots-title" className={styles.card}>
      <div>
        <h2 id="snapshots-title">{t('Snapshot history')}</h2>
        <p className={styles.p}>
          {t('What was known on each date, and what the rules said then.')}
        </p>
      </div>
      <HistoryTable history={history} seats />
    </section>
  );
}

const BILLING = { annual: 'Annual', monthly: 'Monthly' } as const;

function Contract({ data: { subscription: sub, latest } }: { data: AccountDetail }) {
  const { seats_purchased: seats } = latest;
  const users = used(latest, 'active_users');
  // An account that never paid has chosen a way to pay, and is not billed.
  const billing = V25_HISTORY && sub.customer_since ? sub.billing_interval : null;
  const days = sub.days_to_renewal;
  return (
    <section aria-labelledby="contract-title" className={styles.contract}>
      <h2 id="contract-title">{t('Contract and use')}</h2>
      <dl>
        <Fact term={t('Status')}>{t(STATUS_LABEL[sub.status])}</Fact>
        <Fact term="MRR">{amount(sub.mrr, sub.currency)}</Fact>
        {billing && <Fact term={t('Billing')}>{t(BILLING[billing])}</Fact>}
        <Fact term={t('Renewal')}>
          {sub.renewal_date ? shortDate(sub.renewal_date) : t('No renewal date')}
          {days !== null && (
            <small>{days === 0 ? t('today') : t('in {0} {0|day|days}', days)}</small>
          )}
        </Fact>
        <Fact term={t('Customer since')}>
          {sub.customer_since ? shortDate(sub.customer_since) : '—'}
          {sub.tenure_days !== null && <Stay sub={sub} days={sub.tenure_days} />}
        </Fact>
        {sub.canceled_at && <Fact term={t('Canceled')}>{shortDate(sub.canceled_at)}</Fact>}
        {sub.cancellation_reason && (
          <Fact term={t('Cancellation reason')}>
            {Object.hasOwn(CANCELLATION_REASON, sub.cancellation_reason) ? (
              t(CANCELLATION_REASON[sub.cancellation_reason] ?? '')
            ) : (
              <span translate="no">{sub.cancellation_reason}</span>
            )}
          </Fact>
        )}
        {users !== null && typeof seats === 'number' && seats > 0 && (
          <Fact term={t('Seats in use')}>
            {t(
              '{0} of {1} ({2})',
              users.text,
              count(seats),
              cutPercent(users.size, isWeekly(latest) ? seats * 100 : seats),
            )}
          </Fact>
        )}
        <Fact term={t('Last activity')}>
          {latest.last_activity_at ? shortDate(latest.last_activity_at) : '—'}
        </Fact>
        {latest.company_size_band && (
          <Fact term={t('Company size')}>
            <span translate="no">{latest.company_size_band}</span>
          </Fact>
        )}
      </dl>
    </section>
  );
}

/** The days it was a customer, and the day it came back if it ever left. */
function Stay({ sub, days }: { sub: AccountDetail['subscription']; days: number }) {
  const back = sub.returned_on;
  if (!back) return <small>{t('{0} {0|day|days}', days)}</small>;
  return (
    <>
      <small>{t('came back {0}', shortDate(back))}</small>
      {sub.earlier_days_known ? (
        <small>{t('{0} {0|day|days} as a customer, without the time away', days)}</small>
      ) : (
        <small>
          {t(
            '{0} {0|day|days} as a customer; its time before the first return is not in the data',
            days,
          )}
        </small>
      )}
    </>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}
