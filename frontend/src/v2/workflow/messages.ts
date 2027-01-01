/**
 * The local workflow pages' words (Actions, Measure, an account's tasks) in
 * Azerbaijani and Russian, keyed by their English source, and the fixed
 * sentences the workflow API writes (``WORKFLOW_SERVER``): playbook copy and the
 * notes of its responses. A server sentence is translated only when the API
 * sent exactly this English; anything else is shown as sent, marked as English.
 */
import { V25_WORDS } from '../../app/words';
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { V2_PUBLIC } from '../flag';
import { V2_SHARED } from '../messages';
import { PROFILE_WORKFLOW_SERVER } from '../profileMessages';

export const WORKFLOW: Messages = {
  // --- the workspace bar and the shared parts -------------------------------------------
  'Workflow workspace': ['İş axını sahəsi', 'Рабочая область процесса'],
  'This workspace’s evidence has expired.': [
    'Bu iş sahəsinin sübutunun müddəti bitib.',
    'Срок данных этой рабочей области истёк.',
  ],
  'The synthetic snapshot of {0} is {1} {1|day|days} old on the simulated date, past the {2}-day limit, so nothing new can be proposed or enrolled here. Everything already recorded stays readable.':
    [
      V25_WORDS
        ? '{0} tarixli sintetik vəziyyət simulyasiya tarixində {1} gün köhnədir və {2} günlük həddi keçib, ona görə burada yeni heç nə təklif etmək və heç bir hesabı qoşmaq olmur. Artıq qeyd olunanların hamısı oxunaqlı qalır.'
        : '{0} tarixli sintetik vəziyyət simulyasiya tarixində {1} gün köhnədir və {2} günlük həddi keçib, ona görə burada yeni heç nə təklif edilə və ya qeydiyyata alına bilməz. Artıq qeyd olunanların hamısı oxunaqlı qalır.',
      'Синтетическому срезу от {0} на моделируемую дату {1} {1|день|дня|дней}, это больше предела в {2} {2|день|дня|дней}, поэтому здесь ничего нового нельзя предложить или включить. Всё уже записанное остаётся доступным для чтения.',
    ],
  'Simulated date {0}': ['Simulyasiya tarixi {0}', 'Моделируемая дата {0}'],
  'Acting as {0}': ['İcraçı: {0}', 'Действует: {0}'],
  'No sign-in, no organization': ['Giriş yoxdur, təşkilat yoxdur', 'Без входа и без организации'],
  'Move the date forward': ['Tarixi irəli çək', 'Сдвинуть дату вперёд'],
  'Move forward': ['İrəli çək', 'Сдвинуть'],
  '{0} {0|day|days}': ['{0} gün', '{0} {0|день|дня|дней}'],
  // --- the end of the page (V2.5, release 1) ---------------------------------------------
  'ChurnSense sends nothing to a customer, and no work starts before a person approves the task.': [
    'ChurnSense müştəriyə heç nə göndərmir və insan tapşırığı təsdiqləməyincə iş başlamır.',
    'ChurnSense ничего не отправляет клиентам, и работа не начинается, пока человек не одобрит задачу.',
  ],
  'Time in this demo': ['Bu demoda vaxt', 'Время в этом демо'],
  'Skip ahead in time': ['Vaxtı irəli çək', 'Перемотать время вперёд'],
  'Skip ahead': ['Vaxtı irəli çək', 'Перемотать вперёд'],
  'another number': ['başqa gün sayı', 'другое число'],
  'Days, 1 to {0}': ['Gün sayı, 1–{0}', 'Дней, от 1 до {0}'],
  'What comes of a call or an experiment is seen only weeks later. Skip ahead to see it without waiting.':
    [
      'Zəngin və ya eksperimentin nə verdiyi yalnız həftələr sonra görünür. Gözləmədən görmək üçün vaxtı irəli çəkin.',
      'Что дал звонок или эксперимент, видно только через несколько недель. Чтобы увидеть это без ожидания, перемотайте время вперёд.',
    ],
  'Loading the workflow…': ['İş axını yüklənir…', 'Загрузка процесса…'],
  'The workflow is not available.': ['İş axını əlçatan deyil.', 'Процесс недоступен.'],
  'About these outcomes': ['Bu nəticələr haqqında', 'Об этих исходах'],
  Synthetic: ['Sintetik', 'Синтетика'],
  'Synthetic demo outcomes — illustrative only, not real customer results.': [
    'Sintetik demo nəticələri — yalnız nümunə üçündür, real müştəri nəticələri deyil.',
    'Синтетические демо-исходы — только для иллюстрации, не реальные результаты клиентов.',
  ],
  'A simulated date.': ['Simulyasiya tarixi.', 'Моделируемая дата.'],
  'Manual, and approved first.': ['Əl ilə və əvvəlcə təsdiqlə.', 'Вручную и сначала с одобрения.'],
  'A playbook is guidance for a person. Nothing is sent to a customer, no discount or campaign is applied, and no work starts before a person approves the task.':
    [
      'İş planı insan üçün bələdçidir. Müştəriyə heç nə göndərilmir, endirim və ya kampaniya tətbiq olunmur, insan tapşırığı təsdiqləməmiş iş başlamır.',
      'Плейбук — подсказка для человека. Клиенту ничего не отправляется, скидки и кампании не применяются, и работа не начинается, пока человек не одобрит задачу.',
    ],
  'An order in time, not an effect.': [
    V25_WORDS ? 'Bu, təsir yox, zaman ardıcıllığıdır.' : 'Zamanda ardıcıllıq, təsir deyil.',
    'Порядок во времени, а не эффект.',
  ],
  'A link records that a completed task came before an observed outcome of the same account. It does not show that the task changed the outcome, and it is not revenue saved or churn avoided.':
    [
      'Əlaqə yalnız onu qeyd edir ki, tamamlanmış tapşırıq eyni hesabın müşahidə olunmuş nəticədən əvvəl olub. Bu, tapşırığın nəticəni dəyişdiyini göstərmir; qorunan gəlir və ya önlənmiş itki də deyil.',
      'Связь лишь фиксирует, что завершённая задача была раньше наблюдаемого исхода того же аккаунта. Она не показывает, что задача изменила исход, и это не сохранённая выручка и не избежанный отток.',
    ],
  'Descriptive only.': ['Yalnız təsviri.', 'Только описательно.'],
  'Accounts are compared by the arm they were assigned to, every one of them (intention to treat). No statistical test is run, no arm is called better, and the comparison does not establish that the treatment changed retention.':
    [
      'Hesablar təyin olunduqları qrupa görə, hamısı birlikdə müqayisə olunur (ITT prinsipi). Statistik test aparılmır, heç bir qrup daha yaxşı adlandırılmır və müqayisə müdaxilənin saxlamanı dəyişdiyini sübut etmir.',
      'Аккаунты сравниваются по группе, в которую их назначили, все без исключения (принцип ITT). Статистический тест не проводится, ни одна группа не называется лучшей, и сравнение не устанавливает, что воздействие изменило удержание.',
    ],
  'Recorded as a manual import.': ['Əl ilə idxal kimi qeyd edildi.', 'Записано как ручной импорт.'],

  // --- statuses, moves and labels -----------------------------------------------------
  Proposed: ['Təklif edilib', 'Предложена'],
  Approved: ['Təsdiqlənib', 'Одобрена'],
  'In progress': ['İcradadır', 'В работе'],
  Completed: ['Tamamlanıb', 'Завершена'],
  Dismissed: ['Rədd edilib', 'Отклонена'],
  Cancelled: ['Ləğv edilib', 'Отменена'],
  Approve: ['Təsdiqlə', 'Одобрить'],
  'Start work': ['İşə başla', 'Начать работу'],
  'Mark completed': ['Tamamlandı kimi qeyd et', 'Отметить завершённой'],
  Dismiss: ['Rədd et', 'Отклонить'],
  'Cancel task': ['Tapşırığı ləğv et', 'Отменить задачу'],
  Retained: ['Saxlanılıb', 'Удержан'],
  Churned: ['Ayrılıb', 'Ушёл'],
  Unknown: ['Naməlum', 'Неизвестно'],
  'Manual import': ['Əl ilə idxal', 'Ручной импорт'],
  'Synthetic demo': ['Sintetik demo', 'Синтетическое демо'],
  'Billing system': ['Billinq sistemi', 'Биллинговая система'],
  CRM: ['CRM', 'CRM'],
  Control: ['Kontrol', 'Контроль'],
  Treatment: ['Müdaxilə', 'Воздействие'],

  // --- refusals ---------------------------------------------------------------------
  'A person must approve the task before work starts.': [
    'İş başlamazdan əvvəl tapşırığı insan təsdiqləməlidir.',
    'Человек должен одобрить задачу до начала работы.',
  ],
  'The task is closed; a closed task never changes again.': [
    'Tapşırıq bağlanıb; bağlı tapşırıq bir daha dəyişmir.',
    'Задача закрыта; закрытая задача больше не меняется.',
  ],
  'The task cannot move to that status from where it is.': [
    'Tapşırıq indiki statusundan bu statusa keçə bilməz.',
    'Задача не может перейти в этот статус из текущего.',
  ],
  'Dismissing or cancelling a task needs a reason.': [
    'Tapşırığı rədd etmək və ya ləğv etmək üçün səbəb yazılmalıdır.',
    'Для отклонения или отмены задачи нужно указать причину.',
  ],
  'The task already has that status.': [
    'Tapşırıq artıq bu statusdadır.',
    'У задачи уже этот статус.',
  ],
  'The task already has that assignee.': [
    'Tapşırığın artıq bu icraçısı var.',
    'У задачи уже этот исполнитель.',
  ],
  'This playbook does not apply to the account’s current signals.': [
    'Bu iş planı hesabın hazırkı siqnallarına uyğun gəlmir.',
    'Этот плейбук не подходит к текущим сигналам аккаунта.',
  ],
  'The rules do not assess this account, so no playbook applies.': [
    'Qaydalar bu hesabı qiymətləndirmir, ona görə heç bir iş planı tətbiq olunmur.',
    'Правила не оценивают этот аккаунт, поэтому ни один плейбук не применяется.',
  ],
  'Choose one of the fictional demo assignees.': [
    'Uydurma demo icraçılardan birini seçin.',
    'Выберите одного из вымышленных демо-исполнителей.',
  ],
  'The due date is before the workflow’s date.': [
    'Son tarix iş axınının tarixindən əvvəldir.',
    'Срок раньше даты процесса.',
  ],
  'The due date is more than a year after the workflow’s date.': [
    'Son tarix iş axınının tarixindən bir ildən çox sonradır.',
    'Срок более чем через год после даты процесса.',
  ],
  'Choose what they said about staying.': [
    'Qalmaq barədə nə dediklərini seçin.',
    'Выберите, что сказали о том, останутся ли.',
  ],
  'Choose a day, today or later.': [
    'Bu günü və ya sonrakı bir günü seçin.',
    'Выберите день: сегодня или позже.',
  ],
  'Choose a day within a year.': [
    'Bir il ərzində bir gün seçin.',
    'Выберите день в пределах года.',
  ],
  'A next call is planned only after a talk.': [
    'Növbəti zəng yalnız danışıqdan sonra planlanır.',
    'Следующий звонок планируется только после разговора.',
  ],
  'The account has left, so no next call is planned.': [
    'Hesab ayrılıb, ona görə növbəti zəng planlanmır.',
    'Аккаунт ушёл, поэтому следующий звонок не планируется.',
  ],
  'This was already sent once with other content, so nothing was saved now. Reload the page and look before you save again.':
    [
      'Bu, bir dəfə başqa məzmunla göndərilib, ona görə indi heç nə yazılmadı. Səhifəni yeniləyin və yenidən yadda saxlamazdan əvvəl baxın.',
      'Это уже отправляли с другим содержанием, поэтому сейчас ничего не сохранено. Обновите страницу и посмотрите, прежде чем сохранять снова.',
    ],
  'Only the newest version of an experiment can be completed.': [
    'Nəticələri yalnız eksperimentin ən yeni versiyasında tamamlamaq olar.',
    'Дополнить исходы можно только в самой новой версии эксперимента.',
  ],
  'This account is not in this experiment version.': [
    'Bu hesab eksperimentin bu versiyasında yoxdur.',
    'Этого аккаунта нет в этой версии эксперимента.',
  ],
  'The account’s outcome window has not ended yet.': [
    'Hesabın gözləmə müddəti hələ bitməyib.',
    'Окно исхода этого аккаунта ещё не закончилось.',
  ],
  'The outcome of this account is already known.': [
    'Bu hesabın nəticəsi artıq məlumdur.',
    'Исход этого аккаунта уже известен.',
  ],
  // --- how a call went, and what the customer said (V2.5, release 1) ---
  'We talked': ['Danışdıq', 'Поговорили'],
  'Asked to call back': ['Sonra zəng istədi', 'Просили перезвонить'],
  'No answer': ['Cavab vermədi', 'Не ответили'],
  'Plans to stay': ['Qalmağı planlaşdırır', 'Планирует остаться'],
  'Not sure yet': ['Hələ qərar verməyib', 'Пока не решили'],
  'Plans to leave': ['Ayrılmağı planlaşdırır', 'Планирует уйти'],
  // --- agreed calls, and what to continue first (V2.5, release 1) ---
  'Continue these first': ['Əvvəlcə bunları davam etdirin', 'Сначала продолжите эти'],
  '{0} {0|task|tasks}': ['{0} tapşırıq', '{0} {0|задача|задачи|задач}'],
  'Not called yet': ['Hələ zəng edilməyib', 'Ещё не звонили'],
  Today: ['Bu gün', 'Сегодня'],
  '{0}, overdue': ['{0}, vaxtı keçib', '{0}, просрочено'],
  'Agreed calls': ['Razılaşdırılmış zənglər', 'Согласованные звонки'],
  Overdue: ['Vaxtı keçib', 'Просрочено'],
  'agreed with the customer': ['müştəri ilə razılaşdırılıb', 'согласовано с клиентом'],
  'to try again': ['yenidən cəhd', 'повторная попытка'],
  'No answer came back, so this may already be saved. Look whether it is on the page before you send it again.':
    [
      'Cavab gəlmədi, ona görə bu artıq yazılmış ola bilər. Yenidən göndərməzdən əvvəl səhifədə olub-olmadığına baxın.',
      'Ответ не пришёл, поэтому запись, возможно, уже сделана. Прежде чем отправлять снова, посмотрите, нет ли её на странице.',
    ],
  // --- the last 7 days (V2.5, release 1) ---
  'Actions sections': ['«Tədbirlər» səhifəsinin bölmələri', 'Разделы страницы «Действия»'],
  'Last 7 days': ['Son 7 gün', 'Последние 7 дней'],
  'Calls written down in tasks, the made-up examples included.': [
    'Tapşırıqlarda qeyd olunan zənglər, uydurma nümunələr də daxil olmaqla.',
    'Звонки, записанные в задачах, включая вымышленные примеры.',
  ],
  'Loading the calls…': ['Zənglər yüklənir…', 'Загрузка звонков…'],
  // The figure stands above its words, so they agree with it: one is not said as many.
  '{0|customer|customers} talked to': [
    'müştəri ilə danışılıb',
    '{0|клиент|клиента|клиентов}, с кем поговорили',
  ],
  '{0|call|calls} without a talk': [
    'zəngdə söhbət alınmayıb',
    '{0|звонок|звонка|звонков} без разговора',
  ],
  'agreed next {0|call|calls}': [
    'razılaşdırılmış növbəti zəng',
    '{0|согласованный следующий звонок|согласованных следующих звонка|согласованных следующих звонков}',
  ],
  'agreed next {0|call|calls}, {1} overdue': [
    'razılaşdırılmış növbəti zəng, vaxtı keçən: {1}',
    '{0|согласованный следующий звонок|согласованных следующих звонка|согласованных следующих звонков}, просрочено: {1}',
  ],
  '{0|task|tasks} still open': [
    'tapşırıq hələ açıqdır',
    '{0|задача ещё открыта|задачи ещё открыты|задач ещё открыто}',
  ],
  '{0|task|tasks} still open, {1} overdue': [
    'tapşırıq hələ açıqdır, vaxtı keçən: {1}',
    '{0|задача ещё открыта|задачи ещё открыты|задач ещё открыто}, просрочено: {1}',
  ],
  'Earlier 7 days': ['Əvvəlki 7 gün', 'Предыдущие 7 дней'],
  'Later 7 days': ['Sonrakı 7 gün', 'Следующие 7 дней'],
  'Show the agreed calls': ['Razılaşdırılmış zəngləri göstər', 'Показать согласованные звонки'],
  'How each one went': ['Hər biri necə keçdi', 'Как прошёл каждый'],
  'Plans to stay: {0}': ['Qalmağı planlaşdırır: {0}', 'Планируют остаться: {0}'],
  'Not sure yet: {0}': ['Hələ qərar verməyib: {0}', 'Пока не решили: {0}'],
  'Plans to leave: {0}': ['Ayrılmağı planlaşdırır: {0}', 'Планируют уйти: {0}'],
  'Nobody has said yet whether they plan to stay.': [
    'Hələ heç kim qalıb-qalmayacağını deməyib.',
    'Пока никто не сказал, планирует ли остаться.',
  ],
  'No note': ['Qeyd yoxdur', 'Без заметки'],
  '{0} {0|call|calls} shown of {1}': [
    '{1} zəngdən {0} zəng göstərilir',
    '{0|Показан|Показаны|Показано} {0} {0|звонок|звонка|звонков} из {1}',
  ],
  'Nothing was written down in these days': [
    'Bu günlərdə heç nə qeyd olunmayıb',
    'За эти дни ничего не записано',
  ],
  'When a call is made, its result is written in the task.': [
    'Zəng ediləndə nəticəsi tapşırığa yazılır.',
    'Когда звонок сделан, его результат записывают в задаче.',
  ],
  'This is what customers said. Who really stayed is seen later.': [
    'Bu, müştərilərin dedikləridir. Kimin həqiqətən qaldığı sonra görünür.',
    'Это то, что сказали клиенты. Кто действительно остался, видно позже.',
  ],
  'See the outcomes in Measure': [
    'Nəticələrə «Ölçmə» səhifəsində bax',
    'Смотреть исходы в «Измерении»',
  ],
  '{0} recorded a try': ['{0} cəhdi qeyd etdi', '{0}: записана попытка'],
  'This account already has an open task from this playbook.': [
    'Bu hesabın bu iş planı üzrə artıq açıq tapşırığı var.',
    'У этого аккаунта уже есть открытая задача по этому плейбуку.',
  ],
  'The task’s playbook version is no longer served.': [
    'Tapşırığın iş planı versiyası artıq təqdim olunmur.',
    'Версия плейбука этой задачи больше не обслуживается.',
  ],
  'It no longer exists, or never did.': [
    'Bu artıq mövcud deyil və ya heç olmayıb.',
    'Этого больше нет или никогда не было.',
  ],
  ...(V2_PUBLIC
    ? {}
    : {
        'This workspace was made with other demo accounts, so its tasks and outcomes do not belong to the accounts shown now. Nothing in it was changed. To start one for these accounts, reset it with the command below: a copy of this one is kept first.':
          [
            'Bu iş sahəsi başqa demo hesabları ilə yaradılıb, ona görə tapşırıqları və nəticələri indi göstərilən hesablara aid deyil. Orada heç nə dəyişməyib. Bu hesablar üçün yenisini başlatmaq istəyirsinizsə, onu aşağıdakı əmrlə sıfırlayın: əvvəlcə bu iş sahəsinin surəti saxlanır.',
            'Эта рабочая область создана с другими демо-аккаунтами, поэтому её задачи и исходы не относятся к показанным сейчас. В ней ничего не изменилось. Чтобы начать новую для этих аккаунтов, сбросьте её командой ниже: сначала сохраняется копия этой.',
          ],
      }),
  'There is no demo account with that ID.': [
    'Bu ID ilə demo hesab yoxdur.',
    'Демо-аккаунта с таким ID нет.',
  ],
  'No outcome was recorded. Each reason is listed below.': [
    'Heç bir nəticə qeyd olunmadı. Hər səbəb aşağıda göstərilib.',
    'Ни один исход не записан. Каждая причина указана ниже.',
  ],
  'The record breaks its contract. Each reason is listed below.': [
    'Qeyd öz müqaviləsini pozur. Hər səbəb aşağıda göstərilib.',
    'Запись нарушает свой контракт. Каждая причина указана ниже.',
  ],
  'A value is not valid. Each reason is listed below.': [
    'Dəyər etibarlı deyil. Hər səbəb aşağıda göstərilib.',
    'Значение недопустимо. Каждая причина указана ниже.',
  ],
  'It conflicts with a record that already exists.': [
    'Bu, artıq mövcud olan qeydlə ziddiyyət təşkil edir.',
    'Это противоречит уже существующей записи.',
  ],
  'Enrollment must start on or after the workflow’s date.': [
    V25_WORDS
      ? 'Hesabların qoşulması iş axınının tarixində və ya ondan sonra başlamalıdır.'
      : 'Qeydiyyat iş axınının tarixində və ya ondan sonra başlamalıdır.',
    V25_WORDS
      ? 'Набор должен начинаться в дату процесса или позже.'
      : 'Включение должно начинаться в дату процесса или позже.',
  ],
  'No account was enrolled: some are not eligible. Each reason is listed below.': [
    V25_WORDS
      ? 'Heç bir hesab qoşulmadı: bəziləri uyğun deyil. Hər səbəb aşağıda göstərilib.'
      : 'Heç bir hesab qeydiyyata alınmadı: bəziləri uyğun deyil. Hər səbəb aşağıda göstərilib.',
    'Ни один аккаунт не включён: некоторые не подходят. Каждая причина указана ниже.',
  ],
  'No account was enrolled: some are already in this experiment version.': [
    V25_WORDS
      ? 'Heç bir hesab qoşulmadı: bəziləri artıq bu eksperiment versiyasındadır.'
      : 'Heç bir hesab qeydiyyata alınmadı: bəziləri artıq bu eksperiment versiyasındadır.',
    'Ни один аккаунт не включён: некоторые уже есть в этой версии эксперимента.',
  ],
  'Enrollment has not started yet.': [
    V25_WORDS ? 'Hesabların qoşulması hələ başlamayıb.' : 'Qeydiyyat hələ başlamayıb.',
    V25_WORDS ? 'Набор ещё не начался.' : 'Включение ещё не началось.',
  ],
  'Enrollment has ended.': [
    V25_WORDS ? 'Hesabların qoşulması bitib.' : 'Qeydiyyat bitib.',
    V25_WORDS ? 'Набор завершён.' : 'Включение завершено.',
  ],
  'Only the newest version of an experiment enrolls accounts.': [
    V25_WORDS
      ? 'Hesabları yalnız eksperimentin ən yeni versiyası qoşur.'
      : 'Hesabları yalnız eksperimentin ən yeni versiyası qeydiyyata alır.',
    'Аккаунты включает только самая новая версия эксперимента.',
  ],
  'The analysis date is before the assignments.': [
    'Təhlil tarixi təyinatlardan əvvəldir.',
    'Дата анализа раньше назначений.',
  ],
  'Only a retained or churned outcome can be linked.': [
    'Yalnız saxlanılmış və ya ayrılmış nəticə əlaqələndirilə bilər.',
    'Связать можно только исход «удержан» или «ушёл».',
  ],
  'The task was completed after the outcome window ended.': [
    'Tapşırıq nəticə pəncərəsi bitdikdən sonra tamamlanıb.',
    'Задача завершена после окончания окна исхода.',
  ],
  'Only a completed task can be linked.': [
    'Yalnız tamamlanmış tapşırıq əlaqələndirilə bilər.',
    'Связать можно только завершённую задачу.',
  ],
  'The task and the outcome are of different accounts.': [
    'Tapşırıq və nəticə fərqli hesablara aiddir.',
    'Задача и исход относятся к разным аккаунтам.',
  ],
  'This task and outcome are already linked.': [
    'Bu tapşırıq və nəticə artıq əlaqələndirilib.',
    'Эта задача и исход уже связаны.',
  ],
  'Too many requests in a short time. Wait a moment and try again.': [
    'Qısa müddətdə çox sorğu göndərildi. Bir az gözləyin və yenidən cəhd edin.',
    'Слишком много запросов за короткое время. Подождите и попробуйте снова.',
  ],
  'The change was refused.': ['Dəyişiklik rədd edildi.', 'Изменение отклонено.'],

  // --- an account's tasks (Account page) ------------------------------------------------
  'Retention tasks': ['Saxlama tapşırıqları', 'Задачи удержания'],
  'Loading the playbooks…': ['İş planları yüklənir…', 'Загрузка плейбуков…'],
  'No playbook applies: the rules found no attention or watch signal.': [
    'Heç bir iş planı tətbiq olunmur: qaydalar diqqət və ya nəzarət siqnalı tapmayıb.',
    'Ни один плейбук не применяется: правила не нашли сигнала «внимание» или «наблюдение».',
  ],
  'No playbook applies: the rules do not assess this account.': [
    'Heç bir iş planı tətbiq olunmur: qaydalar bu hesabı qiymətləndirmir.',
    'Ни один плейбук не применяется: правила не оценивают этот аккаунт.',
  ],
  'Playbooks that apply': ['Uyğun iş planları', 'Подходящие плейбуки'],
  'Signals behind it': ['Əsasındakı siqnallar', 'Сигналы в основе'],
  'An open task from this playbook exists.': [
    'Bu iş planı üzrə açıq tapşırıq var.',
    'По этому плейбуку уже есть открытая задача.',
  ],
  'Open task': ['Tapşırığı aç', 'Открыть задачу'],
  'Assignee (optional)': ['İcraçı (istəyə görə)', 'Исполнитель (необязательно)'],
  'Nobody yet': ['Hələ heç kim', 'Пока никто'],
  'Due date (optional)': ['Son tarix (istəyə görə)', 'Срок (необязательно)'],
  'Propose a task': ['Tapşırıq təklif et', 'Предложить задачу'],
  'Task proposed. It waits for a person to approve it.': [
    'Tapşırıq təklif edildi. İnsanın təsdiqini gözləyir.',
    'Задача предложена. Она ждёт одобрения человека.',
  ],
  'Tasks for this account': ['Bu hesabın tapşırıqları', 'Задачи этого аккаунта'],
  'proposed {0}': ['təklif edilib: {0}', 'предложена {0}'],

  // --- Actions ------------------------------------------------------------------------
  Actions: ['Tədbirlər', 'Действия'],
  'Propose a task from an account’s signals, approve it, do the work by hand and record that it was done. Every move is checked by the server and kept in the task’s history.':
    [
      'Hesabın siqnallarından tapşırıq təklif edin, onu təsdiqləyin, işi əl ilə görün və tamamlandığını qeyd edin. Hər addımı server yoxlayır və tapşırığın tarixçəsində saxlayır.',
      'Предложите задачу по сигналам аккаунта, одобрите её, выполните работу вручную и отметьте, что она сделана. Каждый шаг проверяет сервер и сохраняет в истории задачи.',
    ],
  Tasks: ['Tapşırıqlar', 'Задачи'],
  '{0} {0|task|tasks} in the workflow': [
    'İş axınında {0} tapşırıq',
    '{0} {0|задача|задачи|задач} в процессе',
  ],
  'Loading the tasks…': ['Tapşırıqlar yüklənir…', 'Загрузка задач…'],
  'Filter by status': ['Statusa görə süz', 'Фильтр по статусу'],
  'No task matches': ['Uyğun tapşırıq yoxdur', 'Нет подходящих задач'],
  'Propose a task from an account’s page, or clear the status filter.': [
    'Hesab səhifəsindən tapşırıq təklif edin və ya status süzgəcini təmizləyin.',
    'Предложите задачу на странице аккаунта или сбросьте фильтр статуса.',
  ],
  // V2.5, release 1: the list in the order of work.
  // --- Actions (V2.5, release 1) ------------------------------------------------------------
  'Plan a call, make it, and write down how it went.': [
    'Zəngi planlayın, edin və necə keçdiyini yazın.',
    'Запланируйте звонок, позвоните и запишите, как он прошёл.',
  ],
  'The {0} example tasks and the people are made up. The accounts and amounts are from the demo data.':
    [
      'Nümunə üçün verilən {0} tapşırıq və oradakı adamlar uydurmadır. Hesablar və məbləğlər demo məlumatlarından götürülüb.',
      'Эти {0} {0|задача|задачи|задач} и люди в них придуманы для примера. Аккаунты и суммы взяты из демо-данных.',
    ],
  'Finished tasks stand among the others.': [
    'Bitmiş tapşırıqlar qalanların arasındadır.',
    'Завершённые задачи стоят среди остальных.',
  ],
  'Choose a currency to order by amount.': [
    'Məbləğə görə sıralamaq üçün valyuta seçin.',
    'Чтобы упорядочить по сумме, выберите валюту.',
  ],
  'Choose whom to call': ['Kimə zəng edəcəyinizi seçin', 'Выбрать, кому звонить'],
  'No task has been planned': ['Heç bir tapşırıq planlanmayıb', 'Ни одна задача не запланирована'],
  'Plan a call from the list of accounts, or from one account.': [
    'Zəngi hesablar siyahısından və ya bir hesabdan planlayın.',
    'Запланируйте звонок из списка аккаунтов или со страницы одного аккаунта.',
  ],
  'MRR is the amount on {0}, the date of the data, not on the day a task was planned.': [
    'MRR məlumatların tarixindəki ({0}) məbləğdir, tapşırığın planlandığı günün deyil.',
    'MRR — это сумма на {0}, дату данных, а не на день, когда задачу запланировали.',
  ],
  'Finished tasks come last.': ['Bitmiş tapşırıqlar sondadır.', 'Завершённые задачи — в конце.'],
  Everyone: ['Hamısı', 'Все'],
  Order: ['Sıralama', 'Порядок'],
  'Due date': ['Son tarix', 'По сроку'],
  'Newest first': ['Əvvəl yenilər', 'Сначала новые'],
  'More filters': ['Digər filtrlər', 'Ещё фильтры'],
  'More filters ({0} on)': ['Digər filtrlər (seçilib: {0})', 'Ещё фильтры (выбрано: {0})'],
  'Fewer filters': ['Filtrləri yığ', 'Свернуть фильтры'],
  'Fewer filters ({0} on)': ['Filtrləri yığ (seçilib: {0})', 'Свернуть фильтры (выбрано: {0})'],
  '{0} {0|day|days} overdue': ['Vaxtı {0} gün keçib', 'Просрочено на {0} {0|день|дня|дней}'],
  'Finished tasks': ['Bitmiş tapşırıqlar', 'Завершённые задачи'],
  'Show finished tasks': ['Bitmiş tapşırıqları göstər', 'Показать завершённые задачи'],
  'Show finished tasks ({0})': [
    'Bitmiş tapşırıqları göstər ({0})',
    'Показать завершённые задачи ({0})',
  ],
  'Hide finished tasks': ['Bitmiş tapşırıqları gizlət', 'Скрыть завершённые задачи'],
  'No open task left': ['Açıq tapşırıq qalmayıb', 'Открытых задач не осталось'],
  'Propose a task from an account’s page.': [
    'Hesab səhifəsindən tapşırıq təklif edin.',
    'Предложите задачу на странице аккаунта.',
  ],
  'No task fits the filters chosen.': [
    'Seçilmiş filtrlərə uyğun tapşırıq yoxdur.',
    'Под выбранные фильтры не подходит ни одна задача.',
  ],
  Account: ['Hesab', 'Аккаунт'],
  Playbook: ['İş planı', 'Плейбук'],
  Status: ['Status', 'Статус'],
  Assignee: ['İcraçı', 'Исполнитель'],
  Due: ['Son tarix', 'Срок'],
  '{0} {0|task|tasks} shown of {1}': [
    '{1} tapşırıqdan {0} göstərilir',
    '{0|Показана|Показаны|Показано} {0} {0|задача|задачи|задач} из {1}',
  ],
  Close: ['Bağla', 'Закрыть'],
  'Loading the task…': ['Tapşırıq yüklənir…', 'Загрузка задачи…'],
  'Evidence from the rules as of {0}': ['Qaydaların sübutu, {0} tarixinə', 'Данные правил на {0}'],
  'Open the account': ['Hesabı aç', 'Открыть аккаунт'],
  'Signals behind this task': ['Bu tapşırığın əsasındakı siqnallar', 'Сигналы в основе задачи'],
  'Playbook steps, done by a person': [
    'İş planının addımları, insan tərəfindən icra olunur',
    'Шаги плейбука, выполняет человек',
  ],
  Reason: ['Səbəb', 'Причина'],
  'This task is closed. Its record no longer changes.': [
    'Bu tapşırıq bağlanıb. Onun qeydi artıq dəyişmir.',
    'Эта задача закрыта. Её запись больше не меняется.',
  ],
  'Save assignee': ['İcraçını saxla', 'Сохранить исполнителя'],
  'Move the task': ['Tapşırığı keçir', 'Перевести задачу'],
  'Reason (required)': ['Səbəb (mütləq)', 'Причина (обязательно)'],
  'Confirm: {0}': ['Təsdiq: {0}', 'Подтвердить: {0}'],
  '{0} proposed the task': ['{0} tapşırığı təklif etdi', '{0}: задача предложена'],
  '{0} assigned it to {1}': ['{0} onu {1} adlı icraçıya təyin etdi', '{0}: назначено — {1}'],
  '{0} removed the assignee': ['{0} icraçını çıxardı', '{0}: исполнитель снят'],
  'The latest {0} of {1} are listed here.': [
    'Burada {1} qeyddən ən sonuncu {0} göstərilir.',
    'Здесь показаны последние {0} из {1}.',
  ],
  '{0} reassigned it from {1} to {2}': [
    '{0} onu {1} adlı icraçıdan {2} adlı icraçıya keçirdi',
    '{0}: переназначено — с {1} на {2}',
  ],
  '{0} removed the assignee, {1}': ['{0} icraçını çıxardı: {1}', '{0}: исполнитель снят — {1}'],
  '{0} moved it from {1} to {2}': [
    '{0} statusu dəyişdi: {1} → {2}',
    '{0}: статус изменён — {1} → {2}',
  ],
  'History (append-only)': ['Tarixçə (yalnız əlavə olunur)', 'История (только дополняется)'],
  'Task history': ['Tapşırığın tarixçəsi', 'История задачи'],
  'Observed outcomes after this task': [
    'Bu tapşırıqdan sonra müşahidə olunan nəticələr',
    'Исходы, наблюдавшиеся после этой задачи',
  ],
  'Linked outcomes': ['Əlaqələndirilmiş nəticələr', 'Связанные исходы'],
  'Linked: {0}, window {1} to {2}': [
    'Əlaqələndirilib: {0}, pəncərə {1} – {2}',
    'Связано: {0}, окно {1} – {2}',
  ],
  'No observed outcome of this account can be linked to this task yet.': [
    'Bu hesabın müşahidə olunmuş heç bir nəticəsi hələ bu tapşırıqla əlaqələndirilə bilməz.',
    'Ни один наблюдаемый исход этого аккаунта пока нельзя связать с этой задачей.',
  ],
  'Outcomes that can be linked': [
    'Əlaqələndirilə bilən nəticələr',
    'Исходы, которые можно связать',
  ],
  'Window {0} to {1}, observed {2}': [
    'Pəncərə {0} – {1}, müşahidə: {2}',
    'Окно {0} – {1}, наблюдение {2}',
  ],
  'MRR {0} → {1}': ['MRR {0} → {1}', 'MRR {0} → {1}'],
  'Link as an order in time': [
    'Zaman ardıcıllığı kimi əlaqələndir',
    'Связать как порядок во времени',
  ],
  '{0} {0|outcome|outcomes} of this account cannot be linked.': [
    'Bu hesabın {0} nəticəsi əlaqələndirilə bilməz.',
    '{0} {0|исход|исхода|исходов} этого аккаунта нельзя связать.',
  ],

  // --- Measure ------------------------------------------------------------------------
  Measure: ['Ölçmə', 'Измерение'],
  'What was observed after the fact: retention by window and currency, experiments described by assigned arm, and outcomes recorded by hand. Nothing here says why an account stayed or left.':
    [
      'Faktdan sonra müşahidə olunanlar: pəncərə və valyuta üzrə saxlama, təyin olunmuş qrupa görə təsvir edilən eksperimentlər və əl ilə qeyd olunan nəticələr. Burada heç nə hesabın niyə qaldığını və ya ayrıldığını demir.',
      'То, что наблюдалось постфактум: удержание по окнам и валютам, эксперименты, описанные по назначенной группе, и исходы, записанные вручную. Ничто здесь не говорит, почему аккаунт остался или ушёл.',
    ],
  'Retention by window': ['Pəncərə üzrə saxlama', 'Удержание по окну'],
  'As of {0}, the workflow’s date': ['{0} tarixinə, iş axınının tarixi', 'На {0}, дату процесса'],
  'Outcome window': ['Nəticə pəncərəsi', 'Окно исхода'],
  '{0} to {1}': ['{0} – {1}', '{0} – {1}'],
  'Loading the measures…': ['Göstəricilər yüklənir…', 'Загрузка показателей…'],
  'No outcome is recorded yet': ['Hələ heç bir nəticə qeyd olunmayıb', 'Исходы ещё не записаны'],
  'Record an outcome below, or generate synthetic outcomes for an experiment.': [
    'Aşağıda nəticə qeyd edin və ya eksperiment üçün sintetik nəticələr yaradın.',
    'Запишите исход ниже или создайте синтетические исходы для эксперимента.',
  ],
  '{0} {0|record|records} in this window: {1} manual, {2} synthetic.': [
    'Bu pəncərədə {0} qeyd: {1} əl ilə, {2} sintetik.',
    'В этом окне {0} {0|запись|записи|записей}: вручную {1}, синтетических {2}.',
  ],
  'Logo retention': ['Müştəri saxlama (logo)', 'Удержание клиентов'],
  '{0} of {1} accounts with an observed outcome': [
    'Müşahidə olunmuş nəticəsi olan {1} hesabdan {0}',
    '{0} из {1} аккаунтов с наблюдаемым исходом',
  ],
  'Outcome coverage': ['Nəticə əhatəsi', 'Покрытие исходами'],
  '{0} observed of {1} matured': [
    'Müddəti bitmiş {1} hesabdan {0} müşahidə olunub',
    'Наблюдается {0} из {1} с завершённым окном',
  ],
  'Unknown outcomes': ['Naməlum nəticələr', 'Неизвестные исходы'],
  'Counted as neither retained nor churned': [
    'Nə saxlanılmış, nə də ayrılmış kimi sayılır',
    'Не считаются ни удержанными, ни ушедшими',
  ],
  'Not yet observed': ['Hələ müşahidə olunmayıb', 'Ещё не наблюдалось'],
  'Never counted as churned or zero MRR': [
    'Heç vaxt ayrılmış və ya sıfır MRR kimi sayılmır',
    'Никогда не считаются ушедшими или нулевым MRR',
  ],
  '{0}%': ['{0}%', '{0}%'],
  'Revenue retention by currency': [
    'Valyuta üzrə gəlir saxlanması',
    'Удержание выручки по валютам',
  ],
  Currency: ['Valyuta', 'Валюта'],
  'Starting MRR, observed': ['Başlanğıc MRR, müşahidə olunan', 'Начальный MRR, наблюдаемый'],
  'Starting MRR, unknown': ['Başlanğıc MRR, naməlum', 'Начальный MRR, неизвестный'],
  'How these are measured': ['Bunlar necə ölçülür', 'Как это измеряется'],
  Experiments: ['Eksperimentlər', 'Эксперименты'],
  'Declared before enrollment · arms assigned by the server · descriptive': [
    V25_WORDS
      ? 'Hesablar qoşulmazdan əvvəl elan olunur · qrupları server təyin edir · təsviri'
      : 'Qeydiyyatdan əvvəl elan olunur · qrupları server təyin edir · təsviri',
    V25_WORDS
      ? 'Объявлены до набора · группы назначает сервер · описательно'
      : 'Объявлены до включения · группы назначает сервер · описательно',
  ],
  Experiment: ['Eksperiment', 'Эксперимент'],
  'Loading the experiments…': ['Eksperimentlər yüklənir…', 'Загрузка экспериментов…'],
  'No experiment is declared yet.': [
    'Hələ heç bir eksperiment elan olunmayıb.',
    'Экспериментов ещё нет.',
  ],
  Objective: ['Məqsəd', 'Цель'],
  Hypothesis: ['Fərziyyə', 'Гипотеза'],
  Enrollment: V25_WORDS ? ['Hesabların qoşulması', 'Набор'] : ['Qeydiyyat', 'Включение'],
  '{0} {0|day|days} after assignment': [
    'Təyinatdan {0} gün sonra',
    'Через {0} {0|день|дня|дней} после назначения',
  ],
  Assigned: ['Təyin olunub', 'Назначено'],
  '{0} · control {1}, treatment {2}': [
    '{0} · kontrol {1}, müdaxilə {2}',
    '{0} · контроль {1}, воздействие {2}',
  ],
  'Accounts to enroll': [
    V25_WORDS ? 'Qoşulacaq hesablar' : 'Qeydiyyata alınacaq hesablar',
    V25_WORDS ? 'Сколько аккаунтов включить' : 'Аккаунтов для включения',
  ],
  'Enroll the next eligible accounts': [
    V25_WORDS ? 'Növbəti uyğun hesabları qoş' : 'Növbəti uyğun hesabları qeydiyyata al',
    'Включить следующие подходящие аккаунты',
  ],
  'Generate synthetic outcomes': ['Sintetik nəticələr yarat', 'Создать синтетические исходы'],
  '{0} eligible {0|account|accounts} not yet enrolled.': [
    V25_WORDS ? '{0} uyğun hesab hələ qoşulmayıb.' : '{0} uyğun hesab hələ qeydiyyata alınmayıb.',
    '{0} {0|подходящий аккаунт|подходящих аккаунта|подходящих аккаунтов} ещё не включено.',
  ],
  '{0} {0|account|accounts} enrolled; the server assigned each arm at random.': [
    V25_WORDS
      ? '{0} hesab qoşuldu; server hər birinin qrupunu təsadüfi təyin etdi.'
      : '{0} hesab qeydiyyata alındı; server hər birinin qrupunu təsadüfi təyin etdi.',
    'Включено {0} {0|аккаунт|аккаунта|аккаунтов}; сервер назначил каждому группу случайно.',
  ],
  '{0} recorded, {1} left missing on purpose, {2} not yet matured, {3} already recorded.': [
    '{0} qeyd olundu, {1} qəsdən boş saxlanıldı, {2} hələ müddəti bitməyib, {3} artıq qeyd olunub.',
    'Записано {0}, намеренно оставлено без данных {1}, окно не завершено у {2}, уже записано {3}.',
  ],
  'Loading the analysis…': ['Təhlil yüklənir…', 'Загрузка анализа…'],
  'Intention-to-treat description as of {0}': [
    '{0} tarixinə ITT prinsipi ilə təsvir',
    'Описание по принципу ITT на {0}',
  ],
  'Assigned accounts by arm': [
    'Qruplar üzrə təyin olunmuş hesablar',
    'Назначенные аккаунты по группам',
  ],
  Arm: ['Qrup', 'Группа'],
  Matured: ['Müddəti bitib', 'Окно завершено'],
  Missing: ['Məlumat yoxdur', 'Нет данных'],
  'ITT retention': ['ITT saxlama', 'Удержание ITT'],
  'ITT difference, treatment minus control': [
    'ITT fərqi (müdaxilə qrupu − kontrol qrupu)',
    'Разница ITT, воздействие минус контроль',
  ],
  '{0} pp': ['{0} f.b.', '{0} п.п.'],
  'Observed outcomes only (a diagnostic, not the ITT estimate)': [
    'Yalnız müşahidə olunan nəticələr (diaqnostika, ITT qiymətləndirməsi deyil)',
    'Только наблюдаемые исходы (диагностика, не оценка ITT)',
  ],
  Limitations: ['Məhdudiyyətlər', 'Ограничения'],
  'Declare a new experiment': ['Yeni eksperiment elan et', 'Объявить новый эксперимент'],
  'Business as usual.': ['Adi qaydada.', 'Как обычно.'],
  'A human-led check-in (simulated; nothing is sent).': [
    'İnsan tərəfindən aparılan yoxlama görüşü (simulyasiya; heç nə göndərilmir).',
    'Встреча-проверка, которую проводит человек (моделируется; ничего не отправляется).',
  ],
  Name: ['Ad', 'Название'],
  'Enrollment starts': [
    V25_WORDS ? 'Qoşulma başlayır' : 'Qeydiyyat başlayır',
    V25_WORDS ? 'Начало набора' : 'Начало включения',
  ],
  'Enrollment ends': [
    V25_WORDS ? 'Qoşulma bitir' : 'Qeydiyyat bitir',
    V25_WORDS ? 'Конец набора' : 'Конец включения',
  ],
  'Outcome window, days': [
    V25_WORDS ? 'Nəticə neçə gün gözlənilir' : 'Nəticə pəncərəsi, gün',
    V25_WORDS ? 'Сколько дней ждать исхода' : 'Окно исхода, дней',
  ],
  'Control share': ['Kontrol payı', 'Доля контроля'],
  '{0}% control': ['{0}% kontrol', '{0}% контроль'],
  'Declare the experiment': ['Eksperimenti elan et', 'Объявить эксперимент'],
  'A declared experiment never changes: a changed design is a new version. Arms are always chosen by the server.':
    [
      'Elan olunmuş eksperiment heç vaxt dəyişmir: dəyişdirilmiş dizayn yeni versiyadır. Qrupları həmişə server seçir.',
      'Объявленный эксперимент никогда не меняется: изменённый дизайн — это новая версия. Группы всегда выбирает сервер.',
    ],
  'Record an outcome': ['Nəticə qeyd et', 'Записать исход'],
  'Stored as a manual import, for a demo account': [
    'Demo hesab üçün əl ilə idxal kimi saxlanılır',
    'Сохраняется как ручной импорт для демо-аккаунта',
  ],
  'Account ID': [V25_WORDS ? 'Hesab ID-si' : 'Hesab ID', 'ID аккаунта'],
  'Window starts': ['Pəncərə başlayır', 'Начало окна'],
  'Window ends (observed on)': ['Pəncərə bitir (müşahidə tarixi)', 'Конец окна (дата наблюдения)'],
  Outcome: ['Nəticə', 'Исход'],
  'Starting MRR': ['Başlanğıc MRR', 'Начальный MRR'],
  'Ending MRR': ['Son MRR', 'Конечный MRR'],
  'Record the outcome': ['Nəticəni qeyd et', 'Записать исход'],
  'Recorded outcomes': ['Qeyd olunmuş nəticələr', 'Записанные исходы'],
  '{0} {0|record|records}, newest window first': [
    '{0} qeyd, ən yeni pəncərə əvvəldə',
    '{0} {0|запись|записи|записей}, сначала новые окна',
  ],
  '{0} {0|record|records} shown of {1}': [
    '{1} qeyddən {0} göstərilir',
    '{0|Показана|Показаны|Показано} {0} {0|запись|записи|записей} из {1}',
  ],
  Window: ['Pəncərə', 'Окно'],
  Source: ['Mənbə', 'Источник'],
  'Tasks and outcomes, in time': [
    V25_WORDS
      ? 'Tapşırıqlar və nəticələr, zaman ardıcıllığı ilə'
      : 'Tapşırıqlar və nəticələr, zamanda',
    'Задачи и исходы во времени',
  ],
  '{0} {0|link|links}': ['{0} əlaqə', '{0} {0|связь|связи|связей}'],
  'No link yet. Open a completed task on the Actions page to link it.': [
    'Hələ əlaqə yoxdur. Əlaqələndirmək üçün Tədbirlər səhifəsində tamamlanmış tapşırığı açın.',
    'Связей пока нет. Откройте завершённую задачу на странице «Действия», чтобы связать её.',
  ],
  'Task-outcome links': ['Tapşırıq-nəticə əlaqələri', 'Связи задач и исходов'],
  'completed {0}; {1} in the window {2} to {3}': [
    '{0} tamamlanıb; {2} – {3} pəncərəsində: {1}',
    'завершена {0}; в окне {2} – {3}: {1}',
  ],

  // --- remediation: evidence age, versions, analysis by code ---------------------------
  Arms: ['Qruplar', 'Группы'],
  'Assigned accounts with an outcome recorded as unknown: {0}.': [
    'Nəticəsi naməlum kimi qeyd olunmuş təyin edilmiş hesablar: {0}.',
    'Назначенные аккаунты с исходом, записанным как неизвестный: {0}.',
  ],
  'Assigned accounts with no outcome recorded and observed by the measurement date: {0}.': [
    'Ölçmə tarixinədək nəticəsi qeyd olunmamış və müşahidə edilməmiş təyin edilmiş hesablar: {0}.',
    'Назначенные аккаунты, у которых к дате измерения нет записанного и наблюдаемого исхода: {0}.',
  ],
  'Assignee saved.': ['İcraçı yadda saxlanıldı.', 'Исполнитель сохранён.'],
  'Baseline snapshot of {0}: {1} {1|day|days} old on the simulated date (the limit is {2}).': [
    '{0} tarixli baza vəziyyəti: simulyasiya tarixində {1} günlükdür (hədd {2} gündür).',
    'Базовый срез от {0}: на моделируемую дату ему {1} {1|день|дня|дней} (предел — {2}).',
  ],
  'Declare version {0}': ['Versiya {0} kimi elan et', 'Объявить версию {0}'],
  Declared: ['Elan olunub', 'Объявлен'],
  GRR: ['GRR', 'GRR'],
  NRR: ['NRR', 'NRR'],
  'Incomplete: {0} missing and {1} unknown of {2} matured. No outcome is imputed, so there is no ITT rate.':
    [
      'Natamam: müddəti bitmiş {2} hesabdan {0} çatışmır, {1} naməlumdur. Heç bir nəticə doldurulmur, ona görə ITT dərəcəsi yoxdur.',
      'Неполно: из {2} аккаунтов с завершённым окном у {0} исход отсутствует, у {1} неизвестен. Исходы не восполняются, поэтому показателя ITT нет.',
    ],
  'Moved to {0}.': ['Status dəyişdi: {0}.', 'Статус изменён: {0}.'],
  'Newest version: the one that enrolls': [
    V25_WORDS
      ? 'Ən yeni versiya: hesabları bu versiya qoşur'
      : 'Ən yeni versiya: hesabları bu qeydiyyata alır',
    'Новейшая версия: включает аккаунты именно она',
  ],
  'No account was enrolled: some already have an experiment assignment whose outcome window overlaps this one.':
    [
      V25_WORDS
        ? 'Heç bir hesab qoşulmadı: bəzilərinin nəticə pəncərəsi bununla üst-üstə düşən başqa eksperiment təyinatı var.'
        : 'Heç bir hesab qeydiyyata alınmadı: bəzilərinin nəticə pəncərəsi bununla üst-üstə düşən başqa eksperiment təyinatı var.',
      'Ни один аккаунт не включён: у некоторых уже есть назначение в эксперимент, окно исхода которого пересекается с этим.',
    ],
  'No assignment in this arm has matured yet.': [
    'Bu qrupda hələ müddəti bitmiş təyinat yoxdur.',
    'В этой группе пока нет назначений с завершённым окном.',
  ],
  'No matured account in this window has an observed outcome.': [
    'Bu pəncərədə müddəti bitmiş heç bir hesabın müşahidə olunan nəticəsi yoxdur.',
    'Ни у одного аккаунта с завершённым окном в этом окне нет наблюдаемого исхода.',
  ],
  'No task is proposed on stale evidence. Newer evidence is needed first.': [
    'Köhnəlmiş sübuta əsasən tapşırıq təklif olunmur. Əvvəlcə daha yeni sübut lazımdır.',
    'По устаревшим данным задача не предлагается. Сначала нужны более свежие данные.',
  ],
  'Not offered: {0} not paying, {1} already in this version, {2} in an experiment whose outcome window overlaps, {3} on stale evidence.':
    [
      'Təklif olunmayanlar: {0} ödəmir, {1} artıq bu versiyadadır, {2} nəticə pəncərəsi üst-üstə düşən eksperimentdədir, {3} köhnəlmiş sübuta əsaslanır.',
      'Не предложены: {0} не платят, {1} уже в этой версии, {2} в эксперименте с пересекающимся окном исхода, {3} — по устаревшим данным.',
    ],
  'Not yet in the matured population, as their outcome window ends after the measurement date: {0}.':
    [
      'Nəticə pəncərəsi ölçmə tarixindən sonra bitdiyi üçün hələ müddəti bitmiş populyasiyada deyil: {0}.',
      'Ещё не входят в совокупность с завершённым окном, так как их окно исхода заканчивается после даты измерения: {0}.',
    ],
  'Only the newest version enrolls accounts. This one is kept exactly as it was declared, with its assignments and outcomes.':
    [
      V25_WORDS
        ? 'Hesabları yalnız ən yeni versiya qoşur. Bu versiya təyinatları və nəticələri ilə birlikdə elan olunduğu kimi saxlanılır.'
        : 'Hesabları yalnız ən yeni versiya qeydiyyata alır. Bu versiya təyinatları və nəticələri ilə birlikdə elan olunduğu kimi saxlanılır.',
      'Аккаунты включает только новейшая версия. Эта сохранена в точности такой, какой была объявлена, со своими назначениями и исходами.',
    ],
  'Outcome records that match no assignment’s account and outcome window, and are not in this analysis: {0}.':
    [
      'Heç bir təyinatın hesabına və nəticə pəncərəsinə uyğun gəlməyən və bu təhlilə daxil olmayan nəticə qeydləri: {0}.',
      'Записи исходов, не совпадающие с аккаунтом и окном исхода ни одного назначения и не вошедшие в этот анализ: {0}.',
    ],
  'Revise as version {0}': ['Versiya {0} kimi yenidən işlə', 'Пересмотреть как версию {0}'],
  Rounding: ['Yuvarlaqlaşdırma', 'Округление'],
  'Stale evidence.': ['Köhnəlmiş sübut.', 'Устаревшие данные.'],
  'Starting cohort': ['Başlanğıc kohort', 'Начальная когорта'],
  'Superseded: read only': ['Əvəz olunub: yalnız oxumaq üçün', 'Заменена: только для чтения'],
  'The ITT retention rate is unavailable for {0}: missing and unknown outcomes are not imputed. The observed-outcome diagnostic leaves those accounts out, so it is not the ITT estimate.':
    [
      '{0} üçün ITT saxlama dərəcəsi yoxdur: çatışmayan və naməlum nəticələr doldurulmur. Müşahidə olunan nəticə diaqnostikası həmin hesabları kənarda saxlayır, ona görə ITT qiymətləndirməsi deyil.',
      'Показатель удержания ITT недоступен для группы «{0}»: отсутствующие и неизвестные исходы не восполняются. Диагностика по наблюдаемым исходам исключает эти аккаунты, поэтому это не оценка ITT.',
    ],
  'Arms with fewer than {0} matured accounts: {1}. Each account moves the rate by several points.':
    [
      '{0} həddindən az müddəti bitmiş hesabı olan qruplar: {1}. Burada hər hesab dərəcəni bir neçə faiz bəndi dəyişir.',
      'Группы, где аккаунтов с завершённым окном меньше {0}: {1}. В них каждый аккаунт сдвигает показатель на несколько процентных пунктов.',
    ],
  'The comparison describes observed outcomes by assigned arm. It does not establish causality or statistical significance.':
    [
      'Müqayisə təyin olunmuş qrup üzrə müşahidə olunan nəticələri təsvir edir. Səbəbiyyəti və ya statistik əhəmiyyəti sübut etmir.',
      'Сравнение описывает наблюдаемые исходы по назначенной группе. Оно не устанавливает причинность или статистическую значимость.',
    ],
  'The comparison needs a complete-data ITT retention rate in both arms. Not available for: {0}.': [
    'Müqayisə üçün hər iki qrupda tam məlumatlı ITT saxlama dərəcəsi lazımdır. Olmayan qrup: {0}.',
    'Для сравнения нужен показатель удержания ITT по полным данным в обеих группах. Недоступен для: {0}.',
  ],
  'The diagnostic needs an observed outcome in both arms. None for: {0}.': [
    'Diaqnostika üçün hər iki qrupda müşahidə olunan nəticə lazımdır. Olmayan qrup: {0}.',
    'Для диагностики нужен наблюдаемый исход в обеих группах. Нет для: {0}.',
  ],
  'The evidence is more than 30 days old on the simulated date, so nothing new is based on it.': [
    'Sübut simulyasiya tarixində 30 gündən köhnədir, ona görə ona əsaslanan yeni heç nə edilmir.',
    'На моделируемую дату данным больше 30 дней, поэтому ничего нового на них не основывается.',
  ],
  'The outcome’s window is not the assignment’s outcome window. The reason below gives the right dates.':
    [
      'Nəticənin pəncərəsi təyinatın nəticə pəncərəsi deyil. Düzgün tarixlər aşağıdakı səbəbdə göstərilib.',
      'Окно исхода не совпадает с окном исхода назначения. Верные даты указаны в причине ниже.',
    ],
  'The outcome’s currency is not the currency of the account’s baseline when it was enrolled.': [
    V25_WORDS
      ? 'Nəticənin valyutası hesabın qoşulduğu andakı baza valyutası deyil.'
      : 'Nəticənin valyutası hesabın qeydiyyat anındakı baza valyutası deyil.',
    V25_WORDS
      ? 'Валюта исхода не совпадает с базовой валютой аккаунта на тот момент, когда его включили.'
      : 'Валюта исхода не совпадает с базовой валютой аккаунта на момент включения.',
  ],
  'The outcome’s starting MRR is not the account’s baseline MRR from when it was enrolled.': [
    V25_WORDS
      ? 'Nəticənin başlanğıc MRR-i hesabın qoşulduğu andakı baza MRR-i deyil.'
      : 'Nəticənin başlanğıc MRR-i hesabın qeydiyyat anındakı baza MRR-i deyil.',
    V25_WORDS
      ? 'Начальный MRR исхода не совпадает с базовым MRR аккаунта на тот момент, когда его включили.'
      : 'Начальный MRR исхода не совпадает с базовым MRR аккаунта на момент включения.',
  ],
  'That playbook is not in the catalog. Reload the page to see the playbooks that apply now.': [
    'Bu iş planı kataloqda yoxdur. İndi uyğun gələn iş planlarını görmək üçün səhifəni yeniləyin.',
    'Этого плейбука нет в каталоге. Обновите страницу, чтобы увидеть плейбуки, которые подходят сейчас.',
  ],
  'That is not one of the task statuses. Reload the page and choose again.': [
    'Bu, tapşırıq statuslarından biri deyil. Səhifəni yeniləyin və yenidən seçin.',
    'Это не один из статусов задачи. Обновите страницу и выберите снова.',
  ],
  'The newest {0} of the account’s {1} tasks are shown. Each playbook’s open task is found among all of them.':
    [
      'Hesabın {1} tapşırığından ən yeni {0} göstərilir. Hər iş planının açıq tapşırığı onların hamısı arasında tapılır.',
      'Показаны {0} самых новых из {1} {1|задачи|задач|задач} аккаунта. Открытая задача каждого плейбука ищется среди всех.',
    ],
  'No outcome was recorded: one contradicts the demo account’s own snapshots (its currency, or its MRR on the window’s first day). Each reason is listed below.':
    [
      'Heç bir nəticə qeyd olunmadı: biri demo hesabın öz vəziyyət qeydlərinə ziddir (valyutası və ya pəncərənin ilk günündəki MRR-i). Hər səbəb aşağıda göstərilib.',
      'Ни один исход не записан: один из них противоречит срезам демо-аккаунта (его валюте или MRR в первый день окна). Каждая причина указана ниже.',
    ],
  'An experiment of that name exists. Revise it as a new version, or give this one another name.': [
    'Bu adda eksperiment artıq var. Onu yeni versiya kimi yenidən baxın və ya buna başqa ad verin.',
    'Эксперимент с таким названием уже есть. Пересмотрите его как новую версию или дайте этому другое название.',
  ],
  'A newer version was declared meanwhile. Read the newest version, then revise that one.': [
    'Bu arada daha yeni versiya elan olunub. Ən yeni versiyanı oxuyun, sonra onu yenidən baxın.',
    'Тем временем была объявлена более новая версия. Откройте самую новую версию и пересмотрите её.',
  ],
  'The design is the same as the newest version’s, so no version was added.': [
    'Dizayn ən yeni versiyanınkı ilə eynidir, ona görə versiya əlavə olunmadı.',
    'Дизайн совпадает с самой новой версией, поэтому версия не добавлена.',
  ],
  'The measurement date is after the workflow’s simulated date.': [
    'Ölçmə tarixi iş axınının simulyasiya tarixindən sonradır.',
    'Дата измерения позже моделируемой даты процесса.',
  ],
  'The new version enrolls from now on. Version {0} and those before it stay readable exactly as they were, with their assignments and outcomes, and enroll no one.':
    [
      V25_WORDS
        ? 'Bundan sonra hesabları yeni versiya qoşur. Versiya {0} və ondan əvvəlkilər təyinatları və nəticələri ilə olduğu kimi oxunaqlı qalır və heç bir hesabı qoşmur.'
        : 'Bundan sonra hesabları yeni versiya qeydiyyata alır. Versiya {0} və ondan əvvəlkilər təyinatları və nəticələri ilə olduğu kimi oxunaqlı qalır və heç kimi qeydiyyata almır.',
      'Отныне аккаунты включает новая версия. Версия {0} и предыдущие остаются доступными для чтения в точности такими, какими были, со своими назначениями и исходами, и никого не включают.',
    ],
  'The outcome window ended on or before the measurement date, and the outcome was observed on or before it.':
    [
      'Nəticə pəncərəsi ölçmə tarixində və ya ondan əvvəl bitib və nəticə həmin tarixdə və ya ondan əvvəl müşahidə olunub.',
      'Окно исхода завершилось не позже даты измерения, и исход наблюдался не позже этой даты.',
    ],
  'The date cannot move past the end of the demo.': [
    'Tarix demonun sonundan o yana keçə bilməz.',
    'Дата не может выйти за конец демо.',
  ],
  'This outcome was corrected in the meantime, so nothing was saved. Look at what it says now, then correct it if it is still wrong.':
    [
      'Bu nəticə bu arada düzəldilib, ona görə heç nə yazılmadı. İndi nə yazıldığına baxın, yenə də səhvdirsə, düzəldin.',
      'Этот исход тем временем исправили, поэтому ничего не сохранено. Посмотрите, что записано сейчас, и исправьте, если это всё ещё неверно.',
    ],
  'The outcome already says this, with this MRR.': [
    'Nəticə onsuz da belədir, MRR də eynidir.',
    'Исход уже такой, и MRR тот же.',
  ],
  'This demo is on an earlier day now, so the date was not moved. Look at the day and skip ahead again.':
    [
      'Bu demo indi daha əvvəlki gündədir, ona görə tarix dəyişmədi. Günə baxın və vaxtı yenidən irəli çəkin.',
      'Сейчас в этом демо более ранний день, поэтому дата не сдвинута. Посмотрите на день и перемотайте ещё раз.',
    ],
  'The simulated date cannot move past the end of the demo timeline.': [
    'Simulyasiya tarixi demo zaman xəttinin sonundan o yana keçə bilməz.',
    'Моделируемая дата не может выйти за конец демо-шкалы времени.',
  ],
  'The window ends on {0}, after the workflow’s date: its outcomes are not mature yet.': [
    'Pəncərə {0} tarixində, iş axınının tarixindən sonra bitir: onun nəticələrinin müddəti hələ bitməyib.',
    'Окно заканчивается {0}, после даты процесса: его исходы ещё не созрели.',
  ],
  'This evidence is more than {0} {0|day|days} old on the simulated date. It stays readable, but no new task is proposed and no account is enrolled on it.':
    [
      V25_WORDS
        ? 'Bu sübut simulyasiya tarixində {0} gündən köhnədir. O, oxunaqlı qalır, lakin ona əsasən yeni tapşırıq təklif olunmur və heç bir hesab qoşulmur.'
        : 'Bu sübut simulyasiya tarixində {0} gündən köhnədir. O, oxunaqlı qalır, lakin ona əsasən yeni tapşırıq təklif olunmur və heç bir hesab qeydiyyata alınmır.',
      'На моделируемую дату этим данным больше {0} {0|дня|дней|дней}. Они остаются доступными для чтения, но по ним не предлагаются новые задачи и не включаются аккаунты.',
    ],
  Version: ['Versiya', 'Версия'],
  'Version {0} · enrolls': [
    V25_WORDS ? 'Versiya {0} · hesabları qoşur' : 'Versiya {0} · qeydiyyata alır',
    'Версия {0} · включает',
  ],
  'Version {0} · superseded': ['Versiya {0} · əvəz olunub', 'Версия {0} · заменена'],
  'Version {0}: intention-to-treat description as of {1}': [
    'Versiya {0}: {1} tarixinə ITT prinsipi ilə təsvir',
    'Версия {0}: описание по принципу ITT на {1}',
  ],
  '{0} and {1}': ['{0} və {1}', '{0} и {1}'],
  '{0} {0|day|days} old on the simulated date': [
    'simulyasiya tarixində {0} günlük',
    'на моделируемую дату {0} {0|день|дня|дней}',
  ],
  '{0} {0|day|days} old: stale': ['{0} günlük: köhnəlib', '{0} {0|день|дня|дней}: устарели'],
  '{0}: {1}%': ['{0}: {1}%', '{0}: {1}%'],

  // --- the fictional people, as the API names them ------------------------------------
  'Demo CSM 1 (fictional)': [
    'Demo CSM 1 (uydurma)',
    V25_WORDS ? 'Демо-CSM 1 (вымышленный)' : 'Демо CSM 1 (вымышленный)',
  ],
  'Demo CSM 2 (fictional)': [
    'Demo CSM 2 (uydurma)',
    V25_WORDS ? 'Демо-CSM 2 (вымышленный)' : 'Демо CSM 2 (вымышленный)',
  ],
  'Demo account manager (fictional)': [
    'Demo hesab meneceri (uydurma)',
    'Демо-менеджер аккаунта (вымышленный)',
  ],
};

/** The workflow API's fixed sentences: playbook copy and the notes of its responses. */
export const WORKFLOW_SERVER: Messages = {
  ...PROFILE_WORKFLOW_SERVER,
  // --- playbooks (``action_playbooks.CATALOG``) ---------------------------------------------
  'Payment resolution': ['Ödənişin həlli', 'Урегулирование платежа'],
  "Review an overdue payment through the company's authorized billing process and agree on a human follow-up.":
    [
      'Gecikmiş ödənişi şirkətin icazəli billinq prosesi ilə nəzərdən keçirin və insan tərəfindən aparılacaq növbəti addımı razılaşdırın.',
      'Проверьте просроченный платёж через утверждённый биллинговый процесс компании и согласуйте последующий шаг, который выполнит человек.',
    ],
  'Review the billing status': ['Billinq statusunu yoxla', 'Проверить статус биллинга'],
  "Check the account's billing and payment status through the company's authorized billing process.":
    [
      'Hesabın billinq və ödəniş statusunu şirkətin icazəli billinq prosesi ilə yoxlayın.',
      'Проверьте статус биллинга и платежей аккаунта через утверждённый биллинговый процесс компании.',
    ],
  'Investigate the payment issue': ['Ödəniş problemini araşdır', 'Разобраться с проблемой платежа'],
  'Identify the reported payment issue and what is known about it.': [
    'Bildirilən ödəniş problemini və onun haqqında məlum olanları müəyyən edin.',
    'Определите заявленную проблему с платежом и что о ней известно.',
  ],
  'Recommend a human follow-up': [
    'İnsan tərəfindən növbəti addımı tövsiyə et',
    'Рекомендовать последующий шаг человека',
  ],
  'Recommend the follow-up a member of the team should make with the account.': [
    'Komanda üzvünün hesabla atmalı olduğu növbəti addımı tövsiyə edin.',
    'Рекомендуйте последующий шаг, который сотрудник команды сделает с аккаунтом.',
  ],
  'Record the outcome': ['Nəticəni qeyd et', 'Записать исход'],
  'Record the findings and the agreed next steps.': [
    'Tapıntıları və razılaşdırılmış növbəti addımları qeyd edin.',
    'Запишите выводы и согласованные следующие шаги.',
  ],
  'Renewal readiness': ['Yenilənməyə hazırlıq', 'Готовность к продлению'],
  "Prepare a human-led renewal discussion from the renewal date, the account's context and its product usage.":
    [
      'Yenilənmə tarixinə, hesabın kontekstinə və məhsul istifadəsinə əsasən insan tərəfindən aparılan yenilənmə müzakirəsinə hazırlaşın.',
      'Подготовьте обсуждение продления, которое проведёт человек, исходя из даты продления, контекста аккаунта и использования продукта.',
    ],
  'Review the renewal': ['Yenilənməni nəzərdən keçir', 'Проверить продление'],
  "Review the renewal date and the account's relevant context.": [
    'Yenilənmə tarixini və hesabın müvafiq kontekstini nəzərdən keçirin.',
    'Проверьте дату продления и соответствующий контекст аккаунта.',
  ],
  'Review usage and history': [
    'İstifadəni və tarixçəni nəzərdən keçir',
    'Проверить использование и историю',
  ],
  'Review the available product usage and account history.': [
    'Mövcud məhsul istifadəsini və hesabın tarixçəsini nəzərdən keçirin.',
    'Проверьте доступные данные об использовании продукта и историю аккаунта.',
  ],
  'Prepare the renewal discussion': [
    'Yenilənmə müzakirəsinə hazırlaş',
    'Подготовить обсуждение продления',
  ],
  'Prepare a human-led renewal discussion with the account.': [
    'Hesabla insan tərəfindən aparılan yenilənmə müzakirəsinə hazırlaşın.',
    'Подготовьте обсуждение продления с аккаунтом, которое проведёт человек.',
  ],
  'Record risks, open questions and the agreed next steps.': [
    'Riskləri, açıq sualları və razılaşdırılmış növbəti addımları qeyd edin.',
    'Запишите риски, открытые вопросы и согласованные следующие шаги.',
  ],
  'Customer re-engagement': ['Müştərinin yenidən cəlb edilməsi', 'Повторное вовлечение клиента'],
  'Look into a period without product activity and recommend a human-led check-in.': [
    'Məhsul fəaliyyəti olmayan dövrü araşdırın və insan tərəfindən aparılan yoxlama görüşünü tövsiyə edin.',
    'Разберитесь с периодом без активности в продукте и рекомендуйте встречу-проверку, которую проведёт человек.',
  ],
  'Review activity history': [
    'Fəaliyyət tarixçəsini nəzərdən keçir',
    'Проверить историю активности',
  ],
  "Review the account's available activity history.": [
    'Hesabın mövcud fəaliyyət tarixçəsini nəzərdən keçirin.',
    'Проверьте доступную историю активности аккаунта.',
  ],
  'Investigate the reduced activity': [
    'Azalmış fəaliyyəti araşdır',
    'Разобраться со снижением активности',
  ],
  "Look for possible reasons the account's activity fell.": [
    'Hesabın fəaliyyətinin azalmasının mümkün səbəblərini axtarın.',
    'Поищите возможные причины снижения активности аккаунта.',
  ],
  'Recommend a check-in': ['Yoxlama görüşü tövsiyə et', 'Рекомендовать встречу-проверку'],
  'Recommend an appropriate human-led check-in with the account.': [
    'Hesabla insan tərəfindən aparılan uyğun yoxlama görüşünü tövsiyə edin.',
    'Рекомендуйте подходящую встречу-проверку с аккаунтом, которую проведёт человек.',
  ],
  'Record the findings and the follow-up actions.': [
    'Tapıntıları və növbəti addımları qeyd edin.',
    'Запишите выводы и последующие действия.',
  ],
  'Product usage investigation': [
    'Məhsul istifadəsinin araşdırılması',
    'Анализ использования продукта',
  ],
  'Look into a fall in sessions or key product actions against its history, and recommend relevant guidance or enablement.':
    [
      'Sessiyaların və ya əsas məhsul əməliyyatlarının azalmasını tarixçə ilə müqayisədə araşdırın və uyğun bələdçilik və ya dəstək tövsiyə edin.',
      'Разберитесь со снижением сессий или ключевых действий в продукте относительно истории и рекомендуйте подходящие подсказки или обучение.',
    ],
  'Review the usage change': [
    'İstifadə dəyişikliyini nəzərdən keçir',
    'Проверить изменение использования',
  ],
  'Review the observed change in usage and its historical context.': [
    'İstifadədə müşahidə olunan dəyişikliyi və onun tarixi kontekstini nəzərdən keçirin.',
    'Проверьте наблюдаемое изменение использования и его исторический контекст.',
  ],
  'Investigate barriers': ['Maneələri araşdır', 'Разобраться с барьерами'],
  'Look for possible workflow or adoption barriers.': [
    'Mümkün iş prosesi və ya mənimsəmə maneələrini axtarın.',
    'Поищите возможные барьеры в рабочих процессах или во внедрении.',
  ],
  'Recommend guidance': ['Bələdçilik tövsiyə et', 'Рекомендовать подсказки'],
  'Recommend relevant product guidance or customer enablement.': [
    'Uyğun məhsul bələdçiliyi və ya müştəri dəstəyi tövsiyə edin.',
    'Рекомендуйте подходящие подсказки по продукту или обучение клиента.',
  ],
  'Adoption coverage improvement': [
    'Mənimsəmə əhatəsinin artırılması',
    'Расширение охвата внедрения',
  ],
  'Look into low active-user coverage of purchased seats and recommend onboarding or enablement.': [
    'Alınmış yerlərin aktiv istifadəçilərlə aşağı əhatəsini araşdırın və tanışlıq və ya dəstək tövsiyə edin.',
    'Разберитесь с низким охватом купленных мест активными пользователями и рекомендуйте онбординг или обучение.',
  ],
  'Review the coverage signal': ['Əhatə siqnalını nəzərdən keçir', 'Проверить сигнал охвата'],
  'Review the available active-user coverage of purchased seats.': [
    'Alınmış yerlərin mövcud aktiv istifadəçi əhatəsini nəzərdən keçirin.',
    'Проверьте доступный охват купленных мест активными пользователями.',
  ],
  'Identify adoption gaps': ['Mənimsəmə boşluqlarını müəyyən et', 'Найти пробелы во внедрении'],
  'Identify potential gaps in adoption.': [
    'Mənimsəmədəki mümkün boşluqları müəyyən edin.',
    'Определите возможные пробелы во внедрении.',
  ],
  'Recommend enablement': ['Dəstək tövsiyə et', 'Рекомендовать обучение'],
  'Recommend appropriate onboarding or enablement activities.': [
    'Uyğun tanışlıq və ya dəstək fəaliyyətlərini tövsiyə edin.',
    'Рекомендуйте подходящий онбординг или обучение.',
  ],

  // --- notes the workflow's responses carry ----------------------------------------------
  'Rule evidence and baseline snapshots older than 30 days on the simulated date are stale: they stay visible, but no new task is proposed and no account is enrolled on them.':
    [
      V25_WORDS
        ? 'Simulyasiya tarixində 30 gündən köhnə qayda sübutları və baza vəziyyətləri köhnəlmiş sayılır: onlar görünür qalır, lakin onlara əsasən yeni tapşırıq təklif olunmur və heç bir hesab qoşulmur.'
        : 'Simulyasiya tarixində 30 gündən köhnə qayda sübutları və baza vəziyyətləri köhnəlmiş sayılır: onlar görünür qalır, lakin onlara əsasən yeni tapşırıq təklif olunmur və heç bir hesab qeydiyyata alınmır.',
      'Данные правил и базовые срезы старше 30 дней на моделируемую дату считаются устаревшими: они остаются видны, но по ним не предлагаются новые задачи и не включаются аккаунты.',
    ],
  'A playbook is guidance for a human-led review. It is not evidence that any action will keep an account or recover revenue.':
    [
      'İş planı insan tərəfindən aparılan yoxlama üçün bələdçidir. Bu, hər hansı addımın hesabı saxlayacağına və ya gəliri bərpa edəcəyinə sübut deyil.',
      'Плейбук — подсказка для проверки, которую проводит человек. Это не свидетельство того, что какое-либо действие удержит аккаунт или вернёт выручку.',
    ],
  'Every playbook is manual: nothing is sent to a customer or run automatically, and no work starts before a person approves the task.':
    [
      'Hər iş planı əl ilədir: müştəriyə heç nə göndərilmir və heç nə avtomatik işə düşmür, insan tapşırığı təsdiqləməmiş iş başlamır.',
      'Каждый плейбук выполняется вручную: клиенту ничего не отправляется и ничего не запускается автоматически, а работа не начинается, пока человек не одобрит задачу.',
    ],
  'Playbooks apply to the indicators of the transparent rules (workbench_rules.v1). Trialing, paused and canceled accounts are not assessed by those rules and get none.':
    [
      'İş planları şəffaf qaydaların (workbench_rules.v1) göstəricilərinə tətbiq olunur. Sınaq dövründə olan, dayandırılmış və ləğv edilmiş hesabları bu qaydalar qiymətləndirmir və onlara iş planı verilmir.',
      'Плейбуки применяются к индикаторам прозрачных правил (workbench_rules.v1). Аккаунты в пробном периоде, приостановленные и отменённые этими правилами не оцениваются и плейбуков не получают.',
    ],
  'An association records that a completed retention task came before an observed outcome. It is a temporal and operational link: it does not show that the task changed the outcome, and it is not revenue saved or churn avoided.':
    [
      'Əlaqə tamamlanmış saxlama tapşırığının müşahidə olunmuş nəticədən əvvəl olduğunu qeyd edir. Bu, zaman və iş əlaqəsidir: tapşırığın nəticəni dəyişdiyini göstərmir, qorunan gəlir və ya önlənmiş itki də deyil.',
      'Связь фиксирует, что завершённая задача удержания была раньше наблюдаемого исхода. Это временная и рабочая связь: она не показывает, что задача изменила исход, и это не сохранённая выручка и не избежанный отток.',
    ],
  'Every outcome is a recorded fact from the source named in its provenance. No outcome is inferred from a status, a risk signal or a task.':
    [
      'Hər nəticə mənşəyində göstərilən mənbədən qeyd olunmuş faktdır. Heç bir nəticə statusdan, risk siqnalından və ya tapşırıqdan çıxarılmır.',
      'Каждый исход — записанный факт из источника, указанного в его происхождении. Ни один исход не выводится из статуса, сигнала риска или задачи.',
    ],
  'Outcomes submitted in this preview are recorded as manual imports, with the server as their recorder; synthetic demo outcomes are recorded as synthetic_demo.':
    [
      'Bu önizləmədə göndərilən nəticələr əl ilə idxal kimi, server tərəfindən qeyd olunur; sintetik demo nəticələri synthetic_demo kimi qeyd olunur.',
      'Исходы, отправленные в этом предпросмотре, записываются сервером как ручной импорт; синтетические демо-исходы — как synthetic_demo.',
    ],
  "Experiment versions are immutable: a changed design is a new version. The server assigns each account to an arm at random, independently of the others, so the arms' sizes can differ from the allocation; the analysis is descriptive.":
    [
      'Eksperiment versiyaları dəyişməzdir: dəyişdirilmiş dizayn yeni versiyadır. Server hər hesabı digərlərindən asılı olmadan təsadüfi bir qrupa təyin edir, ona görə qrupların ölçüsü bölgüdən fərqlənə bilər; təhlil təsviridir.',
      'Версии эксперимента неизменны: изменённый дизайн — это новая версия. Сервер назначает каждый аккаунт в группу случайно и независимо от остальных, поэтому размеры групп могут отличаться от заданного распределения; анализ описательный.',
    ],
  'Eligible accounts are those whose trusted baseline snapshot shows MRR above zero, dated no later than the assignment and no more than 30 days old, and that have no other experiment assignment whose outcome window overlaps this one.':
    [
      'Uyğun hesablar etibarlı baza vəziyyətində MRR-i sıfırdan yuxarı olan, tarixi təyinatdan gec olmayan və 30 gündən köhnə olmayan, nəticə pəncərəsi bununla üst-üstə düşən başqa eksperiment təyinatı olmayan hesablardır.',
      'Подходящие аккаунты — те, у которых в доверенном базовом срезе MRR выше нуля, срез датирован не позже назначения и не старше 30 дней, и нет другого назначения в эксперимент с пересекающимся окном исхода.',
    ],
  'Descriptive comparison of observed logo retention by assigned arm. It does not establish a causal effect of the treatment, no statistical test was performed, and no arm is selected as better.':
    [
      'Təyin olunmuş qrup üzrə müşahidə olunan müştəri saxlamasının təsviri müqayisəsi. Bu, müdaxilənin səbəb-nəticə təsirini sübut etmir, statistik test aparılmayıb və heç bir qrup daha yaxşı seçilmir.',
      'Описательное сравнение наблюдаемого удержания клиентов по назначенной группе. Оно не устанавливает причинный эффект воздействия, статистический тест не проводился, и ни одна группа не выбрана лучшей.',
    ],
  'Retained accounts / (retained + churned accounts) x 100, over matured starting-cohort accounts. Unknown outcomes are in neither count.':
    [
      'Saxlanılmış hesablar / (saxlanılmış + ayrılmış hesablar) x 100, müddəti bitmiş başlanğıc kohort hesabları üzrə. Naməlum nəticələr heç bir saya daxil deyil.',
      'Удержанные аккаунты / (удержанные + ушедшие) x 100 по аккаунтам начальной когорты с завершённым окном. Неизвестные исходы не входят ни в один счёт.',
    ],
  'Sum of min(starting MRR, ending MRR) / sum of starting MRR x 100, per currency, over matured starting-cohort accounts with an observed outcome. Expansion is excluded, so it cannot exceed 100.':
    [
      'min(başlanğıc MRR, son MRR) cəmi / başlanğıc MRR cəmi x 100, hər valyuta üzrə, müşahidə olunmuş nəticəsi olan müddəti bitmiş başlanğıc kohort hesabları üzrə. Genişlənmə daxil edilmir, ona görə 100-ü keçə bilməz.',
      'Сумма min(начальный MRR, конечный MRR) / сумма начального MRR x 100 по каждой валюте, по аккаунтам начальной когорты с завершённым окном и наблюдаемым исходом. Расширение не учитывается, поэтому значение не превышает 100.',
    ],
  'Sum of ending MRR / sum of starting MRR x 100, per currency, over the same accounts as GRR. Expansion and contraction are included, so it may exceed 100.':
    [
      'Son MRR cəmi / başlanğıc MRR cəmi x 100, hər valyuta üzrə, GRR ilə eyni hesablar üzrə. Genişlənmə və azalma daxildir, ona görə 100-ü keçə bilər.',
      'Сумма конечного MRR / сумма начального MRR x 100 по каждой валюте, по тем же аккаунтам, что и GRR. Расширение и сокращение учитываются, поэтому значение может превышать 100.',
    ],
  'Observed outcomes (retained or churned) / matured accounts x 100: how much of the matured cohort has a known outcome.':
    [
      'Müşahidə olunan nəticələr (saxlanılmış və ya ayrılmış) / müddəti bitmiş hesablar x 100: müddəti bitmiş kohortun nə qədərinin məlum nəticəsi var.',
      'Наблюдаемые исходы (удержан или ушёл) / аккаунты с завершённым окном x 100: какая часть такой когорты имеет известный исход.',
    ],
  "Accounts whose outcome record is for this window and whose starting MRR on the window's first day is above zero. Customers acquired later are not in it.":
    [
      'Nəticə qeydi bu pəncərəyə aid olan və pəncərənin ilk günü başlanğıc MRR-i sıfırdan yuxarı olan hesablar. Sonra qazanılmış müştərilər buraya daxil deyil.',
      'Аккаунты, у которых запись исхода относится к этому окну, а начальный MRR в первый день окна выше нуля. Клиенты, привлечённые позже, сюда не входят.',
    ],
  'GRR and NRR are computed within each currency; amounts in different currencies are never added together.':
    [
      'GRR və NRR hər valyutanın daxilində hesablanır; müxtəlif valyutalardakı məbləğlər heç vaxt toplanmır.',
      'GRR и NRR считаются внутри каждой валюты; суммы в разных валютах никогда не складываются.',
    ],
  'Unknown outcomes and outcomes not yet observed are reported, never counted as churned, retained or zero MRR.':
    [
      'Naməlum və hələ müşahidə olunmamış nəticələr göstərilir, heç vaxt ayrılmış, saxlanılmış və ya sıfır MRR kimi sayılmır.',
      'Неизвестные и ещё не наблюдавшиеся исходы показываются и никогда не считаются ушедшими, удержанными или нулевым MRR.',
    ],
  'Percentages are the exact ratio cut toward zero to one decimal place; the exact numerator and denominator are reported with each.':
    [
      'Faizlər dəqiq nisbətin sıfıra doğru bir onluq rəqəmə qədər kəsilmiş qiymətidir; hər birinin dəqiq surəti və məxrəci göstərilir.',
      'Проценты — точное отношение, усечённое к нулю до одного знака после запятой; точные числитель и знаменатель указаны для каждого.',
    ],
  'These metrics describe what was observed. They do not show why accounts stayed or left.': [
    'Bu göstəricilər müşahidə olunanı təsvir edir. Hesabların niyə qaldığını və ya ayrıldığını göstərmir.',
    'Эти показатели описывают наблюдаемое. Они не показывают, почему аккаунты остались или ушли.',
  ],
  'Synthetic demo outcomes — illustrative only, not real customer results.': [
    'Sintetik demo nəticələri — yalnız nümunə üçündür, real müştəri nəticələri deyil.',
    'Синтетические демо-исходы — только для иллюстрации, не реальные результаты клиентов.',
  ],
};

/** The workflow pages' ``t``: their own words, then the V2 and the dashboard's shared ones. */
export const t = /* @__PURE__ */ translator(WORKFLOW, V2_SHARED, SHARED);
