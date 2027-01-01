/**
 * The Workbench API's signal sentences in the reader's language, keyed by the
 * stable identifiers the response carries (``code``, ``severity``, ``status``)
 * and filled with the response's own values (``observed``, ``evidence``).
 *
 * A sentence the API writes with a value in it (an explanation, where to look
 * first) is rebuilt from those identifiers and values, first in English: only
 * when that English is exactly what the API sent is the sentence shown in the
 * reader's language, English included, with its dates written as the page writes
 * every date (``longDate``: "October 31, 2026", never the API's "2026-10-31").
 * Anything else - a sentence this page does not know, or one the API words
 * differently - is shown as the API sent it, marked as English. Nothing the API
 * wrote is parsed, and no figure is computed: ``observed`` is the API's decimal
 * text, written with the language's decimal mark.
 */
import { V25_HISTORY } from '../../../app/words';
import { counted } from '../../../i18n/translate';
import { language } from '../../../i18n/lang';
import { localDigits } from '../../../lib/format';
import type { AccountStatus, Assessment, Indicator } from '../../api';
import { LEVEL_LABEL } from '../../copy';
import { longDate } from '../../format';
import { apiText } from '../../parts';
import { t } from './messages';

export type Code = Indicator['code'];

/** Each signal's title, by code: the API's own words (``risk.py``). */
export const SIGNAL_TITLE: Readonly<Record<Code, string>> = {
  payment_past_due: 'Payment past due',
  renewal_due: 'Renewal approaching',
  inactivity: 'No recent product activity',
  sessions_decline: 'Fewer sessions',
  key_actions_decline: 'Fewer key product actions',
  low_active_user_coverage: 'Low active-user coverage',
};

export interface Shown {
  text: string;
  /** "en" when the text stays as the API sent it on a page in another language. */
  lang: 'en' | undefined;
}

function asSent(text: string): Shown {
  return { text, lang: language() === 'en' ? undefined : 'en' };
}

/**
 * One full stop where a sentence ends on a date that ends with its own: the
 * Russian "31 октября 2026 г." closing "… продлению {0}." would read "г..".
 */
function oneStop(text: string): string {
  return text.replace(/(?<!\.)\.\.(?!\.)/g, '.');
}

/**
 * ``build()`` when ``english`` is what the API sent, else the API's text as sent. In
 * English too: the words are the API's, its ISO dates written as the page's dates.
 */
function rebuilt(served: string, english: string | null, build: () => string): Shown {
  if (english === null || english !== served) return asSent(served);
  return { text: oneStop(build()), lang: undefined };
}

/** A count as Python's ``f"{n:,}"`` writes it. */
function englishInt(value: number): string {
  return value.toLocaleString('en-US');
}

function englishPlural(value: number, one: string, many = `${one}s`): string {
  return `${englishInt(value)} ${value === 1 ? one : many}`;
}

/** A whole number written as the API's text ("53"), or null. */
function whole(text: string | null): number | null {
  return text !== null && /^\d+$/.test(text) ? Number(text) : null;
}

function wholeValue(value: number | string | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/** A weekly average as the API writes one ("1284.25"), or null. */
function averageValue(value: number | string | undefined): string | null {
  return V25_HISTORY && typeof value === 'string' && /^\d+\.\d{2}$/.test(value) ? value : null;
}

/** An average as Python writes it in a sentence, with separators: "1,284.25". */
function englishAverage(value: string): string {
  const [whole = '', part = ''] = value.split('.');
  return `${englishInt(Number(whole))}.${part}`;
}

function dateValue(value: number | string | undefined): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** The signal's title: the API's in English, by code in another language. */
export function signalTitle(indicator: Indicator): string {
  return language() === 'en' ? indicator.title : t(SIGNAL_TITLE[indicator.code]);
}

/** A percentage the API wrote as text ("45.3"), with the language's mark: "45,3 %". */
export function percentText(value: string): string {
  return t('{0}%', localDigits(value));
}

/** The API's observed value with its unit, from its exact text: "53 days", "45.3%". */
export function observedText(indicator: Indicator): string | null {
  const { observed, unit } = indicator;
  if (observed === null) return null;
  if (unit === 'percent') return percentText(observed);
  if (unit === 'days') {
    return t('{0} {0|day|days}', counted(Number(observed), localDigits(observed)));
  }
  return localDigits(observed);
}

/** What the signal observed, in business terms. */
export function explanation(indicator: Indicator): Shown {
  const served = indicator.explanation;
  const [first, second] = indicator.evidence;
  switch (indicator.code) {
    case 'payment_past_due':
      return apiText(served);
    case 'renewal_due': {
      const days = whole(indicator.observed);
      const date = dateValue(first?.value);
      if (days === null || date === null) return asSent(served);
      if (days === 0) {
        return rebuilt(served, `The next renewal is today, on ${date}.`, () =>
          t('The next renewal is today, on {0}.', longDate(date)),
        );
      }
      return rebuilt(
        served,
        `The next renewal is in ${englishPlural(days, 'day')}, on ${date}.`,
        () => t('The next renewal is in {0} {0|day|days}, on {1}.', days, longDate(date)),
      );
    }
    case 'inactivity': {
      const days = whole(indicator.observed);
      const date = dateValue(first?.value);
      if (days === null || date === null) return asSent(served);
      return rebuilt(
        served,
        `No user has been active for ${englishPlural(days, 'day')}, since ${date}.`,
        () => t('No user has been active for {0} {0|day|days}, since {1}.', days, longDate(date)),
      );
    }
    case 'sessions_decline':
    case 'key_actions_decline': {
      const baseline = first?.as_of_date;
      const observed = indicator.observed;
      const averages = [averageValue(first?.value), averageValue(second?.value)] as const;
      if (averages[0] !== null && averages[1] !== null && baseline && observed !== null) {
        const [from, to] = [englishAverage(averages[0]), englishAverage(averages[1])];
        const [key, what] =
          indicator.code === 'sessions_decline'
            ? ([
                'Average weekly sessions fell from {0} to {1} ({2} lower) against the 4 weeks to {3}.',
                'sessions',
              ] as const)
            : ([
                'Average weekly key product actions fell from {0} to {1} ({2} lower) against the 4 weeks to {3}.',
                'key product actions',
              ] as const);
        return rebuilt(
          served,
          `Average weekly ${what} fell from ${from} to ${to} (${observed}% lower) against the 4 weeks to ${baseline}.`,
          () =>
            t(key, localDigits(from), localDigits(to), percentText(observed), longDate(baseline)),
        );
      }
      const before = wholeValue(first?.value);
      const now = wholeValue(second?.value);
      if (before === null || now === null || !baseline || observed === null) {
        return asSent(served);
      }
      const sessions = indicator.code === 'sessions_decline';
      const words = sessions ? 'sessions' : 'key product actions';
      const english = `30-day ${words} fell from ${englishInt(before)} to ${englishInt(now)} (${observed}% lower) against the 30 days before ${baseline}.`;
      return rebuilt(served, english, () =>
        t(
          sessions
            ? '{0}-day sessions fell from {1} to {2} ({3} lower) against the {4} days before {5}.'
            : '{0}-day key product actions fell from {1} to {2} ({3} lower) against the {4} days before {5}.',
          30,
          before,
          now,
          percentText(observed),
          30,
          longDate(baseline),
        ),
      );
    }
    case 'low_active_user_coverage': {
      const seats = wholeValue(second?.value);
      const observed = indicator.observed;
      const average = averageValue(first?.value);
      if (average !== null && seats !== null && observed !== null) {
        const users = englishAverage(average);
        return rebuilt(
          served,
          `${users} active users in an average week for ${englishPlural(seats, 'purchased seat')}: ${observed}% coverage.`,
          () =>
            t(
              '{0} active users in an average week for {1} {1|purchased seat|purchased seats}: {2} coverage.',
              localDigits(users),
              seats,
              percentText(observed),
            ),
        );
      }
      const users = wholeValue(first?.value);
      if (users === null || seats === null || observed === null) return asSent(served);
      const english = `${englishPlural(users, 'active user')} for ${englishPlural(seats, 'purchased seat')}: ${observed}% coverage.`;
      return rebuilt(served, english, () =>
        t(
          '{0} {0|active user|active users} for {1} {1|purchased seat|purchased seats}: {2} coverage.',
          users,
          seats,
          percentText(observed),
        ),
      );
    }
  }
}

/** Where the leading signal points first, in English (as ``workbench._focus``) and translated. */
function focus(lead: Indicator): { english: string; build: () => string } | null {
  const value = lead.evidence[0]?.value;
  switch (lead.code) {
    case 'payment_past_due':
      return {
        english: 'Check the overdue payment with billing.',
        build: () => t('Check the overdue payment with billing.'),
      };
    case 'renewal_due':
    case 'inactivity': {
      const date = dateValue(value);
      if (date === null) return null;
      return lead.code === 'renewal_due'
        ? {
            english: `Prepare for the renewal on ${date}.`,
            build: () => t('Prepare for the renewal on {0}.', longDate(date)),
          }
        : {
            english: `Find out why no user has been active since ${date}.`,
            build: () => t('Find out why no user has been active since {0}.', longDate(date)),
          };
    }
    case 'sessions_decline':
      return {
        english: 'Review the fall in sessions with the account.',
        build: () => t('Review the fall in sessions with the account.'),
      };
    case 'key_actions_decline':
      return {
        english: 'Review the fall in key product actions with the account.',
        build: () => t('Review the fall in key product actions with the account.'),
      };
    case 'low_active_user_coverage':
      return {
        english: 'Review adoption: few purchased seats have an active user.',
        build: () => t('Review adoption: few purchased seats have an active user.'),
      };
  }
}

/** The sentence the API words for an account it does not assess, by status. */
const NOT_REVIEWED: Partial<Record<AccountStatus, string>> = {
  trialing: 'No review indicated by these rules: the account is trialing.',
  paused: 'No review indicated by these rules: the account is paused.',
  canceled: 'No review indicated by these rules: the account is canceled.',
  ...(V25_HISTORY && {
    trial_ended: 'No review indicated by these rules: the trial ended without a subscription.',
  }),
};

const NO_SIGNAL = "No rule signal: nothing in this account's latest data meets a rule threshold.";

/**
 * "Where to look first" (``next_step_context``): the leading signal's focus,
 * rebuilt from its severity, code and evidence, with the number of the other
 * signals the API listed.
 */
export function nextStep(served: string, assessment: Assessment, status: AccountStatus): Shown {
  if (assessment.eligibility === 'not_assessed') {
    const key = NOT_REVIEWED[status];
    return key ? rebuilt(served, key, () => t(key)) : asSent(served);
  }
  const [lead, ...others] = assessment.indicators;
  if (!lead) return rebuilt(served, NO_SIGNAL, () => t(NO_SIGNAL));
  const point = focus(lead);
  if (point === null) return asSent(served);
  const level = LEVEL_LABEL[lead.severity];
  const more = others.length;
  const english = `${level}: ${point.english}${
    more === 0 ? '' : ` ${englishInt(more)} more signal${more > 1 ? 's' : ''} listed.`
  }`;
  return rebuilt(served, english, () => {
    const lead = t('{0}: {1}', t(level), point.build());
    return more === 0 ? lead : `${lead} ${t('{0} more {0|signal|signals} listed.', more)}`;
  });
}
