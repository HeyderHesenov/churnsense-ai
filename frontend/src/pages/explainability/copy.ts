/**
 * The explainability page's words. A sentence that carries a figure writes a
 * served field through ``lib/format``. None claims more than an attribution
 * supports: a contribution moves this model's output against a baseline; it
 * is not a reason a customer leaves, and a sum of rounded contributions is
 * never printed (it would not add up).
 *
 * The constants hold the English source; a page puts one in the reader's
 * language with ``t`` (``messages``) as it renders. The functions return
 * their text already translated.
 */
import { createElement, type ReactNode } from 'react';
import type { GlobalExplanation } from '../../api/queries';
import { cents, decimal, localDigits, money, signedPoints } from '../../lib/format';
import { FEATURE, isFeature, valueText } from '../../lib/labels';
import type { Comparability, Group } from './explain';
import { t } from './messages';

export const TITLE = 'How the shipped model uses each attribute';

export const LEDE =
  'The artifact itself is explained, calibration and clamp included, so contributions plus the base value reproduce the served probability. These are attributions of this model’s output, not reasons customers leave.';

/** The unit of every contribution on the page. */
export const SCALE = 'percentage points of churn probability';

export const ROUNDING_NOTE =
  'Contributions are shown to one decimal. Their unrounded values add up to the served probability, which the server checks to within 1e-9.';

export const ASSOCIATION_METHOD =
  'On its own: each attribute’s association with churn in the training outcomes, Cramér’s V for categories and |point-biserial r| for numbers, two measures in one ranking. In the model: the order of mean |contribution| on the cached validation sample. They answer different questions, so both are shown.';

export const MASKING_CAVEAT =
  'The permutation explainer masks features independently, so it also evaluates combinations no real customer has, such as add-ons without internet. Read every contribution as an attribution under that approximation.';

/** What an attribution is, for the swarm's term tip. */
export const ATTRIBUTION_TIP =
  'For one customer, how many percentage points each attribute added to or removed from the estimate, compared with an average customer. They add up exactly to the score. They describe the model, not why people leave.';

// --- the cards -------------------------------------------------------------------

export const CARDS = {
  customer: {
    title: 'One customer',
    subtitle: 'Place a customer from the book on the figures, from their own explanation.',
    prompt: 'Pick an example or type an ID to place a customer on the figures.',
  },
  swarm: {
    title: 'Every attribution, every attribute',
    subtitle:
      'Which attributes move the output most, and in which direction? One dot per explained customer. Select a row to study it.',
    note: `Categorical attributes are drawn in grey; select one to see its categories in the dependence chart. Horizontal position is the contribution in ${SCALE}.`,
    swipe: 'Swipe sideways to see every dot; names stay pinned on the left.',
  },
  dependence: {
    noSummary: 'No summary is served for this attribute.',
  },
  rankings: {
    title: 'Two rankings, both published',
    unavailable: 'The association ranking is not available, so only the model’s ranking is shown.',
    hint: 'Select a name to highlight it here and on the Attributions tab.',
  },
} as const;

/** What each method tile's figure is. */
export const METHOD_NOTES = {
  base: 'mean served probability over the background',
  orderings: 'antithetic permutation explainer',
  additivity: 'largest gap before rounding, base + contributions against the served probability',
} as const;

// --- states ----------------------------------------------------------------------

/** The command that caches the attributions, and the request for one customer's: never translated. */
export const MAKE_EXPLAIN = 'make explain';
export const EXPLAIN_PATH = '/api/explain';

/** A command or a path inside a sentence, set as written and marked never translated (LOCALIZATION §5). */
export function asWritten(text: string): ReactNode {
  return createElement('span', { translate: 'no' }, text);
}

export const NOT_CACHED = {
  title: 'No attributions are cached for the served model',
  /** ``{=0}``: ``MAKE_EXPLAIN``. */
  body: 'A maintainer computes them with `{=0}`; this page shows them once they exist.',
} as const;

export const MISMATCH =
  'The served model changed while this page loaded: the cached attributions and the model’s description no longer describe the same artifact.';

export const FAILED = 'The cached attributions could not be loaded, so nothing can be shown yet.';

export const EXPLAIN_FAILED = 'This customer’s attributions could not be loaded.';

export const EXPLAIN_UNAVAILABLE =
  'Individual customers cannot be explained: the server has no verified training background.';

export const PROVENANCE_UNVERIFIED =
  'Individual customers cannot be explained: the training data behind the served model is not verified.';

export function notFound(id: string): string {
  return t('No customer with ID {=0} is in the book.', id);
}

const NOT_DRAWN: Record<Exclude<Comparability, 'ok'>, string> = {
  artifact:
    'Not drawn on the figures: this explanation is of another artifact than the cached attributions.',
  baseline:
    'Not drawn on the figures: this explanation was measured from another base value than the cached attributions.',
  background:
    'Not drawn on the figures: this explanation used a background of another size than the cached attributions.',
};

export function incomparable(reason: Exclude<Comparability, 'ok'>): string {
  return t(NOT_DRAWN[reason]);
}

// --- the method strip ------------------------------------------------------------

/**
 * Whose customers the cached sample is, as the API's ``partition`` says: the
 * dataset's validation partition, or - on a service that lists generated
 * customers - those. The background is drawn from the matching population.
 */
function isSynthetic(global: GlobalExplanation): boolean {
  return global.partition === 'synthetic';
}

/** Each partition's customers and the partition itself, as the page names them (English source). */
const CUSTOMERS: Partial<Record<GlobalExplanation['partition'], string>> = {
  train: 'train customers',
  validation: 'validation customers',
  test: 'test customers',
  unknown: 'unknown customers',
  synthetic: 'synthetic demo customers',
};

const PARTITION: Partial<Record<GlobalExplanation['partition'], string>> = {
  train: 'train partition',
  validation: 'validation partition',
  test: 'test partition',
  unknown: 'unknown partition',
  synthetic: 'synthetic demo customers',
};

export function explainedCustomers(global: GlobalExplanation): string {
  // The API's partition is free text: a value the page has no words for is named as sent.
  const known = CUSTOMERS[global.partition];
  return known === undefined ? t('{=0} customers', global.partition) : t(known);
}

export function backgroundCustomers(global: GlobalExplanation): string {
  return t(isSynthetic(global) ? 'synthetic demo customers' : 'training customers');
}

/**
 * What each part of the global tab describes: the cached sample as a whole,
 * then one customer on request. The figures in them are the API's.
 */
export function globalScope(global: GlobalExplanation): ReactNode {
  return t.rich(
    'Across {0} explained {1}, cached by {=2} and served as they are: the size and direction of each attribute’s contribution to this model’s output.',
    global.n_explained,
    explainedCustomers(global),
    asWritten(MAKE_EXPLAIN),
  );
}

/** ``{=0}``: ``EXPLAIN_PATH``. */
export const INDIVIDUAL_SCOPE =
  'One book customer at a time, from their own {=0} answer, asked for only when you place them. Their contributions add up to their served probability; they describe this model’s score, not why the customer would leave.';

/** The background tile's caption. */
export function backgroundNote(global: GlobalExplanation): string {
  return t(
    isSynthetic(global)
      ? 'synthetic demo customers, the same on every page'
      : 'training customers, the same on every page',
  );
}

export function explainedSub(global: GlobalExplanation): string {
  const whose = PARTITION[global.partition];
  if (whose === undefined) {
    return global.seed === null
      ? t('{=0} partition', global.partition)
      : t('{=0} partition, seed {=1}', global.partition, global.seed);
  }
  return global.seed === null ? t(whose) : t(`${whose}, seed {=0}`, global.seed);
}

/** The largest additivity gap the cache recorded, before any rounding: "1.9e-15". */
export function additivity(gap: number): string {
  return gap === 0 ? '0' : localDigits(gap.toExponential(1));
}

// --- the swarm -------------------------------------------------------------------

/** A served share as percentage points to one decimal: 0.104331 -> "10.4". */
export function points(fraction: number): string {
  return decimal(fraction * 100, 1);
}

/** A row's accessible name: the served mean |contribution| and its rank. */
export function rowDescription(meanAbs: number, rank: number): string {
  return t('Mean absolute contribution {0} percentage points, rank {1}', points(meanAbs), rank);
}

/** The question each chart answers, from the artboard; a plain one for the rest. */
const QUESTIONS: Partial<Record<string, string>> = {
  tenure: 'Does a longer relationship lower the estimate, and how fast?',
  MonthlyCharges: 'How does the monthly charge’s contribution vary with its value?',
  TotalCharges: 'Collinear with tenure × price; what is left for it to say?',
  Contract: 'Which contract terms go with a higher or a lower contribution?',
  InternetService: 'Which internet tier goes with a higher estimate?',
};

export function question(feature: string): string {
  return t(QUESTIONS[feature] ?? 'How does each value of this attribute move the estimate?');
}

// --- the dependence chart --------------------------------------------------------

export function featureName(feature: string): string {
  return isFeature(feature) ? t(FEATURE[feature]) : feature;
}

/**
 * An attribute as the page names it: the server's label when it sends one
 * (in the reader's language where the page knows it), else the page's own.
 */
export function attributeName(global: GlobalExplanation, feature: string): string {
  const served = global.labels[feature];
  return served === undefined ? featureName(feature) : t.known(served);
}

export function depLabel(label: string, customers: number): string {
  return t('Contribution of {0} against its value for {1} explained customers', label, customers);
}

export function depNote(kind: 'numeric' | 'categorical', minCustomers: number): string {
  return kind === 'numeric'
    ? t(
        'Line: mean contribution in each equal-width value group; where a group is empty or has fewer than {0} customers there is no mean, and the line breaks.',
        minCustomers,
      )
    : t(
        'Bars: mean contribution per category, given from {0} customers; dots are spread sideways only for legibility.',
        minCustomers,
      );
}

/** A category as the page writes it: "No internet", "Credit card (auto)", "Yes" for a senior. */
export function categoryText(feature: string, category: string): string {
  if (feature === 'InternetService' && category === 'No') return t('No internet');
  if (category === 'No internet service') return t('No internet');
  if (category === 'No phone service') return t('No phone');
  return valueText(feature, category);
}

/** A bound of a numeric group: months to one decimal, charges in cents. */
function bound(feature: string, value: number): string {
  return feature === 'tenure' ? localDigits(String(Math.round(value * 10) / 10)) : cents(value);
}

function range(feature: string, group: Extract<Group, { kind: 'bin' }>): string {
  const low = bound(feature, group.low);
  const high = bound(feature, group.high);
  if (feature === 'tenure')
    return group.first
      ? t('{0} to {1} months', low, high)
      : t('over {0}, up to {1} months', low, high);
  return group.first ? t('{0} to {1}', low, high) : t('over {0}, up to {1}', low, high);
}

/** A group as the table names it: its range, or its category. */
export function groupName(feature: string, group: Group): string {
  return group.kind === 'bin' ? range(feature, group) : categoryText(feature, group.category);
}

/** One group as the slider and its tooltip read it out. */
export function groupText(feature: string, group: Group): string {
  const name = featureName(feature);
  const value = groupName(feature, group);
  if (group.customers === 0) return t('{0} {1}: none in the sample', name, value);
  return group.mean === null
    ? t('{0} {1}: {2} {2|customer|customers}, too few for a mean', name, value, group.customers)
    : t(
        '{0} {1}: {2} {2|customer|customers}, mean contribution {3} pp',
        name,
        value,
        group.customers,
        signedPoints(group.mean),
      );
}

const TICK: Record<string, string> = {
  'Month-to-month': 'Monthly',
  'Fiber optic': 'Fiber',
  'Electronic check': 'E-check',
};

/** A category under the dependence chart, where there is little room. */
export function categoryTick(feature: string, category: string): string {
  const short = TICK[category];
  if (short !== undefined) return t(short);
  // "Bank transfer (automatic)" -> "Bank transfer": the automatic note is left out here.
  if (category.endsWith(' (automatic)')) return t.known(category.replace(' (automatic)', ''));
  return categoryText(feature, category);
}

/** A numeric axis bound: months whole, money in whole dollars. */
export function axisBound(feature: string, value: number): string {
  return feature === 'tenure' ? t('{0} mo', Math.round(value)) : money(value);
}

/** Shown with Total charges only, hedged on the served training correlation. */
export function totalChargesNote(r: number | null): string | null {
  if (r === null) return null;
  return t(
    'Total charges track tenure × monthly charges in training (r = {0}), so the explainer’s split of credit between the three can be arbitrary; read their contributions together.',
    decimal(r, 3),
  );
}

// --- one customer ----------------------------------------------------------------

export function ringNote(id: string, global: GlobalExplanation): string {
  return t(
    'Ring: {=0}, explained on their own against the same {1} {2}. The dots are a cached sample of {3} {4}; the ring is not one of them, even for a customer in the sample.',
    id,
    global.n_background,
    backgroundCustomers(global),
    global.n_explained,
    explainedCustomers(global),
  );
}
