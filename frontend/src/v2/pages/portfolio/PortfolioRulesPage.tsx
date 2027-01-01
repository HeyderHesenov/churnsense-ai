/**
 * Portfolio, V2.5 release 1 (``/v2/portfolio``): what the rules see in the paying accounts,
 * what those pay in each currency, which renew soon, and the rules themselves. Every figure
 * is the summary's (``GET /api/v2/portfolio/summary``). The currency chosen at the top
 * concerns the top alone: the summary counts renewals and rules over every currency, and
 * those two parts say so.
 */
import { param, useParams } from '../../../app/params';
import { Link } from '../../../app/router';
import { V25_HISTORY } from '../../../app/words';
import { Header } from '../../../components/shell/Header';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Disclosure } from '../../../components/ui/Disclosure';
import { Page } from '../../../components/ui/Page';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Skeleton } from '../../../components/ui/States';
import { TermTip } from '../../../components/ui/TermTip';
import { Segmented } from '../../../components/ui/Toggle';
import { cx } from '../../../lib/style';
import { usePortfolioSummary, type PortfolioSummary } from '../../api';
import { LEVEL_LABEL, SECTION } from '../../copy';
import { byAccounts } from '../../currencies';
import { count, longDate, shortDate } from '../../format';
import { ApiText, LevelBadge, Notes } from '../../parts';
import { FIRST_WEEK } from '../../weekly';
import { SIGNAL_TITLE } from '../workbench/signals';
import { Dots } from './Dots';
import { barWidth, LEVELS, perDot, rankedRules, type LevelKey } from './figures';
import { t } from './messages';
import { Money } from './Money';
import styles from './Portfolio.module.css';

const TITLE_ID = 'portfolio-title';

/** The currency of the top part in the address: one of the summary's, or all of them. */
const PARAMS = { currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }) };

/** What the API's definitions are called, by key; an unknown key is shown as it is. */
const DEFINITION_TERM: Readonly<Record<string, string>> = {
  active_mrr: 'Active MRR',
  exposed_mrr: 'Exposed MRR',
  currency: 'Currency',
};

export default function PortfolioRulesPage() {
  const summary = usePortfolioSummary();
  const { data } = summary;
  return (
    <>
      <Header section={t(SECTION)} page={t('Portfolio')} />
      <Page>
        <div className={styles.top}>
          <PageHeader
            title={
              <span id={TITLE_ID} tabIndex={-1}>
                {t('Portfolio')}
              </span>
            }
          >
            {t('What the rules see now, and what the accounts pay.')}
          </PageHeader>
          {data && (
            <p role="note" aria-label={t('About this data')} className={styles.data}>
              <span>{t('Synthetic demo data')}</span>
              <span>{t('{0} {0|paying account|paying accounts}', data.eligible_accounts)}</span>
              <span>{longDate(data.dataset.as_of_date)}</span>
            </p>
          )}
        </div>
        {summary.isPending ? (
          <Skeleton
            label={t('Loading the portfolio')}
            rows={5}
            className={cx(styles.loading, V25_HISTORY && styles.many)}
          />
        ) : summary.isError ? (
          <Failed onRetry={() => void summary.refetch()} />
        ) : summary.data.total_accounts === 0 ? (
          <Empty />
        ) : (
          <Loaded data={summary.data} />
        )}
      </Page>
    </>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const retry = () => {
    onRetry();
    // This part goes while the summary is read again; the page's title stays.
    document.getElementById(TITLE_ID)?.focus();
  };
  return (
    <section role="alert" className={styles.failed}>
      <h2 className={styles.ruleTitle}>{t('Something went wrong')}</h2>
      <p>{t('The portfolio could not be loaded. Nothing was changed.')}</p>
      <Button variant="primary" onClick={retry}>
        {t('Try again')}
      </Button>
    </section>
  );
}

function Empty() {
  return (
    <section aria-labelledby="empty-title" className={styles.empty}>
      <h2 id="empty-title" className={styles.title}>
        {t('There is no portfolio yet')}
      </h2>
      <p>
        {t(
          'The data holds no accounts, so the rules have nothing to assess. Data Hub checks an account file and does not save it.',
        )}
      </p>
      <ButtonLink to="/v2/data-hub" variant="primary">
        {t('Open Data Hub')}
      </ButtonLink>
    </section>
  );
}

function Loaded({ data }: { data: PortfolioSummary }) {
  const currencies = byAccounts(data.currencies);
  return (
    <>
      <Seen data={data} codes={currencies.map((c) => c.currency)} />
      <Money currencies={currencies} />
      <Renewals windows={data.renewals} />
      <Rules data={data} />
      <Disclosure summary={t('Definitions and notes')}>
        <Definitions data={data} />
      </Disclosure>
    </>
  );
}

/** The rules' signals among the paying accounts, of every currency or of the one chosen. */
function Seen({ data, codes }: { data: PortfolioSummary; codes: readonly string[] }) {
  const [{ currency }, set] = useParams(PARAMS);
  const chosen = data.currencies.find((c) => c.currency === currency) ?? null;
  const { levels, eligible_accounts: paying } = chosen ?? data;
  const signalled = levels.attention + levels.watch;
  const to = (level: LevelKey | 'not_assessed') =>
    `/v2/accounts?level=${level}${chosen ? `&currency=${chosen.currency}` : ''}`;
  const per = perDot(data.eligible_accounts);
  const ended = data.not_assessed.trial_ended ?? null;
  const figure = <b key="figure">{count(signalled)}</b>;
  return (
    <section aria-labelledby="seen-title" className={styles.seen}>
      <div className={styles.lead}>
        <h2 id="seen-title" aria-live="polite" aria-atomic="true">
          {chosen
            ? t.rich(
                'The rules see a signal in {0} of {1} {1|paying account|paying accounts} in {=2}.',
                figure,
                paying,
                chosen.currency,
              )
            : t.rich(
                'The rules see a signal in {0} of {1} {1|paying account|paying accounts}.',
                figure,
                paying,
              )}
        </h2>
        {codes.length > 1 && (
          <Segmented
            label={t('Currency')}
            value={chosen ? chosen.currency : ''}
            onChange={(next) => set({ currency: next })}
            options={[
              { value: '', label: t('All') },
              ...codes.map((code) => ({ value: code, label: code })),
            ]}
          />
        )}
      </div>
      {paying > 0 && <Dots counts={levels} of={data.eligible_accounts} />}
      <div className={styles.counts}>
        <div role="group" aria-label={t('Accounts by rule level')}>
          {LEVELS.map((level) => (
            <Link key={level} to={to(level)} data-level={level}>
              <b>{count(levels[level])}</b> {t(LEVEL_LABEL[level])}{' '}
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
        {paying > 0 && (
          <span className={styles.small}>
            {per === 1
              ? t('One dot is one account')
              : t('One dot is about {0} {0|account|accounts}', per)}
          </span>
        )}
      </div>
      <p className={styles.small}>
        <Assessed data={data} chosen={chosen} />{' '}
        {chosen
          ? t.rich(
              'Not assessed: {0}.',
              <Link key="list" to={to('not_assessed')}>
                {t('{0} with no paid subscription', chosen.excluded_accounts)}
              </Link>,
            )
          : t.rich(
              ended === null
                ? 'Not assessed: {0} ({1} canceled, {2} paused, {3} on trial).'
                : 'Not assessed: {0} ({1} canceled, {2} whose trial ended, {3} on trial).',
              <Link key="list" to={to('not_assessed')}>
                {t('{0} with no paid subscription', data.excluded_accounts)}
              </Link>,
              data.not_assessed.canceled,
              ended ?? data.not_assessed.paused,
              data.not_assessed.trialing,
            )}
        <TermTip term={t('Assessed')} label={t('What is assessed?')}>
          {t(
            'The rules apply to an account that pays: active or past due. An account that is not assessed is not an account without risk.',
          )}
        </TermTip>
      </p>
    </section>
  );
}

/**
 * Who is assessed, by status. The past due accounts are the ones the rule on a late payment
 * marks, and the rest of the assessed are active: the summary has no split by status of its
 * own, and none for one currency, so there the total stands alone.
 */
function Assessed({
  data,
  chosen,
}: {
  data: PortfolioSummary;
  chosen: PortfolioSummary['currencies'][number] | null;
}) {
  if (chosen) return t('Assessed: the {0} that {0|pays|pay}.', chosen.eligible_accounts);
  const paying = data.eligible_accounts;
  const late = data.rule_counts?.find((rule) => rule.code === 'payment_past_due')?.accounts;
  if (late === undefined) return t('Assessed: the {0} that {0|pays|pay}.', paying);
  return t(
    'Assessed: the {0} that {0|pays|pay} ({1} active, {2} past due).',
    paying,
    paying - late,
    late,
  );
}

/** A length beside the longest of its group; the figure it draws stands next to it. */
function Bar({ value, longest }: { value: number; longest: number }) {
  return (
    <svg aria-hidden="true" className={styles.bar}>
      <rect width={barWidth(value, longest)} height="100%" rx="4" />
    </svg>
  );
}

/** The windows of the rule on renewals: the API's counts, over every currency. */
function Renewals({ windows }: { windows: PortfolioSummary['renewals'] }) {
  const longest = Math.max(0, ...windows.map((window) => window.accounts));
  return (
    <section aria-labelledby="renewals-title" className={styles.renewals}>
      <div>
        <h2 id="renewals-title" className={styles.title}>
          {t('Upcoming renewals')}
        </h2>
        <p className={styles.sub}>{t('Paying accounts that renew soon, across all currencies.')}</p>
        <ButtonLink to="/v2/accounts?sort=renewal_asc" variant="secondary">
          {t('Accounts by nearest renewal')} <span aria-hidden="true">→</span>
        </ButtonLink>
      </div>
      {windows.length === 0 ? (
        <p className={styles.sub}>{t('No assessed account renews within a rule window.')}</p>
      ) : (
        <ul aria-label={t('Renewal windows')} className={styles.windows}>
          {windows.map((window) => (
            <li key={window.from_days} data-level={window.severity}>
              <b>{count(window.accounts)}</b>
              <span>
                <LevelBadge level={window.severity} />
                <span className={styles.small}>
                  {t('renew in {0} to {1} days', window.from_days, window.to_days)}
                </span>
              </span>
              <Bar value={window.accounts} longest={longest} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The rules by how many accounts each marks. An account may be under several: no sum of them. */
function Rules({ data }: { data: PortfolioSummary }) {
  const rules = rankedRules(data);
  const longest = Math.max(0, ...rules.map((rule) => rule.accounts ?? 0));
  return (
    <section aria-labelledby="rules-title" className={styles.rules}>
      <div className={styles.rulesHead}>
        <div className={styles.named}>
          <h2 id="rules-title" className={styles.ruleTitle}>
            {t('How accounts are assessed')}
          </h2>
          <TermTip term={t('Level')} label={t('What is a level?')}>
            {t(
              'Any attention signal makes the account Attention. Otherwise any watch signal makes it Watch. Otherwise it is No signals. The levels come from these rules.',
            )}
          </TermTip>
        </div>
        <p className={styles.sub}>
          {rules.some((rule) => rule.accounts !== undefined)
            ? t(
                'Each rule, and how many accounts it flags across all currencies. Open one to read it.',
              )
            : t('Open a rule to read it.')}
        </p>
      </div>
      <ul aria-label={t('Rules')}>
        {rules.map(({ code, text, accounts }) => (
          <li key={code}>
            <Disclosure
              row
              summary={
                <span className={styles.rule}>
                  <b>{t(SIGNAL_TITLE[code])}</b>
                  {accounts !== undefined && (
                    <>
                      <Bar value={accounts} longest={longest} />
                      <b>
                        <span aria-hidden="true">{count(accounts)}</span>
                        <span className="sr">{t('{0} {0|account|accounts}', accounts)}</span>
                      </b>
                    </>
                  )}
                </span>
              }
            >
              <p className={styles.ruleText}>
                <ApiText text={text} />
              </p>
            </Disclosure>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Why so many renew at once: most of them joined where the generated history begins. */
function FirstWeek({ of: week }: { of: NonNullable<PortfolioSummary['first_week_renewals']> }) {
  return (
    <div>
      <dt>{t('Renewals of the first week')}</dt>
      <dd>
        {t(
          'Of the {0} {0|account|accounts} that {0|renews|renew} within {1} days, {2} joined in one week, {3} to {4}.',
          week.of,
          week.to_days,
          week.accounts,
          shortDate(week.joined_from),
          shortDate(week.joined_to),
        )}{' '}
        {t(FIRST_WEEK)}
      </dd>
    </div>
  );
}

/** What the API says about its figures and its method, in its words. */
function Definitions({ data }: { data: PortfolioSummary }) {
  const { method_version, statement } = data.methodology;
  return (
    <div className={styles.definitions}>
      <dl>
        {Object.entries(data.definitions).map(([term, meaning]) => (
          <div key={term}>
            <dt>{DEFINITION_TERM[term] ? t(DEFINITION_TERM[term]) : term.replaceAll('_', ' ')}</dt>
            <dd>
              <ApiText text={meaning} />
            </dd>
          </div>
        ))}
        {V25_HISTORY && data.first_week_renewals && <FirstWeek of={data.first_week_renewals} />}
        <div>
          <dt>
            {t.rich(
              '{=0} · rules',
              <span key="version" translate="no">
                {method_version}
              </span>,
            )}
          </dt>
          <dd>
            <ApiText text={statement} />
          </dd>
        </div>
      </dl>
      <Notes notes={data.notes} />
    </div>
  );
}
