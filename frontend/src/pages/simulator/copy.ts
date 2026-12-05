/**
 * The simulator's words. Each sentence that carries a figure takes it from
 * the response (or the served bounds) and only writes it; none works one out.
 * Three kinds of figure are kept apart in the words as on the page: the
 * assumptions the reader sets, the counts measured on validation customers,
 * and the money simulated from both.
 *
 * Every sentence is English source, put in the reader's language when it is
 * shown (``messages.ts``); the constants below stay English, and are passed
 * through ``t`` where they are drawn.
 */
import type { Sweep, SweepPoint } from '../../api/queries';
import {
  cut,
  cutKey,
  decimal,
  minorDigits,
  months,
  pct,
  price,
  signedMoney,
} from '../../lib/format';
import { t } from './messages';
import {
  ADVANCED,
  FIELDS,
  MAX_TEXT,
  type Change,
  type Scenario,
  type Echo,
  type FieldKey,
  type FieldProblem,
  type FieldSpec,
  type Range,
  type Status,
} from './simulator';

export { t };

export const LEDE =
  'A model that ranks customers well still needs someone to decide where to draw the line. ' +
  'Set what an offer costs and how often you assume it works; the API works out the curve ' +
  'and the recommended cut on the validation partition.';

export const SIMULATED_NOTE = {
  title: 'Simulated, not measured.',
  body:
    'The dataset holds no retention-campaign outcomes, so the success rate is an assumption ' +
    'you supply, not an estimate, and no amount here has been observed. The counts at a cut ' +
    'compare the model’s scores with what validation customers did; the money assumes your inputs.',
};

/** English source: ``label`` names the field, ``noun`` is it inside a sentence. */
export const FIELD_COPY: Record<FieldKey, { label: string; noun: string }> = {
  cost: { label: 'Cost of one offer', noun: 'the cost of one offer' },
  success: { label: 'Offer success rate', noun: 'the success rate' },
  horizon: { label: 'Revenue horizon', noun: 'the horizon' },
  margin: { label: 'Gross margin', noun: 'the gross margin' },
};

/** A field's name, in the reader's language. */
export function fieldLabel(key: FieldKey): string {
  return t(FIELD_COPY[key].label);
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A value of ``spec``'s field, in its units: "$12.50", "30%", "12 months". */
export function fieldValue(spec: FieldSpec, value: number, currency: string): string {
  if (spec.unit === 'money') return price(value, currency);
  if (spec.unit === 'percent') return pct(value, 0);
  return months(value);
}

export function rangeText(
  spec: FieldSpec,
  range: Pick<Range, 'min' | 'max'>,
  currency: string,
): string {
  if (spec.unit === 'months') return t('{0} to {1} months', range.min, range.max);
  return t(
    '{0} to {1}',
    fieldValue(spec, range.min, currency),
    fieldValue(spec, range.max, currency),
  );
}

/** Under a field: what the API accepts, and the configured default. */
export function boundsNote(spec: FieldSpec, range: Range, fallback: number, currency: string) {
  return t(
    '{0} · default {1}',
    rangeText(spec, range, currency),
    fieldValue(spec, fallback, currency),
  );
}

export function fieldMessage(spec: FieldSpec, problem: FieldProblem, currency: string): string {
  const noun = t(FIELD_COPY[spec.key].noun);
  const Noun = capital(noun);
  switch (problem.reason) {
    case 'required':
      return t('Enter {0}.', noun);
    case 'long':
      return t('{0} is written in at most {1} characters.', Noun, MAX_TEXT);
    case 'format':
      return t(
        '{0} is a number, written in digits with a point or a comma for any decimals.',
        Noun,
      );
    case 'whole':
      return t('{0} is a whole number of months.', Noun);
    case 'step': {
      if (spec.unit !== 'money') return t('{0} is in whole percents.', Noun);
      const digits = minorDigits(currency);
      return digits === 0
        ? t('{0} is a whole amount.', Noun)
        : t('{0} has at most {1} decimal places.', Noun, digits);
    }
    case 'range':
      return t('{0} is {1}.', Noun, rangeText(spec, problem, currency));
  }
}

/** The assumptions a response was worked out for, from its echo, and on whom. */
export function provenance(sweep: Sweep): string {
  const a = sweep.assumptions;
  return t(
    'Figures for a {0} offer, {1} success, a {2}-month horizon and {3} margin, on {4} validation customers ({5} churned).',
    price(a.retention_offer_cost, a.currency),
    pct(a.offer_success_rate, 0),
    a.expected_horizon_months,
    pct(a.gross_margin, 0),
    sweep.customers,
    sweep.churners,
  );
}

/** What the reader must know about the figures shown, when they are not for what is set. */
export function statusNote(status: Status, shown: boolean): string | null {
  switch (status) {
    case 'updating':
      return t(
        'Updating. Until the new figures arrive, those below are for the assumptions they name.',
      );
    case 'unsent':
      return shown
        ? t(
            'Not sent: correct the marked field. The figures below are for the assumptions they name.',
          )
        : t('Not sent: correct the marked field.');
    case 'mismatch':
      return t(
        'The server answered for other assumptions than those set: the figures below are for the ones they name.',
      );
    default:
      return null;
  }
}

/** Which way the net goes, as it is shown: a stable key for the stylesheet, never a word. */
export function netSign(net: number, currency: string): 'gain' | 'loss' | 'even' {
  const amount = signedMoney(net, currency);
  return amount.startsWith('+') ? 'gain' : amount.startsWith('−') ? 'loss' : 'even';
}

/** The net as shown, with a word for its direction, so the sign is never told by colour alone. */
export function netParts(net: number, currency: string) {
  const amount = signedMoney(net, currency);
  const sign = netSign(net, currency);
  const word = sign === 'gain' ? t('net gain') : sign === 'loss' ? t('net loss') : t('break-even');
  return { amount, word };
}

/** Precision is not defined where nothing is flagged; the API writes it as 0 there. */
export function precisionText(point: Pick<SweepPoint, 'flagged' | 'precision'>): string {
  return point.flagged === 0 ? '—' : decimal(point.precision, 3);
}

/** Recall is not defined without churners; the API writes it as 0 then. */
export function recallText(point: Pick<SweepPoint, 'recall'>, churners: number): string {
  return churners === 0 ? '—' : decimal(point.recall, 3);
}

/** A pinned scenario's assumptions, short: "$50 · 30% · 12 mo · 65%". */
export function pinSummary(a: Echo): string {
  return t(
    '{0} · {1} · {2} mo · {3}',
    price(a.retention_offer_cost, a.currency),
    pct(a.offer_success_rate, 0),
    a.expected_horizon_months,
    pct(a.gross_margin, 0),
  );
}

/** Why the recommendation is not simply the peak, in the response's own figures. */
export function whyNotPeak(sweep: Sweep): string {
  const { peak, recommended: rec } = sweep;
  const currency = sweep.assumptions.currency;
  const offer = price(sweep.assumptions.retention_offer_cost, currency);
  const net = (value: number) => signedMoney(value, currency);
  if (peak.net_benefit <= 0)
    return rec.flagged === 0
      ? t(
          'No cut pays under these assumptions: the best simulated net is {0}, at {1}. The recommendation, {2}, flags no one.',
          net(peak.net_benefit),
          cut(peak.threshold),
          cut(rec.threshold),
        )
      : t(
          'No cut pays under these assumptions: the best simulated net is {0}, at {1}. The recommendation, {2}, flags {3} {3|customer|customers}.',
          net(peak.net_benefit),
          cut(peak.threshold),
          cut(rec.threshold),
          rec.flagged,
        );
  const same = cutKey(peak.threshold) === cutKey(rec.threshold);
  if (sweep.assumptions.retention_offer_cost === 0)
    return same
      ? t(
          'With an offer that costs nothing there is no tolerance, and the recommendation is the peak: {0}, at {1}.',
          cut(rec.threshold),
          net(rec.net_benefit),
        )
      : t(
          'With an offer that costs nothing there is no tolerance: the recommendation, {0} ({1}), is the highest cut whose net equals the peak’s ({2}, {3}).',
          cut(rec.threshold),
          net(rec.net_benefit),
          cut(peak.threshold),
          net(peak.net_benefit),
        );
  if (same)
    return t(
      'The recommendation is the peak: {0}, at {1}. No higher cut comes within one offer ({2}) of it.',
      cut(rec.threshold),
      net(rec.net_benefit),
      offer,
    );
  return t(
    'The peak sits at {0} ({1}). The recommendation, {2} ({3}), is the highest cut whose net is within one offer ({4}) of it: on a figure built from an assumed success rate, cuts that close are treated as indistinguishable, and the tie goes to the higher cut, which makes fewer offers.',
    cut(peak.threshold),
    net(peak.net_benefit),
    cut(rec.threshold),
    net(rec.net_benefit),
    offer,
  );
}

/** How the API's recommended cut moves across the success rates it tried. */
export function sensitivityNote(rows: Sweep['sensitivity']): string | null {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return null;
  const keys = rows.map((row) => cutKey(row.threshold));
  if (keys.every((key) => key === keys[0]))
    return t('Across these rates the recommended cut stays at {0}.', cut(first.threshold));
  if (cutKey(first.threshold) === cutKey(last.threshold)) {
    // Keys on the 0.01 grid sort as their numbers do.
    const sorted = [...keys].sort();
    return t(
      'Across these rates the recommended cut moves between {0} and {1}.',
      cut(Number(sorted[0])),
      cut(Number(sorted.at(-1))),
    );
  }
  return t(
    'Across these rates the recommended cut moves from {0} at {1} to {2} at {3}: where to cut is a business decision as much as a model’s.',
    cut(first.threshold),
    pct(first.offer_success_rate, 0),
    cut(last.threshold),
    pct(last.offer_success_rate, 0),
  );
}

/** F1 is not defined where nothing is flagged or no one churned; the API writes it as 0 then. */
export function f1Text(point: Pick<SweepPoint, 'flagged' | 'f1'>, churners: number): string {
  return point.flagged === 0 || churners === 0 ? '—' : decimal(point.f1, 3);
}

/** The cut's figures in one line, each the response's own at that cut. */
export function readout(point: SweepPoint, churners: number): string {
  return t(
    'At {0}: {1} flagged · precision {2} · recall {3} · F1 {4}.',
    cut(point.threshold),
    point.flagged,
    precisionText(point),
    recallText(point, churners),
    f1Text(point, churners),
  );
}

export const CUT_CAPTION =
  'Customers scored at or above the cut get an offer. Only the cuts the API sent can be chosen; the labelled tick is the served cut.';

/** Why the cut cannot be chosen yet, by what the figures are. */
export function cutUnavailable(status: Status, malformed: boolean): string {
  if (status === 'withheld') return t('No cut can be chosen while the sweep is withheld.');
  if (status === 'failed')
    return t('No cut can be chosen: the sweep for these assumptions failed.');
  if (status === 'unsent') return t('No cut can be chosen until every assumption can be sent.');
  if (malformed)
    return t('No cut can be chosen: the sweep has no point at its own recommendation.');
  return t('The cuts arrive with the sweep.');
}

/** The Advanced controls' summary: the two values behind it, as set. */
export function advancedSummary(scenario: Scenario, currency: string): string {
  return FIELDS.filter((spec) => ADVANCED.includes(spec.key))
    .map((spec) => {
      const value = scenario.readings[spec.key].value;
      return t(
        '{0} {1}',
        fieldLabel(spec.key),
        value === null ? t('not set') : fieldValue(spec, value, currency),
      );
    })
    .join(' · ');
}

/** One changed field: "Cost of one offer $80 (default $50)". */
export function changeLine(change: Change, currency: string): string {
  const { spec, value, fallback } = change;
  const now = value === null ? t('cannot be sent') : fieldValue(spec, value, currency);
  return t(
    '{0} {1} (default {2})',
    fieldLabel(spec.key),
    now,
    fieldValue(spec, fallback, currency),
  );
}

export const AT_DEFAULTS = 'Every assumption is at the served default.';

export const SIDE_BY_SIDE =
  'Three cuts of the same response, read side by side: each figure is the API’s own at its cut, and nothing is subtracted from anything.';

export const NOT_A_POINT = 'not one of the cuts the API sent';

export const FORMULA_NOTE =
  'The API works every amount out from the counts at a cut and the assumptions as named; the page writes them and works none out.';
