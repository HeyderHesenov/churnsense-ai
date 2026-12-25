/** The retention tasks as a table: one row a task, its account the link that opens it. */
import { releaseOpen } from '../../../app/releases';
import { Link, useLocation, withParams } from '../../../app/router';
import { shortDate } from '../../format';
import styles from '../../V2.module.css';
import type { TaskRow } from '../../workflow/api';
import { t } from '../../workflow/messages';
import { daysBetween, ServerSentence, StatusBadge } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import f from '../../workflow/Workflow.module.css';
import { callDay, isOpen } from './list';

export function TaskTable({
  caption,
  tasks,
  people,
  selected,
  today,
}: {
  caption: string;
  tasks: readonly TaskRow[];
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
  task: TaskRow;
  people: Map<string, string>;
  selected: boolean;
  today: string | undefined;
}) {
  // Opening a task keeps the list as the reader filtered and paged it: Back returns to it
  // from the task's own page, and the card above the list keeps its address.
  const location = useLocation();
  // With the release closed the list knows due dates only, as before.
  const day = releaseOpen(1) ? callDay(task) : task.due_date;
  const open = isOpen(task.status);
  const late = today !== undefined && day && open ? daysBetween(day, today) : 0;
  // Who gave the day: "agreed" is said only of one the customer or a talk gave.
  const given = !releaseOpen(1)
    ? null
    : task.agreed
      ? 'agreed with the customer'
      : task.next_call_on && 'to try again';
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
        {day ? (open && releaseOpen(1) && day === today ? t('Today') : shortDate(day)) : '—'}
        {late > 0 && (
          <>
            {' '}
            <span className={f.overdue}>{t('{0} {0|day|days} overdue', late)}</span>
          </>
        )}
        {given && (
          <>
            {' '}
            <span className={f.given}>{t(given)}</span>
          </>
        )}
      </td>
      <td className={f.cardWide} data-label={t('Proposed')}>
        {shortDate(task.created.at.slice(0, 10))}
      </td>
    </tr>
  );
}
