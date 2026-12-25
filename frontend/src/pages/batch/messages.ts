/**
 * The batch page's words in Azerbaijani and Russian, keyed by their English
 * source, in the design catalog's terms (scope Batch): qiymətləndirmə /
 * оценка for scoring, müqavilə / контракт for the upload contract, sətir /
 * строка, sütun / столбец, işarələnib / отмечены. Sentences the catalog does
 * not hold are the app's own, made true of a page that sends the file to the
 * API; the prototype's in-browser wording is never used. Endpoints, paths,
 * file and column names are placeholders, written as they are.
 */
import { V25_WORDS } from '../../app/words';
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';

export const BATCH: Messages = {
  // --- the page ---------------------------------------------------------------
  'Download template': ['Şablonu endir', 'Скачать шаблон'],
  'Score a file of customers': ['Müştəri faylını qiymətləndir', 'Оценить файл с клиентами'],
  'Checked against the same contract as {=0}, then every row is scored by the served model. One refused value and nothing is scored; the file is not stored. The service has no authentication: never upload real or personally identifiable customer data.':
    [
      'Fayl {=0} ilə eyni müqaviləyə görə yoxlanılır, sonra hər sətri xidmətdəki model qiymətləndirir. Bir dəyər rədd edilərsə, heç nə qiymətləndirilmir; fayl saxlanılmır. Xidmətdə autentifikasiya yoxdur: heç vaxt real və ya şəxsi müəyyənedici müştəri məlumatlarını yükləməyin.',
      'Проверяется по тому же контракту, что и {=0}, затем каждую строку оценивает рабочая модель. Если отклонено хоть одно значение, ничего не оценивается; файл не сохраняется. У сервиса нет аутентификации: никогда не загружайте реальные или персональные данные клиентов.',
    ],
  'The browser did not save the file.': [
    'Brauzer faylı yadda saxlamadı.',
    'Браузер не сохранил файл.',
  ],
  Progress: ['Gediş', 'Ход'],
  'Choose a file': ['Fayl seçin', 'Выберите файл'],
  'Validate against the contract': ['Müqaviləyə görə yoxla', 'Проверка по контракту'],
  Score: ['Qiymətləndir', 'Оценка'],
  ', done': [', tamamlandı', ', выполнено'],
  ', refused': [', rədd edildi', ', отклонено'],

  // --- what you get back --------------------------------------------------------
  'What you get back': ['Nə alırsınız', 'Что вы получите'],
  'Each row’s served churn probability, risk band and flag at the served threshold.': [
    'Hər sətir üçün xidmətdəki modelin itki ehtimalı, risk diapazonu və xidmətdəki həddə görə işarə.',
    'Для каждой строки — вероятность оттока от рабочей модели, диапазон риска и отметка при рабочем пороге.',
  ],
  'Summary figures for the whole file, computed by the API.': [
    'Bütün fayl üçün API-nin hesabladığı yekun göstəricilər.',
    'Сводные показатели по всему файлу, рассчитанные API.',
  ],
  'A scored CSV built by the server: every row in the file’s order with its position, never a label.':
    [
      'Serverin hazırladığı qiymətləndirilmiş CSV: hər sətir fayldakı sırası ilə və mövqeyi ilə, heç vaxt etiket olmadan.',
      'Оценённый CSV, собранный сервером: каждая строка в порядке файла и со своей позицией, без меток.',
    ],
  'Precision and recall on the file’s own labels, only when it has enough of them.': [
    'Faylın öz etiketləri üzrə dəqiqlik və tamlıq — yalnız etiketlər kifayət qədər olduqda.',
    'Точность и полнота по собственным меткам файла — только если их достаточно.',
  ],
  'No attribution per row: the batch answer carries none, so this page shows none.': [
    'Sətir üzrə atribusiya yoxdur: toplu cavab onu ehtiva etmir, ona görə də bu səhifə də göstərmir.',
    'Атрибуций по строкам нет: пакетный ответ их не содержит, поэтому страница их не показывает.',
  ],
  'What a file looks like': ['Fayl necə görünür', 'Как выглядит файл'],
  'First rows of {=0}, {1} of its {2} columns.': [
    '{=0} faylının ilk sətirləri: {2} sütundan {1} sütun.',
    'Первые строки {=0}: {1} из {2} {2|столбца|столбцов|столбцов}.',
  ],
  'Demo file preview': ['Demo faylın önizləməsi', 'Предпросмотр демо-файла'],
  'Demo file, first six rows': ['Demo fayl, ilk altı sətir', 'Демо-файл, первые шесть строк'],

  // --- the upload ---------------------------------------------------------------
  Upload: ['Yükləmə', 'Загрузка'],
  'Loading the served contract…': [
    'Xidmətdəki müqavilə yüklənir…',
    'Загрузка контракта рабочей модели…',
  ],
  'The served model’s contract could not be loaded. Nothing can be scored without it.': [
    'Xidmətdəki modelin müqaviləsini yükləmək mümkün olmadı. Onsuz heç nə qiymətləndirilə bilməz.',
    'Не удалось загрузить контракт рабочей модели. Без него ничего нельзя оценить.',
  ],
  'Choose a CSV file': [
    V25_WORDS ? 'CSV faylı seç' : 'CSV faylı seçin',
    V25_WORDS ? 'Выбрать CSV-файл' : 'Выберите CSV-файл',
  ],
  'Choose a CSV file to score': [
    V25_WORDS ? 'Qiymətləndirmək üçün CSV faylı seç' : 'Qiymətləndirmək üçün CSV faylı seçin',
    V25_WORDS ? 'Выбрать CSV-файл для оценки' : 'Выберите CSV-файл для оценки',
  ],
  'Up to {0} rows, {1} columns and {2}. Columns outside the contract are ignored.': [
    '{0} sətrə, {1} sütuna və {2} həcmə qədər. Müqavilədən kənar sütunlar nəzərə alınmır.',
    'До {0} {0|строки|строк|строк}, {1} {1|столбца|столбцов|столбцов} и {2}. Столбцы вне контракта игнорируются.',
  ],
  '{0} B': ['{0} bayt', '{0} Б'],
  '{0} KB': ['{0} KB', '{0} КБ'],
  '{0} MB': ['{0} MB', '{0} МБ'],
  'Use the demo file': ['Demo fayldan istifadə et', 'Использовать демо-файл'],
  'Synthetic customers from {=0}, labels included.': [
    '{=0} qovluğundan sintetik müştərilər, etiketlər daxil.',
    'Синтетические клиенты из {=0}, с метками.',
  ],
  'Scoring sends the file to this app’s server.': [
    'Qiymətləndirmə faylı bu tətbiqin serverinə göndərir.',
    'Для оценки файл отправляется на сервер этого приложения.',
  ],
  'Score file uploads it to the API ({=0}), which checks every row against the served contract and scores it there; the file is not stored. The limits above are checked again by the server, which has the last word.':
    [
      '«Faylı qiymətləndir» onu API-yə ({=0}) yükləyir; API hər sətri xidmətdəki müqaviləyə görə yoxlayır və orada qiymətləndirir; fayl saxlanılmır. Yuxarıdakı limitləri server yenidən yoxlayır və son söz onundur.',
      '«Оценить файл» загружает его в API ({=0}), который проверяет каждую строку по рабочему контракту и оценивает её там; файл не сохраняется. Указанные выше лимиты сервер проверяет ещё раз, и последнее слово за ним.',
    ],
  'Required columns ({0})': ['Tələb olunan sütunlar ({0})', 'Обязательные столбцы ({0})'],
  'Required columns': ['Tələb olunan sütunlar', 'Обязательные столбцы'],
  Rules: ['Qaydalar', 'Правила'],
  number: ['rəqəm', 'число'],
  '{0}–{1}, whole': ['{0}–{1}, tam', '{0}–{1}, целое'],
  '{0}–{1}': ['{0}–{1}', '{0}–{1}'],

  // --- the validation panel -----------------------------------------------------
  Validation: ['Yoxlama', 'Проверка'],
  'Not sent': ['Göndərilməyib', 'Не отправлено'],
  'Waiting for a file': ['Fayl gözlənilir', 'Ожидание файла'],
  'Choose a CSV or use the demo file. Every problem in its values is listed at once, so a file can be fixed in one pass.':
    [
      'CSV seçin və ya demo fayldan istifadə edin. Dəyərlərdəki bütün problemlər birdən sadalanır, ona görə də faylı bir dəfəyə düzəltmək olar.',
      'Выберите CSV или используйте демо-файл. Все проблемы в значениях перечисляются сразу, поэтому файл можно исправить за один проход.',
    ],
  '{0} files were dropped': ['{0} fayl atıldı', 'Перетащено {0} {0|файл|файла|файлов}'],
  'Choose or drop one file at a time.': [
    'Hər dəfə bir fayl seçin və ya atın.',
    'Выбирайте или перетаскивайте по одному файлу.',
  ],
  'Reading {=0}…': ['{=0} oxunur…', 'Чтение {=0}…'],
  'The demo file could not be loaded': [
    'Demo faylı yükləmək mümkün olmadı',
    'Не удалось загрузить демо-файл',
  ],
  'The file could not be read': ['Faylı oxumaq mümkün olmadı', 'Не удалось прочитать файл'],
  'Try the demo file again, or choose a file.': [
    'Demo faylı yenidən sınayın və ya fayl seçin.',
    'Попробуйте демо-файл ещё раз или выберите файл.',
  ],
  'It may have changed or moved since it was chosen. Choose it again.': [
    'Seçildikdən sonra o dəyişmiş və ya köçürülmüş ola bilər. Onu yenidən seçin.',
    'Возможно, после выбора он изменился или был перемещён. Выберите его снова.',
  ],
  'Too large: {0}': ['Çox böyükdür: {0}', 'Слишком большой: {0}'],
  'The limit is {0}. The API refused it: split the file and score each part.': [
    'Limit: {0}. API onu rədd etdi: faylı bölün və hər hissəni ayrıca qiymətləndirin.',
    'Лимит — {0}. API отклонил файл: разделите его и оцените каждую часть.',
  ],
  'The limit is {0}. Nothing was sent: split the file and score each part.': [
    'Limit: {0}. Heç nə göndərilmədi: faylı bölün və hər hissəni ayrıca qiymətləndirin.',
    'Лимит — {0}. Ничего не отправлено: разделите файл и оцените каждую часть.',
  ],
  'Ready to score {=0}': ['{=0} qiymətləndirməyə hazırdır', '{=0} готов к оценке'],
  '{=0} at threshold {1} scores every row, or none if any value is refused. The file is not stored.':
    [
      '{=0} {1} həddində hər sətri qiymətləndirir; hər hansı dəyər rədd edilərsə, heç birini. Fayl saxlanılmır.',
      '{=0} при пороге {1} оценивает каждую строку или ни одной, если отклонено хоть одно значение. Файл не сохраняется.',
    ],
  'Scoring {=0}…': ['{=0} qiymətləndirilir…', 'Оценка {=0}…'],
  'Every value is checked, then every row is scored.': [
    'Hər dəyər yoxlanılır, sonra hər sətir qiymətləndirilir.',
    'Проверяется каждое значение, затем оценивается каждая строка.',
  ],
  'Accepted: {0} rows, {1} columns': [
    'Qəbul edildi: {0} sətir, {1} sütun',
    'Принято: {0} {0|строка|строки|строк}, {1} {1|столбец|столбца|столбцов}',
  ],
  'Every row passed the contract and was scored by the served model.': [
    'Hər sətir müqavilədən keçdi və xidmətdəki model tərəfindən qiymətləndirildi.',
    'Каждая строка прошла проверку контракта и была оценена рабочей моделью.',
  ],
  'Refused: nothing was scored': [
    'Rədd edildi: heç nə qiymətləndirilmədi',
    'Отклонено: ничего не оценено',
  ],
  'Fix every item below and choose the file again.': [
    'Aşağıdakı bütün bəndləri düzəldin və faylı yenidən seçin.',
    'Исправьте все пункты ниже и выберите файл снова.',
  ],
  'Technical detail, as the server wrote it:': [
    'Texniki təfərrüat, serverin yazdığı kimi (ingiliscə):',
    'Технические подробности, как их написал сервер (на английском):',
  ],
  Problems: ['Problemlər', 'Проблемы'],
  'and {0} more': ['və daha {0}', 'и ещё {0}'],
  'Too many files in a short time': [
    'Qısa müddətdə həddən çox fayl',
    'Слишком много файлов за короткое время',
  ],
  'Try again in a moment.': ['Bir azdan yenidən cəhd edin.', 'Повторите чуть позже.'],
  'Ready to send {=0} again': ['{=0} yenidən göndərilməyə hazırdır', '{=0} можно отправить снова'],
  'The {0} s wait the API asked for is over.': [
    'API-nin istədiyi {0} san. gözləmə bitdi.',
    'Ожидание в {0} с, которое запросил API, закончилось.',
  ],
  'Try again in {0} s.': ['{0} san. sonra yenidən cəhd edin.', 'Повторите через {0} с.'],
  'No model is being served': ['Heç bir model xidmətdə deyil', 'Ни одна модель не обслуживается'],
  'Nothing can be scored until the API serves a model.': [
    'API model təqdim edənə qədər heç nə qiymətləndirilə bilməz.',
    'Ничего нельзя оценить, пока API не начнёт обслуживать модель.',
  ],
  'No response': ['Cavab yoxdur', 'Нет ответа'],
  Error: ['Xəta', 'Ошибка'],
  'The file could not be scored': [
    'Faylı qiymətləndirmək mümkün olmadı',
    'Не удалось оценить файл',
  ],
  'The API did not answer.': ['API cavab vermədi.', 'API не ответил.'],
  'The API could not score it this time.': [
    'API bu dəfə onu qiymətləndirə bilmədi.',
    'На этот раз API не смог его оценить.',
  ],
  'The API refused the request': ['API sorğunu rədd etdi', 'API отклонил запрос'],
  'It refused the request itself, not a value in the file: any file would get the same answer.': [
    'O, fayldakı dəyəri deyil, sorğunun özünü rədd etdi: istənilən fayl eyni cavabı alardı.',
    'Отклонён сам запрос, а не значение в файле: любой файл получил бы тот же ответ.',
  ],
  'Score file': ['Faylı qiymətləndir', 'Оценить файл'],
  'Score another file': ['Başqa faylı qiymətləndir', 'Оценить другой файл'],
  'Remove file': ['Faylı sil', 'Удалить файл'],
  'Choose another file': ['Başqa fayl seçin', 'Выбрать другой файл'],
  Notes: ['Qeydlər', 'Примечания'],

  // --- the results --------------------------------------------------------------
  'Results summary': ['Nəticələrin xülasəsi', 'Сводка результатов'],
  'Rows scored': ['Qiymətləndirilmiş sətirlər', 'Оценено строк'],
  'every row, blank lines skipped': [
    'hər sətir, boş sətirlər buraxılıb',
    'каждая строка, пустые пропущены',
  ],
  'Flagged at {0}': ['{0} həddində işarələnib', 'Отмечено при {0}'],
  '{0} of the file': ['fayldan {0}', '{0} от файла'],
  'Mean probability': ['Orta ehtimal', 'Средняя вероятность'],
  'expected churners {0}': ['gözlənilən ayrılanlar {0}', 'ожидаемо уйдут {0}'],
  'Monthly charges at risk': ['Risk altındakı aylıq ödənişlər', 'Ежемесячные платежи под риском'],
  '{0} / mo': ['{0} / ay', '{0} / мес.'],
  'Expected: Σ probability × monthly charges, assuming each row is a current customer': [
    'Gözlənilən: Σ ehtimal × aylıq ödəniş; hər sətrin cari müştəri olduğu fərz edilir',
    'Ожидаемое: Σ вероятность × месячный платёж, если считать каждую строку текущим клиентом',
  ],
  'By band': ['Diapazona görə', 'По диапазонам'],
  'Rows by band': ['Diapazonlar üzrə sətirlər', 'Строки по диапазонам'],
  'On this file’s own labels': ['Bu faylın öz etiketləri üzrə', 'По собственным меткам файла'],
  'Not compared': ['Müqayisə edilməyib', 'Не сравнивалось'],
  '{0} labelled {0|row|rows}.': ['Etiketli sətirlər: {0}.', 'Строк с метками: {0}.'],
  '{0} labelled {0|row|rows}, {1} held-out test {1|customer|customers} left out.': [
    'Etiketli sətirlər: {0}; test hissəsindən {1} müştəri kənarda saxlanılıb.',
    'Строк с метками: {0}; не учтено клиентов отложенной тестовой выборки: {1}.',
  ],
  'Not a performance estimate.': ['Keyfiyyət qiyməti deyil.', 'Это не оценка качества.'],
  // Precision and recall by their usual symbols, kept in every language, like F1.
  'P {0} · R {1}': ['P {0} · R {1}', 'P {0} · R {1}'],
  'Scored rows': ['Qiymətləndirilmiş sətirlər', 'Оценённые строки'],
  '{=0} · {1} · scored at {=2}': [
    '{=0} · {1} · qiymətləndirmə vaxtı {=2}',
    '{=0} · {1} · оценено в {=2}',
  ],
  'SYNTHETIC DEMO FILE': ['SİNTETİK DEMO FAYL', 'СИНТЕТИЧЕСКИЙ ДЕМО-ФАЙЛ'],
  'Every row is scored, duplicates included, and keeps its 0-based position among the file’s data rows: a refusal’s data row 1 is row 0 here.':
    [
      'Hər sətir, təkrarlar daxil olmaqla, qiymətləndirilir və faylın məlumat sətirləri arasında 0-dan başlayan mövqeyini saxlayır: rədd cavabındakı 1-ci məlumat sətri burada 0-cı sətirdir.',
      'Оценивается каждая строка, включая дубликаты, и сохраняет свою позицию среди строк данных файла с отсчётом от 0: строка данных 1 в отказе — здесь строка 0.',
    ],
  'Rows shown': ['Göstərilən sətirlər', 'Показано строк'],
  'All rows': ['Bütün sətirlər', 'Все строки'],
  Flagged: ['İşarələnib', 'Отмечены'],
  'Scored CSV': ['Qiymətləndirilmiş CSV', 'Оценённый CSV'],
  'No row is flagged': ['Heç bir sətir işarələnməyib', 'Ни одна строка не отмечена'],
  'Show all rows': ['Bütün sətirləri göstər', 'Показать все строки'],
  'Nothing in this file reaches the {0} threshold.': [
    'Bu faylda heç bir sətir {0} həddinə çatmır.',
    'В этом файле ничто не достигает порога {0}.',
  ],
  'No rows': ['Sətir yoxdur', 'Нет строк'],
  'Showing {0}–{1} of {2}': ['{2} sətirdən {0}–{1}', 'Показаны {0}–{1} из {2}'],
  'Showing {0}–{1} of {2} flagged': [
    '{2} işarələnmiş sətirdən {0}–{1}',
    'Показаны {0}–{1} из {2} отмеченных',
  ],
  '{0} · {=1} mo': ['{0} · {=1} ay', '{0} · {=1} мес.'],
  Row: ['Sətir', 'Строка'],
  Customer: ['Müştəri', 'Клиент'],
  Probability: ['Ehtimal', 'Вероятность'],
  Band: ['Diapazon', 'Диапазон'],
  Profile: ['Profil', 'Профиль'],
  Monthly: ['Aylıq', 'В месяц'],
  Label: ['Etiket', 'Метка'],
  withheld: ['gizlədilib', 'скрыт'],
  Yes: ['Bəli', 'Да'],
  No: ['Xeyr', 'Нет'],
};

/**
 * Fixed sentences the batch endpoint sends (``api/dashboard.py``,
 * ``models/predict.py``), shown translated when the API sent exactly this
 * English. A sentence that names a column (``Churn``, ``tenure``, an add-on's
 * values) is left out: it is shown as the API wrote it, marked as English.
 */
export const BATCH_SERVER: Messages = {
  'A rate needs at least 20 labelled rows.': [
    'Göstərici üçün ən azı 20 etiketli sətir lazımdır.',
    'Для показателя нужно не менее 20 строк с метками.',
  ],
  'No labelled customer was flagged, so precision is not defined.': [
    'Etiketli müştərilərdən heç biri işarələnməyib, ona görə də dəqiqlik müəyyən deyil.',
    'Ни один клиент с меткой не отмечен, поэтому точность не определена.',
  ],
  'No labelled customer churned, so recall is not defined.': [
    'Etiketli müştərilərdən heç biri ayrılmayıb, ona görə də tamlıq müəyyən deyil.',
    'Ни один клиент с меткой не ушёл, поэтому полнота не определена.',
  ],
  'No labelled customer was flagged or churned, so neither rate is defined.': [
    'Etiketli müştərilərdən heç biri işarələnməyib və ya ayrılmayıb, ona görə də heç bir göstərici müəyyən deyil.',
    'Ни один клиент с меткой не отмечен и не ушёл, поэтому ни один показатель не определён.',
  ],
  'The dataset is not available, so customers from the held-out test partition could not be told apart. Labels are not compared or shown.':
    [
      'Məlumat dəsti əlçatan deyil, ona görə də test hissəsinin müştərilərini ayırd etmək mümkün olmadı. Etiketlər müqayisə edilmir və göstərilmir.',
      'Набор данных недоступен, поэтому клиентов отложенной тестовой выборки отличить нельзя. Метки не сравниваются и не показываются.',
    ],
  'This demo holds no dataset, so customers from the held-out test partition could not be told apart. Labels are not compared or shown.':
    [
      'Bu demoda məlumat dəsti yoxdur, ona görə də test hissəsinin müştərilərini ayırd etmək mümkün olmadı. Etiketlər müqayisə edilmir və göstərilmir.',
      'В этом демо нет набора данных, поэтому клиентов отложенной тестовой выборки отличить нельзя. Метки не сравниваются и не показываются.',
    ],
  'Comma-separated UTF-8 with one header row; names match exactly, case included.': [
    'Vergüllə ayrılmış UTF-8, bir başlıq sətri ilə; adlar böyük-kiçik hərf daxil dəqiq uyğun gəlməlidir.',
    'UTF-8 с запятой в качестве разделителя и одной строкой заголовка; имена совпадают точно, с учётом регистра.',
  ],
  'No data row has more fields than the header; missing trailing fields read as blank.': [
    'Heç bir məlumat sətrində başlıqdan çox sahə olmamalıdır; sondakı çatışmayan sahələr boş sayılır.',
    'Ни в одной строке данных полей не больше, чем в заголовке; недостающие поля в конце считаются пустыми.',
  ],
  'A file with any problem is not scored; the problems in its values are all listed.': [
    'Hər hansı problemi olan fayl qiymətləndirilmir; dəyərlərindəki bütün problemlər sadalanır.',
    'Файл с любой проблемой не оценивается; все проблемы в его значениях перечисляются.',
  ],
  'Every data row is scored in file order, duplicates included.': [
    'Hər məlumat sətri, təkrarlar daxil olmaqla, fayldakı sıra ilə qiymətləndirilir.',
    'Каждая строка данных оценивается в порядке файла, включая дубликаты.',
  ],
  'Blank lines are skipped, and a refusal counts data rows from 1.': [
    'Boş sətirlər buraxılır; rədd cavabında məlumat sətirləri 1-dən sayılır.',
    'Пустые строки пропускаются, а в отказе строки данных считаются с 1.',
  ],
};

/** The batch page's ``t``: its own words first, then the shared ones. */
export const t = translator(BATCH, SHARED);
