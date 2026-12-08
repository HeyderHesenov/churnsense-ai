/**
 * The V2 Preview's words in Azerbaijani and Russian, keyed by their English
 * source (``i18n/translate``). Kept under ``src/v2`` so a default build, which
 * leaves the preview out, holds none of them. A V2 page reads its own
 * dictionary, then this one, then the dashboard's shared words.
 */
import { SHARED } from '../i18n/shared';
import { translator, type Messages } from '../i18n/translate';

export const V2_SHARED: Messages = {
  // --- the sidebar's V2 Prototype group, and the workspace ----------------
  'V2 Prototype': ['V2 prototipi', 'Прототип V2'],
  local: ['lokal', 'локально'],
  'V2 Preview': ['V2 önizləmə', 'Предпросмотр V2'],
  'Data Hub': ['Məlumat mərkəzi', 'Центр данных'],
  'Check an account file': ['Hesab faylını yoxla', 'Проверить файл аккаунтов'],
  Portfolio: ['Portfel', 'Портфель'],
  'Signals and MRR by currency': ['Valyuta üzrə siqnallar və MRR', 'Сигналы и MRR по валютам'],
  Accounts: ['Hesablar', 'Аккаунты'],
  'Prioritised by the rules': ['Qaydalara görə sıralanıb', 'Приоритет по правилам'],
  Account: ['Hesab', 'Аккаунт'],
  'One account’s evidence': ['Bir hesabın sübutları', 'Данные одного аккаунта'],
  'Preview home': ['Önizləmənin əsas səhifəsi', 'Главная предпросмотра'],
  'What this preview holds': ['Bu önizləmədə nə var', 'Что есть в предпросмотре'],
  'About this preview': ['Bu önizləmə haqqında', 'Об этом предпросмотре'],
  Start: ['Başlanğıc', 'Начало'],
  'Your file': ['Sizin faylınız', 'Ваш файл'],
  'Synthetic demo': ['Sintetik demo', 'Синтетическое демо'],
  'Local workflow': ['Lokal iş axını', 'Локальный процесс'],
  Actions: ['Tədbirlər', 'Действия'],
  'Retention tasks, approved by a person': [
    'Saxlama tapşırıqları, insan təsdiqi ilə',
    'Задачи удержания, с одобрения человека',
  ],
  Measure: ['Ölçmə', 'Измерение'],
  'Outcomes, retention and experiments': [
    'Nəticələr, saxlama və eksperimentlər',
    'Исходы, удержание и эксперименты',
  ],
  'Local preview': ['Lokal önizləmə', 'Локальный предпросмотр'],
  'This workspace runs only on this machine, behind three local switches: for the pages, the API and the Actions and Measure workflow. Nothing you upload is saved, and the portfolio is synthetic demo data.':
    [
      'Bu iş sahəsi yalnız bu kompüterdə, üç lokal açarın arxasında işləyir: səhifələr üçün, API üçün, bir də Tədbirlər və Ölçmə iş axını üçün. Yüklədiyiniz heç nə saxlanmır, portfel isə sintetik demo məlumatlarıdır.',
      'Это рабочее пространство работает только на этом компьютере, за тремя локальными переключателями: для страниц, для API и для процесса в «Действиях» и «Измерении». Ничего из загруженного не сохраняется, а портфель — синтетические демо-данные.',
    ],
  'Rules, not a model: a level says what was observed, not why an account may leave.': [
    'Model deyil, qaydalar: səviyyə nəyin müşahidə edildiyini göstərir, hesabın niyə ayrıla biləcəyini yox.',
    'Правила, а не модель: уровень показывает, что наблюдалось, а не почему аккаунт может уйти.',
  ],
  'There is no preview page here': [
    'Burada önizləmə səhifəsi yoxdur',
    'Здесь нет страницы предпросмотра',
  ],
  'The address does not match any page of the V2 Preview.': [
    'Bu ünvan V2 önizləmədəki heç bir səhifəyə uyğun gəlmir.',
    'Этот адрес не соответствует ни одной странице предпросмотра V2.',
  ],

  // --- rule levels and subscription statuses (``copy`` LEVEL_LABEL, STATUS_LABEL) ---
  Attention: ['Diqqət', 'Внимание'],
  Watch: ['Nəzarət', 'Наблюдение'],
  'No signals': ['Siqnal yoxdur', 'Нет сигналов'],
  'Not assessed': ['Qiymətləndirilməyib', 'Не оценено'],
  Trialing: ['Sınaq dövrü', 'Пробный период'],
  Active: ['Aktiv', 'Активна'],
  'Past due': ['Ödəniş gecikib', 'Просрочена'],
  'Too expensive': ['Çox bahalıdır', 'Слишком дорого'],
  'Budget cut': ['Büdcə azaldılıb', 'Сокращение бюджета'],
  'Missing features': ['Lazımi funksiyalar yoxdur', 'Не хватает функций'],
  'Product issues': ['Məhsulda problemlər', 'Проблемы с продуктом'],
  'Support experience': ['Dəstək təcrübəsi', 'Опыт поддержки'],
  'Switched to a competitor': ['Rəqibə keçib', 'Перешёл к конкуренту'],
  'Low adoption': ['Az istifadə', 'Низкое использование'],
  'Business closed': ['Biznes bağlanıb', 'Бизнес закрыт'],
  'Acquired or merged': ['Satın alınıb və ya birləşib', 'Поглощён или объединён'],
  'Payment failure': ['Ödəniş alınmayıb', 'Сбой оплаты'],
  Other: ['Digər', 'Другое'],
  Paused: ['Dayandırılıb', 'Приостановлена'],
  Canceled: ['Ləğv edilib', 'Отменена'],

  // --- the parts every page shares (``parts``) and the copy behind them --------
  'About this data': ['Bu məlumatlar haqqında', 'Об этих данных'],
  'Synthetic demo data': ['Sintetik demo məlumatları', 'Синтетические демо-данные'],
  'Snapshot {0}': ['Vəziyyət tarixi {0}', 'Срез {0}'],
  '{0} generated accounts': ['{0} yaradılmış hesab', 'Сгенерировано аккаунтов: {0}'],
  'Not your uploaded file, not real customers': [
    'Yüklədiyiniz fayl deyil, real müştərilər deyil',
    'Не ваш загруженный файл и не реальные клиенты',
  ],
  'Synthetic demo data.': ['Sintetik demo məlumatları.', 'Синтетические демо-данные.'],
  'Generated SaaS accounts for this preview, not your file and not real customers. Levels come from transparent rules, not a model: they say what was observed, not why an account may leave.':
    [
      'Bu önizləmə üçün yaradılmış SaaS hesablarıdır: sizin faylınız deyil və real müştərilər deyil. Səviyyələri model deyil, şəffaf qaydalar müəyyən edir: onlar nəyin müşahidə edildiyini göstərir, hesabın niyə ayrıla biləcəyini yox.',
      'Сгенерированные для предпросмотра SaaS-аккаунты: не ваш файл и не реальные клиенты. Уровни задают прозрачные правила, а не модель: они показывают, что наблюдалось, а не почему аккаунт может уйти.',
    ],
  'Two separate tools.': ['İki ayrı alət.', 'Два отдельных инструмента.'],
  'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. Nothing is stored between requests, so nothing connects them.':
    [
      'Məlumat mərkəzində yoxladığınız fayl portfel demosuna əlavə olunmur və portfel demosu onu heç vaxt oxumur. Sorğular arasında heç nə saxlanmır, ona görə də onları heç nə bağlamır.',
      'Файл, проверенный в центре данных, не добавляется в демо-портфель, и демо-портфель его никогда не читает. Между запросами ничего не хранится, поэтому их ничто не связывает.',
    ],
  'Local preview.': ['Lokal önizləmə.', 'Локальный предпросмотр.'],
  'Exposed MRR is the gross monthly recurring revenue of accounts showing attention or watch signals. It is not a forecast of lost revenue, and not revenue saved or recoverable.':
    [
      'Risk altındakı MRR diqqət və ya nəzarət siqnalı olan hesabların ümumi aylıq təkrarlanan gəliridir. Bu, itiriləcək gəlirin proqnozu deyil, qorunan və ya geri qaytarıla bilən gəlir də deyil.',
      'MRR под риском — валовая ежемесячная регулярная выручка аккаунтов с сигналами «внимание» или «наблюдение». Это не прогноз потерь выручки и не сохранённая или возвратная выручка.',
    ],
  Notes: ['Qeydlər', 'Примечания'],
  Reasons: ['Səbəblər', 'Причины'],
  '…and {0} more.': ['…və daha {0}.', '…и ещё {0}.'],
};

/**
 * The fixed sentences the Workbench API writes (``workspace/risk.py``,
 * ``workbench.py``, ``portfolio.py``), in Azerbaijani and Russian. A sentence
 * is translated only when the API sent exactly this English (``parts``
 * ``apiText``); anything else is shown as sent, marked as English. A ``{=n}``
 * stands for an identifier the sentence names (a status, the rules' version),
 * filled from ``V2_SERVER_ARGS`` before the comparison, so no translation
 * spells an identifier out and nothing the API wrote is parsed.
 */
export const V2_SERVER: Messages = {
  // The rules, as ``Rules.text`` words them.
  "Attention when the account's status is {=0}.": [
    'Hesabın statusu {=0} olduqda diqqət.',
    'Внимание, если статус аккаунта — {=0}.',
  ],
  'Attention when the renewal is 0 to 30 days away; watch at 31 to 60 days.': [
    'Yenilənməyə 0–30 gün qalıbsa, diqqət; 31–60 gün qalıbsa, nəzarət.',
    'Внимание, если до продления 0–30 дней; наблюдение — 31–60 дней.',
  ],
  'Attention when no user has been active for 30 days or more; watch at 14 to 29 days.': [
    'Heç bir istifadəçi 30 gün və daha çox aktiv olmayıbsa, diqqət; 14–29 gün olubsa, nəzarət.',
    'Внимание, если ни один пользователь не был активен 30 дней и более; наблюдение — 14–29 дней.',
  ],
  '30-day sessions against the preceding 30-day period (a snapshot 30 to 45 days earlier): attention at a fall of 30% or more; watch from 15% to under 30%.':
    [
      '30 günlük sessiyalar əvvəlki 30 günlük dövrlə müqayisə edilir (30–45 gün əvvəlki vəziyyət): 30% və daha çox azalma diqqət, 15%-dən 30%-ə qədər azalma nəzarət deməkdir.',
      'Сессии за 30 дней сравниваются с предыдущим 30-дневным периодом (срез 30–45 дней назад): внимание при снижении на 30% и более; наблюдение — от 15% до менее 30%.',
    ],
  '30-day key product actions against the preceding 30-day period (a snapshot 30 to 45 days earlier): attention at a fall of 30% or more; watch from 15% to under 30%.':
    [
      '30 günlük əsas məhsul əməliyyatları əvvəlki 30 günlük dövrlə müqayisə edilir (30–45 gün əvvəlki vəziyyət): 30% və daha çox azalma diqqət, 15%-dən 30%-ə qədər azalma nəzarət deməkdir.',
      'Ключевые действия в продукте за 30 дней сравниваются с предыдущим 30-дневным периодом (срез 30–45 дней назад): внимание при снижении на 30% и более; наблюдение — от 15% до менее 30%.',
    ],
  'Active users as a share of purchased seats: attention below 10%; watch from 10% to below 25%.': [
    'Aktiv istifadəçilərin alınmış yerlərə nisbəti: 10%-dən aşağı diqqət; 10%-dən 25%-ə qədər nəzarət.',
    'Доля активных пользователей от купленных мест: внимание — ниже 10%; наблюдение — от 10% до менее 25%.',
  ],
  // The one explanation with no value in it.
  'At least one paid subscription has an overdue payment.': [
    'Ən azı bir ödənişli abunənin ödənişi gecikib.',
    'Хотя бы по одной платной подписке просрочен платёж.',
  ],
  // Why an account is not assessed, by status (``NOT_ASSESSED_REASONS``).
  'Trialing: the account has no paid subscription yet, so these retention rules do not apply.': [
    'Sınaq dövrü: hesabın hələ ödənişli abunəsi yoxdur, ona görə də bu saxlama qaydaları tətbiq olunmur.',
    'Пробный период: у аккаунта ещё нет платной подписки, поэтому эти правила удержания не применяются.',
  ],
  'Paused: the account has no active paid subscription, so these retention rules do not apply.': [
    'Dayandırılıb: hesabın aktiv ödənişli abunəsi yoxdur, ona görə də bu saxlama qaydaları tətbiq olunmur.',
    'Приостановлена: у аккаунта нет активной платной подписки, поэтому эти правила удержания не применяются.',
  ],
  "Canceled: the account's last paid subscription has ended, so these retention rules do not apply.":
    [
      'Ləğv edilib: hesabın son ödənişli abunəsi bitib, ona görə də bu saxlama qaydaları tətbiq olunmur.',
      'Отменена: последняя платная подписка аккаунта завершилась, поэтому эти правила удержания не применяются.',
    ],
  // Why a rule could not be applied (``SkippedRule.reason``).
  'No renewal date is given.': ['Yenilənmə tarixi göstərilməyib.', 'Дата продления не указана.'],
  'The renewal date is before the snapshot date.': [
    'Yenilənmə tarixi vəziyyət tarixindən əvvəldir.',
    'Дата продления раньше даты среза.',
  ],
  'No last activity date is given.': [
    'Son fəallıq tarixi göstərilməyib.',
    'Дата последней активности не указана.',
  ],
  'The last activity date is after the snapshot date.': [
    'Son fəallıq tarixi vəziyyət tarixindən sonradır.',
    'Дата последней активности позже даты среза.',
  ],
  '30-day sessions are not given for both periods, so no trend.': [
    '30 günlük sessiyalar hər iki dövr üçün göstərilməyib, ona görə də trend yoxdur.',
    'Сессии за 30 дней указаны не для обоих периодов, поэтому тренда нет.',
  ],
  '30-day key product actions are not given for both periods, so no trend.': [
    '30 günlük əsas məhsul əməliyyatları hər iki dövr üçün göstərilməyib, ona görə də trend yoxdur.',
    'Ключевые действия в продукте за 30 дней указаны не для обоих периодов, поэтому тренда нет.',
  ],
  'The preceding period had no sessions, so a decline cannot be measured.': [
    'Əvvəlki dövrdə sessiya olmayıb, ona görə də azalmanı ölçmək mümkün deyil.',
    'В предыдущем периоде не было сессий, поэтому снижение измерить нельзя.',
  ],
  'The preceding period had no key product actions, so a decline cannot be measured.': [
    'Əvvəlki dövrdə əsas məhsul əməliyyatı olmayıb, ona görə də azalmanı ölçmək mümkün deyil.',
    'В предыдущем периоде не было ключевых действий в продукте, поэтому снижение измерить нельзя.',
  ],
  'Active users and a number of purchased seats above zero are not both given.': [
    'Aktiv istifadəçilər və sıfırdan çox alınmış yer sayı birlikdə göstərilməyib.',
    'Не указаны одновременно активные пользователи и число купленных мест больше нуля.',
  ],
  'No earlier snapshot 30 to 45 days before this one, so there is no preceding 30-day period to compare.':
    [
      'Bundan 30–45 gün əvvəlki vəziyyət yoxdur, ona görə də müqayisə üçün əvvəlki 30 günlük dövr yoxdur.',
      'Нет более раннего среза за 30–45 дней до этого, поэтому нет предыдущего 30-дневного периода для сравнения.',
    ],
  // The notes, the methodology statement and the definitions.
  'Synthetic preview data: every account is generated by ChurnSense from a fixed seed. No account is real, and nothing here is evidence of model performance or business outcomes.':
    [
      'Sintetik önizləmə məlumatları: hər hesab ChurnSense tərəfindən sabit başlanğıc dəyəri əsasında yaradılıb. Heç bir hesab real deyil və buradakı heç nə modelin keyfiyyətinə və ya biznes nəticələrinə sübut deyil.',
      'Синтетические данные предпросмотра: каждый аккаунт сгенерирован ChurnSense из фиксированного начального значения. Ни один аккаунт не реален, и ничто здесь не подтверждает качество модели или бизнес-результаты.',
    ],
  'Assessed by transparent rules ({=0}), not by a model: there is no probability. The thresholds are initial operational heuristics, not validated against real churn outcomes, and a signal identifies no cause of churn.':
    [
      'Qiymətləndirməni model deyil, şəffaf qaydalar ({=0}) aparır: ehtimal yoxdur. Hədlər ilkin əməliyyat evristikalarıdır, real itki nəticələri ilə yoxlanılmayıb və siqnal itkinin səbəbini göstərmir.',
      'Оценку выполняют прозрачные правила ({=0}), а не модель: вероятности нет. Пороги — начальные операционные эвристики, не проверенные на реальных исходах оттока, и сигнал не указывает причину оттока.',
    ],
  'Trialing, paused and canceled accounts are not assessed: the rules apply to accounts with an active paid subscription, so these are not accounts without risk.':
    [
      'Sınaq dövründə olan, dayandırılmış və ləğv edilmiş hesablar qiymətləndirilmir: qaydalar aktiv ödənişli abunəsi olan hesablara tətbiq olunur, ona görə də bunlar riski olmayan hesablar deyil.',
      'Аккаунты в пробном периоде, приостановленные и отменённые не оцениваются: правила применяются к аккаунтам с активной платной подпиской, поэтому это не аккаунты без риска.',
    ],
  'Every amount is reported in its own currency; amounts in different currencies are never added together.':
    [
      'Hər məbləğ öz valyutasında göstərilir; müxtəlif valyutalardakı məbləğlər heç vaxt toplanmır.',
      'Каждая сумма указана в своей валюте; суммы в разных валютах никогда не складываются.',
    ],
  'Nothing is stored: the dataset is generated for each request. Accounts uploaded to the Data Hub preview are not kept and do not appear here.':
    [
      'Heç nə saxlanmır: məlumat dəsti hər sorğu üçün yenidən yaradılır. Məlumat mərkəzinin önizləməsinə yüklənən hesablar saxlanmır və burada görünmür.',
      'Ничего не хранится: набор данных создаётся для каждого запроса. Аккаунты, загруженные в предпросмотр центра данных, не сохраняются и здесь не появляются.',
    ],
  'Active MRR is the monthly recurring revenue of the assessed accounts (status {=0} or {=1}): trialing, paused and canceled accounts have no active paid subscription.':
    [
      'Aktiv MRR qiymətləndirilən hesabların (status {=0} və ya {=1}) aylıq təkrarlanan gəliridir: sınaq dövründə olan, dayandırılmış və ləğv edilmiş hesabların aktiv ödənişli abunəsi yoxdur.',
      'Активный MRR — ежемесячная регулярная выручка оценённых аккаунтов (статус {=0} или {=1}): у аккаунтов в пробном периоде, приостановленных и отменённых нет активной платной подписки.',
    ],
  'Exposed MRR is attention MRR plus watch MRR: the gross monthly recurring revenue of the accounts showing at least one attention or watch signal. It is not predicted revenue loss, expected churn loss, revenue saved, retention impact or recoverable revenue.':
    [
      'Risk altındakı MRR diqqət MRR ilə nəzarət MRR-in cəmidir: ən azı bir diqqət və ya nəzarət siqnalı olan hesabların ümumi aylıq təkrarlanan gəliri. Bu, proqnozlaşdırılan gəlir itkisi, gözlənilən itki zərəri, qorunan gəlir, saxlama effekti və ya geri qaytarıla bilən gəlir deyil.',
      'MRR под риском — сумма MRR «Внимание» и MRR «Наблюдение»: валовая ежемесячная регулярная выручка аккаунтов хотя бы с одним сигналом «внимание» или «наблюдение». Это не прогноз потери выручки, не ожидаемые потери от оттока, не сохранённая выручка, не эффект удержания и не возвратная выручка.',
    ],
};

/** The identifiers a ``V2_SERVER`` sentence names, as the API writes them. */
export const V2_SERVER_ARGS: Readonly<Record<string, readonly string[]>> = {
  "Attention when the account's status is {=0}.": ['past_due'],
  'Assessed by transparent rules ({=0}), not by a model: there is no probability. The thresholds are initial operational heuristics, not validated against real churn outcomes, and a signal identifies no cause of churn.':
    ['workbench_rules.v1'],
  'Active MRR is the monthly recurring revenue of the assessed accounts (status {=0} or {=1}): trialing, paused and canceled accounts have no active paid subscription.':
    ['active', 'past_due'],
};

/**
 * The V2 words and the dashboard's shared ones, for the V2 shell and parts.
 * Marked pure, so a build that never calls it (the default) keeps neither it
 * nor the words.
 */
export const t = /* @__PURE__ */ translator(V2_SHARED, SHARED);
