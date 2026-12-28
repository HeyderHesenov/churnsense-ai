/**
 * The words of "Plan a call" (V2.5, release 1) in Azerbaijani and Russian, as the accepted
 * design says them: the form, the way to an account's open task, and why there is no call to
 * plan. The rest is the workflow's own dictionary.
 */
import { SHARED } from '../../../i18n/shared';
import { translator, type Messages } from '../../../i18n/translate';
import { V2_SHARED } from '../../messages';
import { WORKFLOW } from '../messages';

export const PLAN: Messages = {
  Plan: ['Planla', 'В план'],
  'Plan a call': ['Zəng planla', 'Запланировать звонок'],
  'Plan a call with {0}': ['Zəng planla: {0}', 'В план звонок: {0}'],
  'Call {0}': ['Zəng: {0}', 'Звонок: {0}'],
  '{0}, open the task: {1}': ['{0}, tapşırığı aç: {1}', '{0}, открыть задачу: {1}'],
  'Task: {0}': ['Tapşırıq: {0}', 'Задача: {0}'],
  'Due date': ['Son tarix', 'Срок'],
  Cancel: ['İmtina et', 'Отмена'],
  'The call is planned. It waits for a person to approve it.': [
    'Zəng planlandı. İnsanın təsdiqini gözləyir.',
    'Звонок запланирован. Он ждёт утверждения человеком.',
  ],
  'Loading what can be planned': [
    'Nəyin planlana biləcəyi yüklənir',
    'Загрузка того, что можно запланировать',
  ],
  'This account already has an open task.': [
    'Bu hesabın artıq açıq tapşırığı var.',
    'У этого аккаунта уже есть открытая задача.',
  ],
  // --- why there is nothing to plan ---
  'Nothing to plan from': ['Plan üçün əsas yoxdur', 'Планировать не с чего'],
  'Data too old': ['Məlumat köhnədir', 'Данные устарели'],
  'No rule fired, so there is nothing to plan from.': [
    'Heç bir qayda işə düşməyib, ona görə plan üçün əsas yoxdur.',
    'Ни одно правило не сработало, поэтому планировать не с чего.',
  ],
  'The rules do not assess this account, so there is nothing to plan from.': [
    'Qaydalar bu hesabı qiymətləndirmir, ona görə plan üçün əsas yoxdur.',
    'Правила не оценивают этот аккаунт, поэтому планировать не с чего.',
  ],
  'The data is more than {0} {0|day|days} old, so no new task starts from it.': [
    'Məlumat {0} gündən köhnədir, ona görə ondan yeni tapşırıq başlamır.',
    'Данным больше {0} {0|дня|дней|дней}, поэтому новая задача по ним не начинается.',
  ],
  // --- all the tasks of one account ---
  'All tasks of this account ({0})': [
    'Bu hesabın bütün tapşırıqları ({0})',
    'Все задачи этого аккаунта ({0})',
  ],
  'This account has no tasks yet.': [
    'Bu hesabın hələ tapşırığı yoxdur.',
    'У этого аккаунта пока нет задач.',
  ],
  'The tasks could not be loaded.': [
    'Tapşırıqları yükləmək mümkün olmadı.',
    'Не удалось загрузить задачи.',
  ],
  'The newest {0} of {1} tasks are shown.': [
    '{1} tapşırıqdan ən yeni {0} tapşırıq göstərilir.',
    'Показаны самые новые задачи: {0} из {1}.',
  ],
};

export const t = /* @__PURE__ */ translator(PLAN, WORKFLOW, V2_SHARED, SHARED);
