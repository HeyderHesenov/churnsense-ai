/**
 * The retention queue: flagged customers, most monthly revenue at risk first.
 *
 * Its filters and page live in the address. A selection lives in memory (up
 * to 200 customers, the export's limit); its total is the server's, so the
 * browser sums nothing. A page's attributions come from one explanation
 * request for its eight customers.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { exportUrl } from '../../api/client';
import {
  explanationsKey,
  useCustomers,
  useExplanations,
  type CustomerRow,
  type DataSource,
  type Explanation,
  type Overview,
} from '../../api/queries';
import type { SetParams } from '../../app/params';
import { Link } from '../../app/router';
import { icons } from '../../components/icons';
import {
  AttributionChip,
  BandLabel,
  OutcomePill,
  ProbabilityMeter,
} from '../../components/ui/Badges';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { nextSort, SortHeader } from '../../components/ui/SortHeader';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { CardHeader } from '../../components/ui/Surface';
import { RemovableChip, ToggleChip } from '../../components/ui/Toggle';
import type { BandName } from '../../lib/bands';
import { cents, cut, int } from '../../lib/format';
import { SyntheticTag, useDataSource } from '../../components/ui/DataSourceNote';
import { CHIP, isFeature, partitionOptions, profile } from '../../lib/labels';
import { ServerText } from '../../components/ui/ServerText';
import { cx } from '../../lib/style';
import {
  chipBands,
  defaultBands,
  MAX_SELECTED,
  PAGE_SIZE,
  queueQuery,
  select,
  toggleBand,
  type QUEUE_PARAMS,
  type QueueState,
} from './queue';
import { allFlaggedLink, bandName, unflaggedNote } from './copy';
import { t } from './messages';
import styles from './RetentionQueue.module.css';

/** The queue's heading: where the reader continues when its controls go away. */
export const QUEUE_TITLE_ID = 'queue-title';
const SCROLL_HINT_ID = 'queue-scroll-hint';
/** How long a page of rows must stay before its explanation is asked for (see ``useAskedIds``). */
export const SETTLE_MS = 300;

type Column = QueueState['sort'];
const DEFAULT_DIRECTION = {
  probability: 'desc',
  tenure: 'asc',
  monthly: 'desc',
  at_risk: 'desc',
} as const;

interface RetentionQueueProps {
  book: Overview;
  state: QueueState;
  set: SetParams<typeof QUEUE_PARAMS>;
}

/**
 * What the queue asks, and of whom. Where the service lists generated customers,
 * its own sentence about their figures follows the question.
 */
function queueSubtitle(source: DataSource | null) {
  const question = t('Which flagged customers carry the most monthly revenue at risk?');
  return source?.customer_records === 'synthetic' ? (
    <>
      {question} <ServerText text={source.figures_note ?? source.title} />
    </>
  ) : (
    `${question} ${t('It is known only for customers recorded active. Test customers stay listed, status unknown: neither confirmed current nor churned.')}`
  );
}

export function RetentionQueue({ book, state, set }: RetentionQueueProps) {
  const source = useDataSource();
  const synthetic = source?.customer_records === 'synthetic';
  const defaults = defaultBands(book);
  const bands = state.bands ?? defaults;
  const listing = useCustomers(queueQuery(state, defaults));
  const page = listing.data;
  // With no band chosen the listing asks nothing, but the chips still say what each
  // would list: the counts do not depend on the bands asked for.
  const scope = useCustomers(
    bands.length > 0
      ? queueQuery(state, defaults)
      : queueQuery({ ...state, bands: null }, defaults),
  );
  const chipCount = (name: string) =>
    scope.data && !scope.isPlaceholderData ? int(scope.data.band_counts[name] ?? 0) : '…';
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const narrowed = state.part !== null || state.q !== '';
  const filtered = state.bands !== null || narrowed;
  // A reset or a cleared search takes its button away: the reader continues at the queue's heading.
  const clear = (changes: Parameters<typeof set>[0]) => {
    set(changes);
    document.getElementById(QUEUE_TITLE_ID)?.focus();
  };
  const reset = () => clear({ bands: null, part: null, q: '', page: 1 });

  const toggle = (ids: readonly string[], on: boolean) => setSelected(select(selected, ids, on));
  const nobodyFlagged = chipBands(book).length === 0 && state.bands === null;
  // Said once the figures are the new ones, never while the last view's stand in.
  const status =
    bands.length === 0
      ? t('No band selected.')
      : page && !listing.isPlaceholderData
        ? t('{0}, in scope.', inScope(page))
        : '';

  return (
    <section
      id="queue"
      aria-labelledby={QUEUE_TITLE_ID}
      aria-busy={listing.isPlaceholderData}
      className={styles.queue}
    >
      <p role="status" className="sr">
        {status}
      </p>
      <div className={styles.inset}>
        <CardHeader
          id={QUEUE_TITLE_ID}
          focusable
          title={
            <>
              {t('Retention queue')} <SyntheticTag />{' '}
              <span className={styles.count}>
                {bands.length === 0
                  ? t('{0} flagged', 0)
                  : page && !listing.isPlaceholderData
                    ? inScope(page)
                    : '…'}
              </span>
            </>
          }
          subtitle={queueSubtitle(source)}
          aside={
            <Link to="/explorer?flagged=true" className={styles.arrowLink}>
              {allFlaggedLink(book.flagged.customers, synthetic)}
              <icons.arrowRight size={14} />
            </Link>
          }
        />
      </div>

      <div className={cx(styles.inset, styles.filters)}>
        <span className={styles.filterLabel}>{t('Band')}</span>
        <div role="group" aria-label={t('Band')} className={styles.chips}>
          {chipBands(book).map((band) => (
            <ToggleChip
              key={band.name}
              band={band.name}
              pressed={bands.includes(band.name)}
              count={chipCount(band.name)}
              onToggle={() => set({ bands: toggleBand(bands, band.name, book), page: 1 })}
            >
              {bandName(band.name)}
            </ToggleChip>
          ))}
        </div>
        {/* Generated customers are in no partition of the dataset: there is nothing to choose. */}
        {!synthetic && (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <Select
              label={t('Partition')}
              value={state.part ?? 'all'}
              options={partitionOptions()}
              onChange={(part) => set({ part: part === 'all' ? null : part, page: 1 })}
            />
          </>
        )}
        {state.q && (
          <RemovableChip label={t('Clear search')} onRemove={() => clear({ q: '', page: 1 })}>
            {t('id ∋ “{=0}”', state.q)}
          </RemovableChip>
        )}
        {filtered && (
          <Button variant="quiet" size="sm" onClick={reset}>
            {t('Reset filters')}
          </Button>
        )}
      </div>

      {selected.size > 0 && <BulkBar selected={selected} onClear={() => setSelected(new Set())} />}

      {nobodyFlagged ? (
        <EmptyState title={t('Nobody is flagged')}>
          {t('No customer reaches the {0} threshold.', cut(book.threshold))}
        </EmptyState>
      ) : bands.length === 0 ? (
        <EmptyState
          title={t('No band selected')}
          action={{ label: t('Reset filters'), onClick: reset }}
        >
          {t('Choose at least one band to see flagged customers.')}
        </EmptyState>
      ) : listing.isPending ? (
        <div className={styles.inset}>
          <Skeleton label={t('Loading the queue')} rows={PAGE_SIZE} rowHeight={44} />
        </div>
      ) : listing.isError || !page ? (
        <div className={styles.inset}>
          <ErrorState inline onRetry={() => void listing.refetch()} focusTo={QUEUE_TITLE_ID}>
            {t('The queue could not be loaded.')}
          </ErrorState>
        </div>
      ) : page.rows.length === 0 ? (
        <EmptyState
          title={emptyTitle(bands, book, narrowed)}
          {...(filtered && { action: { label: t('Reset filters'), onClick: reset } })}
        >
          {emptyBody(bands, book, narrowed)}
        </EmptyState>
      ) : (
        <>
          <Table
            rows={page.rows}
            state={state}
            set={set}
            selected={selected}
            full={selected.size >= MAX_SELECTED}
            onSelect={toggle}
          />
          <Pagination
            page={page.page}
            pages={page.pages}
            onPage={(next) => set({ page: next })}
            note={t(
              'Showing {0}–{1} of {2} flagged',
              (page.page - 1) * page.page_size + 1,
              (page.page - 1) * page.page_size + page.rows.length,
              page.total,
            )}
          />
        </>
      )}
    </section>
  );
}

/** The one band chosen, if it is a band nobody in is flagged. */
function unflaggedBand(bands: readonly BandName[], book: Overview) {
  const only = bands.length === 1 ? book.bands.find((b) => b.name === bands[0]) : undefined;
  return only && only.flagged === 0 ? only : undefined;
}

/** "300 flagged: 225 active, 75 status unknown": the API's counts, never worked out here. */
function inScope(page: { total: number; status_counts: { active: number; unknown: number } }) {
  return t(
    '{0} flagged: {1} active, {2} status unknown',
    page.total,
    page.status_counts.active,
    page.status_counts.unknown,
  );
}

/** The bands chosen, if everyone flagged in them is recorded as churned. */
function churnedBands(bands: readonly BandName[], book: Overview) {
  const chosen = book.bands.filter((b) => bands.includes(b.name as BandName));
  const all =
    chosen.length > 0 &&
    chosen.every((b) => b.flagged_not_churned === 0) &&
    chosen.some((b) => b.flagged > 0);
  return all ? chosen : undefined;
}

function churnedName(chosen: readonly { name: string }[]): string {
  return chosen.length === 1
    ? t('the {0} band', bandName(chosen[0]?.name ?? ''))
    : t(
        'the {0} bands',
        chosen.map((b) => bandName(b.name)).reduce((names, name) => t('{0} and {1}', names, name)),
      );
}

function emptyTitle(bands: readonly BandName[], book: Overview, narrowed: boolean): string {
  // Book-level counts say nothing of a partition or a search: those read as no match.
  const churned = narrowed ? undefined : churnedBands(bands, book);
  if (churned) return t('Everyone flagged in {0} is recorded as churned', churnedName(churned));
  const band = unflaggedBand(bands, book);
  return band
    ? t('Nobody in the {0} band is flagged', bandName(band.name))
    : t('No flagged customer matches');
}

function emptyBody(bands: readonly BandName[], book: Overview, narrowed: boolean): string {
  if (!narrowed && churnedBands(bands, book))
    return t('The explorer still lists them, with their outcomes.');
  const band = unflaggedBand(bands, book);
  if (!band) return t('Try another band, partition or ID; the explorer searches the whole book.');
  return unflaggedNote(band, book.threshold);
}

function BulkBar({ selected, onClear }: { selected: ReadonlySet<string>; onClear: () => void }) {
  const ids = [...selected].sort();
  const summary = useCustomers({ ids, sort: 'id', dir: 'asc', page: 1, page_size: 1 });
  // A total that belongs to the last selection is never shown for this one.
  const atRisk = summary.isPlaceholderData ? undefined : summary.data?.summary.at_risk;
  return (
    <div role="region" aria-label={t('Bulk actions')} className={styles.bulk}>
      <span className={styles.bulkCount}>{t('{0} selected', ids.length)}</span>
      <span className={styles.bulkValue}>
        {atRisk === undefined ? '…' : t('{0} / mo at risk, recorded active', cents(atRisk))}
      </span>
      {ids.length >= MAX_SELECTED && (
        <span className={styles.bulkNote}>{t('The most a selection can hold.')}</span>
      )}
      <span className={styles.spacer} />
      <ButtonLink href={exportUrl({ ids })} download size="sm">
        {t('Export selection')}
      </ButtonLink>
      <Button variant="quiet" size="sm" onClick={onClear}>
        {t('Clear')}
      </Button>
    </div>
  );
}

interface TableProps {
  rows: readonly CustomerRow[];
  state: QueueState;
  set: SetParams<typeof QUEUE_PARAMS>;
  selected: ReadonlySet<string>;
  /** The selection is at its limit: unselected rows cannot join. */
  full: boolean;
  onSelect: (ids: readonly string[], on: boolean) => void;
}

function Table({ rows, state, set, selected, full, onSelect }: TableProps) {
  const ids = rows.map((row) => row.id);
  const asked = useAskedIds(ids);
  // A page's explanation outlives the tab and the page: one leaving mid-request finds it answered on return.
  // Another page or sort while here aborts the old one's request (see useExplanations).
  // While the rows settle nothing is asked for: no answer, so they show as loading, never another page's.
  const explained = useExplanations(asked, { outlive: true });
  const byId = new Map(explained.data?.explanations.map((e) => [e.customer_id, e]));
  const sort = { column: state.sort, dir: state.dir };
  const onSort = (column: Column) => {
    const next = nextSort(sort, column, DEFAULT_DIRECTION);
    set({ sort: next.column, dir: next.dir, page: 1 });
  };
  const all = ids.every((id) => selected.has(id));
  const some = !all && ids.some((id) => selected.has(id));
  const [scroller, sideways, holding] = useSideways<HTMLDivElement>();
  // The box holding the keyboard's focus stays a stop on its path until the focus moves on,
  // even if it stops scrolling meanwhile (a wider window): the reader never loses their place.
  const region = sideways || holding;

  return (
    <>
      {explained.isError && (
        <p role="status" className={cx(styles.inset, styles.notice)}>
          {t('Attributions are unavailable right now.')}
        </p>
      )}
      {sideways && (
        <p id={SCROLL_HINT_ID} className={cx(styles.inset, styles.scrollHint)}>
          <icons.arrowRight size={14} />
          {t(
            'Wider than the screen: scroll sideways for every column, or focus the table and use the arrow keys.',
          )}
        </p>
      )}
      {/* Only while it scrolls is it a stop on the keyboard's path: the arrow keys then move it. */}
      <div
        ref={scroller}
        className={styles.scroll}
        data-sideways={sideways}
        {...(region && {
          role: 'region',
          'aria-label': t('Flagged customers, scrolls sideways'),
          tabIndex: 0,
        })}
        {...(sideways && { 'aria-describedby': SCROLL_HINT_ID })}
      >
        <div role="table" aria-label={t('Flagged customers')} className={styles.table}>
          <div role="rowgroup" className={styles.group}>
            <div role="row" className={cx(styles.row, styles.head)}>
              <div role="columnheader" className={cx(styles.headCell, styles.first)}>
                <PageCheckbox
                  checked={all}
                  mixed={some}
                  // At the limit it can still clear the page; it cannot add to it.
                  disabled={full && !all && !some}
                  onChange={(on) => onSelect(ids, on)}
                />
              </div>
              <div role="columnheader" className={cx(styles.headCell, styles.folds)}>
                {t('Customer')}
              </div>
              <SortHeader
                column="probability"
                label={t('Probability')}
                sort={sort}
                onSort={onSort}
              />
              <div role="columnheader" className={cx(styles.headCell, styles.folds)}>
                {t('Band')}
              </div>
              <SortHeader
                column="tenure"
                label={t('Tenure')}
                sort={sort}
                onSort={onSort}
                align="end"
              />
              <SortHeader
                column="monthly"
                label={t('Monthly')}
                sort={sort}
                onSort={onSort}
                align="end"
              />
              <SortHeader
                column="at_risk"
                label={t('At risk / mo')}
                sort={sort}
                onSort={onSort}
                align="end"
              />
              <div role="columnheader" className={cx(styles.headCell, styles.folds)}>
                {t('Strongest attributions')}
              </div>
              <div role="columnheader" className={cx(styles.headCell, styles.folds)}>
                {t('Outcome')}
              </div>
              <div role="columnheader" className={cx(styles.headCell, styles.last, styles.folds)}>
                <span className="sr">{t('Action')}</span>
              </div>
            </div>
          </div>
          <div role="rowgroup" className={styles.group}>
            {rows.map((row) => (
              <Row
                key={row.id}
                row={row}
                selected={selected.has(row.id)}
                disabled={full && !selected.has(row.id)}
                onSelect={(on) => onSelect([row.id], on)}
                explanation={byId.get(row.id)}
                attributions={
                  explained.isError ? 'failed' : explained.isPending ? 'loading' : 'ready'
                }
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

const NOTHING: readonly string[] = [];

/**
 * The ids to ask explanations for: the rows' own at once when they are the
 * first the table shows, or when their answer is already cached; else nothing
 * until they have stayed ``SETTLE_MS``. Paging or sorting quickly through the
 * queue then asks only for the page the reader stops at, not for each one
 * passed on the way: each would cost the server an explanation either way,
 * aborted or not.
 */
function useAskedIds(ids: readonly string[]): readonly string[] {
  const client = useQueryClient();
  const key = ids.join(',');
  const [settledKey, setSettledKey] = useState(key);
  useEffect(() => {
    if (key === settledKey) return;
    const timer = setTimeout(() => setSettledKey(key), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key, settledKey]);
  if (key === settledKey) return ids;
  return client.getQueryData(explanationsKey(ids)) === undefined ? NOTHING : ids;
}

/**
 * A ref for a box that may scroll sideways; whether it does now (its content
 * wider than itself); and whether the box itself holds the focus. Watched as
 * the box or the table in it resizes (the window, the navigation folding, a
 * page of other rows). Where nothing can be watched it reports no scroll, and
 * the box is as it always was.
 */
function useSideways<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [sideways, setSideways] = useState(false);
  const [holding, setHolding] = useState(false);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    // Focus and blur do not bubble: these hear the box itself, not the controls in it.
    const hold = () => setHolding(true);
    const release = () => setHolding(false);
    box.addEventListener('focus', hold);
    box.addEventListener('blur', release);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => setSideways(box.scrollWidth > box.clientWidth + 1));
    if (observer) {
      observer.observe(box);
      if (box.firstElementChild) observer.observe(box.firstElementChild);
      setSideways(box.scrollWidth > box.clientWidth + 1);
    }
    return () => {
      box.removeEventListener('focus', hold);
      box.removeEventListener('blur', release);
      observer?.disconnect();
    };
  }, []);
  return [ref, sideways, holding] as const;
}

/** "Select all rows on this page", mixed when only some are. */
function PageCheckbox({
  checked,
  mixed,
  disabled,
  onChange,
}: {
  checked: boolean;
  mixed: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={box}
      type="checkbox"
      className={styles.checkbox}
      aria-label={t('Select all rows on this page')}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

/**
 * A figure's column name, shown beside it only where the queue folds into
 * cards and its header row no longer stands above it. Hidden from assistive
 * technology, which reads the column header with every cell either way.
 */
function CellLabel({ children }: { children: string }) {
  return (
    <span className={styles.cellLabel} aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * "Month-to-month · Fiber · E-check", breaking only between its parts: a
 * narrow column wraps it whole part by part, never at a part's own hyphen.
 * The text is the label's, unchanged.
 */
function Profile({ text }: { text: string }) {
  return (
    <span className={styles.profile}>
      {text.split(' · ').map((part, i) => (
        <Fragment key={i}>
          {i > 0 && ' · '}
          <span className={styles.part}>{part}</span>
        </Fragment>
      ))}
    </span>
  );
}

interface RowProps {
  row: CustomerRow;
  selected: boolean;
  disabled: boolean;
  onSelect: (on: boolean) => void;
  explanation: Explanation | undefined;
  attributions: 'loading' | 'ready' | 'failed';
}

function Row({ row, selected, disabled, onSelect, explanation, attributions }: RowProps) {
  const strongest = explanation?.contributions.slice(0, 2) ?? [];
  return (
    <div role="row" className={styles.row} data-selected={selected}>
      <div role="cell" className={cx(styles.cell, styles.first)}>
        <input
          type="checkbox"
          className={styles.checkbox}
          aria-label={t('Select {=0}', row.id)}
          checked={selected}
          disabled={disabled}
          onChange={(event) => onSelect(event.target.checked)}
        />
      </div>
      <div role="cell" className={cx(styles.cell, styles.customer)}>
        <span className={styles.id}>{row.id}</span>
        {row.status === 'unknown' && (
          <span className={styles.statusTag}>{t('Status unknown')}</span>
        )}
        <Profile text={profile(row.contract, row.internet_service, row.payment_method)} />
      </div>
      <div role="cell" className={cx(styles.cell, styles.probability)}>
        <ProbabilityMeter value={row.churn_probability} band={row.risk_band} />
      </div>
      <div role="cell" className={cx(styles.cell, styles.band)}>
        <BandLabel band={row.risk_band} />
      </div>
      <div role="cell" className={cx(styles.cell, styles.number, styles.tenure)}>
        <CellLabel>{t('Tenure')}</CellLabel>
        {t('{0} mo', row.tenure)}
      </div>
      <div role="cell" className={cx(styles.cell, styles.number, styles.monthly)}>
        <CellLabel>{t('Monthly')}</CellLabel>
        {cents(row.monthly_charges)}
      </div>
      <div role="cell" className={cx(styles.cell, styles.number, styles.strong, styles.atRisk)}>
        <CellLabel>{t('At risk / mo')}</CellLabel>
        {row.at_risk === null ? '—' : cents(row.at_risk)}
      </div>
      <div role="cell" className={cx(styles.cell, styles.attributions)}>
        <CellLabel>{t('Strongest attributions')}</CellLabel>
        {attributions === 'loading' ? (
          <>
            <span className={styles.chipSkeleton} aria-hidden="true" />
            <span className={styles.chipSkeleton} aria-hidden="true" />
            <span className="sr">{t('Loading attributions')}</span>
          </>
        ) : strongest.length === 0 ? (
          <span className={styles.none}>—</span>
        ) : (
          strongest.map((c) => (
            <AttributionChip
              key={c.feature}
              label={isFeature(c.feature) ? t(CHIP[c.feature]) : c.label}
              value={c.shap_value}
            />
          ))
        )}
      </div>
      <div role="cell" className={cx(styles.cell, styles.outcome)}>
        <OutcomePill outcome={row.outcome} partition={row.partition} />
      </div>
      <div role="cell" className={cx(styles.cell, styles.number, styles.last)}>
        <Link
          to={`/customer?${new URLSearchParams({ id: row.id }).toString()}`}
          aria-label={t('Explain {=0}', row.id)}
          className={styles.explain}
        >
          {t('Explain')}
        </Link>
      </div>
    </div>
  );
}
