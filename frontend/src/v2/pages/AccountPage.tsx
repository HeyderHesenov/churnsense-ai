/**
 * Account (M2): ``GET /api/v2/accounts/{id}``, one synthetic account - its
 * subscription, the latest snapshot, the rules' assessment with the evidence
 * behind each signal, and every snapshot's own assessment. All of it is the
 * API's; the page only lays it out.
 */
import type { ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { param, useParams } from '../../app/params';
import { releaseOpen } from '../../app/releases';
import { Link } from '../../app/router';
import { icons } from '../../components/icons';
import { Header } from '../../components/shell/Header';
import { ButtonLink } from '../../components/ui/Button';
import { CopyId } from '../../components/ui/CopyId';
import { Page } from '../../components/ui/Page';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { Card, CardHeader } from '../../components/ui/Surface';
import { cx } from '../../lib/style';
import { useAccount, type AccountDetail, type Assessment, type Indicator } from '../api';
import { AccountTasks } from '../workflow/AccountTasks';
import { CANCELLATION_REASON, SECTION, STATUS_LABEL } from '../copy';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import { amount, count, longDate, shortDate } from '../format';
import { ApiText, DatasetBanner, LevelBadge, Notes, SyntheticNote } from '../parts';
import styles from '../V2.module.css';
import { HISTORY_METRICS, HistoryChart, type HistoryMetric } from './workbench/HistoryChart';
import { t } from './workbench/messages';
import { explanation, nextStep, observedText, signalTitle } from './workbench/signals';
import w from './workbench/Workbench.module.css';

/** An account ID as the contract allows one: printable, at most 128 characters. */
const ACCOUNT_PARAMS = {
  id: param.text({ pattern: /^[^\p{Cc}]*$/u, maxLength: 128 }),
  metric: param.choice(HISTORY_METRICS, 'sessions_30d'),
};

const TITLE_ID = 'account-title';

/** The signals whose evidence is a count before and after: drawn as a pair of bars. */
const DECLINES: ReadonlySet<Indicator['code']> = new Set([
  'sessions_decline',
  'key_actions_decline',
]);

export default function AccountPage() {
  const [{ id, metric }, set] = useParams(ACCOUNT_PARAMS);
  const account = useAccount(id || null);
  // One frame in every state, so its heading (a retry's focus target) is never remounted.
  return (
    <Frame
      page={account.data ? (account.data.account_name ?? account.data.account_id) : t('Account')}
      asWritten={account.data !== undefined}
    >
      <Body id={id} account={account} metric={metric} onMetric={(next) => set({ metric: next })} />
    </Frame>
  );
}

function Body({
  id,
  account,
  metric,
  onMetric,
}: {
  id: string;
  account: ReturnType<typeof useAccount>;
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
}) {
  if (!id) {
    return (
      <>
        <EmptyState title={t('No account chosen')}>
          {t('Open an account from the list to see its signals, evidence and history.')}
        </EmptyState>
        <BackToList />
      </>
    );
  }
  if (account.isPending) {
    return <Skeleton label={t('Loading the account')} rows={4} rowHeight={110} />;
  }
  if (account.isError) {
    const missing = account.error instanceof ApiError && account.error.status === 404;
    return (
      <>
        {missing ? (
          <EmptyState title={t('There is no such account')}>
            {t('The synthetic dataset has no account with this ID.')}
          </EmptyState>
        ) : (
          <ErrorState onRetry={() => void account.refetch()} focusTo={TITLE_ID}>
            {t(COPY.accountFailed)}
          </ErrorState>
        )}
        <BackToList />
      </>
    );
  }
  return <Detail data={account.data} metric={metric} onMetric={onMetric} />;
}

function Frame({
  page,
  asWritten,
  children,
}: {
  page: string;
  /** ``page`` is the account's own name or ID, never translated. */
  asWritten: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <Header section={t(SECTION)} page={page} pageAsWritten={asWritten}>
        <ButtonLink to="/v2/accounts" variant="secondary" size="sm" className={styles.headerAction}>
          <icons.arrowLeft size={14} />
          {t('Back to the accounts')}
        </ButtonLink>
      </Header>
      <Page>
        {/* Without a header (V2.5, release 1) the way back stands above the account. */}
        {releaseOpen(1) && (
          <Link to="/v2/accounts" className={w.back}>
            <span aria-hidden="true">←</span> {t('Accounts')}
          </Link>
        )}
        {/* Where a retry leaves focus: here in every state, so it survives the reload. */}
        <h2 id={TITLE_ID} tabIndex={-1} className="sr">
          {t('Account')}
        </h2>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
        {children}
      </Page>
    </>
  );
}

function BackToList() {
  return (
    <div className={styles.row}>
      <ButtonLink to="/v2/accounts" variant="secondary">
        {t('Back to the accounts')}
      </ButtonLink>
    </div>
  );
}

/** "Renews Oct 31, 2026, in 12 days", from the subscription as the API gave it. */
function renewalLine(sub: AccountDetail['subscription']): string {
  if (sub.renewal_date) {
    const date = shortDate(sub.renewal_date);
    if (sub.days_to_renewal === null) return t('Renews {0}', date);
    if (sub.days_to_renewal === 0) return t('Renews {0}, today', date);
    return t('Renews {0}, in {1}', date, t('{0} {0|day|days}', sub.days_to_renewal));
  }
  if (sub.canceled_at) return t('Canceled {0}', shortDate(sub.canceled_at));
  return t('No renewal date');
}

function Detail({
  data,
  metric,
  onMetric,
}: {
  data: AccountDetail;
  metric: HistoryMetric;
  onMetric: (metric: HistoryMetric) => void;
}) {
  const { subscription: sub, latest, assessment } = data;
  const step = nextStep(data.next_step_context, assessment, sub.status);
  const profile = [latest.segment, latest.company_size_band, latest.industry].filter(Boolean);
  // The renewal line takes the colour of the API's own renewal signal, if it gave one.
  const renewal = assessment.indicators.find((i) => i.code === 'renewal_due')?.severity;
  return (
    <>
      <div className={w.hero}>
        <div className={w.heroMain}>
          <p className={w.eyebrow}>
            {t.rich(
              'Synthetic account · {0}',
              <span key="id" className={w.heroId} translate="no">
                {data.account_id}
              </span>,
            )}
            <CopyId id={data.account_id} />
          </p>
          <h1 className={w.heroTitle} translate="no">
            {data.account_name ?? data.account_id}
          </h1>
          <p className={styles.row}>
            <LevelBadge level={assessment.level} />
            <span className={w.status} data-status={sub.status}>
              {t(STATUS_LABEL[sub.status])}
            </span>
            {profile.length > 0 && (
              <span className={w.profile} translate="no">
                {profile.join(' · ')}
              </span>
            )}
          </p>
        </div>
        <div className={w.heroSide}>
          <span className={w.pairLabel}>{t('MRR · {=0}', sub.currency)}</span>
          <span className={w.amountLarge}>{amount(sub.mrr, sub.currency)}</span>
          <span className={cx(w.cardSub, w.renewalLine)} data-level={renewal}>
            {renewalLine(sub)}
          </span>
        </div>
      </div>
      <DatasetBanner dataset={data.dataset} />

      {/* Tinted by the account's level, as in the artboard: where to start, never why. */}
      <div role="note" className={w.lookFirst} data-level={assessment.level ?? 'not_assessed'}>
        <span className={w.lookIcon} aria-hidden="true">
          <icons.search size={15} />
        </span>
        <p className={w.lookText}>
          <strong>{t('Where to look first.')}</strong> <span lang={step.lang}>{step.text}</span>
        </p>
      </div>

      <div className={styles.grid2}>
        <Card titleId="subscription-title">
          <CardHeader id="subscription-title" title={t('Subscription')} />
          <dl className={styles.facts}>
            <Fact term={t('Status')}>{t(STATUS_LABEL[sub.status])}</Fact>
            <Fact term="MRR">{amount(sub.mrr, sub.currency)}</Fact>
            <Fact term={t('Customer since')}>
              {sub.customer_since ? shortDate(sub.customer_since) : '—'}
              {sub.tenure_days !== null && (
                <span className={styles.cellNote}>{t('{0} {0|day|days}', sub.tenure_days)}</span>
              )}
            </Fact>
            <Fact term={t('Renewal')}>
              {sub.renewal_date ? shortDate(sub.renewal_date) : '—'}
              {sub.days_to_renewal !== null && (
                <span className={styles.cellNote}>
                  {sub.days_to_renewal === 0
                    ? t('today')
                    : t('in {0} {0|day|days}', sub.days_to_renewal)}
                </span>
              )}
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
          </dl>
        </Card>
        <Card titleId="latest-title">
          <CardHeader
            id="latest-title"
            title={t('Latest snapshot')}
            subtitle={longDate(latest.as_of_date)}
          />
          <dl className={styles.facts}>
            <Fact term={t('Active users')}>{maybe(latest.active_users)}</Fact>
            <Fact term={t('Seats purchased')}>{maybe(latest.seats_purchased)}</Fact>
            <Fact term={t('Sessions, 30 days')}>{maybe(latest.sessions_30d)}</Fact>
            <Fact term={t('Key actions, 30 days')}>{maybe(latest.key_actions_30d)}</Fact>
            <Fact term={t('Last activity')}>
              {latest.last_activity_at ? shortDate(latest.last_activity_at) : '—'}
            </Fact>
            <Fact term={t('Company')}>
              <span translate="no">
                {[latest.company_size_band, latest.industry].filter(Boolean).join(' · ') || '—'}
              </span>
            </Fact>
          </dl>
          {typeof latest.active_users === 'number' &&
            typeof latest.seats_purchased === 'number' &&
            latest.seats_purchased > 0 && (
              <Coverage users={latest.active_users} seats={latest.seats_purchased} />
            )}
        </Card>
      </div>

      <AssessmentCard assessment={assessment} />
      <AccountTasks accountId={data.account_id} />
      <HistoryChart data={data} metric={metric} onMetric={onMetric} />
      <SyntheticNote />
      <Notes notes={data.notes} />
      <BackToList />
    </>
  );
}

/** Active users against purchased seats: the API's two counts, drawn as one bar. */
function Coverage({ users, seats }: { users: number; seats: number }) {
  return (
    <div className={w.coverage}>
      <div className={w.coverageHead}>
        <span>{t('Active users of purchased seats')}</span>
        <span className={styles.mono}>{t('{0} of {1}', users, seats)}</span>
      </div>
      <svg
        aria-hidden="true"
        className={w.coverageBar}
        viewBox="0 0 100 6"
        preserveAspectRatio="none"
      >
        <rect width="100" height="6" className={w.track} />
        <rect width={Math.min(100, (users / seats) * 100)} height="6" className={w.coverageFill} />
      </svg>
    </div>
  );
}

function AssessmentCard({ assessment }: { assessment: Assessment }) {
  const asOf = longDate(assessment.as_of_date);
  // The rules' version is an identifier: kept as the API wrote it.
  const version = <span translate="no">{assessment.method_version}</span>;
  return (
    <Card titleId="assessment-title">
      <CardHeader
        id="assessment-title"
        title={t('Why this level')}
        subtitle={
          assessment.trend_compared_with
            ? t.rich(
                'Rules {=0}, as of {1}, trends compared with {2}',
                version,
                asOf,
                shortDate(assessment.trend_compared_with),
              )
            : t.rich('Rules {=0}, as of {1}', version, asOf)
        }
      />
      {assessment.eligibility === 'not_assessed' ? (
        <div className={w.unassessed}>
          <LevelBadge level={null} />
          <p className={styles.body}>
            <strong>{t('Not assessed.')}</strong>{' '}
            {assessment.not_assessed_reason && <ApiText text={assessment.not_assessed_reason} />}
          </p>
        </div>
      ) : assessment.indicators.length === 0 ? (
        <p className={styles.body}>{t('No rule found a signal on this snapshot.')}</p>
      ) : (
        <ul aria-label={t('Signals')} className={w.signals}>
          {assessment.indicators.map((indicator) => (
            <Signal key={indicator.code} indicator={indicator} />
          ))}
        </ul>
      )}
      {assessment.rules_not_applied.length > 0 && (
        <div className={styles.stack}>
          <p className={styles.legend}>{t('Rules that could not be applied')}</p>
          <ul aria-label={t('Rules not applied')} className={styles.list}>
            {assessment.rules_not_applied.map((r) => (
              <li key={r.rule}>
                <span className={styles.mono} translate="no">
                  {r.rule}
                </span>
                : <ApiText text={r.reason} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/** An evidence value: a count in the language's digits, a date written out, else as sent. */
function evidenceValue(value: number | string): string {
  if (typeof value === 'number') return count(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? shortDate(value) : value;
}

function Signal({ indicator }: { indicator: Indicator }) {
  const title = signalTitle(indicator);
  const shown = observedText(indicator);
  const said = explanation(indicator);
  return (
    <li className={w.signal} data-level={indicator.severity} data-rise="">
      <div className={styles.row}>
        <LevelBadge level={indicator.severity} />
        <span className={styles.strong}>{title}</span>
        {shown !== null && <span className={cx(styles.mono, w.observed)}>{shown}</span>}
      </div>
      <p className={styles.body} lang={said.lang}>
        {said.text}
      </p>
      {DECLINES.has(indicator.code) ? (
        <Decline indicator={indicator} />
      ) : indicator.unit !== null ? (
        // A threshold band needs the thresholds as numbers; the response states them only
        // in the rule's words (E-7), so the band is not drawn and the rule below says it.
        <p className={w.thresholdNote}>
          {t('The thresholds this value is held to are stated in the rule below.')}
        </p>
      ) : null}
      {indicator.evidence.length > 0 && (
        <dl className={w.evidence} aria-label={t('Evidence: {0}', title)}>
          {indicator.evidence.map((e) => (
            <div key={`${e.field}-${e.as_of_date}`}>
              <dt>
                <span translate="no">{e.field}</span> · {shortDate(e.as_of_date)}
              </dt>
              <dd translate="no">{evidenceValue(e.value)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className={styles.muted}>
        {t.rich(
          'Rule: {0} · observed on {1}{2}',
          <ApiText key="rule" text={indicator.rule} />,
          shortDate(indicator.observed_on),
          indicator.compared_with
            ? t(', compared with {0}', shortDate(indicator.compared_with))
            : '',
        )}
      </p>
    </li>
  );
}

/** A decline's two counts, the earlier period's and the latest, as the evidence gives them. */
function Decline({ indicator }: { indicator: Indicator }) {
  const [before, after] = indicator.evidence;
  if (!before || !after || typeof before.value !== 'number' || typeof after.value !== 'number') {
    return null;
  }
  const top = Math.max(before.value, after.value, 1);
  const metric =
    indicator.code === 'sessions_decline' ? 'Sessions, 30 days' : 'Key actions, 30 days';
  const bars = [before, after] as const;
  return (
    <div
      role="img"
      aria-label={t('{0} fell from {1} to {2}', t(metric), before.value, after.value)}
      className={w.decline}
    >
      {bars.map((e, i) => (
        <div key={e.as_of_date} className={w.declineRow} aria-hidden="true">
          <span className={w.declineDate}>{shortDate(e.as_of_date)}</span>
          <svg className={w.declineBar} viewBox="0 0 100 8" preserveAspectRatio="none">
            <rect width="100" height="8" className={w.track} />
            <rect
              width={((e.value as number) / top) * 100}
              height="8"
              className={i === 0 ? w.declineBefore : w.declineAfter}
              data-level={indicator.severity}
            />
          </svg>
          <span className={styles.mono}>{count(e.value as number)}</span>
        </div>
      ))}
    </div>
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

function maybe(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : count(value);
}
