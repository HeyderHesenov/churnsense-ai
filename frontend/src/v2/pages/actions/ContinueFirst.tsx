/**
 * What to continue first (V2.5, release 1): the calls that are overdue, and those whose agreed
 * or chosen day comes this week, above the list and all of them. The API says which these are;
 * each row tells what happened last time.
 */
import { Link } from '../../../app/router';
import { ErrorState } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { shortDate } from '../../format';
import { nameOf } from '../../names';
import type { UseQueryResult } from '@tanstack/react-query';
import type { TaskPage, TaskRow } from '../../workflow/api';
import { RESULT, SAID } from '../../workflow/copy';
import { t } from '../../workflow/messages';
import { WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import f from '../../workflow/Workflow.module.css';
import { callDay } from './list';

export function ContinueFirst({
  tasks,
  people,
  today,
}: {
  tasks: UseQueryResult<TaskPage>;
  people: ReadonlyMap<string, string>;
  today: string;
}) {
  if (tasks.isError) {
    return (
      <Card titleId="continue-title">
        <CardHeader id="continue-title" title={t('Continue these first')} focusable />
        <ErrorState inline onRetry={() => void tasks.refetch()} focusTo="continue-title">
          <WorkflowRefusal error={tasks.error} />
        </ErrorState>
      </Card>
    );
  }
  if (!tasks.data || tasks.data.total === 0) return null;
  return (
    <Card titleId="continue-title" variant="flush">
      <div className={f.flushHeader}>
        <CardHeader
          id="continue-title"
          title={t('Continue these first')}
          aside={<span className={f.aside}>{howMany(tasks.data)}</span>}
        />
      </div>
      <ul aria-labelledby="continue-title" className={f.continue}>
        {tasks.data.rows.map((task) => (
          <li key={task.task_id}>
            <Link to={taskAddress(task.task_id)}>
              <strong translate="no">{nameOf(task.account_name ?? task.account_id)}</strong>
              <small>
                {task.assignee_id ? (people.get(task.assignee_id) ?? '—') : t('Nobody yet')}
              </small>
            </Link>
            <span>{lastTime(task)}</span>
            <strong>{when(task, today)}</strong>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** An account may wait with two tasks: it is counted once. Of a longer list only the tasks. */
function howMany({ rows, total }: TaskPage): string {
  if (rows.length < total) return t('{0} {0|task|tasks}', total);
  return t('{0} {0|account|accounts}', new Set(rows.map((task) => task.account_id)).size);
}

function lastTime({ last_contact: last }: TaskRow): string {
  if (!last) return t('Not called yet');
  const how = [t(RESULT[last.result]), last.said && t(SAID[last.said])].filter(Boolean);
  return `${how.join(' · ')}, ${shortDate(last.on)}`;
}

function when(task: TaskRow, today: string): string {
  const day = callDay(task);
  if (!day) return '—';
  if (day === today) return t('Today');
  return day < today ? t('{0}, overdue', shortDate(day)) : shortDate(day);
}
