/**
 * A row problem of one of the seven files in the reader's language, by its ``code``
 * (``churnsense/workspace/data_files/checks.py``). What the one-file check also says is worded
 * there (``dataHub/issues``). English shows the server's own sentence.
 */
import { language } from '../../../i18n/lang';
import type { RowIssue } from '../../api';
import { issueWords, type IssueWords } from '../dataHub/issues';
import { t } from './messages';

const WORDINGS: Readonly<Record<string, (field: string, message: string) => string>> = {
  orphan_account: (f) => t('{=0} is not in {=1}', f, 'accounts.csv'),
  duplicate_row: () => t('the same as an earlier row; removed'),
  date_order_needed: (f) =>
    t('{=0} is not written YYYY-MM-DD: choose whether the day or the month is first', f),
  invalid_date_in_order: (f, message) =>
    message.endsWith('the month first')
      ? t('{=0} is no date when it is read with the month first', f)
      : t('{=0} is no date when it is read with the day first', f),
  conflicting_rows: (_, message) => {
    const key = / has the same (.+); give each one row$/.exec(message)?.[1] ?? '';
    return t('another, different row has the same {=0}; give each one row', key);
  },
  missing_segment: (f) => t('{=0} is empty; the account is kept with an unknown segment', f),
  country_spelling: (f) =>
    t('{=0} is written in another way in most rows; read as that country', f),
  ended_before_started: (f) => t('{=0} is before {=1}', f, 'started_at'),
  impossible_value: (f) => t('{=0} is above every seat count the account ever had', f),
  negative_count: (f) => t('{=0} must not be negative', f),
  currency_mismatch: (f) => t('{=0} is not the account’s own', f),
  negative_amount: (f, message) =>
    message.endsWith('set aside')
      ? t('{=0} is negative; set aside', f)
      : message.endsWith('refund')
        ? message.includes('choose')
          ? t('{=0} is negative: choose whether it is a refund', f)
          : t('{=0} is negative; read as a refund', f)
        : t('{=0} is negative', f),
  resolved_before_opened: (f) =>
    t('{=0} is before {=1}; the ticket is kept without it', f, 'opened_at'),
  stray_date: (f) =>
    t('{=0} is far from all the other dates; the history is measured without it', f),
  score_out_of_range: (f) => t('{=0} must be from {1} to {2}', f, 0, 10),
};

export function fileIssueWords(issue: RowIssue, kind: 'problem' | 'warning'): IssueWords {
  const wording = Object.hasOwn(WORDINGS, issue.code) ? WORDINGS[issue.code] : undefined;
  if (language() === 'en' || !wording) return issueWords(issue, kind);
  return { text: wording(issue.field ?? '', issue.message), detail: null };
}

/** The codes worded here, for the tests. */
export const FILE_CODES = Object.keys(WORDINGS);
