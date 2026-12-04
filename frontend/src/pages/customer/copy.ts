/**
 * The single-customer page's words. Every number in them is an argument,
 * taken from the API; the fixed sentences are the artboard's, made true of
 * a page that scores on the server (the artboard scored in the browser).
 *
 * The constants hold the English source (``messages.ts`` has the other
 * languages); a page puts one in the reader's language with ``t`` as it
 * renders. The functions return text already translated.
 */
import { createElement, type ReactNode } from 'react';
import type { Contribution, CustomerDetail, ExplainResponse } from '../../api/queries';
import { cents, cut, decimal, probabilityPct } from '../../lib/format';
import { isFeature, valueText, type Feature } from '../../lib/labels';
import type { AmountProblem } from './customer';
import { t } from './messages';

/**
 * A contribution's name in a sentence, by its feature code: the API's own
 * label (``FEATURE_LABELS`` in the data schema) with "(months)", "to date"
 * and "type" left off, as the artboard writes it.
 */
export const SENTENCE_NAME: Record<Feature, string> = {
  tenure: 'Tenure',
  MonthlyCharges: 'Monthly charges',
  TotalCharges: 'Total charges',
  SeniorCitizen: 'Senior citizen',
  Partner: 'Has partner',
  Dependents: 'Has dependents',
  PhoneService: 'Phone service',
  MultipleLines: 'Multiple lines',
  InternetService: 'Internet service',
  OnlineSecurity: 'Online security add-on',
  OnlineBackup: 'Online backup add-on',
  DeviceProtection: 'Device protection add-on',
  TechSupport: 'Tech support add-on',
  StreamingTV: 'Streaming TV',
  StreamingMovies: 'Streaming movies',
  Contract: 'Contract',
  PaperlessBilling: 'Paperless billing',
  PaymentMethod: 'Payment method',
};

/** The waterfall's shorter names: the add-ons without "add-on". */
export const WATERFALL_NAME: Record<Feature, string> = {
  ...SENTENCE_NAME,
  OnlineSecurity: 'Online security',
  OnlineBackup: 'Online backup',
  DeviceProtection: 'Device protection',
  TechSupport: 'Tech support',
};

/**
 * A contribution's name in the reader's language, chosen by its ``feature``
 * code, never by reading its label; a code the page does not know keeps the
 * API's label as sent.
 */
export function contributionName(
  contribution: Pick<Contribution, 'feature' | 'label'>,
  names: Record<Feature, string> = SENTENCE_NAME,
): string {
  return isFeature(contribution.feature) ? t(names[contribution.feature]) : contribution.label;
}

export const LEDE =
  "Each customer is scored by the same Predictor the API serves. The waterfall shows each attribute's signed contribution against an average training customer, and the contributions add up exactly to the served probability.";

export const PROFILE_NOTE =
  "Highlighted values are among this customer's four strongest contributions. Gender is not an input: it is excluded as a protected attribute.";

export const SENTENCES_NOTE =
  'Model attributions, not causal effects. They do not establish that changing an attribute would change whether this customer stays.';

export const LIVE_NOTE =
  'Scored by the API as you edit; the attributions follow once the probability is in.';

export const EXPLAIN_FAILED = 'Attributions are unavailable right now.';

export const EXPLAIN_UNAVAILABLE =
  'Attributions cannot be computed without the verified training background.';

export const EXPLAIN_BLOCKED = 'The attributions follow once the inputs can be scored.';

/** A picker card's line for the README example and for the new customer. */
export const README_META = 'README example';
export const LIVE_META = 'scored by the API';

export function flagText(flagged: boolean, threshold: number): string {
  return flagged ? t('Flagged at {0}', cut(threshold)) : t('Not flagged at {0}', cut(threshold));
}

/**
 * "Flagged at the current operating point." The flag is the API's own. No distance
 * to the threshold is written: the API serves none, and the page does not subtract
 * two served values to make one (owner decision E-1).
 */
export function operatingPointNote(flagged: boolean): string {
  return flagged
    ? t('Flagged at the current operating point.')
    : t('Not flagged at the current operating point.');
}

/** The polite announcement once a customer's figures are in. */
export function statusLine(
  name: string,
  probability: number,
  band: string,
  flagged: boolean,
  threshold: number,
): string {
  const args = [name, probabilityPct(probability), t.known(band), cut(threshold)] as const;
  return flagged
    ? t('{0}: {1}, {2} band, flagged at {3}.', ...args)
    : t('{0}: {1}, {2} band, not flagged at {3}.', ...args);
}

const PARTITION_WORD: Record<CustomerDetail['partition'], string> = {
  train: 'train',
  validation: 'validation',
  test: 'test',
  unknown: 'unverified',
  synthetic: 'synthetic',
};

/** The API's outcome values, as the card writes them (the value itself is never shown). */
const OUTCOME_WORD: Record<CustomerDetail['outcome'], string> = {
  churned: 'churned',
  stayed: 'stayed',
  withheld: 'withheld',
};

/** "validation · stayed", "test · withheld"; a generated customer has no outcome at all. */
export function cardMeta(detail: CustomerDetail): string {
  if (detail.partition === 'synthetic') return t('synthetic · no outcome');
  return `${t(PARTITION_WORD[detail.partition])} · ${t(OUTCOME_WORD[detail.outcome])}`;
}

export function notFound(id: string): string {
  return t('There is no customer {=0} in the book.', id);
}

export function inputsTag(count: number): string {
  return t('{0} model inputs', count);
}

/** The waterfall's last choice: every attribution, counted from the data. */
export function showAll(count: number): string {
  return t('All {0}', count);
}

export function otherInputs(count: number): string {
  return t('{0} other {0|input|inputs}', count);
}

/** One of the strongest attributions in words: the label in bold, then the rest. */
export function sentence(contribution: Contribution): {
  label: string;
  value: string;
  text: string;
} {
  const points = Math.abs(contribution.shap_value * 100);
  // One decimal shown, so a figure that reads 0.0 is under half its last digit: 0.05 pp.
  const text =
    Number(points.toFixed(1)) === 0
      ? t(
          'moves the estimated risk by less than {0} pp, relative to an average customer.',
          decimal(0.05, 2),
        )
      : t(
          '{0} the estimated risk by {1} pp, relative to an average customer.',
          t(contribution.shap_value > 0 ? 'raises' : 'lowers'),
          decimal(points, 1),
        );
  return {
    label: contributionName(contribution),
    value: valueText(contribution.feature, contribution.value),
    text,
  };
}

/**
 * The note for each background the API can name. Keyed by the API's own values, so
 * a background the type gains has no note until it is worded (whole sentences, so
 * each language can place the background where it reads naturally).
 */
export const BACKGROUND_WORD: Record<ExplainResponse['background'], string> = {
  training:
    'Base plus contributions reproduces the served probability; the server checks that sum. Permutation explainer, {0} orderings, fixed seed, the same {1}-customer training background on every page. Dashed line: threshold {2}.',
  synthetic:
    'Base plus contributions reproduces the served probability; the server checks that sum. Permutation explainer, {0} orderings, fixed seed, the same {1}-customer synthetic demo-customer background on every page. Dashed line: threshold {2}.',
};

/** How the server computed the attributions, in its own figures. */
export function waterfallNote(response: ExplainResponse, threshold: number): string {
  // Whose customers the attributions were measured against, as the API names them.
  return t(
    BACKGROUND_WORD[response.background],
    response.permutations,
    response.background_customers,
    cut(threshold),
  );
}

const AMOUNT_WORDS = {
  tenure: 'Tenure is a whole number of months.',
  MonthlyCharges: 'Monthly charges are an amount in dollars.',
  TotalCharges: 'Total charges are an amount in dollars.',
} as const;

export function amountMessage(problem: AmountProblem): string {
  if (problem.reason === 'range') {
    const { field, min, max } = problem;
    if (field === 'tenure') return t('Tenure is {0} to {1} months.', min, max);
    return field === 'MonthlyCharges'
      ? t('Monthly charges are {0} to {1}.', cents(min), cents(max))
      : t('Total charges are {0} to {1}.', cents(min), cents(max));
  }
  return problem.reason === 'billed'
    ? t('Total charges are zero only for a customer with no tenure.')
    : t(AMOUNT_WORDS[problem.field]);
}

/** A request or an address inside a sentence, set as written and never translated (LOCALIZATION §5). */
function asWritten(text: string): ReactNode {
  return createElement('span', { translate: 'no' }, text);
}

/** Under the API panel: the request the page made, and the address it went to. */
export function panelCaption(host: string): ReactNode {
  return t.rich(
    '{=0} · {=1} · same number as the library',
    asWritten('POST /api/predict'),
    asWritten(host),
  );
}

/** Where each part of the result comes from: the score, then its explanation. */
export function sources() {
  return {
    output: {
      tag: t('Model output'),
      text: t.rich(
        '{=0} · probability, band, flag and threshold as served',
        asWritten('POST /api/predict'),
      ),
    },
    explanation: {
      tag: t('Explanation'),
      text: t.rich(
        '{=0} · attributions of this score, not causal effects',
        asWritten('POST /api/explain'),
      ),
    },
  };
}
