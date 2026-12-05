/**
 * The customer explorer's words in Azerbaijani and Russian, keyed by their
 * English (``i18n/translate``). Translations follow the design's catalog
 * (scopes Explorer, v1, shared); where it had none, they use its terms.
 * Feature and category names come from ``lib/labelMessages``.
 */
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const EXPLORER: Messages = {
  // --- the header and the lede ----------------------------------------------
  'Every customer, scored and filterable': [
    'Hər müştəri, qiymətləndirilmiş və filtrlənə bilən',
    'Все клиенты, с оценкой и фильтрами',
  ],
  'All {0} rows with their served probability.': [
    'Təqdim olunan ehtimalı ilə bütün sətirlər: {0}.',
    'Все {0} {0|строка|строки|строк} с выдаваемой вероятностью.',
  ],
  'All rows with their served probability.': [
    'Təqdim olunan ehtimalı ilə bütün sətirlər.',
    'Все строки с выдаваемой вероятностью.',
  ],
  'All {0} synthetic demo customers with their served probability.': [
    'Təqdim olunan ehtimalı ilə bütün sintetik demo müştəriləri: {0}.',
    'Все {0} {0|синтетический демо-клиент|синтетических демо-клиента|синтетических демо-клиентов} с выдаваемой вероятностью.',
  ],
  'All synthetic demo customers with their served probability.': [
    'Təqdim olunan ehtimalı ilə bütün sintetik demo müştəriləri.',
    'Все синтетические демо-клиенты с выдаваемой вероятностью.',
  ],
  "Outcomes appear for train and validation customers only; the test partition's are withheld.": [
    'Nəticələr yalnız təlim və validasiya müştəriləri üçün göstərilir; test hissəsinin nəticələri gizlədilib.',
    'Исходы показаны только для клиентов обучения и валидации; исходы тестовой выборки скрыты.',
  ],
  'Observed outcomes are withheld:': [
    'Müşahidə olunan nəticələr gizlədilib:',
    'Наблюдаемые исходы скрыты:',
  ],
  'Export rows': ['Sətirləri ixrac et', 'Экспорт строк'],
  'Export {0} {0|row|rows}': ['{0} sətri ixrac et', 'Экспорт: {0} {0|строка|строки|строк}'],

  // --- saved views ------------------------------------------------------------
  'Saved views': ['Saxlanmış görünüşlər', 'Сохранённые представления'],
  'All customers': ['Bütün müştərilər', 'Все клиенты'],
  'Flagged · month-to-month': ['İşarələnib · aylıq', 'Отмечены · помесячный'],
  'First six months': ['İlk altı ay', 'Первые шесть месяцев'],
  'Fiber + e-check': ['Fiber + e-çek', 'Оптоволокно + эл. чек'],
  'Two-year contracts': ['İki illik müqavilələr', 'Двухлетние договоры'],

  // --- filters ------------------------------------------------------------------
  Filters: ['Filtrlər', 'Фильтры'],
  'Customer ID': ['Müştəri ID', 'ID клиента'],
  'e.g. {=0}': ['məs. {=0}', 'напр. {=0}'],
  Band: ['Diapazon', 'Диапазон'],
  Low: ['Aşağı', 'Низкий'],
  Moderate: ['Orta', 'Умеренный'],
  High: ['Yüksək', 'Высокий'],
  Critical: ['Kritik', 'Критический'],
  Any: ['İstənilən', 'Любой'],
  Partition: ['Hissə', 'Выборка'],
  Test: ['Test', 'Тест'],
  'Tenure, months': ['Müddət, ay', 'Срок, мес.'],
  'Minimum tenure': ['Minimum müddət', 'Минимальный срок'],
  'Maximum tenure': ['Maksimum müddət', 'Максимальный срок'],
  'Minimum is above maximum.': ['Minimum maksimumdan böyükdür.', 'Минимум больше максимума.'],
  Flag: ['İşarə', 'Отметка'],
  'Decision at {0}': ['{0} həddində qərar', 'Решение при {0}'],
  'Not flagged': ['İşarələnməyib', 'Не отмечен'],
  'Flagged at {0}': ['{0} həddində işarələnib', 'Отмечен при {0}'],
  Reset: ['Sıfırla', 'Сбросить'],
  'Reset ({0})': ['Sıfırla ({0})', 'Сбросить ({0})'],

  // --- the selection's summary -------------------------------------------------
  'Selection summary': ['Seçim xülasəsi', 'Сводка по выборке'],
  Customers: ['Müştərilər', 'Клиенты'],
  '{0} of the book': ['bazadan {0}', '{0} от базы'],
  '{0} of selection': ['seçimdən {0}', '{0} от выборки'],
  'Mean probability': ['Orta ehtimal', 'Средняя вероятность'],
  'expected churners {0}': ['gözlənilən ayrılanlar {0}', 'ожидаемо уйдут {0}'],
  'Observed churn': ['Müşahidə olunan itki', 'Наблюдаемый отток'],
  '{0} of {1} train + val': ['{0} / {1} · təlim + val.', '{0} из {1} · обучение + вал.'],
  'synthetic customers have no outcome': [
    'sintetik müştərilərin nəticəsi yoxdur',
    'у синтетических клиентов нет исхода',
  ],
  'outcomes not shown': ['nəticələr göstərilmir', 'исходы не показаны'],
  'nobody in the selection': ['seçimdə heç kim yoxdur', 'в выборке никого нет'],
  'test outcomes withheld': ['test nəticələri gizlədilib', 'исходы теста скрыты'],
  'fewer than 20 with outcomes': [
    'nəticəsi məlum olan 20-dən az müştəri',
    'менее 20 клиентов с исходом',
  ],
  '{0} / mo at risk, customers recorded active only': [
    '{0} / ay risk altında, yalnız aktiv qeydə alınmış müştərilər',
    '{0} / мес. под риском, только клиенты, записанные как активные',
  ],
  'The selection’s figures could not be loaded.': [
    'Seçimin göstəricilərini yükləmək mümkün olmadı.',
    'Не удалось загрузить показатели выборки.',
  ],
  'Probability spread': ['Ehtimal paylanması', 'Распределение вероятности'],
  'Histogram of probability for the selection': [
    'Seçim üçün ehtimal histoqramı',
    'Гистограмма вероятности для выборки',
  ],
  'Customers per {0} of probability': [
    'Hər {0} ehtimal aralığına düşən müştərilər',
    'Клиенты на каждые {0} вероятности',
  ],
  Probability: ['Ehtimal', 'Вероятность'],
  'Number of customers': ['Müştəri sayı', 'Число клиентов'],
  '{0} {0|customer matches|customers match}, {1} flagged.': [
    'Uyğun müştəri: {0}, işarələnib: {1}.',
    '{0} {0|клиент подходит|клиента подходят|клиентов подходят}, отмечено: {1}.',
  ],

  // --- the list -----------------------------------------------------------------
  'Scored customers': ['Qiymətləndirilmiş müştərilər', 'Оценённые клиенты'],
  'Sorted by {0}, {1}, by the API': [
    'API tərəfindən sıralanıb: {0}, {1}',
    'Сортировка API: {0}, {1}',
  ],
  'customer ID': ['müştəri ID', 'ID клиента'],
  probability: ['ehtimal', 'вероятность'],
  tenure: ['müddət', 'срок'],
  'monthly charges': ['aylıq ödəniş', 'ежемесячный платёж'],
  'at risk': ['risk altındakı məbləğ', 'сумма под риском'],
  'A to Z': ['A-dan Z-yə', 'от A до Z'],
  'Z to A': ['Z-dən A-ya', 'от Z до A'],
  'highest first': ['əvvəlcə ən yüksək', 'сначала наибольшие'],
  'lowest first': ['əvvəlcə ən aşağı', 'сначала наименьшие'],
  'No customer matches these filters': [
    'Bu filtrlərə uyğun müştəri yoxdur',
    'Нет клиентов, подходящих под эти фильтры',
  ],
  'Reset filters': ['Filtrləri sıfırla', 'Сбросить фильтры'],
  'Loading scored customers…': [
    'Qiymətləndirilmiş müştərilər yüklənir…',
    'Загрузка оценённых клиентов…',
  ],
  'Loading {0} scored {0|customer|customers}…': [
    'Qiymətləndirilmiş {0} müştəri yüklənir…',
    'Загрузка {0} {0|оценённого клиента|оценённых клиентов|оценённых клиентов}…',
  ],
  'The customer book could not be loaded. Every figure on this page comes from the API, so none is shown until it answers.':
    [
      'Müştəri bazasını yükləmək mümkün olmadı. Bu səhifədəki hər göstərici API-dən gəlir, ona görə də API cavab verənə qədər heç biri göstərilmir.',
      'Не удалось загрузить базу клиентов. Все показатели на этой странице приходят из API, поэтому, пока он не ответит, ни один не показывается.',
    ],
  'No band is selected.': ['Heç bir diapazon seçilməyib.', 'Не выбран ни один диапазон.'],
  'The minimum tenure is above the maximum.': [
    'Minimum müddət maksimumdan böyükdür.',
    'Минимальный срок больше максимального.',
  ],
  "No customer's partition could be verified, so none is listed under {0}.": [
    'Heç bir müştərinin hissəsi təsdiqlənə bilmədi, ona görə də «{0}» altında heç kim göstərilmir.',
    'Выборку ни одного клиента не удалось проверить, поэтому в «{0}» никто не показан.',
  ],
  '{0} tops out at {1}, below the {2} threshold, so nobody in it is flagged.': [
    '{0} diapazonu {1} ilə bitir, bu da {2} həddindən aşağıdır, ona görə də orada heç kim işarələnmir.',
    '{0} диапазон заканчивается на {1}, ниже порога {2}, поэтому в нём никто не отмечен.',
  ],
  '{0} stops short of {1}, the threshold, so nobody in it is flagged.': [
    '{0} diapazonu {1} həddinə çatmadan bitir, ona görə də orada heç kim işarələnmir.',
    '{0} диапазон заканчивается, не доходя до порога {1}, поэтому в нём никто не отмечен.',
  ],
  '{0} starts at {1}, above the {2} threshold, so everyone in it is flagged.': [
    '{0} diapazonu {1} ilə başlayır, bu da {2} həddindən yuxarıdır, ona görə də orada hamı işarələnir.',
    '{0} диапазон начинается с {1}, выше порога {2}, поэтому в нём отмечены все.',
  ],
  '{0} starts at {1}, the threshold, so everyone in it is flagged.': [
    '{0} diapazonu {1} həddindən başlayır, ona görə də orada hamı işarələnir.',
    '{0} диапазон начинается с порога {1}, поэтому в нём отмечены все.',
  ],
  'Loosen a filter or clear the ID search.': [
    'Filtri yumşaldın və ya ID axtarışını təmizləyin.',
    'Ослабьте фильтр или очистите поиск по ID.',
  ],
  'No rows': ['Sətir yoxdur', 'Нет строк'],
  'Showing {0}–{1} of {2}': ['Göstərilir: {0}–{1} / {2}', 'Показано {0}–{1} из {2}'],
  'select a row to open its profile and explanation': [
    'profilini və izahını açmaq üçün sətri seçin',
    'выберите строку, чтобы открыть профиль и объяснение',
  ],
  Customer: ['Müştəri', 'Клиент'],
  'At risk': ['Risk altında', 'Под риском'],
  Outcome: ['Nəticə', 'Исход'],
  '{0} mo': ['{0} ay', '{0} мес.'],

  // --- one customer -------------------------------------------------------------
  'Customer detail': ['Müştəri təfərrüatı', 'Подробности о клиенте'],
  'Previous customer in the list': ['Siyahıdakı əvvəlki müştəri', 'Предыдущий клиент в списке'],
  'Next customer in the list': ['Siyahıdakı növbəti müştəri', 'Следующий клиент в списке'],
  'Close detail': ['Təfərrüatı bağla', 'Закрыть подробности'],
  'Previous and next walk the rows shown; this customer is not among them.': [
    '«Əvvəlki» və «Növbəti» göstərilən sətirlər üzrə keçir; bu müştəri onların arasında deyil.',
    '«Назад» и «Далее» идут по показанным строкам; этого клиента среди них нет.',
  ],
  'The next customer could not be loaded.': [
    'Növbəti müştərini yükləmək mümkün olmadı.',
    'Не удалось загрузить следующего клиента.',
  ],
  'The previous customer could not be loaded.': [
    'Əvvəlki müştərini yükləmək mümkün olmadı.',
    'Не удалось загрузить предыдущего клиента.',
  ],
  'Loading the customer': ['Müştəri yüklənir', 'Загрузка клиента'],
  'There is no customer {=0} in the book.': [
    'Bazada {=0} müştərisi yoxdur.',
    'В базе нет клиента {=0}.',
  ],
  'This customer could not be loaded.': [
    'Bu müştərini yükləmək mümkün olmadı.',
    'Не удалось загрузить этого клиента.',
  ],
  'Churn probability': ['İtki ehtimalı', 'Вероятность оттока'],
  'Open {=0} on the Single customer page': [
    '{=0} müştərisini «Tək müştəri» səhifəsində aç',
    'Открыть {=0} на странице «Один клиент»',
  ],
  'What moved this score': ['Bu balı nə dəyişdi', 'Что сдвинуло эту оценку'],
  'base {0} → {1}': ['baza {0} → {1}', 'база {0} → {1}'],
  'Computing attributions': ['Atribusiyalar hesablanır', 'Вычисление атрибуций'],
  'Attributions are unavailable right now.': [
    'Atribusiyalar hazırda əlçatan deyil.',
    'Атрибуции сейчас недоступны.',
  ],
  'Explain this customer': ['Bu müştərini izah et', 'Объяснить этого клиента'],
  Attributions: ['Atribusiyalar', 'Атрибуции'],
  "Percentage points against the model's average over {0} training customers; orange raises, blue lowers. Computed on the server with {1} feature orderings. Model attributions, not causal effects.":
    [
      'Modelin {0} təlim müştərisi üzrə ortalamasına nisbətən faiz bəndləri; narıncı artırır, mavi azaldır. Serverdə {1} xüsusiyyət sıralaması ilə hesablanıb. Model atribusiyalarıdır, səbəb-nəticə təsirləri deyil.',
      'Процентные пункты относительно среднего по модели на {0} {0|клиенте|клиентах|клиентах} обучения; оранжевый повышает, синий понижает. Рассчитано на сервере с {1} {1|перестановкой|перестановками|перестановками} признаков. Это атрибуции модели, а не причинные эффекты.',
    ],
};

/**
 * Words that name a group of customers rather than one: in Russian a plural
 * ("Отмечены", the catalog's shared form), where the panel's one customer is
 * "Отмечен".
 */
export const EXPLORER_GROUP: Messages = {
  Flagged: ['İşarələnib', 'Отмечены'],
  'Not flagged': ['İşarələnməyib', 'Не отмечены'],
  'Flagged at {0}': ['{0} həddində işarələnib', 'Отмечены при пороге {0}'],
};

export const t = translator(EXPLORER, LABELS, SHARED);

/** ``t`` for a selection's or a filter's customers (see ``EXPLORER_GROUP``). */
export const tMany = translator(EXPLORER_GROUP, EXPLORER, LABELS, SHARED);
