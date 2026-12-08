/**
 * The Workbench pages' words (Preview home, Portfolio, Accounts, Account) in
 * Azerbaijani and Russian, keyed by their English source. Most are the
 * design's catalog (scopes Portfolio, Accounts, Account, v2); the rest are
 * the app's own wording, translated in the catalog's terms.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';

export const WORKBENCH: Messages = {
  // --- Preview home --------------------------------------------------------------------
  'V2 Prototype · local only': ['V2 prototipi · yalnız lokal', 'Прототип V2 · только локально'],
  'Retention workspace preview': [
    'Saxlama iş sahəsinin önizləməsi',
    'Предпросмотр рабочего пространства удержания',
  ],
  'An early look at ChurnSense for SaaS teams: check an account file against the account contract, and explore how a portfolio’s retention signals are presented.':
    [
      'SaaS komandaları üçün ChurnSense-ə ilk baxış: hesab faylını hesab müqaviləsinə qarşı yoxlayın və portfelin saxlama siqnallarının necə təqdim edildiyini araşdırın.',
      'Первый взгляд на ChurnSense для SaaS-команд: проверьте файл аккаунтов по контракту аккаунта и посмотрите, как показываются сигналы удержания портфеля.',
    ],
  'Data Hub: check your account file': [
    'Məlumat mərkəzi: hesab faylınızı yoxlayın',
    'Центр данных: проверьте свой файл аккаунтов',
  ],
  'Your file · checked, never saved': [
    'Sizin faylınız · yoxlanılır, heç vaxt saxlanmır',
    'Ваш файл · проверяется, никогда не сохраняется',
  ],
  'Upload a CSV of account snapshots. The server maps its columns to the account contract, checks every row and reports what it would import: accepted and rejected rows, warnings, and MRR per snapshot date and currency.':
    [
      'Hesab vəziyyətlərinin CSV faylını yükləyin. Server onun sütunlarını hesab müqaviləsinə uyğunlaşdırır, hər sətri yoxlayır və nəyi idxal edəcəyini bildirir: qəbul edilən və rədd edilən sətirlər, xəbərdarlıqlar, vəziyyət tarixi və valyuta üzrə MRR.',
      'Загрузите CSV со срезами аккаунтов. Сервер сопоставит его столбцы с контрактом аккаунта, проверит каждую строку и сообщит, что было бы импортировано: принятые и отклонённые строки, предупреждения и MRR по дате среза и валюте.',
    ],
  'The file is checked in memory and discarded. Nothing is imported or stored, and it does not appear in the portfolio demo.':
    [
      'Fayl yaddaşda yoxlanılır və silinir. Heç nə idxal edilmir və saxlanmır, fayl portfel demosunda görünmür.',
      'Файл проверяется в памяти и удаляется. Ничего не импортируется и не хранится, и в демо-портфеле он не появляется.',
    ],
  'Open the Data Hub': ['Məlumat mərkəzini aç', 'Открыть центр данных'],
  'Portfolio demo: synthetic SaaS accounts': [
    'Portfel demosu: sintetik SaaS hesabları',
    'Демо-портфель: синтетические SaaS-аккаунты',
  ],
  'Generated data · fixed snapshot date': [
    'Yaradılmış məlumatlar · sabit vəziyyət tarixi',
    'Сгенерированные данные · фиксированная дата среза',
  ],
  'A generated portfolio of SaaS accounts, assessed by transparent rules: which accounts need attention or a watch, why, when they renew and how much recurring revenue sits with them, by currency.':
    [
      'Şəffaf qaydalarla qiymətləndirilən yaradılmış SaaS hesabları portfeli: hansı hesablar diqqət və ya nəzarət tələb edir, nə üçün, nə vaxt yenilənir və valyuta üzrə onlarda nə qədər təkrarlanan gəlir var.',
      'Сгенерированный портфель SaaS-аккаунтов, оценённых прозрачными правилами: каким аккаунтам нужно внимание или наблюдение, на каком основании, когда они продлеваются и сколько регулярной выручки на них приходится по валютам.',
    ],
  'The rules are operating heuristics, not a model and not a probability. The data is synthetic: it is not your file and not real customers.':
    [
      'Qaydalar əməliyyat evristikalarıdır: model deyil, ehtimal deyil. Məlumatlar sintetikdir: sizin faylınız deyil və real müştərilər deyil.',
      'Правила — операционные эвристики, а не модель и не вероятность. Данные синтетические: это не ваш файл и не реальные клиенты.',
    ],
  'Open the portfolio': ['Portfeli aç', 'Открыть портфель'],
  'Browse accounts': ['Hesablara bax', 'Просмотреть аккаунты'],

  // --- shared by the three Workbench pages ----------------------------------------------
  'Synthetic demo · rules, not a model': [
    'Sintetik demo · model deyil, qaydalar',
    'Синтетическое демо · правила, а не модель',
  ],
  Signals: ['Siqnallar', 'Сигналы'],
  Level: ['Səviyyə', 'Уровень'],
  Levels: ['Səviyyələr', 'Уровни'],
  Status: ['Status', 'Статус'],
  Currency: ['Valyuta', 'Валюта'],
  Renewal: ['Yenilənmə', 'Продление'],
  Snapshot: ['Vəziyyət tarixi', 'Срез'],
  All: ['Hamısı', 'Все'],
  today: ['bu gün', 'сегодня'],
  '{0} {0|account|accounts}': ['{0} hesab', '{0} {0|аккаунт|аккаунта|аккаунтов}'],
  '{0} {0|day|days}': ['{0} gün', '{0} {0|день|дня|дней}'],
  'in {0} {0|day|days}': ['{0} gün sonra', 'через {0} {0|день|дня|дней}'],
  '{0}%': ['{0}%', '{0} %'],
  '{0} of {1}': ['{1} içindən {0}', '{0} из {1}'],

  // --- Portfolio --------------------------------------------------------------------------
  'Where attention sits in a generated SaaS portfolio: accounts by rule level, upcoming renewals, and the recurring revenue of each level in each currency.':
    [
      'Yaradılmış SaaS portfelində diqqət harada cəmlənib: qayda səviyyəsinə görə hesablar, yaxınlaşan yenilənmələr və hər valyutada hər səviyyənin təkrarlanan gəliri.',
      'Где сосредоточено внимание в сгенерированном SaaS-портфеле: аккаунты по уровню правил, ближайшие продления и регулярная выручка каждого уровня в каждой валюте.',
    ],
  'Portfolio summary': ['Portfel xülasəsi', 'Сводка портфеля'],
  'Loading the portfolio': ['Portfel yüklənir', 'Загрузка портфеля'],
  'The portfolio summary could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Portfel xülasəsini yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить сводку портфеля. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'Accounts by rule level': ['Qayda səviyyəsinə görə hesablar', 'Аккаунты по уровню правил'],
  'Accounts billed in {=0} only. Counts, never amounts.': [
    'Yalnız {=0} ilə ödəniş edən hesablar. Say göstərilir, məbləğ heç vaxt.',
    'Только аккаунты с оплатой в {=0}. Только количество, никогда суммы.',
  ],
  'Every account of the dataset, counted once. Counts, never amounts.': [
    'Məlumat dəstindəki hər hesab bir dəfə sayılır. Say göstərilir, məbləğ heç vaxt.',
    'Каждый аккаунт набора данных учитывается один раз. Только количество, никогда суммы.',
  ],
  'accounts in the dataset': ['məlumat dəstindəki hesab', 'аккаунтов в наборе данных'],
  'accounts in {=0}': ['{=0} ilə hesab', 'аккаунтов в {=0}'],
  'Attention {0}, Watch {1}, No signals {2}, Not assessed {3}': [
    'Diqqət {0}, Nəzarət {1}, Siqnal yoxdur {2}, Qiymətləndirilməyib {3}',
    'Внимание {0}, Наблюдение {1}, Нет сигналов {2}, Не оценено {3}',
  ],
  '{0}: {1} of {2}': ['{0}: {2} içindən {1}', '{0}: {1} из {2}'],
  'assessed accounts': ['qiymətləndirilən hesablar', 'оценённые аккаунты'],
  'trialing, paused or canceled': [
    'sınaq dövrü, dayandırılıb və ya ləğv edilib',
    'пробный период, приостановлены или отменены',
  ],
  '{0} trialing · {1} paused · {2} canceled': [
    '{0} sınaq dövrü · {1} dayandırılıb · {2} ləğv edilib',
    '{0} в пробном периоде · {1} приостановлено · {2} отменено',
  ],
  '{0} {0|account|accounts} are assessed (active or past due). Trialing, paused and canceled accounts are not assessed, never shown as accounts without risk.':
    [
      'Qiymətləndirilən hesablar: {0} (aktiv və ya ödənişi gecikmiş). Sınaq dövründə olan, dayandırılmış və ləğv edilmiş hesablar qiymətləndirilmir və heç vaxt riski olmayan hesablar kimi göstərilmir.',
      'Оценивается: {0} (активные или с просрочкой). Аккаунты в пробном периоде, приостановленные и отменённые не оцениваются и никогда не показываются как аккаунты без риска.',
    ],
  'Who is assessed': ['Kim qiymətləndirilir', 'Кто оценивается'],
  'The rules apply to an active paid subscription: active or past due.': [
    'Qaydalar aktiv ödənişli abunəyə tətbiq olunur: aktiv və ya ödənişi gecikmiş.',
    'Правила применяются к активной платной подписке: активной или просроченной.',
  ],
  Assessed: ['Qiymətləndirilib', 'Оценено'],
  'active or past due': ['aktiv və ya ödənişi gecikmiş', 'активные или с просрочкой'],
  'no active paid subscription': ['aktiv ödənişli abunə yoxdur', 'нет активной платной подписки'],
  'Trialing, paused and canceled accounts are not assessed: the rules apply to accounts with an active paid subscription, so these are {0}.':
    [
      'Sınaq dövründə olan, dayandırılmış və ləğv edilmiş hesablar qiymətləndirilmir: qaydalar aktiv ödənişli abunəsi olan hesablara tətbiq olunur, ona görə də bunlar {0}.',
      'Аккаунты в пробном периоде, приостановленные и отменённые не оцениваются: правила применяются к аккаунтам с активной платной подпиской, поэтому это {0}.',
    ],
  'not accounts without risk': ['riski olmayan hesablar deyil', 'не аккаунты без риска'],
  'Monthly recurring revenue by currency': [
    'Valyuta üzrə aylıq təkrarlanan gəlir',
    'Ежемесячная регулярная выручка по валютам',
  ],
  'Each currency on its own card. Amounts in two currencies are never added together.': [
    'Hər valyuta ayrıca kartdadır. İki valyutadakı məbləğlər heç vaxt toplanmır.',
    'Каждая валюта — на своей карточке. Суммы в разных валютах никогда не складываются.',
  ],
  'No account holds recurring revenue.': [
    'Heç bir hesabın təkrarlanan gəliri yoxdur.',
    'Ни у одного аккаунта нет регулярной выручки.',
  ],
  '{=0} recurring revenue': ['{=0} üzrə təkrarlanan gəlir', 'Регулярная выручка в {=0}'],
  '{0} assessed · {1} not': ['{0} qiymətləndirilib · {1} yox', 'оценено {0} · нет {1}'],
  'Active MRR': ['Aktiv MRR', 'Активный MRR'],
  'Attention MRR': ['Diqqət MRR', 'MRR «Внимание»'],
  'Watch MRR': ['Nəzarət MRR', 'MRR «Наблюдение»'],
  'No-signals MRR': ['Siqnalsız MRR', 'MRR «Нет сигналов»'],
  'Exposed MRR': ['Risk altındakı MRR', 'MRR под риском'],
  'What exposed MRR means.': ['Risk altındakı MRR nə deməkdir.', 'Что означает MRR под риском.'],
  'Upcoming renewals': ['Yaxınlaşan yenilənmələr', 'Ближайшие продления'],
  'Assessed accounts renewing within each rule window: counts, not amounts.': [
    'Hər qayda pəncərəsində yenilənəcək qiymətləndirilmiş hesablar: say göstərilir, məbləğ yox.',
    'Оценённые аккаунты с продлением в каждом окне правила: количество, а не суммы.',
  ],
  'No assessed account renews within a rule window.': [
    'Heç bir qiymətləndirilən hesab qayda pəncərəsində yenilənmir.',
    'Ни один оценённый аккаунт не продлевается в окне правила.',
  ],
  'Renewal windows': ['Yenilənmə pəncərələri', 'Окна продления'],
  '{0}–{1} days to renewal': ['yenilənməyə {0}–{1} gün', 'до продления {0}–{1} дней'],
  'Accounts by nearest renewal': [
    'Ən yaxın yenilənməyə görə hesablar',
    'Аккаунты по ближайшему продлению',
  ],
  'How accounts are assessed': ['Hesablar necə qiymətləndirilir', 'Как оцениваются аккаунты'],
  '{=0} · rules': ['{=0} · qaydalar', '{=0} · правила'],
  Rules: ['Qaydalar', 'Правила'],
  'Any attention signal makes the account Attention; otherwise any watch signal makes it Watch; otherwise No signals.':
    [
      'İstənilən diqqət siqnalı hesabı Diqqət səviyyəsinə aparır; belə siqnal yoxdursa, istənilən nəzarət siqnalı onu Nəzarət səviyyəsinə aparır; heç biri yoxdursa, Siqnal yoxdur.',
      'Любой сигнал «внимание» даёт аккаунту уровень «Внимание»; иначе любой сигнал «наблюдение» даёт «Наблюдение»; иначе — «Нет сигналов».',
    ],
  'Definitions and notes': ['Təriflər və qeydlər', 'Определения и примечания'],

  // --- Accounts ---------------------------------------------------------------------------
  'The accounts the rules point at first: attention, then watch, then no signals, each with the nearest renewal first. Open an account for its evidence and history.':
    [
      'Qaydaların ilk növbədə göstərdiyi hesablar: əvvəl diqqət, sonra nəzarət, sonra siqnal olmayanlar; hər qrupda ən yaxın yenilənmə öndədir. Sübutları və tarixçəni görmək üçün hesabı açın.',
      'Аккаунты, на которые правила указывают в первую очередь: сначала «внимание», затем «наблюдение», затем «нет сигналов», в каждой группе — с ближайшим продлением. Откройте аккаунт, чтобы увидеть доказательства и историю.',
    ],
  Filters: ['Filtrlər', 'Фильтры'],
  'Search account ID or name': [
    'Hesab ID-si və ya adı üzrə axtarış',
    'Поиск по ID или названию аккаунта',
  ],
  'Search ID or name': ['ID və ya ad üzrə axtarış', 'Поиск по ID или названию'],
  'All currencies': ['Bütün valyutalar', 'Все валюты'],
  Order: ['Sıralama', 'Порядок'],
  'Priority (rule level, then nearest renewal)': [
    'Prioritet (qayda səviyyəsi, sonra ən yaxın yenilənmə)',
    'Приоритет (уровень правил, затем ближайшее продление)',
  ],
  'Nearest renewal': ['Ən yaxın yenilənmə', 'Ближайшее продление'],
  'Highest MRR (one currency)': ['Ən yüksək MRR (bir valyuta)', 'Наибольший MRR (одна валюта)'],
  'Rule level': ['Qayda səviyyəsi', 'Уровень правил'],
  'Counts are the portfolio summary’s: every account in the dataset, before any other filter. Statuses are counted only for the accounts not assessed.':
    [
      'Saylar portfel xülasəsindən götürülür: məlumat dəstindəki bütün hesablar, digər filtrlərdən əvvəl. Statuslar yalnız qiymətləndirilməyən hesablar üçün sayılır.',
      'Количества взяты из сводки портфеля: все аккаунты набора данных, до остальных фильтров. Статусы подсчитаны только для неоценённых аккаунтов.',
    ],
  'Counts are the portfolio summary’s for {=0}, before any other filter.': [
    'Saylar portfel xülasəsindən {=0} üzrə götürülür, digər filtrlərdən əvvəl.',
    'Количества взяты из сводки портфеля для {=0}, до остальных фильтров.',
  ],
  'Renewing within': ['Yenilənməyə qalan', 'Продление в течение'],
  'Any time': ['İstənilən vaxt', 'Любое время'],
  'Segment (whole name, any case)': [
    'Seqment (tam ad, hərf ölçüsü fərq etmir)',
    'Сегмент (полное название, регистр не важен)',
  ],
  'e.g. {=0}': ['məsələn, {=0}', 'например, {=0}'],
  'Highest MRR orders within one currency only, since amounts in two currencies are not comparable: choose a currency first.':
    [
      'Ən yüksək MRR sıralaması yalnız bir valyuta daxilində işləyir, çünki iki valyutadakı məbləğləri müqayisə etmək olmaz: əvvəlcə valyuta seçin.',
      'Сортировка по наибольшему MRR работает только в одной валюте, так как суммы в разных валютах несравнимы: сначала выберите валюту.',
    ],
  'Clear the filters': ['Filtrləri təmizlə', 'Сбросить фильтры'],
  'Clear the search': ['Axtarışı təmizlə', 'Очистить поиск'],
  'Account list': ['Hesab siyahısı', 'Список аккаунтов'],
  'Loading the accounts': ['Hesablar yüklənir', 'Загрузка аккаунтов'],
  'The server refused these filters.': [
    'Server bu filtrləri qəbul etmədi.',
    'Сервер отклонил эти фильтры.',
  ],
  'The accounts could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Hesabları yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить аккаунты. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'No account matches': ['Uyğun hesab yoxdur', 'Подходящих аккаунтов нет'],
  'No synthetic account matches every filter chosen.{0}': [
    'Seçilmiş bütün filtrlərə uyğun sintetik hesab yoxdur.{0}',
    'Ни один синтетический аккаунт не соответствует всем выбранным фильтрам.{0}',
  ],
  'Nothing has “{0}” in its ID or name.': [
    'ID-sində və ya adında “{0}” olan hesab yoxdur.',
    'Нет аккаунтов с «{0}» в ID или названии.',
  ],
  'The dataset is empty.': ['Məlumat dəsti boşdur.', 'Набор данных пуст.'],
  '{0} {0|account|accounts} match.': [
    'Uyğun hesab: {0}.',
    'Найдено: {0} {0|аккаунт|аккаунта|аккаунтов}.',
  ],
  'Ordered by priority (rule level, then nearest renewal). Levels, order and amounts are the API’s.':
    [
      'Prioritetə görə sıralanıb (qayda səviyyəsi, sonra ən yaxın yenilənmə). Səviyyələr, sıra və məbləğlər API-dən gəlir.',
      'Упорядочено по приоритету (уровень правил, затем ближайшее продление). Уровни, порядок и суммы — из API.',
    ],
  'Ordered by nearest renewal. Levels, order and amounts are the API’s.': [
    'Ən yaxın yenilənməyə görə sıralanıb. Səviyyələr, sıra və məbləğlər API-dən gəlir.',
    'Упорядочено по ближайшему продлению. Уровни, порядок и суммы — из API.',
  ],
  'Ordered by highest MRR (one currency). Levels, order and amounts are the API’s.': [
    'Ən yüksək MRR-ə görə sıralanıb (bir valyuta). Səviyyələr, sıra və məbləğlər API-dən gəlir.',
    'Упорядочено по наибольшему MRR (одна валюта). Уровни, порядок и суммы — из API.',
  ],
  'Where to look': ['Hara baxmalı', 'Куда смотреть'],
  None: ['Yoxdur', 'Нет'],
  '+{0} more': ['+{0} daha', 'ещё +{0}'],
  'Page {0} of {1} · {2} {2|account|accounts}': [
    'Səhifə {0} / {1} · {2} hesab',
    'Страница {0} из {1} · {2} {2|аккаунт|аккаунта|аккаунтов}',
  ],

  // --- signals, by code (``signals``) ------------------------------------------------------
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
  'The next renewal is today, on {0}.': [
    'Növbəti yenilənmə bu gün, {0} tarixindədir.',
    'Следующее продление — сегодня, {0}.',
  ],
  'The next renewal is in {0} {0|day|days}, on {1}.': [
    'Növbəti yenilənmə {0} gün sonra, {1} tarixindədir.',
    'Следующее продление через {0} {0|день|дня|дней}, {1}.',
  ],
  'No user has been active for {0} {0|day|days}, since {1}.': [
    '{1} tarixindən bəri heç bir istifadəçi aktiv olmayıb ({0} gün).',
    'Ни один пользователь не был активен {0} {0|день|дня|дней}, с {1}.',
  ],
  '{0}-day sessions fell from {1} to {2} ({3} lower) against the {4} days before {5}.': [
    '{0} günlük sessiyalar: əvvəl {1}, indi {2} ({3} az). Müqayisə {5} tarixinə qədərki {4} günlə aparılıb.',
    'Сессии за {0} {0|день|дня|дней} снизились с {1} до {2} (на {3} меньше) по сравнению с {4} {4|днём|днями|днями} до {5}.',
  ],
  '{0}-day key product actions fell from {1} to {2} ({3} lower) against the {4} days before {5}.': [
    '{0} günlük əsas məhsul əməliyyatları: əvvəl {1}, indi {2} ({3} az). Müqayisə {5} tarixinə qədərki {4} günlə aparılıb.',
    'Ключевые действия в продукте за {0} {0|день|дня|дней} снизились с {1} до {2} (на {3} меньше) по сравнению с {4} {4|днём|днями|днями} до {5}.',
  ],
  '{0} {0|active user|active users} for {1} {1|purchased seat|purchased seats}: {2} coverage.': [
    '{1} alınmış yer üçün {0} aktiv istifadəçi: əhatə {2}.',
    '{0} {0|активный пользователь|активных пользователя|активных пользователей} на {1} {1|купленное место|купленных места|купленных мест}: охват {2}.',
  ],
  'Check the overdue payment with billing.': [
    'Gecikmiş ödənişi billinq bölməsi ilə yoxlayın.',
    'Проверьте просроченный платёж с отделом биллинга.',
  ],
  'Prepare for the renewal on {0}.': [
    '{0} tarixindəki yenilənməyə hazırlaşın.',
    'Подготовьтесь к продлению {0}.',
  ],
  'Find out why no user has been active since {0}.': [
    '{0} tarixindən bəri heç bir istifadəçinin niyə aktiv olmadığını araşdırın.',
    'Выясните, почему с {0} ни один пользователь не был активен.',
  ],
  'Review the fall in sessions with the account.': [
    'Sessiyalardakı azalmanı hesabla birlikdə müzakirə edin.',
    'Обсудите с аккаунтом снижение числа сессий.',
  ],
  'Review the fall in key product actions with the account.': [
    'Əsas məhsul əməliyyatlarındakı azalmanı hesabla birlikdə müzakirə edin.',
    'Обсудите с аккаунтом снижение ключевых действий в продукте.',
  ],
  'Review adoption: few purchased seats have an active user.': [
    'İstifadəni nəzərdən keçirin: alınmış yerlərin az hissəsində aktiv istifadəçi var.',
    'Проверьте внедрение: лишь у немногих купленных мест есть активный пользователь.',
  ],
  '{0} more {0|signal|signals} listed.': [
    'Daha {0} siqnal göstərilib.',
    'В списке ещё {0} {0|сигнал|сигнала|сигналов}.',
  ],
  'No review indicated by these rules: the account is trialing.': [
    'Bu qaydalara görə yoxlama tələb olunmur: hesab sınaq dövründədir.',
    'По этим правилам проверка не требуется: аккаунт в пробном периоде.',
  ],
  'No review indicated by these rules: the account is paused.': [
    'Bu qaydalara görə yoxlama tələb olunmur: hesab dayandırılıb.',
    'По этим правилам проверка не требуется: аккаунт приостановлен.',
  ],
  'No review indicated by these rules: the account is canceled.': [
    'Bu qaydalara görə yoxlama tələb olunmur: hesab ləğv edilib.',
    'По этим правилам проверка не требуется: аккаунт отменён.',
  ],
  "No rule signal: nothing in this account's latest data meets a rule threshold.": [
    'Qayda siqnalı yoxdur: bu hesabın son məlumatlarında heç nə qayda həddinə çatmır.',
    'Сигнала правил нет: в последних данных этого аккаунта ничто не достигает порога правила.',
  ],

  // --- Account ----------------------------------------------------------------------------
  'Loading the account': ['Hesab yüklənir', 'Загрузка аккаунта'],
  'No account chosen': ['Hesab seçilməyib', 'Аккаунт не выбран'],
  'Open an account from the list to see its signals, evidence and history.': [
    'Siqnallarını, sübutlarını və tarixçəsini görmək üçün siyahıdan hesab açın.',
    'Откройте аккаунт из списка, чтобы увидеть его сигналы, доказательства и историю.',
  ],
  'There is no such account': ['Belə hesab yoxdur', 'Такого аккаунта нет'],
  'The synthetic dataset has no account with this ID.': [
    'Sintetik məlumat dəstində bu ID ilə hesab yoxdur.',
    'В синтетическом наборе данных нет аккаунта с таким ID.',
  ],
  'The account could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.':
    [
      'Hesabı yükləmək mümkün olmadı. Lokal server əlçatan olmaya bilər və ya onun V2 önizləmə açarı söndürülüb.',
      'Не удалось загрузить аккаунт. Локальный сервер может быть недоступен, или его переключатель предпросмотра V2 выключен.',
    ],
  'Back to the accounts': ['Hesablara qayıt', 'Назад к аккаунтам'],
  'Synthetic account · {0}': ['Sintetik hesab · {0}', 'Синтетический аккаунт · {0}'],
  'MRR · {=0}': ['MRR · {=0}', 'MRR · {=0}'],
  'Renews {0}': ['Yenilənmə: {0}', 'Продление {0}'],
  'Renews {0}, today': ['Yenilənmə: {0}, bu gün', 'Продление {0}, сегодня'],
  'Renews {0}, in {1}': ['Yenilənmə: {0}, {1} sonra', 'Продление {0}, через {1}'],
  'Canceled {0}': ['Ləğv edilib: {0}', 'Отменена {0}'],
  'No renewal date': ['Yenilənmə tarixi yoxdur', 'Нет даты продления'],
  'Where to look first.': ['İlk növbədə hara baxmalı.', 'Куда смотреть в первую очередь.'],
  Subscription: ['Abunə', 'Подписка'],
  'Customer since': ['Müştəri olduğu tarix', 'Клиент с'],
  'Cancellation reason': ['Ləğv səbəbi', 'Причина отмены'],
  'Latest snapshot': ['Son vəziyyət', 'Последний срез'],
  'Active users': ['Aktiv istifadəçilər', 'Активные пользователи'],
  'Seats purchased': ['Alınmış yerlər', 'Куплено мест'],
  'Sessions, 30 days': ['Sessiyalar, 30 gün', 'Сессии, 30 дней'],
  'Key actions, 30 days': ['Əsas əməliyyatlar, 30 gün', 'Ключевые действия, 30 дней'],
  'Last activity': ['Son fəallıq', 'Последняя активность'],
  Company: ['Şirkət', 'Компания'],
  'Active users of purchased seats': [
    'Alınmış yerlərdə aktiv istifadəçilər',
    'Активные пользователи от купленных мест',
  ],
  'Why this level': ['Niyə bu səviyyə', 'Почему этот уровень'],
  'Rules {=0}, as of {1}': ['Qaydalar {=0}, {1} tarixinə', 'Правила {=0}, на {1}'],
  'Rules {=0}, as of {1}, trends compared with {2}': [
    'Qaydalar {=0}, {1} tarixinə, trendlər {2} ilə müqayisədə',
    'Правила {=0}, на {1}, тренды в сравнении с {2}',
  ],
  'Not assessed.': ['Qiymətləndirilməyib.', 'Не оценено.'],
  'No rule found a signal on this snapshot.': [
    'Bu vəziyyət tarixində heç bir qayda siqnal tapmadı.',
    'На этом срезе ни одно правило не нашло сигнала.',
  ],
  'The thresholds this value is held to are stated in the rule below.': [
    'Bu dəyərin müqayisə edildiyi hədlər aşağıdakı qaydada göstərilib.',
    'Пороги, с которыми сравнивается это значение, указаны в правиле ниже.',
  ],
  'Evidence: {0}': ['Sübut: {0}', 'Данные: {0}'],
  'Rule: {0} · observed on {1}{2}': [
    'Qayda: {0} · müşahidə tarixi: {1}{2}',
    'Правило: {0} · наблюдалось {1}{2}',
  ],
  ', compared with {0}': [', müqayisə tarixi: {0}', ', в сравнении с {0}'],
  '{0} fell from {1} to {2}': ['{0}: {1} → {2} (azalıb)', '{0}: снижение с {1} до {2}'],
  'Rules that could not be applied': [
    'Tətbiq oluna bilməyən qaydalar',
    'Правила, которые не удалось применить',
  ],
  'Rules not applied': ['Tətbiq olunmayan qaydalar', 'Неприменённые правила'],
  'Snapshot history': ['Vəziyyət tarixçəsi', 'История срезов'],
  '{0} {0|snapshot|snapshots}, each with the level the rules gave it then.': [
    '{0} vəziyyət tarixi; hər birində qaydaların o zaman verdiyi səviyyə göstərilir.',
    '{0} {0|срез|среза|срезов}, у каждого — уровень, который правила присвоили тогда.',
  ],
  Metric: ['Göstərici', 'Метрика'],
  Sessions: ['Sessiyalar', 'Сессии'],
  'Key actions': ['Əsas əməliyyatlar', 'Ключевые действия'],
  '{0} at each snapshot: {1}': ['{0}, hər vəziyyət tarixində: {1}', '{0} на каждом срезе: {1}'],
  '{0} at each snapshot': ['{0}, hər vəziyyət tarixində', '{0} на каждом срезе'],
  'not recorded': ['qeydə alınmayıb', 'не записано'],
  'No signal': ['Siqnal yoxdur', 'Нет сигнала'],
  'Snapshot history table': ['Vəziyyət tarixçəsi cədvəli', 'Таблица истории срезов'],
};

/** The Workbench pages' ``t``: their own words, then the V2 and the dashboard's shared ones. */
export const t = /* @__PURE__ */ translator(WORKBENCH, V2_SHARED, SHARED);
