/**
 * The words of Accounts (V2.5, release 1) in Azerbaijani and Russian, as the accepted design
 * says them. What the page shares with the other Workbench pages, with the plan of a call and
 * with the task list, it says in their words.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../../workflow/messages';
import { PLAN } from '../../workflow/plan/messages';
import { PORTFOLIO } from '../portfolio/messages';
import { WORKBENCH } from '../workbench/messages';
import { SHORT_WORDS } from '../workbench/short';

export const ACCOUNTS: Messages = {
  'Who needs a call first, and what the rules see there.': [
    'Əvvəlcə kimə zəng lazımdır və qaydalar orada nə görür.',
    'Кому звонить первым и что там видят правила.',
  ],
  'The accounts could not be loaded. Nothing was changed.': [
    'Hesabları yükləmək mümkün olmadı. Heç nə dəyişməyib.',
    'Не удалось загрузить аккаунты. Ничего не изменилось.',
  ],
  'No accounts yet': ['Hələ hesab yoxdur', 'Аккаунтов пока нет'],

  // --- the five views ---
  View: ['Görünüş', 'Вид'],
  'All accounts': ['Bütün hesablar', 'Все аккаунты'],
  'in this demo': ['bu demoda', 'в этом демо'],
  'a rule asks for a look now': ['qayda indi baxmağı istəyir', 'правило просит посмотреть сейчас'],
  'Renew within 30 days': ['30 gün içində yenilənir', 'Продление в течение 30 дней'],
  'by their renewal date': ['yenilənmə tarixinə görə', 'по дате продления'],
  'an invoice is not paid': ['hesab-faktura ödənilməyib', 'счёт не оплачен'],
  'no rule fired': ['heç bir qayda işə düşməyib', 'ни одно правило не сработало'],

  // --- the filters ---
  Filters: ['Filtrlər', 'Фильтры'],
  '{=0} or {=1}': ['{=0} və ya {=1}', '{=0} или {=1}'],
  Order: ['Sıralama', 'Порядок'],
  'Call order': ['Zəng sırası', 'Порядок звонков'],
  Renewal: ['Yenilənmə', 'Продление'],
  Priority: ['Vaciblik', 'Приоритет'],
  'Fewer filters': ['Filtrləri yığ', 'Свернуть фильтры'],
  'Fewer filters ({0} on)': ['Filtrləri yığ (seçilib: {0})', 'Свернуть фильтры (выбрано: {0})'],
  'Rules level': ['Qaydaların səviyyəsi', 'Уровень по правилам'],
  'Renews within': ['Yenilənməyə qalan müddət', 'До продления'],
  'Level counts are of all accounts, before any other filter. Statuses are counted only where the rules do not assess.':
    [
      'Səviyyələrin sayı bütün hesablara aiddir, başqa filtrlərdən əvvəl. Statuslar yalnız qaydaların qiymətləndirmədiyi hesablar üçün sayılır.',
      'Числа у уровней относятся ко всем аккаунтам, до других фильтров. Статусы посчитаны только там, где правила не оценивают.',
    ],
  'Level counts are of all accounts in {=0}, before any other filter.': [
    'Səviyyələrin sayı {=0} valyutasındakı bütün hesablara aiddir, başqa filtrlərdən əvvəl.',
    'Числа у уровней относятся ко всем аккаунтам в {=0}, до других фильтров.',
  ],

  // --- the list ---
  'Attention first: a close renewal with another signal, then a late payment, then a close renewal alone.':
    [
      'Əvvəl «Diqqət» səviyyəsi: başqa siqnalı da olan yaxın yenilənmə, sonra gecikmiş ödəniş, sonra yalnız yaxın yenilənmə.',
      'Сначала уровень «Внимание»: скорое продление вместе с другим сигналом, затем просроченный платёж, затем только скорое продление.',
    ],
  'Rules level first, then the nearest renewal.': [
    'Əvvəl qaydaların səviyyəsi, sonra yaxın yenilənmə.',
    'Сначала уровень по правилам, затем ближайшее продление.',
  ],
  'Nearest renewal first.': [
    'Yenilənməsi yaxın olanlar əvvəldədir.',
    'Сначала ближайшее продление.',
  ],
  'Highest MRR first, in one currency.': [
    'Əvvəlcə MRR-i ən yüksək olanlar, bir valyuta üzrə.',
    'Сначала самый высокий MRR, в одной валюте.',
  ],
  'Choose a currency to order by amount.': [
    'Məbləğə görə sıralamaq üçün valyuta seçin.',
    'Чтобы упорядочить по сумме, выберите валюту.',
  ],
  'Days to renewal are counted from {0}, the date of the data.': [
    'Yenilənməyə qalan günlər məlumatın tarixindən, {0} günündən sayılır.',
    'Дни до продления считаются от даты данных ({0}).',
  ],
  'Rules see': ['Qaydalar nə görür', 'Что видят правила'],
  Task: ['Tapşırıq', 'Задача'],
  'Renewal close, and another signal': [
    'Yenilənmə yaxındır və başqa siqnal da var',
    'Скоро продление и есть ещё один сигнал',
  ],
  'Renewal close, nothing else': ['Yalnız yenilənmə yaxındır', 'Только скорое продление'],
  'Other signals': ['Digər siqnallar', 'Другие сигналы'],
  'Renewal only': ['Yalnız yenilənmə', 'Только продление'],
  Nothing: ['Heç nə', 'Ничего'],
  tomorrow: ['sabah', 'завтра'],
  'in {0} days': ['{0} gün sonra', 'через {0} {0|день|дня|дней}'],
  'The counts in the five cards are of all accounts, before any filter.': [
    'Beş kartdakı saylar bütün hesablara aiddir, filtrlərdən əvvəl.',
    'Числа на пяти карточках относятся ко всем аккаунтам, до фильтров.',
  ],
  'None of the {0} accounts match every filter chosen.': [
    '{0} hesabdan heç biri seçilmiş filtrlərin hamısına uyğun gəlmir.',
    'Ни один из {0} аккаунтов не подходит под все выбранные фильтры.',
  ],
  'No account under “{0}” matches every filter chosen. Another view may have it.': [
    '«{0}» görünüşündə seçilmiş filtrlərin hamısına uyğun hesab yoxdur. Başqa görünüşdə ola bilər.',
    'В виде «{0}» нет аккаунта, который подходит под все выбранные фильтры. Возможно, он есть в другом виде.',
  ],
  'About this list': ['Bu siyahı haqqında', 'Об этом списке'],
};

export const t = /* @__PURE__ */ translator(
  ACCOUNTS,
  PLAN,
  SHORT_WORDS,
  PORTFOLIO,
  WORKBENCH,
  WORKFLOW,
  V2_SHARED,
  SHARED,
);
