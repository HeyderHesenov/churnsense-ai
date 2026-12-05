/**
 * The simulator's words in Azerbaijani and Russian, keyed by their English
 * source. The design's catalog (scope Simulator) gives the terms: hədd /
 * порог for a cut, işarələnən / отмеченные for flagged customers, ayrılan /
 * ушедшие for churners, xalis fayda / чистая выгода, uğur dərəcəsi / доля
 * успеха, fərziyyə / допущение. Sentences the catalog does not hold are the
 * app's own, translated in those terms; figures are always placeholders.
 */
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';

export const SIMULATOR: Messages = {
  // --- the page ---------------------------------------------------------------
  'Reset to defaults': ['Standart dəyərlərə qaytar', 'Сбросить к значениям по умолчанию'],
  'Where should the cut-off sit?': ['Hədd harada olmalıdır?', 'Где должен быть порог?'],
  'A model that ranks customers well still needs someone to decide where to draw the line. Set what an offer costs and how often you assume it works; the API works out the curve and the recommended cut on the validation partition.':
    [
      'Müştəriləri yaxşı sıralayan model də xəttin harada çəkiləcəyinə kiminsə qərar verməsini tələb edir. Təklifin dəyərini və onun nə qədər tez-tez işlədiyini fərz edin; əyrini və tövsiyə olunan həddi API validasiya hissəsi üzrə hesablayır.',
      'Даже модели, хорошо ранжирующей клиентов, нужен человек, который решит, где провести черту. Задайте стоимость предложения и предполагаемую частоту его успеха; кривую и рекомендуемый порог API рассчитывает на валидационной выборке.',
    ],
  'Simulated, not measured.': ['Simulyasiyadır, ölçülməyib.', 'Смоделировано, не измерено.'],
  'The dataset holds no retention-campaign outcomes, so the success rate is an assumption you supply, not an estimate, and no amount here has been observed. The counts at a cut compare the model’s scores with what validation customers did; the money assumes your inputs.':
    [
      'Məlumat dəstində saxlama kampaniyalarının nəticələri yoxdur, ona görə də uğur dərəcəsi təxmin deyil, sizin verdiyiniz fərziyyədir və buradakı heç bir məbləğ müşahidə olunmayıb. Həddəki saylar modelin ballarını validasiya müştərilərinin faktiki davranışı ilə müqayisə edir; pul göstəriciləri sizin daxil etdiyiniz dəyərlərə əsaslanır.',
      'В наборе данных нет результатов кампаний удержания, поэтому доля успеха — ваше допущение, а не оценка, и ни одна сумма здесь не наблюдалась. Количества при пороге сравнивают оценки модели с тем, что сделали клиенты валидации; денежные суммы исходят из ваших вводных.',
    ],
  'Loading the served assumptions': [
    'Xidmətdəki fərziyyələr yüklənir',
    'Загрузка допущений рабочей модели',
  ],
  'The served model’s assumptions and their bounds could not be loaded, so nothing can be simulated yet.':
    [
      'Xidmətdəki modelin fərziyyələrini və onların hədlərini yükləmək mümkün olmadı, ona görə də hələ heç nə simulyasiya edilə bilməz.',
      'Не удалось загрузить допущения рабочей модели и их границы, поэтому пока ничего нельзя смоделировать.',
    ],
  'The served model does not say which assumptions it accepts, or their defaults, so nothing can be simulated here.':
    [
      'Xidmətdəki model hansı fərziyyələri və hansı standart dəyərləri qəbul etdiyini bildirmir, ona görə də burada heç nə simulyasiya edilə bilməz.',
      'Рабочая модель не сообщает, какие допущения она принимает и каковы их значения по умолчанию, поэтому здесь ничего нельзя смоделировать.',
    ],
  'Simulator sections': ['Simulyator bölmələri', 'Разделы симулятора'],

  // --- the tabs ---------------------------------------------------------------
  Simulate: ['Simulyasiya', 'Симуляция'],
  'Set assumptions, read the result': [
    'Fərziyyələri təyin et, nəticəni oxu',
    'Задайте допущения и прочитайте результат',
  ],
  'Compare scenarios': ['Ssenariləri müqayisə et', 'Сравнить сценарии'],
  'Pin and compare': ['Bərkit və müqayisə et', 'Закрепить и сравнить'],
  '{0} pinned': ['bərkidilib: {0}', 'закреплено: {0}'],
  Method: ['Metod', 'Метод'],
  'Why this cut-off': ['Niyə bu hədd', 'Почему этот порог'],

  // --- the fields ---------------------------------------------------------------
  'Cost of one offer': ['Bir təklifin dəyəri', 'Стоимость одного предложения'],
  'Offer success rate': ['Təklifin uğur dərəcəsi', 'Доля успешных предложений'],
  'Revenue horizon': ['Gəlir üfüqü', 'Горизонт выручки'],
  'Gross margin': ['Ümumi marja', 'Валовая маржа'],
  // In a sentence; the translations lead with the field's name ("…: enter a value").
  'the cost of one offer': ['bir təklifin dəyəri', 'стоимость одного предложения'],
  'the success rate': ['uğur dərəcəsi', 'доля успеха'],
  'the horizon': ['üfüq', 'горизонт'],
  'the gross margin': ['ümumi marja', 'валовая маржа'],
  '{0} to {1} months': ['{0} – {1} ay', 'от {0} до {1} {1|месяца|месяцев|месяцев}'],
  '{0} to {1}': ['{0} – {1}', 'от {0} до {1}'],
  '{0} · default {1}': ['{0} · standart {1}', '{0} · по умолчанию {1}'],
  'Enter {0}.': ['{0}: dəyər daxil edin.', '{0}: введите значение.'],
  '{0} is written in at most {1} characters.': [
    '{0}: ən çoxu {1} simvolla yazılır.',
    '{0}: не более {1} {1|символа|символов|символов}.',
  ],
  '{0} is a number, written in digits with a point or a comma for any decimals.': [
    '{0}: rəqəmlərlə yazılan ədəddir; onluq hissə üçün nöqtə və ya vergül işlədin.',
    '{0}: число, записанное цифрами; дробную часть отделяйте точкой или запятой.',
  ],
  '{0} is a whole number of months.': ['{0}: tam ay sayıdır.', '{0}: целое число месяцев.'],
  '{0} is in whole percents.': ['{0}: tam faizlə verilir.', '{0}: в целых процентах.'],
  '{0} is a whole amount.': ['{0}: tam məbləğdir.', '{0}: целая сумма.'],
  '{0} has at most {1} decimal places.': [
    '{0}: vergüldən sonra ən çoxu {1} rəqəm.',
    '{0}: не более {1} {1|знака|знаков|знаков} после запятой.',
  ],
  '{0} is {1}.': ['{0}: {1}.', '{0}: {1}.'],
  months: ['ay', 'мес.'],

  // --- the controls -------------------------------------------------------------
  'Scenario controls': ['Ssenari parametrləri', 'Параметры сценария'],
  'You set the assumptions; none is measured. The defaults are the served configuration’s.': [
    'Fərziyyələri siz təyin edirsiniz; heç biri ölçülməyib. Standart dəyərlər xidmətdəki konfiqurasiyadan götürülür.',
    'Допущения задаёте вы; ни одно не измерено. Значения по умолчанию взяты из рабочей конфигурации.',
  ],
  ASSUMED: ['FƏRZİYYƏ', 'ДОПУЩЕНИЕ'],
  'Advanced controls': ['Əlavə parametrlər', 'Дополнительные параметры'],
  'needs correcting': ['düzəliş tələb edir', 'нужно исправить'],
  CHANGED: ['DƏYİŞİB', 'ИЗМЕНЕНО'],
  'not set': ['təyin edilməyib', 'не задано'],
  '{0} {1}': ['{0}: {1}', '{0}: {1}'],
  'Cannot be measured here: no campaign outcomes are recorded.': [
    'Burada ölçülə bilməz: kampaniya nəticələri qeydə alınmayıb.',
    'Здесь не измерить: результаты кампаний не записаны.',
  ],
  'Decision threshold': ['Qərar həddi', 'Порог решения'],
  'Customers scored at or above the cut get an offer. Only the cuts the API sent can be chosen; the labelled tick is the served cut.':
    [
      'Balı həddə bərabər və ya ondan yuxarı olan müştərilər təklif alır. Yalnız API-nin göndərdiyi hədlər seçilə bilər; işarəli bölgü xidmətdəki həddir.',
      'Предложение получают клиенты с оценкой на пороге и выше. Выбрать можно только пороги, присланные API; подписанная отметка — рабочий порог.',
    ],
  'Loading the cuts.': ['Hədlər yüklənir.', 'Загрузка порогов.'],
  'At {0}: {1} flagged · precision {2} · recall {3} · F1 {4}.': [
    '{0} həddində: işarələnib {1} · dəqiqlik {2} · tamlıq {3} · F1 {4}.',
    'При {0}: отмечено {1} · точность {2} · полнота {3} · F1 {4}.',
  ],
  'Following the recommendation': ['Tövsiyəyə uyğun', 'Следует рекомендации'],
  'Set by hand': ['Əl ilə təyin olunub', 'Задан вручную'],
  'Use recommended': ['Tövsiyə olunanı istifadə et', 'Использовать рекомендуемый'],
  'No cut can be chosen while the sweep is withheld.': [
    'Hədd təhlili gizlədildiyi müddətdə heç bir hədd seçilə bilməz.',
    'Пока перебор порогов скрыт, порог выбрать нельзя.',
  ],
  'No cut can be chosen: the sweep for these assumptions failed.': [
    'Heç bir hədd seçilə bilməz: bu fərziyyələr üçün hədd təhlili alınmadı.',
    'Порог выбрать нельзя: перебор для этих допущений не удался.',
  ],
  'No cut can be chosen until every assumption can be sent.': [
    'Bütün fərziyyələr göndərilə bilənə qədər heç bir hədd seçilə bilməz.',
    'Порог нельзя выбрать, пока все допущения не могут быть отправлены.',
  ],
  'No cut can be chosen: the sweep has no point at its own recommendation.': [
    'Heç bir hədd seçilə bilməz: hədd təhlilində öz tövsiyəsinə uyğun nöqtə yoxdur.',
    'Порог выбрать нельзя: в переборе нет точки при его собственной рекомендации.',
  ],
  'The cuts arrive with the sweep.': [
    'Hədlər hədd təhlili ilə birlikdə gəlir.',
    'Пороги приходят вместе с перебором.',
  ],

  // --- the formula ----------------------------------------------------------------
  'How the API works the money out': [
    'API pul göstəricilərini necə hesablayır',
    'Как API рассчитывает денежные суммы',
  ],
  value: ['dəyər', 'ценность'],
  retained: ['saxlanılan', 'сохранённое'],
  cost: ['xərc', 'затраты'],
  net: ['xalis', 'чистая'],
  '= monthly charges × horizon × margin': [
    '= aylıq ödənişlər × üfüq × marja',
    '= ежемесячные платежи × горизонт × маржа',
  ],
  '= Σ flagged churners × value × success': [
    '= Σ işarələnmiş ayrılanlar × dəyər × uğur',
    '= Σ отмеченные ушедшие × ценность × успех',
  ],
  '= flagged × offer': ['= işarələnənlər × təklif', '= отмеченные × предложение'],
  '= retained − cost': ['= saxlanılan − xərc', '= сохранённое − затраты'],

  // --- what the figures are for ----------------------------------------------------
  'For {0}': ['Fərziyyələr: {0}', 'Для: {0}'],
  'Not the assumptions set.': ['Təyin olunmuş fərziyyələr deyil.', 'Не заданные допущения.'],
  '{0} · {1} · {2} mo · {3}': ['{0} · {1} · {2} ay · {3}', '{0} · {1} · {2} мес. · {3}'],
  'Figures for a {0} offer, {1} success, a {2}-month horizon and {3} margin, on {4} validation customers ({5} churned).':
    [
      'Göstəricilər {0} dəyərində təklif, {1} uğur, {2} aylıq üfüq və {3} marja üçün, {4} validasiya müştərisi üzrədir ({5} ayrılıb).',
      'Показатели для предложения стоимостью {0}, успеха {1}, горизонта {2} мес. и маржи {3}, по {4} {4|клиенту|клиентам|клиентам} валидации ({5} {5|ушёл|ушли|ушли}).',
    ],
  'Updating. Until the new figures arrive, those below are for the assumptions they name.': [
    'Yenilənir. Yeni göstəricilər gələnə qədər aşağıdakılar adı çəkilən fərziyyələrə aiddir.',
    'Обновление. Пока не придут новые показатели, приведённые ниже относятся к указанным в них допущениям.',
  ],
  'Not sent: correct the marked field. The figures below are for the assumptions they name.': [
    'Göndərilmədi: işarələnmiş sahəni düzəldin. Aşağıdakı göstəricilər adı çəkilən fərziyyələrə aiddir.',
    'Не отправлено: исправьте отмеченное поле. Показатели ниже относятся к указанным в них допущениям.',
  ],
  'Not sent: correct the marked field.': [
    'Göndərilmədi: işarələnmiş sahəni düzəldin.',
    'Не отправлено: исправьте отмеченное поле.',
  ],
  'The server answered for other assumptions than those set: the figures below are for the ones they name.':
    [
      'Server təyin olunmuşlardan fərqli fərziyyələr üçün cavab verdi: aşağıdakı göstəricilər adı çəkilən fərziyyələrə aiddir.',
      'Сервер ответил для других допущений, чем заданные: показатели ниже относятся к указанным в них.',
    ],

  // --- the results --------------------------------------------------------------
  'Results & impact': ['Nəticələr və təsir', 'Результаты и эффект'],
  'At {0}': ['{0} həddində', 'При {0}'],
  'At the cut': ['Həddə', 'При пороге'],
  'Loading the sweep': ['Hədd təhlili yüklənir', 'Загрузка перебора порогов'],
  'The sweep the API sent has no point at its own recommended cut, so no cut can be shown.': [
    'API-nin göndərdiyi hədd təhlilində öz tövsiyə olunan həddinə uyğun nöqtə yoxdur, ona görə də heç bir hədd göstərilə bilməz.',
    'В присланном API переборе нет точки при его собственном рекомендуемом пороге, поэтому порог показать нельзя.',
  ],
  'The simulator works on the observed outcomes of validation customers, and validation outcomes are withheld while the partitions cannot be verified against the served model.':
    [
      'Simulyator validasiya müştərilərinin müşahidə olunan nəticələri ilə işləyir; hissələr xidmətdəki modellə yoxlanıla bilmədiyi müddətdə validasiya nəticələri gizlədilir.',
      'Симулятор работает с наблюдаемыми исходами клиентов валидации, а исходы валидации скрыты, пока выборки нельзя сверить с рабочей моделью.',
    ],
  'Simulated money': ['Simulyasiya olunmuş pul', 'Смоделированные суммы'],
  'Your assumptions applied to the measured counts.': [
    'Fərziyyələriniz ölçülmüş saylara tətbiq olunub.',
    'Ваши допущения, применённые к измеренным количествам.',
  ],
  'Net benefit': ['Xalis fayda', 'Чистая выгода'],
  'net gain': ['xalis qazanc', 'чистый выигрыш'],
  'net loss': ['xalis zərər', 'чистый убыток'],
  'break-even': ['zərərsizlik', 'безубыточность'],
  'Retained value': ['Saxlanılan dəyər', 'Сохранённая ценность'],
  'Campaign cost': ['Kampaniya xərci', 'Затраты на кампанию'],
  'Measured on validation': ['Validasiyada ölçülüb', 'Измерено на валидации'],
  VALIDATION: ['VALİDASİYA', 'ВАЛИДАЦИЯ'],
  'The model’s flags at this cut against what these customers did.': [
    'Modelin bu həddəki işarələri bu müştərilərin faktiki davranışı ilə müqayisədə.',
    'Отметки модели при этом пороге в сравнении с тем, что сделали эти клиенты.',
  ],
  Flagged: ['İşarələnib', 'Отмечено'],
  ' of {0}': [' / {0}', ' из {0}'],
  'Churners flagged': ['İşarələnən ayrılanlar', 'Отмеченные ушедшие'],
  'Churners missed': ['Buraxılan ayrılanlar', 'Пропущенные ушедшие'],
  'Flagged customers who stayed': [
    'Qalan işarələnmiş müştərilər',
    'Отмеченные клиенты, которые остались',
  ],
  Precision: ['Dəqiqlik', 'Точность'],
  Recall: ['Tamlıq', 'Полнота'],
  'Recommended under these assumptions: {0} · {1}': [
    'Bu fərziyyələr altında tövsiyə olunan: {0} · {1}',
    'Рекомендуемый при этих допущениях: {0} · {1}',
  ],
  'The API refused these assumptions.': [
    'API bu fərziyyələri rədd etdi.',
    'API отклонил эти допущения.',
  ],
  'The API refused these assumptions:': [
    'API bu fərziyyələri rədd etdi (serverin mətni, ingiliscə):',
    'API отклонил эти допущения (текст сервера, на английском):',
  ],
  'The sweep for these assumptions could not be loaded.': [
    'Bu fərziyyələr üçün hədd təhlilini yükləmək mümkün olmadı.',
    'Не удалось загрузить перебор порогов для этих допущений.',
  ],

  // --- the pins -----------------------------------------------------------------
  'Pin scenario': ['Ssenarini bərkit', 'Закрепить сценарий'],
  '({0}/{1})': ['({0}/{1})', '({0}/{1})'],
  '{0} of {1} pinned': ['{1} ssenaridən {0} bərkidilib', 'закреплено {0} из {1}'],
  'These figures are pinned.': ['Bu göstəricilər bərkidilib.', 'Эти показатели закреплены.'],
  'Four scenarios are pinned: remove one to pin another.': [
    'Dörd ssenari bərkidilib: başqasını bərkitmək üçün birini silin.',
    'Закреплено четыре сценария: удалите один, чтобы закрепить другой.',
  ],
  'Only figures for the assumptions set can be pinned.': [
    'Yalnız təyin olunmuş fərziyyələrə aid göstəricilər bərkidilə bilər.',
    'Закрепить можно только показатели для заданных допущений.',
  ],
  'Pin up to four sets of assumptions and compare them against what is on screen now.': [
    'Dörd fərziyyə dəstinə qədər bərkidin və onları hazırda ekranda olanla müqayisə edin.',
    'Закрепите до четырёх наборов допущений и сравните их с тем, что сейчас на экране.',
  ],
  'Nothing pinned yet. Pin this scenario, change an assumption and pin again to compare them side by side.':
    [
      'Hələ heç nə bərkidilməyib. Bu ssenarini bərkidin, bir fərziyyəni dəyişin və yenidən bərkidin ki, onları yan-yana müqayisə edəsiniz.',
      'Пока ничего не закреплено. Закрепите этот сценарий, измените допущение и закрепите снова, чтобы сравнить их рядом.',
    ],
  'Pinned scenarios': ['Bərkidilmiş ssenarilər', 'Закреплённые сценарии'],
  Assumptions: ['Fərziyyələr', 'Допущения'],
  Cut: ['Hədd', 'Порог'],
  Net: ['Xalis', 'Чистая'],
  Actions: ['Əməliyyatlar', 'Действия'],
  NOW: ['İNDİ', 'СЕЙЧАС'],
  REC: ['TÖVS.', 'РЕК.'],
  '{0} at {1}': ['{0}, {1} həddində', '{0} при {1}'],
  'Apply {0}': ['Tətbiq et: {0}', 'Применить: {0}'],
  'Remove {0}': ['Sil: {0}', 'Удалить: {0}'],
  Apply: ['Tətbiq et', 'Применить'],
  Remove: ['Sil', 'Удалить'],

  // --- the overview ---------------------------------------------------------------
  'Scenario overview': ['Ssenari icmalı', 'Обзор сценария'],
  'What is set away from the served configuration.': [
    'Xidmətdəki konfiqurasiyadan fərqli təyin olunanlar.',
    'Что задано иначе, чем в рабочей конфигурации.',
  ],
  'Every assumption is at the served default.': [
    'Bütün fərziyyələr xidmətdəki standart dəyərdədir.',
    'Все допущения — на значениях по умолчанию рабочей конфигурации.',
  ],
  'Changed from the served defaults': [
    'Xidmətdəki standart dəyərlərdən dəyişdirilib',
    'Изменено относительно значений по умолчанию',
  ],
  '{0} {1} (default {2})': ['{0}: {1} (standart {2})', '{0}: {1} (по умолчанию {2})'],
  'cannot be sent': ['göndərilə bilməz', 'нельзя отправить'],
  'Decision threshold {0}, set by hand': [
    'Qərar həddi {0}, əl ilə təyin olunub',
    'Порог решения {0}, задан вручную',
  ],
  'Decision threshold {0}, set by hand (recommended {1})': [
    'Qərar həddi {0}, əl ilə təyin olunub (tövsiyə olunan {1})',
    'Порог решения {0}, задан вручную (рекомендуемый {1})',
  ],

  // --- the charts ---------------------------------------------------------------
  'Net benefit across every cut': [
    'Bütün hədlər üzrə xalis fayda',
    'Чистая выгода по всем порогам',
  ],
  'Where the campaign pays, and how flat the top is.': [
    'Kampaniya harada özünü ödəyir və zirvə nə qədər yastıdır.',
    'Где кампания окупается и насколько плоская вершина.',
  ],
  'Simulated net benefit at {0} cuts from 0 to 1 on validation customers. Recommended {1}, peak {2}, selected {3}.':
    [
      'Validasiya müştəriləri üzrə 0-dan 1-ə qədər {0} həddə simulyasiya olunmuş xalis fayda. Tövsiyə olunan {1}, pik {2}, seçilmiş {3}.',
      'Смоделированная чистая выгода на {0} {0|пороге|порогах|порогах} от 0 до 1 по клиентам валидации. Рекомендуемый {1}, пик {2}, выбранный {3}.',
    ],
  'Simulated net benefit by cut': [
    'Hədlər üzrə simulyasiya olunmuş xalis fayda',
    'Смоделированная чистая выгода по порогам',
  ],
  Marked: ['İşarə', 'Отметка'],
  recommended: ['tövsiyə olunan', 'рекомендуемый'],
  peak: ['pik', 'пик'],
  selected: ['seçilib', 'выбран'],
  'flagged {0} · P {1}': ['işarələnib {0} · P {1}', 'отмечено {0} · P {1}'],
  'churners flagged {0} · R {1}': [
    'işarələnən ayrılanlar {0} · R {1}',
    'отмечено ушедших {0} · R {1}',
  ],
  'simulated net benefit': ['simulyasiya olunmuş xalis fayda', 'смоделированная чистая выгода'],
  'nets within one offer of the peak ({0} to {1})': [
    'pikdən bir təklif dəyəri daxilində olan xalis göstəricilər ({0} – {1})',
    'чистая выгода в пределах одного предложения от пика (от {0} до {1})',
  ],
  'selected cut': ['seçilmiş hədd', 'выбранный порог'],
  'served model’s cut {0}': ['xidmətdəki modelin həddi {0}', 'порог рабочей модели {0}'],
  'What the cut buys': ['Hədd nə qazandırır', 'Что даёт порог'],
  'Precision and recall at each cut, measured on validation customers; selected {0}.': [
    'Validasiya müştəriləri üzrə ölçülmüş hər həddə dəqiqlik və tamlıq; seçilmiş {0}.',
    'Точность и полнота при каждом пороге, измеренные на клиентах валидации; выбран {0}.',
  ],
  'Precision and recall at each cut, measured on validation customers.': [
    'Validasiya müştəriləri üzrə ölçülmüş hər həddə dəqiqlik və tamlıq.',
    'Точность и полнота при каждом пороге, измеренные на клиентах валидации.',
  ],
  'Precision and recall by cut': [
    'Hədlər üzrə dəqiqlik və tamlıq',
    'Точность и полнота по порогам',
  ],
  'precision (none where nothing is flagged)': [
    'dəqiqlik (heç kim işarələnmədikdə yoxdur)',
    'точность (нет там, где никто не отмечен)',
  ],
  recall: ['tamlıq', 'полнота'],

  // --- compare --------------------------------------------------------------------
  Served: ['Xidmətdəki', 'Рабочий'],
  Recommended: ['Tövsiyə olunan', 'Рекомендуемый'],
  Selected: ['Seçilmiş', 'Выбранный'],
  'Served, recommended and selected': [
    'Xidmətdəki, tövsiyə olunan və seçilmiş',
    'Рабочий, рекомендуемый и выбранный',
  ],
  'Three cuts of the same response, read side by side: each figure is the API’s own at its cut, and nothing is subtracted from anything.':
    [
      'Eyni cavabın üç həddi yan-yana: hər göstərici API-nin öz həddindəki dəyəridir və heç nə heç nədən çıxılmır.',
      'Три порога одного ответа рядом: каждый показатель — собственное значение API при своём пороге, и ничто ни из чего не вычитается.',
    ],
  'Three cuts table': ['Üç hədd cədvəli', 'Таблица трёх порогов'],
  'The response at three cuts': ['Üç həddə cavab', 'Ответ при трёх порогах'],
  'not one of the cuts the API sent': [
    'API-nin göndərdiyi hədlərdən deyil',
    'нет среди порогов, присланных API',
  ],
  'Counts, precision, recall and F1 are measured on {0} validation customers; the money is simulated from the assumptions as named.':
    [
      'Saylar, dəqiqlik, tamlıq və F1 {0} validasiya müştərisi üzrə ölçülüb; pul göstəriciləri adı çəkilən fərziyyələrlə simulyasiya olunub.',
      'Количества, точность, полнота и F1 измерены на {0} {0|клиенте|клиентах|клиентах} валидации; суммы смоделированы по указанным допущениям.',
    ],

  // --- method -----------------------------------------------------------------------
  'How the net benefit is built': ['Xalis fayda necə qurulur', 'Как складывается чистая выгода'],
  'The API works every amount out from the counts at a cut and the assumptions as named; the page writes them and works none out.':
    [
      'API hər məbləği həddəki saylardan və adı çəkilən fərziyyələrdən hesablayır; səhifə onları yalnız göstərir, heç birini hesablamır.',
      'API рассчитывает каждую сумму по количествам при пороге и указанным допущениям; страница только показывает их и ничего не вычисляет.',
    ],
  'The served cut-off': ['Xidmətdəki hədd', 'Рабочий порог'],
  'What the API accepts': ['API nəyi qəbul edir', 'Что принимает API'],
  'The bounds and defaults the served configuration names; a value outside them is refused before it is sent.':
    [
      'Xidmətdəki konfiqurasiyanın göstərdiyi hədlər və standart dəyərlər; onlardan kənar dəyər göndərilməzdən əvvəl rədd edilir.',
      'Границы и значения по умолчанию из рабочей конфигурации; значение вне их отклоняется ещё до отправки.',
    ],
  'Bounds table': ['Hədlər cədvəli', 'Таблица границ'],
  'Assumption bounds and defaults': [
    'Fərziyyələrin hədləri və standart dəyərləri',
    'Границы и значения допущений по умолчанию',
  ],
  Assumption: ['Fərziyyə', 'Допущение'],
  Accepted: ['Qəbul edilir', 'Допустимо'],
  Default: ['Standart', 'По умолчанию'],
  'What the simulation leaves out': ['Simulyasiya nəyi nəzərə almır', 'Что симуляция не учитывает'],
  'At {0}, the cut on screen.': ['Ekrandakı hədd: {0}.', 'При пороге на экране: {0}.'],
  'One success rate for everyone.': ['Hamı üçün bir uğur dərəcəsi.', 'Одна доля успеха для всех.'],
  'The model ranks who is likely to leave, not who an offer would persuade. A customer certain to leave may be the hardest to keep.':
    [
      'Model kimin ayrıla biləcəyini sıralayır, təklifin kimi inandıracağını yox. Mütləq ayrılacaq müştərini saxlamaq ən çətin ola bilər.',
      'Модель ранжирует тех, кто вероятно уйдёт, а не тех, кого убедит предложение. Клиента, который точно уйдёт, может быть труднее всего удержать.',
    ],
  'Offers to stayers are pure cost.': [
    'Qalanlara təkliflər sırf xərcdir.',
    'Предложения оставшимся — чистые затраты.',
  ],
  'Nobody is flagged at this cut, so no offer is sent.': [
    'Bu həddə heç kim işarələnmir, ona görə də heç bir təklif göndərilmir.',
    'При этом пороге никто не отмечен, поэтому предложения не отправляются.',
  ],
  '{0} of the {1} offers go to customers who would have stayed anyway; they pay the full offer price and add nothing.':
    [
      '{1} təklifdən {0} təklif onsuz da qalacaq müştərilərə gedir: hər biri tam qiymətə başa gəlir və heç nə qazandırmır.',
      '{0} из {1} {1|предложения|предложений|предложений} достаются клиентам, которые остались бы и так: каждое стоит полную цену и ничего не добавляет.',
    ],
  'A kept customer stays the whole horizon.': [
    'Saxlanılan müştəri bütün üfüq boyu qalır.',
    'Удержанный клиент остаётся на весь горизонт.',
  ],
  'No discounting, no price change and no second churn inside {0}.': [
    '{0} ərzində diskontlaşdırma, qiymət dəyişikliyi və təkrar itki yoxdur.',
    'Без дисконтирования, изменения цены и повторного оттока за горизонт: {0}.',
  ],
  'Counts come from the validation partition.': [
    'Saylar validasiya hissəsindən götürülüb.',
    'Количества взяты из валидационной выборки.',
  ],
  '{0} customers the model did not train on, not the whole book.': [
    'Modelin öyrənmədiyi {0} müştəri, bütün baza deyil.',
    '{0} {0|клиент|клиента|клиентов}, на которых модель не обучалась, а не вся база.',
  ],

  // --- reading the recommendation ---------------------------------------------------
  'Why not simply take the peak?': [
    'Niyə sadəcə pik nöqtəni götürməyək?',
    'Почему не взять просто пик?',
  ],
  'No cut pays under these assumptions: the best simulated net is {0}, at {1}. The recommendation, {2}, flags no one.':
    [
      'Bu fərziyyələr altında heç bir hədd özünü ödəmir: ən yaxşı simulyasiya olunmuş xalis nəticə {0}, {1} həddindədir. Tövsiyə olunan {2} həddi heç kimi işarələmir.',
      'При этих допущениях ни один порог не окупается: лучшая смоделированная чистая выгода — {0} при {1}. Рекомендуемый порог {2} никого не отмечает.',
    ],
  'No cut pays under these assumptions: the best simulated net is {0}, at {1}. The recommendation, {2}, flags {3} {3|customer|customers}.':
    [
      'Bu fərziyyələr altında heç bir hədd özünü ödəmir: ən yaxşı simulyasiya olunmuş xalis nəticə {0}, {1} həddindədir. Tövsiyə olunan {2} həddi {3} müştərini işarələyir.',
      'При этих допущениях ни один порог не окупается: лучшая смоделированная чистая выгода — {0} при {1}. Рекомендуемый порог {2} отмечает {3} {3|клиента|клиентов|клиентов}.',
    ],
  'With an offer that costs nothing there is no tolerance, and the recommendation is the peak: {0}, at {1}.':
    [
      'Pulsuz təklifdə dözümlülük payı yoxdur və tövsiyə pik nöqtədir: {0}, {1} nəticə ilə.',
      'При бесплатном предложении допуска нет, и рекомендация совпадает с пиком: {0}, с результатом {1}.',
    ],
  'With an offer that costs nothing there is no tolerance: the recommendation, {0} ({1}), is the highest cut whose net equals the peak’s ({2}, {3}).':
    [
      'Pulsuz təklifdə dözümlülük payı yoxdur: tövsiyə olunan {0} ({1}) xalis nəticəsi pikinkinə ({2}, {3}) bərabər olan ən yüksək həddir.',
      'При бесплатном предложении допуска нет: рекомендация {0} ({1}) — самый высокий порог, чья чистая выгода равна пиковой ({2}, {3}).',
    ],
  'The recommendation is the peak: {0}, at {1}. No higher cut comes within one offer ({2}) of it.':
    [
      'Tövsiyə pik nöqtədir: {0}, {1} nəticə ilə. Heç bir daha yüksək hədd ona bir təklif dəyəri ({2}) qədər yaxınlaşmır.',
      'Рекомендация совпадает с пиком: {0}, с результатом {1}. Ни один более высокий порог не подходит к нему ближе, чем на одно предложение ({2}).',
    ],
  'The peak sits at {0} ({1}). The recommendation, {2} ({3}), is the highest cut whose net is within one offer ({4}) of it: on a figure built from an assumed success rate, cuts that close are treated as indistinguishable, and the tie goes to the higher cut, which makes fewer offers.':
    [
      'Pik nöqtə {0} həddindədir ({1}). Tövsiyə olunan {2} ({3}) xalis nəticəsi pikdən bir təklif dəyəri ({4}) daxilində olan ən yüksək həddir: fərz edilən uğur dərəcəsinə əsaslanan göstəricidə bu qədər yaxın hədlər fərqsiz sayılır və bərabərlik daha az təklif göndərən yüksək həddin xeyrinə həll olunur.',
      'Пик находится на {0} ({1}). Рекомендация {2} ({3}) — самый высокий порог, чья чистая выгода отстоит от пика не более чем на одно предложение ({4}): для показателя, построенного на предполагаемой доле успеха, столь близкие пороги считаются неразличимыми, и ничья решается в пользу более высокого порога, при котором предложений меньше.',
    ],
  'If the success rate were…': ['Uğur dərəcəsi belə olsaydı…', 'Если бы доля успеха была…'],
  'The API’s recommended cut at each rate, the other assumptions as named.': [
    'Hər dərəcədə API-nin tövsiyə etdiyi hədd; digər fərziyyələr adı çəkildiyi kimidir.',
    'Рекомендуемый API порог при каждой доле; остальные допущения — как указано.',
  ],
  YOURS: ['SİZİN', 'ВАШ'],
  'cut {0}': ['hədd {0}', 'порог {0}'],
  'Apply {0} success': ['{0} uğur dərəcəsini tətbiq et', 'Применить долю успеха {0}'],
  'The rate tagged YOURS is the one set.': [
    'SİZİN işarəli dərəcə hazırda təyin olunmuş dərəcədir.',
    'Доля с отметкой ВАШ — заданная сейчас.',
  ],
  'A rate can be applied once the figures are for the assumptions set.': [
    'Göstəricilər təyin olunmuş fərziyyələrə aid olduqda dərəcə tətbiq oluna bilər.',
    'Долю можно применить, когда показатели относятся к заданным допущениям.',
  ],
  'A rate outside the served bounds cannot be applied.': [
    'Xidmətdəki hədlərdən kənar dərəcə tətbiq oluna bilməz.',
    'Долю вне границ рабочей конфигурации применить нельзя.',
  ],
  'Across these rates the recommended cut stays at {0}.': [
    'Bu dərəcələrdə tövsiyə olunan hədd {0} olaraq qalır.',
    'При этих долях рекомендуемый порог остаётся {0}.',
  ],
  'Across these rates the recommended cut moves between {0} and {1}.': [
    'Bu dərəcələrdə tövsiyə olunan hədd {0} ilə {1} arasında dəyişir.',
    'При этих долях рекомендуемый порог меняется в пределах от {0} до {1}.',
  ],
  'Across these rates the recommended cut moves from {0} at {1} to {2} at {3}: where to cut is a business decision as much as a model’s.':
    [
      'Bu dərəcələrdə tövsiyə olunan hədd dəyişir: {1} uğurda {0}, {3} uğurda {2}. Həddin harada olması modelin olduğu qədər də biznes qərarıdır.',
      'При этих долях рекомендуемый порог смещается с {0} при {1} до {2} при {3}: где провести порог — решение бизнеса не меньше, чем модели.',
    ],
};

/**
 * Fixed sentences the sweep endpoint sends (``evaluation/threshold.py``
 * ``DISCLAIMER``): shown translated when the API sent exactly this English.
 */
export const SIMULATOR_SERVER: Messages = {
  'SIMULATED under stated assumptions - not a measured business result. The dataset contains no retention-campaign outcomes, so the offer success rate is an assumption, not an estimate.':
    [
      'Göstərilən fərziyyələr altında SİMULYASİYADIR — ölçülmüş biznes nəticəsi deyil. Məlumat dəstində saxlama kampaniyalarının nəticələri yoxdur, ona görə də təklifin uğur dərəcəsi təxmin deyil, fərziyyədir.',
      'СМОДЕЛИРОВАНО при указанных допущениях — это не измеренный бизнес-результат. В наборе данных нет результатов кампаний удержания, поэтому доля успеха предложения — допущение, а не оценка.',
    ],
};

/** The simulator's ``t``: its own words first, then the shared ones. */
export const t = translator(SIMULATOR, SHARED);
