/**
 * The Cohorts page's own words (V2.5, release 2) in Azerbaijani and Russian, as the accepted
 * design says them where it has them. What it shares with other pages it says in their words.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKBENCH } from '../workbench/messages';

export const COHORTS: Messages = {
  Retention: ['Saxlanma', 'Удержание'],
  'By quarter joined': ['Qoşulduğu rübə görə', 'По кварталу прихода'],
  'Customer lifetime': ['Müştərinin ömrü', 'Срок жизни клиента'],
  'Months {0} to {1}': ['Aylar: {0} – {1}', 'Месяцы: {0} – {1}'],
  'Revenue movement': ['Gəlirin hərəkəti', 'Движение выручки'],
  'What came in, what left': ['Nə gəldi, nə getdi', 'Что пришло, что ушло'],
  'How long do customers stay?': ['Müştərilər nə qədər qalır?', 'Как долго остаются клиенты?'],
  'Grouped by when they joined, how they are billed and how large they are.': [
    'Qoşulduqları vaxta, ödəniş dövrünə və ölçülərinə görə qruplaşdırılıb.',
    'Сгруппированы по времени прихода, периоду оплаты и размеру.',
  ],
  'Cohort sections': ['Kohort bölmələri', 'Разделы когорт'],
  'Loading the cohorts': ['Kohortlar yüklənir', 'Загрузка когорт'],
  'Something went wrong': ['Nəsə alınmadı', 'Что-то пошло не так'],
  'The cohorts could not be loaded. Nothing was changed.': [
    'Kohortları yükləmək mümkün olmadı. Heç nə dəyişməyib.',
    'Не удалось загрузить когорты. Ничего не изменилось.',
  ],
  'Not enough history for cohorts': [
    'Kohortlar üçün tarixçə kifayət deyil',
    'Для когорт не хватает истории',
  ],
  'Cohorts need a start date and an end date on subscriptions, over enough weeks to follow a group of customers.':
    [
      'Kohortlar üçün abunələrin başlanğıc və bitmə tarixləri, həmçinin müştəri qrupunu izləməyə çatacaq qədər həftəlik tarixçə lazımdır.',
      'Для когорт нужны даты начала и окончания подписок и достаточно недель истории, чтобы проследить группу клиентов.',
    ],
  'Open Data Hub': ['Məlumat mərkəzini aç', 'Открыть «Центр данных»'],
  'Q1 {=0}': ['I rüb {=0}', 'I кв. {=0}'],
  'Q2 {=0}': ['II rüb {=0}', 'II кв. {=0}'],
  'Q3 {=0}': ['III rüb {=0}', 'III кв. {=0}'],
  'Q4 {=0}': ['IV rüb {=0}', 'IV кв. {=0}'],
  'Of customers who joined in the first quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.':
    [
      '{=0} ilin birinci rübündə qoşulan müştərilərin {1} hissəsi {2} rübdən sonra hələ də bizimlədir.',
      'Из клиентов, пришедших в первом квартале {=0} года, через {2} {2|квартал|квартала|кварталов} остаются {1}.',
    ],
  'Of customers who joined in the second quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.':
    [
      '{=0} ilin ikinci rübündə qoşulan müştərilərin {1} hissəsi {2} rübdən sonra hələ də bizimlədir.',
      'Из клиентов, пришедших во втором квартале {=0} года, через {2} {2|квартал|квартала|кварталов} остаются {1}.',
    ],
  'Of customers who joined in the third quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.':
    [
      '{=0} ilin üçüncü rübündə qoşulan müştərilərin {1} hissəsi {2} rübdən sonra hələ də bizimlədir.',
      'Из клиентов, пришедших в третьем квартале {=0} года, через {2} {2|квартал|квартала|кварталов} остаются {1}.',
    ],
  'Of customers who joined in the fourth quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.':
    [
      '{=0} ilin dördüncü rübündə qoşulan müştərilərin {1} hissəsi {2} rübdən sonra hələ də bizimlədir.',
      'Из клиентов, пришедших в четвёртом квартале {=0} года, через {2} {2|квартал|квартала|кварталов} остаются {1}.',
    ],
  'Main finding': ['Əsas nəticə', 'Главный вывод'],
  'The group had {0} {0|customer|customers} when it started.': [
    'Qrup başlayanda {0} müştəri var idi.',
    'В начале в группе {0|был|было|было} {0} {0|клиент|клиента|клиентов}.',
  ],
  'Trials and returns': ['Sınaqlar və qayıdanlar', 'Пробные периоды и возвраты'],
  'Left and returned': ['Ayrılıb qayıdıb', 'Ушли и вернулись'],
  '{0|return|returns}, by {1} {1|customer|customers}': [
    'qayıdış, {1} müştəri',
    '{0|возврат|возврата|возвратов}, {1} {1|клиент|клиента|клиентов}',
  ],
  'Trials started': ['Başlanan sınaqlar', 'Начато пробных периодов'],
  'Of {0} {0|trial|trials}, {1} converted, {2} expired and {3} are still running.': [
    '{0} sınaqdan {1} sınaq ödənişli abunəyə çevrilib, {2} sınağın müddəti bitib, {3} sınaq davam edir.',
    'Из {0} пробных периодов {1} перешли в оплату, {2} истекли, {3} ещё идут.',
  ],
  '{0} converted': ['ödənişə keçib: {0}', 'перешли в оплату: {0}'],
  '{0} expired': ['müddəti bitib: {0}', 'истекли: {0}'],
  '{0} running': ['davam edir: {0}', 'идут: {0}'],
  'Customers still here, by quarter joined': [
    'Hələ də bizimlə olan müştərilər, qoşulduqları rübə görə',
    'Оставшиеся клиенты по кварталу прихода',
  ],
  'Read a row from left to right: the share of that group still customers one, two and more quarters after joining.':
    [
      'Sətri soldan sağa oxuyun: qoşulandan bir, iki və daha çox rüb sonra həmin qrupun hansı payı hələ müştəridir.',
      'Читайте строку слева направо: какая доля группы остаётся клиентами через один, два и больше кварталов после прихода.',
    ],
  'The first time a customer leaves counts: one who came back is not counted again.': [
    'Müştərinin ilk ayrılması sayılır: sonra qayıdan müştəri yenidən sayılmır.',
    'Учитывается первый уход клиента: вернувшийся клиент снова не считается.',
  ],
  'Not reached yet': ['Hələ çatmayıb', 'Ещё не наступил'],
  'Share of customers still here, by quarter joined.': [
    'Hələ də bizimlə olan müştərilərin payı, qoşulduqları rübə görə.',
    'Доля оставшихся клиентов по кварталу прихода.',
  ],
  'On average the share falls most in quarter {0} after joining.': [
    'Orta hesabla pay ən çox qoşulandan sonrakı bu rübdə azalır: {0}.',
    'В среднем доля сильнее всего падает в квартале {0} после прихода.',
  ],
  Joined: ['Qoşulub', 'Пришли'],
  '{0}{1}': ['{0}{1}', '{0}{1}'],
  Quarter: ['Rüb', 'Квартал'],
  '{0|customer|customers}': ['müştəri', '{0|клиент|клиента|клиентов}'],
  'Percentages in every cell. An empty dashed cell is a quarter that has not happened yet, not zero.':
    [
      'Hər xanada faiz göstərilir. Qırıq xətli boş xana sıfır yox, hələ gəlməmiş rübdür.',
      'В каждой ячейке — проценты. Пустая ячейка с пунктиром — это квартал, который ещё не наступил, а не ноль.',
    ],
  Annual: ['İllik', 'Годовая'],
  Monthly: ['Aylıq', 'Помесячная'],
  Enterprise: ['İri biznes', 'Крупный бизнес'],
  'Mid-Market': ['Orta biznes', 'Средний бизнес'],
  SMB: ['Kiçik biznes', 'Малый бизнес'],
  'Share still customers, by month since joining': [
    'Hələ müştəri olanların payı, qoşulandan keçən aylara görə',
    'Доля остающихся клиентами по месяцам с момента прихода',
  ],
  'One reading a week. The soft band is the {0} range.': [
    'Həftədə bir ölçü. Solğun zolaq {0} aralığıdır.',
    'Одно значение в неделю. Светлая полоса — диапазон {0}.',
  ],
  'Compare by': ['Müqayisə', 'Сравнить по'],
  Billing: ['Ödəniş dövrü', 'Оплата'],
  Segment: ['Seqment', 'Сегмент'],
  'Still customers after {0} {0|month|months}: {1}.': [
    '{0} aydan sonra hələ müştəri olanlar: {1}.',
    'Остаются клиентами через {0} {0|месяц|месяца|месяцев}: {1}.',
  ],
  'Month {0}, week {1}': ['Ay {0}, həftə {1}', 'Месяц {0}, неделя {1}'],
  '{0} {1} ({2} to {3}) · {4} {4|account|accounts}': [
    '{0} {1} ({2} – {3}) · {4} hesab',
    '{0} {1} ({2} – {3}) · {4} {4|аккаунт|аккаунта|аккаунтов}',
  ],
  'Move along the lines to read a week, or use the arrow keys.': [
    'Həftəni oxumaq üçün xətlər üzərində hərəkət edin və ya ox düymələrindən istifadə edin.',
    'Ведите по линиям, чтобы прочитать неделю, или используйте клавиши со стрелками.',
  ],
  'Annual contracts renew': ['İllik müqavilələr yenilənir', 'Продление годовых договоров'],
  'Read the share still customers by month': [
    'Hələ müştəri olanların payını aylar üzrə oxu',
    'Читать долю остающихся клиентами по месяцам',
  ],
  months: ['ay', 'мес.'],
  'Accounts observed at that month': [
    'Həmin ayda müşahidə olunan hesablar',
    'Аккаунты под наблюдением в этом месяце',
  ],
  'What is the number of accounts observed?': [
    'Müşahidə olunan hesabların sayı nədir?',
    'Что такое число аккаунтов под наблюдением?',
  ],
  'The count can rise. Accounts that were customers before the data starts ({0}) are counted only from the age they had then. {1} of them joined in one week, {2} to {3}, so the count jumps near month {4}.':
    [
      'Say arta bilər. Məlumatların başlandığı tarixdən ({0}) əvvəl müştəri olan hesablar yalnız həmin vaxtkı yaşlarından sayılır. Onlardan {1} hesab bir həftədə, {2} – {3} arasında qoşulub, ona görə say {4} ay yaxınlığında sıçrayır.',
      'Число может расти. Аккаунты, ставшие клиентами до начала данных ({0}), учитываются только с того возраста, который у них тогда был. {1} из них пришли за одну неделю, {2} – {3}, поэтому около месяца {4} число подскакивает.',
    ],
  'After {0} {0|month|months}': ['{0} aydan sonra', 'Через {0} {0|месяц|месяца|месяцев}'],
  'Share still customers, with the first annual renewal done.': [
    'İlk illik yenilənmə keçəndən sonra hələ müştəri olanların payı.',
    'Доля остающихся клиентами после первого годового продления.',
  ],
  'Share still customers, later': [
    'Hələ müştəri olanların payı, sonrakı aylar',
    'Доля остающихся клиентами, позже',
  ],
  Later: ['Sonra', 'Дальше'],
  '{0} {0|month|months}': ['{0} ay', '{0} {0|месяц|месяца|месяцев}'],
  'This is what was observed. It does not show why one group stays longer.': [
    'Bu, müşahidə olunandır. Bir qrupun niyə daha uzun qaldığını göstərmir.',
    'Это то, что наблюдалось. Почему одна группа остаётся дольше, это не показывает.',
  ],
  'Annual customers stay longer. This does not show that moving a customer to annual billing would make them stay.':
    [
      'İllik ödəyən müştərilər daha uzun qalır. Bu o demək deyil ki, müştərini illik ödənişə keçirmək onu saxlayar.',
      'Клиенты с годовой оплатой остаются дольше. Это не доказывает, что клиент останется, если перевести его на годовую оплату.',
    ],
  'Larger customers stay longer. This does not show that company size is the reason.': [
    'İri müştərilər daha uzun qalır. Bu, səbəbin şirkətin ölçüsü olduğunu göstərmir.',
    'Крупные клиенты остаются дольше. Это не доказывает, что причина в размере компании.',
  ],
  New: ['Yeni', 'Новые'],
  Expansion: ['Genişlənmə', 'Расширение'],
  'Price rise': ['Qiymət artımı', 'Повышение цены'],
  Returned: ['Qayıdanlar', 'Вернувшиеся'],
  Churn: ['Ayrılanlar', 'Ушедшие'],
  Contraction: ['Azalma', 'Сокращение'],
  'New customers added the most': [
    'Ən çoxunu yeni müştərilər gətirib',
    'Больше всего добавили новые клиенты',
  ],
  'Growing customers added the most': [
    'Ən çoxunu böyüyən müştərilər gətirib',
    'Больше всего добавили растущие клиенты',
  ],
  'Price rises added the most': [
    'Ən çoxunu qiymət artımı gətirib',
    'Больше всего добавило повышение цен',
  ],
  'Returned customers added the most': [
    'Ən çoxunu qayıdan müştərilər gətirib',
    'Больше всего добавили вернувшиеся клиенты',
  ],
  January: ['yanvar', 'январь'],
  Jan: ['yan', 'янв'],
  February: ['fevral', 'февраль'],
  Feb: ['fev', 'фев'],
  March: ['mart', 'март'],
  Mar: ['mar', 'мар'],
  April: ['aprel', 'апрель'],
  Apr: ['apr', 'апр'],
  May: ['may', 'май'],
  June: ['iyun', 'июнь'],
  Jun: ['iyn', 'июн'],
  July: ['iyul', 'июль'],
  Jul: ['iyl', 'июл'],
  August: ['avqust', 'август'],
  Aug: ['avq', 'авг'],
  September: ['sentyabr', 'сентябрь'],
  Sep: ['sen', 'сен'],
  October: ['oktyabr', 'октябрь'],
  Oct: ['okt', 'окт'],
  November: ['noyabr', 'ноябрь'],
  Nov: ['noy', 'ноя'],
  December: ['dekabr', 'декабрь'],
  Dec: ['dek', 'дек'],
  'One currency at a time. Amounts in different currencies are never added.': [
    'Hər dəfə bir valyuta. Müxtəlif valyutalardakı məbləğlər heç vaxt toplanmır.',
    'Каждый раз одна валюта. Суммы в разных валютах никогда не складываются.',
  ],
  'More came in than left. {0} MRR grew from {1} to {2} in {3} {3|month|months}.': [
    'Gələn gedəndən çoxdur. {0} MRR {3} ayda artıb: əvvəl {1}, indi {2}.',
    'Пришло больше, чем ушло. MRR в {0} за {3} {3|месяц|месяца|месяцев} вырос: было {1}, стало {2}.',
  ],
  'More left than came in. {0} MRR fell from {1} to {2} in {3} {3|month|months}.': [
    'Gedən gələndən çoxdur. {0} MRR {3} ayda azalıb: əvvəl {1}, indi {2}.',
    'Ушло больше, чем пришло. MRR в {0} за {3} {3|месяц|месяца|месяцев} снизился: было {1}, стало {2}.',
  ],
  'As much came in as left. {0} MRR is {1}, as it was {2} {2|month|months} before.': [
    'Gələn və gedən bərabərdir. {0} MRR {1}: {2} ay əvvəl də belə idi.',
    'Пришло столько же, сколько ушло. MRR в {0} — {1}, как и {2} {2|месяц|месяца|месяцев} назад.',
  ],
  'Nothing came in': ['Heç nə gəlməyib', 'Ничего не пришло'],
  'All {0} months together, from {1} to {2}.': [
    'Bütün {0} ay birlikdə: {1} – {2}.',
    'Все {0} месяцев вместе: {1} – {2}.',
  ],
  'Start of {0}': ['Əvvəli: {0}', 'Начало: {0}'],
  'Came in': ['Gələn', 'Пришло'],
  Left: ['Gedən', 'Ушло'],
  'End of {0}': ['Sonu: {0}', 'Конец: {0}'],
  'In no month did more leave than come in': [
    'Heç bir ayda gedən gələndən çox olmayıb',
    'Ни в одном месяце не ушло больше, чем пришло',
  ],
  'Only in {0} did more leave than come in': [
    'Yalnız bir ayda gedən gələndən çox olub: {0}',
    'Только в одном месяце ушло больше, чем пришло: {0}',
  ],
  'More left than came in during {0} of {1} months': [
    '{1} aydan {0} ayda gedən gələndən çox olub',
    'Ушло больше, чем пришло: {0} из {1} {1|месяца|месяцев|месяцев}',
  ],
  'MRR by month, in {0}. Choose a month to see its six parts.': [
    'Aylar üzrə MRR, {0}. Altı hissəsini görmək üçün ay seçin.',
    'MRR по месяцам, {0}. Выберите месяц, чтобы увидеть шесть его частей.',
  ],
  'Came in ↑': ['Gələn ↑', 'Пришло ↑'],
  'Left ↓': ['Gedən ↓', 'Ушло ↓'],
  'Choose a month': ['Ay seçin', 'Выберите месяц'],
  '{0}: came in {1}, left {2}': ['{0}: gələn {1}, gedən {2}', '{0}: пришло {1}, ушло {2}'],
  'The chosen month': ['Seçilmiş ay', 'Выбранный месяц'],
  'MRR at the start': ['Əvvəldə MRR', 'MRR в начале'],
  'MRR at the end': ['Sonda MRR', 'MRR в конце'],
  'In {0}, {1} of the MRR lost in {2} came from {3} {3|account that|accounts that} joined in one week, {4} to {5}.':
    [
      '{0} üzrə bu ayda ({2}) itirilən MRR-in {1} hissəsi bir həftədə, {4} – {5} arasında qoşulan {3} hesaba aiddir.',
      'В {0} {1} MRR, потерянного за этот месяц ({2}), пришлось на {3} {3|аккаунт|аккаунта|аккаунтов}, пришедших за одну неделю ({4} – {5}).',
    ],
  'Annual contracts from that week renew in early November.': [
    'Həmin həftədən olan illik müqavilələr noyabrın əvvəlində yenilənir.',
    'Годовые договоры с той недели продлеваются в начале ноября.',
  ],
  'Net revenue retention': ['Gəlirin xalis saxlanması', 'Чистое удержание выручки'],
  'What is net revenue retention?': [
    'Gəlirin xalis saxlanması nədir?',
    'Что такое чистое удержание выручки?',
  ],
  'Of the MRR these accounts paid at the start, how much they pay now, after growth, smaller plans and departures. Above {0} means growth covered the losses.':
    [
      'Bu hesabların başlanğıcdakı MRR-inə nisbətən artım, kiçilən planlar və ayrılanlardan sonra indi nə qədər ödənilir. {0} həddindən yuxarı olması artımın itkiləri örtdüyünü göstərir.',
      'Сколько эти аккаунты платят сейчас относительно начального MRR — с учётом роста, перехода на меньшие тарифы и уходов. Выше {0} — значит, рост покрыл потери.',
    ],
  'Gross revenue retention': ['Gəlirin ümumi saxlanması', 'Валовое удержание выручки'],
  'What is gross revenue retention?': [
    'Gəlirin ümumi saxlanması nədir?',
    'Что такое валовое удержание выручки?',
  ],
  'The same, but growth is not counted. It can never be above {0}.': [
    'Eyni göstərici, amma artım sayılmır. Heç vaxt {0} həddindən yuxarı ola bilməz.',
    'То же самое, но без учёта роста. Никогда не бывает выше {0}.',
  ],
  'Customers kept': ['Qalan müştərilər', 'Оставшиеся клиенты'],
  'What is customers kept?': ['Qalan müştərilər nədir?', 'Что такое оставшиеся клиенты?'],
  'The share of accounts, not money, that were still customers at the end.': [
    'Sonda hələ müştəri olan hesabların payı; pulun yox, hesabların.',
    'Доля аккаунтов, а не денег, которые к концу ещё были клиентами.',
  ],
  'About {0} of customers left, but the rest now pay more than everyone did a year ago': [
    'Müştərilərin təxminən {0} hissəsi ayrılıb, amma qalanlar indi bir il əvvəl hamının ödədiyindən çox ödəyir',
    'Ушли около {0} клиентов, но остальные сейчас платят больше, чем год назад платили все',
  ],
  'About {0} of customers left, and the rest now pay less than everyone did a year ago': [
    'Müştərilərin təxminən {0} hissəsi ayrılıb, qalanlar isə indi bir il əvvəl hamının ödədiyindən az ödəyir',
    'Ушли около {0} клиентов, и остальные сейчас платят меньше, чем год назад платили все',
  ],
  'About {0} of customers left in a year': [
    'Müştərilərin təxminən {0} hissəsi bir ildə ayrılıb',
    'За год ушли около {0} клиентов',
  ],
  'Accounts that were customers a year before {0}. Each bar starts at {1}, where they began.': [
    '{0} tarixindən bir il əvvəl müştəri olan hesablar. Hər zolaq {1} səviyyəsindən başlayır: bu, onların ilkin vəziyyətidir.',
    'Аккаунты, которые за год до {0} были клиентами. Каждая полоса начинается с {1} — их исходного уровня.',
  ],
  'Retention by currency': ['Valyuta üzrə saxlanma', 'Удержание по валютам'],
  '{0} {0|account|accounts} · {1} at the start': [
    '{0} hesab · başlanğıcda {1}',
    '{0} {0|аккаунт|аккаунта|аккаунтов} · в начале {1}',
  ],
  '{0}, a year ago': ['{0}, bir il əvvəl', '{0}, год назад'],
  'More than a year ago': ['Bir il əvvəlkindən çox', 'Больше, чем год назад'],
  'Less than a year ago': ['Bir il əvvəlkindən az', 'Меньше, чем год назад'],
};

/** The page's words, then the Workbench's, the ones every V2 page shares, and the app's. */
export const t = /* @__PURE__ */ translator(COHORTS, WORKBENCH, V2_SHARED, SHARED);
