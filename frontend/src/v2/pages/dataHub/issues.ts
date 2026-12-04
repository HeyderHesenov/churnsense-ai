/**
 * A row problem or warning in the reader's language, worded by its ``code``
 * and ``field`` (``churnsense/workspace/validate.py``). English shows the
 * server's own sentence, unchanged.
 *
 * Where the server's sentence carries a value (a date range, a limit, a
 * status, other rows), the value is taken from that sentence when it has the
 * exact shape the server writes; the page never supplies one of its own. When
 * the shape differs, or the code is unknown, the page says what it can in its
 * own words and keeps the server's sentence beside it, as English.
 */
import type { Arg } from '../../../i18n/translate';
import { language } from '../../../i18n/lang';
import type { RowIssue } from '../../api';
import { count, longDate } from '../../format';
import { t } from './messages';

export interface IssueWords {
  /** What the row's problem is, in the reader's language. */
  text: string;
  /** The server's own sentence, when the page could not word all of it; English. */
  detail: string | null;
}

/** A sentence in the page's words: an English template and its values. */
type Words = readonly [source: string, ...args: Arg[]];

interface Wording {
  /** The sentence with the values the server's message holds, if it has the expected shape. */
  full?: (field: string, message: string) => Words | null;
  /** The sentence without any of the message's values. */
  plain: (field: string) => Words;
}

/** "1,234" as the server writes a count: the number, or null for anything else. */
function number(text: string | undefined): number | null {
  if (text === undefined || !/^\d[\d,]*$/.test(text)) return null;
  const value = Number(text.replaceAll(',', ''));
  return Number.isSafeInteger(value) ? value : null;
}

/** "2, 5 and 3 more" (as ``validate._listed`` writes it), in the reader's numbers. */
function rows(text: string | undefined): string | null {
  if (text === undefined) return null;
  const [listed = '', more, ...rest] = text.split(' and ');
  if (rest.length > 0 || (more !== undefined && !more.endsWith(' more'))) return null;
  const numbers = listed.split(', ').map(number);
  if (numbers.some((n) => n === null)) return null;
  const shown = (numbers as number[]).map(count).join(', ');
  if (more === undefined) return shown;
  const extra = number(more.slice(0, -' more'.length));
  return extra === null ? null : t('{0} and {1} more', shown, extra);
}

/** A value taken from the message when it matches ``pattern``. */
function from(
  pattern: RegExp,
  words: (match: RegExpExecArray, field: string) => Words | null,
): NonNullable<Wording['full']> {
  return (field, message) => {
    const match = pattern.exec(message);
    return match ? words(match, field) : null;
  };
}

const notLaterThanSnapshot: Wording = {
  plain: (f) => ['{=0} must not be later than {=1}', f, 'as_of_date'],
};

const WORDINGS: Readonly<Record<string, Wording>> = {
  required: { plain: (f) => ['{=0} is required', f] },
  invalid_date: {
    full: from(/ between (\d{4}-\d{2}-\d{2}) and (\d{4}-\d{2}-\d{2})$/, (m, f) => [
      '{=0} must be a calendar date written YYYY-MM-DD, between {1} and {2}',
      f,
      longDate(m[1] ?? ''),
      longDate(m[2] ?? ''),
    ]),
    plain: (f) => [
      '{=0} must be a calendar date written YYYY-MM-DD, within the contract’s range',
      f,
    ],
  },
  negative_value: { plain: (f) => ['{=0} must not be negative', f] },
  invalid_decimal: {
    full: from(/ at most (\d+) after the point, /, (m, f) => {
      const digits = number(m[1]);
      return digits === null
        ? null
        : [
            '{=0} must be a plain decimal number such as 1250.50: digits, at most {1} after the point, no sign, symbol, thousands separator or exponent',
            f,
            digits,
          ];
    }),
    plain: (f) => [
      '{=0} must be a plain decimal number such as 1250.50: digits and a decimal point only',
      f,
    ],
  },
  invalid_integer: {
    full: from(/ from 0 to ([\d,]+), digits only$/, (m, f) => {
      const most = number(m[1]);
      return most === null
        ? null
        : ['{=0} must be a whole number from 0 to {1}, digits only', f, most];
    }),
    plain: (f) => ['{=0} must be a whole number, digits only', f],
  },
  too_long: {
    full: from(/ must be at most (\d+) characters$/, (m, f) => {
      const most = number(m[1]);
      return most === null ? null : ['{=0} must be at most {1} {1|character|characters}', f, most];
    }),
    plain: (f) => ['{=0} is longer than the contract allows', f],
  },
  invalid_characters: { plain: (f) => ['{=0} must not contain control characters', f] },
  personal_identifier_value: {
    plain: (f) => [
      '{=0} looks like an email address or a phone number; identify the account without a person’s contact details',
      f,
    ],
  },
  invalid_status: {
    full: from(/^status must be one of (\[[^\]]*\]) \(any case\)/, (m, f) => [
      '{=0} must be one of {=1} (any case), or a value the status translations read',
      f,
      m[1] ?? '',
    ]),
    plain: (f) => [
      '{=0} must be one of the contract’s statuses (any case), or a value the status translations read',
      f,
    ],
  },
  invalid_choice: {
    full: from(/ must be one of (\[[^\]]*\])$/, (m, f) => [
      '{=0} must be one of {=1}',
      f,
      m[1] ?? '',
    ]),
    plain: (f) => ['{=0} must be one of the values the contract lists', f],
  },
  invalid_currency: { plain: (f) => ['{=0} must be a three-letter uppercase code such as USD', f] },
  after_snapshot: notLaterThanSnapshot,
  required_for_canceled: {
    plain: (f) => ['{=0} is required when {=1} is {=2}', f, 'status', 'canceled'],
  },
  forbidden_for_status: {
    plain: (f) => ['{=0} is allowed only when {=1} is {=2}', f, 'status', 'canceled'],
  },
  mrr_inconsistent_with_status: {
    full: (f, message) => {
      const above = /^\S+ must be above 0 when status is (\w+): /.exec(message);
      if (above) {
        return [
          '{=0} must be above 0 when {=1} is {=2}: the account has an active paid subscription',
          f,
          'status',
          above[1] ?? '',
        ];
      }
      const zero = /^\S+ must be 0 when status is (\w+): /.exec(message);
      return zero
        ? [
            '{=0} must be 0 when {=1} is {=2}: the account has no active paid subscription',
            f,
            'status',
            zero[1] ?? '',
          ]
        : null;
    },
    plain: (f) => [
      '{=0} does not agree with {=1}: above 0 with an active paid subscription, 0 without one',
      f,
      'status',
    ],
  },
  renewal_before_snapshot: { plain: (f) => ['{=0} must not precede {=1}', f, 'as_of_date'] },
  canceled_before_customer_since: {
    plain: (f) => ['{=0} must not precede {=1}', f, 'customer_since'],
  },
  usage_period_incomplete: {
    plain: () => ['{=0} and {=1} must be given together', 'usage_period_start', 'usage_period_end'],
  },
  usage_period_order: { plain: (f) => ['{=0} must not precede {=1}', f, 'usage_period_start'] },
  renewal_without_paid_subscription: {
    full: from(/ but status is (\w+), which has no active paid subscription$/, (m, f) => [
      '{=0} is given but {=1} is {=2}, which has no active paid subscription',
      f,
      'status',
      m[1] ?? '',
    ]),
    plain: (f) => ['{=0} is given but the account has no active paid subscription', f],
  },
  reason_without_cancellation: {
    plain: (f) => ['{=0} is given but {=1} is not {=2}', f, 'status', 'canceled'],
  },
  duplicate_account_snapshot: {
    full: from(/ are also in row\(s\) ([^;]+); give each account/, (m) => {
      const others = rows(m[1]);
      return others === null
        ? null
        : [
            'the same {=0} and {=1} are also in row(s) {2}; give each account one row per date',
            'account_external_id',
            'as_of_date',
            others,
          ];
    }),
    plain: () => [
      'the same {=0} and {=1} are in another row too; give each account one row per date',
      'account_external_id',
      'as_of_date',
    ],
  },
  duplicate_account_name: {
    full: from(/ in row\(s\) (.+)$/, (m, f) => {
      const others = rows(m[1]);
      return others === null
        ? null
        : ['{=0} is also used by another {=1} in row(s) {2}', f, 'account_external_id', others];
    }),
    plain: (f) => ['{=0} is also used by another {=1}', f, 'account_external_id'],
  },
  row_width_mismatch: {
    full: from(/^row has ([\d,]+) fields but the header has ([\d,]+); /, (m) => {
      const fields = number(m[1]);
      const header = number(m[2]);
      return fields === null || header === null
        ? null
        : [
            'the row has {0} {0|field|fields} but the header has {1}; check for an unquoted comma or a missing field',
            fields,
            header,
          ];
    }),
    plain: () => [
      'the row has a different number of fields than the header; check for an unquoted comma or a missing field',
    ],
  },
  blank_row: { plain: () => ['blank row skipped'] },
};

/** What ``issue`` says, in the reader's language; ``kind`` words an unknown code. */
export function issueWords(issue: RowIssue, kind: 'problem' | 'warning'): IssueWords {
  if (language() === 'en') return { text: issue.message, detail: null };
  const wording = Object.hasOwn(WORDINGS, issue.code) ? WORDINGS[issue.code] : undefined;
  const field = issue.field ?? '';
  if (wording) {
    const full = wording.full?.(field, issue.message);
    if (full) return { text: t(...full), detail: null };
    // Without values the plain sentence is complete only when the server's had none either.
    return { text: t(...wording.plain(field)), detail: wording.full ? issue.message : null };
  }
  return {
    text:
      kind === 'problem'
        ? t('This row does not meet the account contract.')
        : t('This row was accepted, with something to check.'),
    detail: issue.message,
  };
}

/** The codes worded here, for the tests. */
export const WORDED_CODES = Object.keys(WORDINGS);
