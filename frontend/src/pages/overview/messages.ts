/**
 * The executive overview's words in Azerbaijani and Russian, keyed by their
 * English source. Catalog wording where the design has it (scope ``Main``),
 * re-templated where the design baked a figure in; the rest in the catalog's
 * terms. Figures are never part of a translation.
 */
import { V25_WORDS } from '../../app/words';
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const OVERVIEW: Messages = {
  // --- the page, its tabs and header -----------------------------------------
  Overview: ['İcmal', 'Обзор'],
  'Where retention risk sits in the book today': [
    'Saxlama riski bu gün bazada harada cəmlənib',
    'Где сегодня в базе сосредоточен риск оттока',
  ],
  '{0} customers, scored by one calibrated model through the same path the API uses.': [
    '{0} müştəri API-nin istifadə etdiyi eyni yolla bir kalibrlənmiş model tərəfindən qiymətləndirilib.',
    '{0} {0|клиент оценён|клиента оценены|клиентов оценены} одной калиброванной моделью тем же путём, что использует API.',
  ],
  '{0} customers, scored by one model through the same path the API uses.': [
    '{0} müştəri API-nin istifadə etdiyi eyni yolla bir model tərəfindən qiymətləndirilib.',
    '{0} {0|клиент оценён|клиента оценены|клиентов оценены} одной моделью тем же путём, что использует API.',
  ],
  'Observed outcomes come from the train and validation partitions only; test outcomes stay withheld.':
    [
      'Müşahidə olunan nəticələr yalnız təlim və validasiya hissələrindən gəlir; test nəticələri gizli qalır.',
      'Наблюдаемые исходы взяты только из обучающей и валидационной выборок; исходы теста скрыты.',
    ],
  'Observed outcomes are withheld: {0}': [
    'Müşahidə olunan nəticələr gizlədilib: {0}',
    'Наблюдаемые исходы скрыты: {0}',
  ],
  'Observed outcomes are withheld.': [
    'Müşahidə olunan nəticələr gizlədilib.',
    'Наблюдаемые исходы скрыты.',
  ],
  'Loading the overview': ['İcmal yüklənir', 'Загрузка обзора'],
  'The overview could not be loaded.': [
    'İcmalı yükləmək mümkün olmadı.',
    'Не удалось загрузить обзор.',
  ],
  'Overview sections': ['İcmal bölmələri', 'Разделы обзора'],
  Summary: ['Xülasə', 'Сводка'],
  'The book at a glance': ['Baza bir baxışda', 'База с первого взгляда'],
  'Risk distribution': ['Risk paylanması', 'Распределение риска'],
  'Where customers sit': ['Müştərilər harada yerləşir', 'Где находятся клиенты'],
  Drivers: ['Amillər', 'Факторы'],
  'What risk goes with': ['Risk nə ilə müşayiət olunur', 'С чем связан риск'],
  'Retention queue': ['Saxlama növbəsi', 'Очередь удержания'],
  'Who to contact first': ['İlk növbədə kimlə əlaqə saxlamalı', 'С кем связаться в первую очередь'],
  'in the queue': ['növbədə', 'в очереди'],
  '{0} · attributions are signed SHAP, pp · orange raises, blue lowers': [
    '{0} · töhfələr işarəli SHAP-dır, f.b. · narıncı artırır, mavi azaldır',
    '{0} · вклады — SHAP со знаком, п.п. · оранжевый повышает, синий понижает',
  ],
  '{=0} · {1} rows': ['{=0} · {1} sətir', '{=0} · {1} {1|строка|строки|строк}'],
  '{=0} · {1} generated customers': [
    '{=0} · {1} yaradılmış müştəri',
    '{=0} · {1} {1|сгенерированный клиент|сгенерированных клиента|сгенерированных клиентов}',
  ],
  'Every figure on this page was produced by running the code.': [
    'Bu səhifədəki hər rəqəm kodu işə salmaqla əldə edilib.',
    'Каждое число на этой странице получено запуском кода.',
  ],
  'Export scored CSV': ['Qiymətləndirilmiş CSV-ni ixrac et', 'Экспортировать оценённый CSV'],
  'Find a customer by ID': ['ID ilə müştəri tap', 'Найти клиента по ID'],
  'Find a customer ID…': ['Müştəri ID-sini tapın…', 'Найти ID клиента…'],
  'Press / to search': ['Axtarmaq üçün / basın', 'Нажмите /, чтобы искать'],
  'Data provenance': ['Məlumatların mənşəyi', 'Происхождение данных'],
  Provenance: ['Mənşə', 'Происхождение'],
  verified: ['təsdiqlənib', 'проверено'],
  'not verified': ['təsdiqlənməyib', 'не проверено'],
  'Dataset SHA-256': ['Məlumat dəsti SHA-256', 'SHA-256 набора данных'],
  unknown: ['naməlum', 'неизвестно'],
  'Split digest': ['Bölgü həzmi (digest)', 'Дайджест разбиения'],
  'matches model ✓': ['modelə uyğundur ✓', 'совпадает с моделью ✓'],
  'Model artifact': ['Model artefaktı', 'Артефакт модели'],
  'Served on': ['Təqdim olunur', 'Обслуживается на'],
  '{=0} · local only': ['{=0} · yalnız lokal', '{=0} · только локально'],
  "Partition membership is trusted only while both digests match the model's record; otherwise every outcome on this page is withheld.":
    [
      'Hissə üzvlüyünə yalnız hər iki həzm (digest) modelin qeydi ilə üst-üstə düşdükdə etibar edilir; əks halda bu səhifədəki bütün nəticələr gizlədilir.',
      'Принадлежности к выборкам доверяют, только пока оба дайджеста совпадают с записью модели; иначе все исходы на этой странице скрываются.',
    ],
  'Every outcome on this page is withheld: {0}': [
    'Bu səhifədəki bütün nəticələr gizlədilib: {0}',
    'Все исходы на этой странице скрыты: {0}',
  ],

  // --- risk bands (the API's names stay the values) ---------------------------
  Low: ['Aşağı', 'Низкий'],
  Moderate: ['Orta', 'Умеренный'],
  High: ['Yüksək', 'Высокий'],
  Critical: ['Kritik', 'Критический'],
  validation: ['validasiya', 'валидация'],
  train: ['təlim', 'обучение'],

  // --- the operating point ----------------------------------------------------
  'Operating point': ['İş nöqtəsi', 'Рабочая точка'],
  'chosen on validation, stored with the artifact': [
    'validasiyada seçilib, artefaktla saxlanılır',
    'выбран на валидации, хранится с артефактом',
  ],
  Tune: ['Tənzimlə', 'Настроить'],
  'flag ≥ {0}': ['işarə ≥ {0}', 'отметка ≥ {0}'],
  'Bands are fixed ranges, independent of the threshold: retuning it never redefines what the team calls Critical.':
    [
      'Diapazonlar hədddən asılı olmayan sabit aralıqlardır: həddi dəyişmək komandanın Kritik adlandırdığını heç vaxt yenidən müəyyən etmir.',
      'Диапазоны — фиксированные интервалы, не зависящие от порога: его перенастройка никогда не меняет того, что команда называет «Критический».',
    ],
  '{0} {1} to {2}%': ['{0} {1}–{2}%', '{0} от {1} до {2} %'],
  '{0} to {1}%': ['{0} {1}%-ə qədər', '{0} до {1} %'],
  'Probability scale: {0}; flagged at {1} and above': [
    'Ehtimal şkalası: {0}; {1} və daha yüksəkdə işarələnir',
    'Шкала вероятности: {0}; отметка при {1} и выше',
  ],

  // --- key figures --------------------------------------------------------------
  'Key figures': ['Əsas göstəricilər', 'Ключевые показатели'],
  'Customers scored': ['Qiymətləndirilən müştərilər', 'Оценено клиентов'],
  'every row, one prediction path': [
    'hər sətir, bir proqnoz yolu',
    'каждая строка, один путь прогноза',
  ],
  'Observed churn rate': ['Müşahidə olunan itki dərəcəsi', 'Наблюдаемая доля оттока'],
  Withheld: ['Gizlədilib', 'Скрыто'],
  'outcomes not shown': ['nəticələr göstərilmir', 'исходы не показаны'],
  '{0} of {1}': [V25_WORDS ? '{0} / {1}' : '{1} nəfərdən {0}', '{0} из {1}'],
  'TRAIN+VAL': ['TƏLİM+VAL', 'ОБУЧ.+ВАЛ.'],
  'Monthly charges': ['Aylıq ödəniş', 'Ежемесячный платёж'],
  Unavailable: ['Əlçatan deyil', 'Недоступно'],
  'customers recorded active': [
    'aktiv qeydə alınmış müştərilər',
    'клиенты, отмеченные как активные',
  ],
  'customers recorded active; {0} with unknown status ({1}) not counted': [
    'aktiv qeydə alınmış müştərilər; statusu naməlum {0} müştəri ({1}) sayılmayıb',
    'клиенты, отмеченные как активные; {0} с неизвестным статусом ({1}) не учтены',
  ],
  'High or Critical, in the queue': [
    'Yüksək və ya Kritik, növbədə',
    'Высокий или Критический, в очереди',
  ],
  'Flagged at {0}, in the queue': [
    '{0} həddində işarələnib, növbədə',
    'Отмечены при {0}, в очереди',
  ],
  '{0} active, {1} status unknown · {2} / mo active': [
    '{0} aktiv, {1} statusu naməlum · aktivlər üzrə ayda {2}',
    '{0} активных, {1} со статусом неизвестно · {2} в месяц по активным',
  ],
  'Show them in the retention queue': [
    'Onları saxlama növbəsində göstər',
    'Показать их в очереди удержания',
  ],

  // --- risk at a glance -----------------------------------------------------------
  'Risk at a glance': ['Risk bir baxışda', 'Риск с первого взгляда'],
  'Every customer, by risk band': [
    'Hər müştəri, risk diapazonuna görə',
    'Все клиенты по диапазонам риска',
  ],
  'Customers by risk band': ['Risk diapazonlarına görə müştərilər', 'Клиенты по диапазонам риска'],
  Band: ['Diapazon', 'Диапазон'],
  Probability: ['Ehtimal', 'Вероятность'],
  Customers: ['Müştərilər', 'Клиенты'],
  Share: ['Pay', 'Доля'],
  'Observed churn, train + validation': [
    'Müşahidə olunan itki, təlim + validasiya',
    'Наблюдаемый отток, обучение + валидация',
  ],
  'flagged at {0}': ['{0} həddində işarələnib', 'отмечены при пороге {0}'],
  'of the book': ['bazanın', 'базы'],
  'Observed churn counts train and validation customers only.': [
    'Müşahidə olunan itki yalnız təlim və validasiya müştərilərini sayır.',
    'Наблюдаемый отток учитывает только клиентов обучающей и валидационной выборок.',
  ],
  'Explore the full distribution': ['Tam paylanmaya baxın', 'Посмотреть всё распределение'],
  'Customers by risk band: {0}. {1} flagged at {2}{3}.': [
    'Risk diapazonlarına görə müştərilər: {0}. {2} həddində {1} müştəri işarələnib{3}.',
    'Клиенты по диапазонам риска: {0}. При пороге {2} отмечено {1}{3}.',
  ],
  ', {0} of the book': [', bazanın {0}', ', {0} базы'],
  withheld: ['gizlədilib', 'скрыто'],
  '{0} churned': ['{0} ayrılıb', 'ушли {0}'],

  // --- the briefing -----------------------------------------------------------------
  Briefing: ['Brifinq', 'Брифинг'],
  'What the figures say today': ['Rəqəmlər bu gün nə deyir', 'Что говорят цифры сегодня'],
  'Open the retention queue': ['Saxlama növbəsini aç', 'Открыть очередь удержания'],
  'Open churn patterns': ['İtki meyllərini aç', 'Открыть закономерности оттока'],
  'Open model performance': ['Modelin keyfiyyətini aç', 'Открыть качество модели'],
  'Open the retention simulator': ['Saxlama simulyatorunu aç', 'Открыть симулятор удержания'],
  'Calibration on validation': ['Validasiyada kalibrləmə', 'Калибровка на валидации'],
  VALIDATION: ['VALİDASİYA', 'ВАЛИДАЦИЯ'],
  'Expected calibration error {0}': [
    'Gözlənilən kalibrləmə xətası {0}',
    'Ожидаемая ошибка калибровки {0}',
  ],
  'Expected calibration error: how far stated probabilities sit from the churn observed among customers given them, averaged over the score range. Lower is closer.':
    [
      'Gözlənilən kalibrləmə xətası: bildirilən ehtimalların həmin ehtimal verilmiş müştərilər arasında müşahidə olunan itkidən nə qədər uzaq olduğu, bal aralığı üzrə orta hesabla. Nə qədər aşağıdırsa, o qədər yaxındır.',
      'Ожидаемая ошибка калибровки: насколько заявленные вероятности отличаются от оттока, наблюдаемого у клиентов с такими вероятностями, в среднем по диапазону оценок. Чем ниже, тем ближе.',
    ],
  '{0} customers are flagged': [
    '{0} müştəri işarələnib',
    'Отмечено {0} {0|клиент|клиента|клиентов}',
  ],
  '{0} of the book is flagged': ['Bazanın {0} hissəsi işarələnib', 'Отмечено {0} базы'],
  '{0} customers at or above {1}; {2} of them in the retention queue.': [
    '{0} müştərinin balı {1} və ya daha yüksəkdir; onlardan {2} nəfəri saxlama növbəsindədir.',
    'У {0} {0|клиента|клиентов|клиентов} оценка {1} или выше; {2} из них в очереди удержания.',
  ],
  'Tenure of who left and who stayed': [
    'Ayrılanların və qalanların müddəti',
    'Срок у ушедших и оставшихся',
  ],
  'Median tenure {0} months among customers who churned, {1} among those who stayed (training partition).':
    [
      'Ayrılan müştərilər arasında median müddət {0} ay, qalanlar arasında {1} (təlim hissəsi).',
      'Медианный срок — {0} {0|месяц|месяца|месяцев} у ушедших клиентов, {1} у оставшихся (обучающая выборка).',
    ],
  'A campaign pays, on paper': [
    'Kampaniya kağız üzərində özünü doğruldur',
    'Кампания окупается — на бумаге',
  ],
  'A campaign does not pay at these assumptions': [
    'Bu fərziyyələrlə kampaniya özünü doğrultmur',
    'При этих допущениях кампания не окупается',
  ],
  '{0} simulated net benefit at {1} on validation, {2} offers.': [
    'Validasiyada {1} həddində simulyasiya edilmiş xalis fayda: {0}, {2} təklif.',
    'Смоделированная чистая выгода при пороге {1} на валидации: {0}, {2} {2|предложение|предложения|предложений}.',
  ],

  // --- the campaign ------------------------------------------------------------------
  Campaign: ['Kampaniya', 'Кампания'],
  'The simulated campaign needs observed outcomes on the validation partition, which are withheld while the partitions cannot be verified.':
    [
      'Simulyasiya edilmiş kampaniya validasiya hissəsində müşahidə olunan nəticələr tələb edir; hissələr təsdiqlənə bilmədiyi müddətdə onlar gizlədilir.',
      'Смоделированной кампании нужны наблюдаемые исходы валидационной выборки, а они скрыты, пока выборки нельзя проверить.',
    ],
  'Campaign at {0}': ['{0} həddində kampaniya', 'Кампания при пороге {0}'],
  'net benefit on validation, {0} offers': [
    'validasiyada xalis fayda, {0} təklif',
    'чистая выгода на валидации, {0} {0|предложение|предложения|предложений}',
  ],
  Flagged: ['İşarələnib', 'Отмечены'],
  'Precision · recall': ['Dəqiqlik · tamlıq', 'Точность · полнота'],
  'Campaign cost': ['Kampaniya xərci', 'Затраты на кампанию'],
  'Retained value': ['Saxlanılan dəyər', 'Сохранённая ценность'],
  'Plan a campaign': ['Kampaniya planlayın', 'Спланируйте кампанию'],
  'Simulated net benefit on validation': [
    'Validasiyada simulyasiya edilmiş xalis fayda',
    'Смоделированная чистая выгода на валидации',
  ],
  Point: ['Nöqtə', 'Точка'],
  Threshold: ['Hədd', 'Порог'],
  'Net benefit': ['Xalis fayda', 'Чистая выгода'],
  Shipped: ['Tətbiq olunan', 'В работе'],
  Peak: ['Pik', 'Пик'],
  'threshold 0 → 1': ['hədd 0 → 1', 'порог 0 → 1'],
  '{0} shipped, at the peak': ['{0} tətbiq olunub, pikdə', '{0} в работе, на пике'],
  '{0} shipped · {1} peak, {2} higher': [
    '{0} tətbiq olunub · {1} pik, {2} çox',
    '{0} в работе · пик {1}, на {2} выше',
  ],
  "Simulated net benefit by threshold on validation. Peak at {0}, shipped threshold {1}, within one offer's cost of the peak.":
    [
      'Validasiyada həddə görə simulyasiya edilmiş xalis fayda. Pik {0} həddindədir; tətbiq olunan {1} həddi pikdən bir təklifin dəyəri qədər fərqlənir.',
      'Смоделированная чистая выгода по порогам на валидации. Пик при {0}; рабочий порог {1} отстаёт от пика не больше чем на стоимость одного предложения.',
    ],
  'Simulated net benefit by threshold on validation. Peak at {0}, shipped threshold {1}.': [
    'Validasiyada həddə görə simulyasiya edilmiş xalis fayda. Pik {0} həddindədir; tətbiq olunan hədd {1}.',
    'Смоделированная чистая выгода по порогам на валидации. Пик при {0}; рабочий порог {1}.',
  ],
  'Assumed: offer {0}, success {1}, {2} {2|month|months}, margin {3}. Not measured: the data holds no campaign outcomes.':
    [
      'Fərziyyə: təklif {0}, uğur {1}, {2} ay, marja {3}. Ölçülməyib: məlumatlarda kampaniya nəticələri yoxdur.',
      'Допущения: предложение {0}, успех {1}, {2} {2|месяц|месяца|месяцев}, маржа {3}. Не измерено: в данных нет результатов кампаний.',
    ],

  // --- customers to call first ---------------------------------------------------------
  'Customers to call first': [
    'İlk növbədə zəng ediləcək müştərilər',
    'Кому позвонить в первую очередь',
  ],
  'The retention queue’s first three: flagged, most monthly revenue at risk': [
    'Saxlama növbəsinin ilk üçü: işarələnmiş, risk altında ən çox aylıq gəliri olanlar',
    'Первые три в очереди удержания: отмеченные, с наибольшей ежемесячной выручкой под риском',
  ],
  'Nobody is flagged': ['Heç kim işarələnməyib', 'Никто не отмечен'],
  'No customer reaches the {0} threshold.': [
    'Heç bir müştəri {0} həddinə çatmır.',
    'Ни один клиент не достигает порога {0}.',
  ],
  'Loading the customers to call first': [
    'İlk növbədə zəng ediləcək müştərilər yüklənir',
    'Загрузка клиентов для первоочередного звонка',
  ],
  'The customers to call first could not be loaded.': [
    'İlk növbədə zəng ediləcək müştəriləri yükləmək mümkün olmadı.',
    'Не удалось загрузить клиентов для первоочередного звонка.',
  ],
  'Nobody is in the queue': ['Növbədə heç kim yoxdur', 'В очереди никого нет'],
  'Everyone flagged is recorded as churned; the explorer still lists them.': [
    'İşarələnmiş hər kəs ayrılmış kimi qeydə alınıb; Müştərilər bölməsi onları yenə də göstərir.',
    'Все отмеченные записаны как ушедшие; обзор клиентов по-прежнему их показывает.',
  ],
  'View explanations in Retention Queue': [
    'İzahlara Saxlama növbəsində baxın',
    'Объяснения — в очереди удержания',
  ],
  'Status unknown': ['Status naməlumdur', 'Статус неизвестен'],
  '{0} mo · {1}/mo': ['{0} ay · ayda {1}', '{0} мес. · {1}/мес.'],
  'at risk unknown': ['risk altındakı məbləğ naməlumdur', 'сумма под риском неизвестна'],
  '{0} at risk / mo': ['ayda {0} risk altında', '{0} под риском / мес.'],

  // --- quick actions --------------------------------------------------------------------
  'Quick actions': ['Sürətli əməliyyatlar', 'Быстрые действия'],
  'Find a customer': ['Müştəri tap', 'Найти клиента'],
  'Search and filter every scored customer': [
    'Qiymətləndirilmiş bütün müştərilər arasında axtarış və filtr',
    'Поиск и фильтр по всем оценённым клиентам',
  ],
  'Set assumptions and choose a cut-off': [
    'Fərziyyələri təyin edin və hədd seçin',
    'Задайте допущения и выберите порог',
  ],
  'Score a file': ['Faylı qiymətləndir', 'Оценить файл'],
  'Upload a CSV file to the server': [
    'CSV faylını serverə yükləyin',
    'Загрузите CSV-файл на сервер',
  ],
  'Check the model': ['Modeli yoxla', 'Проверить модель'],
  'Test results and calibration': [
    'Test nəticələri və kalibrləmə',
    'Результаты теста и калибровка',
  ],

  // --- risk distribution ----------------------------------------------------------------
  'Where the book sits on the probability scale': [
    'Baza ehtimal şkalasında harada yerləşir',
    'Где база находится на шкале вероятности',
  ],
  'How is risk spread across {0} customers, and how do stated probabilities compare with validation outcomes?':
    [
      'Risk {0} müştəri arasında necə paylanıb və bildirilən ehtimallar validasiya nəticələri ilə necə müqayisə olunur?',
      'Как риск распределён среди {0} {0|клиента|клиентов|клиентов} и как заявленные вероятности соотносятся с исходами валидации?',
    ],
  'How is risk spread across {0} customers?': [
    'Risk {0} müştəri arasında necə paylanıb?',
    'Как риск распределён среди {0} {0|клиента|клиентов|клиентов}?',
  ],
  Measure: ['Ölçü', 'Показатель'],
  'Monthly charges, all statuses': [
    'Aylıq ödəniş, bütün statuslar',
    'Ежемесячные платежи, все статусы',
  ],
  "The isotonic step shows: probabilities bunch at the calibrator's levels.": [
    'İzotonik pilləlik görünür: ehtimallar kalibratorun səviyyələrində toplanır.',
    'Видна изотоническая ступенчатость: вероятности собираются на уровнях калибратора.',
  ],
  'Validation customers informed the cut and the calibration choice, so this is not an independent test. Held-out figures appear only on Performance, once recorded.':
    [
      'Validasiya müştəriləri həddin və kalibrləmənin seçiminə təsir edib, ona görə də bu, müstəqil test deyil. Ayrılmış test göstəriciləri qeydə alındıqdan sonra yalnız Keyfiyyət səhifəsində görünür.',
      'Клиенты валидации повлияли на выбор порога и калибровки, поэтому это не независимая проверка. Отложенные показатели появляются только на странице качества, когда они записаны.',
    ],
  'Select a bin or a band to see its flagged customers in the retention queue.': [
    'İşarələnmiş müştərilərini saxlama növbəsində görmək üçün interval və ya diapazon seçin.',
    'Выберите интервал или диапазон, чтобы увидеть его отмеченных клиентов в очереди удержания.',
  ],
  'Shows its flagged customers in the retention queue.': [
    'İşarələnmiş müştərilərini saxlama növbəsində göstərir.',
    'Показывает его отмеченных клиентов в очереди удержания.',
  ],
  'churned, train + val': ['ayrılıb, təlim + val.', 'ушли, обуч. + вал.'],
  flagged: ['işarələnib', 'отмечены'],
  none: ['yoxdur', 'нет'],
  'not published': ['dərc olunmayıb', 'не публикуется'],
  'fewer than 20 validation customers': [
    '20-dən az validasiya müştərisi',
    'меньше 20 клиентов валидации',
  ],
  '{0} ({1} of {2} validation)': [
    '{0} ({2} validasiya müştərisindən {1})',
    '{0} ({1} из {2} на валидации)',
  ],
  'p {0}, {1}: {2} customers, {3} a month, observed on validation {4}': [
    'p {0}, {1}: {2} müştəri, ayda {3}, validasiyada müşahidə: {4}',
    'p {0}, {1}: {2} {2|клиент|клиента|клиентов}, {3} в месяц, наблюдаемо на валидации: {4}',
  ],
  'Histogram of churn probability for {0} customers in {1} bins, with the churn observed in each bin among validation customers.':
    [
      '{0} müştəri üçün {1} intervallı itki ehtimalı histoqramı, hər intervalda validasiya müştəriləri arasında müşahidə olunan itki ilə.',
      'Гистограмма вероятности оттока для {0} {0|клиента|клиентов|клиентов} в {1} {1|интервале|интервалах|интервалах} с наблюдаемым оттоком клиентов валидации в каждом интервале.',
    ],
  'Histogram of churn probability for {0} customers in {1} bins.': [
    '{0} müştəri üçün {1} intervallı itki ehtimalı histoqramı.',
    'Гистограмма вероятности оттока для {0} {0|клиента|клиентов|клиентов} в {1} {1|интервале|интервалах|интервалах}.',
  ],
  'Customers per 0.05 of probability': [
    'Hər 0.05 ehtimal intervalı üzrə müştərilər',
    'Клиенты на каждые 0.05 вероятности',
  ],
  'Monthly charges per 0.05 of probability': [
    'Hər 0.05 ehtimal intervalı üzrə aylıq ödəniş',
    'Ежемесячные платежи на каждые 0.05 вероятности',
  ],
  'Observed churn, validation': [
    'Müşahidə olunan itki, validasiya',
    'Наблюдаемый отток, валидация',
  ],
  'Probability bin': ['Ehtimal intervalı', 'Интервал вероятности'],
  'no bin chosen': ['interval seçilməyib', 'интервал не выбран'],
  '{0} customers · {1}/mo': [
    '{0} müştəri · ayda {1}',
    '{0} {0|клиент|клиента|клиентов} · {1}/мес.',
  ],
  'observed on validation {0}': ['validasiyada müşahidə: {0}', 'наблюдаемо на валидации: {0}'],
  'observed churn in that bin, validation customers (right axis)': [
    'həmin intervalda müşahidə olunan itki, validasiya müştəriləri (sağ ox)',
    'наблюдаемый отток в интервале, клиенты валидации (правая ось)',
  ],
  'stated equals observed on validation': [
    'validasiyada bildirilən müşahidə olunana bərabərdir',
    'заявленное равно наблюдаемому на валидации',
  ],

  // --- what risk goes with ----------------------------------------------------------------
  'What the risk is associated with': ['Risk nə ilə əlaqəlidir', 'С чем связан риск'],
  'Observed associations in one historical snapshot. Nothing here identifies a cause.': [
    'Bir tarixi vəziyyət üzrə müşahidə olunan əlaqələr. Buradakı heç nə səbəbi göstərmir.',
    'Наблюдаемые связи в одном историческом срезе. Ничто здесь не указывает на причину.',
  ],
  'Churn by segment': ['Seqmentlərə görə itki', 'Отток по сегментам'],
  'Which groups lost customers?': [
    'Hansı qruplar müştəri itirdi?',
    'Какие группы теряли клиентов?',
  ],
  'TRAIN · {0}': ['TƏLİM · {0}', 'ОБУЧЕНИЕ · {0}'],
  Segment: ['Seqment', 'Сегмент'],
  Price: ['Qiymət', 'Цена'],
  'Tick = {0} average.': ['İşarə = orta {0}.', 'Отметка = среднее {0}.'],
  'An association in one snapshot; it does not say why.': [
    'Bir vəziyyət üzrə əlaqədir; bunun səbəbini demir.',
    'Связь в одном срезе; она не объясняет, почему.',
  ],
  'Observed churn differs across contract types.': [
    'Müşahidə olunan itki müqavilə növlərinə görə fərqlənir.',
    'Наблюдаемый отток различается по типам договора.',
  ],
  'A {0} spread in observed churn across contract types.': [
    'Müqavilə növləri üzrə müşahidə olunan itkidə {0} fərq.',
    'Разброс наблюдаемого оттока по типам договора — {0}.',
  ],
  'Observed churn differs across payment methods.': [
    'Müşahidə olunan itki ödəniş üsullarına görə fərqlənir.',
    'Наблюдаемый отток различается по способам оплаты.',
  ],
  'Observed churn differs across internet service types.': [
    'Müşahidə olunan itki internet xidməti növlərinə görə fərqlənir.',
    'Наблюдаемый отток различается по типам интернет-услуги.',
  ],
  'Not monotonic: churn peaks at {0}.': [
    'Monoton deyil: itki {0} aralığında pik həddə çatır.',
    'Немонотонно: отток достигает пика при {0}.',
  ],
  'Churn is highest at {0}.': ['İtki {0} aralığında ən yüksəkdir.', 'Отток выше всего при {0}.'],
  'What moves the score': ['Risk balına nə təsir edir', 'Что влияет на оценку'],
  Ranking: ['Sıralama', 'Ранжирование'],
  'In the model': ['Modeldə', 'В модели'],
  'On its own': ['Təklikdə', 'Само по себе'],
  '{0} pp': ['{0} f.b.', '{0} п.п.'],
  'Mean |SHAP| on {0} {1} customers, in percentage points.': [
    '{0} {1} müştərisi üzrə orta |SHAP|, faiz bəndləri ilə.',
    'Средний |SHAP| по {0} {0|клиенту|клиентам|клиентам} (выборка: {1}), в процентных пунктах.',
  ],
  'No attributions are cached for the served model.': [
    'Xidmətdəki model üçün keşlənmiş töhfə yoxdur.',
    'Для рабочей модели нет кэшированных вкладов.',
  ],
  'Univariate association with churn on the training partition.': [
    'Təlim hissəsində itki ilə birdəyişənli əlaqə.',
    'Одномерная связь с оттоком на обучающей выборке.',
  ],
  'Cramér’s V for categories, point-biserial |r| for numbers. Both rankings are published; neither is a cause.':
    [
      'Kateqoriyalar üçün Cramér V, ədədlər üçün nöqtəvi-biserial |r|. Hər iki sıralama dərc olunub; heç biri səbəb deyil.',
      'V Крамера для категорий, точечно-бисериальный |r| для чисел. Опубликованы оба ранжирования; ни одно не указывает на причину.',
    ],
  '{0} ranks first both on its own and in the model.': [
    '{0} həm təklikdə, həm də modeldə birinci yerdədir.',
    '{0}: на первом месте и само по себе, и в модели.',
  ],
  '{0} ranks first on its own but {1} in the model: on its own, a feature also carries what it shares with others.':
    [
      '{0} təklikdə birinci, modeldə isə {1} yerdədir: təklikdə bir əlamət digərləri ilə ortaq olanı da daşıyır.',
      '{0}: на первом месте само по себе, но на {1} месте в модели: само по себе признак несёт и то, что у него общего с другими.',
    ],
  first: ['birinci', 'первом'],
  second: ['ikinci', 'втором'],
  third: ['üçüncü', 'третьем'],
  fourth: ['dördüncü', 'четвёртом'],
  fifth: ['beşinci', 'пятом'],
  sixth: ['altıncı', 'шестом'],
  seventh: ['yeddinci', 'седьмом'],
  eighth: ['səkkizinci', 'восьмом'],
  ninth: ['doqquzuncu', 'девятом'],
  tenth: ['onuncu', 'десятом'],
  '{0}th': ['{0}.', '{0}-м'],

  // --- the retention queue --------------------------------------------------------------------
  'Which flagged customers carry the most monthly revenue at risk?': [
    'Hansı işarələnmiş müştərilərin risk altında ən çox aylıq gəliri var?',
    'У каких отмеченных клиентов больше всего ежемесячной выручки под риском?',
  ],
  'It is known only for customers recorded active. Test customers stay listed, status unknown: neither confirmed current nor churned.':
    [
      'O, yalnız aktiv qeydə alınmış müştərilər üçün məlumdur. Test müştəriləri siyahıda qalır, statusu naməlumdur: nə cari, nə də ayrılmış kimi təsdiqlənib.',
      'Она известна только для клиентов, отмеченных как активные. Клиенты теста остаются в списке со статусом «неизвестно»: они не подтверждены ни как текущие, ни как ушедшие.',
    ],
  'No band selected.': ['Diapazon seçilməyib.', 'Диапазон не выбран.'],
  '{0}, in scope.': ['{0}, seçilmiş sahədə.', '{0}, в выборке.'],
  '{0} flagged': ['{0} işarələnib', 'отмечено: {0}'],
  '{0} flagged: {1} active, {2} status unknown': [
    '{0} işarələnib: {1} aktiv, {2} statusu naməlum',
    'отмечено: {0} — {1} активных, {2} со статусом неизвестно',
  ],
  Partition: ['Hissə', 'Выборка'],
  'Clear search': ['Axtarışı təmizlə', 'Очистить поиск'],
  'id ∋ “{=0}”': ['id ∋ “{=0}”', 'id ∋ «{=0}»'],
  'Reset filters': ['Filtrləri sıfırla', 'Сбросить фильтры'],
  'No band selected': ['Diapazon seçilməyib', 'Диапазон не выбран'],
  'Choose at least one band to see flagged customers.': [
    'İşarələnmiş müştəriləri görmək üçün ən azı bir diapazon seçin.',
    'Выберите хотя бы один диапазон, чтобы увидеть отмеченных клиентов.',
  ],
  'Loading the queue': ['Növbə yüklənir', 'Загрузка очереди'],
  'The queue could not be loaded.': [
    'Növbəni yükləmək mümkün olmadı.',
    'Не удалось загрузить очередь.',
  ],
  'Showing {0}–{1} of {2} flagged': [
    '{2} işarələnmiş müştəridən {0}–{1} göstərilir',
    'Показано {0}–{1} из {2} отмеченных',
  ],
  'the {0} band': ['{0} diapazonunda', 'диапазоне «{0}»'],
  'the {0} bands': ['{0} diapazonlarında', 'диапазонах {0}'],
  '{0} and {1}': ['{0} və {1}', '{0} и {1}'],
  'Everyone flagged in {0} is recorded as churned': [
    '{0} işarələnmiş hər kəs ayrılmış kimi qeydə alınıb',
    'Все отмеченные в {0} записаны как ушедшие',
  ],
  'Nobody in the {0} band is flagged': [
    '{0} diapazonunda heç kim işarələnməyib',
    'В диапазоне «{0}» никто не отмечен',
  ],
  'No flagged customer matches': [
    'Uyğun gələn işarələnmiş müştəri yoxdur',
    'Нет подходящих отмеченных клиентов',
  ],
  'The explorer still lists them, with their outcomes.': [
    'Müştərilər bölməsi onları nəticələri ilə birlikdə yenə də göstərir.',
    'Обзор клиентов по-прежнему показывает их вместе с исходами.',
  ],
  'Try another band, partition or ID; the explorer searches the whole book.': [
    'Başqa diapazon, hissə və ya ID yoxlayın; Müştərilər bölməsi bütün bazada axtarır.',
    'Попробуйте другой диапазон, выборку или ID; обзор клиентов ищет по всей базе.',
  ],
  '{0} tops out at a probability of {1}, below the {2} threshold, so these {3} customers never enter the queue.':
    [
      '{0} diapazonu {1} ehtimalında bitir, bu {2} həddindən aşağıdır, ona görə də bu {3} müştəri heç vaxt növbəyə düşmür.',
      'Диапазон «{0}» заканчивается на вероятности {1}, ниже порога {2}, поэтому эти {3} {3|клиент|клиента|клиентов} никогда не попадают в очередь.',
    ],
  'None of the {0} customers in {1} reaches the {2} threshold.': [
    '{1} diapazonundakı {0} müştəridən heç biri {2} həddinə çatmır.',
    'Ни один из {0} {0|клиента|клиентов|клиентов} в диапазоне «{1}» не достигает порога {2}.',
  ],
  'See all {0} flagged in the explorer': [
    'Müştərilər bölməsində bütün {0} işarələnmişə bax',
    'Показать всех {0} отмеченных в обзоре клиентов',
  ],
  'See all {0} flagged, churned included, in the explorer': [
    'Müştərilər bölməsində ayrılanlar daxil bütün {0} işarələnmişə bax',
    'Показать всех {0} отмеченных, включая ушедших, в обзоре клиентов',
  ],
  'Bulk actions': ['Toplu əməliyyatlar', 'Массовые действия'],
  '{0} selected': ['seçilib: {0}', 'выбрано: {0}'],
  '{0} / mo at risk, recorded active': [
    'ayda {0} risk altında, aktiv qeydə alınmışlar',
    '{0} в месяц под риском, по активным',
  ],
  'The most a selection can hold.': ['Seçimin tuta biləcəyi maksimum.', 'Больше выбрать нельзя.'],
  'Export selection': ['Seçimi ixrac et', 'Экспортировать выбранное'],
  Clear: ['Təmizlə', 'Очистить'],
  'Attributions are unavailable right now.': [
    'Töhfələr hazırda əlçatan deyil.',
    'Вклады сейчас недоступны.',
  ],
  'Wider than the screen: scroll sideways for every column, or focus the table and use the arrow keys.':
    [
      'Ekrandan enlidir: bütün sütunlar üçün yana sürüşdürün və ya cədvələ fokuslanıb ox düymələrindən istifadə edin.',
      'Шире экрана: прокрутите в сторону, чтобы увидеть все столбцы, или выберите таблицу и используйте клавиши со стрелками.',
    ],
  'Flagged customers, scrolls sideways': [
    'İşarələnmiş müştərilər, yana sürüşür',
    'Отмеченные клиенты, прокрутка в сторону',
  ],
  'Flagged customers': ['İşarələnmiş müştərilər', 'Отмеченные клиенты'],
  Customer: ['Müştəri', 'Клиент'],
  Tenure: ['Müddət', 'Срок'],
  Monthly: ['Aylıq', 'В месяц'],
  'At risk / mo': ['Risk altında / ay', 'Под риском / мес.'],
  'Strongest attributions': ['Ən güclü töhfələr', 'Самые сильные вклады'],
  Outcome: ['Nəticə', 'Исход'],
  Action: ['Tədbir', 'Действие'],
  'Select all rows on this page': [
    'Bu səhifədəki bütün sətirləri seç',
    'Выбрать все строки на странице',
  ],
  'Select {=0}': ['{=0} seç', 'Выбрать {=0}'],
  '{0} mo': ['{0} ay', '{0} мес.'],
  'Loading attributions': ['Töhfələr yüklənir', 'Загрузка вкладов'],
  'Explain {=0}': ['{=0} izah et', 'Объяснить {=0}'],
  Explain: ['İzah et', 'Объяснить'],

  // --- churn by tenure and segments to watch (shown on churn patterns) ---------------------
  'Churn by tenure': ['Müddətə görə itki', 'Отток по сроку'],
  'Observed churn by months with the company': [
    'Şirkətdə keçirilən aylara görə müşahidə olunan itki',
    'Наблюдаемый отток по месяцам обслуживания',
  ],
  'median {0} mo churned · {1} stayed': [
    'median: ayrılanlar {0} ay · qalanlar {1}',
    'медиана: {0} мес. у ушедших · {1} у оставшихся',
  ],
  '{0} months': ['{0} ay', V25_WORDS ? '{0} {0|месяц|месяца|месяцев}' : '{0} мес.'],
  '{0} ({1} of {2})': ['{0} ({2} nəfərdən {1})', '{0} ({1} из {2})'],
  'Churn by tenure, training partition: {0}.': [
    'Müddətə görə itki, təlim hissəsi: {0}.',
    'Отток по сроку, обучающая выборка: {0}.',
  ],
  'Observed churn by tenure, training partition': [
    'Müddətə görə müşahidə olunan itki, təlim hissəsi',
    'Наблюдаемый отток по сроку, обучающая выборка',
  ],
  'Observed churn': ['Müşahidə olunan itki', 'Наблюдаемый отток'],
  'dashed: {0}, the partition’s rate': [
    'qırıq xətt: {0}, hissənin dərəcəsi',
    'пунктир: {0}, доля по выборке',
  ],
  'avg {0}': ['orta {0}', 'среднее {0}'],
  hidden: ['gizlədilib', 'скрыто'],
  'Segments to watch': ['Diqqət yetirilməli seqmentlər', 'Сегменты под наблюдением'],
  'Highest observed churn, contract by tenure': [
    'Ən yüksək müşahidə olunan itki, müqavilə × müddət',
    'Наибольший наблюдаемый отток, договор × срок',
  ],
  'Loading the segments to watch': [
    'Diqqət yetirilməli seqmentlər yüklənir',
    'Загрузка сегментов под наблюдением',
  ],
  'The segments could not be loaded.': [
    'Seqmentləri yükləmək mümkün olmadı.',
    'Не удалось загрузить сегменты.',
  ],
  'No group in this breakdown has enough customers for a rate to be shown.': [
    'Bu bölgüdə heç bir qrupda dərəcəni göstərmək üçün kifayət qədər müştəri yoxdur.',
    'Ни в одной группе этой разбивки недостаточно клиентов, чтобы показать долю.',
  ],
  'n {0}': ['n {0}', 'n {0}'],
  '{0} avg · n {1}': ['ortanın {0} · n {1}', '{0} к среднему · n {1}'],
  'The highest observed churn among contract and tenure groups on the training partition, {0} or more customers each, in the order the API ranks them. Chosen for being highest, so more likely overstated than understated. An association, not a cause.':
    [
      'Təlim hissəsində müqavilə və müddət qrupları arasında ən yüksək müşahidə olunan itki, hər birində {0} və daha çox müştəri, API-nin sıraladığı ardıcıllıqla. Ən yüksək olduqları üçün seçilib, ona görə də daha çox şişirdilmiş ola bilər, nəinki azaldılmış. Əlaqədir, səbəb deyil.',
      'Наибольший наблюдаемый отток среди групп по договору и сроку на обучающей выборке, в каждой не менее {0} клиентов, в порядке ранжирования API. Выбраны как наибольшие, поэтому скорее завышены, чем занижены. Это связь, а не причина.',
    ],
};

/** The overview's ``t``: its own words, then the feature names, then the shared ones. */
export const t = translator(OVERVIEW, LABELS, SHARED);
