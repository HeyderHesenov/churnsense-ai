/** What the page says of an account in one sentence, from the API's codes and values. */
import { V25_HISTORY } from '../../../app/words';
import { counted } from '../../../i18n/translate';
import { localDigits } from '../../../lib/format';
import type { AccountStatus, Assessment, Indicator } from '../../api';
import { SIGNAL_SHORT, phrase } from '../workbench/short';
import { percentText, signalTitle } from '../workbench/signals';
import { t } from './messages';

/** A count of days as the API wrote it, in the reader's digits. */
const days = (observed: string) => counted(Number(observed), localDigits(observed));

/** The strongest signal in words. A value the API left out leaves the signal's own title. */
function lead(indicator: Indicator): string {
  const { code, observed } = indicator;
  if (code === 'payment_past_due') return t('An invoice is not paid.');
  if (observed === null) return `${signalTitle(indicator)}.`;
  switch (code) {
    case 'renewal_due':
      return observed === '0'
        ? t('The contract renews today.')
        : observed === '1'
          ? t('The contract renews tomorrow.')
          : t('The contract renews in {0} days.', days(observed));
    case 'inactivity':
      return t('No user has been active for {0} days.', days(observed));
    case 'sessions_decline':
      return t('Sessions fell by {0}.', percentText(observed));
    case 'key_actions_decline':
      return t('Key actions fell by {0}.', percentText(observed));
    case 'low_active_user_coverage':
      return t('{0} of the seats are in use.', percentText(observed));
  }
}

const NOT_ASSESSED: Partial<Record<AccountStatus, string>> = {
  trialing: 'The account is on a trial, so the rules do not assess it.',
  paused: 'The account is paused, so the rules do not assess it.',
  canceled: 'The account is canceled, so the rules do not assess it.',
  ...(V25_HISTORY && {
    trial_ended: 'The trial ended without a subscription, so the rules do not assess the account.',
  }),
};

/** The page's headline and the line under it; the API lists its strongest signal first. */
export function headline(
  { eligibility, indicators, rules_not_applied: skipped }: Assessment,
  status: AccountStatus,
): { title: string; line: string | null } {
  if (eligibility === 'not_assessed') {
    const why = NOT_ASSESSED[status];
    return { title: why ? t(why) : t('Not assessed'), line: null };
  }
  const [first, ...others] = indicators;
  if (!first) {
    return {
      title: t('No rule fired here.'),
      line:
        skipped.length === 0
          ? t('Payments, use and the renewal are inside the limits of the six rules.')
          : t('Not every rule could be checked.'),
    };
  }
  return {
    title: lead(first),
    line:
      others.length === 0
        ? t('No other rule fired.')
        : t(
            'The rules also see: {0}.',
            phrase(
              others.map(({ code }) => t(SIGNAL_SHORT[code])),
              true,
            ),
          ),
  };
}
