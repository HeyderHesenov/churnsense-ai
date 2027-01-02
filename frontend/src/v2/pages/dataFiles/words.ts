/** How the page says the server's own values: checks, handling, verdicts, files. */
import { percentText } from '../workbench/signals';
import type { CheckId, ChoiceName, Choices, FileName, FilesCheck, FilesResult } from '../../api';

type Check = FilesResult['checks'][number];
type Support = FilesResult['supports'][number];

/** Each check's name and why its problem matters; numbers in them are filled in by the page. */
export const CHECK_WORDS: Readonly<Record<CheckId, readonly [name: string, why: string]>> = {
  date_format: [
    'Dates not written as YYYY-MM-DD',
    'A date such as 03/04 can be read as 3 April or as 4 March. A wrong reading moves the start or end of a subscription, and with it the month in which a customer is counted as leaving.',
  ],
  negative_amount: [
    'Negative invoice amounts',
    'A negative amount can be a refund or an entry mistake. As a refund it lowers what the customer paid; set aside, it changes nothing.',
  ],
  duplicate_row: [
    'Exact duplicate rows',
    'A row counted twice doubles its usage, invoice or ticket. One copy is kept and the exact repeats are removed.',
  ],
  orphan_account: [
    'Rows whose account is not in accounts',
    'A ticket or invoice with no known account cannot be tied to a customer, so it cannot say anything about who stays or leaves.',
  ],
  resolved_before_opened: [
    'Tickets resolved before they were opened',
    'The time to resolve would be negative. The ticket still counts as a ticket, but its resolution time is not used.',
  ],
  impossible_value: [
    'More active users than any seat count allows',
    'More active users than any seat count allows would make an account look far healthier than it is. These rows are not used.',
  ],
  currency_mismatch: [
    'Invoice currency differs from the account',
    'An invoice in another currency cannot be compared with the account’s own MRR, and currencies are never converted or added here.',
  ],
  country_spelling: [
    'Country written in more than one way',
    'The same country written in several ways would split one group into several. The spellings are translated to one name.',
  ],
  negative_count: [
    'Negative session counts',
    'A count of sessions cannot be below zero. The true value is unknown, so the row is not used.',
  ],
  missing_segment: [
    'Segment missing',
    'The account stays in every total, but it cannot be placed in SMB, Mid-Market or Enterprise.',
  ],
  score_out_of_range: [
    'NPS score outside {0} to {1}',
    'NPS is asked on a scale of {0} to {1}. A score outside it has no meaning, so it is not used.',
  ],
  ended_before_started: [
    'Subscriptions that end before they start',
    'The length of such a subscription would be negative, so it cannot be used to measure how long customers stay.',
  ],
};
/** The scale NPS is asked on. */
export const NPS_SCALE = [0, 10] as const;

export const HANDLING: Readonly<Record<Exclude<Check['handling'], 'choice'>, string>> = {
  removed: 'Removed',
  set_aside: 'Set aside',
  time_ignored: 'Time ignored',
  translated: 'Translated',
  kept_unknown: 'Kept as unknown',
};

export const CHOICE: {
  readonly [T in ChoiceName]: {
    name: string;
    options: Readonly<Record<NonNullable<Choices[T]>, readonly [short: string, full: string]>>;
  };
} = {
  date_order: {
    name: 'Date order',
    options: {
      day_first: ['Day first', 'Date order: day first'],
      month_first: ['Month first', 'Date order: month first'],
    },
  },
  negative_amounts: {
    name: 'Negative invoices',
    options: {
      refund: ['Treat as refund', 'Negative invoices: treat as refund'],
      set_aside: ['Set aside', 'Negative invoices: set aside'],
    },
  },
};

export const VERDICT: Readonly<Record<Support['verdict'], readonly [mark: string, word: string]>> =
  {
    ready: ['✓', 'Ready'],
    with_care: ['!', 'With care'],
    pilot_only: ['◦', 'Pilot only'],
    not_enough: ['×', 'Not enough data'],
    waiting: ['○', 'Waiting'],
  };

export const ANALYSIS: Readonly<Record<Support['analysis'], string>> = {
  cohorts: 'Cohorts',
  reasons: 'Reasons for leaving',
  calls: 'Effect of customer calls',
};

export const UNLOCKS: Readonly<Record<FileName, string>> = {
  accounts: 'Everything',
  subscriptions: 'Everything. With accounts alone: Cohorts',
  usage_weekly: 'Three rules about use',
  invoices: 'The rule about a late payment',
  support_tickets: 'Checked. No page uses it yet.',
  account_events: 'Checked. No page uses it yet.',
  nps_surveys: 'Checked. No page uses it yet.',
};

/** The choices these files call for, made or not. */
export function neededChoices({ date_evidence, negative_amount_count }: FilesCheck['choices']) {
  const needed: ChoiceName[] = [];
  if (date_evidence && date_evidence.neither < date_evidence.dates) needed.push('date_order');
  if (negative_amount_count) needed.push('negative_amounts');
  return needed;
}

/** What is left to choose, or that it is done; nothing where there was nothing to choose. */
export function choicesSentence(choices: FilesCheck['choices']): string | null {
  const needed = neededChoices(choices).length;
  if (needed === 0) return null;
  if (choices.waiting.length === 2) return 'Two checks need your choice.';
  if (choices.waiting.length === 1) return 'One check needs your choice.';
  return needed === 2 ? 'Both choices are made.' : 'The choice is made.';
}

export const linkOf = (answer: FilesCheck, file: FileName) =>
  answer.result?.links.find((link) => link.file === file);

export const reportOf = (answer: FilesCheck | null, file: FileName) =>
  answer?.files.find((report) => report.file === file);

/** What keeps a file from being used as it is, if anything does. */
export function troubleOf(answer: FilesCheck, file: FileName) {
  const report = reportOf(answer, file);
  if (!report) return null;
  if (report.status === 'unreadable') return 'unreadable' as const;
  if (report.status === 'mapping_required') return 'mapping' as const;
  if (linkOf(answer, file)?.state === 'not_linked') return 'not_linked' as const;
  return report.status === 'invalid' ? ('invalid' as const) : null;
}

/** A share as the server sent it; a whole one and none at all need no decimal. */
export const shareText = (percent: string) => percentText(percent.replace(/^(0|100)\.0$/, '$1'));
