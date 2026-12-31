/**
 * What an experiment can say: both arms side by side, and what the figures do not show. An
 * account without a known outcome is one count for each arm, whether its outcome was recorded
 * as unknown or never recorded: told apart, the two would give away the arm of an account
 * whose record is read under Outcomes. While those accounts are listed to be completed, the
 * figures of the arms are hidden: with nothing unknown in one arm, every account listed would
 * be of the other.
 */
import { useState, type ReactNode } from 'react';
import { Disclosure } from '../../../components/ui/Disclosure';
import { localDigits } from '../../../lib/format';
import { count } from '../../format';
import v2 from '../../V2.module.css';
import type { ArmSummary, TrialAnalysis } from '../../workflow/api';
import { ARM_LABEL, SMALL_ARM_MATURED } from '../../workflow/copy';
import { ServerSentence } from '../../workflow/parts';
import { t } from './messages';
import { NotKnown } from './NotKnown';
import styles from './Page.module.css';
import { notKnownIn, RangeNotes, RangesMeet, rateOf } from './Range';

const notKnown = (arm: ArmSummary) => arm.unknown + arm.missing;

export function Result({ analysis, active }: { analysis: TrialAnalysis; active: boolean }) {
  const [listed, setListed] = useState(false);
  const arms: readonly ArmSummary[] = [analysis.control, analysis.treatment];
  const difference = analysis.itt_retention_rate_difference.treatment_minus_control_pp;
  return (
    <>
      <RangesMeet analysis={analysis} />
      {difference !== null && (
        <p className={styles.text}>
          {t('ITT difference, treatment minus control')}:{' '}
          <strong>{t('{0} pp', localDigits(difference))}</strong>
        </p>
      )}
      <Arms arms={arms} hidden={listed} />
      <RangeNotes analysis={analysis} />
      {active && (
        <NotKnown
          trialId={analysis.experiment_id}
          version={analysis.experiment_version}
          due={notKnownIn(analysis)}
          onShown={setListed}
        />
      )}
      <Disclosure summary={t('Limitations and the diagnostic')}>
        {listed ? (
          <p>{t('Hidden while the list of accounts is open: these figures could tell an arm.')}</p>
        ) : (
          <Limits analysis={analysis} arms={arms} />
        )}
      </Disclosure>
    </>
  );
}

function Arms({ arms, hidden }: { arms: readonly ArmSummary[]; hidden: boolean }) {
  const columns: [name: string, value: (arm: ArmSummary) => ReactNode, hides?: true][] = [
    ['Assigned', (arm) => count(arm.assigned)],
    ['Matured', (arm) => count(arm.matured)],
    ['Retained', (arm) => count(arm.retained), true],
    ['Churned', (arm) => count(arm.churned), true],
    ['Not known', (arm) => count(notKnown(arm)), true],
    ['Retention rate', rate, true],
  ];
  return (
    <div role="table" aria-label={t('Assigned accounts by arm')} className={styles.arms}>
      <div role="row" className={styles.columns}>
        <span role="columnheader">{t('Arm')}</span>
        {columns.map(([name]) => (
          <span key={name} role="columnheader">
            {t(name)}
          </span>
        ))}
      </div>
      {arms.map((arm) => (
        <div role="row" key={arm.arm} className={styles.row}>
          <span role="rowheader">{t(ARM_LABEL[arm.arm])}</span>
          {columns.map(([name, value, hides]) => (
            <span role="cell" key={name}>
              <span aria-hidden="true" className={styles.label}>
                {t(name)}
              </span>
              {hidden && hides ? <span className={styles.hides}>{t('hidden')}</span> : value(arm)}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The arm's rate, the range it is in, or why it has neither. */
function rate(arm: ArmSummary): ReactNode {
  const known = rateOf(arm);
  if (known !== null) return <strong className={styles.rate}>{known}</strong>;
  return arm.itt_retention_rate.unavailable === 'no_matured_assignments'
    ? t('No assignment in this arm has matured yet.')
    : t('No rate');
}

const armName = (arm: ArmSummary): string => t(ARM_LABEL[arm.arm]).toLowerCase();

/** One arm, or both joined in the reader's language. */
function armList(arms: readonly ArmSummary[]): string {
  const [first, second] = arms.map(armName);
  return second === undefined ? (first ?? '') : t('{0} and {1}', first ?? '', second);
}

/** Each arm with a count of the kind, as "control: 2, treatment: 3". */
function armCounts(arms: readonly ArmSummary[], of: (arm: ArmSummary) => number): string {
  return arms
    .filter((arm) => of(arm) > 0)
    .map((arm) => t('{0}: {1}', armName(arm), count(of(arm))))
    .join(', ');
}

function Limits({ analysis: a, arms }: { analysis: TrialAnalysis; arms: readonly ArmSummary[] }) {
  const observed = a.observed_outcome_difference.treatment_minus_control_pp;
  // "Unknown" and "missing" are one limitation here, told where the first of the two stands.
  const together = a.limitations.find(({ code }) => NOT_KNOWN.has(code));
  return (
    <>
      <p>
        {t('Observed outcomes only (a diagnostic, not the ITT estimate)')}:{' '}
        <strong>
          {observed !== null
            ? t('{0} pp', localDigits(observed))
            : t(
                'The diagnostic needs an observed outcome in both arms. None for: {0}.',
                armList(arms.filter((arm) => arm.observed_outcome_diagnostic.observed === 0)),
              )}
        </strong>
      </p>
      <ul aria-label={t('Limitations')} className={v2.list}>
        <li>
          <ServerSentence text={a.statement} />
        </li>
        {a.limitations
          .filter((l) => !NOT_KNOWN.has(l.code) || l === together)
          .map((l) => (
            <li key={l.code}>{limitation(l.code, l.message, a, arms)}</li>
          ))}
      </ul>
    </>
  );
}

const NOT_KNOWN: ReadonlySet<string> = new Set(['missing_outcomes', 'unknown_outcomes']);

/**
 * A limitation in the page's words, from its code and the analysis's own counts; the
 * API's sentence only for a code this page does not know.
 */
function limitation(
  code: string,
  message: string,
  a: TrialAnalysis,
  arms: readonly ArmSummary[],
): ReactNode {
  const small = (arm: ArmSummary) => arm.matured > 0 && arm.matured < SMALL_ARM_MATURED;
  switch (code) {
    case 'descriptive_only':
      return t(
        'The comparison describes observed outcomes by assigned arm. It does not establish causality or statistical significance.',
      );
    case 'immature_assignments':
      return t(
        'Not yet in the matured population, as their outcome window ends after the measurement date: {0}.',
        armCounts(arms, (arm) => arm.immature),
      );
    case 'missing_outcomes':
    case 'unknown_outcomes':
      return t('Assigned accounts without a known outcome: {0}.', armCounts(arms, notKnown));
    case 'incomplete_outcome_data':
      return t(
        'The ITT retention rate is unavailable for {0}: missing and unknown outcomes are not imputed. The observed-outcome diagnostic leaves those accounts out, so it is not the ITT estimate.',
        armList(
          arms.filter((arm) => arm.itt_retention_rate.unavailable === 'incomplete_outcome_data'),
        ),
      );
    case 'itt_comparison_unavailable':
      return t(
        'The comparison needs a complete-data ITT retention rate in both arms. Not available for: {0}.',
        armList(arms.filter((arm) => arm.itt_retention_rate.percent === null)),
      );
    case 'small_arm':
      return t(
        'Arms with fewer than {0} matured accounts: {1}. Each account moves the rate by several points.',
        count(SMALL_ARM_MATURED),
        armCounts(arms.filter(small), (arm) => arm.matured),
      );
    case 'outcomes_not_used':
      return t(
        'Outcome records that match no assignment’s account and outcome window, and are not in this analysis: {0}.',
        count(a.outcomes_not_used),
      );
    default:
      return <ServerSentence text={message} />;
  }
}
