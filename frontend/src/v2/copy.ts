/**
 * The V2 Preview's own words, in one place so the tests can hold them to the
 * project's rules: no causal claim, no forecast of lost or saved revenue, and
 * the two experiences never presented as one. What differs between the local preview
 * and the public demo is in ``profile``.
 */
import { COPY } from './profile';

/** The breadcrumb's section on every V2 page (E-6: the visible name; code names stay). */
export const SECTION = 'V2 Prototype';

/** The workspace in a sentence: the local preview's, or the public demo's (``profile``). */
export const PREVIEW_NOTE = COPY.previewNote;

export const BOUNDARY = COPY.boundary;

export const NOT_SAVED = COPY.notSaved;

export const SYNTHETIC = COPY.synthetic;

export const EXPOSED_MRR =
  'Exposed MRR is the gross monthly recurring revenue of accounts showing attention or watch signals. It is not a forecast of lost revenue, and not revenue saved or recoverable.';

export const LEVEL_LABEL = {
  attention: 'Attention',
  watch: 'Watch',
  no_signals: 'No signals',
  not_assessed: 'Not assessed',
} as const;

export const STATUS_LABEL = {
  trialing: 'Trialing',
  active: 'Active',
  past_due: 'Past due',
  paused: 'Paused',
  canceled: 'Canceled',
  /** Only of the generated history (V2.5, release 2). */
  trial_ended: 'Trial ended',
} as const;

/** The contract's cancellation reasons (``contract.CANCELLATION_REASONS``), in words. */
export const CANCELLATION_REASON: Readonly<Record<string, string>> = {
  too_expensive: 'Too expensive',
  budget_cut: 'Budget cut',
  missing_features: 'Missing features',
  product_issues: 'Product issues',
  support_experience: 'Support experience',
  switched_to_competitor: 'Switched to a competitor',
  low_adoption: 'Low adoption',
  business_closed: 'Business closed',
  acquired_or_merged: 'Acquired or merged',
  payment_failure: 'Payment failure',
  other: 'Other',
};

export const PREVIEW_STATUS = {
  valid: {
    title: 'Every row passed',
    body: 'Every data row matches the account contract.',
  },
  partially_valid: {
    title: 'Some rows were rejected',
    body: 'The accepted rows match the account contract; each rejected row is listed with its reason.',
  },
  invalid: {
    title: 'No row passed',
    body: 'No data row matches the account contract. Each problem is listed below.',
  },
  mapping_required: {
    title: 'Map the required fields',
    body: 'A required field could not be matched to a column, so no row was checked yet. Choose the columns below and check the file again.',
  },
} as const;
