/**
 * The Task page's own words (V2.5, release 1) in Azerbaijani and Russian, as the accepted
 * design says them. What the page shares with the other workflow pages it says in their
 * words (``workflow/messages``).
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../../workflow/messages';

export const TASK: Messages = {
  // --- the page and its states ---
  'The account': ['Hesab', 'Аккаунт'],
  'Loading the task': ['Tapşırıq yüklənir', 'Загрузка задачи'],
  'No task chosen': ['Tapşırıq seçilməyib', 'Задача не выбрана'],
  'Open a task to prepare the call, make it, and write down how it went.': [
    'Tapşırığı açın: zəngə hazırlaşın, zəng edin və necə keçdiyini yazın.',
    'Откройте задачу, чтобы подготовиться к звонку, позвонить и записать, что из этого вышло.',
  ],
  // Not "nothing was changed": a save whose answer was lost may stand before the failed read.
  'The task could not be loaded.': [
    'Tapşırığı yükləmək mümkün olmadı.',
    'Не удалось загрузить задачу.',
  ],
  'No answer came back, so this may already be saved. Save it again: the same call is never written twice.':
    [
      'Cavab gəlmədi, ona görə bu artıq yazılmış ola bilər. Yenidən yadda saxlayın: eyni zəng iki dəfə yazılmır.',
      'Ответ не пришёл, поэтому запись, возможно, уже сделана. Сохраните ещё раз: один и тот же звонок не записывается дважды.',
    ],
  'Your earlier save went through, so the changed one was not saved. Read the last try above. Save again only if this was another call.':
    [
      'Əvvəlki cəhdiniz yazılıb, ona görə dəyişdirilmiş forma yazılmadı. Yuxarıda sonuncu cəhdə baxın. Yalnız bu, başqa zəng idisə, yenidən yadda saxlayın.',
      'Предыдущая запись сохранилась, поэтому изменённая не записана. Посмотрите последнюю попытку выше. Сохраняйте ещё раз, только если это был другой звонок.',
    ],
  'The talk is saved. Its next call is not planned yet.': [
    'Danışıq yazılıb. Növbəti zəng hələ planlaşdırılmayıb.',
    'Разговор записан. Следующий звонок ещё не запланирован.',
  ],
  'There is no such task': ['Belə tapşırıq yoxdur', 'Такой задачи нет'],
  // --- the heading ---
  'This is an example task. Its people, steps and notes are made up.': [
    'Bu, nümunə tapşırıqdır. Adamlar, addımlar və qeydlər uydurmadır.',
    'Это пример задачи. Люди, шаги и заметки вымышлены.',
  ],
  'Due {0}': ['Son tarix: {0}', 'Срок: {0}'],
  'Was due {0}, {1} {1|day|days} ago': [
    'Son tarix {0} idi, üstündən {1} gün keçib',
    'Срок был {0}, {1} {1|день|дня|дней} назад',
  ],
  SMB: ['Kiçik biznes', 'Малый бизнес'],
  'Mid-Market': ['Orta biznes', 'Средний бизнес'],
  Enterprise: ['İri biznes', 'Крупный бизнес'],
  Software: ['Proqram təminatı', 'Разработка ПО'],
  Healthcare: ['Səhiyyə', 'Здравоохранение'],
  'Financial services': ['Maliyyə xidmətləri', 'Финансовые услуги'],
  Retail: ['Pərakəndə ticarət', 'Розничная торговля'],
  Manufacturing: ['İstehsal', 'Производство'],
  Education: ['Təhsil', 'Образование'],
  Logistics: ['Logistika', 'Логистика'],
  Media: ['Media', 'Медиа'],
  'Professional services': ['Peşəkar xidmətlər', 'Профессиональные услуги'],
  // --- before the call ---
  'Before the call': ['Zəngdən əvvəl', 'Перед звонком'],
  'The account’s facts could not be loaded.': [
    'Hesabın məlumatlarını yükləmək mümkün olmadı.',
    'Не удалось загрузить данные аккаунта.',
  ],
  'No renewal date': ['Yenilənmə tarixi yoxdur', 'Нет даты продления'],
  'renews in {0} days': ['{0} günə yenilənir', 'продление через {0} {0|день|дня|дней}'],
  'renews today': ['bu gün yenilənir', 'продление сегодня'],
  'renews tomorrow': ['sabah yenilənir', 'продление завтра'],
  'the renewal date has passed': ['yenilənmə tarixi keçib', 'дата продления прошла'],
  'What the rules see': ['Qaydalar nə görür', 'Что видят правила'],
  'No signal from': ['Siqnal verməyən qaydalar', 'Нет сигнала'],
  'Payment past due': ['Ödəniş gecikib', 'Просрочен платёж'],
  'Renewal approaching': ['Yenilənmə yaxınlaşır', 'Приближается продление'],
  'No recent product activity': [
    'Son vaxtlar məhsulda fəallıq yoxdur',
    'Нет недавней активности в продукте',
  ],
  'Fewer sessions': ['Sessiyalar azalıb', 'Меньше сессий'],
  'Fewer key product actions': [
    'Əsas məhsul əməliyyatları azalıb',
    'Меньше ключевых действий в продукте',
  ],
  'Low active-user coverage': [
    'Aktiv istifadəçi əhatəsi aşağıdır',
    'Низкий охват активными пользователями',
  ],
  'Renewal date': ['Yenilənmə tarixi', 'Дата продления'],
  'No recent activity': ['Son vaxtlar fəallıq yoxdur', 'Нет недавней активности'],
  'Fewer key actions': ['Əsas əməliyyatlar azalıb', 'Меньше ключевых действий'],
  'Few seats in use': ['Yerlərin az hissəsi istifadə olunur', 'Используется мало мест'],
  'What to ask': ['Nə soruşmalı', 'О чём спросить'],
  'Is something holding up the invoice on your side?': [
    'Hesab-fakturanı sizin tərəfdə nəsə ləngidir?',
    'Что-то задерживает оплату счёта с вашей стороны?',
  ],
  'What do you need from us before you decide on the renewal?': [
    'Yenilənmə barədə qərar verməzdən əvvəl bizdən nə lazımdır?',
    'Что вам нужно от нас, прежде чем вы решите о продлении?',
  ],
  'Has anything changed in how your team works with the product?': [
    'Komandanızın məhsulla işində nəsə dəyişib?',
    'Изменилось ли что-то в том, как ваша команда работает с продуктом?',
  ],
  'Who on your team uses the product today, and who has stopped?': [
    'Komandanızda məhsuldan indi kim istifadə edir, kim dayandırıb?',
    'Кто в вашей команде сейчас пользуется продуктом, а кто перестал?',
  ],
  'What is going well, and what is not?': [
    'Nə yaxşı gedir, nə yox?',
    'Что идёт хорошо, а что нет?',
  ],
  'The demo data has no phone numbers.': [
    'Demo məlumatlarında telefon nömrəsi yoxdur.',
    'В демоданных нет номеров телефонов.',
  ],
  'Open the account page': ['Hesabın səhifəsini aç', 'Открыть страницу аккаунта'],
  // --- the next step ---
  'Waiting for approval': ['Təsdiq gözləyir', 'Ждёт одобрения'],
  'Read why the account is here. Work starts only after a person approves the task.': [
    'Hesabın niyə burada olduğunu oxuyun. İş yalnız insan tapşırığı təsdiqləyəndən sonra başlayır.',
    'Прочитайте, почему аккаунт здесь. Работа начинается только после того, как человек одобрит задачу.',
  ],
  'Approved, ready to call': ['Təsdiqlənib, zəng etmək olar', 'Одобрено, можно звонить'],
  'Approved.': ['Təsdiqləndi.', 'Одобрено.'],
  // --- how the call went ---
  'How did the call go?': ['Zəng necə keçdi?', 'Как прошёл звонок?'],
  '{0} {0|try|tries} so far.': ['İndiyədək cəhd sayı: {0}.', 'Попыток пока: {0}.'],
  // A Russian date ends with its own full stop ("31 окт. 2026 г."): the sentence adds none.
  'Last: {0}, {1}.': ['Sonuncusu: {0}, {1}.', 'Последняя: {0}, {1}'],
  'Next call: {0}.': ['Növbəti zəng: {0}.', 'Следующий звонок: {0}'],
  'Next call {0}': ['Növbəti zəng: {0}', 'Следующий звонок: {0}'],
  'next call {0}': ['növbəti zəng: {0}', 'следующий звонок: {0}'],
  'Next call': ['Növbəti zəng', 'Следующий звонок'],
  'Next call: {0}': ['Növbəti zəng: {0}', 'Следующий звонок: {0}'],
  'Next call (optional)': ['Növbəti zəng (istəyə bağlı)', 'Следующий звонок (необязательно)'],
  'Quick choice of the day': ['Günün sürətli seçimi', 'Быстрый выбор дня'],
  'No next call': ['Növbəti zəng yoxdur', 'Без следующего звонка'],
  'Next working day': ['Növbəti iş günü', 'На следующий рабочий день'],
  'In a week': ['Bir həftəyə', 'Через неделю'],
  'In two weeks': ['İki həftəyə', 'Через две недели'],
  'In a month': ['Bir aya', 'Через месяц'],
  'Who calls': ['Kim zəng edir', 'Кто звонит'],
  'An account that plans to leave goes to the account manager, who can talk about the terms.': [
    'Ayrılmağı planlaşdıran hesab, şərtləri müzakirə edə bilən hesab menecerinə ötürülür.',
    'Аккаунт, который планирует уйти, переходит к аккаунт-менеджеру: он может обсудить условия.',
  ],
  'The renewal is on {0}, the day of this call.': [
    'Yenilənmə bu zəngin günündədir: {0}.',
    'Продление в день этого звонка: {0}',
  ],
  'Save and plan the next call': [
    'Yadda saxla və növbəti zəngi planla',
    'Сохранить и запланировать следующий звонок',
  ],
  'Plan the next call': ['Növbəti zəngi planla', 'Запланировать следующий звонок'],
  'It starts from the talk, so old data does not stop it.': [
    'O, danışıqdan başlayır, ona görə köhnə məlumat ona mane olmur.',
    'Она начинается с разговора, поэтому старые данные ей не мешают.',
  ],
  'Last time, {0}: {1}': ['Əvvəlki dəfə, {0}: {1}', 'В прошлый раз, {0}: {1}'],
  '{0} planned the next call': [
    '{0} növbəti zəngi planlaşdırdı',
    '{0}: следующий звонок запланирован',
  ],
  'The call was due {0}, {1} {1|day|days} ago': [
    'Zəng {0} üçün nəzərdə tutulmuşdu, üstündən {1} gün keçib',
    'Звонок был назначен на {0}, {1} {1|день|дня|дней} назад',
  ],
  'What did they say about staying?': [
    'Qalmaq barədə nə dedilər?',
    'Что сказали о том, останутся ли?',
  ],
  'What was said and agreed? (optional)': [
    'Nə deyildi, nə razılaşdırıldı? (istəyə bağlı)',
    'Что сказали и о чём договорились? (необязательно)',
  ],
  'Note (optional)': ['Qeyd (istəyə bağlı)', 'Заметка (необязательно)'],
  'The renewal is on {0}, before this call.': [
    'Yenilənmə bu zəngdən əvvəldir: {0}.',
    'Продление {0}, раньше этого звонка.',
  ],
  'Save this try': ['Bu cəhdi saxla', 'Сохранить попытку'],
  'Save and finish the task': ['Saxla və tapşırığı bitir', 'Сохранить и завершить задачу'],
  'This records what they said.': [
    'Bu, onların dediklərini qeyd edir.',
    'Здесь записано то, что они сказали.',
  ],
  'Whether the account stays is seen later.': [
    'Hesabın qalıb-qalmadığı sonra görünəcək.',
    'Останется ли аккаунт, будет видно позже.',
  ],
  'The task stays in progress and comes back on that day.': [
    'Tapşırıq icrada qalır və həmin gün siyahıya qayıdır.',
    'Задача остаётся в работе и вернётся в список в этот день.',
  ],
  'Saved. The task comes back on {0}.': [
    'Yadda saxlanıldı. Tapşırıq siyahıya qayıdacaq: {0}.',
    'Сохранено. Задача вернётся в список {0}',
  ],
  'No answer after several tries': [
    'Bir neçə cəhdə cavab verilmədi',
    'Не ответили после нескольких попыток',
  ],
  // --- closing it ---
  'Why is this task not needed?': ['Bu tapşırıq niyə lazım deyil?', 'Почему эта задача не нужна?'],
  'Why is the task cancelled?': ['Tapşırıq niyə ləğv edilir?', 'Почему задача отменяется?'],
  'Common reasons': ['Tez-tez rast gəlinən səbəblər', 'Частые причины'],
  'Planned by mistake': ['Səhvən planlanıb', 'Запланировано по ошибке'],
  'Somebody is already in touch': ['Artıq kimsə əlaqə saxlayır', 'Кто-то уже на связи с клиентом'],
  'The account asked for no calls': [
    'Müştəri zəng etməməyi xahiş edib',
    'Клиент просил не звонить',
  ],
  'Write a reason first.': ['Əvvəlcə səbəbi yazın.', 'Сначала напишите причину.'],
  'Dismiss the task': ['Tapşırığı rədd et', 'Отклонить задачу'],
  'Cancel the task': ['Tapşırığı ləğv et', 'Отменить задачу'],
  'Keep the task': ['Tapşırığı saxla', 'Оставить задачу'],
  'Next: {0}': ['Növbəti: {0}', 'Дальше: {0}'],
  'No open task left. Back to Actions': [
    'Açıq tapşırıq qalmayıb. «Tədbirlər» səhifəsinə qayıt',
    'Открытых задач не осталось. Назад к «Действиям»',
  ],
  // --- what happened afterwards ---
  'What happened afterwards': ['Sonra nə baş verdi', 'Что было потом'],
  'The task was completed': ['Tapşırıq tamamlanıb', 'Задача завершена'],
  'Outcome observed: {0}': ['Müşahidə olunan nəticə: {0}', 'Наблюдавшийся исход: {0}'],
  'This is an order in time. It does not show that the call changed anything.': [
    'Bu, zaman ardıcıllığıdır. Zəngin nəyisə dəyişdiyini göstərmir.',
    'Это порядок во времени. Он не показывает, что звонок что-то изменил.',
  ],
  'No outcome of this account has been recorded since the task was completed. What was said on the call is not an outcome: whether the account stays is seen later.':
    [
      'Tapşırıq tamamlanandan bəri bu hesabın nəticəsi qeyd olunmayıb. Zəngdə deyilənlər nəticə deyil: hesabın qalıb-qalmadığı sonra görünəcək.',
      'С завершения задачи исход этого аккаунта не записан. Сказанное в звонке — не исход: останется ли аккаунт, будет видно позже.',
    ],
  // --- the record ---
  'Assignee and due date': ['İcraçı və son tarix', 'Исполнитель и срок'],
  'The due date was set when the task was planned and does not change.': [
    'Son tarix tapşırıq planlananda qoyulub və dəyişmir.',
    'Срок задан при планировании задачи и не меняется.',
  ],
  '{0} left it without an assignee': ['{0} icraçını götürdü', '{0}: исполнитель снят'],
};

export const t = /* @__PURE__ */ translator(TASK, WORKFLOW, V2_SHARED, SHARED);
