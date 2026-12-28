/**
 * Accounts, V2.5 release 1 (``/v2/accounts``): whom to call first, what the rules see there,
 * and whether the account has a task already. The list, its order, its headings and their
 * counts are the API's (``GET /api/v2/accounts``), the five counts at the top the summary's
 * (``GET /api/v2/portfolio/summary``), the tasks the workspace's. The accounts are public:
 * they are read whatever becomes of the workspace, and never wait for it.
 */
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ApiError } from '../../../api/client';
import { useParams, type SetParams } from '../../../app/params';
import { useSettledDraft } from '../../../app/useSettledDraft';
import { Header } from '../../../components/shell/Header';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Disclosure } from '../../../components/ui/Disclosure';
import { Page } from '../../../components/ui/Page';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Pagination } from '../../../components/ui/Pagination';
import { Skeleton } from '../../../components/ui/States';
import { Segmented, ToggleChip } from '../../../components/ui/Toggle';
import { useSearchKey } from '../../../lib/searchKey';
import { cx } from '../../../lib/style';
import {
  useAccounts,
  usePortfolioSummary,
  type AccountPage as Listing,
  type PortfolioSummary,
} from '../../api';
import { LEVEL_LABEL, SECTION, STATUS_LABEL } from '../../copy';
import { STATUSES } from '../../fields';
import { V2_PUBLIC } from '../../flag';
import { count, longDate } from '../../format';
import { DatasetBanner, Notes, Refusal } from '../../parts';
import { usePlanning } from '../../workflow/plan/offer';
import { WorkspaceNotices } from '../../workflow/plan/WorkspaceNotices';
import styles from './Accounts.module.css';
import { Dot } from './Dot';
import { List } from './List';
import { t } from './messages';
import {
  hiddenFilters,
  LEVELS,
  LIST_PARAMS,
  listQuery,
  orderOf,
  viewOf,
  VIEWS,
  type LevelKey,
  type Order,
  type State,
} from './state';

type SetState = SetParams<typeof LIST_PARAMS>;

const TITLE_ID = 'accounts-title';
const PAGE_SIZES = [10, 25, 50, 100] as const;
const WINDOWS = [30, 60, 90, 180, 366] as const;
/** Two of the demo's accounts, by ID and by name: what the search box takes. */
const EXAMPLE = ['DEMO-ACC-000188', 'Copper Works'] as const;

const ORDER_LABEL: Readonly<Record<Order, string>> = {
  call_order: 'Call order',
  renewal_asc: 'Renewal',
  mrr_desc: 'MRR',
  priority: 'Priority',
};
const ORDER_LINE: Readonly<Record<Order, string>> = {
  call_order:
    'Attention first: a close renewal with another signal, then a late payment, then a close renewal alone.',
  priority: 'Rules level first, then the nearest renewal.',
  renewal_asc: 'Nearest renewal first.',
  mrr_desc: 'Highest MRR first, in one currency.',
};

export default function AccountsRulesPage() {
  const [state, set] = useParams(LIST_PARAMS);
  const listing = useAccounts(listQuery(state));
  const summary = usePortfolioSummary();
  const planning = usePlanning();
  const clear = () =>
    set({
      level: [],
      status: [],
      currency: '',
      segment: '',
      renewal_within_days: null,
      q: '',
      sort: state.sort === 'mrr_desc' ? null : state.sort,
      page: 1,
    });
  return (
    <>
      <Header section={t(SECTION)} page={t('Accounts')} />
      <Page>
        <div className={styles.top}>
          <PageHeader
            title={
              <span id={TITLE_ID} tabIndex={-1}>
                {t('Accounts')}
              </span>
            }
          >
            {t('Who needs a call first, and what the rules see there.')}
          </PageHeader>
          <p role="note" aria-label={t('About this data')} className={styles.data}>
            {/* Told in one piece: a line that grew would move its own beginning. */}
            {summary.data && (
              <>
                <span>{t('Synthetic demo data')}</span>
                <span>
                  {t('{0} {0|paying account|paying accounts}', summary.data.eligible_accounts)}
                </span>
                <span>{longDate(summary.data.dataset.as_of_date)}</span>
              </>
            )}
          </p>
        </div>
        <WorkspaceNotices planning={planning} />
        <Views state={state} set={set} summary={summary.data} />
        <Filters state={state} set={set} summary={summary.data} />
        {listing.isPending ? (
          <Skeleton label={t('Loading the accounts')} rows={2} className={styles.loading} />
        ) : listing.isError ? (
          <Failed error={listing.error} onRetry={() => void listing.refetch()} onClear={clear} />
        ) : listing.data.dataset.accounts === 0 ? (
          <NoData />
        ) : listing.data.total === 0 ? (
          <NoMatch state={state} all={listing.data.dataset.accounts} onClear={clear} />
        ) : (
          <>
            <List
              listing={listing.data}
              stale={listing.isPlaceholderData}
              planning={planning}
              lines={<Lines listing={listing.data} currency={state.currency} />}
              onClear={isFiltered(state) ? clear : null}
              footer={<Footer listing={listing.data} set={set} />}
            />
            <Disclosure summary={t('About this list')}>
              <div className={styles.about}>
                <Notes notes={listing.data.notes} />
                {/* Only here in the local preview, whose About page does not name the generator. */}
                {!V2_PUBLIC && <DatasetBanner dataset={listing.data.dataset} />}
              </div>
            </Disclosure>
          </>
        )}
      </Page>
    </>
  );
}

function isFiltered(state: State): boolean {
  return (
    state.level.length + state.status.length > 0 ||
    Boolean(state.currency || state.segment || state.q) ||
    state.renewal_within_days !== null
  );
}

/** Five ways to look at the list. Each sets the keys of its view and leaves the other filters. */
function Views({
  state,
  set,
  summary,
}: {
  state: State;
  set: SetState;
  summary: PortfolioSummary | undefined;
}) {
  const shown = viewOf(state);
  return (
    <div role="group" aria-label={t('View')} className={styles.views}>
      {VIEWS.map((view) => {
        const number = summary && view.count(summary);
        return (
          <button
            key={view.id}
            type="button"
            aria-pressed={view === shown}
            onClick={() => {
              if (view !== shown) set({ ...view.keys, page: 1 });
            }}
          >
            {/* Its place is kept while the count is not known, and when it cannot be. */}
            <span className={styles.number}>{number === undefined ? '' : count(number)}</span>
            <span className={styles.name}>{t(view.title)}</span>
            <span className={styles.line}>{t(view.line)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Filters({
  state,
  set,
  summary,
}: {
  state: State;
  set: SetState;
  summary: PortfolioSummary | undefined;
}) {
  const [open, setOpen] = useState(false);
  const more = useId();
  const on = hiddenFilters(state);
  const order = orderOf(state);
  const orders: Order[] = ['call_order', 'renewal_asc', 'mrr_desc'];
  // The order of the page before this one: only for an address that asks for it.
  if (state.sort === 'priority') orders.push('priority');
  const currencies = summary?.currencies.map((c) => c.currency) ?? [];
  if (state.currency && !currencies.includes(state.currency)) currencies.push(state.currency);
  return (
    <section aria-label={t('Filters')} className={styles.filters}>
      <div className={styles.controls}>
        <Search value={state.q} onSettle={(q) => set({ q, page: 1 })} />
        <Labelled label={t('Currency')} className={styles.currency}>
          <Segmented
            label={t('Currency')}
            value={state.currency}
            onChange={(currency) =>
              set({
                currency,
                page: 1,
                sort: !currency && state.sort === 'mrr_desc' ? null : state.sort,
              })
            }
            options={[
              { value: '', label: t('All') },
              ...currencies.map((c) => ({ value: c, label: c })),
            ]}
          />
        </Labelled>
        <Labelled label={t('Order')}>
          <Segmented
            label={t('Order')}
            value={order}
            onChange={(next) => set({ sort: next === 'call_order' ? null : next, page: 1 })}
            options={orders.map((value) => ({
              value,
              label: value === 'mrr_desc' ? 'MRR' : t(ORDER_LABEL[value]),
              disabled: value === 'mrr_desc' && !state.currency,
            }))}
          />
        </Labelled>
        <Button aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}>
          {open
            ? on > 0
              ? t('Fewer filters ({0} on)', on)
              : t('Fewer filters')
            : on > 0
              ? t('More filters ({0} on)', on)
              : t('More filters')}
        </Button>
      </div>
      <div id={more} hidden={!open} className={styles.more}>
        {open && <MoreFilters state={state} set={set} summary={summary} />}
      </div>
    </section>
  );
}

function MoreFilters({
  state,
  set,
  summary,
}: {
  state: State;
  set: SetState;
  summary: PortfolioSummary | undefined;
}) {
  const { currency } = state;
  const levels = levelCounts(summary, currency);
  // The summary counts statuses only for the accounts it does not assess, and only overall.
  const notAssessed = currency ? undefined : summary?.not_assessed;
  const toggle = <T extends string>(chosen: readonly T[], value: T): T[] =>
    chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
  const days = state.renewal_within_days;
  return (
    <>
      <div className={styles.controls}>
        <Labelled label={t('Renews within')}>
          <Segmented
            label={t('Renews within')}
            value={days === null ? '' : String(days)}
            onChange={(next) =>
              set({ renewal_within_days: next === '' ? null : Number(next), page: 1 })
            }
            options={[
              { value: '', label: t('Any time') },
              ...windowsWith(days).map((d) => ({
                value: String(d),
                label: t('{0} {0|day|days}', d),
              })),
            ]}
          />
        </Labelled>
        <SegmentField value={state.segment} onSettle={(segment) => set({ segment, page: 1 })} />
      </div>
      <div className={styles.controls}>
        <Labelled label={t('Rules level')}>
          <span role="group" aria-label={t('Rules level')} className={styles.chips}>
            {LEVELS.map((level) => (
              <ToggleChip
                key={level}
                pressed={state.level.includes(level)}
                onToggle={() => set({ level: toggle(state.level, level), page: 1 })}
                {...(levels ? { count: count(levels[level]) } : {})}
              >
                <Dot level={level} />
                {t(LEVEL_LABEL[level])}
              </ToggleChip>
            ))}
          </span>
        </Labelled>
        <Labelled label={t('Status')}>
          <span role="group" aria-label={t('Status')} className={styles.chips}>
            {STATUSES.map((status) => {
              const n =
                status === 'active' || status === 'past_due' ? undefined : notAssessed?.[status];
              return (
                <ToggleChip
                  key={status}
                  pressed={state.status.includes(status)}
                  onToggle={() => set({ status: toggle(state.status, status), page: 1 })}
                  {...(n === undefined ? {} : { count: count(n) })}
                >
                  {t(STATUS_LABEL[status])}
                </ToggleChip>
              );
            })}
          </span>
        </Labelled>
      </div>
      {levels && (
        <p className={styles.small}>
          {currency
            ? t('Level counts are of all accounts in {=0}, before any other filter.', currency)
            : t(
                'Level counts are of all accounts, before any other filter. Statuses are counted only where the rules do not assess.',
              )}
        </p>
      )}
    </>
  );
}

/** The summary's counts for the level chips: of all accounts, or of one currency's. */
function levelCounts(
  summary: PortfolioSummary | undefined,
  currency: string,
): Record<LevelKey, number> | null {
  if (!summary) return null;
  if (!currency) return { ...summary.levels, not_assessed: summary.excluded_accounts };
  const c = summary.currencies.find((entry) => entry.currency === currency);
  return c ? { ...c.levels, not_assessed: c.excluded_accounts } : null;
}

/** The usual windows, and the address's own if it is another. */
function windowsWith(days: number | null): number[] {
  const windows: number[] = [...WINDOWS];
  if (days !== null && !windows.includes(days)) windows.push(days);
  return windows.sort((a, b) => a - b);
}

/** A control under its visible name. The control says the same name to a screen reader. */
function Labelled({
  label,
  className,
  children,
}: {
  label: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <span className={cx(styles.field, className)}>
      <span aria-hidden="true">{label}</span>
      {children}
    </span>
  );
}

/** Typed text settles for a moment before it reaches the address, and so the request. */
function Search({ value, onSettle }: { value: string; onSettle: (q: string) => void }) {
  const [text, setText] = useSettledDraft(value, (q) => onSettle(q.trim()));
  const box = useRef<HTMLSpanElement>(null);
  useSearchKey(box);
  return (
    <TextField
      box={box}
      className={styles.search}
      label={t('Search ID or name')}
      type="search"
      maxLength={100}
      placeholder={t('{=0} or {=1}', ...EXAMPLE)}
      value={text}
      onChange={setText}
    />
  );
}

/** The segment name the API filters by (any letter case), written once typing pauses. */
function SegmentField({ value, onSettle }: { value: string; onSettle: (value: string) => void }) {
  const [text, setText] = useSettledDraft(value, (next) => onSettle(next.trim()));
  return (
    <TextField
      label={t('Segment (whole name, any case)')}
      type="text"
      maxLength={64}
      placeholder={t('e.g. {=0}', 'Enterprise')}
      value={text}
      onChange={setText}
    />
  );
}

function TextField({
  box,
  className,
  label,
  onChange,
  ...input
}: {
  box?: RefObject<HTMLSpanElement | null>;
  className?: string | undefined;
  label: string;
  type: 'search' | 'text';
  maxLength: number;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <span ref={box} className={cx(styles.field, className)}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        autoComplete="off"
        spellCheck={false}
        {...input}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

/** What the list says of itself: its order, and the day its days are counted from. */
function Lines({ listing, currency }: { listing: Listing; currency: string }) {
  return (
    <>
      <p className={styles.small}>
        {t(ORDER_LINE[listing.sort])}
        {!currency && ` ${t('Choose a currency to order by amount.')}`}
      </p>
      <p className={styles.small}>
        {t(
          'Days to renewal are counted from {0}, the date of the data.',
          longDate(listing.dataset.as_of_date),
        )}
      </p>
    </>
  );
}

function Footer({ listing, set }: { listing: Listing; set: SetState }) {
  return (
    <Pagination
      page={listing.page}
      pages={listing.pages}
      onPage={(page) => set({ page })}
      note={t('The counts in the five cards are of all accounts, before any filter.')}
      pageSize={{
        value: listing.page_size,
        options: PAGE_SIZES,
        onChange: (page_size) => set({ page_size, page: 1 }),
        segmented: true,
      }}
    />
  );
}

function Failed({
  error,
  onRetry,
  onClear,
}: {
  error: Error;
  onRetry: () => void;
  onClear: () => void;
}) {
  const refused = error instanceof ApiError && error.status === 422;
  return (
    <section role="alert" className={styles.failed}>
      <h2>{refused ? t('The server refused these filters.') : t('Something went wrong')}</h2>
      {refused ? (
        <>
          <Refusal error={error} fallback={null} />
          <Button onClick={onClear}>{t('Clear the filters')}</Button>
        </>
      ) : (
        <>
          <p>{t('The accounts could not be loaded. Nothing was changed.')}</p>
          <Button
            variant="primary"
            onClick={() => {
              onRetry();
              // This part goes while the list is read again; the page's title stays.
              document.getElementById(TITLE_ID)?.focus();
            }}
          >
            {t('Try again')}
          </Button>
        </>
      )}
    </section>
  );
}

function NoData() {
  return (
    <section aria-labelledby="empty-title" className={styles.failed}>
      <h2 id="empty-title">{t('No accounts yet')}</h2>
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

function NoMatch({ state, all, onClear }: { state: State; all: number; onClear: () => void }) {
  const view = viewOf(state);
  return (
    <section role="status" className={styles.empty}>
      <h2>{t('No account matches')}</h2>
      <p>
        {view && view.id !== 'all'
          ? t(
              'No account under “{0}” matches every filter chosen. Another view may have it.',
              t(view.title),
            )
          : t('None of the {0} accounts match every filter chosen.', all)}
      </p>
      <Button
        onClick={() => {
          onClear();
          document.getElementById(TITLE_ID)?.focus();
        }}
      >
        {t('Clear the filters')}
      </Button>
    </section>
  );
}
