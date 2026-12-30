/** What a person writes in the forms of Measure, checked before it is sent, in the page's words. */
import { localDigits } from '../../../lib/format';
import { amount, shortDate } from '../../format';
import { t } from './messages';

/** An amount as the API takes it: digits, and at most 4 after a point. */
export const isAmount = (text: string) => /^\d{1,12}$|^\d{1,12}\.\d{1,4}$/.test(text);

/** The MRR of an account that stayed. */
export const isPaid = (text: string) => isAmount(text) && Number(text) > 0;

/** Of the API's reasons for refusing an outcome, those a person meets: in the reader's language. */
export function outcomeReason(problem: string): string | null {
  if (problem.endsWith(': this account and measurement window already have an outcome'))
    return t('This account already has an outcome for this window. Correct that one in the list.');
  const currency = /: the account bills in (.+), not ([A-Z]{3})$/.exec(problem);
  if (currency) return t('The account pays in {0}, not {1}.', currency[1] ?? '', currency[2] ?? '');
  const start = /snapshot of (\S+) shows a starting MRR of (\S+) ([A-Z]{3})$/.exec(problem);
  if (start) {
    const [, day = '', mrr = '', of = ''] = start;
    return t('On {0} the MRR of the account was {1}.', shortDate(day), amount(mrr, of));
  }
  const baseline = /starting MRR \S+ is not the assignment's baseline MRR (\S+) \(/.exec(problem);
  if (baseline)
    return t(
      'In its experiment the account starts with an MRR of {0}.',
      localDigits(baseline[1] ?? ''),
    );
  return null;
}
