/**
 * The page Measure of V2.5, release 1, in Azerbaijani and Russian, as the accepted design
 * says it. What the page shares with the other workflow pages it says in their words
 * (``workflow/messages``).
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../../workflow/messages';

export const MEASURE: Messages = {
  // --- the page and its parts ---
  'What happened afterwards. Only a comparison by lot may be read as an effect.': [
    'Sonra nə baş verdi. Yalnız püşklə aparılan müqayisəni təsir kimi oxumaq olar.',
    'Что было потом. Об эффекте говорит только сравнение по жребию.',
  ],
  'Measure sections': ['Ölçmə bölmələri', 'Разделы измерения'],
  Retention: ['Saxlanma', 'Удержание'],
  Experiments: ['Eksperimentlər', 'Эксперименты'],
  Outcomes: ['Nəticələr', 'Исходы'],
  'By window and currency': ['Pəncərə və valyuta üzrə', 'По окну и валюте'],
  'Compared by lot': ['Püşklə müqayisə', 'Сравнение по жребию'],
  'As of {0}': ['Tarix: {0}', 'На {0}'],
  'Loading…': ['Yüklənir…', 'Загрузка…'],
  'Close the form': ['Formanı bağla', 'Закрыть форму'],
  // --- retention ---
  'Record one under Outcomes, or generate synthetic outcomes for an experiment.': [
    '«Nəticələr» bölməsində nəticə qeyd edin və ya eksperiment üçün sintetik nəticələr yaradın.',
    'Запишите исход на вкладке «Исходы» или создайте синтетические исходы для эксперимента.',
  ],
  'From {0} to {1}, {2} of the {3} {3|customer|customers} with a known outcome stayed.': [
    '{0} – {1}: nəticəsi məlum olan {3} müştərinin {2} hissəsi qalıb.',
    'С {0} по {1} остались {2} из {3} {3|клиента|клиентов|клиентов} с известным исходом.',
  ],
  'Customers at the start': ['Başlanğıcda müştərilər', 'Клиенты в начале'],
  'all currencies': ['bütün valyutalar', 'все валюты'],
  Stayed: ['Qalıb', 'Остались'],
  '{0} of the {1} with a known outcome': [
    'nəticəsi məlum olan {1} hesabın {0} hissəsi',
    '{0} из {1} с известным исходом',
  ],
  'No share yet': ['Hələ faiz yoxdur', 'Доли пока нет'],
  Left: ['Ayrılıb', 'Ушли'],
  'by the end of the window': ['pəncərənin sonuna qədər', 'к концу окна'],
  'Known outcomes': ['Məlum nəticələr', 'Известные исходы'],
  '{0} unknown, {1} not yet observed': [
    '{0} naməlum, {1} hələ müşahidə olunmayıb',
    'неизвестно: {0}, ещё не наблюдались: {1}',
  ],
  'Retention by currency': ['Valyuta üzrə saxlanma', 'Удержание по валютам'],
  '{0} to {1}. Currencies are never added.': [
    '{0} – {1}. Valyutalar heç vaxt toplanmır.',
    '{0} – {1}; валюты никогда не складываются.',
  ],
  'Customers kept': ['Qalan müştərilər', 'Оставшиеся клиенты'],
  'unknown: {0}': ['naməlum: {0}', 'неизвестно: {0}'],
  'What is “Customers kept”?': ['«Qalan müştərilər» nədir?', 'Что такое «Оставшиеся клиенты»?'],
  'Of the customers with a known outcome, the share that stayed, whatever they pay.': [
    'Nəticəsi məlum olan müştərilərdən qalanların payı, nə qədər ödəmələrindən asılı olmayaraq.',
    'Доля оставшихся среди клиентов с известным исходом, сколько бы они ни платили.',
  ],
  'No known outcome in this currency.': [
    'Bu valyutada məlum nəticə yoxdur.',
    'В этой валюте нет известных исходов.',
  ],
  'What is GRR?': ['GRR nədir?', 'Что такое GRR?'],
  'The starting MRR that was kept. Growth is left out, so it cannot exceed {0}.': [
    'Başlanğıc MRR-in saxlanılan hissəsi. Artım sayılmır, ona görə {0} həddini keçə bilməz.',
    'Доля начального MRR, которая сохранилась. Рост не учитывается, поэтому больше {0} быть не может.',
  ],
  'What is NRR?': ['NRR nədir?', 'Что такое NRR?'],
  'The MRR of the same accounts at the end, with growth and cuts included, so it can exceed {0}.': [
    'Həmin hesabların dövrün sonundakı MRR-i, artım və azalmalar daxil. Ona görə {0} həddini keçə bilər.',
    'MRR тех же аккаунтов в конце, с ростом и сокращениями, поэтому может быть больше {0}.',
  ],
  'Accounts at the start': ['Başlanğıcda hesablar', 'Аккаунты в начале'],
  'This is what happened, not why accounts stayed or left.': [
    'Bu, hesabların niyə qaldığını və ya ayrıldığını yox, nə baş verdiyini göstərir.',
    'Здесь видно, что произошло, но не почему аккаунты остались или ушли.',
  ],
  // --- the experiments ---
  'Your experiments': ['Sizin eksperimentləriniz', 'Ваши эксперименты'],
  'Declare first, then enroll.': [
    'Əvvəlcə elan edin, sonra hesabları qoşun.',
    'Сначала объявите, затем набирайте аккаунты.',
  ],
  'The server assigns the arms by lot, runs no statistical test and calls no arm better.': [
    'Server qrupları püşklə bölür, statistik test aparmır və heç bir qrupu daha yaxşı adlandırmır.',
    'Сервер распределяет группы по жребию, не проводит статистических тестов и не называет ни одну группу лучшей.',
  ],
  'No experiment has been declared in this workspace yet.': [
    'Bu iş sahəsində hələ eksperiment elan olunmayıb.',
    'В этой рабочей области экспериментов пока не объявлено.',
  ],
  'Version {0}': ['Versiya {0}', 'Версия {0}'],
  'Enrollment {0} to {1}': ['Qoşulma: {0} – {1}', 'Набор: {0} – {1}'],
  'outcome window {0} {0|day|days}': [
    'nəticə {0} gün gözlənilir',
    'ждать исхода {0} {0|день|дня|дней}',
  ],
  'control {0}': ['kontrol {0}', 'контроль {0}'],
  Stages: ['Mərhələlər', 'Этапы'],
  'Waiting for outcomes': ['Nəticələr gözlənilir', 'Ожидание исходов'],
  Result: ['Yekun', 'Результат'],
  'It opens on {0}.': ['Açılır: {0}.', 'Начало: {0}'],
  'Enrollment is open until {0}.': ['Qoşulma {0} tarixinədək açıqdır.', 'До {0} набор открыт.'],
  'No account is enrolled yet.': [
    'Hələ heç bir hesab qoşulmayıb.',
    'Пока не включён ни один аккаунт.',
  ],
  '{0} {0|account is|accounts are} enrolled so far.': [
    'İndiyədək {0} hesab qoşulub.',
    'Пока включено аккаунтов: {0}.',
  ],
  'Enrollment ended on {0} without an account.': [
    'Qoşulma {0} tarixində bitdi, heç bir hesab qoşulmadı.',
    'Набор закончился {0}, ни один аккаунт не включён.',
  ],
  'Declare a new version with later dates.': [
    'Daha gec tarixlərlə yeni versiya elan edin.',
    'Объявите новую версию с более поздними датами.',
  ],
  '{0} {0|account is|accounts are} still inside the outcome window. The last window ends by {1}.': [
    '{0} hesabın nəticə pəncərəsi hələ bitməyib. Sonuncu pəncərə ən gec bu tarixdə bitir: {1}.',
    'Окно исхода ещё не закончилось, аккаунтов: {0}. Последнее закончится {1} или раньше.',
  ],
  'The outcome windows have ended. Now the outcomes can be observed.': [
    'Gözləmə müddəti bitib. İndi nəticələri müşahidə etmək olar.',
    'Срок ожидания закончился. Теперь исходы можно наблюдать.',
  ],
  'Enroll the next {0} accounts': [
    'Növbəti {0} hesabı qoş',
    'Включить следующие {0} {0|аккаунт|аккаунта|аккаунтов}',
  ],
  'The demo makes them up. No customer is behind them.': [
    'Onları demo uydurur. Arxasında heç bir müştəri yoxdur.',
    'Их придумывает демо. За ними нет настоящих клиентов.',
  ],
  'Objective, hypothesis and arms': ['Məqsəd, fərziyyə və qruplar', 'Цель, гипотеза и группы'],
  'Declare a new version': ['Yeni versiya elan et', 'Объявить новую версию'],
  'This becomes version {0}.': ['Bu, {0} nömrəli versiya olacaq.', 'Это станет версией {0}.'],
  'Version {0} stays as it is and can only be read.': [
    '{0} nömrəli versiya olduğu kimi qalır və yalnız oxunur.',
    'Версия {0} остаётся как есть, её можно только читать.',
  ],
  'A declared experiment never changes: a changed design is a new version.': [
    'Elan edilmiş eksperiment dəyişmir: dəyişdirilmiş plan yeni versiyadır.',
    'Объявленный эксперимент не меняется: изменённый план — это новая версия.',
  ],
  // --- the arms, and what their figures do not show ---
  'Not known': ['Bilinmir', 'Неизвестно'],
  'Retention rate': ['Saxlanma faizi', 'Доля удержания'],
  'No rate': ['Faiz yoxdur', 'Доли нет'],
  hidden: ['gizlidir', 'скрыто'],
  'Limitations and the diagnostic': ['Məhdudiyyətlər və diaqnostika', 'Ограничения и диагностика'],
  'Hidden while the list of accounts is open: these figures could tell an arm.': [
    'Hesabların siyahısı açıq olanda gizlidir: bu rəqəmlərdən qrupu bilmək olar.',
    'Скрыто, пока открыт список аккаунтов: по этим числам можно узнать группу.',
  ],
  'The arms’ figures are hidden while this list is open, so that they do not tell an arm either.': [
    'Bu siyahı açıq olanda qrupların rəqəmləri də gizlidir ki, qrupu bildirməsin.',
    'Пока этот список открыт, числа групп тоже скрыты, чтобы они не выдали группу.',
  ],
  'Assigned accounts without a known outcome: {0}.': [
    'Nəticəsi bilinməyən təyin edilmiş hesablar: {0}.',
    'Назначенные аккаунты без известного исхода: {0}.',
  ],
  // --- the outcomes and their corrections ---
  'Recorded by account': ['Hesablar üzrə qeydlər', 'Записи по аккаунтам'],
  'Loading the outcomes…': ['Nəticələr yüklənir…', 'Загрузка исходов…'],
  'Record one here, or generate synthetic outcomes for an experiment.': [
    'Burada nəticə qeyd edin və ya eksperiment üçün sintetik nəticələr yaradın.',
    'Запишите исход здесь или создайте синтетические исходы для эксперимента.',
  ],
  Correct: ['Düzəlt', 'Исправить'],
  'Correct: {0}': ['Düzəlt: {0}', 'Исправить: {0}'],
  'What is right': ['Düzgün nəticə', 'Как правильно'],
  'Write why it is corrected.': ['Niyə düzəldildiyini yazın.', 'Укажите, почему это исправлено.'],
  'Save the correction': ['Düzəlişi yadda saxla', 'Сохранить исправление'],
  'The first record stays, and so does what was measured for an earlier day.': [
    'İlk qeyd qalır, əvvəlki günlər üçün ölçülənlər də dəyişmir.',
    'Первая запись остаётся, и то, что измерено на более ранний день, тоже.',
  ],
  'The correction is saved. The first record stays below.': [
    'Düzəliş yadda saxlanıldı. İlk qeyd aşağıda qalır.',
    'Исправление сохранено. Первая запись остаётся ниже.',
  ],
  'First record and corrections': ['İlk qeyd və düzəlişlər', 'Первая запись и исправления'],
  'First record': ['İlk qeyd', 'Первая запись'],
  Correction: ['Düzəliş', 'Исправление'],
  'No reason was written.': ['Səbəb yazılmayıb.', 'Причина не указана.'],
  'Loading the links…': ['Əlaqələr yüklənir…', 'Загрузка связей…'],
  'No link yet. A completed task can be linked once its account has an outcome.': [
    'Hələ əlaqə yoxdur. Hesabın nəticəsi olanda tamamlanmış tapşırığı onunla əlaqələndirmək olar.',
    'Связей пока нет. Завершённую задачу можно связать, когда у её аккаунта появится исход.',
  ],
  'Open Actions': ['Tədbirləri aç', 'Открыть «Действия»'],
  // --- an arm's rate, or the range it is in ---
  '{0}%': ['{0}%', '{0}\u00a0%'],
  '{0}% to {1}%': ['{0}–{1}%', '{0}–{1}\u00a0%'],
  'The two ranges overlap: the {0} {0|account|accounts} without a known outcome could explain the whole difference.':
    [
      'İki aralıq üst-üstə düşür: nəticəsi bilinməyən {0} hesab bütün fərqi izah edə bilər.',
      'Два диапазона пересекаются: аккаунты без известного исхода ({0}) могут объяснить всю разницу.',
    ],
  'The two ranges do not overlap: the {0} {0|account|accounts} without a known outcome cannot explain the whole difference.':
    [
      'İki aralıq üst-üstə düşmür: nəticəsi bilinməyən {0} hesab bütün fərqi izah edə bilməz.',
      'Два диапазона не пересекаются: аккаунты без известного исхода ({0}) не могут объяснить всю разницу.',
    ],
  'Chance still can.': ['Təsadüf isə edə bilər.', 'Случайность — может.'],
  'No test is run and no arm is called better.': [
    'Test aparılmır və heç bir qrup daha yaxşı adlandırılmır.',
    'Тест не проводится, и ни одна группа не называется лучшей.',
  ],
  'The lowest rate counts every account without a known outcome as left, the highest counts all of them as retained. This is not a confidence interval: it says nothing about chance.':
    [
      'Ən aşağı faiz nəticəsi bilinməyən bütün hesabları ayrılmış, ən yüksək faiz isə hamısını qalmış sayır. Bu, etibarlılıq intervalı deyil: təsadüf haqqında heç nə demir.',
      'Нижняя доля считает все аккаунты без известного исхода ушедшими, верхняя — оставшимися. Это не доверительный интервал: о случайности он ничего не говорит.',
    ],
  'The outcomes the demo made up are drawn in the same way for both arms, so any difference between them is chance.':
    [
      'Demonun uydurduğu nəticələr hər iki qrup üçün eyni qaydada yaradılıb, ona görə onların fərqi təsadüfdür.',
      'Исходы, придуманные демо, созданы одинаково для обеих групп, поэтому любая разница между ними случайна.',
    ],
  'Read only. A newer version was declared, so this one changes no more.': [
    'Yalnız oxunur. Daha yeni versiya elan olunub, ona görə bu artıq dəyişmir.',
    'Только чтение. Объявлена более новая версия, поэтому эта больше не меняется.',
  ],
  // --- the accounts without a known outcome ---
  'Record the unknown outcomes': ['Bilinməyən nəticələri qeyd et', 'Записать неизвестные исходы'],
  'Close the list': ['Siyahını bağla', 'Закрыть список'],
  'Whether an account stayed is usually seen from its payments.': [
    'Hesabın qalıb-qalmadığı adətən ödənişlərindən görünür.',
    'Остался ли аккаунт, обычно видно по его платежам.',
  ],
  'Accounts without a known outcome': [
    'Nəticəsi bilinməyən hesablar',
    'Аккаунты без известного исхода',
  ],
  'Loading the accounts…': ['Hesablar yüklənir…', 'Загрузка аккаунтов…'],
  '{0} {0|account|accounts} without a known outcome.': [
    'Nəticəsi bilinməyən {0} hesab var.',
    'Аккаунтов без известного исхода: {0}.',
  ],
  'The first 6 are shown, and a recorded one makes room for the next.': [
    'İlk 6-sı göstərilir, biri qeyd olunanda yerinə növbətisi gəlir.',
    'Показаны первые 6; когда один записан, на его место приходит следующий.',
  ],
  'The arm is not shown, so that it cannot influence the answer.': [
    'Cavaba təsir etməsin deyə qrup göstərilmir.',
    'Группа не показана, чтобы не влиять на ответ.',
  ],
  'MRR on {0}: {1}': ['MRR, {0}: {1}', 'MRR на {0}: {1}'],
  'MRR on {0}, in {1}': ['MRR, {0} ({1})', 'MRR на {0} ({1})'],
  // The day is the outcome window's last one: the outcome is of that window, not of today.
  'Write its MRR on {0}, also when nothing had changed by then.': [
    'Hesabın MRR-ini yazın, tarix: {0}. O vaxta qədər heç nə dəyişməyibsə də, yazın.',
    'Укажите MRR аккаунта на {0}, даже если к этому дню ничего не изменилось.',
  ],
  'Write the ID of the account.': ['Hesabın ID-sini yazın.', 'Введите ID аккаунта.'],
  'The window must end after it starts.': [
    'Pəncərə başladığı gündən sonra bitməlidir.',
    'Окно должно заканчиваться позже, чем начинается.',
  ],
  'The window cannot end after today in this demo, {0}.': [
    'Pəncərə demodakı bu gündən gec bitə bilməz: {0}.',
    'Окно не может закончиться позже сегодняшнего дня в демо: {0}.',
  ],
  'Write the currency in three letters: USD.': [
    'Valyutanı üç hərflə yazın: USD.',
    'Введите валюту тремя буквами: USD.',
  ],
  'Write the starting MRR with a point: 1250.50.': [
    'Başlanğıc MRR-i nöqtə ilə yazın: 1250.50.',
    'Введите начальный MRR с точкой: 1250.50.',
  ],
  'This account already has an outcome for this window. Correct that one in the list.': [
    'Bu hesabın bu pəncərə üçün nəticəsi artıq var. Onu siyahıda düzəldin.',
    'У этого аккаунта уже есть исход для этого окна. Исправьте его в списке.',
  ],
  'The account pays in {0}, not {1}.': [
    'Hesab {1} ilə yox, {0} ilə ödəyir.',
    'Аккаунт платит в {0}, а не в {1}.',
  ],
  'On {0} the MRR of the account was {1}.': [
    '{0} tarixində hesabın MRR-i belə idi: {1}.',
    'MRR аккаунта на {0}: {1}.',
  ],
  'In its experiment the account starts with an MRR of {0}.': [
    'Eksperimentdə bu hesabın başlanğıc MRR-i belədir: {0}.',
    'Начальный MRR этого аккаунта в эксперименте: {0}.',
  ],
  'Write a name, an objective and a hypothesis.': [
    'Ad, məqsəd və hipotez yazın.',
    'Введите название, цель и гипотезу.',
  ],
  'Enrollment cannot end before it starts.': [
    'Qoşulma başladığı gündən əvvəl bitə bilməz.',
    'Набор не может закончиться раньше, чем начнётся.',
  ],
  'Enrollment lasts at most {0} days.': [
    'Qoşulma ən çoxu {0} gün davam edir.',
    'Набор длится не больше {0} {0|дня|дней|дней}.',
  ],
  'Write the outcome window in whole days, {0} to {1}.': [
    'Nəticə pəncərəsini tam günlərlə yazın: {0} – {1}.',
    'Введите окно исхода в целых днях: от {0} до {1}.',
  ],
  'Write an amount above zero, with a point: 1250.50.': [
    'Sıfırdan böyük məbləğ yazın, nöqtə ilə: 1250.50.',
    'Введите сумму больше нуля, с точкой: 1250.50.',
  ],
  'Its MRR on {0} is recorded as zero.': [
    'MRR sıfır kimi yazılacaq, tarix: {0}.',
    'MRR на {0} будет записан как ноль.',
  ],
  'A mistake can be corrected later, under Outcomes.': [
    'Səhvi sonra «Nəticələr» bölməsində düzəltmək olar.',
    'Ошибку можно исправить позже, на вкладке «Исходы».',
  ],
  'Save as retained': ['«Saxlanılıb» kimi yadda saxla', 'Сохранить как «Удержан»'],
  'Save as churned': ['«Ayrılıb» kimi yadda saxla', 'Сохранить как «Ушёл»'],
  Cancel: ['İmtina et', 'Отмена'],
  'Recorded for {0}: {1}.': ['Qeyd olundu, {0}: {1}.', 'Записано для {0}: {1}.'],
  'The outcome of {0} is recorded.': ['Nəticə qeyd olunub: {0}.', 'Исход записан: {0}.'],
  'No account without a known outcome is left.': [
    'Nəticəsi bilinməyən hesab qalmayıb.',
    'Аккаунтов без известного исхода не осталось.',
  ],
  'No answer came back, so this may already be saved. Save it again: the same outcome is never written twice.':
    [
      'Cavab gəlmədi, ona görə bu artıq yazılmış ola bilər. Yenidən yadda saxlayın: eyni nəticə iki dəfə yazılmır.',
      'Ответ не пришёл, поэтому запись, возможно, уже сделана. Сохраните ещё раз: один и тот же исход не записывается дважды.',
    ],
  // --- before a declaration: what it can show ---
  'Working out what this design can show…': [
    'Bu planın nə göstərə biləcəyi hesablanır…',
    'Считаем, что может показать этот план…',
  ],
  'A difference under about {0} points will probably not show.': [
    'Təxminən {0} bənddən kiçik fərq çox güman ki, görünməyəcək.',
    'Разница меньше примерно {0} пункта, скорее всего, не будет видна.',
  ],
  'Even if nobody in the treatment arm left, the difference would probably not show.': [
    'Müdaxilə qrupundan heç kim getməsə belə, fərq çox güman ki, görünməyəcək.',
    'Даже если в группе воздействия никто не уйдёт, разница, скорее всего, не будет видна.',
  ],
  'In the last window of the same length, {0} of customers left.': [
    'Eyni uzunluqda olan son dövrdə gedən müştərilər: {0}.',
    'В последнем окне такой же длины ушли {0} клиентов.',
  ],
  'That window is {0} to {1}: {2} left of {3} with a known outcome.': [
    'Həmin dövr {0} – {1}: nəticəsi məlum olan {3} hesabdan {2} hesab ayrılıb.',
    'Это окно {0} – {1}: ушли {2} из {3} с известным исходом.',
  ],
  'This counts every account that can be enrolled on {0}, {1} in all, at {2}% power and a {3}% level.':
    [
      'Hesablama qoşula bilən bütün hesablar üçündür ({0}: {1} hesab), güc {2}%, səviyyə {3}%.',
      'Расчёт для всех аккаунтов, которые можно включить на {0} (всего {1}), при мощности {2}\u00a0% и уровне {3}\u00a0%.',
    ],
  'With fewer accounts only a bigger difference can show.': [
    'Daha az hesabla yalnız daha böyük fərq görünə bilər.',
    'С меньшим числом аккаунтов видна только более крупная разница.',
  ],
};

export const t = /* @__PURE__ */ translator(MEASURE, WORKFLOW, V2_SHARED, SHARED);
