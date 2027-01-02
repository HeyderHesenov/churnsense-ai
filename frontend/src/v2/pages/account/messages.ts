/**
 * The words of Account (V2.5, release 1) in Azerbaijani and Russian, as the accepted design
 * says them. The names, statuses, titles and sentences it shares with the other Workbench
 * pages and with the task list come from their dictionaries.
 */
import { V25_HISTORY } from '../../../app/words';
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../../workflow/messages';
import { PLAN } from '../../workflow/plan/messages';
import { PORTFOLIO } from '../portfolio/messages';
import { WORKBENCH } from '../workbench/messages';
import { SHORT_WORDS } from '../workbench/short';

export const ACCOUNT: Messages = {
  'Open Accounts': ['Hesabları aç', 'Открыть «Аккаунты»'],
  'Open an account to see what the rules see and what has changed.': [
    'Qaydaların nə gördüyünə və nəyin dəyişdiyinə baxmaq üçün hesabı açın.',
    'Откройте аккаунт, чтобы увидеть, что видят правила и что изменилось.',
  ],
  'This account is not in the demo data': [
    'Bu hesab demo məlumatlarında yoxdur',
    'Этого аккаунта нет в демо-данных',
  ],
  'No account in the demo data has the ID {0}. Check the ID, or find the account in the list.': [
    'Demo məlumatlarında {0} ID-li hesab yoxdur. ID-ni yoxlayın və ya hesabı siyahıda tapın.',
    'В демо-данных нет аккаунта с ID {0}. Проверьте ID или найдите аккаунт в списке.',
  ],
  'The account could not be loaded. Nothing was changed.': [
    'Hesabı yükləmək mümkün olmadı. Heç nə dəyişməyib.',
    'Не удалось загрузить аккаунт. Ничего не изменилось.',
  ],

  // --- the headline ---
  'as of {0}, the date of the data': ['məlumatın tarixinə görə: {0}', 'на дату данных: {0}'],
  'An invoice is not paid.': ['Hesab-faktura ödənilməyib.', 'Счёт не оплачен.'],
  'The contract renews today.': ['Müqavilə bu gün yenilənir.', 'Договор продлевается сегодня.'],
  'The contract renews tomorrow.': ['Müqavilə sabah yenilənir.', 'Договор продлевается завтра.'],
  'The contract renews in {0} days.': [
    'Müqavilənin yenilənməsinə {0} gün qalıb.',
    'Договор продлевается через {0} {0|день|дня|дней}.',
  ],
  'No user has been active for {0} days.': [
    '{0} gündür heç bir istifadəçi aktiv olmayıb.',
    'Активных пользователей нет уже {0} {0|день|дня|дней}.',
  ],
  'Sessions fell by {0}.': ['Sessiyalar {0} azalıb.', 'Сессий стало меньше на {0}.'],
  'Key actions fell by {0}.': [
    'Əsas əməliyyatlar {0} azalıb.',
    'Ключевых действий стало меньше на {0}.',
  ],
  '{0} of the seats are in use.': [
    'Yerlərin {0} hissəsi istifadə olunur.',
    'Используется {0} мест.',
  ],
  'No other rule fired.': ['Başqa heç bir qayda işə düşməyib.', 'Другие правила не сработали.'],
  'The rules also see: {0}.': ['Qaydalar bunu da görür: {0}.', 'Правила видят также: {0}.'],
  'No rule fired here.': [
    'Burada heç bir qayda işə düşməyib.',
    'Здесь ни одно правило не сработало.',
  ],
  'Payments, use and the renewal are inside the limits of the six rules.': [
    'Ödənişlər, istifadə və yenilənmə altı qaydanın hədləri daxilindədir.',
    'Платежи, использование и продление — в пределах шести правил.',
  ],
  'Not every rule could be checked.': [
    'Bütün qaydaları yoxlamaq mümkün olmayıb.',
    'Не все правила удалось проверить.',
  ],
  'The account is on a trial, so the rules do not assess it.': [
    'Hesab sınaq dövründədir, ona görə qaydalar onu qiymətləndirmir.',
    'Аккаунт на пробном периоде, поэтому правила его не оценивают.',
  ],
  'The account is paused, so the rules do not assess it.': [
    'Hesab dayandırılıb, ona görə qaydalar onu qiymətləndirmir.',
    'Аккаунт приостановлен, поэтому правила его не оценивают.',
  ],
  'The account is canceled, so the rules do not assess it.': [
    'Hesab ləğv edilib, ona görə qaydalar onu qiymətləndirmir.',
    'Аккаунт отменён, поэтому правила его не оценивают.',
  ],

  // --- what the rules see ---
  'What the rules see': ['Qaydalar nə görür', 'Что видят правила'],
  'Renews today': ['Bu gün yenilənir', 'Продление сегодня'],
  'Renews tomorrow': ['Sabah yenilənir', 'Продление завтра'],
  'Renews in {0} days': ['Yenilənməyə {0} gün qalıb', 'Продление через {0} {0|день|дня|дней}'],
  '{0} {0|day|days} without a user': [
    '{0} gündür istifadəçi yoxdur',
    '{0} {0|день|дня|дней} без пользователей',
  ],
  '{0} of seats in use': ['yerlərin {0} hissəsi istifadə olunur', 'используется {0} мест'],
  '30 days before': ['30 gün əvvəl', '30 дней назад'],
  'Last 30 days': ['Son 30 gün', 'Последние 30 дней'],
  'Evidence and the rule': ['Sübut və qayda', 'Доказательства и правило'],
  'No signal from:': ['Siqnal verməyən qaydalar:', 'Нет сигнала:'],
  '{0}, not checked:': ['{0}, yoxlanılmayıb:', '{0}, не проверялось:'],
  'How the rules read this account': [
    'Qaydalar bu hesabı necə oxuyur',
    'Как правила читают этот аккаунт',
  ],

  // --- the contract, and what has changed ---
  'Contract and use': ['Müqavilə və istifadə', 'Договор и использование'],
  'Seats in use': ['İstifadə olunan yerlər', 'Используемые места'],
  'Company size': ['Şirkətin ölçüsü', 'Размер компании'],
  '{0} of {1} ({2})': ['{0} / {1} ({2})', '{0} из {1} ({2})'],
  'What has changed': ['Nə dəyişib', 'Что изменилось'],
  'Now, against 30 days before. Sessions and key actions are of 30 days.': [
    'İndi və 30 gün əvvəl. Sessiyalar və əsas əməliyyatlar 30 gün üzrədir.',
    'Сейчас и 30 дней назад. Сессии и ключевые действия — за 30 дней.',
  ],
  'Now, against {0}. Sessions and key actions are of 30 days.': [
    'İndi və {0} tarixində. Sessiyalar və əsas əməliyyatlar 30 gün üzrədir.',
    'Сейчас и на дату {0}. Сессии и ключевые действия — за 30 дней.',
  ],
  'Only one snapshot, so there is nothing to compare with.': [
    'Yalnız bir ölçmə var, ona görə müqayisə üçün əsas yoxdur.',
    'Снимок только один, сравнивать не с чем.',
  ],
  Now: ['İndi', 'Сейчас'],
  Change: ['Dəyişmə', 'Изменение'],
  Seats: ['Yerlər', 'Места'],
  same: ['eynidir', 'без изменений'],
  'was {0}': ['əvvəl: {0}', 'было: {0}'],
  'Rules said': ['Qaydaların dediyi', 'Что говорили правила'],
  ...(V25_HISTORY && {
    Billing: ['Ödəniş dövrü', 'Оплата'],
    Annual: ['İllik', 'Годовая'],
    Monthly: ['Aylıq', 'Помесячная'],
    'came back {0}': ['qayıdıb: {0}', 'вернулся {0}'],
    '{0} {0|day|days} as a customer, without the time away': [
      'müştəri olduğu günlər: {0}; olmadığı vaxt sayılmır',
      '{0} {0|день|дня|дней} в клиентах, без времени отсутствия',
    ],
    '{0} {0|day|days} as a customer; its time before the first return is not in the data': [
      'müştəri olduğu günlər: {0}; ilk qayıdışdan əvvəlki dövr məlumatlarda yoxdur',
      '{0} {0|день|дня|дней} в клиентах; срока до первого возвращения в данных нет',
    ],
    'Show the table': ['Cədvəli göstər', 'Показать таблицу'],
    'Hide the table': ['Cədvəli gizlət', 'Скрыть таблицу'],
    'What was known on each date, and what the rules said then.': [
      'Hər tarixdə nə məlum idi və qaydalar onda nə deyirdi.',
      'Что было известно на каждую дату и что тогда говорили правила.',
    ],
  }),
};

/** What the account page shares with the other pages, nearest first. */
export const DICTIONARIES = [
  PLAN,
  SHORT_WORDS,
  PORTFOLIO,
  WORKBENCH,
  WORKFLOW,
  V2_SHARED,
  SHARED,
] as const;

export const t = /* @__PURE__ */ translator(ACCOUNT, ...DICTIONARIES);
