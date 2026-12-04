/**
 * The explorer's sentences that depend on the data. Every figure in them is
 * the API's, and a claim is made only when the figures support it: a band
 * "tops out below the threshold" only when its top is below it. Formatting
 * only: nothing here computes a statistic.
 */
import type {
  CustomerPage,
  Direction,
  ExplainResponse,
  Explanation,
  ModelInfo,
  SortKey,
} from '../../api/queries';
import { bandTop } from '../../lib/bands';
import { cut, pct, probabilityPct } from '../../lib/format';
import type { Filters, IdleReason } from './explorer';
import { t, tMany } from './messages';

type Summary = CustomerPage['summary'];
type RiskBand = NonNullable<ModelInfo['risk_bands']>[number];

/**
 * The page's lede: the book's size (from the API; ``undefined`` while it
 * loads, ``null`` if it could not be loaded) and whose outcomes it shows
 * (``undefined`` until the API has said whether they are withheld). When
 * every outcome is withheld the lede ends on "Observed outcomes are
 * withheld:" and the page shows the API's reason after it, as the API wrote it.
 */
export function lede(
  total: number | null | undefined,
  withheld: string | null | undefined,
  synthetic = false,
): string {
  // Generated customers have no outcome to show or withhold: the note above says so.
  if (synthetic) {
    return total === null
      ? t('All synthetic demo customers with their served probability.')
      : t('All {0} synthetic demo customers with their served probability.', total ?? '…');
  }
  const rows =
    total === null
      ? t('All rows with their served probability.')
      : t('All {0} rows with their served probability.', total ?? '…');
  if (withheld === undefined) return rows;
  return withheld
    ? `${rows} ${t('Observed outcomes are withheld:')}`
    : `${rows} ${t("Outcomes appear for train and validation customers only; the test partition's are withheld.")}`;
}

/** The observed-churn tile: train and validation outcomes only, and never for fewer than 20. */
export function observedTile(
  summary: Summary,
  withheld: string | null,
  synthetic = false,
): { value: string; sub: string } {
  // Nothing was observed of a generated customer: the tile never shows a rate for them.
  if (synthetic) return { value: '—', sub: t('synthetic customers have no outcome') };
  if (withheld) return { value: t('Withheld'), sub: t('outcomes not shown') };
  if (summary.customers === 0) return { value: '—', sub: t('nobody in the selection') };
  const observed = summary.observed;
  if (observed === null) return { value: '—', sub: t('test outcomes withheld') };
  if (observed.rate === null || observed.churned === null) {
    return { value: '—', sub: t('fewer than 20 with outcomes') };
  }
  return {
    value: pct(observed.rate),
    sub: t('{0} of {1} train + val', observed.churned, observed.customers),
  };
}

const PARTITION_NAME = { train: 'Train', validation: 'Validation', test: 'Test' } as const;

interface HintInput {
  filters: Filters;
  idle: IdleReason;
  /** The served risk bands, once ``/api/model-info`` has answered. */
  bands: readonly RiskBand[] | undefined;
  threshold: number | undefined;
  withheld: string | null;
}

/** Why nothing matches, in terms of the filters and the served bands. */
export function emptyHint({ filters, idle, bands, threshold, withheld }: HintInput): string {
  if (idle === 'no-band') return t('No band is selected.');
  if (idle === 'tenure') return t('The minimum tenure is above the maximum.');
  if (withheld && filters.part) {
    return t(
      "No customer's partition could be verified, so none is listed under {0}.",
      t(PARTITION_NAME[filters.part]),
    );
  }
  const only =
    filters.bands.length === 1 ? bands?.find((b) => b.name === filters.bands[0]) : undefined;
  if (only && threshold !== undefined) {
    // A band holds its lower bound, not its upper one (the top band's stored
    // bound is above 1, so it holds 1): it has nobody flagged only when its
    // upper bound is at or below the threshold.
    if (filters.flagged === 'true' && only.max <= threshold) {
      return only.max < threshold
        ? t(
            '{0} tops out at {1}, below the {2} threshold, so nobody in it is flagged.',
            t.known(only.name),
            cut(bandTop(only)),
            cut(threshold),
          )
        : t(
            '{0} stops short of {1}, the threshold, so nobody in it is flagged.',
            t.known(only.name),
            cut(threshold),
          );
    }
    if (filters.flagged === 'false' && only.min >= threshold) {
      return only.min > threshold
        ? t(
            '{0} starts at {1}, above the {2} threshold, so everyone in it is flagged.',
            t.known(only.name),
            cut(only.min),
            cut(threshold),
          )
        : t(
            '{0} starts at {1}, the threshold, so everyone in it is flagged.',
            t.known(only.name),
            cut(threshold),
          );
    }
  }
  return t('Loosen a filter or clear the ID search.');
}

/** "Showing 1–15 of 7,043", and how to open a row while none is open. */
export function pageNote(page: CustomerPage, shown: number, open: boolean): string {
  if (page.total === 0) return t('No rows');
  const first = (page.page - 1) * page.page_size + 1;
  const range = t('Showing {0}–{1} of {2}', first, first + shown - 1, page.total);
  return open ? range : `${range} · ${t('select a row to open its profile and explanation')}`;
}

/** What a screen reader hears once the selection's figures are in. */
export function selectionStatus(summary: Summary): string {
  return t(
    '{0} {0|customer matches|customers match}, {1} flagged.',
    summary.customers,
    summary.flagged,
  );
}

const SORT_NAME: Record<SortKey, string> = {
  id: 'customer ID',
  probability: 'probability',
  tenure: 'tenure',
  monthly: 'monthly charges',
  at_risk: 'at risk',
};

/**
 * The list's order, as the address asks the API for it: the server sorts and
 * pages every row, so this only names the order it was asked for.
 */
export function sortNote(sort: SortKey, dir: Direction): string {
  const way =
    sort === 'id'
      ? dir === 'asc'
        ? 'A to Z'
        : 'Z to A'
      : dir === 'desc'
        ? 'highest first'
        : 'lowest first';
  return t('Sorted by {0}, {1}, by the API', t(SORT_NAME[sort]), t(way));
}

export function exportLabel(total: number | undefined): string {
  if (total === undefined) return t('Export rows');
  return t('Export {0} {0|row|rows}', total);
}

/** The flag filter's caption: the served threshold, once it is known. */
export function flagCaption(threshold: number | undefined): string {
  return threshold === undefined ? t('Flag') : t('Decision at {0}', cut(threshold));
}

/** The flagged tile: the customers of a selection, so in Russian a plural ("Отмечены"). */
export function flaggedLabel(threshold: number | undefined): string {
  return threshold === undefined ? tMany('Flagged') : tMany('Flagged at {0}', cut(threshold));
}

/** "base 26.5% → 80.3%": from the model's average to this customer. */
export function explanationMeta(explanation: Explanation): string {
  return t(
    'base {0} → {1}',
    pct(explanation.base_value),
    probabilityPct(explanation.churn_probability),
  );
}

/** How the server computed the attributions, in its own figures. */
export function explanationNote(response: ExplainResponse): string {
  return t(
    "Percentage points against the model's average over {0} training customers; orange raises, blue lowers. Computed on the server with {1} feature orderings. Model attributions, not causal effects.",
    response.background_customers,
    response.permutations,
  );
}
