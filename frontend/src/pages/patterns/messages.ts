/**
 * The churn patterns page's words in Azerbaijani and Russian, keyed by their
 * English source. Catalog wording where the design has it (scope
 * ``Patterns``), re-templated where it baked a figure in; the rest in the
 * catalog's terms. Figures are never part of a translation.
 */
import { V25_WORDS } from '../../app/words';
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const PATTERNS: Messages = {
  // --- the page ---------------------------------------------------------------
  'Where did churn concentrate, and in which combinations?': [
    'İtki harada və hansı birləşmələrdə cəmləşib?',
    'Где сосредоточился отток и в каких сочетаниях?',
  ],
  'Observed churn in the training partition, by one attribute or two crossed.': [
    'Təlim hissəsində müşahidə olunan itki, bir atribut və ya çarpazlaşdırılmış iki atribut üzrə.',
    'Наблюдаемый отток на обучающей выборке по одному атрибуту или по двум в пересечении.',
  ],
  'Validation and test outcomes are not read here. No model output appears on this page.': [
    'Validasiya və test nəticələri burada oxunmur. Bu səhifədə heç bir model nəticəsi göstərilmir.',
    'Исходы валидации и теста здесь не читаются. Результатов модели на этой странице нет.',
  ],
  "A group of fewer than {0} customers shows its size only on this page, and so does any group whose churn would let a smaller group's be worked out from this table.":
    [
      '{0}-dən az müştərisi olan qrup bu səhifədə yalnız ölçüsünü göstərir; itkisi bu cədvəldən daha kiçik qrupun itkisini hesablamağa imkan verən hər qrup da belədir.',
      'Группа меньше чем из {0} клиентов показывает на этой странице только свой размер; так же и любая группа, по оттоку которой из этой таблицы можно было бы вычислить отток меньшей группы.',
    ],
  'This is a display rule, not privacy protection.': [
    'Bu, göstərmə qaydasıdır, məxfilik qorunması deyil.',
    'Это правило отображения, а не защита конфиденциальности.',
  ],
  'This is a display rule, not privacy protection: the Customer explorer lists training customers with their outcomes.':
    [
      'Bu, göstərmə qaydasıdır, məxfilik qorunması deyil: Müştərilər bölməsi təlim müştərilərini nəticələri ilə birlikdə göstərir.',
      'Это правило отображения, а не защита конфиденциальности: обзор клиентов показывает клиентов обучающей выборки вместе с исходами.',
    ],
  'Training partition': ['Təlim hissəsi', 'Обучающая выборка'],
  '{0} of {1} customers': ['{1} müştəridən {0}', '{0} из {1} {1|клиента|клиентов|клиентов}'],
  '{0} churned': ['{0} ayrılıb', 'ушли {0}'],
  '{0} observed churn': ['müşahidə olunan itki {0}', 'наблюдаемый отток {0}'],
  'TRAIN PARTITION · {0}': ['TƏLİM HİSSƏSİ · {0}', 'ОБУЧАЮЩАЯ ВЫБОРКА · {0}'],
  'TRAIN PARTITION · {0} · CHURN {1}': [
    'TƏLİM HİSSƏSİ · {0} · İTKİ {1}',
    'ОБУЧАЮЩАЯ ВЫБОРКА · {0} · ОТТОК {1}',
  ],
  'The breakdown could not be loaded.': [
    'Bölgünü yükləmək mümkün olmadı.',
    'Не удалось загрузить разбивку.',
  ],
  'Loading the breakdown': ['Bölgü yüklənir', 'Загрузка разбивки'],
  'Observed outcomes are withheld': [
    'Müşahidə olunan nəticələr gizlədilib',
    'Наблюдаемые исходы скрыты',
  ],
  'The server could not verify which customers form the training partition, so it shows no figure that rests on their outcomes.':
    [
      'Server təlim hissəsini hansı müştərilərin təşkil etdiyini təsdiqləyə bilmədi, ona görə də onların nəticələrinə əsaslanan heç bir göstərici göstərmir.',
      'Сервер не смог проверить, какие клиенты составляют обучающую выборку, поэтому не показывает ни одного показателя, основанного на их исходах.',
    ],
  'Associations in one historical snapshot, and confounded with each other: contract, payment method and tenure move together. Nothing here identifies a cause or says an offer would work.':
    [
      'Bir tarixi vəziyyət üzrə əlaqələrdir və bir-biri ilə qarışıqdır: müqavilə, ödəniş üsulu və müddət birlikdə dəyişir. Buradakı heç nə səbəbi göstərmir və təklifin işləyəcəyini demir.',
      'Связи в одном историческом срезе, переплетённые друг с другом: договор, способ оплаты и срок меняются вместе. Ничто здесь не указывает на причину и не говорит, что предложение сработает.',
    ],

  // --- the controls --------------------------------------------------------------
  'Breakdown controls': ['Bölgü ayarları', 'Настройки разбивки'],
  Rows: ['Sətirlər', 'Строки'],
  Columns: ['Sütunlar', 'Столбцы'],
  'None (one attribute)': ['Yoxdur (bir atribut)', 'Нет (один атрибут)'],
  'Swap rows and columns': [
    'Sətir və sütunların yerini dəyiş',
    'Поменять строки и столбцы местами',
  ],
  Show: ['Göstər', 'Показать'],
  'Suggested views': ['Təklif olunan görünüşlər', 'Рекомендуемые представления'],
  'Contract × tenure': ['Müqavilə × müddət', 'Договор × срок'],
  'Internet × payment': ['İnternet × ödəniş', 'Интернет × оплата'],
  'Price × tenure': ['Qiymət × müddət', 'Цена × срок'],
  'Tech support × contract': ['Dəstək × müqavilə', 'Поддержка × договор'],
  'Churn rate': ['İtki dərəcəsi', 'Доля оттока'],
  Customers: ['Müştərilər', 'Клиенты'],
  Lift: ['Lift', 'Lift'],

  // --- each dimension as a phrase names it ------------------------------------------
  contract: ['müqavilə', 'договор'],
  tenure: ['müddət', 'срок'],
  'monthly charges': ['aylıq ödəniş', 'ежемесячный платёж'],
  internet: ['internet', 'интернет'],
  payment: ['ödəniş', 'оплата'],
  'online security': ['onlayn təhlükəsizlik', 'онлайн-защита'],
  'tech support': ['texniki dəstək', 'техподдержка'],
  'paperless billing': ['kağızsız hesab-faktura', 'электронные счета'],
  'senior citizen': ['yaşlı vətəndaş', 'пенсионер'],
  partner: ['partnyor', 'партнёр'],
  dependents: ['himayədəkilər', 'иждивенцы'],
  'streaming TV': ['striminq TV', 'стриминговое ТВ'],
  'multiple lines': ['bir neçə xətt', 'несколько линий'],
  'phone service': ['telefon xidməti', 'телефонная связь'],
  '{0} months': ['{0} ay', V25_WORDS ? '{0} {0|месяц|месяца|месяцев}' : '{0} мес.'],

  // --- the breakdown -------------------------------------------------------------------
  Breakdown: ['Bölgü', 'Разбивка'],
  'Observed churn · training partition · as served': [
    'Müşahidə olunan itki · təlim hissəsi · serverdən gələn kimi',
    'Наблюдаемый отток · обучающая выборка · как передано',
  ],
  '{0}: observed churn of the training partition, {1} shown': [
    '{0}: təlim hissəsinin müşahidə olunan itkisi, göstərilən: {1}',
    '{0}: наблюдаемый отток обучающей выборки, показано: {1}',
  ],
  'n {0}': ['n {0}', 'n {0}'],
  'churn hidden': ['itki gizlədilib', 'отток скрыт'],
  none: ['yoxdur', 'нет'],
  'n<{0}': ['n<{0}', 'n<{0}'],
  'held back': ['saxlanılıb', 'не показан'],
  'observed churn': ['müşahidə olunan itki', 'наблюдаемый отток'],
  '× the overall rate; 1× is the middle': [
    '× ümumi dərəcəyə nisbətən; 1× ortadır',
    '× к общей доле; 1× — середина',
  ],
  customers: ['müştəri', V25_WORDS ? 'клиентов' : 'клиенты'],
  'Pinned · ': ['Bərkidilib · ', 'Закреплено · '],
  'Pinned: {0}': ['Bərkidilib: {0}', 'Закреплено: {0}'],
  'Showing {0}.': ['Göstərilir: {0}.', 'Показано: {0}.'],
  'Showing {0} while {1} loads.': [
    '{1} yüklənərkən {0} göstərilir.',
    'Показано: {0}, пока загружается {1}.',
  ],
  'Overall observed churn in the training partition: ({0} of {1}). Point at, focus or select a group.':
    [
      'Təlim hissəsində ümumi müşahidə olunan itki: ({1} nəfərdən {0}). Qrupun üzərinə gəlin, fokuslayın və ya seçin.',
      'Общий наблюдаемый отток на обучающей выборке: ({0} из {1}). Наведите на группу, перейдите к ней или выберите её.',
    ],
  'Overall observed churn in the training partition: {0} ({1} of {2}). Point at, focus or select a group.':
    [
      'Təlim hissəsində ümumi müşahidə olunan itki: {0} ({2} nəfərdən {1}). Qrupun üzərinə gəlin, fokuslayın və ya seçin.',
      'Общий наблюдаемый отток на обучающей выборке: {0} ({1} из {2}). Наведите на группу, перейдите к ней или выберите её.',
    ],
  '{0}: no customers.': ['{0}: müştəri yoxdur.', '{0}: клиентов нет.'],
  '{0}: {1} customers, fewer than {2}, so no churn rate is shown.': [
    '{0}: {1} müştəri, {2}-dən azdır, ona görə də itki dərəcəsi göstərilmir.',
    '{0}: {1} {1|клиент|клиента|клиентов}, меньше {2}, поэтому доля оттока не показана.',
  ],
  "{0}: {1} customers. Its churn is held back on this page: with it, a smaller group's could be worked out from this table's totals.":
    [
      '{0}: {1} müştəri. Onun itkisi bu səhifədə göstərilmir: onunla bu cədvəlin cəmlərindən daha kiçik qrupun itkisini hesablamaq olardı.',
      '{0}: {1} {1|клиент|клиента|клиентов}. Его отток на этой странице не показан: с ним по итогам таблицы можно было бы вычислить отток меньшей группы.',
    ],
  '{0}: {1} customers, {2} churned. {3} observed churn (95% interval {4})': [
    '{0}: {1} müştəri, {2} nəfər ayrılıb. Müşahidə olunan itki {3} (95% interval {4})',
    '{0}: {1} {1|клиент|клиента|клиентов}, ушли {2}. Наблюдаемый отток {3} (95-процентный интервал {4})',
  ],
  ', {0} the {1} of all {2} training customers, these included': [
    ', bunlar daxil olmaqla bütün {2} təlim müştərisinin {1} göstəricisinin {0} qədəri',
    ', {0} от {1} по всем {2} {2|клиенту|клиентам|клиентам} обучающей выборки, включая этих',
  ],
  'Open these {0} training customers in the customer explorer': [
    'Bu {0} təlim müştərisini Müştərilər bölməsində aç',
    'Открыть этих клиентов обучающей выборки ({0}) в обзоре клиентов',
  ],
  "A group whose churn is hidden on this page has no link to the explorer from here. The explorer's own filters still list training customers with their outcomes.":
    [
      'İtkisi bu səhifədə gizlədilən qrupun buradan Müştərilər bölməsinə keçidi yoxdur. Həmin bölmənin öz filtrləri təlim müştərilərini nəticələri ilə birlikdə yenə də göstərir.',
      'У группы, отток которой на этой странице скрыт, отсюда нет ссылки в обзор клиентов. Собственные фильтры обзора по-прежнему показывают клиентов обучающей выборки вместе с исходами.',
    ],
  'The explorer cannot filter by {0}.': [
    'Müştərilər bölməsi bu əlamətə görə filtrləyə bilmir: {0}.',
    'Обзор клиентов не умеет фильтровать по признаку «{0}».',
  ],

  // --- the ranking -----------------------------------------------------------------------
  'Highest observed churn in this view': [
    'Bu görünüşdə ən yüksək müşahidə olunan itki',
    'Наибольший наблюдаемый отток в этом представлении',
  ],
  'No group in this view has enough customers for a rate to be shown.': [
    'Bu görünüşdə heç bir qrupda dərəcəni göstərmək üçün kifayət qədər müştəri yoxdur.',
    'Ни в одной группе этого представления недостаточно клиентов, чтобы показать долю.',
  ],
  'observed churn, 95% interval; the line is the overall rate': [
    'müşahidə olunan itki, 95% interval; xətt ümumi dərəcədir',
    'наблюдаемый отток, 95-процентный интервал; линия — общая доля',
  ],
  'The highest of {0} reported groups, {1} or more customers each. Chosen for being highest, so more likely overstated than understated. Each 95% interval covers one group on its own, not all of them at once.':
    [
      'Göstərilən {0} qrupun ən yüksəkləri, hər birində {1} və daha çox müştəri. Ən yüksək olduqları üçün seçilib, ona görə də daha çox şişirdilmiş ola bilər, nəinki azaldılmış. Hər 95% interval yalnız bir qrupu ayrıca əhatə edir, hamısını birlikdə yox.',
      'Наибольшие из {0} {0|показанной группы|показанных групп|показанных групп}, в каждой не менее {1} клиентов. Выбраны как наибольшие, поэтому скорее завышены, чем занижены. Каждый 95-процентный интервал относится к одной группе отдельно, а не ко всем сразу.',
    ],
  '{0} {1} · n {2}': ['{0} {1} · n {2}', '{0} {1} · n {2}'],

  // --- the associations --------------------------------------------------------------------
  'Association with churn, one attribute at a time': [
    'İtki ilə əlaqə, hər dəfə bir atribut',
    'Связь с оттоком, по одному атрибуту',
  ],
  "Bias-corrected Cramér's V for categories, |point-biserial r| for numbers: both run from 0 (none) to 1, but measure different things. Choose one to break churn down by it alone.":
    [
      'Kateqoriyalar üçün sürüşmə düzəlişli Cramér V, ədədlər üçün |nöqtəvi-biserial r|: hər ikisi 0-dan (əlaqə yoxdur) 1-ə qədərdir, amma fərqli şeyləri ölçür. İtkini yalnız ona görə bölmək üçün birini seçin.',
      'V Крамера с поправкой на смещение для категорий, |точечно-бисериальный r| для чисел: оба от 0 (нет связи) до 1, но измеряют разное. Выберите один, чтобы разбить отток только по нему.',
    ],
  'The association ranking is not available.': [
    'Əlaqə sıralaması mövcud deyil.',
    'Ранжирование связей недоступно.',
  ],
  'no breakdown on this page': ['bu səhifədə bölgüsü yoxdur', 'на этой странице без разбивки'],

  // --- churn by tenure and segments to watch, beside the breakdown --------------------------
  'Churn by tenure': ['Müddətə görə itki', 'Отток по сроку'],
  'Loading churn by tenure': ['Müddətə görə itki yüklənir', 'Загрузка оттока по сроку'],
  'Churn by tenure could not be loaded.': [
    'Müddətə görə itkini yükləmək mümkün olmadı.',
    'Не удалось загрузить отток по сроку.',
  ],
};

/** The page's ``t``: its own words, then the feature names, then the shared ones. */
export const t = translator(PATTERNS, LABELS, SHARED);
