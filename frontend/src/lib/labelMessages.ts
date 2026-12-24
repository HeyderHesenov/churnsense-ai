/**
 * The features' and categories' names (``labels``) in Azerbaijani and
 * Russian, from the design's catalog. Only the words a reader sees: a column
 * name, a category value in an address or a request stays as the API has it.
 */
import { V25_WORDS } from '../app/words';
import type { Messages } from '../i18n/translate';

export const LABELS: Messages = {
  // --- feature names: full, ranking, compact and chip forms ----------------
  Tenure: ['Müddət', 'Срок'],
  'Tenure (months)': ['Müddət (ay)', 'Срок (мес.)'],
  'Monthly charges': ['Aylıq ödəniş', 'Ежемесячный платёж'],
  'Total charges': ['Ümumi ödəniş', 'Сумма платежей'],
  'Total charges to date': ['Bu günə qədər ümumi ödəniş', 'Сумма платежей на сегодня'],
  'Senior citizen': ['Yaşlı vətəndaş', 'Пенсионер'],
  Partner: ['Partnyor', 'Партнёр'],
  Dependents: ['Himayədəkilər', 'Иждивенцы'],
  'Phone service': ['Telefon xidməti', 'Телефонная связь'],
  'Multiple lines': ['Bir neçə xətt', 'Несколько линий'],
  'Internet service': ['İnternet xidməti', 'Интернет-услуга'],
  'Online security': ['Onlayn təhlükəsizlik', 'Онлайн-защита'],
  'Online backup': ['Onlayn ehtiyat nüsxə', 'Онлайн-резервирование'],
  'Device protection': ['Cihaz qorunması', 'Защита устройств'],
  'Tech support': ['Texniki dəstək', 'Техподдержка'],
  'Streaming TV': ['Striminq TV', 'Стриминговое ТВ'],
  'Streaming movies': ['Striminq filmlər', 'Стриминг фильмов'],
  Contract: ['Müqavilə', 'Договор'],
  'Contract type': ['Müqavilə növü', 'Тип договора'],
  'Paperless billing': ['Kağızsız hesab-faktura', 'Электронные счета'],
  'Payment method': ['Ödəniş üsulu', 'Способ оплаты'],
  Phone: ['Telefon', 'Телефон'],
  Internet: ['İnternet', 'Интернет'],
  Payment: ['Ödəniş', 'Оплата'],
  Monthly: ['Aylıq', 'В месяц'],
  Total: ['Ümumi', 'Всего'],
  Security: ['Təhlükəsizlik', 'Защита'],
  Backup: ['Ehtiyat nüsxə', 'Резервирование'],
  Protection: ['Qorunma', 'Защита устр.'],
  Support: ['Dəstək', 'Поддержка'],
  TV: ['TV', 'ТВ'],
  Movies: ['Filmlər', 'Фильмы'],
  Lines: ['Xətlər', 'Линии'],
  Paperless: ['Kağızsız', 'Без бумаги'],
  Senior: ['Yaşlı', 'Пенсионер'],

  // --- category values -----------------------------------------------------
  'Month-to-month': ['Aylıq', 'Помесячный'],
  'One year': ['Bir illik', 'Годовой'],
  'Two year': ['İki illik', 'Двухлетний'],
  'Fiber optic': ['Fiber optika', 'Оптоволокно'],
  Fiber: ['Fiber', 'Оптоволокно'],
  DSL: ['DSL', 'DSL'],
  'No internet': ['İnternet yoxdur', 'Без интернета'],
  'No phone': ['Telefon yoxdur', 'Без телефона'],
  'No internet service': ['İnternet xidməti yoxdur', 'Нет интернета'],
  'No phone service': ['Telefon xidməti yoxdur', 'Нет телефонной связи'],
  'Electronic check': ['Elektron çek', 'Электронный чек'],
  'E-check': ['E-çek', 'Эл. чек'],
  'Mailed check': ['Poçtla çek', 'Чек по почте'],
  'Bank transfer': ['Bank köçürməsi', 'Банковский перевод'],
  'Bank transfer (automatic)': ['Bank köçürməsi (avtomatik)', 'Банковский перевод (авто)'],
  'Bank transfer (auto)': ['Bank köçürməsi (avto)', 'Банковский перевод (авто)'],
  Card: ['Kart', 'Карта'],
  'Credit card': ['Kredit kartı', 'Кредитная карта'],
  'Credit card (automatic)': ['Kredit kartı (avtomatik)', 'Кредитная карта (авто)'],
  'Credit card (auto)': ['Kredit kartı (avto)', 'Кредитная карта (авто)'],
  // Whether the customer has it ("tech support: Var"); a question's answer is ``ANSWERS``.
  Yes: [V25_WORDS ? 'Var' : 'Bəli', 'Да'],
  No: [V25_WORDS ? 'Yox' : 'Xeyr', 'Нет'],
  None: ['Yoxdur', 'Нет'],
  // Monthly-charge levels (catalog v1/Patterns templates; the edges are the API's).
  '< ${0}': ['< {0} $', '< {0} $'],
  '${0}–{1}': ['{0}–{1} $', '{0}–{1} $'],
  '${0}+': ['{0}+ $', '{0}+ $'],
  'Under ${0}': ['{0} $-dan aşağı', 'Менее {0} $'],

  // --- why a group's churn is not shown (lib/cells hiddenText) ------------
  'no customers': ['müştəri yoxdur', 'нет клиентов'],
  'fewer than {0} customers': ['{0} müştəridən az', 'меньше {0} {0|клиента|клиентов|клиентов}'],
  'not shown: too few churners or stayers, or the tables together would give a group of fewer than {0} away':
    [
      'göstərilmir: ayrılan və ya qalan çox azdır, yaxud cədvəllər birlikdə {0} nəfərdən kiçik qrupu üzə çıxarardı',
      'не показано: слишком мало ушедших или оставшихся, либо таблицы вместе раскрыли бы группу меньше {0} {0|человека|человек|человек}',
    ],
  'not shown: with an earlier release report it would give a small group away': [
    'göstərilmir: əvvəlki buraxılış hesabatı ilə birlikdə kiçik qrupu üzə çıxarardı',
    'не показано: вместе с отчётом прежнего выпуска это раскрыло бы малую группу',
  ],
  Male: ['Kişi', 'Мужчина'],
  Female: ['Qadın', 'Женщина'],

  // --- partitions and model names -----------------------------------------
  All: ['Hamısı', 'Все'],
  Train: ['Təlim', 'Обучение'],
  Validation: ['Validasiya', 'Валидация'],
  'Test (outcome withheld)': ['Test (nəticə gizlədilib)', 'Тест (исход скрыт)'],
  'Hist. gradient boosting': ['Hist. qradiyent artırma', 'Гист. градиентный бустинг'],
  'Random forest': ['Təsadüfi meşə', 'Случайный лес'],
  'Logistic regression': ['Logistik reqressiya', 'Логистическая регрессия'],
  'Baseline (prior)': ['Baza xətti (ilkin)', 'Базовая линия (априорная)'],
};

/** "Yes" and "No" as the answer to a question: is this customer a senior? */
export const ANSWERS: Messages = {
  Yes: ['Bəli', 'Да'],
  No: ['Xeyr', 'Нет'],
};
