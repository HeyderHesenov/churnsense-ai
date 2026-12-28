/**
 * The Portfolio page's own words (V2.5, release 1) in Azerbaijani and Russian, as the
 * accepted design says them. What it shares with the other Workbench pages it says in
 * their words (``workbench/messages``).
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKBENCH } from '../workbench/messages';

export const PORTFOLIO: Messages = {
  // --- the top, and the page's states ---
  'What the rules see now, and what the accounts pay.': [
    'Qaydalar indi nə görür və hesablar nə qədər ödəyir.',
    'Что сейчас видят правила и сколько платят аккаунты.',
  ],
  '{0} {0|paying account|paying accounts}': [
    '{0} ödəyən hesab',
    '{0} {0|платящий аккаунт|платящих аккаунта|платящих аккаунтов}',
  ],
  'Something went wrong': ['Nəsə alınmadı', 'Что-то пошло не так'],
  'The portfolio could not be loaded. Nothing was changed.': [
    'Portfeli yükləmək mümkün olmadı. Heç nə dəyişməyib.',
    'Не удалось загрузить портфель. Ничего не изменилось.',
  ],
  'There is no portfolio yet': ['Hələ portfel yoxdur', 'Портфеля пока нет'],
  // Data Hub of release 1 checks a file and keeps nothing: it cannot fill this page.
  'The data holds no accounts, so the rules have nothing to assess. Data Hub checks an account file and does not save it.':
    [
      'Məlumatlarda hesab yoxdur, ona görə qaydaların qiymətləndirəcəyi bir şey yoxdur. Məlumat mərkəzi hesab faylını yoxlayır, amma yadda saxlamır.',
      'В данных нет аккаунтов, поэтому правилам нечего оценивать. Центр данных проверяет файл аккаунтов, но не сохраняет его.',
    ],
  'Open Data Hub': ['Məlumat mərkəzini aç', 'Открыть «Центр данных»'],

  // --- what the rules see ---
  'The rules see a signal in {0} of {1} {1|paying account|paying accounts}.': [
    'Qaydalar ödəyən {1} hesabdan {0} hesabda siqnal görür.',
    'Правила видят сигнал у {0} из {1} {1|платящего аккаунта|платящих аккаунтов|платящих аккаунтов}.',
  ],
  'The rules see a signal in {0} of {1} {1|paying account|paying accounts} in {=2}.': [
    'Qaydalar ödəyən {1} hesabdan {0} hesabda siqnal görür ({=2}).',
    'Правила видят сигнал у {0} из {1} {1|платящего аккаунта|платящих аккаунтов|платящих аккаунтов} ({=2}).',
  ],
  'Attention {0}, Watch {1}, No signals {2}': [
    'Diqqət: {0}. Nəzarət: {1}. Siqnal yoxdur: {2}',
    'Внимание: {0}. Наблюдение: {1}. Нет сигналов: {2}',
  ],
  'One dot is one account': ['Bir nöqtə bir hesabdır', 'Одна точка — один аккаунт'],
  'Assessed: the {0} that {0|pays|pay} ({1} active, {2} past due).': [
    'Qiymətləndirilir: ödəyən {0} hesab ({1} aktiv, {2} ödənişi gecikmiş).',
    'Оцениваются: {0} {0|платящий|платящих|платящих} (активных {1}, с просрочкой {2}).',
  ],
  'Assessed: the {0} that {0|pays|pay}.': [
    'Qiymətləndirilir: ödəyən {0} hesab.',
    'Оцениваются: {0} {0|платящий|платящих|платящих}.',
  ],
  'Not assessed: {0} ({1} canceled, {2} paused, {3} on trial).': [
    'Qiymətləndirilmir: {0} ({1} ləğv edilib, {2} dayandırılıb, {3} sınaq dövründədir).',
    'Не оцениваются: {0} (отменили {1}, приостановили {2}, на пробном периоде {3}).',
  ],
  'Not assessed: {0}.': ['Qiymətləndirilmir: {0}.', 'Не оцениваются: {0}.'],
  '{0} with no paid subscription': [
    'ödənişli abunəsi olmayan {0} hesab',
    '{0} без платной подписки',
  ],
  'What is assessed?': ['Kim qiymətləndirilir?', 'Кто оценивается?'],
  'The rules apply to an account that pays: active or past due. An account that is not assessed is not an account without risk.':
    [
      'Qaydalar ödəyən hesaba tətbiq olunur: aktiv və ya ödənişi gecikmiş. Qiymətləndirilməyən hesab risksiz hesab demək deyil.',
      'Правила применяются к платящему аккаунту: активному или с просрочкой. Если аккаунт не оценивается, это не значит, что риска нет.',
    ],

  // --- what they pay ---
  'What they pay each month': ['Hər ay nə qədər ödəyirlər', 'Сколько они платят каждый месяц'],
  'Each currency stands alone. They are never added together.': [
    'Hər valyuta ayrıca göstərilir. Onlar heç vaxt bir-birinin üstünə gəlinmir.',
    'Каждая валюта показана отдельно. Они никогда не складываются.',
  ],
  Amount: ['Məbləğ', 'Сумма'],
  'Exposed MRR: Attention and Watch': [
    'Risk altındakı MRR: «Diqqət» və «Nəzarət»',
    'MRR под риском: «Внимание» и «Наблюдение»',
  ],
  '{0} of active MRR': ['aktiv MRR-in {0} hissəsi', '{0} активного MRR'],
  'Exposed MRR is the full MRR of accounts with a signal. It is not lost revenue.': [
    'Risk altındakı MRR siqnalı olan hesabların bütün MRR-idir. Bu, itirilmiş gəlir deyil.',
    'MRR под риском — это весь MRR аккаунтов с сигналом. Это не потерянная выручка.',
  ],

  // --- renewals and rules: neither follows the currency chosen above ---
  'Paying accounts that renew soon, across all currencies.': [
    'Yenilənməsinə az qalan ödəyən hesablar, bütün valyutalar üzrə.',
    'Платящие аккаунты, у которых скоро продление, во всех валютах.',
  ],
  'renew in {0} to {1} days': ['yenilənməyə {0}–{1} gün qalıb', 'продление через {0}–{1} дней'],
  'What is a level?': ['Səviyyə nədir?', 'Что такое уровень?'],
  'Any attention signal makes the account Attention. Otherwise any watch signal makes it Watch. Otherwise it is No signals. The levels come from these rules.':
    [
      '«Diqqət» siqnalı varsa, hesabın səviyyəsi «Diqqət»dir. Yoxdursa, amma «Nəzarət» siqnalı varsa, səviyyə «Nəzarət»dir. Heç biri yoxdursa, «Siqnal yoxdur». Səviyyələri bu qaydalar verir.',
      'Есть хотя бы один сигнал «Внимание» — уровень «Внимание». Иначе, если есть сигнал «Наблюдение», — «Наблюдение». Иначе — «Нет сигналов». Уровни дают эти правила.',
    ],
  'Each rule, and how many accounts it flags across all currencies. Open one to read it.': [
    'Hər qayda və onun bütün valyutalar üzrə neçə hesabı işarələdiyi. Oxumaq üçün qaydanı açın.',
    'Каждое правило и сколько аккаунтов оно отмечает во всех валютах. Откройте правило, чтобы прочитать его.',
  ],
  'Open a rule to read it.': [
    'Oxumaq üçün qaydanı açın.',
    'Откройте правило, чтобы прочитать его.',
  ],
};

/** The page's words, then the Workbench's, the ones every V2 page shares, and the app's. */
export const t = /* @__PURE__ */ translator(PORTFOLIO, WORKBENCH, V2_SHARED, SHARED);
