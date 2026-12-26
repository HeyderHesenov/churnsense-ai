/**
 * What an experiment can say (V2.5, release 1) in Azerbaijani and Russian, as the accepted
 * design says it. What the page shares with the other workflow pages it says in their words
 * (``workflow/messages``).
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../../workflow/messages';

export const MEASURE: Messages = {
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
  'Write what it pays now, also when nothing has changed.': [
    'İndi nə qədər ödədiyini yazın, heç nə dəyişməyibsə də.',
    'Укажите, сколько он платит теперь, даже если ничего не изменилось.',
  ],
  'Write an amount above zero, with a point: 1250.50.': [
    'Sıfırdan böyük məbləğ yazın, nöqtə ilə: 1250.50.',
    'Введите сумму больше нуля, с точкой: 1250.50.',
  ],
  'Its MRR on {0} is recorded as zero.': [
    'MRR sıfır kimi yazılacaq, tarix: {0}.',
    'MRR на {0} будет записан как ноль.',
  ],
  'An outcome recorded here cannot be changed here later.': [
    'Burada qeyd olunan nəticəni sonra burada dəyişmək olmur.',
    'Записанный здесь исход потом нельзя изменить здесь.',
  ],
  'Save as retained': ['Qalıb kimi yadda saxla', 'Сохранить: остался'],
  'Save as churned': ['Ayrılıb kimi yadda saxla', 'Сохранить: ушёл'],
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
  // --- a recorded outcome that was corrected ---
  'First record: {0}, {1}': ['İlk qeyd: {0}, {1}', 'Первая запись: {0}, {1}'],
  'Correction: {0}': ['Düzəliş: {0}', 'Исправление: {0}'],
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
