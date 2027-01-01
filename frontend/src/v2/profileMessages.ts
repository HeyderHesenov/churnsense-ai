/**
 * The words of each V2 build's own sentences (``profile``) in Azerbaijani and Russian,
 * keyed by their English source: the local preview's, and the public demo's with its
 * session and refusal words (``public/copy``). ``PROFILE_MESSAGES`` is this build's set
 * only, chosen as ``COPY`` is, so a public build holds no local preview sentence, even
 * as a dictionary key, and a local build none of the public demo's.
 */
import { V2_PUBLIC } from './flag';
import { V25_WORDS } from '../app/words';
import type { Messages } from '../i18n/translate';

/** The local preview's own sentences. */
export const LOCAL_MESSAGES: Messages = {
  local: ['lokal', 'локально'],
  'Local preview': ['Lokal önizləmə', 'Локальный предпросмотр'],
  'About this preview': ['Bu önizləmə haqqında', 'Об этом предпросмотре'],
  'Preview home': ['Önizləmənin əsas səhifəsi', 'Главная предпросмотра'],
  'What this preview holds': ['Bu önizləmədə nə var', 'Что есть в предпросмотре'],
  'Local workflow': ['Lokal iş axını', 'Локальный процесс'],
  'Local workflow, acting as {0}.': [
    'Lokal iş axını, istifadəçi: {0}.',
    'Локальный процесс, пользователь: {0}.',
  ],
  'The data stays as of {0}, {1} {1|day|days} ago. The date does not move back; only a reset starts there again.':
    [
      'Məlumatlar {0} tarixinə aiddir, {1} gün əvvəl. Tarix geri qayıtmır; yalnız sıfırlama yenə oradan başlayır.',
      'Данные остаются на {0}, это {1} {1|день|дня|дней} назад. Дата не возвращается назад; только сброс снова начнёт с неё.',
    ],
  'There is no preview page here': [
    'Burada önizləmə səhifəsi yoxdur',
    'Здесь нет страницы предпросмотра',
  ],
  'The address does not match any page of the V2 Preview.': [
    'Bu ünvan V2 önizləmədəki heç bir səhifəyə uyğun gəlmir.',
    'Этот адрес не соответствует ни одной странице предпросмотра V2.',
  ],
  'Retention workspace preview': [
    'Saxlama iş sahəsinin önizləməsi',
    'Предпросмотр рабочего пространства удержания',
  ],
  'Local preview.': ['Lokal önizləmə.', 'Локальный предпросмотр.'],
  'Local demo reviewer': ['Lokal demo rəyçi', 'Локальный демо-рецензент'],
  '404 · preview switch off': [
    '404 · önizləmə açarı söndürülüb',
    '404 · переключатель предпросмотра выключен',
  ],
  'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. Nothing is stored between requests, so nothing connects them.':
    [
      'Məlumat mərkəzində yoxladığınız fayl portfel demosuna əlavə olunmur və portfel demosu onu heç vaxt oxumur. Sorğular arasında heç nə saxlanmır, ona görə də onları heç nə bağlamır.',
      'Файл, проверенный в центре данных, не добавляется в демо-портфель, и демо-портфель его никогда не читает. Между запросами ничего не хранится, поэтому их ничто не связывает.',
    ],
  'Action Center · local workflow': [
    'Tədbirlər mərkəzi · lokal iş axını',
    'Центр действий · локальный процесс',
  ],
  'An outcome you enter is stored with “Manual import” as its source and the local reviewer as its recorder. Enter only demo facts: this preview has no sign-in.':
    [
      'Daxil etdiyiniz nəticə mənbəyi «Əl ilə idxal», qeyd edəni isə lokal rəyçi olaraq saxlanılır. Yalnız demo faktları daxil edin: bu önizləmədə giriş yoxdur.',
      'Введённый исход сохраняется с источником «Ручной импорт», а записавшим считается локальный рецензент. Вводите только демо-факты: в этом предпросмотре нет входа.',
    ],
  'Generated SaaS accounts for this preview, not your file and not real customers. Levels come from transparent rules, not a model: they say what was observed, not why an account may leave.':
    [
      'Bu önizləmə üçün yaradılmış SaaS hesablarıdır: sizin faylınız deyil və real müştərilər deyil. Səviyyələri model deyil, şəffaf qaydalar müəyyən edir: onlar nəyin müşahidə edildiyini göstərir, hesabın niyə ayrıla biləcəyini yox.',
      'Сгенерированные для предпросмотра SaaS-аккаунты: не ваш файл и не реальные клиенты. Уровни задают прозрачные правила, а не модель: они показывают, что наблюдалось, а не почему аккаунт может уйти.',
    ],
  'Local workflow preview · manual, approved by a person': [
    'Lokal iş axını önizləməsi · əl ilə, insan təsdiqi ilə',
    'Локальный предпросмотр процесса · вручную, с одобрения человека',
  ],
  'Local workflow preview.': ['Lokal iş axını önizləməsi.', 'Локальный предпросмотр процесса.'],
  'One header row, UTF-8, comma-separated. The local server’s size and row limits apply.': [
    'Bir başlıq sətri, UTF-8, vergüllə ayrılmış. Lokal serverin ölçü və sətir limitləri tətbiq olunur.',
    'Одна строка заголовка, UTF-8, разделитель — запятая. Действуют лимиты локального сервера на размер и число строк.',
  ],
  'Outcomes & Experiments · local workflow': [
    'Nəticələr və eksperimentlər · lokal iş axını',
    'Исходы и эксперименты · локальный процесс',
  ],
  'Sent to the local server': ['Lokal serverə göndərilir', 'Отправляется на локальный сервер'],
  'Start the API with {=0} in a local deployment, then try again.': [
    'Lokal quraşdırmada API-ni {=0} ilə işə salın, sonra yenidən cəhd edin.',
    'Запустите API с {=0} в локальном развёртывании и повторите попытку.',
  ],
  'Tasks, outcomes and experiments are kept in a SQLite file on this machine. One fictional reviewer acts, with no sign-in and no organization; the assignees are fictional too. Nothing is sent to a customer, and nothing runs by itself.':
    [
      'Tapşırıqlar, nəticələr və eksperimentlər bu kompüterdəki SQLite faylında saxlanılır. Bir uydurma rəyçi işləyir: giriş və təşkilat yoxdur, icraçılar da uydurmadır. Müştəriyə heç nə göndərilmir və heç nə öz-özünə işə düşmür.',
      'Задачи, исходы и эксперименты хранятся в файле SQLite на этом компьютере. Действует один вымышленный рецензент, без входа и без организации; исполнители тоже вымышлены. Клиенту ничего не отправляется, и ничего не запускается само.',
    ],
  'The account could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Hesabı yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить аккаунт. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'The accounts could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Hesabları yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить аккаунты. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'The date only moves forward and the synthetic snapshot never changes, so recalculating gives the same date: only a reset makes the evidence fresh again. Run {0} and confirm the file path it prints. It first keeps a whole copy of this workspace beside the local file, then erases every record from the file and starts the demo scenario again on {1}.':
    [
      'Tarix yalnız irəli gedir, sintetik vəziyyət isə heç vaxt dəyişmir, ona görə yenidən hesablama eyni tarixi verir: sübutu yalnız sıfırlama yenidən təzə edir. {0} əmrini işə salın və onun göstərdiyi fayl yolunu təsdiqləyin. O, əvvəlcə bu iş sahəsinin tam surətini lokal faylın yanında saxlayır, sonra fayldakı bütün qeydləri silir və demo ssenarisini {1} tarixindən yenidən başladır.',
      'Дата движется только вперёд, а синтетический срез никогда не меняется, поэтому пересчёт даёт ту же дату: свежими данные снова делает только сброс. Выполните {0} и подтвердите путь к файлу, который она выведет. Сначала она сохраняет полную копию этой рабочей области рядом с локальным файлом, затем стирает из файла все записи и заново запускает демо-сценарий с даты {1}.',
    ],
  'The demo accounts live on a synthetic timeline, so the workflow keeps its own date in its local file. It starts on October 31, 2026, the date of the newest account snapshot, and moves only forward, only when you move it: never with real time, a reload or a restart.':
    [
      'Demo hesablar sintetik zaman xəttində yaşayır, ona görə iş axını öz tarixini lokal faylında saxlayır. Tarix ən yeni hesab vəziyyətinin tarixi olan 31 oktyabr 2026-dan başlayır və yalnız irəli, yalnız siz çəkdikdə hərəkət edir: real vaxtla, səhifənin yenilənməsi və ya yenidən işə salınma ilə heç vaxt dəyişmir.',
      'Демо-аккаунты живут на синтетической шкале времени, поэтому процесс хранит свою дату в локальном файле. Она начинается с 31 октября 2026 года, даты самого нового среза аккаунтов, и движется только вперёд и только когда вы её сдвигаете: никогда — с реальным временем, при перезагрузке страницы или перезапуске.',
    ],
  'The file could not be checked. The local server may be unreachable.': [
    'Faylı yoxlamaq mümkün olmadı. Lokal server əlçatan olmaya bilər.',
    'Не удалось проверить файл. Локальный сервер может быть недоступен.',
  ],
  'The file is larger than the local server accepts.': [
    'Fayl lokal serverin qəbul etdiyindən böyükdür.',
    'Файл больше, чем принимает локальный сервер.',
  ],
  'The file is sent to the local server, checked in memory and discarded with the response. Nothing is imported, stored or added to the portfolio demo.':
    [
      'Fayl lokal serverə göndərilir, yaddaşda yoxlanılır və cavabla birlikdə silinir. Heç nə idxal edilmir, saxlanmır və portfel demosuna əlavə olunmur.',
      'Файл отправляется на локальный сервер, проверяется в памяти и удаляется вместе с ответом. Ничего не импортируется, не сохраняется и не добавляется в демо-портфель.',
    ],
  'The local server does not have the Data Hub preview on.': [
    'Lokal serverdə Məlumat mərkəzinin önizləməsi aktiv deyil.',
    'На локальном сервере не включён предпросмотр центра данных.',
  ],
  'The local server is busy with other checks. Try again in a moment.': [
    'Lokal server başqa yoxlamalarla məşğuldur. Bir az sonra yenidən cəhd edin.',
    'Локальный сервер занят другими проверками. Повторите попытку чуть позже.',
  ],
  'The local workflow file cannot be used. See the API’s log.': [
    'Lokal iş axını faylından istifadə etmək mümkün deyil. API jurnalına baxın.',
    'Локальный файл процесса недоступен. Смотрите журнал API.',
  ],
  'The local workflow file is busy. Try again in a moment.': [
    'Lokal iş axını faylı məşğuldur. Bir azdan yenidən cəhd edin.',
    'Локальный файл процесса занят. Повторите попытку чуть позже.',
  ],
  'The portfolio summary could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Portfel xülasəsini yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить сводку портфеля. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'The workflow could not be reached. The local server may be unreachable, or its workflow switch may be off.':
    [
      'İş axınına qoşulmaq mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun iş axını açarı söndürülüb.',
      'Не удалось связаться с процессом. Локальный сервер может быть недоступен, или его переключатель процесса выключен.',
    ],
  'This workspace runs only on this machine, behind three local switches: for the pages, the API and the Actions and Measure workflow. Nothing you upload is saved, and the portfolio is synthetic demo data.':
    [
      'Bu iş sahəsi yalnız bu kompüterdə, üç lokal açarın arxasında işləyir: səhifələr üçün, API üçün, bir də Tədbirlər və Ölçmə iş axını üçün. Yüklədiyiniz heç nə saxlanmır, portfel isə sintetik demo məlumatlarıdır.',
      'Это рабочее пространство работает только на этом компьютере, за тремя локальными переключателями: для страниц, для API и для процесса в «Действиях» и «Измерении». Ничего из загруженного не сохраняется, а портфель — синтетические демо-данные.',
    ],
  'This workspace was carried over from an earlier preview version, whose date followed the machine’s clock: its date was kept as it stood, never moved back.':
    [
      'Bu iş sahəsi tarixi kompüterin saatına uyğun gedən əvvəlki önizləmə versiyasından köçürülüb: onun tarixi olduğu kimi saxlanılıb, heç vaxt geri çəkilməyib.',
      'Эта рабочая область перенесена из прежней версии предпросмотра, где дата следовала за часами компьютера: её дата сохранена как была и никогда не сдвигалась назад.',
    ],
  'V2 Prototype · local only': ['V2 prototipi · yalnız lokal', 'Прототип V2 · только локально'],
  'The copy keeps every task with its audit history, every outcome, experiment version and assignment. {0} keeps a copy without resetting; {1} puts a kept copy back, with its own dates.':
    [
      'Surətdə bütün tapşırıqlar audit tarixçəsi ilə, bütün nəticələr, eksperiment versiyaları və təyinatlar saxlanılır. {0} sıfırlamadan surət saxlayır; {1} saxlanmış surəti öz tarixləri ilə geri qaytarır.',
      'В копии сохраняются все задачи с историей аудита, все исходы, версии экспериментов и назначения. {0} сохраняет копию без сброса; {1} возвращает сохранённую копию с её собственными датами.',
    ],
};

/** The public demo's own sentences, its sessions' and their refusals'. */
export const PUBLIC_MESSAGES: Messages = {
  'What this demo holds': ['Bu demoda nə var', 'Что есть в демо'],
  'Demo workflow': ['Demo iş axını', 'Демо-процесс'],
  demo: ['demo', 'демо'],
  'Public demo': ['İctimai demo', 'Публичное демо'],
  'Generated data, with no sign-in. The Data Hub checks a file and discards it; Actions and Measure use a temporary workspace of your anonymous session.':
    [
      'Yaradılmış məlumatlar, giriş tələb olunmur. Məlumat mərkəzi faylı yoxlayır və atır; Tədbirlər və Ölçmə anonim sessiyanızın müvəqqəti iş sahəsindən istifadə edir.',
      'Сгенерированные данные, без входа. Центр данных проверяет файл и отбрасывает его; «Действия» и «Измерение» используют временную рабочую область вашей анонимной сессии.',
    ],
  'About this demo': ['Bu demo haqqında', 'Об этом демо'],
  'There is no demo page here': ['Burada demo səhifəsi yoxdur', 'Здесь нет страницы демо'],
  'The address does not match any page of the V2 demo.': [
    'Bu ünvan V2 demosundakı heç bir səhifəyə uyğun gəlmir.',
    'Этот адрес не соответствует ни одной странице демо V2.',
  ],
  'V2 Prototype · public synthetic demo': [
    'V2 prototipi · ictimai sintetik demo',
    'Прототип V2 · публичное синтетическое демо',
  ],
  'Retention workspace demo': [
    'Saxlama iş sahəsinin demosu',
    'Демо рабочего пространства удержания',
  ],
  'Public synthetic demo.': ['İctimai sintetik demo.', 'Публичное синтетическое демо.'],
  'Everything here runs on generated data, with no sign-in, account or organization. The Data Hub checks a file and discards it. Actions and Measure use a temporary workspace of your anonymous session, removed when the session ends or the service restarts.':
    [
      'Burada hər şey yaradılmış məlumatlar üzərində işləyir; giriş, hesab və ya təşkilat yoxdur. Məlumat mərkəzi faylı yoxlayır və atır. Tədbirlər və Ölçmə anonim sessiyanızın müvəqqəti iş sahəsindən istifadə edir; sessiya bitdikdə və ya xidmət yenidən başladıqda o silinir.',
      'Всё здесь работает на сгенерированных данных, без входа, учётной записи и организации. Центр данных проверяет файл и отбрасывает его. «Действия» и «Измерение» используют временную рабочую область вашей анонимной сессии, которая удаляется, когда сессия заканчивается или сервис перезапускается.',
    ],
  'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. The Data Hub keeps nothing after a check, so nothing connects them.':
    [
      'Məlumat mərkəzində yoxladığınız fayl portfel demosuna əlavə olunmur və portfel demosu onu heç vaxt oxumur. Məlumat mərkəzi yoxlamadan sonra heç nə saxlamır, ona görə də onları heç nə bağlamır.',
      'Файл, проверенный в центре данных, не добавляется в демо-портфель, и демо-портфель его никогда не читает. После проверки центр данных ничего не хранит, поэтому их ничто не связывает.',
    ],
  'The file is sent to the demo server, checked in memory and discarded with the response. Nothing is imported, stored or added to the portfolio demo. Use synthetic or test files only: the server cannot tell whether a file holds real customer data.':
    [
      'Fayl demo serverə göndərilir, yaddaşda yoxlanılır və cavabla birlikdə atılır. Heç nə idxal edilmir, saxlanılmır və portfel demosuna əlavə olunmur. Yalnız sintetik və ya test fayllarından istifadə edin: server faylda real müştəri məlumatlarının olub-olmadığını müəyyən edə bilmir.',
      'Файл отправляется на демо-сервер, проверяется в памяти и отбрасывается вместе с ответом. Ничего не импортируется, не сохраняется и не добавляется в демо-портфель. Используйте только синтетические или тестовые файлы: сервер не может определить, содержит ли файл реальные данные клиентов.',
    ],
  'Generated SaaS accounts for this demo, not your file and not real customers. Levels come from transparent rules, not a model: they say what was observed, not why an account may leave.':
    [
      'Bu demo üçün yaradılmış SaaS hesabları: sizin faylınız deyil və real müştərilər deyil. Səviyyələr modeldən yox, şəffaf qaydalardan gəlir: nəyin müşahidə edildiyini göstərir, hesabın niyə ayrıla biləcəyini yox.',
      'Сгенерированные для этого демо SaaS-аккаунты — не ваш файл и не реальные клиенты. Уровни задают прозрачные правила, а не модель: они показывают, что наблюдалось, а не почему аккаунт может уйти.',
    ],
  'The file is larger than the demo server accepts.': [
    'Fayl demo serverin qəbul etdiyindən böyükdür.',
    'Файл больше, чем принимает демо-сервер.',
  ],
  '404 · not available': ['404 · əlçatan deyil', '404 · недоступно'],
  'The Data Hub is not available on this server right now.': [
    'Məlumat mərkəzi hazırda bu serverdə əlçatan deyil.',
    'Центр данных сейчас недоступен на этом сервере.',
  ],
  'The demo server is busy, or too many checks were sent in a short time. Wait a moment, then try again.':
    [
      'Demo server məşğuldur və ya qısa müddətdə çox yoxlama göndərilib. Bir az gözləyin, sonra yenidən cəhd edin.',
      'Демо-сервер занят, или за короткое время отправлено слишком много проверок. Подождите немного и повторите попытку.',
    ],
  'The file could not be checked. The demo server may be unreachable.': [
    'Faylı yoxlamaq mümkün olmadı. Demo server əlçatan olmaya bilər.',
    'Не удалось проверить файл. Демо-сервер может быть недоступен.',
  ],
  'Sent to the demo server': ['Demo serverə göndərilir', 'Отправляется на демо-сервер'],
  'One header row, UTF-8, comma-separated. The demo server’s size and row limits apply. Use synthetic or test data only.':
    [
      'Bir başlıq sətri, UTF-8, vergüllə ayrılmış. Demo serverin ölçü və sətir limitləri tətbiq olunur. Yalnız sintetik və ya test məlumatlarından istifadə edin.',
      'Одна строка заголовков, UTF-8, разделитель — запятая. Действуют ограничения демо-сервера на размер и число строк. Используйте только синтетические или тестовые данные.',
    ],
  'The portfolio summary could not be loaded. The demo server may be busy or unreachable.': [
    'Portfel xülasəsini yükləmək mümkün olmadı. Demo server məşğul və ya əlçatmaz ola bilər.',
    'Не удалось загрузить сводку портфеля. Демо-сервер может быть занят или недоступен.',
  ],
  'The accounts could not be loaded. The demo server may be busy or unreachable.': [
    'Hesabları yükləmək mümkün olmadı. Demo server məşğul və ya əlçatmaz ola bilər.',
    'Не удалось загрузить аккаунты. Демо-сервер может быть занят или недоступен.',
  ],
  'The account could not be loaded. The demo server may be busy or unreachable.': [
    'Hesabı yükləmək mümkün olmadı. Demo server məşğul və ya əlçatmaz ola bilər.',
    'Не удалось загрузить аккаунт. Демо-сервер может быть занят или недоступен.',
  ],
  'Demo workspace': ['Demo iş sahəsi', 'Демо-пространство'],
  'Demo workspace, acting as {0}.': [
    'Demo iş sahəsi, istifadəçi: {0}.',
    'Демо-область, пользователь: {0}.',
  ],
  'The data stays as of {0}, {1} {1|day|days} ago. The date does not move back; a new session starts there again.':
    [
      'Məlumatlar {0} tarixinə aiddir, {1} gün əvvəl. Tarix geri qayıtmır; yeni sessiya yenə oradan başlayır.',
      'Данные остаются на {0}, это {1} {1|день|дня|дней} назад. Дата не возвращается назад; новая сессия снова начнётся с неё.',
    ],
  'Your anonymous demo workspace.': ['Anonim demo iş sahəniz.', 'Ваша анонимная демо-область.'],
  'Tasks, outcomes and experiments are kept in a temporary SQLite database of this anonymous session alone, on memory-backed storage. It is removed when the session ends or the service restarts, and no other visitor can read or change it. One fictional reviewer acts, with no sign-in, account or organization; the assignees are fictional too. Enter synthetic or test data only. Nothing is sent to a customer, and nothing runs by itself.':
    [
      'Tapşırıqlar, nəticələr və eksperimentlər yalnız bu anonim sessiyaya aid müvəqqəti SQLite verilənlər bazasında, operativ yaddaş əsaslı saxlama sahəsində saxlanılır. Sessiya bitdikdə və ya xidmət yenidən başladıqda o silinir və heç bir başqa ziyarətçi onu oxuya və ya dəyişə bilməz. Bir uydurma rəyçi işləyir: giriş, hesab və təşkilat yoxdur, icraçılar da uydurmadır. Yalnız sintetik və ya test məlumatları daxil edin. Müştəriyə heç nə göndərilmir və heç nə öz-özünə işə düşmür.',
      'Задачи, исходы и эксперименты хранятся во временной базе данных SQLite только этой анонимной сессии, в хранилище на основе оперативной памяти. Она удаляется, когда сессия заканчивается или сервис перезапускается, и никакой другой посетитель не может её прочитать или изменить. Действует один вымышленный рецензент, без входа, учётной записи и организации; исполнители тоже вымышлены. Вводите только синтетические или тестовые данные. Клиенту ничего не отправляется, и ничего не запускается само.',
    ],
  'The demo accounts live on a synthetic timeline, so this session’s workspace keeps its own date. It starts on October 31, 2026, the date of the newest account snapshot, and moves only forward, only when you move it: never with real time or a reload, and never in another visitor’s workspace.':
    [
      'Demo hesablar sintetik zaman xəttində yaşayır, ona görə bu sessiyanın iş sahəsi öz tarixini saxlayır. O, ən yeni hesab vəziyyətinin tarixi olan 31 oktyabr 2026-dan başlayır və yalnız irəli, yalnız siz irəli çəkdikdə hərəkət edir: heç vaxt real vaxtla və ya səhifəni yeniləməklə, heç vaxt da başqa ziyarətçinin iş sahəsində yox.',
      'Демо-аккаунты живут на синтетической шкале времени, поэтому рабочая область этой сессии ведёт собственную дату. Она начинается 31 октября 2026 года — с даты самого нового среза аккаунтов — и движется только вперёд и только когда её сдвигаете вы: никогда вместе с реальным временем или при перезагрузке и никогда в рабочей области другого посетителя.',
    ],
  'The date only moves forward and the synthetic snapshot never changes, so only a new demo session makes the evidence fresh again. It starts a new, empty workspace on {0}; nothing of this one is carried over.':
    [
      'Tarix yalnız irəli gedir, sintetik vəziyyət isə heç vaxt dəyişmir, ona görə sübutu yalnız yeni demo sessiyası yenidən təzə edir. O, {0} tarixində yeni, boş iş sahəsi başladır; bu iş sahəsindən heç nə köçürülmür.',
      'Дата движется только вперёд, а синтетический срез никогда не меняется, поэтому свежими данные снова делает только новая демо-сессия. Она начинает новую пустую рабочую область с даты {0}; из этой ничего не переносится.',
    ],
  'The date only moves forward and the synthetic snapshot never changes, so only a new demo session makes the evidence fresh again. You then see the shared example with its tasks, as it is on {0}; nothing of this workspace is carried over.':
    [
      'Tarix yalnız irəli gedir, sintetik vəziyyət isə heç vaxt dəyişmir, ona görə sübutu yalnız yeni demo sessiyası yenidən təzə edir. Onda ortaq nümunəni öz tapşırıqları ilə, {0} tarixindəki kimi görürsünüz; bu iş sahəsindən heç nə köçürülmür.',
      'Дата движется только вперёд, а синтетический срез никогда не меняется, поэтому свежими данные снова делает только новая демо-сессия. После неё вы видите общий пример с его задачами, каким он был на дату {0}; из этой области ничего не переносится.',
    ],
  'An outcome you enter is stored with “Manual import” as its source and the demo reviewer as its recorder, in this session’s workspace only. Enter only synthetic demo facts: this demo has no sign-in.':
    [
      'Daxil etdiyiniz nəticə mənbəyi “Əl ilə idxal”, qeyd edəni isə demo rəyçi kimi, yalnız bu sessiyanın iş sahəsində saxlanılır. Yalnız sintetik demo faktları daxil edin: bu demoda giriş yoxdur.',
      'Введённый вами исход сохраняется с источником «Ручной импорт» и демо-рецензентом в качестве записавшего, только в рабочей области этой сессии. Вводите только синтетические демо-факты: в этом демо нет входа.',
    ],
  'The workflow could not be reached. The demo server may be busy or unreachable. Try again in a moment.':
    [
      'İş axınına çatmaq mümkün olmadı. Demo server məşğul və ya əlçatmaz ola bilər. Bir azdan yenidən cəhd edin.',
      'Не удалось связаться с процессом. Демо-сервер может быть занят или недоступен. Повторите попытку чуть позже.',
    ],
  'Action Center · demo workspace': [
    'Tədbirlər mərkəzi · demo iş sahəsi',
    'Центр действий · демо-пространство',
  ],
  'Outcomes & Experiments · demo workspace': [
    'Nəticələr və eksperimentlər · demo iş sahəsi',
    'Исходы и эксперименты · демо-пространство',
  ],
  'Demo workspace · manual, approved by a person': [
    'Demo iş sahəsi · əl ilə, insan təsdiqi ilə',
    'Демо-пространство · вручную, с одобрения человека',
  ],
  'How this demo works': ['Bu demo necə işləyir', 'Как устроено это демо'],
  'The portfolio and its accounts are generated synthetic data, not real customer records.': [
    'Portfel və onun hesabları yaradılmış sintetik məlumatlardır, real müştəri qeydləri deyil.',
    'Портфель и его аккаунты — сгенерированные синтетические данные, а не реальные записи клиентов.',
  ],
  'The Data Hub only validates: a file you upload is checked and discarded, never imported or stored. Use synthetic or test CSV files only.':
    [
      'Məlumat mərkəzi yalnız yoxlayır: yüklədiyiniz fayl yoxlanılır və atılır, heç vaxt idxal edilmir və saxlanılmır. Yalnız sintetik və ya test CSV fayllarından istifadə edin.',
      'Центр данных только проверяет: загруженный файл проверяется и отбрасывается, никогда не импортируется и не сохраняется. Используйте только синтетические или тестовые CSV-файлы.',
    ],
  'The Data Hub and the portfolio demo (Portfolio, Accounts) are separate: a file you check never becomes the portfolio’s data.':
    [
      'Məlumat mərkəzi və portfel demosu (Portfel, Hesablar) ayrıdır: yoxladığınız fayl heç vaxt portfelin məlumatına çevrilmir.',
      'Центр данных и демо-портфель («Портфель», «Аккаунты») разделены: проверенный файл никогда не становится данными портфеля.',
    ],
  'Actions and Measure use an anonymous session, with a separate workspace for each session.': [
    'Tədbirlər və Ölçmə anonim sessiyadan istifadə edir; hər sessiyanın ayrıca iş sahəsi var.',
    '«Действия» и «Измерение» используют анонимную сессию, с отдельной рабочей областью для каждой сессии.',
  ],
  'That workspace is a temporary SQLite database on memory-backed storage, removed when the session ends or the service restarts.':
    [
      'Bu iş sahəsi operativ yaddaş əsaslı saxlama sahəsində müvəqqəti SQLite verilənlər bazasıdır; sessiya bitdikdə və ya xidmət yenidən başladıqda silinir.',
      'Эта рабочая область — временная база данных SQLite в хранилище на основе оперативной памяти; она удаляется, когда сессия заканчивается или сервис перезапускается.',
    ],
  'There is no sign-in, account, organization or tenant.': [
    'Giriş, hesab, təşkilat və ya icarəçi yoxdur.',
    'Нет ни входа, ни учётной записи, ни организации, ни арендатора.',
  ],
  'Open Actions': ['Tədbirləri aç', 'Открыть «Действия»'],
  'Open Measure': ['Ölçməni aç', 'Открыть «Измерение»'],
  'Start a new demo session': ['Yeni demo sessiyası başlat', 'Начать новую демо-сессию'],
  'Starting a new demo session…': [
    'Yeni demo sessiyası başladılır…',
    'Начинается новая демо-сессия…',
  ],
  'Start a new demo session? This workspace’s tasks, outcomes and experiments are discarded, and a new, empty workspace starts on the scenario’s first date.':
    [
      'Yeni demo sessiyası başladılsın? Bu iş sahəsinin tapşırıqları, nəticələri və eksperimentləri atılır və ssenarinin ilk tarixində yeni, boş iş sahəsi başlayır.',
      'Начать новую демо-сессию? Задачи, исходы и эксперименты этой рабочей области будут отброшены, и новая пустая рабочая область начнётся с первой даты сценария.',
    ],
  'Start a new demo session? The tasks, notes, outcomes and experiments you made here are deleted, and the demo goes back to its first day, with the example tasks only.':
    [
      'Yeni demo sessiyası başladılsın? Burada yaratdığınız tapşırıqlar, qeydlər, nəticələr və eksperimentlər silinəcək, demo isə ilk gününə, yalnız nümunə tapşırıqlarla qayıdacaq.',
      'Начать новую демо-сессию? Созданные вами задачи, заметки, исходы и эксперименты будут удалены, а демо вернётся к первому дню, только с примерами задач.',
    ],
  'Discard and start again': [
    V25_WORDS ? 'Sil və yenidən başla' : 'At və yenidən başla',
    V25_WORDS ? 'Удалить и начать заново' : 'Отбросить и начать заново',
  ],
  'Keep this workspace': ['Bu iş sahəsini saxla', 'Оставить эту рабочую область'],
  'A new demo session could not be started. Try again in a moment.': [
    'Yeni demo sessiyası başlatmaq mümkün olmadı. Bir azdan yenidən cəhd edin.',
    'Не удалось начать новую демо-сессию. Повторите попытку чуть позже.',
  ],
  'You can try again in {0} {0|second|seconds}.': [
    '{0} saniyədən sonra yenidən cəhd edə bilərsiniz.',
    'Повторить можно через {0} {0|секунду|секунды|секунд}.',
  ],
  'This account’s retention tasks are kept in the workspace of your anonymous demo session. Showing them starts a session, if none is open yet.':
    [
      'Bu hesabın saxlama tapşırıqları anonim demo sessiyanızın iş sahəsində saxlanılır. Onları göstərmək, hələ açıq sessiya yoxdursa, sessiya başladır.',
      'Задачи удержания этого аккаунта хранятся в рабочей области вашей анонимной демо-сессии. Их показ начинает сессию, если она ещё не открыта.',
    ],
  'Show retention tasks': ['Saxlama tapşırıqlarını göstər', 'Показать задачи удержания'],
  'Demo reviewer': ['Demo rəyçi', 'Демо-рецензент'],
  'Your demo session is not available.': [
    'Demo sessiyanız əlçatan deyil.',
    'Ваша демо-сессия недоступна.',
  ],
  'A demo session could not be started just now. Try again in a moment.': [
    'Hazırda demo sessiyası başlatmaq mümkün olmadı. Bir azdan yenidən cəhd edin.',
    'Сейчас не удалось начать демо-сессию. Повторите попытку чуть позже.',
  ],
  'Your demo session has expired.': [
    'Demo sessiyanızın müddəti bitib.',
    'Срок вашей демо-сессии истёк.',
  ],
  'A new one could not be started just now. Try again in a moment; the expired workspace cannot be restored.':
    [
      'Hazırda yenisini başlatmaq mümkün olmadı. Bir azdan yenidən cəhd edin; müddəti bitmiş iş sahəsini bərpa etmək mümkün deyil.',
      'Сейчас не удалось начать новую. Повторите попытку чуть позже; истёкшую рабочую область восстановить нельзя.',
    ],
  'Your workspace is busy.': ['İş sahəniz məşğuldur.', 'Ваша рабочая область занята.'],
  'Another request is using this workspace right now. Wait a moment, then try again.': [
    'Hazırda bu iş sahəsindən başqa sorğu istifadə edir. Bir az gözləyin, sonra yenidən cəhd edin.',
    'Сейчас эту рабочую область использует другой запрос. Подождите немного и повторите попытку.',
  ],
  'What you planned and wrote in it is gone and cannot be restored.': [
    'Orada planladıqlarınız və yazdıqlarınız silinib, onları bərpa etmək mümkün deyil.',
    'Всё, что вы в ней запланировали и записали, удалено, восстановить это нельзя.',
  ],
  'Your demo workspace is already open.': [
    'Demo iş sahəniz artıq açıqdır.',
    'Ваша демо-область уже открыта.',
  ],
  'It was opened in another tab, and this page now shows it. Nothing was changed: look again, then try again.':
    [
      'O, başqa vərəqdə açılıb və bu səhifə indi onu göstərir. Heç nə dəyişdirilmədi: yenidən baxın, sonra təkrar cəhd edin.',
      'Она открыта в другой вкладке, и эта страница теперь показывает её. Ничего не изменено: посмотрите ещё раз и повторите попытку.',
    ],
  'The first plan opens a demo workspace of your own.': [
    'İlk plan sizin üçün ayrıca demo iş sahəsi açır.',
    'Первый план откроет для вас отдельную демо-область.',
  ],
  'Nothing was saved. The notice at the top of the page says why.': [
    'Heç nə saxlanılmadı. Səbəbi səhifənin yuxarısındakı bildirişdə yazılıb.',
    'Ничего не сохранено. Причина указана в сообщении вверху страницы.',
  ],
  'This account’s retention tasks. Looking at them opens nothing: the first change opens a demo workspace of your own.':
    [
      'Bu hesabın saxlama tapşırıqları. Onlara baxmaq heç nə açmır: ilk dəyişiklik sizin üçün ayrıca demo iş sahəsi açır.',
      'Задачи удержания этого аккаунта. Просмотр ничего не открывает: первое изменение откроет для вас отдельную демо-область.',
    ],
  'Too many requests.': ['Çox sayda sorğu.', 'Слишком много запросов.'],
  'You have made too many requests in a short time. Wait before trying again.': [
    'Qısa müddətdə çox sayda sorğu göndərmisiniz. Yenidən cəhd etməzdən əvvəl gözləyin.',
    'Вы отправили слишком много запросов за короткое время. Подождите, прежде чем повторить.',
  ],
  'The demo is at capacity.': ['Demo tutum həddinə çatıb.', 'Демо достигло предела нагрузки.'],
  'Too many demo sessions are open right now, so no workspace was created and nothing was saved. Try again later.':
    [
      'Hazırda çox sayda demo sessiyası açıqdır, ona görə iş sahəsi yaradılmadı və heç nə saxlanılmadı. Sonra yenidən cəhd edin.',
      'Сейчас открыто слишком много демо-сессий, поэтому рабочая область не создана и ничего не сохранено. Повторите попытку позже.',
    ],
  'Too many workspaces are in use right now, so nothing was changed or saved. Try again in a moment.':
    [
      'Hazırda çox sayda iş sahəsi istifadədədir, ona görə heç nə dəyişdirilmədi və saxlanılmadı. Bir azdan yenidən cəhd edin.',
      'Сейчас используется слишком много рабочих областей, поэтому ничего не изменено и не сохранено. Повторите попытку чуть позже.',
    ],
  'Demo workspaces are unavailable.': [
    'Demo iş sahələri əlçatan deyil.',
    'Демо-пространства недоступны.',
  ],
  'The service cannot hold workspaces right now, so nothing was saved. Try again later.': [
    'Xidmət hazırda iş sahələri saxlaya bilmir, ona görə heç nə saxlanılmadı. Sonra yenidən cəhd edin.',
    'Сервис сейчас не может держать рабочие области, поэтому ничего не сохранено. Повторите попытку позже.',
  ],
  'Your demo workspace is full.': ['Demo iş sahəniz doludur.', 'Ваша демо-область заполнена.'],
  'This temporary workspace has reached its size limit, so the change was not saved. Start a new demo session to begin again with an empty workspace.':
    [
      'Bu müvəqqəti iş sahəsi ölçü limitinə çatıb, ona görə dəyişiklik saxlanılmadı. Boş iş sahəsi ilə yenidən başlamaq üçün yeni demo sessiyası başladın.',
      'Эта временная рабочая область достигла предела размера, поэтому изменение не сохранено. Начните новую демо-сессию, чтобы начать заново с пустой рабочей областью.',
    ],

  // --- About this demo, V2.5 release 1 (``public/About``) ---------------------------------
  'A working demo with made-up customers': [
    'Müştəriləri uydurma olan işlək demo',
    'Рабочее демо с вымышленными клиентами',
  ],
  'ChurnSense shows a SaaS team which accounts need a call, and why. No company here is real: every account is synthetic data.':
    [
      'ChurnSense SaaS komandasına hansı hesablara və niyə zəng etmək lazım olduğunu göstərir. Buradakı heç bir şirkət real deyil: bütün hesablar sintetik məlumatdır.',
      'ChurnSense показывает SaaS-команде, каким аккаунтам нужен звонок и почему. Здесь нет реальных компаний: все аккаунты — синтетические данные.',
    ],
  'See whom to call': ['Kimə zəng edəcəyinizə baxın', 'Посмотреть, кому звонить'],
  'If you upload a file, it is checked and then deleted.': [
    'Fayl yükləsəniz, o yoxlanılır, sonra silinir.',
    'Если вы загрузите файл, он будет проверен и затем удалён.',
  ],
  'If you upload files, they are checked and then deleted.': [
    'Fayl yükləsəniz, onlar yoxlanılır, sonra silinir.',
    'Если вы загрузите файлы, они будут проверены и затем удалены.',
  ],
  'Use synthetic or test files only.': [
    'Yalnız sintetik və ya sınaq fayllarından istifadə edin.',
    'Используйте только синтетические или тестовые файлы.',
  ],
  'You choose CSV files': ['CSV fayllarını seçirsiniz', 'Вы выбираете CSV-файлы'],
  'One, or up to seven that link by account ID. They are read in memory, not saved.': [
    'Birini və ya hesab ID-si ilə bağlanan yeddiyə qədər faylı. Onlar yaddaşda oxunur, saxlanmır.',
    'Один или до семи, связанных по ID аккаунта. Они читаются в памяти и не сохраняются.',
  ],
  'Data Hub checks them': ['Məlumat mərkəzi onları yoxlayır', '«Центр данных» проверяет их'],
  'You see what is missing or wrong, and what the files can support.': [
    'Nəyin çatmadığını, nəyin səhv olduğunu və faylların hansı təhlilə yetdiyini görürsünüz.',
    'Вы видите, чего не хватает, где ошибки и для какого анализа этих файлов достаточно.',
  ],
  'The files are deleted': ['Fayllar silinir', 'Файлы удаляются'],
  'They never become part of Portfolio or any other page.': [
    'Onlar nə Portfelə, nə də başqa səhifəyə düşür.',
    'Они не попадают ни в «Портфель», ни на другие страницы.',
  ],
  'Use a synthetic or test file only.': [
    'Yalnız sintetik və ya sınaq faylından istifadə edin.',
    'Используйте только синтетический или тестовый файл.',
  ],
  '{0} The demo cannot tell whether a file holds real customers.': [
    '{0} Faylda real müştərilərin olub-olmadığını demo ayırd edə bilmir.',
    '{0} Демо не может определить, есть ли в файле реальные клиенты.',
  ],
  'Open Data Hub': ['Məlumat mərkəzini aç', 'Открыть «Центр данных»'],
  'You choose a CSV file': ['CSV faylı seçirsiniz', 'Вы выбираете CSV-файл'],
  'Its rows are read in memory, not saved.': [
    'Sətirləri yaddaşda oxunur, saxlanmır.',
    'Строки читаются в памяти и не сохраняются.',
  ],
  'Data Hub checks it': ['Məlumat mərkəzi onu yoxlayır', '«Центр данных» проверяет его'],
  'You see what is missing or wrong.': [
    'Nəyin çatmadığını və ya səhv olduğunu görürsünüz.',
    'Вы видите, чего не хватает и где ошибки.',
  ],
  'The file is deleted': ['Fayl silinir', 'Файл удаляется'],
  'It never becomes part of Portfolio or any other page.': [
    'O, nə Portfelə, nə də başqa səhifəyə düşür.',
    'Он не попадает ни в «Портфель», ни на другие страницы.',
  ],
  'No sign-in': ['Giriş tələb olunmur', 'Вход не нужен'],
  'There is no account to create.': ['Hesab yaratmaq lazım deyil.', 'Регистрироваться не нужно.'],
  'A temporary space of your own': ['Sizə məxsus müvəqqəti sahə', 'Ваше временное пространство'],
  'What you do in Actions and Measure is kept apart from other visitors. It is erased after {0} minutes without use, after four hours at most, or if the service restarts.':
    [
      '«Tədbirlər» və «Ölçmə» səhifələrində etdikləriniz digər ziyarətçilərdən ayrı saxlanılır. {0} dəqiqə istifadə olunmasa, ən çoxu dörd saatdan sonra və ya xidmət yenidən işə düşəndə silinir.',
      'То, что вы делаете в «Действиях» и «Измерении», хранится отдельно от других посетителей. Всё стирается через {0} минут без использования, самое позднее через четыре часа или при перезапуске сервиса.',
    ],
  'Telecom sample is separate': ['Telekom nümunəsi ayrıdır', 'Пример с телекомом отдельный'],
  'It is another example. Its numbers never mix with the SaaS ones.': [
    'Bu başqa bir nümunədir. Onun rəqəmləri SaaS rəqəmləri ilə heç vaxt qarışmır.',
    'Это другой пример. Его цифры никогда не смешиваются с цифрами SaaS.',
  ],
  'Open Telecom sample': ['Telekom nümunəsini aç', 'Открыть пример: телеком'],
};

/** The fixed sentences only the local preview's workflow API writes. */
export const LOCAL_WORKFLOW_SERVER: Messages = {
  'Local demonstration workspace: one fictional reviewer acts, with no sign-in, no organization and no tenant isolation. Do not enter real customer data.':
    [
      'Lokal nümayiş iş sahəsi: bir uydurma rəyçi işləyir; giriş, təşkilat və icarəçi ayrılığı yoxdur. Real müştəri məlumatlarını daxil etməyin.',
      'Локальное демонстрационное пространство: действует один вымышленный рецензент, без входа, без организации и без изоляции арендаторов. Не вводите реальные данные клиентов.',
    ],
  'The date is simulated on the synthetic timeline of the demo accounts and kept in the local file: it moves forward only when the reviewer moves it, never with real time.':
    [
      'Tarix demo hesabların sintetik zaman xəttində simulyasiya olunur və lokal faylda saxlanılır: yalnız rəyçi onu çəkdikdə irəliləyir, real vaxtla heç vaxt.',
      'Дата моделируется на синтетической шкале времени демо-аккаунтов и хранится в локальном файле: она движется вперёд, только когда рецензент её сдвигает, и никогда — с реальным временем.',
    ],
};

/** This build's sentences. */
export const PROFILE_MESSAGES: Messages = V2_PUBLIC ? PUBLIC_MESSAGES : LOCAL_MESSAGES;

/** This build's workflow server sentences: the local preview's, none in the public demo. */
export const PROFILE_WORKFLOW_SERVER: Messages = V2_PUBLIC ? {} : LOCAL_WORKFLOW_SERVER;
