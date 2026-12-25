/** The retention tasks as a table: one row a task, its account the link that opens it. */
import { releaseOpen } from '../../../app/releases';
import { Link, useLocation, withParams } from '../../../app/router';
import { shortDate } from '../../format';
import styles from '../../V2.module.css';
import type { Task } from '../../workflow/api';
import { t } from '../../workflow/messages';
import { daysBetween, ServerSentence, StatusBadge } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import f from '../../workflow/Workflow.module.css';
import { isOpen } from './list';

export function TaskTable({
  caption,
  tasks,
  people,
  selected,
  today,
}: {
  caption: string;
  tasks: readonly Task[];
  people: Map<string, string>;
  selected: string;
  /** The workspace's date: with it an open task past its due date says how many days. */
  today?: string;
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={`${styles.table} ${f.rowCards}`}>
        <caption className="sr">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Account')}</th>
            <th scope="col">{t('Playbook')}</th>
            <th scope="col">{t('Status')}</th>
            <th scope="col">{t('Assignee')}</th>
            <th scope="col">{t('Due')}</th>
            <th scope="col">{t('Proposed')}</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <Row
              key={task.task_id}
              task={task}
              people={people}
              selected={task.task_id === selected}
              today={today}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({
  task,
  people,
  selected,
  today,
}: {
  task: Task;
  people: Map<string, string>;
  selected: boolean;
  today: string | undefined;
}) {
  // Opening a task keeps the list as the reader filtered and paged it: Back returns to it
  // from the task's own page, and the card above the list keeps its address.
  const location = useLocation();
  const late =
    today !== undefined && task.due_date && isOpen(task.status)
      ? daysBetween(task.due_date, today)
      : 0;
  return (
    <tr className={selected ? f.selected : undefined}>
      <th scope="row" className={f.cardLead}>
        <Link
          className={styles.link}
          to={
            releaseOpen(1)
              ? taskAddress(task.task_id)
              : withParams(location, { task: task.task_id })
          }
          aria-current={selected ? 'true' : undefined}
        >
          <span translate="no">{task.account_id}</span>
        </Link>
      </th>
      <td className={f.cardWide}>
        <ServerSentence text={task.playbook.title} />
      </td>
      <td className={f.cardAside}>
        <StatusBadge status={task.status} />
      </td>
      <td className={f.cardWide} data-label={t('Assignee')}>
        {task.assignee_id ? (people.get(task.assignee_id) ?? '—') : t('Nobody yet')}
      </td>
      <td className={f.cardWide} data-label={t('Due')}>
        {task.due_date ? shortDate(task.due_date) : '—'}
        {late > 0 && (
          <>
            {' '}
            <span className={f.overdue}>{t('{0} {0|day|days} overdue', late)}</span>
          </>
        )}
      </td>
      <td className={f.cardWide} data-label={t('Proposed')}>
        {shortDate(task.created.at.slice(0, 10))}
      </td>
    </tr>
  );
}
