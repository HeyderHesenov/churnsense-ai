/**
 * Portfolio (M2): ``GET /api/v2/portfolio/summary`` of the synthetic dataset.
 * Counts by rule level and status, MRR per currency, renewals in the rule
 * windows and the rules themselves - each as the API computed it. The bars
 * are drawn from the API's counts; nothing on the page adds, converts or
 * divides an amount.
 */
import { useId, useState } from 'react';
import { param, useParams } from '../../app/params';
import { Link } from '../../app/router';
import { icons } from '../../components/icons';
import { Header } from '../../components/shell/Header';
import { ButtonLink } from '../../components/ui/Button';
import { CountUp } from '../../components/ui/CountUp';
import { InfoNote } from '../../components/ui/InfoNote';
import { Page } from '../../components/ui/Page';
import { PageHeader } from '../../components/ui/PageHeader';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { Segmented } from '../../components/ui/Toggle';
import { cx } from '../../lib/style';
import { usePortfolioSummary, type CurrencySummary, type PortfolioSummary } from '../api';
import { EXPOSED_MRR, LEVEL_LABEL, SECTION, STATUS_LABEL } from '../copy';
import { COPY } from '../profile';
import { amount, count } from '../format';
import { ApiText, DatasetBanner, LevelBadge, Notes, SyntheticNote } from '../parts';
import styles from '../V2.module.css';
import { t } from './workbench/messages';
import w from './workbench/Workbench.module.css';

const TITLE_ID = 'portfolio-title';
const LEVELS = ['attention', 'watch', 'no_signals', 'not_assessed'] as const;
type LevelKey = (typeof LEVELS)[number];
const NOT_ASSESSED = ['trialing', 'paused', 'canceled'] as const;

/** A count as it is drawn while counting up: whole numbers only, the last frame the API's. */
const whole = (value: number): string => count(Math.round(value));

/** The level chart's currency in the address: one of the summary's, or all of them. */
const PORTFOLIO_PARAMS = {
  currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }),
};

/** What the API's definitions are called, by key; an unknown key is shown as it is. */
const DEFINITION_TERM: Readonly<Record<string, string>> = {
  active_mrr: 'Active MRR',
  exposed_mrr: 'Exposed MRR',
  currency: 'Currency',
};

export default function PortfolioPage() {
  const summary = usePortfolioSummary();
  return (
    <>
      <Header section={t(SECTION)} page={t('Portfolio')}>
        <ButtonLink
          to="/v2/accounts?sort=renewal_asc"
          variant="secondary"
          size="sm"
          className={styles.headerAction}
        >
          {t('Accounts by nearest renewal')}
          <icons.arrowRight size={14} />
        </ButtonLink>
      </Header>
      <Page>
        <PageHeader eyebrow={t('Synthetic demo · rules, not a model')} title={t('Portfolio')}>
          {t(
            'Where attention sits in a generated SaaS portfolio: accounts by rule level, upcoming renewals, and the recurring revenue of each level in each currency.',
          )}
        </PageHeader>
        <h2 id={TITLE_ID} tabIndex={-1} className="sr">
          {t('Portfolio summary')}
        </h2>
        {summary.isPending ? (
          <Skeleton label={t('Loading the portfolio')} rows={4} rowHeight={96} />
        ) : summary.isError ? (
          <ErrorState onRetry={() => void summary.refetch()} focusTo={TITLE_ID}>
            {t(COPY.summaryFailed)}
          </ErrorState>
        ) : (
          <Summary data={summary.data} />
        )}
      </Page>
    </>
  );
}

function Summary({ data }: { data: PortfolioSummary }) {
  return (
    <>
      <DatasetBanner dataset={data.dataset} />
      <SyntheticNote />
      <div className={w.bento}>
        <LevelCard data={data} />
        <AssessedCard data={data} />
      </div>
      <Currencies currencies={data.currencies} />
      <div className={w.bento}>
        <Renewals data={data} />
        <Rules data={data} />
      </div>
      <section aria-labelledby="definitions-title" className={w.card} data-rise="">
        <h2 id="definitions-title" className={w.cardTitle}>
          {t('Definitions and notes')}
        </h2>
        <dl className={w.definitions}>
          {Object.entries(data.definitions).map(([term, meaning]) => (
            <div key={term}>
              <dt>
                {DEFINITION_TERM[term] ? t(DEFINITION_TERM[term]) : term.replaceAll('_', ' ')}
              </dt>
              <dd>
                <ApiText text={meaning} />
              </dd>
            </div>
          ))}
        </dl>
        <Notes notes={data.notes} />
      </section>
    </>
  );
}

/** The accounts by rule level: one bar drawn from the API's counts, each level a way into the list. */
function LevelCard({ data }: { data: PortfolioSummary }) {
  const [{ currency }, set] = useParams(PORTFOLIO_PARAMS);
  // The level a reader points at: its segment and row stay lit, the others dim. A row in
  // keyboard focus also shows its segment's bubble, as a pointer over the segment does.
  const [lit, setLit] = useState<{ level: LevelKey; focus: boolean } | null>(null);
  const chosen = data.currencies.find((c) => c.currency === currency) ?? null;
  const total = chosen ? chosen.accounts : data.total_accounts;
  const eligible = chosen ? chosen.eligible_accounts : data.eligible_accounts;
  const levels = chosen ? chosen.levels : data.levels;
  const counts: Record<LevelKey, number> = {
    ...levels,
    not_assessed: chosen ? chosen.excluded_accounts : data.excluded_accounts,
  };
  const sub = (level: LevelKey): string => {
    if (level !== 'not_assessed') return t('assessed accounts');
    if (chosen) return t('trialing, paused or canceled');
    return t(
      '{0} trialing · {1} paused · {2} canceled',
      data.not_assessed.trialing,
      data.not_assessed.paused,
      data.not_assessed.canceled,
    );
  };
  const to = (level: LevelKey) =>
    `/v2/accounts?level=${level}${chosen ? `&currency=${encodeURIComponent(chosen.currency)}` : ''}`;
  const label = t(
    'Attention {0}, Watch {1}, No signals {2}, Not assessed {3}',
    counts.attention,
    counts.watch,
    counts.no_signals,
    counts.not_assessed,
  );
  return (
    <section aria-labelledby="levels-title" className={cx(w.card, w.wide)} data-rise="">
      <div className={w.cardHead}>
        <div>
          <h2 id="levels-title" className={w.cardTitle}>
            {t('Accounts by rule level')}
          </h2>
          <p className={w.cardSub}>
            {chosen
              ? t('Accounts billed in {=0} only. Counts, never amounts.', chosen.currency)
              : t('Every account of the dataset, counted once. Counts, never amounts.')}
          </p>
        </div>
        {data.currencies.length > 1 && (
          <Segmented
            label={t('Currency')}
            small
            value={chosen ? chosen.currency : ''}
            onChange={(next) => set({ currency: next })}
            options={[
              { value: '', label: t('All') },
              ...data.currencies.map((c) => ({ value: c.currency, label: c.currency })),
            ]}
          />
        )}
      </div>
      <p className={w.total}>
        <span className={w.totalValue}>
          <CountUp value={total} format={whole} />
        </span>
        <span className={w.totalSub}>
          {chosen ? t('accounts in {=0}', chosen.currency) : t('accounts in the dataset')}
        </span>
      </p>
      <StackBar counts={counts} total={total} lit={lit} onLight={setLit} label={label} />
      <div role="group" aria-label={t('Accounts by rule level')} className={w.levelRows}>
        {LEVELS.map((level) => (
          <Link
            key={level}
            to={to(level)}
            className={w.levelRow}
            data-dim={lit !== null && lit.level !== level}
            onMouseEnter={() => setLit({ level, focus: false })}
            onMouseLeave={() => setLit(null)}
            onFocus={() => setLit({ level, focus: true })}
            onBlur={() => setLit(null)}
          >
            <span className={w.swatch} data-level={level} aria-hidden="true" />
            <span className={w.levelText}>
              <span className={styles.strong}>{t(LEVEL_LABEL[level])}</span>
              <span className={w.levelSub}>{sub(level)}</span>
            </span>
            <span className={w.levelCount}>
              <CountUp value={counts[level]} format={whole} />
            </span>
            <span aria-hidden="true" className={w.arrow}>
              →
            </span>
          </Link>
        ))}
      </div>
      <p className={w.foot}>
        {t(
          '{0} {0|account|accounts} are assessed (active or past due). Trialing, paused and canceled accounts are not assessed, never shown as accounts without risk.',
          eligible,
        )}
      </p>
    </section>
  );
}

/**
 * One bar of four levels, each as wide as its count's share of ``total``: drawing only, from
 * the API's own counts. The level a reader points at - a segment, or its row - keeps its
 * colour while the others dim, and a bubble over the bar gives its count (DESIGN_PROMPT §6.1),
 * at the bar's start, middle or end, whichever is nearest the segment: V2 sets no inline style,
 * so the bubble is placed by attribute. The bar's name says every count for a screen reader.
 */
function StackBar({
  counts,
  total,
  lit,
  onLight,
  label,
}: {
  counts: Record<LevelKey, number>;
  total: number;
  lit: { level: LevelKey; focus: boolean } | null;
  onLight: (lit: { level: LevelKey; focus: boolean } | null) => void;
  label: string;
}) {
  const hatch = useId();
  if (total <= 0) return null;
  // Each segment starts where the one before it ends: drawing positions from the API's own
  // counts over the API's own total, built without reassigning anything during render.
  const segments = LEVELS.reduce<readonly { level: LevelKey; x: number; width: number }[]>(
    (drawn, level) => {
      const before = drawn.at(-1);
      const x = before ? before.x + before.width : 0;
      return [...drawn, { level, x, width: (counts[level] / total) * 100 }];
    },
    [],
  );
  const shown = lit ? segments.find((segment) => segment.level === lit.level) : undefined;
  const middle = shown ? shown.x + shown.width / 2 : 50;
  return (
    <div
      className={w.stackFrame}
      data-tip={
        shown
          ? t('{0}: {1} of {2}', t(LEVEL_LABEL[shown.level]), counts[shown.level], total)
          : undefined
      }
      // Shown while a segment or its row is lit; hover and focus elsewhere add nothing.
      data-tip-show={shown !== undefined}
      data-tip-at={middle < 34 ? 'start' : middle > 66 ? 'end' : undefined}
    >
      <svg
        role="img"
        aria-label={label}
        className={w.stack}
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        data-grow="x"
      >
        <defs>
          <Hatch id={hatch} />
        </defs>
        {segments.map(({ level, x: from, width }) => (
          <rect
            key={level}
            x={from}
            y={0}
            width={width}
            height={10}
            className={w.segment}
            data-level={level}
            data-dim={lit !== null && lit.level !== level}
            fill={level === 'not_assessed' ? `url(#${hatch})` : undefined}
            onMouseEnter={() => onLight({ level, focus: false })}
            onMouseLeave={() => onLight(null)}
          />
        ))}
      </svg>
    </div>
  );
}

/** The dashed fill of "Not assessed": no level was given. */
function Hatch({ id }: { id: string }) {
  return (
    <pattern
      id={id}
      width="4"
      height="4"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width="4" height="4" className={w.hatchBack} />
      <rect width="2" height="4" className={w.hatchLine} />
    </pattern>
  );
}

/** Who the rules assess: the API's eligible and excluded counts, and the excluded by status. */
function AssessedCard({ data }: { data: PortfolioSummary }) {
  const hatch = useId();
  return (
    <section aria-labelledby="assessed-title" className={cx(w.card, w.narrow)} data-rise="">
      <div>
        <h2 id="assessed-title" className={w.cardTitle}>
          {t('Who is assessed')}
        </h2>
        <p className={w.cardSub}>
          {t('The rules apply to an active paid subscription: active or past due.')}
        </p>
      </div>
      <div className={w.pair}>
        <div className={w.pairTile} data-kind="assessed">
          <span className={w.pairLabel}>{t('Assessed')}</span>
          <span className={w.pairValue}>
            <CountUp value={data.eligible_accounts} format={whole} />
          </span>
          <span className={w.pairSub}>{t('active or past due')}</span>
        </div>
        <div className={w.pairTile} data-kind="not_assessed">
          <span className={w.pairLabel}>{t(LEVEL_LABEL.not_assessed)}</span>
          <span className={w.pairValue}>
            <CountUp value={data.excluded_accounts} format={whole} />
          </span>
          <span className={w.pairSub}>{t('no active paid subscription')}</span>
        </div>
      </div>
      <dl className={w.statusBars}>
        {NOT_ASSESSED.map((status) => (
          <div key={status}>
            <dt>{t(STATUS_LABEL[status])}</dt>
            <dd>
              <svg
                aria-hidden="true"
                className={w.statusBar}
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
              >
                <defs>
                  <Hatch id={`${hatch}-${status}`} />
                </defs>
                <rect width="100" height="8" className={w.track} />
                {data.excluded_accounts > 0 && (
                  <rect
                    width={(data.not_assessed[status] / data.excluded_accounts) * 100}
                    height="8"
                    fill={`url(#${hatch}-${status})`}
                  />
                )}
              </svg>
              <span className={w.statusCount}>{count(data.not_assessed[status])}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className={w.note}>
        {t.rich(
          'Trialing, paused and canceled accounts are not assessed: the rules apply to accounts with an active paid subscription, so these are {0}.',
          <strong key="risk">{t('not accounts without risk')}</strong>,
        )}
      </p>
    </section>
  );
}

/** One card per currency, each with its own amounts as the API wrote them: never added together. */
function Currencies({ currencies }: { currencies: readonly CurrencySummary[] }) {
  return (
    <section aria-labelledby="currencies-title" className={w.section}>
      <div className={w.cardHead}>
        <div>
          <h2 id="currencies-title" className={w.cardTitle}>
            {t('Monthly recurring revenue by currency')}
          </h2>
          <p className={w.cardSub}>
            {t(
              'Each currency on its own card. Amounts in two currencies are never added together.',
            )}
          </p>
        </div>
        <ul className={w.legend} aria-label={t('Levels')}>
          {(['attention', 'watch', 'no_signals'] as const).map((level) => (
            <li key={level}>
              <span className={w.swatch} data-level={level} aria-hidden="true" />
              {t(LEVEL_LABEL[level])}
            </li>
          ))}
        </ul>
      </div>
      {currencies.length === 0 ? (
        <p className={styles.muted}>{t('No account holds recurring revenue.')}</p>
      ) : (
        <div className={w.currencyGrid}>
          {currencies.map((c) => (
            <CurrencyCard key={c.currency} c={c} />
          ))}
        </div>
      )}
      <InfoNote title={t('What exposed MRR means.')}>{t(EXPOSED_MRR)}</InfoNote>
    </section>
  );
}

function CurrencyCard({ c }: { c: CurrencySummary }) {
  const rows = [
    { level: 'attention', label: 'Attention MRR', value: c.attention_mrr, n: c.levels.attention },
    { level: 'watch', label: 'Watch MRR', value: c.watch_mrr, n: c.levels.watch },
    {
      level: 'no_signals',
      label: 'No-signals MRR',
      value: c.no_signals_mrr,
      n: c.levels.no_signals,
    },
  ] as const;
  return (
    <article
      aria-label={t('{=0} recurring revenue', c.currency)}
      className={w.currency}
      data-rise=""
    >
      <div className={w.currencyHead}>
        <span className={w.currencyCode} translate="no">
          {c.currency}
        </span>
        <span className={w.cardSub}>{t('{0} {0|account|accounts}', c.accounts)}</span>
        <span className={cx(w.cardSub, w.push)}>
          {t('{0} assessed · {1} not', c.eligible_accounts, c.excluded_accounts)}
        </span>
      </div>
      <div>
        <div className={w.pairLabel}>{t('Active MRR')}</div>
        <div className={w.amountLarge}>{amount(c.active_mrr, c.currency)}</div>
      </div>
      <dl className={w.mrrRows}>
        {rows.map((row) => (
          <div key={row.level}>
            <dt>
              <span className={w.swatch} data-level={row.level} aria-hidden="true" />
              {t(row.label)}
              <span className={w.mrrCount}> · {t('{0} {0|account|accounts}', row.n)}</span>
            </dt>
            <dd>{amount(row.value, c.currency)}</dd>
          </div>
        ))}
      </dl>
      <div className={w.exposed}>
        <span>{t('Exposed MRR')}</span>
        <span className={w.exposedValue}>{amount(c.exposed_mrr, c.currency)}</span>
      </div>
    </article>
  );
}

/** The renewal windows of the rules: the API's counts, not amounts. */
function Renewals({ data }: { data: PortfolioSummary }) {
  return (
    <section aria-labelledby="renewals-title" className={cx(w.card, w.narrow)} data-rise="">
      <div>
        <h2 id="renewals-title" className={w.cardTitle}>
          {t('Upcoming renewals')}
        </h2>
        <p className={w.cardSub}>
          {t('Assessed accounts renewing within each rule window: counts, not amounts.')}
        </p>
      </div>
      {data.renewals.length === 0 ? (
        <p className={styles.muted}>{t('No assessed account renews within a rule window.')}</p>
      ) : (
        <ul className={w.windows} aria-label={t('Renewal windows')}>
          {data.renewals.map((window) => (
            <li
              key={`${String(window.from_days)}-${String(window.to_days)}`}
              className={w.window}
              data-level={window.severity}
            >
              <LevelBadge level={window.severity} />
              <span className={w.windowCount}>
                {t('{0} {0|account|accounts}', window.accounts)}
              </span>
              <span className={w.cardSub}>
                {t('{0}–{1} days to renewal', window.from_days, window.to_days)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.row}>
        <ButtonLink to="/v2/accounts?sort=renewal_asc" variant="secondary" size="sm">
          {t('Accounts by nearest renewal')}
        </ButtonLink>
      </div>
    </section>
  );
}

/** The rules, as the API states them, and how they make a level. */
function Rules({ data }: { data: PortfolioSummary }) {
  const { methodology } = data;
  return (
    <section aria-labelledby="rules-title" className={cx(w.card, w.wide)} data-rise="">
      <div className={w.cardHead}>
        <h2 id="rules-title" className={w.cardTitle}>
          {t('How accounts are assessed')}
        </h2>
        <span className={w.method}>
          {t.rich(
            '{=0} · rules',
            <span key="version" translate="no">
              {methodology.method_version}
            </span>,
          )}
        </span>
      </div>
      <p className={styles.body}>
        <ApiText text={methodology.statement} />
      </p>
      <ul aria-label={t('Rules')} className={w.rules}>
        {methodology.rules.map((rule) => (
          <li key={rule.code}>
            <span className={styles.mono} translate="no">
              {rule.code}
            </span>
            <span>
              <ApiText text={rule.rule} />
            </span>
          </li>
        ))}
      </ul>
      <p className={w.foot}>
        {t(
          'Any attention signal makes the account Attention; otherwise any watch signal makes it Watch; otherwise No signals.',
        )}
      </p>
    </section>
  );
}
