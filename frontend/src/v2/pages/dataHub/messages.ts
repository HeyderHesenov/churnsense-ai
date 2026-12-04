/**
 * The Data Hub's words in Azerbaijani and Russian, keyed by their English
 * source (``i18n/translate``). Field names, status values, codes and the
 * reader's own column names are never translated: they are inserted with
 * ``{=n}`` and marked ``translate="no"`` where they are shown.
 *
 * ``DATAHUB`` holds the page's own words, the V2 copy it shows
 * (``v2/copy``), the contract's field labels (``v2/fields``) and the row
 * problems the server reports, worded by their ``code`` (``issues``).
 * ``DATAHUB_SERVER`` holds the server's fixed notes, matched exactly.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';

export const DATAHUB: Messages = {
  // --- the page ------------------------------------------------------------
  'Your file · checked, never saved': [
    'Faylınız · yoxlanılır, heç vaxt saxlanmır',
    'Ваш файл · проверяется, никогда не сохраняется',
  ],
  'Check a CSV of account snapshots against the ChurnSense account contract before anything is imported. The server maps the columns, checks every row and reports what it would accept. This preview stores nothing and does not feed the portfolio demo.':
    [
      'Hesab vəziyyətlərindən ibarət CSV faylını idxaldan əvvəl ChurnSense hesab müqaviləsinə qarşı yoxlayın. Server sütunları uyğunlaşdırır, hər sətri yoxlayır və nəyi qəbul edəcəyini bildirir. Bu önizləmə heç nə saxlamır və portfel demosuna məlumat ötürmür.',
      'Проверьте CSV со срезами аккаунтов по контракту аккаунта ChurnSense до любого импорта. Сервер сопоставляет столбцы, проверяет каждую строку и сообщает, что он принял бы. Этот предпросмотр ничего не сохраняет и не передаёт данные в демо-портфель.',
    ],
  'Checked, never saved': ['Yoxlanılır, heç vaxt saxlanmır', 'Проверяется, никогда не сохраняется'],
  'Choose another file': ['Başqa fayl seçin', 'Выбрать другой файл'],
  'Checking the file…': ['Fayl yoxlanılır…', 'Проверка файла…'],

  // --- a check that could not finish ----------------------------------------
  '422 · file refused': ['422 · fayl rədd edildi', '422 · файл отклонён'],
  '413 · too large': ['413 · çox böyükdür', '413 · слишком большой'],
  '404 · preview switch off': [
    '404 · önizləmə açarı söndürülüb',
    '404 · переключатель предпросмотра выключен',
  ],
  '429 / 503 · busy': ['429 / 503 · məşğuldur', '429 / 503 · сервер занят'],
  Unreachable: ['Əlçatan deyil', 'Недоступен'],
  'The server could not read this file.': [
    'Server bu faylı oxuya bilmədi.',
    'Сервер не смог прочитать этот файл.',
  ],
  'Fix the file and choose it again.': [
    'Faylı düzəldin və yenidən seçin.',
    'Исправьте файл и выберите его снова.',
  ],
  'The file is larger than the local server accepts.': [
    'Fayl lokal serverin qəbul etdiyindən böyükdür.',
    'Файл больше, чем принимает локальный сервер.',
  ],
  'Split it, or check a smaller sample first.': [
    'Faylı bölün və ya əvvəlcə daha kiçik nümunəni yoxlayın.',
    'Разделите файл или сначала проверьте выборку поменьше.',
  ],
  'The local server does not have the Data Hub preview on.': [
    'Lokal serverdə Məlumat mərkəzinin önizləməsi aktiv deyil.',
    'На локальном сервере не включён предпросмотр центра данных.',
  ],
  'Start the API with {=0} in a local deployment, then try again.': [
    'Lokal quraşdırmada API-ni {=0} ilə işə salın, sonra yenidən cəhd edin.',
    'Запустите API с {=0} в локальном развёртывании и повторите попытку.',
  ],
  'Something went wrong': ['Nəsə alınmadı', 'Что-то пошло не так'],
  'The local server is busy with other checks. Try again in a moment.': [
    'Lokal server başqa yoxlamalarla məşğuldur. Bir az sonra yenidən cəhd edin.',
    'Локальный сервер занят другими проверками. Повторите попытку чуть позже.',
  ],
  'The file could not be checked. The local server may be unreachable.': [
    'Faylı yoxlamaq mümkün olmadı. Lokal server əlçatan olmaya bilər.',
    'Не удалось проверить файл. Локальный сервер может быть недоступен.',
  ],
  'The server refused this mapping.': [
    'Server bu uyğunlaşdırmanı rədd etdi.',
    'Сервер отклонил это сопоставление.',
  ],
  'Reasons, as the server wrote them': [
    'Səbəblər, serverin yazdığı kimi',
    'Причины в формулировке сервера',
  ],
  '…and {0} more.': ['…və daha {0}.', '…и ещё {0}.'],

  // --- the upload ------------------------------------------------------------
  Upload: ['Yükləmə', 'Загрузка'],
  'Choose a CSV file of account snapshots': [
    'Hesab vəziyyətlərindən ibarət CSV faylı seçin',
    'Выберите CSV-файл со срезами аккаунтов',
  ],
  'One header row, UTF-8, comma-separated. The local server’s size and row limits apply.': [
    'Bir başlıq sətri, UTF-8, vergüllə ayrılmış. Lokal serverin ölçü və sətir limitləri tətbiq olunur.',
    'Одна строка заголовка, UTF-8, разделитель — запятая. Действуют лимиты локального сервера на размер и число строк.',
  ],
  'Choose a CSV file to check': ['Yoxlamaq üçün CSV faylı seçin', 'Выберите CSV-файл для проверки'],
  'The account contract ({0} {0|field|fields})': [
    'Hesab müqaviləsi ({0} sahə)',
    'Контракт аккаунта ({0} {0|поле|поля|полей})',
  ],
  'Contract fields': ['Müqavilə sahələri', 'Поля контракта'],
  required: ['məcburi', 'обязательно'],
  'How a check works': ['Yoxlama necə işləyir', 'Как работает проверка'],
  'What happens to the file': ['Fayla nə olur', 'Что происходит с файлом'],
  'Sent to the local server': ['Lokal serverə göndərilir', 'Отправляется на локальный сервер'],
  'The file goes to {=0}; the browser never reads its contents.': [
    'Fayl {=0} ünvanına göndərilir; brauzer onun məzmununu heç vaxt oxumur.',
    'Файл уходит в {=0}; браузер никогда не читает его содержимое.',
  ],
  'Personal columns dropped': ['Şəxsi sütunlar çıxarılır', 'Персональные столбцы удаляются'],
  'Columns named like contact data are removed before mapping and never read.': [
    'Əlaqə məlumatı kimi adlanan sütunlar uyğunlaşdırmadan əvvəl çıxarılır və heç vaxt oxunmur.',
    'Столбцы с названиями контактных данных удаляются до сопоставления и никогда не читаются.',
  ],
  'Mapped and checked': ['Uyğunlaşdırılır və yoxlanılır', 'Сопоставляется и проверяется'],
  'Columns are matched to the contract; every row is checked and every problem listed.': [
    'Sütunlar müqaviləyə uyğunlaşdırılır; hər sətir yoxlanılır və hər problem göstərilir.',
    'Столбцы сопоставляются с контрактом; каждая строка проверяется, каждая проблема указывается.',
  ],
  'Discarded with the response': ['Cavabla birlikdə silinir', 'Удаляется вместе с ответом'],
  'Nothing is imported, stored or added to the portfolio demo.': [
    'Heç nə idxal edilmir, saxlanmır və portfel demosuna əlavə olunmur.',
    'Ничего не импортируется, не сохраняется и не добавляется в демо-портфель.',
  ],

  // --- v2/copy: the notes this page shows ---------------------------------
  'Checked, not saved.': ['Yoxlanılır, saxlanmır.', 'Проверяется, не сохраняется.'],
  'The file is sent to the local server, checked in memory and discarded with the response. Nothing is imported, stored or added to the portfolio demo.':
    [
      'Fayl lokal serverə göndərilir, yaddaşda yoxlanılır və cavabla birlikdə silinir. Heç nə idxal edilmir, saxlanmır və portfel demosuna əlavə olunmur.',
      'Файл отправляется на локальный сервер, проверяется в памяти и удаляется вместе с ответом. Ничего не импортируется, не сохраняется и не добавляется в демо-портфель.',
    ],
  'Two separate tools.': ['İki ayrı alət.', 'Два отдельных инструмента.'],
  'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. Nothing is stored between requests, so nothing connects them.':
    [
      'Məlumat mərkəzində yoxladığınız fayl portfel demosuna əlavə olunmur və portfel demosu onu heç vaxt oxumur. Sorğular arasında heç nə saxlanmır, ona görə də onları heç nə bağlamır.',
      'Файл, проверенный в центре данных, не добавляется в демо-портфель, и демо-портфель его никогда не читает. Между запросами ничего не хранится, поэтому их ничто не связывает.',
    ],

  // --- v2/copy: the four verdicts ------------------------------------------
  'Every row passed': ['Bütün sətirlər keçdi', 'Все строки прошли проверку'],
  'Every data row matches the account contract.': [
    'Hər məlumat sətri hesab müqaviləsinə uyğundur.',
    'Каждая строка данных соответствует контракту аккаунта.',
  ],
  'Some rows were rejected': ['Bəzi sətirlər rədd edildi', 'Часть строк отклонена'],
  'The accepted rows match the account contract; each rejected row is listed with its reason.': [
    'Qəbul edilən sətirlər hesab müqaviləsinə uyğundur; rədd edilən hər sətir səbəbi ilə birlikdə göstərilir.',
    'Принятые строки соответствуют контракту аккаунта; каждая отклонённая строка указана с причиной.',
  ],
  'No row passed': ['Heç bir sətir keçmədi', 'Ни одна строка не прошла проверку'],
  'No data row matches the account contract. Each problem is listed below.': [
    'Heç bir məlumat sətri hesab müqaviləsinə uyğun deyil. Hər problem aşağıda göstərilir.',
    'Ни одна строка данных не соответствует контракту аккаунта. Все проблемы перечислены ниже.',
  ],
  'Map the required fields': ['Məcburi sahələri uyğunlaşdırın', 'Сопоставьте обязательные поля'],
  'A required field could not be matched to a column, so no row was checked yet. Choose the columns below and check the file again.':
    [
      'Məcburi sahələrdən biri heç bir sütunla uyğunlaşdırıla bilmədi, ona görə də hələ heç bir sətir yoxlanılmayıb. Aşağıda sütunları seçin və faylı yenidən yoxlayın.',
      'Обязательное поле не удалось сопоставить со столбцом, поэтому строки ещё не проверены. Выберите столбцы ниже и проверьте файл снова.',
    ],
  'Nothing was imported or stored: this is a preview against contract {=0}.': [
    'Heç nə idxal edilmədi və saxlanmadı: bu, {=0} müqaviləsi üzrə önizləmədir.',
    'Ничего не импортировано и не сохранено: это предпросмотр по контракту {=0}.',
  ],

  // --- v2/copy: statuses ------------------------------------------------------
  Trialing: ['Sınaq dövrü', 'Пробный период'],
  Active: ['Aktiv', 'Активна'],
  'Past due': ['Ödəniş gecikib', 'Просрочена'],
  Paused: ['Dayandırılıb', 'Приостановлена'],
  Canceled: ['Ləğv edilib', 'Отменена'],

  // --- v2/fields: the contract's fields ----------------------------------
  'Account ID': ['Hesab ID-si', 'ID аккаунта'],
  'Snapshot date': ['Vəziyyət tarixi', 'Дата среза'],
  Status: ['Status', 'Статус'],
  MRR: ['MRR', 'MRR'],
  Currency: ['Valyuta', 'Валюта'],
  'Account name': ['Hesab adı', 'Название аккаунта'],
  'Customer since': ['Müştəri olduğu tarix', 'Клиент с'],
  'Renewal date': ['Yenilənmə tarixi', 'Дата продления'],
  'Canceled at': ['Ləğv tarixi', 'Дата отмены'],
  'Cancellation reason': ['Ləğv səbəbi', 'Причина отмены'],
  Segment: ['Seqment', 'Сегмент'],
  'Company size band': ['Şirkət ölçüsü diapazonu', 'Диапазон размера компании'],
  Industry: ['Sahə (sənaye)', 'Отрасль'],
  'Active users': ['Aktiv istifadəçilər', 'Активные пользователи'],
  'Seats purchased': ['Alınmış yerlər', 'Куплено мест'],
  'Sessions, 30 days': ['Sessiyalar, 30 gün', 'Сессии, 30 дней'],
  'Key actions, 30 days': ['Əsas əməliyyatlar, 30 gün', 'Ключевые действия, 30 дней'],
  'Last activity': ['Son fəallıq', 'Последняя активность'],
  'Usage period start': ['İstifadə dövrünün başlanğıcı', 'Начало периода использования'],
  'Usage period end': ['İstifadə dövrünün sonu', 'Конец периода использования'],

  // --- the mapping -----------------------------------------------------------
  'Column mapping': ['Sütunların uyğunlaşdırılması', 'Сопоставление столбцов'],
  'Read with the mapping you sent: a column it leaves out is not read.': [
    'Göndərdiyiniz uyğunlaşdırma ilə oxunub: orada olmayan sütun oxunmur.',
    'Прочитано по отправленному вами сопоставлению: столбец, которого в нём нет, не читается.',
  ],
  'Read with the server’s suggestions: exact and normalised name matches only. An ambiguous match is never chosen for you.':
    [
      'Serverin təklifləri ilə oxunub: yalnız dəqiq və normallaşdırılmış ad uyğunluqları. Birmənalı olmayan uyğunluq heç vaxt sizin əvəzinizə seçilmir.',
      'Прочитано по предложениям сервера: только точные и нормализованные совпадения имён. Неоднозначное совпадение никогда не выбирается за вас.',
    ],
  'Required by the contract · {0}': ['Müqavilə tələb edir · {0}', 'Обязательно по контракту · {0}'],
  '{0} of {1} chosen': ['{1} sahədən {0} seçilib', 'выбрано {0} из {1}'],
  'Required fields': ['Məcburi sahələr', 'Обязательные поля'],
  'not mapped': ['uyğunlaşdırılmayıb', 'не сопоставлено'],
  '← {=0}': ['← {=0}', '← {=0}'],
  'read from column {=0}': ['{=0} sütunundan oxunur', 'читается из столбца {=0}'],
  'Unresolved fields': ['Uyğunlaşdırılmamış sahələr', 'Несопоставленные поля'],
  '{=0} matches more than one column ({=1}): choose one.': [
    '{=0} birdən çox sütuna uyğun gəlir ({=1}): birini seçin.',
    '{=0} соответствует нескольким столбцам ({=1}): выберите один.',
  ],
  '{=0} matches no column: choose the column that holds it.': [
    '{=0} heç bir sütuna uyğun gəlmir: onu saxlayan sütunu seçin.',
    '{=0} не соответствует ни одному столбцу: выберите столбец, где оно хранится.',
  ],
  'Each column of your file and the contract field it is read into.': [
    'Faylınızın hər sütunu və onun oxunduğu müqavilə sahəsi.',
    'Каждый столбец вашего файла и поле контракта, в которое он читается.',
  ],
  Column: ['Sütun', 'Столбец'],
  'Read into': ['Oxunduğu sahə', 'Читается в'],
  'How it was matched': ['Necə uyğunlaşdırıldı', 'Как сопоставлено'],
  'Not read': ['Oxunmur', 'Не читается'],
  'Its name is itself contact data, so it is withheld and cannot be mapped.': [
    'Adı özü əlaqə məlumatıdır, ona görə də gizlədilir və uyğunlaşdırıla bilməz.',
    'Его название само является контактными данными, поэтому оно скрыто и не может быть сопоставлено.',
  ],
  exact: ['dəqiq', 'точное'],
  normalised: ['normallaşdırılmış', 'нормализованное'],
  explicit: ['açıq uyğunlaşdırma', 'явное сопоставление'],
  'your choice': ['sizin seçiminiz', 'ваш выбор'],
  'suggested: {=0}': ['təklif: {=0}', 'предложено: {=0}'],
  'Never read:': ['Heç vaxt oxunmur:', 'Никогда не читаются:'],
  'Their names say they hold personal identifiers, so the server drops them before mapping. A column whose name is itself an email address or phone number is withheld and cannot be mapped.':
    [
      'Adlarına görə bu sütunlarda şəxsi identifikatorlar var, ona görə də server onları uyğunlaşdırmadan əvvəl çıxarır. Adı e-poçt ünvanı və ya telefon nömrəsi olan sütun gizlədilir və uyğunlaşdırıla bilməz.',
      'По названиям эти столбцы содержат персональные идентификаторы, поэтому сервер удаляет их до сопоставления. Столбец, название которого само является адресом электронной почты или номером телефона, скрывается и не может быть сопоставлен.',
    ],
  'Status translations: a status value of your file, read as a contract status': [
    'Status tərcümələri: faylınızdakı status dəyəri müqavilə statusu kimi oxunur',
    'Переводы статусов: значение статуса из вашего файла читается как статус контракта',
  ],
  'Value in your file {0}': ['Faylınızdakı dəyər {0}', 'Значение в вашем файле {0}'],
  'Read as': ['Belə oxunur', 'Читается как'],
  Remove: ['Sil', 'Удалить'],
  'Remove status translation {0}': [
    '{0} nömrəli status tərcüməsini sil',
    'Удалить перевод статуса {0}',
  ],
  'Add a status translation': ['Status tərcüməsi əlavə et', 'Добавить перевод статуса'],
  'Values already in the contract’s statuses, in any case, need no translation. Up to {0}.': [
    'Artıq müqavilə statuslarında olan dəyərlərin (hər hansı registrdə) tərcüməyə ehtiyacı yoxdur. Ən çox {0}.',
    'Значения, уже совпадающие со статусами контракта (в любом регистре), переводить не нужно. До {0}.',
  ],
  'Checking…': ['Yoxlanılır…', 'Проверка…'],
  'Check the file with this mapping': [
    'Faylı bu uyğunlaşdırma ilə yoxla',
    'Проверить файл с этим сопоставлением',
  ],
  'Sends the same file again with your mapping. The server applies it as complete: a column set to “Not read” is ignored.':
    [
      'Eyni faylı sizin uyğunlaşdırmanızla yenidən göndərir. Server onu tam uyğunlaşdırma kimi tətbiq edir: “Oxunmur” seçilmiş sütun nəzərə alınmır.',
      'Повторно отправляет тот же файл с вашим сопоставлением. Сервер применяет его как полное: столбец со значением «Не читается» игнорируется.',
    ],

  // --- the result ------------------------------------------------------------
  'Row counts': ['Sətir sayları', 'Количество строк'],
  'Rows read': ['Oxunan sətirlər', 'Прочитано строк'],
  Accepted: ['Qəbul edilib', 'Принято'],
  Rejected: ['Rədd edilib', 'Отклонено'],
  Warnings: ['Xəbərdarlıqlar', 'Предупреждения'],
  'Blank rows skipped': ['Ötürülən boş sətirlər', 'Пропущено пустых строк'],
  '{0} accepted and {1} rejected of {2} rows read': [
    'Oxunan {2} sətirdən {0} qəbul edilib, {1} rədd edilib',
    'Из {2} прочитанных строк принято {0}, отклонено {1}',
  ],
  'MRR of the accepted rows': ['Qəbul edilən sətirlərin MRR-i', 'MRR принятых строк'],
  'Per snapshot date and currency, as the server added them. Two currencies are never added together.':
    [
      'Hər vəziyyət tarixi və valyuta üzrə, serverin topladığı kimi. İki valyuta heç vaxt toplanmır.',
      'По каждой дате среза и валюте, как их сложил сервер. Разные валюты никогда не складываются.',
    ],
  'MRR totals': ['MRR cəmləri', 'Итоги MRR'],
  Accounts: ['Hesablar', 'Аккаунты'],
  '{0} {0|account|accounts}': ['{0} hesab', '{0} {0|аккаунт|аккаунта|аккаунтов}'],
  '{0} more {0|total|totals} not listed.': [
    'Daha {0} cəm göstərilmədi.',
    'Не показано ещё {0} {0|итог|итога|итогов}.',
  ],
  'Rejected rows': ['Rədd edilən sətirlər', 'Отклонённые строки'],
  'Each rejected row with its reason. Row numbers count the header as row 1.': [
    'Rədd edilən hər sətir səbəbi ilə. Sətir nömrələrində başlıq 1-ci sətir sayılır.',
    'Каждая отклонённая строка с причиной. В нумерации строк заголовок считается строкой 1.',
  ],
  'Kept rows with something to check. Row numbers count the header as row 1.': [
    'Qəbul edilmiş, amma yoxlanmalı məqamı olan sətirlər. Sətir nömrələrində başlıq 1-ci sətir sayılır.',
    'Принятые строки, которые стоит проверить. В нумерации строк заголовок считается строкой 1.',
  ],
  'No row was rejected.': ['Heç bir sətir rədd edilmədi.', 'Ни одна строка не отклонена.'],
  'No warnings.': ['Xəbərdarlıq yoxdur.', 'Предупреждений нет.'],
  Row: ['Sətir', 'Строка'],
  Field: ['Sahə', 'Поле'],
  Code: ['Kod', 'Код'],
  'What the server found': ['Serverin tapdıqları', 'Что нашёл сервер'],
  'whole row': ['bütün sətir', 'вся строка'],
  'row {0}': ['sətir {0}', 'строка {0}'],
  All: ['Hamısı', 'Все'],
  'Show the rejected rows of one field': [
    'Bir sahənin rədd edilən sətirlərini göstər',
    'Показать отклонённые строки по одному полю',
  ],
  '{0} more not listed: the server keeps the list short.': [
    'Daha {0} göstərilmədi: server siyahını qısa saxlayır.',
    'Не показано ещё: {0}. Сервер сокращает список.',
  ],
  'First accepted rows': ['İlk qəbul edilən sətirlər', 'Первые принятые строки'],
  '{0} {0|row|rows} as the contract reads them, in file order.': [
    'Müqavilənin oxuduğu kimi {0} sətir, fayldakı sırayla.',
    '{0} {0|строка|строки|строк} так, как их читает контракт, в порядке файла.',
  ],
  Account: ['Hesab', 'Аккаунт'],
  Snapshot: ['Vəziyyət tarixi', 'Срез'],
  Renewal: ['Yenilənmə', 'Продление'],
  'Notes from the server': ['Serverin qeydləri', 'Примечания сервера'],

  // --- row problems and warnings, by code (``issues``) -------------------
  'This row does not meet the account contract.': [
    'Bu sətir hesab müqaviləsinə uyğun deyil.',
    'Эта строка не соответствует контракту аккаунта.',
  ],
  'This row was accepted, with something to check.': [
    'Bu sətir qəbul edilib, amma yoxlanmalı məqam var.',
    'Эта строка принята, но в ней есть что проверить.',
  ],
  '{=0} is required': ['{=0} məcburidir', '{=0} — обязательное поле'],
  '{=0} must be a calendar date written YYYY-MM-DD, between {1} and {2}': [
    '{=0} YYYY-MM-DD formatında, {1} ilə {2} arasında təqvim tarixi olmalıdır',
    '{=0} должна быть календарной датой в формате YYYY-MM-DD, от {1} до {2}',
  ],
  '{=0} must be a calendar date written YYYY-MM-DD, within the contract’s range': [
    '{=0} YYYY-MM-DD formatında, müqavilənin aralığında təqvim tarixi olmalıdır',
    '{=0} должна быть календарной датой в формате YYYY-MM-DD в пределах контракта',
  ],
  '{=0} must not be negative': ['{=0} mənfi ola bilməz', '{=0} не может быть отрицательным'],
  '{=0} must be a plain decimal number such as 1250.50: digits, at most {1} after the point, no sign, symbol, thousands separator or exponent':
    [
      '{=0} 1250.50 kimi sadə onluq ədəd olmalıdır: yalnız rəqəmlər, nöqtədən sonra ən çox {1} rəqəm; işarə, simvol, minlik ayırıcı və ya eksponent olmadan',
      '{=0} должно быть простым десятичным числом, например 1250.50: только цифры, не более {1} {1|знака|знаков|знаков} после точки, без знака, символа, разделителя тысяч и экспоненты',
    ],
  '{=0} must be a plain decimal number such as 1250.50: digits and a decimal point only': [
    '{=0} 1250.50 kimi sadə onluq ədəd olmalıdır: yalnız rəqəmlər və onluq nöqtə',
    '{=0} должно быть простым десятичным числом, например 1250.50: только цифры и десятичная точка',
  ],
  '{=0} must be a whole number from 0 to {1}, digits only': [
    '{=0} 0 ilə {1} arasında tam ədəd olmalıdır, yalnız rəqəmlər',
    '{=0} должно быть целым числом от 0 до {1}, только цифры',
  ],
  '{=0} must be a whole number, digits only': [
    '{=0} tam ədəd olmalıdır, yalnız rəqəmlər',
    '{=0} должно быть целым числом, только цифры',
  ],
  '{=0} must be at most {1} {1|character|characters}': [
    '{=0} ən çox {1} simvol ola bilər',
    '{=0} может содержать не более {1} {1|символа|символов|символов}',
  ],
  '{=0} is longer than the contract allows': [
    '{=0} müqavilənin icazə verdiyindən uzundur',
    '{=0} длиннее, чем допускает контракт',
  ],
  '{=0} must not contain control characters': [
    '{=0} idarəetmə simvolları ehtiva etməməlidir',
    '{=0} не должно содержать управляющих символов',
  ],
  '{=0} looks like an email address or a phone number; identify the account without a person’s contact details':
    [
      '{=0} e-poçt ünvanına və ya telefon nömrəsinə bənzəyir; hesabı şəxsin əlaqə məlumatları olmadan göstərin',
      '{=0} похоже на адрес электронной почты или номер телефона; обозначьте аккаунт без контактных данных человека',
    ],
  '{=0} must be one of {=1} (any case), or a value the status translations read': [
    '{=0} {=1} dəyərlərindən biri (istənilən registrdə) və ya status tərcümələrinin oxuduğu dəyər olmalıdır',
    '{=0} должен быть одним из {=1} (в любом регистре) или значением, которое читают переводы статусов',
  ],
  '{=0} must be one of the contract’s statuses (any case), or a value the status translations read':
    [
      '{=0} müqavilə statuslarından biri (istənilən registrdə) və ya status tərcümələrinin oxuduğu dəyər olmalıdır',
      '{=0} должен быть одним из статусов контракта (в любом регистре) или значением, которое читают переводы статусов',
    ],
  '{=0} must be one of {=1}': [
    '{=0} bu dəyərlərdən biri olmalıdır: {=1}',
    '{=0} должно быть одним из значений: {=1}',
  ],
  '{=0} must be one of the values the contract lists': [
    '{=0} müqavilədə sadalanan dəyərlərdən biri olmalıdır',
    '{=0} должно быть одним из значений, перечисленных в контракте',
  ],
  '{=0} must be a three-letter uppercase code such as USD': [
    '{=0} üç böyük hərfdən ibarət kod olmalıdır, məsələn USD',
    '{=0} должна быть трёхбуквенным кодом в верхнем регистре, например USD',
  ],
  '{=0} must not be later than {=1}': [
    '{=0} {=1} tarixindən gec ola bilməz',
    '{=0} не может быть позже {=1}',
  ],
  '{=0} must not precede {=1}': [
    '{=0} {=1} tarixindən əvvəl ola bilməz',
    '{=0} не может быть раньше {=1}',
  ],
  '{=0} is required when {=1} is {=2}': [
    '{=1} {=2} olduqda {=0} məcburidir',
    '{=0} обязательно, если {=1} равен {=2}',
  ],
  '{=0} is allowed only when {=1} is {=2}': [
    '{=0} yalnız {=1} {=2} olduqda icazəlidir',
    '{=0} допускается, только если {=1} равен {=2}',
  ],
  '{=0} must be above 0 when {=1} is {=2}: the account has an active paid subscription': [
    '{=1} {=2} olduqda {=0} 0-dan böyük olmalıdır: hesabın aktiv ödənişli abunəsi var',
    '{=0} должно быть больше 0, если {=1} равен {=2}: у аккаунта есть активная платная подписка',
  ],
  '{=0} must be 0 when {=1} is {=2}: the account has no active paid subscription': [
    '{=1} {=2} olduqda {=0} 0 olmalıdır: hesabın aktiv ödənişli abunəsi yoxdur',
    '{=0} должно быть равно 0, если {=1} равен {=2}: у аккаунта нет активной платной подписки',
  ],
  '{=0} does not agree with {=1}: above 0 with an active paid subscription, 0 without one': [
    '{=0} {=1} ilə uyğun gəlmir: aktiv ödənişli abunə olduqda 0-dan böyük, olmadıqda 0',
    '{=0} не согласуется с {=1}: больше 0 при активной платной подписке, 0 без неё',
  ],
  '{=0} and {=1} must be given together': [
    '{=0} və {=1} birlikdə verilməlidir',
    '{=0} и {=1} должны быть указаны вместе',
  ],
  '{=0} is given but {=1} is {=2}, which has no active paid subscription': [
    '{=0} verilib, amma {=1} {=2}-dir və onun aktiv ödənişli abunəsi yoxdur',
    '{=0} указана, но {=1} — {=2}, у которого нет активной платной подписки',
  ],
  '{=0} is given but the account has no active paid subscription': [
    '{=0} verilib, amma hesabın aktiv ödənişli abunəsi yoxdur',
    '{=0} указана, но у аккаунта нет активной платной подписки',
  ],
  '{=0} is given but {=1} is not {=2}': [
    '{=0} verilib, amma {=1} {=2} deyil',
    '{=0} указана, но {=1} не равен {=2}',
  ],
  'the same {=0} and {=1} are also in row(s) {2}; give each account one row per date': [
    'eyni {=0} və {=1} bu sətir(lər)də də var: {2}; hər hesab üçün hər tarixə bir sətir verin',
    'те же {=0} и {=1} есть и в строках: {2}; для каждого аккаунта укажите одну строку на дату',
  ],
  'the same {=0} and {=1} are in another row too; give each account one row per date': [
    'eyni {=0} və {=1} başqa sətirdə də var; hər hesab üçün hər tarixə bir sətir verin',
    'те же {=0} и {=1} есть и в другой строке; для каждого аккаунта укажите одну строку на дату',
  ],
  '{=0} is also used by another {=1} in row(s) {2}': [
    '{=0} bu sətir(lər)də başqa {=1} tərəfindən də istifadə olunur: {2}',
    '{=0} используется и другим {=1} в строках: {2}',
  ],
  '{=0} is also used by another {=1}': [
    '{=0} başqa {=1} tərəfindən də istifadə olunur',
    '{=0} используется и другим {=1}',
  ],
  '{0} and {1} more': ['{0} və daha {1}', '{0} и ещё {1}'],
  'the row has {0} {0|field|fields} but the header has {1}; check for an unquoted comma or a missing field':
    [
      'sətirdə {0} sahə var, başlıqda isə {1}; dırnaqsız vergül və ya çatışmayan sahə olub-olmadığını yoxlayın',
      'в строке {0} {0|поле|поля|полей}, а в заголовке — {1}; проверьте, нет ли запятой без кавычек или пропущенного поля',
    ],
  'the row has a different number of fields than the header; check for an unquoted comma or a missing field':
    [
      'sətirdəki sahələrin sayı başlıqdakından fərqlidir; dırnaqsız vergül və ya çatışmayan sahə olub-olmadığını yoxlayın',
      'число полей в строке отличается от заголовка; проверьте, нет ли запятой без кавычек или пропущенного поля',
    ],
  'blank row skipped': ['boş sətir ötürüldü', 'пустая строка пропущена'],
};

/**
 * The server's notes about a preview, matched exactly (``ServerText``):
 * anything else it writes is shown as sent, marked as English.
 */
export const DATAHUB_SERVER: Messages = {
  'Preview only: nothing was stored or committed, and the upload is discarded once this response is sent.':
    [
      'Yalnız önizləmə: heç nə saxlanmadı və təsdiqlənmədi; yüklənən fayl bu cavab göndərilən kimi silinir.',
      'Только предпросмотр: ничего не сохранено и не зафиксировано, загрузка удаляется сразу после отправки ответа.',
    ],
  "mrr is read exactly as given: the account's monthly recurring revenue, summed over its active paid subscriptions and normalised to a month before upload. Nothing is derived, converted or rounded.":
    [
      'mrr verildiyi kimi oxunur: hesabın aktiv ödənişli abunələri üzrə toplanmış və yükləmədən əvvəl aya gətirilmiş aylıq təkrarlanan gəlir. Heç nə hesablanmır, çevrilmir və yuvarlaqlaşdırılmır.',
      'MRR читается точно как указано: ежемесячная регулярная выручка аккаунта, суммированная по активным платным подпискам и приведённая к месяцу до загрузки. Ничего не вычисляется, не конвертируется и не округляется.',
    ],
  'mrr totals are per snapshot date and per currency: amounts on different dates or in different currencies are never added together.':
    [
      'mrr cəmləri hər vəziyyət tarixi və hər valyuta üzrədir: müxtəlif tarixlərdəki və ya valyutalardakı məbləğlər heç vaxt toplanmır.',
      'Итоги MRR — по каждой дате среза и каждой валюте: суммы на разные даты или в разных валютах никогда не складываются.',
    ],
  'currency is checked for its form only (three uppercase letters); whether the code is a current ISO 4217 currency is not checked.':
    [
      'currency yalnız formasına görə yoxlanılır (üç böyük hərf); kodun hazırkı ISO 4217 valyutası olub-olmadığı yoxlanılmır.',
      'Код валюты проверяется только по форме (три заглавные буквы); является ли код действующей валютой ISO 4217, не проверяется.',
    ],
  'Surrounding spaces are trimmed from every value; nothing else in a value is changed.': [
    'Hər dəyərin kənarlarındakı boşluqlar silinir; dəyərdə başqa heç nə dəyişdirilmir.',
    'У каждого значения обрезаются пробелы по краям; больше ничего в значении не меняется.',
  ],
  'No mapping was sent, so every unambiguous column match (mapping.applied) was used. Send an explicit mapping to change it.':
    [
      'Uyğunlaşdırma göndərilmədi, ona görə də bütün birmənalı sütun uyğunluqlarından (mapping.applied) istifadə olundu. Dəyişmək üçün açıq uyğunlaşdırma göndərin.',
      'Сопоставление не отправлено, поэтому использованы все однозначные совпадения столбцов. Чтобы изменить его, отправьте явное сопоставление.',
    ],
  // The notes with a value in them, filled in from the note itself (``serverNote``).
  'Rows were not validated: map the required field(s) {=0} and send the file again with a mapping.':
    [
      'Sətirlər yoxlanılmadı: məcburi sahə(lər)i {=0} uyğunlaşdırın və faylı uyğunlaşdırma ilə yenidən göndərin.',
      'Строки не проверены: сопоставьте обязательные поля {=0} и отправьте файл снова с сопоставлением.',
    ],
  '{0} status value(s) written in another case were read as the lowercase canonical status.': [
    'Başqa registrdə yazılmış status dəyərləri kiçik hərfli kanonik status kimi oxundu: {0}.',
    'Значений статуса в другом регистре, прочитанных как канонический статус в нижнем регистре: {0}.',
  ],
  '{0} status value(s) were translated by status_mapping.': [
    'status_mapping ilə tərcümə edilən status dəyərləri: {0}.',
    'Значений статуса, переведённых через status_mapping: {0}.',
  ],
};

/**
 * The Data Hub's ``t``: its own words, then the V2 and the dashboard's
 * shared ones. Marked pure, so a build without the preview keeps none.
 */
export const t = /* @__PURE__ */ translator(DATAHUB, V2_SHARED, SHARED);
