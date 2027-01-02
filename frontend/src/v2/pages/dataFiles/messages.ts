/**
 * The words of the seven files' Data Hub (V2.5, release 2) in Azerbaijani and Russian, as the
 * accepted design says them where it has them. File, field and column names are never translated.
 * ``DATA_FILES_SERVER`` holds what the server writes, matched exactly.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { DATAHUB } from '../dataHub/messages';

export const DATA_FILES: Messages = {
  // --- the page and its parts ---
  'Check your own files, linked by account ID. The other pages keep showing the demo data.': [
    'Öz fayllarınızı yoxlayın, onlar hesab ID-⁠si ilə əlaqələndirilir. Digər səhifələr demo məlumatlarını göstərməyə davam edir.',
    'Проверьте свои файлы — они связываются по ID аккаунта. Остальные страницы по-прежнему показывают демо-данные.',
  ],
  Files: ['Fayllar', 'Файлы'],
  'Check result': ['Yoxlamanın nəticəsi', 'Результат проверки'],
  'What it supports': ['Nəyə imkan verir', 'Что можно сделать'],
  'Tables and links': ['Cədvəllər və əlaqələr', 'Таблицы и связи'],
  '{0} required, {1} optional': [
    '{0} məcburi, {1} istəyə görə',
    '{0} обязательных, {1} необязательных',
  ],
  '{0} {0|check|checks}': ['{0} yoxlama', '{0} {0|проверка|проверки|проверок}'],
  '{0} {0|analysis|analyses}': ['{0} təhlil', '{0} {0|анализ|анализа|анализов}'],
  '{0} {0|file|files}': ['{0} fayl', '{0} {0|файл|файла|файлов}'],
  '{0} {0|row|rows}': ['{0} sətir', '{0} {0|строка|строки|строк}'],
  'Data Hub sections': ['Məlumat mərkəzinin bölmələri', 'Разделы «Центра данных»'],
  '{0} to {1}': ['{0} – {1}', '{0} – {1}'],
  '{0} and {1}': ['{0} və {1}', '{0} и {1}'],
  // --- files: where they come in ---
  'Add several files at once': [
    'Bir neçə faylı birdən əlavə et',
    'Добавить несколько файлов сразу',
  ],
  'Drop the CSV files here, or choose them': [
    'CSV fayllarını buraya atın və ya seçin',
    'Перетащите CSV-файлы сюда или выберите их',
  ],
  'Files are matched by name, such as {0}. One header row, UTF-8, comma-separated.': [
    'Fayllar adına görə tanınır, məsələn, {0}. Bir başlıq sətri, UTF-8, vergüllə ayrılmış.',
    'Файлы распознаются по имени, например {0}. Одна строка заголовков, UTF-8, разделитель — запятая.',
  ],
  'Choose one or more CSV files': [
    'CSV fayllarını seç: bir və ya bir neçə',
    'Выберите один или несколько CSV-файлов',
  ],
  'Files are read in memory, checked and discarded. Together at most {0} MB. Use synthetic or test data only.':
    [
      'Fayllar yaddaşda oxunur, yoxlanılır və silinir. Birlikdə ən çoxu {0} MB. Yalnız sintetik və ya test məlumatından istifadə edin.',
      'Файлы читаются в памяти, проверяются и удаляются. Вместе не больше {0} МБ. Используйте только синтетические или тестовые данные.',
    ],
  '{0} was not added: it is not a CSV file.': [
    '{0} əlavə edilmədi: bu, CSV faylı deyil.',
    '{0} не добавлен: это не CSV-файл.',
  ],
  '{0} was not added: its name is not one of the seven. Rename it, or choose it in the row of its file below.':
    [
      '{0} əlavə edilmədi: adı yeddi fayldan heç birinə uyğun gəlmir. Adını dəyişin və ya onu aşağıda öz sətrində seçin.',
      '{0} не добавлен: такого имени нет среди семи. Переименуйте файл или выберите его ниже, в строке нужного файла.',
    ],
  'Two files named {0} came together, so neither was added. Choose one of them.': [
    '{0} adlı iki fayl birlikdə gəldi, ona görə heç biri əlavə edilmədi. Onlardan birini seçin.',
    'Пришли сразу два файла с именем {0}, поэтому не добавлен ни один. Выберите один из них.',
  ],
  'This file is already here as {0}, so it was not added as {1}.': [
    'Bu fayl artıq {0} kimi buradadır, ona görə {1} kimi əlavə edilmədi.',
    'Этот файл уже добавлен как {0}, поэтому как {1} он не добавлен.',
  ],
  'Nothing was added: together the files would be {0} MB, and the limit is {1} MB.': [
    'Heç nə əlavə edilmədi: fayllar birlikdə {0} MB olardı, hədd isə {1} MB-dır.',
    'Ничего не добавлено: вместе файлы заняли бы {0} МБ, а предел — {1} МБ.',
  ],
  'The example is closed. From here on only your own files are checked.': [
    'Nümunə bağlandı. Bundan sonra yalnız öz fayllarınız yoxlanılır.',
    'Пример закрыт. Дальше проверяются только ваши файлы.',
  ],
  'Your own files were let go. The example stands alone.': [
    'Öz fayllarınız buraxıldı. İndi yalnız nümunə göstərilir.',
    'Ваши файлы убраны. Теперь показан только пример.',
  ],
  '{0} was removed.': ['{0} çıxarıldı.', '{0} убран.'],
  // --- files: how far the reader is ---
  'Where you are': ['Hazırkı vəziyyət', 'Где вы сейчас'],
  '{0} of {1} files added': [
    'Əlavə edilib: {0}, cəmi {1} fayl',
    'Добавлено {0} из {1} {1|файла|файлов|файлов}',
  ],
  'The seven example files are checked.': [
    'Yeddi nümunə faylı yoxlanılıb.',
    'Семь файлов-примеров проверены.',
  ],
  'Add the two required files to begin.': [
    'Başlamaq üçün iki məcburi faylı əlavə edin.',
    'Чтобы начать, добавьте два обязательных файла.',
  ],
  'One required file is missing: {0}.': [
    'Bir məcburi fayl çatmır: {0}.',
    'Не хватает одного обязательного файла: {0}.',
  ],
  'Both required files are here.': [
    'Hər iki məcburi fayl var.',
    'Оба обязательных файла на месте.',
  ],
  'Checking the files.': ['Fayllar yoxlanılır.', 'Проверка файлов.'],
  'All seven files are here.': ['Yeddi faylın hamısı var.', 'Все семь файлов на месте.'],
  'Add the rest for the full check.': [
    'Tam yoxlama üçün qalanlarını da əlavə edin.',
    'Добавьте остальные для полной проверки.',
  ],
  'The files were not checked.': ['Fayllar yoxlanılmadı.', 'Файлы не проверены.'],
  'There is no result until each of them can be read.': [
    'Hər ikisi oxunmayınca nəticə olmur.',
    'Результата не будет, пока оба не прочитаны.',
  ],
  'Two checks need your choice.': [
    'İki yoxlama sizin seçiminizi gözləyir.',
    'Две проверки ждут вашего выбора.',
  ],
  'One check needs your choice.': [
    'Bir yoxlama sizin seçiminizi gözləyir.',
    'Одна проверка ждёт вашего выбора.',
  ],
  'Both choices are made.': ['Hər iki seçim edilib.', 'Оба выбора сделаны.'],
  'The choice is made.': ['Seçim edilib.', 'Выбор сделан.'],
  'See the check result': ['Yoxlamanın nəticəsinə bax', 'Посмотреть результат проверки'],
  'Discard the files': ['Faylları sil', 'Удалить файлы'],
  'Use the seven example files': [
    'Yeddi nümunə faylından istifadə et',
    'Взять семь файлов-примеров',
  ],
  'The example files are the demo data itself.': [
    'Nümunə faylları elə demo məlumatlarının özüdür.',
    'Файлы-примеры — это и есть демо-данные.',
  ],
  'Download a small part of them to try': [
    'Sınamaq üçün onların kiçik hissəsini endir',
    'Скачать небольшую часть, чтобы попробовать',
  ],
  // --- files: the seven ---
  'Seven files': ['Yeddi fayl', 'Семь файлов'],
  'Two are required. Add the others when you have them.': [
    'İkisi məcburidir. Qalanlarını əlinizdə olanda əlavə edin.',
    'Два обязательны. Остальные добавьте, когда они у вас будут.',
  ],
  Waiting: ['Gözləyir', 'Ожидает'],
  Matched: ['Uyğundur', 'Подходит'],
  'Your choice': ['Seçiminiz lazımdır', 'Нужен ваш выбор'],
  'To fix': ['Düzəltmək lazımdır', 'Нужно исправить'],
  Added: ['Əlavə edilib', 'Добавлен'],
  Checking: ['Yoxlanılır', 'Проверка'],
  'Seven files and their state': ['Yeddi fayl və onların vəziyyəti', 'Семь файлов и их состояние'],
  File: ['Fayl', 'Файл'],
  State: ['Vəziyyət', 'Состояние'],
  'What was found': ['Nə tapılıb', 'Что найдено'],
  'What it unlocks': ['Nəyə imkan verir', 'Для чего нужен'],
  Choose: ['Seç', 'Выбрать'],
  Required: ['Məcburi', 'Обязательный'],
  Optional: ['İstəyə görə', 'Необязательный'],
  'Not added yet.': ['Hələ əlavə edilməyib.', 'Ещё не добавлен.'],
  'Checking the file.': ['Fayl yoxlanılır.', 'Проверка файла.'],
  'It is checked once both required files are here.': [
    'Hər iki məcburi fayl olanda yoxlanılacaq.',
    'Проверится, когда будут оба обязательных файла.',
  ],
  '{0} {0|row|rows}. Every other file links to it.': [
    '{0} sətir. Bütün digər fayllar ona bağlanır.',
    '{0} {0|строка|строки|строк}. С ним связаны все остальные файлы.',
  ],
  '{0} {0|row|rows}. Every row has a known account.': [
    '{0} sətir. Bütün sətirlərin hesabı məlumdur.',
    '{0} {0|строка|строки|строк}. У каждой строки известен аккаунт.',
  ],
  '{0} {0|row|rows}. {1} of rows have a known account.': [
    '{0} sətir. Sətirlərin {1} hissəsinin hesabı məlumdur.',
    '{0} {0|строка|строки|строк}. Аккаунт известен у {1} строк.',
  ],
  '{0} {0|row|rows}. {1} {1|date is|dates are} not in the standard format.': [
    '{0} sətir. {1} tarix standart formatda deyil.',
    '{0} {0|строка|строки|строк}. Дат не в стандартном формате: {1}.',
  ],
  '{0} {0|row|rows}. {1} {1|amount is|amounts are} negative.': [
    '{0} sətir. {1} məbləğ mənfidir.',
    '{0} {0|строка|строки|строк}. Отрицательных сумм: {1}.',
  ],
  'Some required fields have no column yet.': [
    'Bəzi məcburi sahələrin hələ sütunu yoxdur.',
    'Для некоторых обязательных полей ещё нет столбца.',
  ],
  'Its rows name accounts that are not in accounts.': [
    'Sətirlərindəki hesablar accounts.csv faylında yoxdur.',
    'Аккаунтов из его строк нет в accounts.csv.',
  ],
  'No row of it can be used.': [
    'Heç bir sətri istifadə oluna bilmir.',
    'Ни одну его строку нельзя использовать.',
  ],
  'See what to fix': ['Nəyi düzəltmək lazımdır', 'Что исправить'],
  'See what to fix in {0}': ['Nəyi düzəltmək lazımdır: {0}', 'Что исправить: {0}'],
  'Make the choice': ['Seçim et', 'Сделать выбор'],
  'Make the choice for {0}': ['Seçim et: {0}', 'Сделать выбор: {0}'],
  'Unlocks:': ['Nə verir:', 'Что даёт:'],
  Everything: ['Hər şey', 'Всё'],
  'Everything. With accounts alone: Cohorts': [
    'Hər şey. Yalnız «accounts.csv» ilə: Kohortlar',
    'Всё. Только вместе с accounts.csv: «Когорты»',
  ],
  'Three rules about use': ['İstifadə ilə bağlı üç qayda', 'Три правила об использовании'],
  'The rule about a late payment': ['Gecikmiş ödəniş qaydası', 'Правило о просрочке платежа'],
  'Checked. No page uses it yet.': [
    'Yoxlanılır. Hələ heç bir səhifə ondan istifadə etmir.',
    'Проверяется. Пока ни одна страница его не использует.',
  ],
  Replace: ['Dəyiş', 'Заменить'],
  'Replace {0}': ['Dəyiş: {0}', 'Заменить {0}'],
  'Choose file': ['Fayl seç', 'Выбрать файл'],
  'Choose {0}': ['Seç: {0}', 'Выбрать {0}'],
  'Remove {0}': ['Çıxar: {0}', 'Убрать {0}'],
  'One file of account snapshots': [
    'Hesab vəziyyətlərindən ibarət bir fayl',
    'Один файл со срезами аккаунтов',
  ],
  'A file with one row for each account and date has its own check, apart from the seven.': [
    'Hər hesab və tarix üçün bir sətri olan faylın yeddi fayldan ayrı, öz yoxlaması var.',
    'Для файла, где на каждый аккаунт и дату приходится одна строка, есть своя проверка, отдельно от семи.',
  ],
  'Check one file': ['Bir faylı yoxla', 'Проверить один файл'],
  'Back to the seven files': ['Yeddi fayla qayıt', 'Назад к семи файлам'],
  // --- a check that could not be made ---
  'Together the files are larger than {0} MB. Nothing was checked.': [
    'Fayllar birlikdə {0} MB-dan böyükdür. Heç nə yoxlanılmadı.',
    'Вместе файлы больше {0} МБ. Ничего не проверено.',
  ],
  'Together the files have more than {0} rows. Check a smaller part of them.': [
    'Fayllarda birlikdə {0} sətirdən çox var. Onların daha kiçik hissəsini yoxlayın.',
    'Вместе в файлах больше {0} строк. Проверьте их меньшую часть.',
  ],
  'The server could not read these files.': [
    'Server bu faylları oxuya bilmədi.',
    'Сервер не смог прочитать эти файлы.',
  ],
  'The files could not be checked. The server may be unreachable.': [
    'Faylları yoxlamaq mümkün olmadı. Server əlçatmaz ola bilər.',
    'Не удалось проверить файлы. Возможно, сервер недоступен.',
  ],
  'No file has been added': ['Heç bir fayl əlavə edilməyib', 'Ни один файл не добавлен'],
  'Start with accounts and subscriptions. Both need the account ID, so that their rows can be linked.':
    [
      'Hesablar və abunələrdən başlayın. Sətirləri əlaqələndirmək üçün hər ikisində hesab ID-⁠si olmalıdır.',
      'Начните с аккаунтов и подписок. В обоих файлах нужен ID аккаунта, чтобы строки можно было связать.',
    ],
  'Add the first file': ['İlk faylı əlavə et', 'Добавить первый файл'],
  'There is no result yet.': ['Hələ nəticə yoxdur.', 'Результата пока нет.'],
  'Still needed: {0}.': ['Hələ lazımdır: {0}.', 'Ещё нужны: {0}.'],
  'To fix first: {0}.': ['Əvvəl bunu düzəldin: {0}.', 'Сначала исправьте: {0}.'],
  'Back to the files': ['Fayllara qayıt', 'Назад к файлам'],
  // --- the check result ---
  Verdict: ['Nəticə', 'Вывод'],
  'Ready for cohorts.': ['Kohortlar üçün hazırdır.', 'Готово для когорт.'],
  'Cohorts are possible, with care.': [
    'Kohortlar mümkündür, amma ehtiyatla.',
    'Когорты возможны, но с осторожностью.',
  ],
  'Not enough for cohorts.': ['Kohortlar üçün kifayət deyil.', 'Для когорт не хватает данных.'],
  'Date order': ['Tarixin sırası', 'Порядок в дате'],
  'Negative invoices': ['Mənfi hesab-fakturalar', 'Отрицательные счета'],
  'Date order: day first': ['Tarixin sırası: əvvəl gün', 'Порядок в дате: сначала день'],
  'Date order: month first': ['Tarixin sırası: əvvəl ay', 'Порядок в дате: сначала месяц'],
  'Negative invoices: treat as refund': [
    'Mənfi hesab-fakturalar: geri qaytarılma say',
    'Отрицательные счета: считать возвратом',
  ],
  'Negative invoices: set aside': [
    'Mənfi hesab-fakturalar: kənara qoy',
    'Отрицательные счета: отложить',
  ],
  'Discard now': ['İndi sil', 'Удалить сейчас'],
  'Open {0}': ['{0}: aç', 'Открыть {0}'],
  '{0} could not be read.': ['{0} oxuna bilmədi.', '{0} не удалось прочитать.'],
  'Some required fields of {0} have no column yet.': [
    '{0} faylında bəzi məcburi sahələrin hələ sütunu yoxdur.',
    'В файле {0} для некоторых обязательных полей ещё нет столбца.',
  ],
  'No row of {0} can be used.': [
    '{0} faylının heç bir sətri istifadə oluna bilmir.',
    'Ни одну строку файла {0} нельзя использовать.',
  ],
  '{0} does not link: its column {1} holds other IDs than accounts.csv.': [
    '{0} bağlanmır: onun {1} sütunundakı ID-⁠lər accounts.csv-⁠dəki ID-⁠lərdən fərqlidir.',
    '{0} не связывается: в его столбце {1} другие ID, не те, что в accounts.csv.',
  ],
  'The IDs of accounts.csv are in its column {0}: read the account from there.': [
    'accounts.csv-⁠dəki ID-⁠lər onun {0} sütunundadır: hesabı oradan oxuyun.',
    'ID из accounts.csv стоят в его столбце {0}: читайте аккаунт оттуда.',
  ],
  'These IDs are in the column {0} of accounts.csv: read account_id from there.': [
    'Bu ID-⁠lər accounts.csv faylının {0} sütunundadır: account_id sahəsini oradan oxuyun.',
    'Эти ID стоят в столбце {0} файла accounts.csv: читайте account_id оттуда.',
  ],
  'No column of the two files holds the same IDs.': [
    'İki faylın heç bir sütununda eyni ID-⁠lər yoxdur.',
    'Ни в одном столбце двух файлов нет одинаковых ID.',
  ],
  'Key figures': ['Əsas göstəricilər', 'Ключевые показатели'],
  'Rows read': ['Oxunan sətirlər', 'Прочитано строк'],
  'Linked tables': ['Əlaqəli cədvəllər', 'Связанные таблицы'],
  'Weeks of history': ['Tarixçə, həftə', 'Недель истории'],
  'Problems found': ['Tapılan problemlər', 'Найдено проблем'],
  'across all files': ['bütün fayllarda', 'во всех файлах'],
  'joined by account ID': ['hesab ID-⁠si ilə bağlanıb', 'связаны по ID аккаунта'],
  'by {0} {0|check|checks}': ['{0} yoxlama ilə', 'по {0} {0|проверке|проверкам|проверкам}'],
  'Open a row to see why the problem matters for the analysis.': [
    'Problemin analiz üçün niyə vacib olduğunu görmək üçün sətri açın.',
    'Откройте строку, чтобы узнать, почему проблема важна для анализа.',
  ],
  'Data checks': ['Məlumat yoxlamaları', 'Проверки данных'],
  Check: ['Yoxlama', 'Проверка'],
  Tables: ['Cədvəllər', 'Таблицы'],
  Found: ['Tapılıb', 'Найдено'],
  Handling: ['Nə edilir', 'Что делается'],
  Explanation: ['İzah', 'Объяснение'],
  '{0}: why it matters': ['{0}: niyə vacibdir', '{0}: почему это важно'],
  'Not checked. Needs {0}.': ['Yoxlanılmayıb. Lazımdır: {0}.', 'Не проверено. Нужно: {0}.'],
  'Not checked: {0} could not be used.': [
    'Yoxlanılmayıb: {0} istifadə oluna bilmədi.',
    'Не проверено: {0} не удалось использовать.',
  ],
  'Without the rows that wait for your choice.': [
    'Seçiminizi gözləyən sətirlər sayılmır.',
    'Без строк, которые ждут вашего выбора.',
  ],
  'Dates not written as YYYY-MM-DD': [
    'YYYY-MM-DD şəklində yazılmayan tarixlər',
    'Даты не в формате YYYY-MM-DD',
  ],
  'A date such as 03/04 can be read as 3 April or as 4 March. A wrong reading moves the start or end of a subscription, and with it the month in which a customer is counted as leaving.':
    [
      '03/04 kimi tarixi 3 aprel də, 4 mart da oxumaq olar. Səhv oxunuş abunənin başlanğıcını və ya sonunu, onunla birlikdə də müştərinin ayrılmış sayıldığı ayı dəyişir.',
      'Дату вида 03/04 можно прочитать и как 3 апреля, и как 4 марта. Ошибка сдвигает начало или конец подписки, а с ними и месяц, в котором клиент считается ушедшим.',
    ],
  'Negative invoice amounts': ['Hesab-fakturada mənfi məbləğlər', 'Отрицательные суммы в счетах'],
  'A negative amount can be a refund or an entry mistake. As a refund it lowers what the customer paid; set aside, it changes nothing.':
    [
      'Mənfi məbləğ geri qaytarılma və ya yazı səhvi ola bilər. Geri qaytarılma sayılsa, müştərinin ödədiyi azalır; kənara qoyulsa, heç nə dəyişmir.',
      'Отрицательная сумма может быть возвратом или опечаткой. Если считать её возвратом, уменьшится то, что заплатил клиент; если отложить, ничего не изменится.',
    ],
  'Exact duplicate rows': ['Tam təkrarlanan sətirlər', 'Полностью повторяющиеся строки'],
  'A row counted twice doubles its usage, invoice or ticket. One copy is kept and the exact repeats are removed.':
    [
      'İki dəfə sayılan sətir istifadəni, hesab-fakturanı və ya müraciəti ikiqat artırır. Bir nüsxə saxlanılır, tam təkrarlar silinir.',
      'Строка, посчитанная дважды, удваивает использование, счёт или обращение. Одна копия остаётся, точные повторы удаляются.',
    ],
  'Rows whose account is not in accounts': [
    'Hesabı accounts.csv faylında olmayan sətirlər',
    'Строки, аккаунта которых нет в accounts.csv',
  ],
  'A ticket or invoice with no known account cannot be tied to a customer, so it cannot say anything about who stays or leaves.':
    [
      'Hesabı məlum olmayan müraciəti və ya hesab-fakturanı müştəriyə bağlamaq olmur, ona görə də kimin qalıb kimin ayrıldığı barədə heç nə demir.',
      'Обращение или счёт с неизвестным аккаунтом нельзя привязать к клиенту, поэтому о том, кто остаётся или уходит, они ничего не говорят.',
    ],
  'Tickets resolved before they were opened': [
    'Açılmamışdan əvvəl həll edilmiş müraciətlər',
    'Обращения, решённые раньше, чем открыты',
  ],
  'The time to resolve would be negative. The ticket still counts as a ticket, but its resolution time is not used.':
    [
      'Həll müddəti mənfi çıxardı. Müraciətin özü sayılır, amma həll müddəti istifadə olunmur.',
      'Время решения получилось бы отрицательным. Само обращение учитывается, а время его решения — нет.',
    ],
  'More active users than any seat count allows': [
    'Yer sayının imkan verdiyindən çox aktiv istifadəçi',
    'Активных пользователей больше, чем позволяет число мест',
  ],
  'More active users than any seat count allows would make an account look far healthier than it is. These rows are not used.':
    [
      'Yer sayının imkan verdiyindən çox aktiv istifadəçi hesabı olduğundan qat-qat yaxşı göstərərdi. Bu sətirlər istifadə olunmur.',
      'Если активных пользователей больше, чем позволяет число мест, аккаунт выглядит намного благополучнее, чем есть. Такие строки не используются.',
    ],
  'Invoice currency differs from the account': [
    'Hesab-fakturanın valyutası hesabınkından fərqlidir',
    'Валюта счёта отличается от валюты аккаунта',
  ],
  'An invoice in another currency cannot be compared with the account’s own MRR, and currencies are never converted or added here.':
    [
      'Başqa valyutadakı hesab-fakturanı hesabın öz MRR-⁠i ilə müqayisə etmək olmur, valyutalar isə burada heç vaxt çevrilmir və toplanmır.',
      'Счёт в другой валюте нельзя сравнить с MRR аккаунта, а валюты здесь никогда не пересчитываются и не складываются.',
    ],
  'Country written in more than one way': [
    'Ölkənin adı müxtəlif cür yazılıb',
    'Страна записана по-разному',
  ],
  'The same country written in several ways would split one group into several. The spellings are translated to one name.':
    [
      'Eyni ölkənin müxtəlif yazılışları bir qrupu bir neçə yerə bölərdi. Yazılışlar bir ada gətirilir.',
      'Одна страна, записанная по-разному, разбила бы одну группу на несколько. Все варианты приводятся к одному названию.',
    ],
  'Negative session counts': ['Mənfi sessiya sayları', 'Отрицательное число сессий'],
  'A count of sessions cannot be below zero. The true value is unknown, so the row is not used.': [
    'Sessiya sayı sıfırdan az ola bilməz. Əsl qiymət məlum deyil, ona görə sətir istifadə olunmur.',
    'Число сессий не может быть меньше нуля. Настоящее значение неизвестно, поэтому строка не используется.',
  ],
  'Segment missing': ['Seqment göstərilməyib', 'Не указан сегмент'],
  'The account stays in every total, but it cannot be placed in SMB, Mid-Market or Enterprise.': [
    'Hesab bütün yekunlarda qalır, amma onu kiçik, orta və ya iri biznesə aid etmək olmur.',
    'Аккаунт остаётся во всех итогах, но отнести его к малому, среднему или крупному бизнесу нельзя.',
  ],
  'NPS score outside {0} to {1}': [
    '{0}–{1} aralığından kənar NPS balı',
    'Оценка NPS вне диапазона {0}–{1}',
  ],
  'NPS is asked on a scale of {0} to {1}. A score outside it has no meaning, so it is not used.': [
    'NPS {0}–{1} şkalası ilə soruşulur. Ondan kənar balın mənası yoxdur, ona görə istifadə olunmur.',
    'NPS измеряется по шкале {0}–{1}. Оценка вне её не имеет смысла и не используется.',
  ],
  'Subscriptions that end before they start': [
    'Başlamamışdan əvvəl bitən abunələr',
    'Подписки, которые заканчиваются раньше, чем начинаются',
  ],
  'The length of such a subscription would be negative, so it cannot be used to measure how long customers stay.':
    [
      'Belə abunənin müddəti mənfi çıxardı, ona görə müştərilərin nə qədər qaldığını ölçməyə yaramır.',
      'Длительность такой подписки получилась бы отрицательной, поэтому измерять по ней, как долго остаются клиенты, нельзя.',
    ],
  'Of these {0} {0|date|dates}, {1} can only be read with the day first and {2} only with the month first. {3} can be read either way.':
    [
      'Bu {0} tarixdən {1} yalnız əvvəl gün, {2} isə yalnız əvvəl ay kimi oxuna bilər. {3} hər iki cür oxunur.',
      'Из этих дат ({0}) {1} можно прочитать только с днём впереди и {2} только с месяцем впереди. {3} читаются и так, и так.',
    ],
  '{0} are no date in either order.': [
    '{0} heç bir sıra ilə tarix deyil.',
    '{0} не являются датой ни в каком порядке.',
  ],
  'Day first': ['Əvvəl gün', 'Сначала день'],
  'Month first': ['Əvvəl ay', 'Сначала месяц'],
  'Treat as refund': ['Geri qaytarılma say', 'Считать возвратом'],
  'Set aside': ['Kənara qoy', 'Отложить'],
  Removed: ['Silinib', 'Удалены'],
  'Time ignored': ['Vaxt nəzərə alınmır', 'Время не учитывается'],
  Translated: ['Vahid ada çevrilib', 'Приведено к одному названию'],
  'Kept as unknown': ['Naməlum kimi saxlanılıb', 'Оставлено как «неизвестно»'],
  // --- each file by itself ---
  'Each file by itself': ['Hər fayl ayrıca', 'Каждый файл отдельно'],
  'Its rows, its columns, what was set aside and why.': [
    'Sətirləri, sütunları, nəyin və niyə kənara qoyulduğu.',
    'Его строки, столбцы, что отложено и почему.',
  ],
  'Every row can be used': ['Bütün sətirlər istifadə olunur', 'Можно использовать все строки'],
  'Some rows cannot be used': ['Bəzi sətirlər istifadə olunmur', 'Часть строк нельзя использовать'],
  'No row can be used': ['Heç bir sətir istifadə olunmur', 'Ни одну строку нельзя использовать'],
  'Required fields to map': ['Məcburi sahələri uyğunlaşdırın', 'Сопоставьте обязательные поля'],
  'Read, not linked yet': ['Oxunub, hələ bağlanmayıb', 'Прочитан, ещё не связан'],
  'Not read': ['Oxunmayıb', 'Не прочитан'],
  'Not linked': ['Bağlanmır', 'Не связан'],
  'Set aside, rows': ['Kənara qoyulan', 'Отложено'],
  'Waiting for your choice': ['Seçiminizi gözləyir', 'Ждут вашего выбора'],
  'Exact repeats removed': ['Silinən tam təkrarlar', 'Удалённые точные повторы'],
  '{0} of {1} {1|row|rows} can be used': [
    '{1} sətirdən {0} istifadə oluna bilər',
    'Можно использовать {0} из {1} {1|строки|строк|строк}',
  ],
  'Columns: {0} read, {1} not read': [
    'Sütunlar: {0} oxunub, {1} oxunmayıb',
    'Столбцы: прочитано {0}, не прочитано {1}',
  ],
  'Set aside, by field': ['Kənara qoyulanlar, sahə üzrə', 'Отложено, по полям'],
  'MRR on the last day of the data': ['Məlumatın son gününə MRR', 'MRR на последний день данных'],
  'Accepted invoices': ['Qəbul edilən hesab-fakturalar', 'Принятые счета'],
  'By currency, as the server added them. Two currencies are never added together.': [
    'Valyuta üzrə, serverin topladığı kimi. İki valyuta heç vaxt toplanmır.',
    'По валютам, как их сложил сервер. Две валюты никогда не складываются.',
  ],
  '{0} {0|invoice|invoices}': ['{0} hesab-faktura', '{0} {0|счёт|счёта|счетов}'],
  // --- what the data can support ---
  'What this data can support': ['Bu məlumatlar nəyə imkan verir', 'На что хватает этих данных'],
  'How far the files can carry each analysis, and which files it needs.': [
    'Fayllar hər analiz üçün nə dərəcədə yetərlidir və hansı fayllar lazımdır.',
    'Насколько файлов хватает для каждого анализа и какие из них нужны.',
  ],
  Ready: ['Hazırdır', 'Готово'],
  'With care': ['Ehtiyatla', 'С осторожностью'],
  'Pilot only': ['Yalnız pilot', 'Только пилот'],
  'Not enough data': ['Məlumat kifayət deyil', 'Недостаточно данных'],
  Cohorts: ['Kohortlar', 'Когорты'],
  'Reasons for leaving': ['Ayrılma səbəbləri', 'Причины ухода'],
  'Effect of customer calls': ['Müştəriyə zənglərin təsiri', 'Эффект звонков клиентам'],
  'Start and end dates on every subscription, {0} weeks of history.': [
    'Hər abunənin başlanğıc və bitmə tarixi var, tarixçə {0} həftədir.',
    'У каждой подписки есть даты начала и окончания, история — {0} {0|неделя|недели|недель}.',
  ],
  '{0} {0|week|weeks} of history. {1} of subscription rows cannot be used.': [
    'Tarixçə {0} həftədir. Abunə sətirlərinin {1} hissəsi istifadə oluna bilmir.',
    'История — {0} {0|неделя|недели|недель}. Нельзя использовать {1} строк подписок.',
  ],
  '{0} {0|week|weeks} of history and the accepted rows do not make a group to follow.': [
    '{0} həftəlik tarixçə və qəbul edilən sətirlər izlənə bilən qrup yaratmır.',
    'Из {0} {0|недели|недель|недель} истории и принятых строк не получается группа, которую можно проследить.',
  ],
  'The files do not say which subscriptions were canceled, or why.': [
    'Fayllarda hansı abunələrin ləğv edildiyi və ya səbəbi göstərilmir.',
    'В файлах не сказано, какие подписки отменены или почему.',
  ],
  '{0} {0|cancellation|cancellations}, {1} without a reason: too few reasons to compare.': [
    '{0} ləğv, səbəbi göstərilməyən: {1}. Müqayisə üçün səbəblər azdır.',
    '{0} {0|отмена|отмены|отмен}, без причины: {1}. Причин слишком мало для сравнения.',
  ],
  '{0} of cancellations have no reason, and stated reasons can be wrong.': [
    'Ləğvlərin {0} hissəsində səbəb göstərilməyib, göstərilənlər də səhv ola bilər.',
    'У {0} отмен причина не указана, а указанные могут быть неверными.',
  ],
  'Calls went to accounts chosen by staff; only the randomised pilot gives a fair comparison.': [
    'Zəng ediləcək hesabları əməkdaşlar seçib; ədalətli müqayisəni yalnız püşklə aparılan pilot verir.',
    'Кому звонить, выбирали сотрудники; честное сравнение даёт только пилот со случайным распределением.',
  ],
  'Staff choose whom to call, and the files hold no randomised pilot large enough to compare.': [
    'Kimə zəng ediləcəyini əməkdaşlar seçir, fayllarda isə müqayisəyə çatacaq böyüklükdə təsadüfi bölgülü pilot yoxdur.',
    'Кому звонить, выбирают сотрудники, а достаточно крупного пилота со случайным распределением в файлах нет.',
  ],
  'Waits for {0}.': ['Gözləyir: {0}.', 'Ждёт: {0}.'],
  ', added': [', əlavə edilib', ', добавлен'],
  ', not added': [', əlavə edilməyib', ', не добавлен'],
  // --- weekly usage coverage ---
  'Weekly usage coverage': [
    'İstifadə məlumatının həftəlik əhatəsi',
    'Недельный охват данных об использовании',
  ],
  'Share of paying accounts with a usage row, week by week, {0} {0|week|weeks}.': [
    'İstifadə sətri olan ödəyən hesabların payı, həftə-həftə, {0} həftə.',
    'Доля платящих аккаунтов со строкой использования, неделя за неделей, {0} {0|неделя|недели|недель}.',
  ],
  'Usage received': ['Alınan istifadə məlumatı', 'Полученные данные об использовании'],
  'Tracking gap': ['İzləmədə boşluq', 'Пробел в сборе данных'],
  'Read usage coverage by week': ['İstifadə əhatəsini həftə-həftə oxu', 'Читать охват по неделям'],
  'Week of {0}': ['Həftənin əvvəli: {0}', 'Неделя с {0}'],
  'Move along the bars to read a week, or use the arrow keys.': [
    'Həftəni oxumaq üçün sütunların üzərində hərəkət edin və ya ox düymələrindən istifadə edin.',
    'Чтобы прочитать неделю, ведите по столбцам или используйте клавиши со стрелками.',
  ],
  '{0} of paying accounts sent usage': [
    'ödəyən hesabların {0} hissəsi istifadə məlumatı göndərib',
    '{0} платящих аккаунтов передали данные',
  ],
  'too few paying accounts to say': [
    'nəticə üçün ödəyən hesablar azdır',
    'слишком мало платящих аккаунтов, чтобы судить',
  ],
  'Missing usage in these weeks is treated as unknown, not as zero.': [
    'Bu həftələrdə çatışmayan istifadə sıfır yox, naməlum sayılır.',
    'Недостающие данные за эти недели считаются неизвестными, а не нулевыми.',
  ],
  'No week stands out: usage was tracked throughout.': [
    'Heç bir həftə seçilmir: istifadə bütün dövr ərzində izlənilib.',
    'Ни одна неделя не выделяется: использование отслеживалось всё время.',
  ],
  '{0} earlier {0|week is|weeks are} not drawn.': [
    'Daha əvvəlki {0} həftə çəkilməyib.',
    'Более ранние недели не показаны: {0}.',
  ],
  'Usage coverage is from {0} to {1} a week.': [
    'İstifadə əhatəsi həftədə {0}–{1} arasındadır.',
    'Охват данных об использовании — от {0} до {1} в неделю.',
  ],
  'In {0} {0|week|weeks} with a tracking gap it is from {1} to {2}.': [
    'İzləmədə boşluq olan {0} həftədə {1}–{2} arasındadır.',
    'В {0} {0|неделе|неделях|неделях} с пробелом в сборе данных — от {1} до {2}.',
  ],
  // --- the tables ---
  'How the tables link': ['Cədvəllər necə bağlanır', 'Как связаны таблицы'],
  'Share of rows in each table whose account exists in {0}.': [
    'Hər cədvəldə hesabı {0} faylında olan sətirlərin payı.',
    'Доля строк в каждой таблице, аккаунт которых есть в {0}.',
  ],
  'A dashed line means some rows point to an account that is not in {0}. Those rows are set aside.':
    [
      'Qırıq xətt bəzi sətirlərin {0} faylında olmayan hesaba aid olduğunu göstərir. Həmin sətirlər kənara qoyulur.',
      'Пунктир означает, что часть строк относится к аккаунту, которого нет в {0}. Такие строки откладываются.',
    ],
  'Files read': ['Oxunan fayllar', 'Прочитанные файлы'],
  Rows: ['Sətirlər', 'Строки'],
  Columns: ['Sütunlar', 'Столбцы'],
  Duplicates: ['Təkrarlar', 'Дубликаты'],
  'Known account': ['Hesabı məlum', 'Известный аккаунт'],
  'All files': ['Bütün fayllar', 'Все файлы'],
  'What is missing': ['Nə çatmır', 'Чего не хватает'],
  'Gaps that no cleaning step can fill.': [
    'Heç bir təmizləmənin doldura bilməyəcəyi boşluqlar.',
    'Пробелы, которые не закроет никакая очистка.',
  ],
  'paying {0|account|accounts} never sent usage.': [
    'ödəyən hesabdan heç vaxt istifadə məlumatı gəlməyib.',
    '{0|платящий аккаунт ни разу не передал|платящих аккаунта ни разу не передали|платящих аккаунтов ни разу не передали} данные об использовании.',
  ],
  'of surveys were not answered.': [
    'cavabsız qalan sorğuların payı.',
    'опросов остались без ответа.',
  ],
  'of cancellations have no reason.': [
    'səbəbi göstərilməyən ləğvlərin payı.',
    'отмен без указания причины.',
  ],
  // --- how the figures are worked out, and the notes that carry a value ---
  'How these figures are worked out': [
    'Bu göstəricilər necə hesablanır',
    'Как получены эти показатели',
  ],
  'Last day of the data': ['Məlumatın son günü', 'Последний день данных'],
  'Paying accounts': ['Ödəyən hesablar', 'Платящие аккаунты'],
  'Rows were not checked: map the required field(s) {=0}.': [
    'Sətirlər yoxlanılmadı: məcburi sahə(lər)i uyğunlaşdırın: {=0}.',
    'Строки не проверены: сопоставьте обязательные поля {=0}.',
  ],
  '{0} status value(s) written in another case were read.': [
    'Başqa registrdə yazılmış status dəyərləri oxundu: {0}.',
    'Прочитано значений статуса в другом регистре: {0}.',
  ],
  '{0} status value(s) were translated by the mapping sent.': [
    'Göndərilən uyğunlaşdırma ilə tərcümə edilən status dəyərləri: {0}.',
    'Значений статуса, переведённых отправленным сопоставлением: {0}.',
  ],
  // --- row problems, by their code ---
  '{=0} is not in {=1}': ['{=0} {=1} faylında yoxdur', '{=0} нет в {=1}'],
  'the same as an earlier row; removed': [
    'əvvəlki sətirlə eynidir; silinib',
    'совпадает с более ранней строкой; удалена',
  ],
  '{=0} is not written YYYY-MM-DD: choose whether the day or the month is first': [
    '{=0} YYYY-MM-DD şəklində yazılmayıb: əvvəl günün, yoxsa ayın gəldiyini seçin',
    '{=0} записано не как YYYY-MM-DD: выберите, что стоит первым — день или месяц',
  ],
  '{=0} is no date when it is read with the month first': [
    '{=0} əvvəl ay kimi oxunanda tarix olmur',
    '{=0} не является датой, если читать сначала месяц',
  ],
  '{=0} is no date when it is read with the day first': [
    '{=0} əvvəl gün kimi oxunanda tarix olmur',
    '{=0} не является датой, если читать сначала день',
  ],
  'another, different row has the same {=0}; give each one row': [
    'fərqli bir sətirdə də eyni {=0} var; hər birinə bir sətir verin',
    'в другой, отличающейся строке тот же {=0}; дайте каждому одну строку',
  ],
  '{=0} is empty; the account is kept with an unknown segment': [
    '{=0} boşdur; hesab naməlum seqmentlə saxlanılır',
    '{=0} пусто; аккаунт остаётся с неизвестным сегментом',
  ],
  '{=0} is written in another way in most rows; read as that country': [
    '{=0} sətirlərin çoxunda başqa cür yazılıb; həmin ölkə kimi oxunub',
    '{=0} в большинстве строк записано иначе; прочитано как та же страна',
  ],
  '{=0} is before {=1}': ['{=0} {=1} tarixindən əvvəldir', '{=0} раньше, чем {=1}'],
  '{=0} is above every seat count the account ever had': [
    '{=0} hesabın indiyədək olan bütün yer saylarından çoxdur',
    '{=0} больше любого числа мест, которое было у аккаунта',
  ],
  '{=0} must not be negative': ['{=0} mənfi olmamalıdır', '{=0} не должно быть отрицательным'],
  '{=0} is not the account’s own': [
    '{=0} hesabın öz valyutası deyil',
    '{=0} — не валюта самого аккаунта',
  ],
  '{=0} is negative; set aside': ['{=0} mənfidir; kənara qoyulub', '{=0} отрицательно; отложено'],
  '{=0} is negative: choose whether it is a refund': [
    '{=0} mənfidir: geri qaytarılma olub-olmadığını seçin',
    '{=0} отрицательно: выберите, возврат ли это',
  ],
  '{=0} is negative; read as a refund': [
    '{=0} mənfidir; geri qaytarılma kimi oxunub',
    '{=0} отрицательно; прочитано как возврат',
  ],
  '{=0} is before {=1}; the ticket is kept without it': [
    '{=0} {=1} vaxtından əvvəldir; müraciət onsuz saxlanılır',
    '{=0} раньше, чем {=1}; обращение остаётся без него',
  ],
  '{=0} is far from all the other dates; the history is measured without it': [
    '{=0} bütün digər tarixlərdən uzaqdır; tarixçə onsuz ölçülür',
    '{=0} далеко от всех остальных дат; история измерена без неё',
  ],
  // --- dates far from all the others ---
  'Dates left out of the history': [
    'Tarixçəyə daxil edilməyən tarixlər',
    'Даты, не вошедшие в историю',
  ],
  'They are far from all the other dates, so they are probably mistakes. The weeks of history and every figure of the last day are worked out without them.':
    [
      'Bu tarixlər bütün qalanlardan uzaqdır, ona görə çox güman ki, səhvdir. Tarixçənin həftələri və son günə aid bütün rəqəmlər onlarsız hesablanıb.',
      'Они далеки от всех остальных дат, поэтому, скорее всего, ошибочны. Недели истории и все показатели последнего дня рассчитаны без них.',
    ],
  '{0}, column {1}': ['{0}, {1} sütunu', '{0}, столбец {1}'],
  '{0} {0|row|rows} before it': [
    'ondan əvvəl: {0} sətir',
    'раньше неё: {0} {0|строка|строки|строк}',
  ],
  '{0} {0|row|rows} after it': ['ondan sonra: {0} sətir', 'позже неё: {0} {0|строка|строки|строк}'],
  '{=0} must be from {1} to {2}': [
    '{=0} {1}–{2} aralığında olmalıdır',
    '{=0} должно быть от {1} до {2}',
  ],
};

/** What was done with the rows a check found: "Set aside" here is not the button of that name. */
export const HANDLED: Messages = {
  'Set aside': ['Kənara qoyulub', 'Отложены'],
};

export const DATA_FILES_SERVER: Messages = {
  'The latest date, among those written YYYY-MM-DD, on which something had happened: a start, a week of use (its seventh day), an invoice or its payment, a ticket, an event, a survey or its answer. A few dates far from all the others do not count.':
    [
      'YYYY-MM-DD şəklində yazılan tarixlərdən nəyinsə baş verdiyi ən son gün: abunənin başlanğıcı, istifadə həftəsi (yeddinci günü), hesab-faktura və ya onun ödənişi, müraciət, hadisə, sorğu və ya onun cavabı. Bütün qalanlardan uzaq olan tək-tük tarixlər sayılmır.',
      'Последняя из дат, записанных как YYYY-MM-DD, когда что-то произошло: начало подписки, неделя использования (её седьмой день), счёт или его оплата, обращение, событие, опрос или ответ на него. Отдельные даты, далёкие от всех остальных, не учитываются.',
    ],
  'From the first thing that happened to the last day. Of subscriptions, which may have begun before the history did, the first end counts. A few dates far from all the others do not count.':
    [
      'İlk hadisədən son günə qədər. Abunələr tarixçədən əvvəl başlaya bildiyi üçün onlardan ilk bitmə tarixi sayılır. Bütün qalanlardan uzaq olan tək-tük tarixlər sayılmır.',
      'От первого события до последнего дня. Подписки могли начаться раньше истории, поэтому из них берётся первая дата окончания. Отдельные даты, далёкие от всех остальных, не учитываются.',
    ],
  'Accounts with an accepted subscription row above 0 that holds on that day; an add-on counts too.':
    [
      'Həmin gün qüvvədə olan, qəbul edilmiş və məbləği 0-dan böyük abunə sətri olan hesablar; əlavə məhsul da sayılır.',
      'Аккаунты, у которых в этот день действует принятая строка подписки с суммой больше 0; дополнительный продукт тоже считается.',
    ],
  "Of the accounts paying on the week's last day, the share with a usage row in that week. A tracking gap is a week below 80% of the median week's share.":
    [
      'Həftənin son günü ödəniş edən hesablardan həmin həftədə istifadə sətri olanların payı. Payı median həftənin 80%-indən az olan həftə izləmədə boşluq sayılır.',
      'Доля аккаунтов со строкой использования за неделю среди тех, кто платит в её последний день. Пробел в сборе данных — неделя, где доля меньше 80% от доли медианной недели.',
    ],
  'More active users than the largest number of seats the account has in any row of subscriptions.csv.':
    [
      'Aktiv istifadəçilər hesabın subscriptions.csv faylının istənilən sətrindəki ən böyük yer sayından çoxdur.',
      'Активных пользователей больше, чем самое большое число мест аккаунта в любой строке subscriptions.csv.',
    ],
  'Ready from 52 weeks of history with at most 5% of subscription rows unusable; with care from 13 weeks.':
    [
      'Tarixçə ən azı 52 həftədirsə və abunə sətirlərinin ən çoxu 5%-i istifadə olunmursa, hazırdır; 13 həftədən başlayaraq ehtiyatla.',
      'Готово от 52 недель истории, если нельзя использовать не больше 5% строк подписок; с осторожностью — от 13 недель.',
    ],
  'With care from 30 cancellations of which at most 50% have no reason. Never more than that: a stated reason can be wrong.':
    [
      'Ən azı 30 ləğv varsa və onların ən çoxu 50%-nin səbəbi yoxdursa, ehtiyatla. Bundan yuxarı qiymət verilmir: göstərilən səbəb səhv ola bilər.',
      'С осторожностью — от 30 отмен, если без причины не больше 50%. Выше оценки не бывает: указанная причина может быть неверной.',
    ],
  'Calls go to accounts that staff choose, so only a pilot that drew accounts at random can compare them: 30 accounts in each half, by the events pilot_assigned_calls and pilot_assigned_no_calls.':
    [
      'Zəng ediləcək hesabları əməkdaşlar seçir, ona görə onları yalnız hesabları püşklə ayıran pilot müqayisə edə bilər: hər yarıda 30 hesab, pilot_assigned_calls və pilot_assigned_no_calls hadisələrinə görə.',
      'Кому звонить, выбирают сотрудники, поэтому сравнить их может только пилот со случайным выбором аккаунтов: по 30 в каждой половине, по событиям pilot_assigned_calls и pilot_assigned_no_calls.',
    ],
  'Checked, never saved: the files are read in memory and discarded once this response is sent. The other pages keep showing the demo data.':
    [
      'Yoxlanılır, heç vaxt saxlanmır: fayllar yaddaşda oxunur və bu cavab göndərilən kimi silinir. Digər səhifələr demo məlumatlarını göstərməyə davam edir.',
      'Проверяется, никогда не сохраняется: файлы читаются в памяти и удаляются сразу после отправки ответа. Остальные страницы по-прежнему показывают демо-данные.',
    ],
  'The seven example files are the demo data itself, with faults put in on purpose. This result was worked out once, when the site was built, by the same checks.':
    [
      'Yeddi nümunə faylı qəsdən qüsurlar əlavə edilmiş demo məlumatlarının özüdür. Bu nəticə sayt yığılanda eyni yoxlamalarla bir dəfə hesablanıb.',
      'Семь файлов-примеров — это сами демо-данные, в которые намеренно внесены ошибки. Этот результат получен один раз, при сборке сайта, теми же проверками.',
    ],
  'Exact repeats of a row are removed first; no other check counts them. Columns that hold personal identifiers are never read, so they are not compared.':
    [
      'Əvvəlcə sətrin tam təkrarları silinir, başqa heç bir yoxlama onları saymır. Şəxsi məlumat olan sütunlar heç vaxt oxunmur, ona görə müqayisə də edilmir.',
      'Сначала удаляются точные повторы строк, другие проверки их не считают. Столбцы с личными данными никогда не читаются, поэтому и не сравниваются.',
    ],
  "No product is called 'core', so the end of any subscription row with the end reason 'canceled' counts as a customer leaving.":
    [
      "Heç bir məhsul 'core' adlanmır, ona görə bitmə səbəbi 'canceled' olan istənilən abunə sətrinin sonu müştərinin ayrılması sayılır.",
      "Ни один продукт не называется 'core', поэтому конец любой строки подписки с причиной 'canceled' считается уходом клиента.",
    ],
};

export const t = /* @__PURE__ */ translator(DATA_FILES, DATAHUB, V2_SHARED, SHARED);
export const handled = /* @__PURE__ */ translator(HANDLED, DATA_FILES);
