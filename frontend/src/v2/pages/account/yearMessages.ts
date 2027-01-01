/** The words of an account's last 52 weeks (V2.5, release 2) in Azerbaijani and Russian. */
import { translator, type Messages } from '../../../i18n/translate';
import { ACCOUNT, DICTIONARIES } from './messages';

export const YEAR: Messages = {
  'The last {0} weeks': ['Son {0} həftə', 'Последние {0} {0|неделя|недели|недель}'],
  'Use, support, payments and what the rules said, on one time axis.': [
    'İstifadə, dəstək, ödənişlər və qaydaların dediyi bir zaman oxunda.',
    'Использование, поддержка, платежи и то, что говорили правила, на одной оси времени.',
  ],
  'Loading the last {0} weeks': [
    'Son {0} həftə yüklənir',
    'Загрузка: последние {0} {0|неделя|недели|недель}',
  ],
  'The last {0} weeks could not be loaded. Nothing was changed.': [
    'Son {0} həftəni yükləmək mümkün olmadı. Heç nə dəyişməyib.',
    'Не удалось загрузить последние {0} {0|неделю|недели|недель}. Ничего не изменилось.',
  ],
  'Success call': ['Müştəri uğuru zəngi', 'Звонок команды сопровождения'],
  'Price notice': ['Qiymət bildirişi', 'Уведомление о цене'],
  'Price increase notice': ['Qiymət artımı bildirişi', 'Уведомление о повышении цены'],
  'Contact changed': ['Əlaqə saxlanılan şəxs dəyişib', 'Сменился контакт'],
  'Primary contact changed': ['Əsas əlaqə şəxsi dəyişib', 'Сменилось основное контактное лицо'],
  'Not a customer': ['Müştəri deyil', 'Не клиент'],
  'Not a customer yet': ['Hələ müştəri deyil', 'Ещё не клиент'],
  'Not a customer in these {0} weeks.': [
    'Bu {0} həftədə müştəri olmayıb.',
    'В эти {0} {0|неделю|недели|недель} не был клиентом.',
  ],
  Trial: ['Sınaq', 'Пробный период'],
  'Move along the weeks to read one, or use the arrow keys.': [
    'Həftəni oxumaq üçün zolaqlar üzərində hərəkət edin və ya ox düymələrindən istifadə edin.',
    'Ведите по неделям, чтобы прочитать одну из них, или используйте клавиши со стрелками.',
  ],
  'Read the timeline by week': [
    'Zaman xəttini həftə-həftə oxu',
    'Читать временную шкалу по неделям',
  ],
  'Today, {0}': ['Bu gün, {0}', 'Сегодня, {0}'],
  'Renewal, {0}': ['Yenilənmə, {0}', 'Продление, {0}'],
  'Renewal, {0} →': ['Yenilənmə, {0} →', 'Продление, {0} →'],
  'Left, {0}': ['Gedib, {0}', 'Ушёл, {0}'],
  'Weekly active users': ['Həftəlik aktiv istifadəçilər', 'Активные пользователи за неделю'],
  'dashed line: seats bought': ['qırıq xətt: alınmış yerlər', 'пунктир: купленные места'],
  'Holiday weeks': ['Bayram həftələri', 'Праздничные недели'],
  '{0} {0|seat|seats}': ['{0} yer', '{0} {0|место|места|мест}'],
  'Calls and notices': ['Zənglər və bildirişlər', 'Звонки и уведомления'],
  'Slow support tickets': ['Ləng dəstək müraciətləri', 'Долгие обращения в поддержку'],
  'Slow support ticket': ['Ləng dəstək müraciəti', 'Долгое обращение в поддержку'],
  '{0}, open or over {1} hours': [
    '{0}, açıq və ya {1} saatdan çox',
    '{0}, открыты или дольше {1} {1|часа|часов|часов}',
  ],
  'Late or open invoices': [
    'Gecikmiş və ya açıq hesab-fakturalar',
    'Просроченные или открытые счета',
  ],
  'Late or open invoice': ['Gecikmiş və ya açıq hesab-faktura', 'Просроченный или открытый счёт'],
  'every {0} weeks': ['hər {0} həftədən bir', 'раз в {0} {0|неделю|недели|недель}'],
  'None in these weeks': ['Bu həftələrdə olmayıb', 'За эти недели не было'],
  'A break in the line means no usage data arrived that week. It is unknown, not zero.': [
    'Xəttin qırılması o deməkdir ki, həmin həftə istifadə məlumatı gəlməyib. Bu, sıfır yox, naməlum deməkdir.',
    'Разрыв линии означает, что данных об использовании за эту неделю не было. Это «неизвестно», а не ноль.',
  ],
  'In most accounts use falls in the holiday weeks ({0} – {1}) and in August ({2} – {3}), so a signal right after them may come from the season.':
    [
      'Hesabların çoxunda istifadə bayram həftələrində ({0} – {1}) və avqustda ({2} – {3}) azalır, ona görə onlardan dərhal sonrakı siqnal mövsümdən də ola bilər.',
      'У большинства аккаунтов использование падает в праздничные недели ({0} – {1}) и в августе ({2} – {3}), поэтому сигнал сразу после них может быть сезонным.',
    ],
  'No usage data received in these {0} weeks. This is unknown, not zero.': [
    'Bu {0} həftədə istifadə məlumatı alınmayıb. Bu, sıfır yox, naməlum deməkdir.',
    'За эти {0} {0|неделю|недели|недель} данных об использовании не поступало. Это «неизвестно», а не ноль.',
  ],
  'Weekly active users: between {0} and {1}, and {2} in the last week with data.': [
    'Həftəlik aktiv istifadəçilər: ən azı {0}, ən çoxu {1}, məlumat olan son həftədə {2}.',
    'Активные пользователи за неделю: от {0} до {1}, в последнюю неделю с данными — {2}.',
  ],
  '{0} {0|week|weeks} without usage data: unknown, not zero.': [
    'İstifadə məlumatı olmayan həftələr: {0}. Bu, sıfır yox, naməlum deməkdir.',
    'Недель без данных об использовании: {0}. Это «неизвестно», а не ноль.',
  ],
  '{0} {0|week|weeks} not as a customer.': [
    'Müştəri olmadığı həftələr: {0}.',
    'Недель, когда аккаунт не был клиентом: {0}.',
  ],
  'open for {0} {0|hour|hours}': ['{0} saatdır açıqdır', 'открыто уже {0} {0|час|часа|часов}'],
  'solved after {0} {0|hour|hours}': ['{0} saata həll olunub', 'решено за {0} {0|час|часа|часов}'],
  '{0} unpaid, {1} {1|day|days} late': [
    '{0} ödənilməyib, {1} gün gecikir',
    '{0} не оплачено, просрочка {1} {1|день|дня|дней}',
  ],
  '{0} paid {1} {1|day|days} late': [
    '{0}, {1} gün gec ödənilib',
    '{0} оплачено с опозданием на {1} {1|день|дня|дней}',
  ],
  'The trial ended': ['Sınaq bitib', 'Пробный период закончился'],
  'The account left': ['Hesab gedib', 'Аккаунт ушёл'],
  'no usage data arrived: unknown, not zero': [
    'istifadə məlumatı gəlməyib: sıfır yox, naməlum',
    'данных об использовании нет: «неизвестно», а не ноль',
  ],
  '{0} active {0|user|users}': [
    '{0} aktiv istifadəçi',
    '{0} {0|активный пользователь|активных пользователя|активных пользователей}',
  ],
  '{0} {0|session|sessions}': ['{0} sessiya', '{0} {0|сессия|сессии|сессий}'],
  '{0} key {0|action|actions}': [
    '{0} əsas əməliyyat',
    '{0} {0|ключевое действие|ключевых действия|ключевых действий}',
  ],
  '{0} slow support {0|ticket|tickets}, up to {1} {1|hour|hours}': [
    '{0} ləng dəstək müraciəti, ən çoxu {1} saat',
    '{0} {0|долгое обращение|долгих обращения|долгих обращений} в поддержку, до {1} {1|часа|часов|часов}',
  ],
  'Week of {0}': ['{0} ilə başlayan həftə', 'Неделя с {0}'],
};

export const t = /* @__PURE__ */ translator(YEAR, ACCOUNT, ...DICTIONARIES);
