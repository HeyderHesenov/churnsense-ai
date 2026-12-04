/**
 * The performance page's words in Azerbaijani and Russian, keyed by their
 * English source (``copy``, ``tabs``, ``performance`` and the components).
 * The design's catalog (scope Performance) gives the terms: hədd / порог for
 * a cut, işarələnən / отмеченные for flagged customers, ayrılan / ушедшие for
 * churners, dəqiqlik / точность, tamlıq / полнота, düzgünlük / доля верных
 * ответов, kalibrləmə / калибровка, kənar dəst / отложенная выборка. The
 * served model is xidmətdəki / рабочая (as on the simulator). Figures are
 * always placeholders; commands and metric codes (PR-AUC, ECE, F1) stay as
 * they are.
 */
import { SHARED } from '../../i18n/shared';
import { translator, type Messages } from '../../i18n/translate';
import { LABELS } from '../../lib/labelMessages';

export const PERFORMANCE: Messages = {
  // --- the page, its tabs and its states ------------------------------------------
  'How good is the ranking, and where is it blind?': [
    'Sıralama nə qədər yaxşıdır və harada kordur?',
    'Насколько хорошо ранжирование и где оно слепо?',
  ],
  'Loading the model’s evaluation': ['Modelin qiymətləndirməsi yüklənir', 'Загрузка оценки модели'],
  'The model’s evaluation could not be loaded, so nothing can be shown yet.': [
    'Modelin qiymətləndirməsini yükləmək mümkün olmadı, ona görə də hələ heç nə göstərilə bilməz.',
    'Не удалось загрузить оценку модели, поэтому пока показать нечего.',
  ],
  'The served model changed while this page loaded: its figures and its description no longer describe the same artifact.':
    [
      'Bu səhifə yüklənərkən xidmətdəki model dəyişdi: onun göstəriciləri və təsviri artıq eyni artefaktı təsvir etmir.',
      'Пока загружалась страница, рабочая модель изменилась: её показатели и описание больше не относятся к одному артефакту.',
    ],
  'Reload figures': ['Rəqəmləri yenidən yüklə', 'Перезагрузить показатели'],
  'Performance sections': ['Keyfiyyət bölmələri', 'Разделы качества модели'],
  Summary: ['Xülasə', 'Сводка'],
  'The headline figures': ['Əsas göstəricilər', 'Главные показатели'],
  'Headline test results': ['Əsas test nəticələri', 'Главные результаты теста'],
  'Model choice': ['Model seçimi', 'Выбор модели'],
  'Why this model': ['Niyə bu model', 'Почему эта модель'],
  'Why {0}': ['Niyə {0}', 'Почему {0}'],
  'Errors & trade-offs': ['Səhvlər və güzəştlər', 'Ошибки и компромиссы'],
  'What each cut-off costs': ['Hər hədd nəyə başa gəlir', 'Чего стоит каждый порог'],
  'Calibration & blind spots': ['Kalibrləmə və kor nöqtələr', 'Калибровка и слепые зоны'],
  'Can you trust a score': ['Bala etibar etmək olarmı', 'Можно ли доверять оценке'],
  'Chosen by cross-validation on {0} training customers; the cut, and whether to keep calibration, were decided on {1} validation customers.':
    [
      'Model {0} təlim müştərisi üzrə çarpaz validasiya ilə seçilib; hədd və kalibrləmənin saxlanılıb-saxlanılmaması {1} validasiya müştərisi üzrə qərara alınıb.',
      'Выбрана кросс-валидацией на {0} {0|обучающем клиенте|обучающих клиентах|обучающих клиентах}; порог и решение, сохранять ли калибровку, приняты на {1} {1|клиенте|клиентах|клиентах} валидации.',
    ],
  'Chosen by {0}-fold cross-validation on {1} training customers; the cut, and whether to keep calibration, were decided on {2} validation customers.':
    [
      'Model {1} təlim müştərisi üzrə {0} qatlı çarpaz validasiya ilə seçilib; hədd və kalibrləmənin saxlanılıb-saxlanılmaması {2} validasiya müştərisi üzrə qərara alınıb.',
      'Выбрана {0}-кратной кросс-валидацией на {1} {1|обучающем клиенте|обучающих клиентах|обучающих клиентах}; порог и решение, сохранять ли калибровку, приняты на {2} {2|клиенте|клиентах|клиентах} валидации.',
    ],
  "Test figures are the partition's one recorded release, counts and rates only, read on a re-used holdout.":
    [
      'Test göstəriciləri bu hissənin yeganə qeydə alınmış buraxılışıdır: yalnız saylar və dərəcələr, təkrar istifadə olunmuş kənar dəst üzrə oxunub.',
      'Тестовые показатели — единственный записанный выпуск этой выборки: только количества и доли, прочитанные на повторно использованной отложенной выборке.',
    ],
  'No test evaluation is shown for this model, so no figure here is a test result.': [
    'Bu model üçün test qiymətləndirməsi göstərilmir, ona görə də buradakı heç bir göstərici test nəticəsi deyil.',
    'Для этой модели оценка на тесте не показана, поэтому ни один показатель здесь не является результатом теста.',
  ],
  'A re-used holdout, not an untouched one.': [
    'Toxunulmamış deyil, təkrar istifadə olunmuş kənar dəst.',
    'Повторно использованная отложенная выборка, а не нетронутая.',
  ],
  'This page computes nothing from the test partition; test figures, when shown, are the record {=0} wrote for this artifact.':
    [
      'Bu səhifə test hissəsindən heç nə hesablamır; test göstəriciləri göstərildikdə, {=0} əmrinin bu artefakt üçün yazdığı qeyddir.',
      'Эта страница ничего не вычисляет по тестовой выборке; тестовые показатели, когда они показаны, — это запись, которую {=0} сделала для этого артефакта.',
    ],
  'artifact {=0}': ['artefakt {=0}', 'артефакт {=0}'],

  // --- where each figure comes from ----------------------------------------------
  'Where each figure comes from': [
    'Hər göstərici haradan gəlir',
    'Откуда берётся каждый показатель',
  ],
  'TRAIN · CV': ['TƏLİM · CV', 'ОБУЧЕНИЕ · CV'],
  VALIDATION: ['VALİDASİYA', 'ВАЛИДАЦИЯ'],
  TEST: ['TEST', 'ТЕСТ'],
  ARTIFACT: ['ARTEFAKT', 'АРТЕФАКТ'],
  '{0} customers': ['{0} müştəri', '{0} {0|клиент|клиента|клиентов}'],
  'Chose the model and tuned it, by cross-validation.': [
    'Çarpaz validasiya ilə modeli seçib və tənzimləyib.',
    'Выбор и настройка модели кросс-валидацией.',
  ],
  'Set the cut and decided whether to keep calibration, so its figures are somewhat optimistic, threshold figures most.':
    [
      'Həddi müəyyənləşdirib və kalibrləmənin saxlanılıb-saxlanılmamasını qərara alıb, ona görə də göstəriciləri bir qədər optimistdir, ən çox da hədd göstəriciləri.',
      'Задала порог и решила, сохранять ли калибровку, поэтому её показатели несколько оптимистичны, особенно показатели при пороге.',
    ],
  'A re-used holdout: a re-checked estimate, not an independent one.': [
    'Təkrar istifadə olunmuş kənar dəst: müstəqil deyil, təkrar yoxlanmış qiymət.',
    'Повторно использованная отложенная выборка: перепроверенная оценка, а не независимая.',
  ],
  'Recorded {=0}': ['Qeydə alınıb: {=0}', 'Записано {=0}'],
  'Not shown': ['Göstərilmir', 'Не показано'],
  unknown: ['naməlum', 'неизвестно'],
  'Data provenance not served.': [
    'Məlumatların mənşəyi təqdim edilmir.',
    'Происхождение данных не передаётся.',
  ],
  'The data and the split match the ones it was trained on.': [
    'Məlumatlar və bölgü modelin öyrədildiyi məlumat və bölgü ilə üst-üstə düşür.',
    'Данные и разбиение совпадают с теми, на которых модель обучалась.',
  ],
  'The data or the split differ from the ones it was trained on.': [
    'Məlumatlar və ya bölgü modelin öyrədildiyi məlumat və bölgüdən fərqlənir.',
    'Данные или разбиение отличаются от тех, на которых модель обучалась.',
  ],
  'Validation outcomes are withheld: {0}': [
    'Validasiya nəticələri gizlədilib: {0}',
    'Исходы валидации скрыты: {0}',
  ],
  'Validation figures are not available for the served model.': [
    'Xidmətdəki model üçün validasiya göstəriciləri mövcud deyil.',
    'Для рабочей модели показатели валидации недоступны.',
  ],

  // --- the summary: partitions and tiles -------------------------------------------
  'How well it performs': ['Nə qədər yaxşı işləyir', 'Насколько хорошо она работает'],
  'How churners are ranked and whether the probabilities hold up (validation), and what the recorded cut caught (test).':
    [
      'Ayrılanların necə sıralandığı və ehtimalların özünü doğruldub-doğrultmadığı (validasiya), həmçinin qeydə alınmış həddin nəyi tutduğu (test).',
      'Как ранжируются ушедшие и подтверждаются ли вероятности (валидация), а также что нашёл записанный порог (тест).',
    ],
  'How churners are ranked and whether the probabilities hold up (validation).': [
    'Ayrılanların necə sıralandığı və ehtimalların özünü doğruldub-doğrultmadığı (validasiya).',
    'Как ранжируются ушедшие и подтверждаются ли вероятности (валидация).',
  ],
  Partition: ['Hissə', 'Выборка'],
  Test: ['Test', 'Тест'],
  'Validation figures': ['Validasiya göstəriciləri', 'Показатели валидации'],
  'Test figures': ['Test göstəriciləri', 'Показатели теста'],
  'Test evaluation': ['Test qiymətləndirməsi', 'Оценка на тесте'],
  '{0} customers, measured live': [
    '{0} müştəri, canlı ölçülüb',
    '{0} {0|клиент|клиента|клиентов}, измерено вживую',
  ],
  'PR-AUC (average precision)': ['PR-AUC (orta dəqiqlik)', 'PR-AUC (средняя точность)'],
  'primary · precision averaged over recall levels': [
    'əsas · tamlıq səviyyələri üzrə ortalanmış dəqiqlik',
    'основная · точность, усреднённая по уровням полноты',
  ],
  'chance a churner is scored above a stayer': [
    'ayrılanın qalandan yüksək bal alma ehtimalı',
    'вероятность, что ушедший получит оценку выше оставшегося',
  ],
  'Brier score': ['Brier balı', 'Оценка Брайера'],
  Brier: ['Brier', 'Оценка Брайера'],
  'mean squared gap between probability and outcome; lower is better': [
    'ehtimal ilə nəticə arasındakı orta kvadratik fərq; aşağı olması yaxşıdır',
    'средний квадрат разницы между вероятностью и исходом; чем меньше, тем лучше',
  ],
  'gap between stated and observed rates across the bins; lower is better': [
    'intervallar üzrə göstərilən və müşahidə olunan dərəcələr arasındakı fərq; aşağı olması yaxşıdır',
    'разница между заявленными и наблюдаемыми долями по интервалам; чем меньше, тем лучше',
  ],
  'How well the model ranks real churners above everyone else, focused on the customers it flags. Random guessing scores about the churn rate; 1.0 is perfect.':
    [
      'Modelin real ayrılanları digərlərindən nə qədər yaxşı yuxarıda sıraladığı; diqqət işarələnən müştərilərdədir. Təsadüfi təxmin təxminən itki dərəcəsi qədər bal verir; 1,0 idealdır.',
      'Насколько хорошо модель ставит реально ушедших выше остальных, с акцентом на отмеченных клиентов. Случайное угадывание даёт примерно долю оттока; 1,0 — идеал.',
    ],
  'How far a predicted probability is from what actually happened, on average. Lower is closer.': [
    'Proqnozlaşdırılan ehtimalın orta hesabla real baş verəndən nə qədər uzaq olduğu. Nə qədər aşağıdırsa, bir o qədər yaxındır.',
    'Насколько в среднем предсказанная вероятность отличается от того, что произошло на самом деле. Чем меньше, тем ближе.',
  ],
  'Measured live on the validation customers, which set the cut and decided calibration, so these figures are somewhat optimistic. Ranking and probability figures do not depend on the cut. Churn is the positive class throughout.':
    [
      'Həddi müəyyənləşdirən və kalibrləməni qərara alan validasiya müştəriləri üzrə canlı ölçülüb, ona görə də bu göstəricilər bir qədər optimistdir. Sıralama və ehtimal göstəriciləri həddən asılı deyil. Hər yerdə müsbət sinif ayrılmadır.',
      'Измерено вживую на клиентах валидации, по которым задан порог и решён вопрос о калибровке, поэтому эти показатели несколько оптимистичны. Показатели ранжирования и вероятностей от порога не зависят. Положительный класс везде — отток.',
    ],
  'No test figures shown': ['Test göstəriciləri göstərilmir', 'Тестовые показатели не показаны'],
  'The validation figures are the only measured evidence here, and they are somewhat optimistic: validation set the cut.':
    [
      'Buradakı yeganə ölçülmüş sübut validasiya göstəriciləridir və onlar bir qədər optimistdir: həddi validasiya müəyyənləşdirib.',
      'Показатели валидации — единственное измеренное свидетельство здесь, и они несколько оптимистичны: порог задан на валидации.',
    ],
  '{0} customers, recorded {=1} at the cut {2}': [
    '{0} müştəri, {=1} tarixində {2} həddində qeydə alınıb',
    '{0} {0|клиент|клиента|клиентов}, записано {=1} при пороге {2}',
  ],
  Recall: ['Tamlıq', 'Полнота'],
  Precision: ['Dəqiqlik', 'Точность'],
  Accuracy: ['Düzgünlük', 'Доля верных ответов'],
  '{0} of {1} churners flagged': [
    '{1} ayrılandan {0} nəfər işarələnib',
    '{0} из {1} {1|ушедшего|ушедших|ушедших} отмечено',
  ],
  'of the flagged, {0} churned and {1} stayed': [
    'işarələnənlərdən {0} nəfər ayrılıb, {1} nəfər qalıb',
    'из отмеченных {0} {0|ушёл|ушли|ушли}, {1} {1|остался|остались|остались}',
  ],
  'balance of precision and recall': ['dəqiqlik və tamlığın balansı', 'баланс точности и полноты'],
  'share classified right': ['düzgün təsnif olunanların payı', 'доля верно классифицированных'],
  'The recorded test release at its one cut: the two-by-two table and the rates it gives. Accuracy is listed last: it counts every customer left alone who stayed as right.':
    [
      'Yeganə həddində qeydə alınmış test buraxılışı: iki-iki cədvəl və onun verdiyi dərəcələr. Düzgünlük sonuncu göstərilir: o, toxunulmayıb qalan hər müştərini düzgün sayır.',
      'Записанный выпуск теста при его единственном пороге: таблица два на два и доли, которые она даёт. Доля верных ответов указана последней: она считает верным каждого оставленного без предложения клиента, который остался.',
    ],
  "Test customers are listed with their flags and scores, so a figure about any group of them is read against known people. The test record holds the partition's own table only: no ranking score, segment, bin, calibration error or second cut is published for it.":
    [
      'Test müştəriləri işarələri və balları ilə siyahıda göstərilir, ona görə də onların istənilən qrupu haqqında göstərici tanınan insanlara qarşı oxunur. Test qeydi yalnız bu hissənin öz cədvəlini saxlayır: onun üçün nə sıralama balı, nə seqment, nə interval, nə kalibrləmə xətası, nə də ikinci hədd dərc edilir.',
      'Клиенты теста перечислены со своими отметками и оценками, поэтому показатель по любой их группе соотносится с известными людьми. Тестовая запись содержит только собственную таблицу выборки: для неё не публикуются ни оценка ранжирования, ни сегменты, ни интервалы, ни ошибка калибровки, ни второй порог.',
    ],

  // --- the test record, square by square and in plain words ------------------------
  caught: ['tutulub', 'найдены'],
  'flagged, churned': ['işarələnib, ayrılıb', 'отмечены, ушли'],
  missed: ['buraxılıb', 'пропущены'],
  'not flagged, churned': ['işarələnməyib, ayrılıb', 'не отмечены, ушли'],
  'offers to stayers': ['qalanlara təkliflər', 'предложения оставшимся'],
  'flagged, stayed': ['işarələnib, qalıb', 'отмечены, остались'],
  'left alone': ['toxunulmayıb', 'без предложения'],
  'not flagged, stayed': ['işarələnməyib, qalıb', 'не отмечены, остались'],
  'Every test customer, by outcome': [
    'Hər test müştərisi, nəticəyə görə',
    'Каждый клиент теста по исходу',
  ],
  'Each square is one of the {0} test customers, by what the cut {1} did.': [
    'Hər kvadrat {0} test müştərisindən biridir: {1} həddinin nə etdiyinə görə.',
    'Каждый квадрат — один из {0} {0|клиента|клиентов|клиентов} теста, по тому, что сделал порог {1}.',
  ],
  'Test customers at the cut {0}, one square each: {1} caught, {2} missed, {3} offers to stayers, {4} left alone.':
    [
      '{0} həddində test müştəriləri, hər biri bir kvadrat: {1} tutulub, {2} buraxılıb, qalanlara {3} təklif, {4} toxunulmayıb.',
      'Клиенты теста при пороге {0}, по квадрату на каждого: найдено — {1}, пропущено — {2}, предложений оставшимся — {3}, без предложения — {4}.',
    ],
  "The record's four cells do not add up to its customers, so no square-per-customer picture is drawn.":
    [
      'Qeydin dörd xanasının cəmi onun müştərilərinin sayına bərabər deyil, ona görə də hər müştəriyə bir kvadrat şəkli çəkilmir.',
      'Четыре ячейки записи не складываются в число её клиентов, поэтому картинка «один квадрат на клиента» не строится.',
    ],
  'In plain words': ['Sadə dillə', 'Простыми словами'],
  'Churners flagged': ['İşarələnən ayrılanlar', 'Отмеченные ушедшие'],
  'Who the flags reach': ['İşarələr kimə çatır', 'Кого достигают отметки'],
  'Churners missed': ['Buraxılan ayrılanlar', 'Пропущенные ушедшие'],
  'recall {0}': ['tamlıq {0}', 'полнота {0}'],
  'precision {0}': ['dəqiqlik {0}', 'точность {0}'],
  'Of the {0} test customers who churned, {1} were flagged.': [
    'Ayrılan {0} test müştərisindən {1} nəfər işarələnib.',
    'Из {0} {0|ушедшего клиента|ушедших клиентов|ушедших клиентов} теста {1} {1|был отмечен|были отмечены|были отмечены}.',
  ],
  'Among the customers flagged, {0} churned and {1} stayed.': [
    'İşarələnən müştərilərdən {0} nəfər ayrılıb, {1} nəfər qalıb.',
    'Среди отмеченных клиентов {0} {0|ушёл|ушли|ушли}, {1} {1|остался|остались|остались}.',
  ],
  '{0} test customers who churned scored below the cut {1} and were not flagged.': [
    'Ayrılan {0} test müştərisinin balı {1} həddindən aşağı olub və onlar işarələnməyib.',
    '{0} {0|ушедший клиент|ушедших клиента|ушедших клиентов} теста {0|получил|получили|получили} оценку ниже порога {1} и не {0|был отмечен|были отмечены|были отмечены}.',
  ],

  // --- errors and trade-offs ----------------------------------------------------------
  'Explore a cut': ['Həddi araşdırın', 'Исследуйте порог'],
  'What each validation cut flags, and its precision and recall. Customers at or above it are flagged.':
    [
      'Hər validasiya həddinin nəyi işarələdiyi, onun dəqiqliyi və tamlığı. Balı hədd və ya ondan yuxarı olan müştərilər işarələnir.',
      'Что отмечает каждый порог валидации, его точность и полнота. Отмечаются клиенты с оценкой на пороге или выше.',
    ],
  '{0} customers, the sweep’s cuts': [
    '{0} müştəri, hədd təhlilinin hədləri',
    '{0} {0|клиент|клиента|клиентов}, пороги перебора',
  ],
  'the sweep’s cuts': ['hədd təhlilinin hədləri', 'пороги перебора'],
  'The served cut is not one of the validation sweep’s cuts.': [
    'Xidmətdəki hədd validasiya üzrə hədd təhlilinin hədlərindən biri deyil.',
    'Рабочий порог не входит в пороги перебора на валидации.',
  ],
  'Explored cut': ['Araşdırılan hədd', 'Исследуемый порог'],
  'Customers at or above the cut are flagged.': [
    'Balı hədd və ya ondan yuxarı olan müştərilər işarələnir.',
    'Отмечаются клиенты с оценкой на пороге или выше.',
  ],
  'At {0}: {1} flagged · precision {2} · recall {3} · F1 {4}.': [
    '{0} həddində: {1} işarələnib · dəqiqlik {2} · tamlıq {3} · F1 {4}.',
    'При {0}: отмечено {1} · точность {2} · полнота {3} · F1 {4}.',
  ],
  'How the served cut {0} was set: “{1}”.': [
    'Xidmətdəki {0} həddi necə müəyyənləşdirilib: “{1}”.',
    'Как задан рабочий порог {0}: «{1}».',
  ],
  'One cut under one set of assumptions, not a universal optimum.': [
    'Bir fərziyyələr dəsti altında bir hədd, universal optimum deyil.',
    'Один порог при одном наборе допущений, а не универсальный оптимум.',
  ],
  '{0}.': ['{0}.', '{0}.'],
  'Try other assumptions in the simulator': [
    'Simulyatorda başqa fərziyyələri sınayın',
    'Попробуйте другие допущения в симуляторе',
  ],
  'Errors at the recorded cut': ['Qeydə alınmış həddə səhvlər', 'Ошибки при записанном пороге'],
  'Which mistakes the cut made on the test customers, and how many of each.': [
    'Həddin test müştəriləri üzrə hansı səhvlərə yol verdiyi və hər birindən neçə olduğu.',
    'Какие ошибки порог допустил на клиентах теста и сколько каждой.',
  ],
  '{0} customers, recorded': [
    '{0} müştəri, qeydə alınıb',
    '{0} {0|клиент|клиента|клиентов}, записано',
  ],
  'What the test record holds': ['Test qeydində nə var', 'Что содержит тестовая запись'],
  'The test release is recorded at one cut only: no other cut, curve or ranking score of it is published.':
    [
      'Test buraxılışı yalnız bir həddə qeydə alınıb: onun başqa həddi, əyrisi və ya sıralama balı dərc edilmir.',
      'Выпуск теста записан только при одном пороге: другие пороги, кривые или оценки ранжирования по нему не публикуются.',
    ],
  'Errors at {0}': ['{0} həddində səhvlər', 'Ошибки при {0}'],
  ', test record': [', test qeydi', ', тестовая запись'],
  'Predicted stay': ['Proqnoz: qalacaq', 'Прогноз: останется'],
  'Predicted churn': ['Proqnoz: ayrılacaq', 'Прогноз: уйдёт'],
  '{0} each if offered, assumed': [
    'təklif edilsə, hər biri {0} (fərziyyə)',
    'по {0} за предложение (допущение)',
  ],
  'At {0}: {1} churners caught, {2} missed; {3} offers to stayers.': [
    '{0} həddində: {1} ayrılan tutulub, {2} buraxılıb; qalanlara {3} təklif.',
    'При {0}: найдено ушедших — {1}, пропущено — {2}; предложений оставшимся — {3}.',
  ],

  // --- precision against recall ------------------------------------------------------
  'Precision against recall': ['Dəqiqlik tamlığa qarşı', 'Точность против полноты'],
  'What each extra churner flagged costs in precision, at every validation cut.': [
    'Hər validasiya həddində işarələnən hər əlavə ayrılan dəqiqlikdə nəyə başa gəlir.',
    'Чего стоит в точности каждый дополнительно отмеченный ушедший при каждом пороге валидации.',
  ],
  served: ['xidmətdəki', 'рабочий'],
  explored: ['araşdırılan', 'исследуемый'],
  'Validation precision and recall by cut': [
    'Hədlər üzrə validasiya dəqiqliyi və tamlığı',
    'Точность и полнота на валидации по порогам',
  ],
  Cut: ['Hədd', 'Порог'],
  Marked: ['Qeyd', 'Отметка'],
  'cut {0}': ['hədd {0}', 'порог {0}'],
  'P {0} · R {1} · F1 {2}': ['D {0} · T {1} · F1 {2}', 'Т {0} · П {1} · F1 {2}'],
  '{0} flagged': ['{0} işarələnib', 'отмечено: {0}'],
  'validation cuts that flag someone': [
    'kimisə işarələyən validasiya hədləri',
    'пороги валидации, которые кого-то отмечают',
  ],
  'served cut {0}': ['xidmətdəki hədd {0}', 'рабочий порог {0}'],
  'explored cut {0}': ['araşdırılan hədd {0}', 'исследуемый порог {0}'],
  'no skill: the churn rate, {0}': ['təsadüfi: itki dərəcəsi, {0}', 'случайно: доля оттока, {0}'],
  'equal-F1 contours': ['bərabər F1 konturları', 'контуры равного F1'],
  'Recall: share of churners flagged': [
    'Tamlıq: işarələnən ayrılanların payı',
    'Полнота: доля отмеченных среди ушедших',
  ],
  'Precision: flagged who churned': [
    'Dəqiqlik: işarələnənlərdən ayrılanlar',
    'Точность: доля ушедших среди отмеченных',
  ],
  'Validation precision against recall across cuts that flag someone': [
    'Kimisə işarələyən hədlər üzrə validasiya dəqiqliyi tamlığa qarşı',
    'Точность против полноты на валидации по порогам, которые кого-то отмечают',
  ],
  '; the served cut {0} has precision {1} and recall {2}': [
    '; xidmətdəki {0} həddində dəqiqlik {1}, tamlıq {2}',
    '; у рабочего порога {0} точность {1} и полнота {2}',
  ],
  '; the explored cut {0} has precision {1} and recall {2}': [
    '; araşdırılan {0} həddində dəqiqlik {1}, tamlıq {2}',
    '; у исследуемого порога {0} точность {1} и полнота {2}',
  ],
  'Hover to read a cut; a click loads it into the fader, the keyboard way to move the cut.': [
    'Həddi oxumaq üçün üzərinə gəlin; klik onu sürüşdürücüyə yükləyir — həddi klaviatura ilə dəyişmək yolu budur.',
    'Наведите, чтобы прочитать порог; щелчок загружает его в ползунок — так порог можно двигать с клавиатуры.',
  ],

  // --- calibration ------------------------------------------------------------------
  'Does a probability mean what it says?': [
    'Ehtimal dediyini ifadə edirmi?',
    'Значит ли вероятность то, что говорит?',
  ],
  'Observed churn against the mean stated probability, for validation customers.': [
    'Validasiya müştəriləri üçün müşahidə olunan itki orta göstərilən ehtimala qarşı.',
    'Наблюдаемый отток против средней заявленной вероятности для клиентов валидации.',
  ],
  'Observed churn against the mean stated probability, for validation customers in tenths of probability.':
    [
      'Validasiya müştəriləri üçün ehtimalın onda bir hissələri üzrə müşahidə olunan itki orta göstərilən ehtimala qarşı.',
      'Наблюдаемый отток против средней заявленной вероятности для клиентов валидации, по десятым долям вероятности.',
    ],
  'Observed churn against the mean stated probability, for validation customers between the cuts the sweep is published at.':
    [
      'Validasiya müştəriləri üçün hədd təhlilinin dərc olunduğu hədlər arasında müşahidə olunan itki orta göstərilən ehtimala qarşı.',
      'Наблюдаемый отток против средней заявленной вероятности для клиентов валидации, между порогами, при которых опубликован перебор.',
    ],
  'Observed churn against mean stated probability in {0} validation bins; {1} with too few customers {1|is|are} not drawn.':
    [
      '{0} validasiya intervalında müşahidə olunan itki orta göstərilən ehtimala qarşı; müştərisi çox az olan {1} interval çəkilməyib.',
      'Наблюдаемый отток против средней заявленной вероятности в {0} {0|интервале|интервалах|интервалах} валидации; {1} {1|интервал|интервала|интервалов} со слишком малым числом клиентов не {1|показан|показаны|показаны}.',
    ],
  'Observed churn against mean stated probability in {0} validation bins.': [
    '{0} validasiya intervalında müşahidə olunan itki orta göstərilən ehtimala qarşı.',
    'Наблюдаемый отток против средней заявленной вероятности в {0} {0|интервале|интервалах|интервалах} валидации.',
  ],
  'Observed churn by probability bin, validation': [
    'Ehtimal intervalına görə müşahidə olunan itki, validasiya',
    'Наблюдаемый отток по интервалам вероятности, валидация',
  ],
  Bin: ['İnterval', 'Интервал'],
  Customers: ['Müştərilər', 'Клиенты'],
  'Mean stated': ['Orta göstərilən', 'Средняя заявленная'],
  Observed: ['Müşahidə olunan', 'Наблюдаемая'],
  'validation bin: mean stated against observed, sized by its customers': [
    'validasiya intervalı: orta göstərilən müşahidə olunana qarşı, ölçüsü müştəri sayına görə',
    'интервал валидации: средняя заявленная против наблюдаемой, размер — по числу клиентов',
  ],
  'stated equals observed': [
    'göstərilən müşahidə olunana bərabərdir',
    'заявленная равна наблюдаемой',
  ],
  '{0}: {1} customers, stated {2}, observed {3}': [
    '{0}: {1} müştəri, göstərilən {2}, müşahidə olunan {3}',
    '{0}: {1} {1|клиент|клиента|клиентов}, заявлено {2}, наблюдается {3}',
  ],
  'Mean stated probability': ['Orta göstərilən ehtimal', 'Средняя заявленная вероятность'],
  'Observed churn rate': ['Müşahidə olunan itki dərəcəsi', 'Наблюдаемая доля оттока'],
  '{0} ({1} customers)': ['{0} ({1} müştəri)', '{0} ({1} {1|клиент|клиента|клиентов})'],
  'Not drawn: {0}, fewer than 20 customers each.': [
    'Çəkilməyib: {0}, hər birində 20-dən az müştəri.',
    'Не показаны: {0}, в каждом меньше 20 клиентов.',
  ],
  'Not drawn: {0}, fewer than 20 customers.': [
    'Çəkilməyib: {0}, 20-dən az müştəri.',
    'Не показан: {0}, меньше 20 клиентов.',
  ],
  'ECE weights every bin, including bins too small to plot; it is measured on the served, clamped probabilities.':
    [
      'ECE hər intervalı, o cümlədən çəkmək üçün çox kiçik olanları nəzərə alır; o, xidmətdəki, məhdudlaşdırılmış ehtimallar üzrə ölçülür.',
      'ECE учитывает каждый интервал, включая слишком малые для графика; она измеряется на выдаваемых, ограниченных вероятностях.',
    ],
  'At a cut of {0}': ['{0} həddində', 'При пороге {0}'],
  Uncalibrated: ['Kalibrləməsiz', 'Без калибровки'],
  Served: ['Xidmətdəki', 'Рабочая'],
  'Brier is the comparable figure; precision and recall at one cut move because calibration rescales the probabilities.':
    [
      'Müqayisə edilə bilən göstərici Brier balıdır; bir həddə dəqiqlik və tamlıq dəyişir, çünki kalibrləmə ehtimalların miqyasını dəyişir.',
      'Сопоставимый показатель — оценка Брайера; точность и полнота при одном пороге сдвигаются, потому что калибровка перемасштабирует вероятности.',
    ],
  Isotonic: ['İzotonik', 'Изотоническая'],
  Sigmoid: ['Siqmoid', 'Сигмоидная'],
  '{0} calibration was kept because validation ECE on raw probabilities fell from {1} to {2}.': [
    '{0} kalibrləmə saxlanılıb, çünki xam ehtimallar üzrə validasiya ECE göstəricisi {1} idi və {2} səviyyəsinə düşüb.',
    '{0} калибровка сохранена, потому что ECE на валидации по сырым вероятностям снизилась с {1} до {2}.',
  ],
  '{0} calibration was kept.': ['{0} kalibrləmə saxlanılıb.', '{0} калибровка сохранена.'],
  'Calibration was tried and not kept: validation ECE on raw probabilities was {0} calibrated against {1} without.':
    [
      'Kalibrləmə sınanıb, lakin saxlanılmayıb: xam ehtimallar üzrə validasiya ECE göstəricisi kalibrləmə ilə {0}, kalibrləməsiz {1} olub.',
      'Калибровку попробовали и не сохранили: ECE на валидации по сырым вероятностям составила {0} с калибровкой против {1} без неё.',
    ],
  'The served probabilities are not calibrated.': [
    'Xidmətdəki ehtimallar kalibrlənməyib.',
    'Выдаваемые вероятности не откалиброваны.',
  ],
  'Probabilities are clamped to [ε, 1 − ε], ε = {0}.': [
    'Ehtimallar [ε, 1 − ε] aralığı ilə məhdudlaşdırılır, ε = {0}.',
    'Вероятности ограничены отрезком [ε, 1 − ε], ε = {0}.',
  ],

  // --- segments ---------------------------------------------------------------------
  'Performance by segment at {0}': [
    '{0} həddində seqmentlərə görə keyfiyyət',
    'Качество по сегментам при {0}',
  ],
  'Does an aggregate recall hide a segment the model never flags? Validation customers at the cut {0}.':
    [
      'Ümumi tamlıq modelin heç vaxt işarələmədiyi seqmenti gizlədirmi? {0} həddində validasiya müştəriləri.',
      'Не скрывает ли общая полнота сегмент, который модель никогда не отмечает? Клиенты валидации при пороге {0}.',
    ],
  'Segment table': ['Seqment cədvəli', 'Таблица сегментов'],
  'Segments at {0}, validation': [
    '{0} həddində seqmentlər, validasiya',
    'Сегменты при {0}, валидация',
  ],
  Segment: ['Seqment', 'Сегмент'],
  Churners: ['Ayrılanlar', 'Ушедшие'],
  'Churn rate': ['İtki dərəcəsi', 'Доля оттока'],
  Flagged: ['İşarələnib', 'Отмечены'],
  'Precision (95% CI)': ['Dəqiqlik (95% EI)', 'Точность (95% ДИ)'],
  'Recall (95% CI)': ['Tamlıq (95% EI)', 'Полнота (95% ДИ)'],
  'ROC-AUC within': ['Daxili ROC-AUC', 'ROC-AUC внутри'],
  'NOT SCANNED': ['YOXLANMAYIB', 'НЕ ПРОВЕРЕНО'],
  'fewer than 20 customers': ['20-dən az müştəri', 'меньше 20 клиентов'],
  Gender: ['Cins', 'Пол'],
  'Not scanned: nobody in the segment is flagged although some churned. Not scanned is not the same as no risk. Precision is “—” where nothing is flagged: undefined, not zero.':
    [
      'Yoxlanmayıb: bəziləri ayrılsa da, seqmentdə heç kim işarələnməyib. Yoxlanmamaq risk olmaması demək deyil. Heç kim işarələnmədikdə dəqiqlik “—” olur: müəyyən deyil, sıfır deyil.',
      'Не проверено: в сегменте никто не отмечен, хотя некоторые ушли. «Не проверено» — не то же самое, что «нет риска». Точность — «—», где никто не отмечен: значение не определено, а не равно нулю.',
    ],
  'Gender is not a model input; it is shown because leaving a column out does not show the groups are treated alike. A descriptive check, not a fairness certification.':
    [
      'Cins modelin girişi deyil; o göstərilir, çünki sütunu kənarda qoymaq qrupların eyni cür qiymətləndirildiyini göstərmir. Bu, təsviri yoxlamadır, ədalətlilik sertifikatı deyil.',
      'Пол не является входом модели; он показан, потому что исключение столбца не показывает, что группы оцениваются одинаково. Это описательная проверка, а не сертификация справедливости.',
    ],

  // --- the one-standard-error rule -------------------------------------------------
  'Model selection: the one-standard-error rule': [
    'Model seçimi: bir standart xəta qaydası',
    'Выбор модели: правило одной стандартной ошибки',
  ],
  'The model comparison is not recorded in this artifact’s reports.': [
    'Modellərin müqayisəsi bu artefaktın hesabatlarında qeydə alınmayıb.',
    'Сравнение моделей не записано в отчётах этого артефакта.',
  ],
  'Which candidates sit within one standard error of the leader? {0}-fold cross-validated PR-AUC on training customers, ±1 standard error.':
    [
      'Hansı namizədlər liderdən bir standart xəta daxilindədir? Təlim müştəriləri üzrə {0} qatlı çarpaz validasiya PR-AUC, ±1 standart xəta.',
      'Какие кандидаты находятся в пределах одной стандартной ошибки от лидера? PR-AUC при {0}-кратной кросс-валидации на обучающих клиентах, ±1 стандартная ошибка.',
    ],
  leader: ['lider', 'лидер'],
  selected: ['seçilib', 'выбрана'],
  'Cross-validated PR-AUC with one standard error for {0} candidates; cutoff {1}; {2} selected.': [
    '{0} namizəd üçün bir standart xəta ilə çarpaz validasiya PR-AUC; kəsim həddi {1}; seçilən: {2}.',
    'PR-AUC кросс-валидации с одной стандартной ошибкой для {0} {0|кандидата|кандидатов|кандидатов}; порог отсечения {1}; выбрана модель «{2}».',
  ],
  'Cross-validated PR-AUC with one standard error for {0} candidates; cutoff {1}.': [
    '{0} namizəd üçün bir standart xəta ilə çarpaz validasiya PR-AUC; kəsim həddi {1}.',
    'PR-AUC кросс-валидации с одной стандартной ошибкой для {0} {0|кандидата|кандидатов|кандидатов}; порог отсечения {1}.',
  ],
  'Cross-validated PR-AUC of the candidates inside one standard error': [
    'Bir standart xəta daxilindəki namizədlərin çarpaz validasiya PR-AUC göstəricisi',
    'PR-AUC кросс-валидации кандидатов в пределах одной стандартной ошибки',
  ],
  Candidate: ['Namizəd', 'Кандидат'],
  'Standard error': ['Standart xəta', 'Стандартная ошибка'],
  'cutoff {0} = {1} − {2}': ['kəsim həddi {0} = {1} − {2}', 'порог отсечения {0} = {1} − {2}'],
  'cutoff {0}': ['kəsim həddi {0}', 'порог отсечения {0}'],
  'Candidate scores, uncalibrated': [
    'Namizədlərin balları, kalibrləməsiz',
    'Оценки кандидатов, без калибровки',
  ],
  // The catalog keeps these as English; the Russian abbreviates in Cyrillic.
  'CV std': ['CV std', 'CV ст. откл.'],
  'Val PR-AUC': ['Val PR-AUC', 'Вал. PR-AUC'],
  'Val ROC-AUC': ['Val ROC-AUC', 'Вал. ROC-AUC'],
  'The simplest model inside the cutoff is chosen.': [
    'Kəsim həddi daxilində ən sadə model seçilir.',
    'Выбирается самая простая модель в пределах порога отсечения.',
  ],
  '{0} leads and is the simplest model inside the cutoff.': [
    '«{0}» modeli liderdir və kəsim həddi daxilində ən sadə modeldir.',
    'Модель «{0}» — лидер и самая простая модель в пределах порога отсечения.',
  ],
  '{0} leads {1} by {2}, inside one standard error, so the simpler model is chosen.': [
    '«{0}» modeli «{1}» modelini {2} fərqlə qabaqlayır; bu, bir standart xəta daxilindədir, ona görə də daha sadə model seçilir.',
    'Модель «{0}» опережает модель «{1}» на {2}, в пределах одной стандартной ошибки, поэтому выбрана более простая модель.',
  ],
  'Candidates are scored uncalibrated: validation figures here describe the candidates as compared, not the served, calibrated model.':
    [
      'Namizədlər kalibrləməsiz qiymətləndirilir: buradakı validasiya göstəriciləri müqayisə edilən namizədləri təsvir edir, xidmətdəki kalibrlənmiş modeli yox.',
      'Кандидаты оцениваются без калибровки: показатели валидации здесь описывают кандидатов в сравнении, а не рабочую откалиброванную модель.',
    ],
};

/**
 * Sentences the API sends as fixed text: how the served cut was set
 * (``models/train.THRESHOLD_SOURCE``) and why no test evaluation is shown
 * (``api/dashboard``). Anything else the server writes is shown as sent.
 */
export const PERFORMANCE_SERVER: Messages = {
  "highest threshold whose simulated net benefit on the validation partition is within one retention offer's cost of the best, under the business assumptions recorded in business_assumptions":
    [
      'validasiya hissəsində simulyasiya edilmiş xalis faydası ən yaxşısından bir saxlama təklifinin dəyərindən çox fərqlənməyən ən yüksək hədd, business_assumptions daxilində qeydə alınmış biznes fərziyyələri altında',
      'наибольший порог, чья смоделированная чистая выгода на валидационной выборке отстаёт от лучшей не более чем на стоимость одного удерживающего предложения, при бизнес-допущениях, записанных в business_assumptions',
    ],
  'No test evaluation is recorded for this model.': [
    'Bu model üçün test qiymətləndirməsi qeydə alınmayıb.',
    'Для этой модели оценка на тесте не записана.',
  ],
  'The recorded test evaluation is withheld under the disclosure policy.': [
    'Qeydə alınmış test qiymətləndirməsi açıqlama siyasətinə əsasən gizlədilir.',
    'Записанная оценка на тесте скрыта согласно политике раскрытия.',
  ],
};

/** The page's ``t``: its own words first, then the label names, then the shared ones. */
export const t = translator(PERFORMANCE, LABELS, SHARED);
