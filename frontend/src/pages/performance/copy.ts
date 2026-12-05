/**
 * The performance page's words. Each sentence that carries a figure writes
 * it from a served field through ``lib/format``; none claims more than the
 * evaluation supports (a re-used holdout is never "independent", a cut is
 * never "optimal", a probability is similarity to past churners, not cause).
 *
 * The constants hold the English source; a component puts one in the
 * reader's language with ``t`` (``messages``) as it renders. The functions
 * return their text already translated.
 */
import { cut, decimal, localDigits, money } from '../../lib/format';
import { t } from './messages';
import type { Calibration, Candidate, Cut, Selection } from './performance';
import { binLabel, precisionOf, recallOf, score, type Bin } from './performance';

export const TITLE = 'How good is the ranking, and where is it blind?';

export function lede(
  folds: number | null,
  train: number,
  validation: number,
  recorded: boolean,
): string {
  const chosen =
    folds === null
      ? t(
          'Chosen by cross-validation on {0} training customers; the cut, and whether to keep calibration, were decided on {1} validation customers.',
          train,
          validation,
        )
      : t(
          'Chosen by {0}-fold cross-validation on {1} training customers; the cut, and whether to keep calibration, were decided on {2} validation customers.',
          folds,
          train,
          validation,
        );
  return `${chosen} ${t(
    recorded
      ? "Test figures are the partition's one recorded release, counts and rates only, read on a re-used holdout."
      : 'No test evaluation is shown for this model, so no figure here is a test result.',
  )}`;
}

export const ROLES = {
  train: 'Chose the model and tuned it, by cross-validation.',
  validation:
    'Set the cut and decided whether to keep calibration, so its figures are somewhat optimistic, threshold figures most.',
  recorded: 'A re-used holdout: a re-checked estimate, not an independent one.',
} as const;

/** "02b2466d…47a9": enough of a SHA-256 to tell two artifacts apart. */
export function shortSha(sha: string): string {
  return sha.length > 12 ? `${sha.slice(0, 8)}…${sha.slice(-4)}` : sha;
}

export function evaluatedOn(iso: string): string {
  return iso.slice(0, 10);
}

/** The note over a page that shows a recorded test evaluation. */
export const REUSED_HOLDOUT = 'A re-used holdout, not an untouched one.';

/** The server's reason, in a sentence (``Withheld`` shows it marked as the API's text). */
export function withheld(reason: string): string {
  return t('Validation outcomes are withheld: {0}', reason);
}

export const WITHHELD = 'Validation outcomes are withheld: {0}';

export const UNAVAILABLE = 'Validation figures are not available for the served model.';

export const MISMATCH =
  'The served model changed while this page loaded: its figures and its description no longer describe the same artifact.';

export const FAILED = 'The model’s evaluation could not be loaded, so nothing can be shown yet.';

// --- the partitions and their tiles ------------------------------------------------

export const PARTITION_NAMES = { validation: 'Validation', test: 'Test' } as const;

export const VALIDATION_NOTE =
  'Measured live on the validation customers, which set the cut and decided calibration, so these figures are somewhat optimistic. Ranking and probability figures do not depend on the cut. Churn is the positive class throughout.';

export const TEST_NOTE =
  'The recorded test release at its one cut: the two-by-two table and the rates it gives. Accuracy is listed last: it counts every customer left alone who stayed as right.';

export const NO_TEST = 'No test figures shown';

/** What PR-AUC and ECE mean, for their term tips: no figure of a particular model. */
export const PR_AUC_TIP =
  'How well the model ranks real churners above everyone else, focused on the customers it flags. Random guessing scores about the churn rate; 1.0 is perfect.';

export const ECE_TIP =
  'How far a predicted probability is from what actually happened, on average. Lower is closer.';

export function churnersFlagged(tp: number, positives: number): string {
  return t('{0} of {1} churners flagged', tp, positives);
}

/** Who the flagged turned out to be, from the two cells, never their sum. */
export function flaggedOutcomes(tp: number, fp: number): string {
  return t('of the flagged, {0} churned and {1} stayed', tp, fp);
}

export const TEST_SCOPE =
  "Test customers are listed with their flags and scores, so a figure about any group of them is read against known people. The test record holds the partition's own table only: no ranking score, segment, bin, calibration error or second cut is published for it.";

// --- the test record, one square per customer ----------------------------------------

/** What each outcome is called on the waffle, the cards and the matrix. */
export const OUTCOME_NAMES = {
  tp: { short: 'caught', long: 'flagged, churned' },
  fn: { short: 'missed', long: 'not flagged, churned' },
  fp: { short: 'offers to stayers', long: 'flagged, stayed' },
  tn: { short: 'left alone', long: 'not flagged, stayed' },
} as const;

export const WAFFLE_MISMATCH =
  "The record's four cells do not add up to its customers, so no square-per-customer picture is drawn.";

export function waffleSubtitle(n: number, threshold: number): string {
  return t(
    'Each square is one of the {0} test customers, by what the cut {1} did.',
    n,
    cut(threshold),
  );
}

export function waffleLabel(
  counts: { tp: number; fn: number; fp: number; tn: number },
  threshold: number,
): string {
  return t(
    'Test customers at the cut {0}, one square each: {1} caught, {2} missed, {3} offers to stayers, {4} left alone.',
    cut(threshold),
    counts.tp,
    counts.fn,
    counts.fp,
    counts.tn,
  );
}

/** The three plain-language cards: raw counts of the record, no ratio or rescaling. */
export function plainCaught(tp: number, positives: number): string {
  return t('Of the {0} test customers who churned, {1} were flagged.', positives, tp);
}

export function plainOffers(tp: number, fp: number): string {
  return t('Among the customers flagged, {0} churned and {1} stayed.', tp, fp);
}

export function plainMissed(fn: number, threshold: number): string {
  return t(
    '{0} test customers who churned scored below the cut {1} and were not flagged.',
    fn,
    cut(threshold),
  );
}

// --- errors at a cut --------------------------------------------------------------

export function offerCost(cost: number, currency: string): string {
  return t('{0} each if offered, assumed', money(cost, currency));
}

/** The explored validation cut in one line: the sweep point's own figures. */
export function readoutAt(
  threshold: number,
  flagged: number,
  precision: string,
  recall: string,
  f1: string,
): string {
  return t(
    'At {0}: {1} flagged · precision {2} · recall {3} · F1 {4}.',
    cut(threshold),
    flagged,
    precision,
    recall,
    f1,
  );
}

/** The test record's table in one line, cell by cell. */
export function recordAt(threshold: number, tp: number, fn: number, fp: number): string {
  return t(
    'At {0}: {1} churners caught, {2} missed; {3} offers to stayers.',
    cut(threshold),
    tp,
    fn,
    fp,
  );
}

export const ONE_CUT =
  'The test release is recorded at one cut only: no other cut, curve or ranking score of it is published.';

export const NOT_OPTIMAL = 'One cut under one set of assumptions, not a universal optimum.';

export const PR_HINT =
  'Hover to read a cut; a click loads it into the fader, the keyboard way to move the cut.';

export function prLabel(
  shipped: Cut | undefined,
  current: Cut | undefined,
  churners: number,
): string {
  const at = (p: Cut) =>
    [cut(p.threshold), precisionOf(p.flagged, p.precision), recallOf(churners, p.recall)] as const;
  return (
    t('Validation precision against recall across cuts that flag someone') +
    (shipped ? t('; the served cut {0} has precision {1} and recall {2}', ...at(shipped)) : '') +
    (current && current !== shipped
      ? t('; the explored cut {0} has precision {1} and recall {2}', ...at(current))
      : '') +
    '.'
  );
}

// --- calibration ------------------------------------------------------------------

/** A calibration method as the API names it ("isotonic"), for a sentence. */
function methodName(method: string): string {
  return t.known(method.charAt(0).toUpperCase() + method.slice(1));
}

export function calibrationSentence(calibration: Calibration): string {
  const { method, uncalibrated_ece: before, calibrated_ece: after, epsilon } = calibration;
  const clamp =
    epsilon === null
      ? ''
      : ` ${t(
          'Probabilities are clamped to [ε, 1 − ε], ε = {0}.',
          localDigits(epsilon.toExponential(1)),
        )}`;
  if (method !== null) {
    const kept =
      before !== null && after !== null
        ? t(
            '{0} calibration was kept because validation ECE on raw probabilities fell from {1} to {2}.',
            methodName(method),
            score(before),
            score(after),
          )
        : t('{0} calibration was kept.', methodName(method));
    return kept + clamp;
  }
  if (before !== null && after !== null) {
    return (
      t(
        'Calibration was tried and not kept: validation ECE on raw probabilities was {0} calibrated against {1} without.',
        score(after),
        score(before),
      ) + clamp
    );
  }
  return t('The served probabilities are not calibrated.') + clamp;
}

export type ReliabilityBin = Pick<Bin, 'low' | 'high'>;

/** What the calibration chart's bins are: tenths, or the intervals between the cuts a
 * public demo publishes its sweep at (which are uneven, and wider). */
export function calibrationSubtitle(bins: readonly ReliabilityBin[] | null): string {
  if (!bins || bins.length === 0)
    return t('Observed churn against the mean stated probability, for validation customers.');
  const tenths = bins.every((bin) => Math.abs(bin.high - bin.low - 0.1) < 1e-9);
  return tenths
    ? t(
        'Observed churn against the mean stated probability, for validation customers in tenths of probability.',
      )
    : t(
        'Observed churn against the mean stated probability, for validation customers between the cuts the sweep is published at.',
      );
}

/** The bins too small to draw, said where a sighted reader sees the chart. */
export function notDrawn(bins: readonly Bin[]): string {
  const hidden = bins.filter((bin) => bin.rate === null);
  if (hidden.length === 0) return '';
  const listed = hidden
    .map((bin) => t('{0} ({1} customers)', binLabel(bin), bin.customers))
    .join(', ');
  return hidden.length > 1
    ? t('Not drawn: {0}, fewer than 20 customers each.', listed)
    : t('Not drawn: {0}, fewer than 20 customers.', listed);
}

export const AT_HALF_CAVEAT =
  'Brier is the comparable figure; precision and recall at one cut move because calibration rescales the probabilities.';

export const ECE_NOTE =
  'ECE weights every bin, including bins too small to plot; it is measured on the served, clamped probabilities.';

// --- the one-standard-error rule -------------------------------------------------

export function cv(value: number): string {
  return decimal(value, 4);
}

export function selectionSubtitle(folds: number): string {
  return t(
    'Which candidates sit within one standard error of the leader? {0}-fold cross-validated PR-AUC on training customers, ±1 standard error.',
    folds,
  );
}

/**
 * The cutoff, as the leader's score less one standard error when the
 * comparison report's leader agrees with the artifact's record to the digits
 * shown; a report from another training run would make the sum not hold.
 */
export function cutoffCaption(selection: Selection, leader: Candidate | undefined): string {
  if (leader && Math.abs(leader.cv_pr_auc - selection.standard_error - selection.cutoff) < 5e-5)
    return t(
      'cutoff {0} = {1} − {2}',
      cv(selection.cutoff),
      cv(leader.cv_pr_auc),
      cv(selection.standard_error),
    );
  return t('cutoff {0}', cv(selection.cutoff));
}

export function selectionNote(
  leader: Candidate | undefined,
  chosen: Candidate | undefined,
  lead: number | null | undefined,
  name: (model: string) => string,
): string {
  const simplest = () => t('The simplest model inside the cutoff is chosen.');
  if (!leader || !chosen) return simplest();
  if (leader === chosen)
    return t('{0} leads and is the simplest model inside the cutoff.', name(chosen.model));
  if (lead === null || lead === undefined) return simplest();
  return t(
    '{0} leads {1} by {2}, inside one standard error, so the simpler model is chosen.',
    name(leader.model),
    name(chosen.model),
    cv(lead),
  );
}

export const CANDIDATES_NOTE =
  'Candidates are scored uncalibrated: validation figures here describe the candidates as compared, not the served, calibrated model.';

// --- segments ---------------------------------------------------------------------

export function segmentsTitle(threshold: number): string {
  return t('Performance by segment at {0}', cut(threshold));
}

export function segmentsSubtitle(threshold: number): string {
  return t(
    'Does an aggregate recall hide a segment the model never flags? Validation customers at the cut {0}.',
    cut(threshold),
  );
}

export const UNSCANNED =
  'Not scanned: nobody in the segment is flagged although some churned. Not scanned is not the same as no risk. Precision is “—” where nothing is flagged: undefined, not zero.';

export const SMALL = 'fewer than 20 customers';

export const GENDER =
  'Gender is not a model input; it is shown because leaving a column out does not show the groups are treated alike. A descriptive check, not a fairness certification.';

// --- footer -----------------------------------------------------------------------

/** The footer; ``{=0}`` is the command (``EVALUATE``), set as written in every language. */
export const FOOTER =
  'This page computes nothing from the test partition; test figures, when shown, are the record {=0} wrote for this artifact.';

export const EVALUATE = 'make evaluate CONFIRM=yes';
