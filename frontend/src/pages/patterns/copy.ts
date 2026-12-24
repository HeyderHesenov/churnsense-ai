/**
 * The patterns page's words. Every figure is a served one, formatted; the
 * wording describes observed outcomes in one historical snapshot - never a
 * cause, never a prediction - and says what each comparison is against.
 *
 * Each is put in the reader's language when it is asked for
 * (``messages.ts``); the constants keep the English source.
 */
import type { Schemas } from '../../api/client';
import type { Cell, Segments } from '../../api/queries';
import { language } from '../../i18n/lang';
import { decimal, int, pct, times } from '../../lib/format';
import { level, tenureLevel } from '../../lib/labels';
import { t } from './messages';
import type { Explore, Measure, Scale, View } from './patterns';

export const TITLE = 'Where did churn concentrate, and in which combinations?';

export function lede(minimum: number, withheld = false): string {
  return [
    t('Observed churn in the training partition, by one attribute or two crossed.'),
    t('Validation and test outcomes are not read here. No model output appears on this page.'),
    t(
      "A group of fewer than {0} customers shows its size only on this page, and so does any group whose churn would let a smaller group's be worked out from this table.",
      minimum,
    ),
    withheld
      ? t('This is a display rule, not privacy protection.')
      : t(
          'This is a display rule, not privacy protection: the Customer explorer lists training customers with their outcomes.',
        ),
  ].join(' ');
}

/** Who the figures describe: the training partition, out of the whole book. */
export function population(data: Segments): string {
  const parts = [
    t('Training partition'),
    t('{0} of {1} customers', data.partition_customers, data.book_customers),
    t('{0} churned', data.partition_churned),
  ];
  if (data.base_rate !== null) parts.push(t('{0} observed churn', pct(data.base_rate)));
  return parts.join(' · ');
}

/** The header's strip: the partition's size and churn, as the response gives them. */
export function partitionStrip(data: Segments): string {
  return data.base_rate === null
    ? t('TRAIN PARTITION · {0}', data.partition_customers)
    : t('TRAIN PARTITION · {0} · CHURN {1}', data.partition_customers, pct(data.base_rate));
}

export const FAILED = 'The breakdown could not be loaded.';

export const WITHHELD = {
  title: 'Observed outcomes are withheld',
  body: 'The server could not verify which customers form the training partition, so it shows no figure that rests on their outcomes.',
};

/** What the breakdown card shows, beside its view's name. */
export const BREAKDOWN_META = 'Observed churn · training partition · as served';

export const NOTE =
  'Associations in one historical snapshot, and confounded with each other: contract, payment method and tenure move together. Nothing here identifies a cause or says an offer would work.';

/** Each dimension as a phrase names it. */
const NAMES: Readonly<Record<string, string>> = {
  Contract: 'contract',
  tenure: 'tenure',
  monthly: 'monthly charges',
  InternetService: 'internet',
  PaymentMethod: 'payment',
  OnlineSecurity: 'online security',
  TechSupport: 'tech support',
  PaperlessBilling: 'paperless billing',
  SeniorCitizen: 'senior citizen',
  Partner: 'partner',
  Dependents: 'dependents',
  StreamingTV: 'streaming TV',
  MultipleLines: 'multiple lines',
  PhoneService: 'phone service',
};

function name(dimension: string): string {
  const named = NAMES[dimension];
  return named === undefined ? dimension : t(named);
}

/** The first letter as a capital, by the language's rule (Azerbaijani "i" becomes "İ"). */
function capital(text: string): string {
  return text.charAt(0).toLocaleUpperCase(language()) + text.slice(1);
}

function levelPhrase(dimension: string, value: string): string {
  const shown =
    dimension === 'tenure' ? t('{0} months', tenureLevel(value)) : level(dimension, value);
  return `${name(dimension)} ${shown}`;
}

/** "Contract × tenure", or "Contract" for one dimension. */
export function viewName(view: View): string {
  return capital(view.cols === null ? name(view.rows) : `${name(view.rows)} × ${name(view.cols)}`);
}

/** "Contract Month-to-month, tenure 0–3 months". */
export function cellName(view: View, cell: Cell): string {
  const rows = levelPhrase(view.rows, cell.row);
  const both =
    view.cols === null || cell.column === null
      ? rows
      : `${rows}, ${levelPhrase(view.cols, cell.column)}`;
  return capital(both);
}

/** What the line above the grid says about ``cell``, or about the whole partition. */
export function focusText(view: View, cell: Cell | null, data: Segments): string {
  if (cell === null) {
    const counts = [data.partition_churned, data.partition_customers] as const;
    return data.base_rate === null
      ? t(
          'Overall observed churn in the training partition: ({0} of {1}). Point at, focus or select a group.',
          ...counts,
        )
      : t(
          'Overall observed churn in the training partition: {0} ({1} of {2}). Point at, focus or select a group.',
          pct(data.base_rate),
          ...counts,
        );
  }
  const named = cellName(view, cell);
  if (cell.n === 0) return t('{0}: no customers.', named);
  if (cell.suppressed) {
    return cell.reason === 'too_few'
      ? t(
          '{0}: {1} customers, fewer than {2}, so no churn rate is shown.',
          named,
          cell.n,
          data.min_customers,
        )
      : t(
          "{0}: {1} customers. Its churn is held back on this page: with it, a smaller group's could be worked out from this table's totals.",
          named,
          cell.n,
        );
  }
  const stated = t(
    '{0}: {1} customers, {2} churned. {3} observed churn (95% interval {4})',
    named,
    cell.n,
    cell.churned,
    pct(cell.rate),
    interval(cell),
  );
  const against =
    cell.lift === null || data.base_rate === null
      ? ''
      : t(
          ', {0} the {1} of all {2} training customers, these included',
          times(cell.lift),
          pct(data.base_rate),
          data.partition_customers,
        );
  return `${stated}${against}.`;
}

/** "11.9–17.9%". */
export function interval(cell: Schemas['ReportedCell']): string {
  return `${decimal(cell.rate_low * 100, 1)}–${pct(cell.rate_high)}`;
}

const MEASURE_NAMES: Readonly<Record<Measure, string>> = {
  rate: 'Churn rate',
  customers: 'Customers',
  lift: 'Lift',
};

export function measureName(measure: Measure): string {
  return t(MEASURE_NAMES[measure]);
}

/** The measure's choices, named in the reader's language. */
export function measureOptions(): { value: Measure; label: string }[] {
  return (Object.keys(MEASURE_NAMES) as Measure[]).map((value) => ({
    value,
    label: measureName(value),
  }));
}

/** A cell's figure on ``measure``; a hidden cell has its size and nothing else. */
export function cellText(cell: Cell, measure: Measure): string {
  if (measure === 'customers') return int(cell.n);
  if (cell.suppressed) return '—';
  if (measure === 'rate') return pct(cell.rate);
  return cell.lift === null ? '—' : times(cell.lift);
}

/** The small print under a hidden cell's dash. */
export function hiddenMark(cell: Schemas['SuppressedCell'], minimum: number): string {
  if (cell.n === 0) return t('none');
  return cell.reason === 'too_few' ? t('n<{0}', minimum) : t('held back');
}

/** The legend's two ends and what it measures. */
export function legendText(scale: Scale): [string, string, string] {
  if (scale.measure === 'rate') return [pct(0, 0), pct(scale.top, 0), t('observed churn')];
  if (scale.measure === 'lift') {
    return [times(1 / scale.top), times(scale.top), t('× the overall rate; 1× is the middle')];
  }
  return ['0', int(scale.top), t('customers')];
}

export function explorerText(explore: Explore, cell: Cell): string {
  if (explore.kind === 'link') {
    return t('Open these {0} training customers in the customer explorer', cell.n);
  }
  if (explore.kind === 'hidden')
    return t(
      "A group whose churn is hidden on this page has no link to the explorer from here. The explorer's own filters still list training customers with their outcomes.",
    );
  return t('The explorer cannot filter by {0}.', name(explore.dimension));
}

/** Said while the previous view stays on screen. */
export function showing(data: Segments, next: View): string {
  return t(
    'Showing {0} while {1} loads.',
    viewName({ rows: data.rows, cols: data.columns }),
    viewName(next),
  );
}

/** "Showing Contract × tenure." */
export function shownView(view: View): string {
  return t('Showing {0}.', viewName(view));
}

export const RANKED = {
  title: 'Highest observed churn in this view',
  empty: 'No group in this view has enough customers for a rate to be shown.',
  axis: 'observed churn, 95% interval; the line is the overall rate',
};

export function rankedSubtitle(reported: number, minimum: number): string {
  return t(
    'The highest of {0} reported groups, {1} or more customers each. Chosen for being highest, so more likely overstated than understated. Each 95% interval covers one group on its own, not all of them at once.',
    reported,
    minimum,
  );
}

export const ASSOCIATIONS = {
  title: 'Association with churn, one attribute at a time',
  subtitle:
    "Bias-corrected Cramér's V for categories, |point-biserial r| for numbers: both run from 0 (none) to 1, but measure different things. Choose one to break churn down by it alone.",
  unavailable: 'The association ranking is not available.',
  noBreakdown: 'no breakdown on this page',
};

/** "V" or "|r|", from the ranking's own name for its measure. */
export function measureSymbol(measure: string): string {
  return measure.toLowerCase().includes('cramer') ? 'V' : '|r|';
}
