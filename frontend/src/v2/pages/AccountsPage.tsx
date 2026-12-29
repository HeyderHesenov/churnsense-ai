/**
 * Accounts (M2): ``GET /api/v2/accounts``, the synthetic portfolio's accounts
 * filtered, ordered and paged by the API. The filters live in the address, so
 * a view can be linked and Back undoes a change; the order, the levels and
 * every figure are the API's. The chips' counts are the portfolio summary's
 * (``GET /api/v2/portfolio/summary``), never counted here.
 */
/*
 * The account table is laid out as cards in a narrow frame (Workbench.module.css,
 * `.accountsFrame`). A changed `display` drops a table's native semantics in some
 * browsers, so its elements carry their table roles explicitly; the lint rules below
 * call those roles redundant (or wrongly treat table cells as interactive).
 */
/* eslint-disable jsx-a11y-x/no-redundant-roles, jsx-a11y-x/no-interactive-element-to-noninteractive-role */
import { useId, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { param, useParams, type Values } from '../../app/params';
import { Link } from '../../app/router';
import { useSettledDraft } from '../../app/useSettledDraft';
import { Header } from '../../components/shell/Header';
import { SearchField } from '../../components/ui/Field';
import { Page } from '../../components/ui/Page';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { Card } from '../../components/ui/Surface';
import { Segmented, ToggleChip } from '../../components/ui/Toggle';
import { counted } from '../../i18n/translate';
import { cx } from '../../lib/style';
import {
  useAccounts,
  usePortfolioSummary,
  type AccountPage as Listing,
  type AccountQuery,
  type AccountRow,
  type PortfolioSummary,
} from '../api';
import { LEVEL_LABEL, SECTION, STATUS_LABEL } from '../copy';
import { COPY } from '../profile';
import { STATUSES } from '../fields';
import { amount, count, shortDate } from '../format';
import { DatasetBanner, LevelBadge, Notes, Refusal } from '../parts';
import styles from '../V2.module.css';
import { t } from './workbench/messages';
import { explanation, nextStep, signalTitle } from './workbench/signals';
import w from './workbench/Workbench.module.css';

const LEVELS = ['attention', 'watch', 'no_signals', 'not_assessed'] as const;
const SORTS = ['priority', 'renewal_asc', 'mrr_desc'] as const;
const PAGE_SIZES = [10, 25, 50, 100] as const;
const RENEWAL_WINDOWS = [30, 60, 90, 180, 366] as const;
/** Printable text, as the API's search and segment filters require. */
const PRINTABLE = /^[^\p{Cc}]*$/u;
/** Signals shown in a row; the rest are named in the "+N more" chip's tip. */
const SHOWN_SIGNALS = 2;

/** The list's state in the address, held to the bounds the API enforces. */
export const ACCOUNT_PARAMS = {
  level: param.list(LEVELS, [] as readonly (typeof LEVELS)[number][]),
  status: param.list(STATUSES, [] as readonly (typeof STATUSES)[number][]),
  currency: param.text({ pattern: /^[A-Z]{3}$/, maxLength: 3 }),
  segment: param.text({ pattern: PRINTABLE, maxLength: 64 }),
  renewal_within_days: param.optionalInt({ min: 0, max: 366 }),
  q: param.text({ pattern: PRINTABLE, maxLength: 100 }),
  sort: param.choice(SORTS, 'priority'),
  page: param.int({ min: 1, max: 10_000, fallback: 1 }),
  page_size: param.int({ min: 1, max: 100, fallback: 25 }),
};
type State = Values<typeof ACCOUNT_PARAMS>;
type LevelKey = (typeof LEVELS)[number];

/** The orders as the design's segmented control names them; the note below explains each. */
const SORT_LABEL = {
  priority: 'Priority',
  renewal_asc: 'Nearest renewal',
  mrr_desc: 'Highest MRR',
} as const;

/** The caption's second sentence, by the order the API applied: this page asks for no other. */
const ORDER_LINE: Readonly<Partial<Record<Listing['sort'], string>>> = {
  priority:
    'Ordered by priority (rule level, then nearest renewal). Levels, order and amounts are the API’s.',
  renewal_asc: 'Ordered by nearest renewal. Levels, order and amounts are the API’s.',
  mrr_desc: 'Ordered by highest MRR (one currency). Levels, order and amounts are the API’s.',
};

/** The API's query for this state: empty filters left out. */
export function accountQuery(state: State): AccountQuery {
  return {
    ...(state.level.length > 0 && { level: [...state.level] }),
    ...(state.status.length > 0 && { status: [...state.status] }),
    ...(state.currency && { currency: state.currency }),
    ...(state.segment && { segment: state.segment }),
    ...(state.renewal_within_days !== null && { renewal_within_days: state.renewal_within_days }),
    ...(state.q && { q: state.q }),
    sort: state.sort,
    page: state.page,
    page_size: state.page_size,
  };
}

/**
 * The summary's own counts for the level chips: the whole dataset's, or one
 * currency's when one is chosen. Not filtered by anything else.
 */
function levelCounts(
  summary: PortfolioSummary | undefined,
  currency: string,
): Record<LevelKey, number> | null {
  if (!summary) return null;
  if (!currency) return { ...summary.levels, not_assessed: summary.excluded_accounts };
  const c = summary.currencies.find((entry) => entry.currency === currency);
  return c ? { ...c.levels, not_assessed: c.excluded_accounts } : null;
}

const TITLE_ID = 'accounts-title';

export default function AccountsPage() {
  const [state, set] = useParams(ACCOUNT_PARAMS);
  const listing = useAccounts(accountQuery(state));
  const summary = usePortfolioSummary();
  const [search, setSearch] = useSettledDraft(state.q, (q) => set({ q: q.trim(), page: 1 }));
  const filtered =
    state.level.length + state.status.length > 0 ||
    Boolean(state.currency || state.segment || state.q) ||
    state.renewal_within_days !== null;
  const clear = () =>
    set({
      level: [],
      status: [],
      currency: '',
      segment: '',
      renewal_within_days: null,
      q: '',
      sort: state.sort === 'mrr_desc' ? 'priority' : state.sort,
      page: 1,
    });
  const toggle = <T extends string>(chosen: readonly T[], value: T): T[] =>
    chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
  const currencies = summary.data?.currencies.map((c) => c.currency) ?? [];
  if (state.currency && !currencies.includes(state.currency)) currencies.push(state.currency);
  const levels = levelCounts(summary.data, state.currency);
  // The summary counts statuses only for the accounts it does not assess, and only overall.
  const notAssessed = state.currency ? undefined : summary.data?.not_assessed;
  const statusCount = (status: (typeof STATUSES)[number]): string | undefined => {
    if (!notAssessed || (status !== 'trialing' && status !== 'paused' && status !== 'canceled')) {
      return undefined;
    }
    return count(notAssessed[status]);
  };

  return (
    <>
      <Header section={t(SECTION)} page={t('Accounts')} />
      <Page density="dense">
        <PageHeader
          eyebrow={t('Synthetic demo · rules, not a model')}
          title={t('Accounts')}
          size="md"
        >
          {t(
            'The accounts the rules point at first: attention, then watch, then no signals, each with the nearest renewal first. Open an account for its evidence and history.',
          )}
        </PageHeader>
        {listing.data && <DatasetBanner dataset={listing.data.dataset} />}

        <section aria-label={t('Filters')} className={cx(styles.stack, w.filterBar)}>
          <div className={styles.filters}>
            <SearchField
              label={t('Search account ID or name')}
              value={search}
              onChange={setSearch}
              placeholder={t('Search ID or name')}
              maxLength={100}
            />
            <LabelledControl label={t('Currency')}>
              <Segmented
                label={t('Currency')}
                small
                value={state.currency}
                onChange={(currency) =>
                  set({
                    currency,
                    page: 1,
                    sort: !currency && state.sort === 'mrr_desc' ? 'priority' : state.sort,
                  })
                }
                options={[
                  { value: '', label: t('All') },
                  ...currencies.map((c) => ({ value: c, label: c })),
                ]}
              />
            </LabelledControl>
            <LabelledControl label={t('Order')}>
              <Segmented
                label={t('Order')}
                small
                value={state.sort}
                onChange={(sort) => set({ sort, page: 1 })}
                options={SORTS.map((s) => ({
                  value: s,
                  label: t(SORT_LABEL[s]),
                  disabled: s === 'mrr_desc' && !state.currency,
                }))}
              />
            </LabelledControl>
          </div>
          <div className={styles.filters}>
            <LabelledControl label={t('Renewing within')}>
              <Segmented
                label={t('Renewing within')}
                small
                value={state.renewal_within_days === null ? '' : String(state.renewal_within_days)}
                onChange={(days) =>
                  set({ renewal_within_days: days === '' ? null : Number(days), page: 1 })
                }
                options={[
                  { value: '', label: t('Any time') },
                  ...windowsWith(state.renewal_within_days).map((d) => ({
                    value: String(d),
                    label: t('{0} {0|day|days}', d),
                  })),
                ]}
              />
            </LabelledControl>
            <SegmentField value={state.segment} onSettle={(segment) => set({ segment, page: 1 })} />
          </div>
          <div className={w.chipRows}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{t('Rule level')}</legend>
              <div className={cx(styles.chips, w.strip)}>
                {LEVELS.map((level) => (
                  <ToggleChip
                    key={level}
                    pressed={state.level.includes(level)}
                    onToggle={() => set({ level: toggle(state.level, level), page: 1 })}
                    {...(levels ? { count: count(levels[level]) } : {})}
                  >
                    <span className={w.swatch} data-level={level} aria-hidden="true" />
                    {t(LEVEL_LABEL[level])}
                  </ToggleChip>
                ))}
              </div>
            </fieldset>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{t('Status')}</legend>
              <div className={cx(styles.chips, w.strip)}>
                {STATUSES.map((status) => {
                  const n = statusCount(status);
                  return (
                    <ToggleChip
                      key={status}
                      pressed={state.status.includes(status)}
                      onToggle={() => set({ status: toggle(state.status, status), page: 1 })}
                      {...(n === undefined ? {} : { count: n })}
                    >
                      {t(STATUS_LABEL[status])}
                    </ToggleChip>
                  );
                })}
              </div>
            </fieldset>
            {filtered && (
              <button type="button" className={cx(styles.link, w.clearFilters)} onClick={clear}>
                {t('Clear the filters')}
              </button>
            )}
          </div>
          {levels && (
            <p className={styles.muted}>
              {state.currency
                ? t(
                    'Counts are the portfolio summary’s for {=0}, before any other filter.',
                    state.currency,
                  )
                : t(
                    'Counts are the portfolio summary’s: every account in the dataset, before any other filter. Statuses are counted only for the accounts not assessed.',
                  )}
            </p>
          )}
          <p className={styles.muted}>
            {t(
              'Highest MRR orders within one currency only, since amounts in two currencies are not comparable: choose a currency first.',
            )}
          </p>
        </section>

        <h2 id={TITLE_ID} tabIndex={-1} className="sr">
          {t('Account list')}
        </h2>
        {listing.isPending ? (
          <Skeleton label={t('Loading the accounts')} rows={6} rowHeight={48} />
        ) : listing.isError ? (
          listing.error instanceof ApiError && listing.error.status === 422 ? (
            <div role="alert" className={styles.stack}>
              <p className={styles.strong}>{t('The server refused these filters.')}</p>
              <Refusal error={listing.error} fallback={null} />
              <div className={styles.row}>
                <button type="button" className={styles.link} onClick={clear}>
                  {t('Clear the filters')}
                </button>
              </div>
            </div>
          ) : (
            <ErrorState onRetry={() => void listing.refetch()} focusTo={TITLE_ID}>
              {t(COPY.accountsFailed)}
            </ErrorState>
          )
        ) : (
          <Results
            listing={listing.data}
            stale={listing.isPlaceholderData}
            filtered={filtered}
            search={state.q}
            onClear={clear}
            onClearSearch={() => {
              setSearch('');
              set({ q: '', page: 1 });
            }}
            onPage={(page) => set({ page })}
            onPageSize={(page_size) => set({ page_size, page: 1 })}
          />
        )}
      </Page>
    </>
  );
}

/** The usual windows, and the address's own if it is another. */
function windowsWith(days: number | null): number[] {
  const windows: number[] = [...RENEWAL_WINDOWS];
  if (days !== null && !windows.includes(days)) windows.push(days);
  return windows.sort((a, b) => a - b);
}

function Results({
  listing,
  stale,
  filtered,
  search,
  onClear,
  onClearSearch,
  onPage,
  onPageSize,
}: {
  listing: Listing;
  stale: boolean;
  filtered: boolean;
  search: string;
  onClear: () => void;
  onClearSearch: () => void;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  if (listing.total === 0) {
    return (
      <div className={styles.stack}>
        <EmptyState
          title={t('No account matches')}
          {...(filtered ? { action: { label: t('Clear the filters'), onClick: onClear } } : {})}
        >
          {filtered
            ? t(
                'No synthetic account matches every filter chosen.{0}',
                search ? ` ${t('Nothing has “{0}” in its ID or name.', search)}` : '',
              )
            : t('The dataset is empty.')}
        </EmptyState>
        {search && (
          <div className={w.centered}>
            <button type="button" className={styles.link} onClick={onClearSearch}>
              {t('Clear the search')}
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <Card titleId={TITLE_ID} variant="flush">
      <div className={w.tableHead} aria-hidden="true">
        <span className={styles.strong}>{t('{0} {0|account|accounts} match', listing.total)}</span>
        <span className={styles.muted}>{t(ORDER_LINE[listing.sort] ?? '')}</span>
      </div>
      {/* The roles keep the table a table for screen readers where its rows are laid out as
          cards (a narrow frame), since a changed `display` drops the native table semantics. */}
      <div className={cx(styles.tableWrap, w.accountsFrame)} aria-busy={stale}>
        <table role="table" className={cx(styles.table, w.accounts)}>
          {/* Shown above the table as its head line; here for the table's own name. */}
          <caption className="sr">
            {t('{0} {0|account|accounts} match.', listing.total)}{' '}
            {t(ORDER_LINE[listing.sort] ?? '')}
          </caption>
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">
                {t('Account')}
              </th>
              <th scope="col" role="columnheader">
                {t('Level')}
              </th>
              <th scope="col" role="columnheader">
                {t('Signals')}
              </th>
              <th scope="col" role="columnheader">
                {t('Status')}
              </th>
              <th scope="col" role="columnheader" className={styles.num}>
                MRR
              </th>
              <th scope="col" role="columnheader">
                {t('Renewal')}
              </th>
              <th scope="col" role="columnheader">
                {t('Where to look')}
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {listing.rows.map((row) => (
              <Row key={row.account_id} row={row} />
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={listing.page}
        pages={listing.pages}
        onPage={onPage}
        note={t(
          'Page {0} of {1} · {2} {2|account|accounts}',
          listing.page,
          listing.pages,
          listing.total,
        )}
        pageSize={{
          value: listing.page_size,
          options: PAGE_SIZES,
          onChange: onPageSize,
          segmented: true,
        }}
      />
      <div className={styles.inset}>
        <Notes notes={listing.notes} />
      </div>
    </Card>
  );
}

function Row({ row }: { row: AccountRow }) {
  const { indicators } = row.assessment;
  const shown = indicators.slice(0, SHOWN_SIGNALS);
  const rest = indicators.slice(SHOWN_SIGNALS);
  // The renewal is tinted by the API's own renewal signal, if it gave one.
  const renewal = indicators.find((i) => i.code === 'renewal_due')?.severity;
  const step = nextStep(row.next_step_context, row.assessment, row.status);
  return (
    <tr role="row" data-level={row.assessment.level ?? 'not_assessed'}>
      <th scope="row" role="rowheader" className={w.accountCell}>
        <Link
          to={`/v2/account?id=${encodeURIComponent(row.account_id)}`}
          className={`${styles.link} ${styles.strong}`}
        >
          <span translate="no">{row.account_name ?? row.account_id}</span>
        </Link>
        <span className={styles.cellNote}>
          <span className={styles.mono} translate="no">
            {row.account_id}
          </span>
          {row.segment && (
            <>
              {' · '}
              <span translate="no">{row.segment}</span>
            </>
          )}
        </span>
      </th>
      <td role="cell" className={w.levelCell}>
        <LevelBadge level={row.assessment.level} />
      </td>
      <td role="cell" className={w.signalsCell}>
        {indicators.length === 0 ? (
          <span className={styles.muted}>
            {row.assessment.eligibility === 'not_assessed' ? t('Not assessed') : t('None')}
          </span>
        ) : (
          <ul aria-label={t('Signals')} className={w.signalChips}>
            {shown.map((indicator) => {
              const tip = `${t(LEVEL_LABEL[indicator.severity])} · ${explanation(indicator).text}`;
              return (
                <li
                  key={indicator.code}
                  className={w.signalChip}
                  data-level={indicator.severity}
                  data-tip={tip}
                  data-tip-at="start"
                >
                  <span>{signalTitle(indicator)}</span>
                  <span className="sr"> ({tip})</span>
                </li>
              );
            })}
            {rest.length > 0 && (
              <li
                className={w.signalChip}
                data-tip={rest
                  .map((i) => `${t(LEVEL_LABEL[i.severity])} · ${signalTitle(i)}`)
                  .join('\n')}
                data-tip-at="start"
              >
                <span>{t('+{0} more', rest.length)}</span>
                <span className="sr">
                  {' '}
                  ({rest.map((i) => `${t(LEVEL_LABEL[i.severity])} · ${signalTitle(i)}`).join(', ')}
                  )
                </span>
              </li>
            )}
          </ul>
        )}
      </td>
      <td role="cell" className={w.statusCell}>
        {t(STATUS_LABEL[row.status])}
      </td>
      <td role="cell" className={cx(styles.num, w.mrrCell)}>
        {amount(row.mrr, row.currency)}
      </td>
      <td role="cell" className={w.renewalCell} data-level={renewal}>
        <span className={w.renewalDate}>
          {row.renewal_date ? shortDate(row.renewal_date) : '—'}
        </span>
        {row.days_to_renewal !== null && (
          <span className={cx(styles.cellNote, w.due)}>
            {row.days_to_renewal === 0
              ? t('today')
              : t('in {0} {0|day|days}', counted(row.days_to_renewal, count(row.days_to_renewal)))}
          </span>
        )}
      </td>
      <td role="cell" className={cx(styles.context, w.contextCell)}>
        <span lang={step.lang}>{step.text}</span>
      </td>
    </tr>
  );
}

/** A control under its visible name, as the filter bar's fields are. */
function LabelledControl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className={styles.label}>
      {/* The control is named by the same words (aria-label); this is the visible label. */}
      <span aria-hidden="true">{label}</span>
      {children}
    </span>
  );
}

/** The segment name the API filters by (any letter case), written once typing pauses. */
function SegmentField({ value, onSettle }: { value: string; onSettle: (value: string) => void }) {
  const [text, setText] = useSettledDraft(value, (next) => onSettle(next.trim()));
  const id = useId();
  return (
    <span className={styles.label}>
      <label htmlFor={id}>{t('Segment (whole name, any case)')}</label>
      <input
        id={id}
        className={styles.control}
        value={text}
        maxLength={64}
        placeholder={t('e.g. {=0}', 'Enterprise')}
        autoComplete="off"
        onChange={(event) => setText(event.target.value)}
      />
    </span>
  );
}
