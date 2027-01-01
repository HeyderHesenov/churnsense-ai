/**
 * What the rules see in an account (V2.5, release 1): each signal with the value it stands on,
 * drawn on the scale of its rule. The scale's limits are in the rule's own sentence; the page
 * draws them only for a sentence it knows, so a rule that changes is never drawn wrong.
 */
import { V25_HISTORY } from '../../../app/words';
import { Disclosure } from '../../../components/ui/Disclosure';
import { counted } from '../../../i18n/translate';
import { localDigits } from '../../../lib/format';
import type { AccountDetail, Assessment, Indicator } from '../../api';
import { LEVEL_LABEL } from '../../copy';
import { decimalText, count, longDate, shortDate } from '../../format';
import { ApiText } from '../../parts';
import { cents } from '../../percent';
import type { Used } from '../../usage';
import { Dot } from '../accounts/Dot';
import { CODES, phrase, SIGNAL_SHORT } from '../workbench/short';
import { explanation, nextStep, percentText, signalTitle, type Code } from '../workbench/signals';
import styles from './Account.module.css';
import { t } from './messages';

export function Rules({ data }: { data: AccountDetail }) {
  const { assessment } = data;
  const { indicators } = assessment;
  return (
    <section aria-labelledby="rules-title" className={styles.card}>
      <div className={styles.cardHead}>
        <h2 id="rules-title">{t('What the rules see')}</h2>
        <span className={styles.level}>
          <Dot level={assessment.level ?? 'not_assessed'} />
          {t(LEVEL_LABEL[assessment.level ?? 'not_assessed'])}
        </span>
      </div>
      {indicators.length > 0 && (
        <ul
          aria-label={t('Signals')}
          className={styles.signals}
          data-several={indicators.length > 1 || undefined}
        >
          {indicators.map((indicator) => (
            <Signal key={indicator.code} indicator={indicator} alone={indicators.length === 1} />
          ))}
        </ul>
      )}
      <Quiet assessment={assessment} />
      <How data={data} />
    </section>
  );
}

/** The rules that gave no signal, and those that could not be checked, each with its reason. */
function Quiet({ assessment }: { assessment: Assessment }) {
  if (assessment.eligibility === 'not_assessed') {
    return assessment.not_assessed_reason ? (
      <p className={styles.p}>
        <ApiText text={assessment.not_assessed_reason} />
      </p>
    ) : null;
  }
  const skipped = assessment.rules_not_applied;
  const known = new Set<string>([
    ...assessment.indicators.map(({ code }) => code),
    ...skipped.map(({ rule }) => rule),
  ]);
  const quiet = CODES.filter((code) => !known.has(code));
  const short = (rule: string) =>
    Object.hasOwn(SIGNAL_SHORT, rule) ? t(SIGNAL_SHORT[rule as Code]) : rule;
  const reasons = [...new Set(skipped.map(({ reason }) => reason))];
  return (
    <div className={styles.quiet}>
      {quiet.length > 0 && (
        <p>
          <strong>{t('No signal from:')}</strong> {phrase(quiet.map(short), true)}.
        </p>
      )}
      {reasons.map((reason) => (
        <p key={reason}>
          <strong>
            {t(
              '{0}, not checked:',
              phrase(skipped.filter((r) => r.reason === reason).map(({ rule }) => short(rule))),
            )}
          </strong>{' '}
          <ApiText text={reason} />
        </p>
      ))}
    </div>
  );
}

function How({
  data: { assessment, next_step_context: context, subscription },
}: {
  data: AccountDetail;
}) {
  const step = nextStep(context, assessment, subscription.status);
  const version = <span translate="no">{assessment.method_version}</span>;
  const asOf = longDate(assessment.as_of_date);
  return (
    <Disclosure summary={t('How the rules read this account')}>
      <div className={styles.quiet}>
        <p>
          <strong>{t('Where to look first.')}</strong> <span lang={step.lang}>{step.text}</span>
        </p>
        <p>
          {assessment.trend_compared_with
            ? t.rich(
                'Rules {=0}, as of {1}, trends compared with {2}',
                version,
                asOf,
                shortDate(assessment.trend_compared_with),
              )
            : t.rich('Rules {=0}, as of {1}', version, asOf)}
        </p>
      </div>
    </Disclosure>
  );
}

interface Scale {
  /** The rule whose limits these are, as the API writes it. */
  rule: string;
  /** The same limits in the words of the generated history. */
  also?: string;
  /** Where the scale ends. */
  top: number;
  /** From, to, and the level between them. */
  zones: readonly (readonly [number, number, 'attention' | 'watch'])[];
  ticks: readonly number[];
}

const SCALES: Partial<Record<Code, Scale>> = {
  renewal_due: {
    rule: 'Attention when the renewal is 0 to 30 days away; watch at 31 to 60 days.',
    top: 90,
    zones: [
      [0, 30, 'attention'],
      [30, 60, 'watch'],
    ],
    ticks: [0, 30, 60, 90],
  },
  inactivity: {
    rule: 'Attention when no user has been active for 30 days or more; watch at 14 to 29 days.',
    top: 60,
    zones: [
      [14, 30, 'watch'],
      [30, 60, 'attention'],
    ],
    ticks: [0, 14, 30, 60],
  },
  low_active_user_coverage: {
    rule: 'Active users as a share of purchased seats: attention below 10%; watch from 10% to below 25%.',
    ...(V25_HISTORY && {
      also: 'Average weekly active users as a share of purchased seats: attention below 10%; watch from 10% to below 25%.',
    }),
    top: 50,
    zones: [
      [0, 10, 'attention'],
      [10, 25, 'watch'],
    ],
    ticks: [0, 10, 25, 50],
  },
};

/** The value a signal stands on, with its meaning: "Renews in 10 days", "−45.3%". */
function observed({ code, observed: value }: Indicator): string | null {
  if (value === null) return null;
  const days = counted(Number(value), localDigits(value));
  switch (code) {
    case 'renewal_due':
      return value === '0'
        ? t('Renews today')
        : value === '1'
          ? t('Renews tomorrow')
          : t('Renews in {0} days', days);
    case 'inactivity':
      return t('{0} {0|day|days} without a user', days);
    case 'low_active_user_coverage':
      return t('{0} of seats in use', percentText(value));
    case 'sessions_decline':
    case 'key_actions_decline':
      return `−${percentText(value)}`;
    case 'payment_past_due':
      return localDigits(value);
  }
}

function Signal({
  indicator,
  alone,
}: {
  indicator: Indicator;
  /** The only one: its level is the account's, which the card's own heading gives. */
  alone: boolean;
}) {
  const title = signalTitle(indicator);
  const value = observed(indicator);
  const said = explanation(indicator);
  const scale = SCALES[indicator.code];
  return (
    <li className={styles.signal}>
      <div className={styles.signalHead}>
        <h3>{title}</h3>
        {!alone && (
          <span className={styles.level}>
            <Dot level={indicator.severity} />
            {t(LEVEL_LABEL[indicator.severity])}
          </span>
        )}
      </div>
      {value !== null && <p className={styles.observed}>{value}</p>}
      {scale &&
      indicator.observed !== null &&
      (indicator.rule === scale.rule || indicator.rule === scale.also) ? (
        <ScaleBar scale={scale} indicator={indicator} value={Number(indicator.observed)} />
      ) : (
        <Pair indicator={indicator} />
      )}
      <p className={styles.p} lang={said.lang}>
        {said.text}
      </p>
      <Disclosure summary={t('Evidence and the rule')}>
        <div className={styles.quiet}>
          {indicator.evidence.length > 0 && (
            <dl aria-label={t('Evidence: {0}', title)} className={styles.evidence}>
              {indicator.evidence.map((e) => (
                <div key={`${e.field}-${e.as_of_date}`}>
                  <dt>
                    <span translate="no">{e.field}</span> · {shortDate(e.as_of_date)}
                  </dt>
                  <dd translate="no">{evidenceValue(e.value)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p>
            {t.rich(
              'Rule: {0} · observed on {1}{2}',
              <ApiText key="rule" text={indicator.rule} />,
              shortDate(indicator.observed_on),
              indicator.compared_with
                ? t(', compared with {0}', shortDate(indicator.compared_with))
                : '',
            )}
          </p>
        </div>
      </Disclosure>
    </li>
  );
}

/** An evidence value: a count in the language's digits, a date written out, else as sent. */
function evidenceValue(value: number | string): string {
  if (typeof value === 'number') return count(value);
  if (/^\d+\.\d{2}$/.test(value)) return decimalText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? shortDate(value) : value;
}

/** Where the value stands between the rule's limits. The words beside it say the same. */
function ScaleBar({
  scale: { top, zones, ticks },
  indicator: { code, unit, observed_on: from },
  value,
}: {
  scale: Scale;
  indicator: Indicator;
  value: number;
}) {
  const at = (n: number) => (Math.min(n, top) / top) * 100;
  const mark = Math.max(0.6, Math.min(99.4, at(value)));
  const label = (n: number, last: boolean) =>
    // Days to the renewal run from the data's date, so the scale begins with it.
    code === 'renewal_due' && n === 0
      ? shortDate(from)
      : unit === 'percent'
        ? percentText(String(n))
        : last
          ? t('{0} {0|day|days}', n)
          : count(n);
  return (
    <div aria-hidden="true" className={styles.scale} data-code={code}>
      <svg viewBox="0 0 100 19" preserveAspectRatio="none">
        <rect y="5" width="100" height="9" className={styles.track} />
        {zones.map(([start, end, level]) => (
          <rect
            key={start}
            x={at(start)}
            y="5"
            width={at(end) - at(start)}
            height="9"
            className={styles.zone}
            data-level={level}
          />
        ))}
        <line x1={mark} x2={mark} y1="0" y2="19" className={styles.mark} />
      </svg>
      <div className={styles.ticks}>
        {ticks.map((n, i) => (
          <span key={n}>{label(n, i === ticks.length - 1)}</span>
        ))}
      </div>
    </div>
  );
}

/** A count of 30 days, or a weekly average as the API writes one ("14.25"). */
function countOf(value: number | string | undefined): Used | null {
  if (typeof value === 'number') return { size: value, text: count(value) };
  return V25_HISTORY && value !== undefined && /^\d+\.\d{2}$/.test(value)
    ? { size: cents(value), text: decimalText(value) }
    : null;
}

/** A fall's two counts, the earlier period's and the last one's, as the evidence gives them. */
function Pair({ indicator: { code, evidence, severity } }: { indicator: Indicator }) {
  if (code !== 'sessions_decline' && code !== 'key_actions_decline') return null;
  const [before, now] = evidence;
  const [from, to] = [countOf(before?.value), countOf(now?.value)];
  if (from === null || to === null) return null;
  // Both are of one kind: the evidence of a fall is one metric twice.
  const weekly = typeof before?.value === 'string';
  const top = Math.max(from.size, to.size, 1);
  return (
    <dl className={styles.pair}>
      {(
        [
          [weekly ? '4 weeks before' : '30 days before', from],
          [weekly ? 'Last 4 weeks' : 'Last 30 days', to],
        ] as const
      ).map(([name, value], i) => (
        <div key={name}>
          <dt>{t(name)}</dt>
          <dd>
            <svg aria-hidden="true" viewBox="0 0 100 9" preserveAspectRatio="none">
              <rect width="100" height="9" className={styles.track} />
              <rect
                width={(value.size / top) * 100}
                height="9"
                className={i === 0 ? styles.before : styles.zone}
                data-level={severity}
              />
            </svg>
            <span>{value.text}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
