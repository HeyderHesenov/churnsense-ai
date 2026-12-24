/**
 * How the design words each feature and category, per context.
 *
 * The API speaks in the data contract's column names and category values; the
 * artboards use shorter words in tight places (a table cell, a chip) and
 * fuller ones where there is room. These tables are copy, not data: every
 * value they describe comes from the API.
 *
 * The tables hold the English source; ``tLabel`` puts one in the reader's
 * language, and every function below returns its text already translated. A
 * feature or category value used in an address or a request is never passed
 * through either.
 */
import { SHARED } from '../i18n/shared';
import { counted, translator, type Counted } from '../i18n/translate';
import { cents, months } from './format';
import { ANSWERS, LABELS } from './labelMessages';

/** A name from these tables (``FEATURE[f]``, ``CHIP[f]``, an option's label), in the reader's language. */
export const tLabel = translator(LABELS, SHARED);
const tAnswer = translator(ANSWERS);

export type Feature =
  | 'SeniorCitizen'
  | 'Partner'
  | 'Dependents'
  | 'tenure'
  | 'PhoneService'
  | 'MultipleLines'
  | 'InternetService'
  | 'OnlineSecurity'
  | 'OnlineBackup'
  | 'DeviceProtection'
  | 'TechSupport'
  | 'StreamingTV'
  | 'StreamingMovies'
  | 'Contract'
  | 'PaperlessBilling'
  | 'PaymentMethod'
  | 'MonthlyCharges'
  | 'TotalCharges';

/** Every feature, in the column contract's order (the order the API lists them in). */
export const FEATURES: readonly Feature[] = [
  'SeniorCitizen',
  'Partner',
  'Dependents',
  'tenure',
  'PhoneService',
  'MultipleLines',
  'InternetService',
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
  'Contract',
  'PaperlessBilling',
  'PaymentMethod',
  'MonthlyCharges',
  'TotalCharges',
];

/** Feature names where there is room: charts, rankings, the explainability page. */
export const FEATURE: Record<Feature, string> = {
  tenure: 'Tenure',
  MonthlyCharges: 'Monthly charges',
  TotalCharges: 'Total charges',
  SeniorCitizen: 'Senior citizen',
  Partner: 'Partner',
  Dependents: 'Dependents',
  PhoneService: 'Phone service',
  MultipleLines: 'Multiple lines',
  InternetService: 'Internet service',
  OnlineSecurity: 'Online security',
  OnlineBackup: 'Online backup',
  DeviceProtection: 'Device protection',
  TechSupport: 'Tech support',
  StreamingTV: 'Streaming TV',
  StreamingMovies: 'Streaming movies',
  Contract: 'Contract',
  PaperlessBilling: 'Paperless billing',
  PaymentMethod: 'Payment method',
};

/** The overview's rankings name two features the long way. */
export const RANKING: Record<Feature, string> = {
  ...FEATURE,
  Contract: 'Contract type',
  TotalCharges: 'Total charges to date',
};

/** Feature names in tight places: the explorer's detail panel and table. */
export const COMPACT: Record<Feature, string> = {
  ...FEATURE,
  PhoneService: 'Phone',
  InternetService: 'Internet',
  PaymentMethod: 'Payment',
};

/** One-word names for attribution chips in the retention queue. */
export const CHIP: Record<Feature, string> = {
  ...COMPACT,
  MonthlyCharges: 'Monthly',
  TotalCharges: 'Total',
  OnlineSecurity: 'Security',
  OnlineBackup: 'Backup',
  DeviceProtection: 'Protection',
  TechSupport: 'Support',
  StreamingTV: 'TV',
  StreamingMovies: 'Movies',
  MultipleLines: 'Lines',
  PaperlessBilling: 'Paperless',
  SeniorCitizen: 'Senior',
};

const SHORTER: Record<string, string> = {
  'Tenure (months)': 'Tenure',
  'Total charges to date': 'Total charges',
  'Contract type': 'Contract',
};

/**
 * The single-customer page's sentences name a contribution with the
 * library's label, shortened where the artboard shortens it ("Tenure
 * (months)" -> "Tenure"); "Tech support add-on" stays whole.
 */
export function sentenceLabel(label: string): string {
  return SHORTER[label] ?? label;
}

/** Its waterfall shortens the add-ons too ("Tech support add-on" -> "Tech support"). */
export function contributionLabel(label: string): string {
  return sentenceLabel(label).replace(' add-on', '');
}

export function isFeature(value: string): value is Feature {
  return Object.hasOwn(FEATURE, value);
}

const INTERNET_SHORT: Record<string, string> = {
  'Fiber optic': 'Fiber',
  DSL: 'DSL',
  No: 'No internet',
};
const PAYMENT_SHORT: Record<string, string> = {
  'Electronic check': 'E-check',
  'Mailed check': 'Mailed check',
  'Bank transfer (automatic)': 'Bank transfer',
  'Credit card (automatic)': 'Card',
};

/** "Month-to-month · Fiber · E-check": a customer's profile in one line. */
export function profile(contract: string, internet: string, payment: string): string {
  return [contract, INTERNET_SHORT[internet] ?? internet, PAYMENT_SHORT[payment] ?? payment]
    .map((part) => tLabel.known(part))
    .join(' · ');
}

/** A listing's partition filter: every partition, or one (the test one says its outcomes are withheld). */
export const PARTITION_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'train', label: 'Train' },
  { value: 'validation', label: 'Validation' },
  { value: 'test', label: 'Test (outcome withheld)' },
] as const;

/** The partition filter's options with their labels in the reader's language; values stay the API's. */
export function partitionOptions(): {
  value: (typeof PARTITION_OPTIONS)[number]['value'];
  label: string;
}[] {
  return PARTITION_OPTIONS.map((option) => ({ value: option.value, label: tLabel(option.label) }));
}

/** A category value as the profile tables write it: "(automatic)" becomes "(auto)". */
export function categoryValue(value: string): string {
  return tLabel.known(value.replace(' (automatic)', ' (auto)'));
}

/** Whether the customer is a senior, as the answer to that question. */
export function seniorText(value: string): string {
  return tAnswer(value === '1' ? 'Yes' : 'No');
}

/** A feature's value as the API sends it (a number or a word), written for a reader. */
export function valueText(feature: string, value: string | number): string {
  if (feature === 'tenure') return months(Number(value));
  if (feature === 'MonthlyCharges' || feature === 'TotalCharges') return cents(Number(value));
  if (feature === 'SeniorCitizen') return seniorText(String(value));
  return categoryValue(String(value));
}

/** How a breakdown names its levels on the churn-patterns page. */
const LEVEL: Record<string, Record<string, string>> = {
  InternetService: { No: 'None' },
  PaymentMethod: {
    'Electronic check': 'E-check',
    'Bank transfer (automatic)': 'Bank transfer',
    'Credit card (automatic)': 'Credit card',
  },
};

/**
 * A monthly-charge level the API names ("<$35", "$35-55", "$95+"), as the
 * catalog's template with its edges in place: "< $35", "$35–55", "$95+" in
 * English, "< 35 $" in Azerbaijani and Russian. The edges are the API's own,
 * read from its label; nothing is computed. A shape it does not know: null.
 */
function moneyLevel(value: string, under: string): string | null {
  const below = /^<\$(\d+)$/.exec(value);
  if (below) return tLabel(under, Number(below[1]));
  const range = /^\$(\d+)-(\d+)$/.exec(value);
  if (range) return tLabel('${0}–{1}', Number(range[1]), Number(range[2]));
  const above = /^\$(\d+)\+$/.exec(value);
  if (above) return tLabel('${0}+', Number(above[1]));
  return null;
}

/** A breakdown level for display: "0-3" -> "0–3", "<$35" -> "< $35", "No internet service" -> "No internet". */
export function level(dimension: string, value: string): string {
  const mapped = LEVEL[dimension]?.[value];
  if (mapped !== undefined) return tLabel(mapped);
  if (dimension === 'SeniorCitizen' && (value === '0' || value === '1')) return seniorText(value);
  if (dimension === 'monthly') return moneyLevel(value, '< ${0}') ?? tLabel.known(value);
  if (dimension === 'tenure') return value.replace('-', '–');
  return tLabel.known(
    value.replace('No internet service', 'No internet').replace('No phone service', 'No phone'),
  );
}

/** A tenure level, counted by its last month: "13–24 месяца", "4–6 месяцев". */
export function tenureLevel(value: string): Counted {
  return counted(Number(value.split('-').at(-1)), level('tenure', value));
}

/** The overview's segment tabs word some levels more fully. */
export function overviewLevel(dimension: string, value: string): string {
  if (dimension === 'PaymentMethod') return categoryValue(value);
  if (dimension === 'InternetService' && value === 'No') return tLabel('No internet');
  if (dimension === 'monthly') return moneyLevel(value, 'Under ${0}') ?? tLabel.known(value);
  return tLabel.known(value);
}

/** Breakdown dimensions, as the churn-patterns selects name them, in their order. */
export const DIMENSIONS: readonly (readonly [string, string])[] = [
  ['Contract', 'Contract'],
  ['tenure', 'Tenure (months)'],
  ['monthly', 'Monthly charges'],
  ['InternetService', 'Internet service'],
  ['PaymentMethod', 'Payment method'],
  ['OnlineSecurity', 'Online security'],
  ['TechSupport', 'Tech support'],
  ['PaperlessBilling', 'Paperless billing'],
  ['SeniorCitizen', 'Senior citizen'],
  ['Partner', 'Partner'],
  ['Dependents', 'Dependents'],
  ['StreamingTV', 'Streaming TV'],
  ['MultipleLines', 'Multiple lines'],
  ['PhoneService', 'Phone service'],
];

/** A breakdown dimension's display name. */
export function dimensionLabel(key: string): string {
  const name = DIMENSIONS.find(([k]) => k === key)?.[1];
  return name === undefined ? key : tLabel(name);
}

/** Candidate model names as the performance page writes them. */
export function modelName(name: string): string {
  const names: Record<string, string> = {
    'Hist Gradient Boosting': 'Hist. gradient boosting',
    'Random Forest': 'Random forest',
    'Logistic Regression': 'Logistic regression',
    'Baseline (predicts the prior)': 'Baseline (prior)',
  };
  const shown = names[name];
  return shown === undefined ? name : tLabel(shown);
}
