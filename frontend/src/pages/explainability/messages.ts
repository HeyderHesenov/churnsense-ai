/**
 * The explainability page's words in Azerbaijani and Russian, keyed by the
 * English source (``copy`` and the components). Wording follows the design's
 * catalog (scope ``Explain``) where it has the sentence; the rest is written
 * in its terms: an attribution is a contribution (töhfə, вклад) to this
 * model's output, never a reason or a cause.
 */
import { V25_WORDS } from '../../app/words';
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const EXPLAIN: Messages = {
  // The contract's kind under the dependence chart; the amount a month is ``LABELS``' word.
  Monthly: ['Aylıq', V25_WORDS ? 'Помесячный' : 'В месяц'],
  // A partition the API names that the page has no words for: its name as sent.
  '{=0} customers': ['{=0} müştəriləri', 'клиенты ({=0})'],
  '{=0} partition': ['{=0} hissəsi', 'выборка {=0}'],
  '{=0} partition, seed {=1}': ['{=0} hissəsi, seed {=1}', 'выборка {=0}, seed {=1}'],
  // --- the page, its tabs and its states ----------------------------------------
  'How the shipped model uses each attribute': [
    'Tətbiq olunan model hər atributdan necə istifadə edir',
    'Как рабочая модель использует каждый признак',
  ],
  'The artifact itself is explained, calibration and clamp included, so contributions plus the base value reproduce the served probability. These are attributions of this model’s output, not reasons customers leave.':
    [
      'Artefaktın özü kalibrləmə və məhdudlaşdırma daxil olmaqla izah edilir, ona görə də töhfələr ilə baza dəyərinin cəmi təqdim olunan ehtimalı təkrarlayır. Bunlar bu modelin nəticəsinin atribusiyalarıdır, müştərilərin ayrılma səbəbləri deyil.',
      'Объясняется сам артефакт, включая калибровку и ограничение, поэтому вклады вместе с базовым значением воспроизводят выдаваемую вероятность. Это атрибуции выхода данной модели, а не причины ухода клиентов.',
    ],
  Attributions: ['Atribusiyalar', 'Атрибуции'],
  'Every attribute, every customer': ['Hər atribut, hər müştəri', 'Все признаки, все клиенты'],
  'Two rankings': ['İki sıralama', 'Два рейтинга'],
  'Alone versus inside the model': ['Təkbaşına və modelin içində', 'Само по себе и внутри модели'],
  'Explainability sections': ['İzah bölmələri', 'Разделы объяснимости'],
  'Explain one customer': ['Bir müştərini izah et', 'Объяснить одного клиента'],
  'Loading the cached attributions': [
    'Keşlənmiş atribusiyalar yüklənir',
    'Загрузка кэшированных атрибуций',
  ],
  'No attributions are cached for the served model': [
    'Təqdim olunan model üçün keşlənmiş atribusiya yoxdur',
    'Для обслуживаемой модели нет кэшированных атрибуций',
  ],
  'A maintainer computes them with `{=0}`; this page shows them once they exist.': [
    'Onları texniki xidmət göstərən şəxs `{=0}` ilə hesablayır; hazır olduqda bu səhifə onları göstərir.',
    'Их вычисляет сопровождающий командой `{=0}`; страница покажет их, как только они появятся.',
  ],
  'Check again': ['Yenidən yoxla', 'Проверить снова'],
  'The cached attributions could not be loaded, so nothing can be shown yet.': [
    'Keşlənmiş atribusiyaları yükləmək mümkün olmadı, ona görə də hələ heç nə göstərilə bilməz.',
    'Не удалось загрузить кэшированные атрибуции, поэтому пока показать нечего.',
  ],
  'The served model changed while this page loaded: the cached attributions and the model’s description no longer describe the same artifact.':
    [
      'Bu səhifə yüklənərkən təqdim olunan model dəyişdi: keşlənmiş atribusiyalar və modelin təsviri artıq eyni artefaktı təsvir etmir.',
      'Пока загружалась страница, обслуживаемая модель изменилась: кэшированные атрибуции и описание модели больше не относятся к одному артефакту.',
    ],
  'Reload figures': ['Rəqəmləri yenidən yüklə', 'Перезагрузить показатели'],
  'Global explanation': ['Qlobal izah', 'Глобальное объяснение'],
  'Individual explanation': ['Fərdi izah', 'Индивидуальное объяснение'],
  'Across {0} explained {1}, cached by {=2} and served as they are: the size and direction of each attribute’s contribution to this model’s output.':
    [
      'İzah olunan {1} üzrə ({0} nəfər), {=2} ilə keşlənib və olduğu kimi təqdim olunur: hər atributun bu modelin nəticəsinə töhfəsinin ölçüsü və istiqaməti.',
      'По объяснённой выборке ({1}, {0} чел.), закэшированной {=2} и выдаваемой как есть: величина и направление вклада каждого признака в результат этой модели.',
    ],
  'One book customer at a time, from their own {=0} answer, asked for only when you place them. Their contributions add up to their served probability; they describe this model’s score, not why the customer would leave.':
    [
      'Hər dəfə bazadan bir müştəri, onun öz {=0} cavabından; yalnız siz onu yerləşdirdikdə sorğulanır. Onun töhfələrinin cəmi təqdim olunan ehtimalına bərabərdir; onlar müştərinin niyə ayrılacağını deyil, bu modelin balını təsvir edir.',
      'По одному клиенту из базы, по его собственному ответу {=0}, запрашиваемому только когда вы его размещаете. Его вклады в сумме дают выдаваемую ему вероятность; они описывают оценку этой модели, а не то, почему клиент ушёл бы.',
    ],
  'The permutation explainer masks features independently, so it also evaluates combinations no real customer has, such as add-ons without internet. Read every contribution as an attribution under that approximation.':
    [
      'Permutasiya izahçısı xüsusiyyətləri bir-birindən asılı olmadan maskalayır, ona görə də heç bir real müştəridə olmayan kombinasiyaları da qiymətləndirir, məsələn, internetsiz əlavə xidmətlər. Hər töhfəni bu yaxınlaşma altında atribusiya kimi oxuyun.',
      'Перестановочный объяснитель маскирует признаки независимо, поэтому оценивает и комбинации, которых нет ни у одного реального клиента, например допуслуги без интернета. Читайте каждый вклад как атрибуцию в рамках этого приближения.',
    ],

  // --- the method strip ---------------------------------------------------------
  Method: ['Metod', 'Метод'],
  'Base value': ['Baza dəyəri', 'Базовое значение'],
  'Explained customers': ['İzah olunan müştərilər', 'Объяснённые клиенты'],
  Background: ['Fon dəsti', 'Фоновая выборка'],
  'Orderings per customer': ['Müştəriyə görə sıralamalar', 'Порядков на клиента'],
  Additivity: ['Toplanma xassəsi', 'Аддитивность'],
  'mean served probability over the background': [
    'fon dəsti üzrə orta təqdim olunan ehtimal',
    'средняя выдаваемая вероятность на фоновой выборке',
  ],
  'antithetic permutation explainer': [
    'antitetik permutasiya izahçısı',
    'антитетический перестановочный объяснитель',
  ],
  'largest gap before rounding, base + contributions against the served probability': [
    'yuvarlaqlaşdırmadan əvvəl ən böyük fərq, baza + töhfələr və təqdim olunan ehtimal',
    'наибольший разрыв до округления: база + вклады и выдаваемая вероятность',
  ],
  'training customers, the same on every page': [
    'təlim müştəriləri, bütün səhifələrdə eyni',
    'клиенты обучения, одни и те же на всех страницах',
  ],
  'synthetic demo customers, the same on every page': [
    'sintetik demo müştəriləri, bütün səhifələrdə eyni',
    'синтетические демо-клиенты, одни и те же на всех страницах',
  ],
  'train partition': ['təlim hissəsi', 'обучающая выборка'],
  'validation partition': ['validasiya hissəsi', 'валидационная выборка'],
  'test partition': ['test hissəsi', 'тестовая выборка'],
  'unknown partition': ['naməlum hissə', 'неизвестная выборка'],
  'train partition, seed {=0}': ['təlim hissəsi, seed {=0}', 'обучающая выборка, зерно {=0}'],
  'validation partition, seed {=0}': [
    'validasiya hissəsi, seed {=0}',
    'валидационная выборка, зерно {=0}',
  ],
  'test partition, seed {=0}': ['test hissəsi, seed {=0}', 'тестовая выборка, зерно {=0}'],
  'unknown partition, seed {=0}': ['naməlum hissə, seed {=0}', 'неизвестная выборка, зерно {=0}'],
  'synthetic demo customers, seed {=0}': [
    'sintetik demo müştəriləri, seed {=0}',
    'синтетические демо-клиенты, зерно {=0}',
  ],
  'train customers': ['təlim müştəriləri', 'клиенты обучения'],
  'validation customers': ['validasiya müştəriləri', 'клиенты валидации'],
  'test customers': ['test müştəriləri', 'клиенты теста'],
  'unknown customers': ['naməlum müştərilər', 'клиенты неизвестной выборки'],
  'synthetic demo customers': ['sintetik demo müştəriləri', 'синтетические демо-клиенты'],
  'training customers': ['təlim müştəriləri', 'клиенты обучения'],

  // --- the swarm ----------------------------------------------------------------
  'Every attribution, every attribute': [
    'Hər atribusiya, hər atribut',
    'Все атрибуции по всем признакам',
  ],
  'Which attributes move the output most, and in which direction? One dot per explained customer. Select a row to study it.':
    [
      'Hansı atributlar nəticəni ən çox dəyişir və hansı istiqamətdə? Hər izah olunan müştəri üçün bir nöqtə. Öyrənmək üçün sətri seçin.',
      'Какие признаки сильнее всего сдвигают результат и в какую сторону? Одна точка на каждого объяснённого клиента. Выберите строку, чтобы изучить её.',
    ],
  attribution: ['atribusiya', 'атрибуция'],
  'For one customer, how many percentage points each attribute added to or removed from the estimate, compared with an average customer. They add up exactly to the score. They describe the model, not why people leave.':
    [
      'Bir müştəri üçün hər atributun orta müştəri ilə müqayisədə təxminə neçə faiz bəndi əlavə etdiyi və ya azaltdığı. Onların cəmi tam olaraq bala bərabərdir. Onlar insanların niyə ayrıldığını deyil, modeli təsvir edir.',
      'Для одного клиента — сколько процентных пунктов каждый признак добавил к оценке или вычел из неё по сравнению со средним клиентом. В сумме они точно дают оценку. Они описывают модель, а не причины ухода людей.',
    ],
  'Swipe sideways to see every dot; names stay pinned on the left.': [
    'Hər nöqtəni görmək üçün yana sürüşdürün; adlar solda sabit qalır.',
    'Листайте вбок, чтобы увидеть все точки; названия закреплены слева.',
  ],
  'Contributions of {0} attributes for {1} explained customers, in percentage points of churn probability':
    [
      '{1} izah olunan müştəri üçün {0} atributun töhfələri, itki ehtimalının faiz bəndi ilə',
      'Вклады признаков ({0}) для объяснённых клиентов ({1}), в процентных пунктах вероятности оттока',
    ],
  'Attributes by mean absolute contribution': [
    'Orta mütləq töhfəyə görə atributlar',
    'Признаки по среднему абсолютному вкладу',
  ],
  Attribute: ['Atribut', 'Признак'],
  Attributes: ['Atributlar', 'Признаки'],
  'Model rank': ['Modeldə sırası', 'Ранг в модели'],
  'Mean |contribution| (pp)': ['Orta |töhfə| (f.b.)', 'Среднее |вклад| (п.п.)'],
  Share: ['Pay', 'Доля'],
  'Customer value': ['Müştərinin dəyəri', 'Значение клиента'],
  'Customer contribution (pp)': ['Müştərinin töhfəsi (f.b.)', 'Вклад клиента (п.п.)'],
  'Association rank': ['Əlaqə sırası', 'Ранг связи'],
  'Mean absolute contribution {0} percentage points, rank {1}': [
    'Orta mütləq töhfə {0} faiz bəndi, sıra {1}',
    'Средний абсолютный вклад {0} п.п., ранг {1}',
  ],
  'low value': ['aşağı dəyər', 'низкое значение'],
  'high value': ['yüksək dəyər', 'высокое значение'],
  category: ['kateqoriya', 'категория'],
  'mean |pp|': ['orta |f.b.|', 'среднее |п.п.|'],
  'Categorical attributes are drawn in grey; select one to see its categories in the dependence chart. Horizontal position is the contribution in percentage points of churn probability.':
    [
      'Kateqoriyalı atributlar boz rəngdədir; asılılıq qrafikində kateqoriyalarını görmək üçün birini seçin. Üfüqi mövqe itki ehtimalına töhfədir, faiz bəndi ilə.',
      'Категориальные признаки показаны серым; выберите один, чтобы увидеть его категории на графике зависимости. Горизонтальное положение — вклад в вероятность оттока в процентных пунктах.',
    ],

  // --- the dependence chart -----------------------------------------------------
  '{0}: value against contribution': ['{0}: dəyər və töhfə', '{0}: значение и вклад'],
  'rank {0} · {1} of total': ['sıra {0} · ümuminin {1}', 'ранг {0} · {1} от общего'],
  'No summary is served for this attribute.': [
    'Bu atribut üçün xülasə təqdim olunmur.',
    'Для этого признака сводка не предоставляется.',
  ],
  'Does a longer relationship lower the estimate, and how fast?': [
    'Daha uzun əməkdaşlıq təxmini azaldırmı və nə qədər sürətlə?',
    'Снижают ли более долгие отношения оценку и как быстро?',
  ],
  'How does the monthly charge’s contribution vary with its value?': [
    'Aylıq ödənişin töhfəsi onun dəyərinə görə necə dəyişir?',
    'Как вклад ежемесячного платежа меняется с его значением?',
  ],
  'Collinear with tenure × price; what is left for it to say?': [
    'Müddət × qiymət ilə kollineardır; ona deməyə nə qalır?',
    'Коллинеарен со сроком × ценой; что ему остаётся сказать?',
  ],
  'Which contract terms go with a higher or a lower contribution?': [
    'Hansı müqavilə müddətləri daha yüksək və ya daha aşağı töhfə ilə bağlıdır?',
    'Какие сроки договора связаны с более высоким или более низким вкладом?',
  ],
  'Which internet tier goes with a higher estimate?': [
    'Hansı internet növü daha yüksək təxminlə bağlıdır?',
    'Какой тип интернета связан с более высокой оценкой?',
  ],
  'How does each value of this attribute move the estimate?': [
    'Bu atributun hər dəyəri təxmini necə dəyişir?',
    'Как каждое значение этого признака сдвигает оценку?',
  ],
  'Contribution of {0} against its value for {1} explained customers': [
    '{1} izah olunan müştəri üçün {0} töhfəsi və onun dəyəri',
    'Вклад признака «{0}» в зависимости от его значения для {1} {1|объяснённого клиента|объяснённых клиентов|объяснённых клиентов}',
  ],
  '{0}: groups': ['{0}: qruplar', '{0}: группы'],
  Group: ['Qrup', 'Группа'],
  Customers: ['Müştərilər', 'Клиенты'],
  'Mean contribution (pp)': ['Orta töhfə (f.b.)', 'Средний вклад (п.п.)'],
  'none in the sample': ['nümunədə yoxdur', 'в выборке нет'],
  'too few for a mean': ['orta üçün çox azdır', 'слишком мало для среднего'],
  'raises the estimate': ['təxmini artırır', 'повышает оценку'],
  'lowers it': ['azaldır', 'понижает её'],
  'rounds to {0}': ['{0}-a yuvarlaqlaşır', 'округляется до {0}'],
  'pp of churn probability': ['itki ehtimalının f.b.', 'п.п. вероятности оттока'],
  'n {0}': ['n {0}', 'n {0}'],
  '{0} mo': ['{0} ay', '{0} мес.'],
  '{0} to {1} months': ['{0}–{1} ay', 'от {0} до {1} мес.'],
  'over {0}, up to {1} months': [
    '{0} aydan çox, {1} ay daxil olmaqla',
    'свыше {0}, до {1} мес. включительно',
  ],
  '{0} to {1}': ['{0} – {1}', 'от {0} до {1}'],
  'over {0}, up to {1}': ['{0} üzərindən {1} daxil olmaqla', 'свыше {0}, до {1} включительно'],
  '{0} {1}: none in the sample': ['{0} {1}: nümunədə yoxdur', '{0} {1}: в выборке нет'],
  '{0} {1}: {2} {2|customer|customers}, too few for a mean': [
    '{0} {1}: {2} müştəri, orta üçün çox azdır',
    '{0} {1}: {2} {2|клиент|клиента|клиентов}, слишком мало для среднего',
  ],
  '{0} {1}: {2} {2|customer|customers}, mean contribution {3} pp': [
    '{0} {1}: {2} müştəri, orta töhfə {3} f.b.',
    '{0} {1}: {2} {2|клиент|клиента|клиентов}, средний вклад {3} п.п.',
  ],
  'Line: mean contribution in each equal-width value group; where a group is empty or has fewer than {0} customers there is no mean, and the line breaks.':
    [
      'Xətt: hər bərabər enli dəyər qrupunda orta töhfə; qrup boş olduqda və ya {0} müştəridən az olduqda orta yoxdur və xətt kəsilir.',
      'Линия: средний вклад в каждой группе значений равной ширины; если группа пуста или в ней меньше {0} {0|клиента|клиентов|клиентов}, среднего нет и линия прерывается.',
    ],
  'Bars: mean contribution per category, given from {0} customers; dots are spread sideways only for legibility.':
    [
      'Zolaqlar: hər kateqoriya üzrə orta töhfə, {0} müştəridən başlayaraq verilir; nöqtələr yalnız oxunaqlılıq üçün yana səpələnib.',
      'Столбики: средний вклад по категориям, приводится начиная с {0} {0|клиента|клиентов|клиентов}; точки смещены вбок только для читаемости.',
    ],
  'Total charges track tenure × monthly charges in training (r = {0}), so the explainer’s split of credit between the three can be arbitrary; read their contributions together.':
    [
      'Təlim məlumatlarında ümumi ödəniş müddət × aylıq ödənişi izləyir (r = {0}), ona görə də izahçının payı üçü arasında bölüşdürməsi ixtiyari ola bilər; onların töhfələrini birlikdə oxuyun.',
      'В данных обучения сумма платежей повторяет срок × ежемесячный платёж (r = {0}), поэтому распределение вклада между этими тремя признаками у объяснителя может быть произвольным; читайте их вклады вместе.',
    ],

  // --- one customer -------------------------------------------------------------
  'One customer': ['Bir müştəri', 'Один клиент'],
  'Place a customer from the book on the figures, from their own explanation.': [
    'Bazadan bir müştərini onun öz izahı əsasında qrafiklərdə yerləşdirin.',
    'Разместите клиента из базы на графиках по его собственному объяснению.',
  ],
  'Pick an example or type an ID to place a customer on the figures.': [
    'Müştərini qrafiklərdə yerləşdirmək üçün nümunə seçin və ya ID daxil edin.',
    'Выберите пример или введите ID, чтобы разместить клиента на графиках.',
  ],
  'Example customers': ['Nümunə müştərilər', 'Примеры клиентов'],
  'Customer ID': ['Müştəri ID', 'ID клиента'],
  'Place customer': ['Müştərini yerləşdir', 'Разместить клиента'],
  Clear: ['Təmizlə', 'Очистить'],
  'Individual customers cannot be explained: the training data behind the served model is not verified.':
    [
      'Ayrı-ayrı müştəriləri izah etmək mümkün deyil: təqdim olunan modelin təlim məlumatları təsdiqlənməyib.',
      'Отдельных клиентов объяснить нельзя: данные обучения обслуживаемой модели не проверены.',
    ],
  'Individual customers cannot be explained: the server has no verified training background.': [
    'Ayrı-ayrı müştəriləri izah etmək mümkün deyil: serverdə təsdiqlənmiş təlim fon dəsti yoxdur.',
    'Отдельных клиентов объяснить нельзя: у сервера нет проверенной фоновой выборки обучения.',
  ],
  'Loading the attributions of {=0}': ['{=0} atribusiyaları yüklənir', 'Загрузка атрибуций {=0}'],
  'No customer with ID {=0} is in the book.': [
    'Bazada {=0} ID-li müştəri yoxdur.',
    'В базе нет клиента с ID {=0}.',
  ],
  'This customer’s attributions could not be loaded.': [
    'Bu müştərinin atribusiyalarını yükləmək mümkün olmadı.',
    'Не удалось загрузить атрибуции этого клиента.',
  ],
  'Ask for the attributions again': ['Atribusiyaları yenidən sorğula', 'Запросить атрибуции снова'],
  'Not drawn on the figures: this explanation is of another artifact than the cached attributions.':
    [
      'Qrafiklərdə göstərilmir: bu izah keşlənmiş atribusiyalardan fərqli artefakta aiddir.',
      'Не показано на графиках: это объяснение относится к другому артефакту, чем кэшированные атрибуции.',
    ],
  'Not drawn on the figures: this explanation was measured from another base value than the cached attributions.':
    [
      'Qrafiklərdə göstərilmir: bu izah keşlənmiş atribusiyalardan fərqli baza dəyərindən ölçülüb.',
      'Не показано на графиках: это объяснение измерено от другого базового значения, чем кэшированные атрибуции.',
    ],
  'Not drawn on the figures: this explanation used a background of another size than the cached attributions.':
    [
      'Qrafiklərdə göstərilmir: bu izahda keşlənmiş atribusiyalardan fərqli ölçülü fon dəstindən istifadə olunub.',
      'Не показано на графиках: в этом объяснении использована фоновая выборка другого размера, чем у кэшированных атрибуций.',
    ],
  'Served probability': ['Təqdim olunan ehtimal', 'Выдаваемая вероятность'],
  'Raises the estimate most (pp)': [
    'Təxmini ən çox artıranlar (f.b.)',
    'Сильнее всего повышают оценку (п.п.)',
  ],
  'Lowers it most (pp)': ['Ən çox azaldanlar (f.b.)', 'Сильнее всего понижают (п.п.)'],
  none: ['yoxdur', 'нет'],
  'Ring: {=0}, explained on their own against the same {1} {2}. The dots are a cached sample of {3} {4}; the ring is not one of them, even for a customer in the sample.':
    [
      'Halqa: {=0}, eyni fon dəsti ({2}, {1} nəfər) ilə ayrıca izah olunub. Nöqtələr keşlənmiş nümunədir ({4}, {3} nəfər); halqa, müştəri nümunədə olsa belə, onlardan biri deyil.',
      'Кольцо: {=0}, объяснён отдельно относительно той же фоновой выборки ({2}, {1} чел.). Точки — кэшированная выборка ({4}, {3} чел.); кольцо не входит в неё, даже если клиент есть в выборке.',
    ],
  '{=0}: every contribution': ['{=0}: bütün töhfələr', '{=0}: все вклады'],
  Value: ['Dəyər', 'Значение'],
  'Contribution (pp)': ['Töhfə (f.b.)', 'Вклад (п.п.)'],
  'Contributions are shown to one decimal. Their unrounded values add up to the served probability, which the server checks to within 1e-9.':
    [
      'Töhfələr bir onluq rəqəmlə göstərilir. Onların yuvarlaqlaşdırılmamış dəyərlərinin cəmi təqdim olunan ehtimala bərabərdir; server bunu 1e-9 dəqiqliklə yoxlayır.',
      'Вклады показаны с одним знаком после запятой. Их неокруглённые значения в сумме дают выдаваемую вероятность; сервер проверяет это с точностью до 1e-9.',
    ],
  'See the full waterfall for {=0}': [
    '{=0} üçün tam şəlalə qrafikinə baxın',
    'Полный каскад для {=0}',
  ],

  // --- the two rankings ---------------------------------------------------------
  'Two rankings, both published': [
    'İki sıralama, hər ikisi dərc olunub',
    'Два рейтинга, оба опубликованы',
  ],
  'On its own: each attribute’s association with churn in the training outcomes, Cramér’s V for categories and |point-biserial r| for numbers, two measures in one ranking. In the model: the order of mean |contribution| on the cached validation sample. They answer different questions, so both are shown.':
    [
      'Təkbaşına: hər atributun təlim nəticələrində itki ilə əlaqəsi, kateqoriyalar üçün Cramér’s V, rəqəmlər üçün |point-biserial r|, bir sıralamada iki ölçü. Modelin içində: keşlənmiş validasiya nümunəsində orta |töhfə| sırası. Onlar fərqli suallara cavab verir, ona görə də hər ikisi göstərilir.',
      'Сам по себе: связь каждого признака с оттоком в исходах обучения — V Крамера для категорий и |точечно-бисериальный r| для чисел, две меры в одном рейтинге. Внутри модели: порядок среднего |вклада| на кэшированной валидационной выборке. Они отвечают на разные вопросы, поэтому показаны оба.',
    ],
  'The association ranking is not available, so only the model’s ranking is shown.': [
    'Əlaqə sıralaması mövcud deyil, ona görə də yalnız modelin sıralaması göstərilir.',
    'Рейтинг связи недоступен, поэтому показан только рейтинг модели.',
  ],
  'Rank on its own against rank in the model, for {0} attributes ranked both ways': [
    'Hər iki üsulla sıralanan {0} atribut üçün təkbaşına sıra və modeldə sıra',
    'Ранг самого по себе и ранг в модели для признаков, ранжированных обоими способами ({0})',
  ],
  'Ranks on their own and in the model': [
    'Təkbaşına və modeldə sıralar',
    'Ранги сами по себе и в модели',
  ],
  'On its own': ['Təkbaşına', 'Сам по себе'],
  'In the model': ['Modeldə', 'В модели'],
  'ON ITS OWN': ['TƏKBAŞINA', 'САМ ПО СЕБЕ'],
  'IN THE MODEL': ['MODELİN İÇİNDƏ', 'ВНУТРИ МОДЕЛИ'],
  'Select a name to highlight it here and on the Attributions tab.': [
    'Burada və Atribusiyalar sekmesində vurğulamaq üçün adı seçin.',
    'Выберите название, чтобы подсветить его здесь и на вкладке «Атрибуции».',
  ],

  // --- the server's feature labels (data/schema FEATURE_LABELS) -----------------
  'Online security add-on': ['Onlayn təhlükəsizlik əlavəsi', 'Допуслуга «Онлайн-защита»'],
  'Online backup add-on': ['Onlayn ehtiyat nüsxə əlavəsi', 'Допуслуга «Онлайн-резервирование»'],
  'Device protection add-on': ['Cihaz qorunması əlavəsi', 'Допуслуга «Защита устройств»'],
  'Tech support add-on': ['Texniki dəstək əlavəsi', 'Допуслуга «Техподдержка»'],
  'Has partner': ['Partnyoru var', 'Есть партнёр'],
  'Has dependents': ['Himayədəkiləri var', 'Есть иждивенцы'],
  Gender: ['Cins', 'Пол'],
};

/** The API's fixed caveat, by its exact text (``explainability/shap_explain.CAVEAT``). */
export const EXPLAIN_SERVER: Messages = {
  "These are model attributions, not causal effects. They describe how each feature moved this model's output relative to an average customer. They do not establish that changing a feature would change whether the customer stays.":
    [
      'Bunlar modelin atribusiyalarıdır, səbəb-nəticə təsirləri deyil. Onlar hər xüsusiyyətin orta müştəri ilə müqayisədə bu modelin nəticəsini necə dəyişdiyini təsvir edir. Onlar xüsusiyyəti dəyişməyin müştərinin qalıb-qalmamasını dəyişəcəyini sübut etmir.',
      'Это атрибуции модели, а не причинно-следственные эффекты. Они описывают, как каждый признак сдвинул результат этой модели относительно среднего клиента. Они не доказывают, что изменение признака изменит, останется ли клиент.',
    ],
  'These are model attributions, not causal effects.': [
    'Bunlar modelin atribusiyalarıdır, səbəb-nəticə təsirləri deyil.',
    'Это атрибуции модели, а не причинно-следственные эффекты.',
  ],
};

/** The page's ``t``: its own words first, then the features' names, then the shared ones. */
export const t = translator(EXPLAIN, LABELS, SHARED);
