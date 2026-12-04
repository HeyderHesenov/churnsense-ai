/**
 * The overview's sentences that depend on the data. Every figure in them
 * comes from the API, and a claim is made only when the figures support it:
 * "not monotonic" only when the peak is inside the range, "within one offer's
 * cost" only when it is. Formatting only: nothing here computes a statistic.
 *
 * Each sentence is put in the reader's language when it is asked for
 * (``messages.ts``); the constants keep the English source.
 */
import type { DataSource, Overview } from '../../api/queries';
import type { Schemas } from '../../api/client';
import { counted } from '../../i18n/translate';
import { bandTop as top } from '../../lib/bands';
import { cut, decimal, int, money, pct } from '../../lib/format';
import { FEATURE, isFeature, overviewLevel } from '../../lib/labels';
import { t } from './messages';

type Range = { min: number; max: number };

/** A band's name in the reader's language; the API's name stays the value. */
export function bandName(name: string): string {
  return t.known(name);
}

/** A band card's range: "0–0.25", "0.75–1.00". */
export function bandRange(band: Range): string {
  return `${band.min === 0 ? '0' : cut(band.min)}–${cut(top(band))}`;
}

/** A share as a whole percentage, the sign as the language writes it: "25%" ("25 %"). */
function wholePercent(value: number): string {
  return pct(Math.round(value * 100) / 100, 0);
}

/** The scale's legend: the first band in full ("0–25%"), the rest by their top ("–50%"). */
export function scaleLabel(band: Range, index: number): string {
  return index === 0
    ? `${String(Math.round(band.min * 100))}–${wholePercent(top(band))}`
    : `–${wholePercent(top(band))}`;
}

/** The scale's accessible name: every band's range, and the threshold. */
export function scaleDescription(
  bands: readonly (Range & { name: string })[],
  threshold: number,
): string {
  const percent = (value: number) => Math.round(value * 100);
  const ranges = bands.map((band, i) =>
    i === 0
      ? t('{0} {1} to {2}%', bandName(band.name), percent(band.min), percent(top(band)))
      : t('{0} to {1}%', bandName(band.name), percent(top(band))),
  );
  return t('Probability scale: {0}; flagged at {1} and above', ranges.join(', '), cut(threshold));
}

/**
 * The queue's link to everyone flagged. The queue leaves out customers recorded as
 * churned and the explorer does not, which is worth saying only where an outcome is
 * recorded: a generated customer has none.
 */
export function allFlaggedLink(flagged: number, synthetic: boolean): string {
  return synthetic
    ? t('See all {0} flagged in the explorer', flagged)
    : t('See all {0} flagged, churned included, in the explorer', flagged);
}

/** A ratio of rates: "17×", "3.2×". */
export function spread(value: number): string {
  return `${value >= 10 ? int(value) : decimal(value, 1)}×`;
}

type SegmentTab = Schemas['SegmentTab'];

const NO_WHY = 'An association in one snapshot; it does not say why.';

/** The note under a segment tab. */
export function segmentNote(tab: SegmentTab): string {
  const why = t(NO_WHY);
  switch (tab.key) {
    case 'Contract':
      return tab.spread === null
        ? `${t('Observed churn differs across contract types.')} ${why}`
        : `${t('A {0} spread in observed churn across contract types.', spread(tab.spread))} ${why}`;
    case 'PaymentMethod':
      return `${t('Observed churn differs across payment methods.')} ${why}`;
    case 'InternetService':
      return `${t('Observed churn differs across internet service types.')} ${why}`;
    case 'monthly':
      return priceNote(tab);
    default:
      return '';
  }
}

function priceNote(tab: SegmentTab): string {
  if (tab.peak === null) return '';
  const label = overviewLevel(tab.key, tab.peak);
  const levels = tab.levels.map((level) => level.row);
  const inside = levels.indexOf(tab.peak) > 0 && levels.indexOf(tab.peak) < levels.length - 1;
  return inside
    ? t('Not monotonic: churn peaks at {0}.', label)
    : t('Churn is highest at {0}.', label);
}

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];

function ordinal(rank: number): string {
  const word = ORDINALS[rank - 1];
  return word === undefined ? t('{0}th', rank) : t(word);
}

/** A feature's name as the rankings write it, in the reader's language. */
export function featureName(feature: string, names: Record<string, string> = FEATURE): string {
  return isFeature(feature) ? t(names[feature] ?? feature) : feature;
}

/**
 * How the feature most associated with churn on its own ranks in the model,
 * or ``null`` when the two rankings cannot be compared.
 */
export function importanceNote(
  importance: NonNullable<Overview['importance']>,
  association: NonNullable<Overview['association']>,
): string | null {
  const lead = association[0]?.feature;
  if (lead === undefined) return null;
  const rank = importance.findIndex((row) => row.feature === lead) + 1;
  if (rank === 0) return null;
  const name = featureName(lead);
  if (rank === 1) return t('{0} ranks first both on its own and in the model.', name);
  return t(
    '{0} ranks first on its own but {1} in the model: on its own, a feature also carries what it shares with others.',
    name,
    ordinal(rank),
  );
}

type Campaign = Schemas['Campaign'];

/** "0.36 shipped · 0.30 peak, $32 higher". */
export function campaignCaption(campaign: Campaign): string {
  if (campaign.peak_threshold === campaign.threshold)
    return t('{0} shipped, at the peak', cut(campaign.threshold));
  return t(
    '{0} shipped · {1} peak, {2} higher',
    cut(campaign.threshold),
    cut(campaign.peak_threshold),
    money(campaign.peak_gain),
  );
}

/**
 * The sparkline's accessible name. "Within one offer's cost of the peak" is
 * the server's recommendation rule, so it is said only of the threshold that
 * rule chose.
 */
export function campaignLabel(campaign: Campaign): string {
  const within = campaign.threshold === campaign.recommended_threshold;
  return within
    ? t(
        "Simulated net benefit by threshold on validation. Peak at {0}, shipped threshold {1}, within one offer's cost of the peak.",
        cut(campaign.peak_threshold),
        cut(campaign.threshold),
      )
    : t(
        'Simulated net benefit by threshold on validation. Peak at {0}, shipped threshold {1}.',
        cut(campaign.peak_threshold),
        cut(campaign.threshold),
      );
}

/** Why a band holds nobody flagged: its top, when that is below the threshold. */
export function unflaggedNote(
  band: Range & { name: string; customers: number },
  threshold: number,
): string {
  if (top(band) <= threshold) {
    return t(
      '{0} tops out at a probability of {1}, below the {2} threshold, so these {3} customers never enter the queue.',
      bandName(band.name),
      cut(top(band)),
      cut(threshold),
      band.customers,
    );
  }
  return t(
    'None of the {0} customers in {1} reaches the {2} threshold.',
    band.customers,
    bandName(band.name),
    cut(threshold),
  );
}

/** What following a key figure into the queue does. */
export const SHOW_IN_QUEUE = 'Show them in the retention queue';

/** The bands the key figure opens the queue on: the two riskiest. */
export function riskiestBands(book: Overview): string[] {
  return book.bands.slice(-2).map((band) => band.name);
}

/** Every assumption the simulated money rests on. */
export function assumptionsNote(assumptions: Schemas['BusinessAssumptions']): string {
  return t(
    'Assumed: offer {0}, success {1}, {2} {2|month|months}, margin {3}. Not measured: the data holds no campaign outcomes.',
    money(assumptions.retention_offer_cost),
    pct(assumptions.offer_success_rate, 0),
    assumptions.expected_horizon_months,
    pct(assumptions.gross_margin, 0),
  );
}

/** The dataset's own name: the same in every language (LOCALIZATION §5). */
export const DATASET_NAME = 'IBM Telco Customer Churn';

/**
 * Whose customers the page counts, for its footer: the dataset's rows, or -
 * where the service lists generated customers - the name the service gives them.
 */
export function footerSource(source: DataSource | null | undefined, customers: number): string {
  return source?.customer_records === 'synthetic'
    ? t('{=0} · {1} generated customers', source.title, customers)
    : t('{=0} · {1} rows', DATASET_NAME, customers);
}

type Observed = Schemas['Observed'];

/** A band's observed churn in a few words: "8.0% churned", "withheld", or "—" (too few, or none published). */
export function observedShort(band: { observed: Observed | null }, withheld: boolean): string {
  if (withheld) return t('withheld');
  const rate = band.observed?.rate;
  return rate === null || rate === undefined ? '—' : t('{0} churned', pct(rate));
}

/** The ring's accessible name: each band's count and share, and everyone flagged. */
export function donutDescription(book: Overview): string {
  const bands = book.bands
    .map(
      (band) =>
        `${bandName(band.name)} ${int(band.customers)}${band.share === null ? '' : ` (${pct(band.share)})`}`,
    )
    .join(', ');
  const share = book.flagged.share === null ? '' : t(', {0} of the book', pct(book.flagged.share));
  return t(
    'Customers by risk band: {0}. {1} flagged at {2}{3}.',
    bands,
    book.flagged.customers,
    cut(book.threshold),
    share,
  );
}

/** A median tenure as whole months, or a dash when the API has none. */
export function wholeMonths(value: number | null): string {
  return value === null ? '—' : int(value);
}

/** The briefing's row on who is flagged: the API's share and count, never a ratio made here. */
export function flaggedBrief(book: Overview): { title: string; fact: string } {
  const share = book.flagged.share;
  return {
    title:
      share === null
        ? t('{0} customers are flagged', book.flagged.customers)
        : t('{0} of the book is flagged', pct(share)),
    fact: t(
      '{0} customers at or above {1}; {2} of them in the retention queue.',
      book.flagged.customers,
      cut(book.threshold),
      book.flagged.in_queue,
    ),
  };
}

/** The briefing's row on tenure, or ``null`` when either median is missing. */
export function tenureBrief(
  lifecycle: Overview['lifecycle'],
): { title: string; fact: string } | null {
  if (
    !lifecycle ||
    lifecycle.median_tenure_churned === null ||
    lifecycle.median_tenure_stayed === null
  )
    return null;
  const churned = lifecycle.median_tenure_churned;
  return {
    title: t('Tenure of who left and who stayed'),
    fact: t(
      'Median tenure {0} months among customers who churned, {1} among those who stayed (training partition).',
      counted(Math.round(churned), wholeMonths(churned)),
      wholeMonths(lifecycle.median_tenure_stayed),
    ),
  };
}

/** The briefing's row on the simulated campaign: "pays" only when the API's net benefit is above zero. */
export function campaignBrief(campaign: Campaign): { title: string; fact: string } {
  return {
    title:
      campaign.net_benefit > 0
        ? t('A campaign pays, on paper')
        : t('A campaign does not pay at these assumptions'),
    fact: t(
      '{0} simulated net benefit at {1} on validation, {2} offers.',
      money(campaign.net_benefit),
      cut(campaign.threshold),
      campaign.flagged,
    ),
  };
}

/** What the "segments to watch" card says of how its groups were chosen. */
export function watchNote(minimum: number): string {
  return t(
    'The highest observed churn among contract and tenure groups on the training partition, {0} or more customers each, in the order the API ranks them. Chosen for being highest, so more likely overstated than understated. An association, not a cause.',
    minimum,
  );
}
