/**
 * The single-customer page's words in Azerbaijani and Russian, keyed by their
 * English (``i18n/translate``). Translations follow the design's catalog
 * (scopes Customer, Explorer, v1, shared); where it had none, they use its
 * terms. Attributions are contributions (töhfə, вклад), never causes.
 * Feature and category names come from ``lib/labelMessages``.
 */
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const CUSTOMER: Messages = {
  // --- the header ---------------------------------------------------------------
  'Download prediction (CSV)': ['Proqnozu endir (CSV)', 'Скачать прогноз (CSV)'],
  'Score a new customer': ['Yeni müştərini qiymətləndir', 'Оценить нового клиента'],
  'Single customer · explainability': [
    'Bir müştəri · izah oluna bilənlik',
    'Один клиент · объяснимость',
  ],
  'What moved this estimate': ['Bu təxmini nə dəyişdi', 'Что сдвинуло эту оценку'],
  "Each customer is scored by the same Predictor the API serves. The waterfall shows each attribute's signed contribution against an average training customer, and the contributions add up exactly to the served probability.":
    [
      'Hər müştəri API-nin istifadə etdiyi eyni Predictor ilə qiymətləndirilir. Şəlalə hər atributun orta təlim müştərisinə nisbətən işarəli töhfəsini göstərir və töhfələrin cəmi tam olaraq təqdim olunan ehtimala bərabərdir.',
      'Каждый клиент оценивается тем же Predictor, что обслуживает API. Каскад показывает знаковый вклад каждого признака относительно среднего клиента обучения, и в сумме вклады точно дают выдаваемую вероятность.',
    ],
  'The browser did not save the file.': ['Brauzer faylı saxlamadı.', 'Браузер не сохранил файл.'],
  'The example customers could not be loaded.': [
    'Nümunə müştəriləri yükləmək mümkün olmadı.',
    'Не удалось загрузить примеры клиентов.',
  ],
  'This customer could not be loaded.': [
    'Bu müştərini yükləmək mümkün olmadı.',
    'Не удалось загрузить этого клиента.',
  ],
  'There is no customer {=0} in the book.': [
    'Bazada {=0} müştərisi yoxdur.',
    'В базе нет клиента {=0}.',
  ],
  '{0}: {1}, {2} band, flagged at {3}.': [
    '{0}: {1}, {2} diapazon, {3} həddində işarələnib.',
    '{0}: {1}, {2} диапазон, отмечен при {3}.',
  ],
  '{0}: {1}, {2} band, not flagged at {3}.': [
    '{0}: {1}, {2} diapazon, {3} həddində işarələnməyib.',
    '{0}: {1}, {2} диапазон, не отмечен при {3}.',
  ],

  // --- the picker ---------------------------------------------------------------
  Customers: ['Müştərilər', 'Клиенты'],
  'API example': ['API nümunəsi', 'Пример API'],
  'README example': ['README nümunəsi', 'Пример из README'],
  'New customer': ['Yeni müştəri', 'Новый клиент'],
  live: ['canlı', 'онлайн'],
  'Edit any input': ['İstənilən girişi dəyiş', 'Измените любой вход'],
  'scored by the API': ['API tərəfindən qiymətləndirilib', 'оценено API'],
  'not loaded': ['yüklənməyib', 'не загружено'],
  'not in the book': ['bazada yoxdur', 'нет в базе'],
  'synthetic · no outcome': ['sintetik · nəticə yoxdur', 'синтетический · без исхода'],
  validation: ['validasiya', 'валидация'],
  churned: ['ayrılıb', 'ушёл'],
  stayed: ['qalıb', 'остался'],
  withheld: ['gizlədilib', 'скрыт'],
  Low: ['Aşağı', 'Низкий'],
  Moderate: ['Orta', 'Умеренный'],
  High: ['Yüksək', 'Высокий'],
  Critical: ['Kritik', 'Критический'],

  // --- the profile and the form ---------------------------------------------------
  Profile: ['Profil', 'Профиль'],
  '{0} model inputs': ['{0} model girişi', '{0} {0|вход|входа|входов} модели'],
  Account: ['Hesab', 'Аккаунт'],
  Services: ['Xidmətlər', 'Услуги'],
  Household: ['Ailə', 'Домохозяйство'],
  '(among the four strongest)': ['(ən güclü dörd töhfədən biri)', '(среди четырёх сильнейших)'],
  "Highlighted values are among this customer's four strongest contributions. Gender is not an input: it is excluded as a protected attribute.":
    [
      'Vurğulanmış dəyərlər bu müştərinin ən güclü dörd töhfəsi sırasındadır. Cins giriş deyil: qorunan atribut kimi xaric edilib.',
      'Выделенные значения входят в четыре сильнейших вклада этого клиента. Пол не является входом: он исключён как защищённый признак.',
    ],
  'scored live': ['canlı qiymətləndirilib', 'оценено в реальном времени'],
  'Monthly charges ($)': ['Aylıq ödəniş ($)', 'Ежемесячный платёж ($)'],
  'Total charges ($)': ['Ümumi ödəniş ($)', 'Сумма платежей ($)'],
  'Set total charges to tenure times monthly charges': [
    'Ümumi ödənişi müddətin aylıq ödənişə hasili kimi təyin et',
    'Задать сумму платежей как срок, умноженный на ежемесячный платёж',
  ],
  'Set to tenure × monthly charges': [
    'Müddət × aylıq ödəniş kimi təyin et',
    'Задать как срок × ежемесячный платёж',
  ],
  'Nothing is billed before the first month.': [
    'İlk aydan əvvəl heç nə hesablanmır.',
    'До первого месяца ничего не начисляется.',
  ],
  'Reset to the README example': ['README nümunəsinə qaytar', 'Вернуть пример из README'],
  'Scored by the API as you edit; the attributions follow once the probability is in.': [
    'Siz dəyişdikcə API tərəfindən qiymətləndirilir; atribusiyalar ehtimal gələndən sonra göstərilir.',
    'Оценивается API по мере редактирования; атрибуции появляются, как только получена вероятность.',
  ],
  'Tenure is a whole number of months.': [
    'Müddət tam ay sayı olmalıdır.',
    'Срок — целое число месяцев.',
  ],
  'Monthly charges are an amount in dollars.': [
    'Aylıq ödəniş dollarla məbləğ olmalıdır.',
    'Ежемесячный платёж — сумма в долларах.',
  ],
  'Total charges are an amount in dollars.': [
    'Ümumi ödəniş dollarla məbləğ olmalıdır.',
    'Сумма платежей — сумма в долларах.',
  ],
  'Tenure is {0} to {1} months.': ['Müddət: {0}–{1} ay.', 'Срок — от {0} до {1} мес.'],
  'Monthly charges are {0} to {1}.': [
    'Aylıq ödəniş: {0} – {1}.',
    'Ежемесячный платёж — от {0} до {1}.',
  ],
  'Total charges are {0} to {1}.': ['Ümumi ödəniş: {0} – {1}.', 'Сумма платежей — от {0} до {1}.'],
  'Total charges are zero only for a customer with no tenure.': [
    'Ümumi ödəniş yalnız müddəti olmayan müştəri üçün sıfır olur.',
    'Сумма платежей равна нулю только у клиента без срока обслуживания.',
  ],

  // --- the prediction -------------------------------------------------------------
  Prediction: ['Proqnoz', 'Прогноз'],
  'Model output': ['Model nəticəsi', 'Выход модели'],
  '{=0} · probability, band, flag and threshold as served': [
    '{=0} · ehtimal, diapazon, işarə və hədd təqdim olunduğu kimi',
    '{=0} · вероятность, диапазон, отметка и порог в том виде, как выданы',
  ],
  'The API did not score these inputs:': [
    'API bu girişləri qiymətləndirmədi:',
    'API не оценил эти входы:',
  ],
  'The prediction could not be loaded.': [
    'Proqnozu yükləmək mümkün olmadı.',
    'Не удалось загрузить прогноз.',
  ],
  'Scoring the customer': ['Müştəri qiymətləndirilir', 'Оценка клиента'],
  'Estimated churn probability': ['Təxmini itki ehtimalı', 'Оценка вероятности оттока'],
  'Scored once every amount can be sent.': [
    'Bütün məbləğlər göndərilə bildikdə qiymətləndiriləcək.',
    'Оценка появится, когда все суммы можно будет отправить.',
  ],
  '{0} band': ['{0} diapazon', '{0} диапазон'],
  'Flagged at {0}': ['{0} həddində işarələnib', 'Отмечен при {0}'],
  'Not flagged at {0}': ['{0} həddində işarələnməyib', 'Не отмечен при {0}'],
  'Flagged at the current operating point.': [
    'Cari iş nöqtəsində işarələnib.',
    'Отмечен в текущей рабочей точке.',
  ],
  'Not flagged at the current operating point.': [
    'Cari iş nöqtəsində işarələnməyib.',
    'Не отмечен в текущей рабочей точке.',
  ],
  'Probability {0} on a scale from {1} to {2}; threshold {3}': [
    'Ehtimal {0}, {1}–{2} şkalasında; hədd {3}',
    'Вероятность {0} на шкале от {1} до {2}; порог {3}',
  ],
  'threshold {0}': ['hədd {0}', 'порог {0}'],

  // --- the waterfall and the sentences ---------------------------------------------
  'Contribution waterfall': ['Töhfələr şəlaləsi', 'Каскад вкладов'],
  'Which attributes moved the estimate, and by how much? SHAP, in percentage points.': [
    'Hansı atributlar təxmini dəyişdi və nə qədər? SHAP, faiz bəndi ilə.',
    'Какие признаки сдвинули оценку и насколько? SHAP, в процентных пунктах.',
  ],
  Explanation: ['İzah', 'Объяснение'],
  '{=0} · attributions of this score, not causal effects': [
    '{=0} · bu balın atribusiyaları, səbəb-nəticə təsirləri deyil',
    '{=0} · атрибуции этой оценки, а не причинные эффекты',
  ],
  raises: ['artırır', 'повышает'],
  lowers: ['azaldır', 'понижает'],
  'Contributions shown': ['Göstərilən töhfələr', 'Показанные вклады'],
  'Top {0}': ['İlk {0}', 'Первые {0}'],
  'All {0}': ['Hamısı ({0})', 'Все {0}'],
  'Attributions are unavailable right now.': [
    'Atribusiyalar hazırda əlçatan deyil.',
    'Атрибуции сейчас недоступны.',
  ],
  'Attributions cannot be computed without the verified training background.': [
    'Təsdiqlənmiş təlim fon dəsti olmadan atribusiyaları hesablamaq mümkün deyil.',
    'Без проверенной фоновой выборки обучения атрибуции вычислить нельзя.',
  ],
  'The attributions follow once the inputs can be scored.': [
    'Atribusiyalar girişlər qiymətləndirilə bildikdən sonra göstəriləcək.',
    'Атрибуции появятся, когда входы можно будет оценить.',
  ],
  'Ask for the attributions again': ['Atribusiyaları yenidən istə', 'Запросить атрибуции снова'],
  'Computing attributions': ['Atribusiyalar hesablanır', 'Вычисление атрибуций'],
  Contributions: ['Töhfələr', 'Вклады'],
  'Average customer': ['Orta müştəri', 'Средний клиент'],
  base: ['baza', 'база'],
  combined: ['birlikdə', 'вместе'],
  'This customer': ['Bu müştəri', 'Этот клиент'],
  '{0} other {0|input|inputs}': [
    'digər {0} giriş',
    '{0} {0|другой вход|других входа|других входов}',
  ],
  'Base plus contributions reproduces the served probability; the server checks that sum. Permutation explainer, {0} orderings, fixed seed, the same {1}-customer training background on every page. Dashed line: threshold {2}.':
    [
      'Baza və töhfələrin cəmi təqdim olunan ehtimalı təkrarlayır; bu cəmi server yoxlayır. Permutasiya izahçısı, {0} sıralama, sabit seed, hər səhifədə eyni {1} müştərilik təlim fon dəsti. Qırıq xətt: hədd {2}.',
      'База плюс вклады воспроизводят выдаваемую вероятность; эту сумму проверяет сервер. Перестановочный объяснитель, {0} {0|перестановка|перестановки|перестановок}, фиксированный seed, одна и та же фоновая выборка обучения из {1} {1|клиента|клиентов|клиентов} на всех страницах. Пунктир: порог {2}.',
    ],
  'Base plus contributions reproduces the served probability; the server checks that sum. Permutation explainer, {0} orderings, fixed seed, the same {1}-customer synthetic demo-customer background on every page. Dashed line: threshold {2}.':
    [
      'Baza və töhfələrin cəmi təqdim olunan ehtimalı təkrarlayır; bu cəmi server yoxlayır. Permutasiya izahçısı, {0} sıralama, sabit seed, hər səhifədə eyni {1} müştərilik sintetik demo-müştəri fon dəsti. Qırıq xətt: hədd {2}.',
      'База плюс вклады воспроизводят выдаваемую вероятность; эту сумму проверяет сервер. Перестановочный объяснитель, {0} {0|перестановка|перестановки|перестановок}, фиксированный seed, одна и та же фоновая выборка из {1} {1|синтетического демо-клиента|синтетических демо-клиентов|синтетических демо-клиентов} на всех страницах. Пунктир: порог {2}.',
    ],
  'In plain sentences': ['Sadə cümlələrlə', 'Простыми словами'],
  'The strongest attributions are written here once they are in.': [
    'Ən güclü atribusiyalar gələn kimi burada yazılacaq.',
    'Сильнейшие атрибуции появятся здесь, как только будут получены.',
  ],
  // The sentence after "Tenure (3 months)": the verb is "raises" or "lowers".
  '{0} the estimated risk by {1} pp, relative to an average customer.': [
    'orta müştəri ilə müqayisədə təxmini riski {1} f.b. {0}.',
    '{0} оценку риска на {1} п.п. относительно среднего клиента.',
  ],
  'moves the estimated risk by less than {0} pp, relative to an average customer.': [
    'orta müştəri ilə müqayisədə təxmini riski {0} f.b.-dən az dəyişir.',
    'сдвигает оценку риска менее чем на {0} п.п. относительно среднего клиента.',
  ],
  'Model attributions, not causal effects. They do not establish that changing an attribute would change whether this customer stays.':
    [
      'Model atribusiyalarıdır, səbəb-nəticə təsirləri deyil. Onlar atributu dəyişməyin bu müştərinin qalıb-qalmamasını dəyişəcəyini sübut etmir.',
      'Это атрибуции модели, а не причинные эффекты. Они не доказывают, что изменение признака изменит, останется ли этот клиент.',
    ],
  // A contribution's name in a sentence (by feature code; the others are in LABELS).
  'Has partner': ['Partnyoru var', 'Есть партнёр'],
  'Has dependents': ['Himayədəkiləri var', 'Есть иждивенцы'],
  'Online security add-on': ['Onlayn təhlükəsizlik əlavəsi', 'Допуслуга онлайн-защиты'],
  'Online backup add-on': ['Onlayn ehtiyat nüsxə əlavəsi', 'Допуслуга онлайн-резервирования'],
  'Device protection add-on': ['Cihaz qorunması əlavəsi', 'Допуслуга защиты устройств'],
  'Tech support add-on': ['Texniki dəstək əlavəsi', 'Допуслуга техподдержки'],

  // --- the API panel ----------------------------------------------------------------
  'API response': ['API cavabı', 'Ответ API'],
  'Waiting for the API': ['API gözlənilir', 'Ожидание API'],
  'No response for these inputs.': [
    'Bu girişlər üçün cavab yoxdur.',
    'Для этих входов нет ответа.',
  ],
  '{=0} · {=1} · same number as the library': [
    '{=0} · {=1} · kitabxana ilə eyni rəqəm',
    '{=0} · {=1} · то же число, что и в библиотеке',
  ],
};

export const t = translator(CUSTOMER, LABELS, SHARED);
