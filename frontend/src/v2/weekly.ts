/**
 * The words of the generated history (V2.5, release 2): use counted as the average week of four
 * weeks, accounts whose trial ended, accounts that pay monthly. The API says with each answer
 * which data it has; these are the sentences and names that only this data brings, in
 * Azerbaijani and Russian. ``messages`` takes them in with release 2 open; a build of any other
 * holds none of them.
 */
import type { Messages } from '../i18n/translate';

/** Said wherever a crowd from that week is: it is not something customers did. */
export const FIRST_WEEK =
  'That week is where the generated history begins: the generator starts many accounts in it at once. The crowd is how this demo data begins, not something customers did.';

/** What a page says itself. */
export const WEEKLY: Messages = {
  Cohorts: ['Kohortlar', 'Когорты'],
  'How long customers stay': ['Müştərilər nə qədər qalır', 'Как долго остаются клиенты'],
  [FIRST_WEEK]: [
    'Həmin həftə yaradılmış tarixçənin başladığı həftədir: generator orada birdən çoxlu hesab başladır. Bu kütlə müştərilərin davranışı deyil, demo məlumatlarının başlanğıcıdır.',
    'С этой недели начинается сгенерированная история: генератор запускает в ней сразу много аккаунтов. Это скопление — начало демо-данных, а не поведение клиентов.',
  ],
  'Renewals of the first week': ['İlk həftənin yenilənmələri', 'Продления первой недели'],
  'Of the {0} {0|account|accounts} that {0|renews|renew} within {1} days, {2} joined in one week, {3} to {4}.':
    [
      '{1} gün ərzində yenilənən {0} hesabdan {2} hesab bir həftədə, {3} – {4} arasında qoşulub.',
      'Из {0} {0|аккаунта|аккаунтов|аккаунтов} с продлением в ближайшие {1} дней {2} {2|пришёл|пришли|пришли} за одну неделю ({3} – {4}).',
    ],
  'See the history in Cohorts': ['Tarixçəyə Kohortlarda bax', 'Посмотреть историю в «Когортах»'],
  'Trial ended': ['Sınaq dövrü bitib', 'Пробный период закончился'],
  'The trial ended without a subscription, so the rules do not assess the account.': [
    'Sınaq dövrü abunəsiz bitib, ona görə qaydalar hesabı qiymətləndirmir.',
    'Пробный период закончился без подписки, поэтому правила аккаунт не оценивают.',
  ],
  'Pays monthly': ['Aylıq ödəyir', 'Платит помесячно'],
  'no renewal date': ['yenilənmə tarixi yoxdur', 'даты продления нет'],
  'Sessions a week': ['Həftədə sessiyalar', 'Сессии в неделю'],
  'Key actions a week': ['Həftədə əsas əməliyyatlar', 'Ключевые действия в неделю'],
  'Active users a week': ['Həftədə aktiv istifadəçilər', 'Активные пользователи в неделю'],
  '4 weeks before': ['Əvvəlki 4 həftə', '4 недели до этого'],
  'Last 4 weeks': ['Son 4 həftə', 'Последние 4 недели'],
  'Now, against 4 weeks before. Use is the average week of 4 weeks.': [
    'İndi və 4 həftə əvvəl. İstifadə 4 həftənin orta həftəsidir.',
    'Сейчас и 4 недели назад. Использование — средняя неделя за 4 недели.',
  ],
  'Average weekly sessions fell from {0} to {1} ({2} lower) against the 4 weeks to {3}.': [
    'Orta həftəlik sessiyalar: əvvəl {0}, indi {1} ({2} az). Müqayisə {3} tarixində bitən 4 həftə ilə aparılıb.',
    'Среднее число сессий в неделю снизилось с {0} до {1} (на {2} меньше) по сравнению с 4 неделями до {3}.',
  ],
  'Average weekly key product actions fell from {0} to {1} ({2} lower) against the 4 weeks to {3}.':
    [
      'Orta həftəlik əsas məhsul əməliyyatları: əvvəl {0}, indi {1} ({2} az). Müqayisə {3} tarixində bitən 4 həftə ilə aparılıb.',
      'Среднее число ключевых действий в неделю снизилось с {0} до {1} (на {2} меньше) по сравнению с 4 неделями до {3}.',
    ],
  '{0} active users in an average week for {1} {1|purchased seat|purchased seats}: {2} coverage.': [
    'Orta həftədə {0} aktiv istifadəçi, alınmış yer: {1}. Yerlərin {2} hissəsi istifadə olunur.',
    'В среднюю неделю активных пользователей: {0}, купленных мест: {1}. Используется {2} мест.',
  ],
  'No review indicated by these rules: the trial ended without a subscription.': [
    'Bu qaydalara görə yoxlama tələb olunmur: sınaq dövrü abunəsiz bitib.',
    'По этим правилам проверка не требуется: пробный период закончился без подписки.',
  ],
  'Not assessed: {0} ({1} canceled, {2} whose trial ended, {3} on trial).': [
    'Qiymətləndirilmir: {0} ({1} ləğv edilib, {2} sınaq dövrü bitib, {3} sınaq dövründədir).',
    'Не оцениваются: {0} (отменили {1}, пробный период закончился у {2}, на пробном периоде {3}).',
  ],
  'One dot is about {0} {0|account|accounts}': [
    'Bir nöqtə təxminən {0} hesabdır',
    'Одна точка — примерно {0} {0|аккаунт|аккаунта|аккаунтов}',
  ],
  'The demo accounts live on a synthetic timeline, so this workspace keeps its own date. It starts on the date of the newest account snapshot and moves only forward, only when you move it: never with real time or a reload.':
    [
      'Demo hesablar sintetik zaman xəttində yaşayır, ona görə bu iş sahəsi öz tarixini saxlayır. O, ən yeni hesab vəziyyətinin tarixindən başlayır və yalnız irəli, yalnız siz irəli çəkdikdə hərəkət edir: heç vaxt real vaxtla və ya səhifəni yeniləməklə yox.',
      'Демо-аккаунты живут на синтетической шкале времени, поэтому эта рабочая область ведёт собственную дату. Она начинается с даты самого нового среза аккаунтов и движется только вперёд и только когда её сдвигаете вы: никогда вместе с реальным временем или при перезагрузке.',
    ],
};

/** The fixed sentences the API writes of this data (``churnsense/saas_site``), word for word. */
export const WEEKLY_SERVER: Messages = {
  'Average weekly sessions over 4 weeks against the 4 weeks before (a snapshot 28 days earlier): attention at a fall of 30% or more; watch from 15% to under 30%.':
    [
      'Son 4 həftənin orta həftəlik sessiyaları əvvəlki 4 həftə ilə müqayisə edilir (28 gün əvvəlki vəziyyət): 30% və daha çox azalma diqqət, 15%-dən 30%-ə qədər azalma nəzarət deməkdir.',
      'Среднее число сессий в неделю за 4 недели сравнивается с предыдущими 4 неделями (срез 28 дней назад): внимание при снижении на 30% и более; наблюдение — от 15% до менее 30%.',
    ],
  'Average weekly key product actions over 4 weeks against the 4 weeks before (a snapshot 28 days earlier): attention at a fall of 30% or more; watch from 15% to under 30%.':
    [
      'Son 4 həftənin orta həftəlik əsas məhsul əməliyyatları əvvəlki 4 həftə ilə müqayisə edilir (28 gün əvvəlki vəziyyət): 30% və daha çox azalma diqqət, 15%-dən 30%-ə qədər azalma nəzarət deməkdir.',
      'Среднее число ключевых действий в продукте в неделю за 4 недели сравнивается с предыдущими 4 неделями (срез 28 дней назад): внимание при снижении на 30% и более; наблюдение — от 15% до менее 30%.',
    ],
  'Average weekly active users as a share of purchased seats: attention below 10%; watch from 10% to below 25%.':
    [
      'Orta həftəlik aktiv istifadəçilərin alınmış yerlərdəki payı: 10%-dən azdırsa, diqqət; 10%-dən 25%-ə qədərdirsə, nəzarət.',
      'Доля активных пользователей средней недели от купленных мест: внимание ниже 10%; наблюдение — от 10% до менее 25%.',
    ],
  'Trial ended: the account never had a paid subscription, so these retention rules do not apply.':
    [
      'Sınaq dövrü bitib: hesabın heç vaxt ödənişli abunəsi olmayıb, ona görə də bu saxlama qaydaları tətbiq olunmur.',
      'Пробный период закончился: у аккаунта никогда не было платной подписки, поэтому эти правила удержания не применяются.',
    ],
  'The account pays monthly, so it has no renewal date.': [
    'Hesab aylıq ödəyir, ona görə yenilənmə tarixi yoxdur.',
    'Аккаунт платит помесячно, поэтому даты продления нет.',
  ],
  'No week of usage is known for the last 4 weeks.': [
    'Son 4 həftənin heç biri üçün istifadə məlumatı yoxdur.',
    'Ни за одну из последних 4 недель данных об использовании нет.',
  ],
  'No snapshot 28 days before this one, so there are no earlier 4 weeks to compare.': [
    'Bundan 28 gün əvvəlki vəziyyət yoxdur, ona görə müqayisə üçün əvvəlki 4 həftə də yoxdur.',
    'Среза за 28 дней до этого нет, поэтому сравнивать с предыдущими 4 неделями не с чем.',
  ],
  'The 4 weeks before had no sessions, so a decline cannot be measured.': [
    'Əvvəlki 4 həftədə sessiya olmayıb, ona görə azalmanı ölçmək mümkün deyil.',
    'В предыдущие 4 недели не было сессий, поэтому снижение измерить нельзя.',
  ],
  'The 4 weeks before had no key product actions, so a decline cannot be measured.': [
    'Əvvəlki 4 həftədə əsas məhsul əməliyyatı olmayıb, ona görə azalmanı ölçmək mümkün deyil.',
    'В предыдущие 4 недели не было ключевых действий в продукте, поэтому снижение измерить нельзя.',
  ],
  'Weekly sessions are not known for both periods, so no trend.': [
    'Həftəlik sessiyalar hər iki dövr üçün məlum deyil, ona görə trend yoxdur.',
    'Сессии по неделям известны не для обоих периодов, поэтому тренда нет.',
  ],
  'Weekly key product actions are not known for both periods, so no trend.': [
    'Həftəlik əsas məhsul əməliyyatları hər iki dövr üçün məlum deyil, ona görə trend yoxdur.',
    'Ключевые действия по неделям известны не для обоих периодов, поэтому тренда нет.',
  ],
  'Accounts on a trial, accounts whose trial ended without a subscription and canceled accounts are not assessed: the rules apply to accounts with an active paid subscription, so these are not accounts without risk.':
    [
      'Sınaq dövründə olan, sınaq dövrü abunəsiz bitən və ləğv edilmiş hesablar qiymətləndirilmir: qaydalar aktiv ödənişli abunəsi olan hesablara tətbiq olunur, ona görə də bunlar riski olmayan hesablar deyil.',
      'Аккаунты на пробном периоде, аккаунты, у которых он закончился без подписки, и отменённые аккаунты не оцениваются: правила применяются к аккаунтам с активной платной подпиской, поэтому это не аккаунты без риска.',
    ],
  'Usage is the average week of the four weeks before a snapshot. Snapshots are 28 days apart.': [
    'İstifadə vəziyyət tarixindən əvvəlki dörd həftənin orta həftəsidir. Vəziyyətlər arasında 28 gün var.',
    'Использование — это средняя неделя из четырёх недель до среза. Срезы идут с интервалом 28 дней.',
  ],
  "Nothing is worked out for a request: the generated history is assessed once, when the site's data file is built. Accounts uploaded to the Data Hub preview are not kept and do not appear here.":
    [
      'Sorğu zamanı heç nə hesablanmır: yaradılmış tarixçə bir dəfə, saytın məlumat faylı qurulanda qiymətləndirilir. Məlumat mərkəzinin önizləməsinə yüklənən hesablar saxlanmır və burada görünmür.',
      'При запросе ничего не вычисляется: сгенерированная история оценивается один раз, когда собирается файл данных сайта. Аккаунты, загруженные в предпросмотр центра данных, не сохраняются и здесь не появляются.',
    ],
};

/** The rules' own name here, in a sentence ``V2_SERVER`` holds (``V2_SERVER_ARGS``). */
export const WEEKLY_SERVER_ARGS = {
  'Assessed by transparent rules ({=0}), not by a model: there is no probability. The thresholds are initial operational heuristics, not validated against real churn outcomes, and a signal identifies no cause of churn.':
    ['workbench_rules.v1-weekly'],
} as const;
