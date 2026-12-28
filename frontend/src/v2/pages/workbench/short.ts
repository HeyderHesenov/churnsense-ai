/** Each rule by what it looks at, in a few words: for a list, where its title is too long. */
import { language } from '../../../i18n/lang';
import type { Messages } from '../../../i18n/translate';
import type { Code } from './signals';

export const SIGNAL_SHORT: Readonly<Record<Code, string>> = {
  payment_past_due: 'Payment past due',
  renewal_due: 'Renewal date',
  inactivity: 'No recent activity',
  sessions_decline: 'Fewer sessions',
  key_actions_decline: 'Fewer key actions',
  low_active_user_coverage: 'Few seats in use',
};
/** The rules in the order the API states them. */
export const CODES = Object.keys(SIGNAL_SHORT) as Code[];

export const SHORT_WORDS: Messages = {
  'Payment past due': ['Ödəniş gecikib', 'Просрочен платёж'],
  'Renewal date': ['Yenilənmə tarixi', 'Дата продления'],
  'No recent activity': ['Son vaxtlar fəallıq yoxdur', 'Нет недавней активности'],
  'Fewer sessions': ['Sessiyalar azalıb', 'Меньше сессий'],
  'Fewer key actions': ['Əsas əməliyyatlar azalıb', 'Меньше ключевых действий'],
  'Few seats in use': ['Yerlərin az hissəsi istifadə olunur', 'Используется мало мест'],
};

/** ``words`` as one phrase, "Fewer sessions, few seats in use"; ``inside`` a sentence, no capital. */
export function phrase(words: readonly string[], inside = false): string {
  const lower = (word: string) => word.charAt(0).toLocaleLowerCase(language()) + word.slice(1);
  return words.map((word, i) => (i === 0 && !inside ? word : lower(word))).join(', ');
}
