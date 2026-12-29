/**
 * The retention tasks as a table: one row a task, its account the link that opens it. With V2.5
 * release 1 the list is ``TaskRows``.
 */
import { Link, useLocation, withParams } from '../../../app/router';
import { shortDate } from '../../format';
import styles from '../../V2.module.css';
import type { TaskRow } from '../../workflow/api';
import { t } from '../../workflow/messages';
import { ServerSentence, StatusBadge } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';

export function TaskTable({
  caption,
  tasks,
  people,
  selected,
}: {
  caption: string;
  tasks: readonly TaskRow[];
  people: Map<string, string>;
  selected: string;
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
}: {
  task: TaskRow;
  people: Map<string, string>;
  selected: boolean;
}) {
  // Opening a task keeps the list as the reader filtered and paged it: the card above the
  // list keeps its address.
  const location = useLocation();
  return (
    <tr className={selected ? f.selected : undefined}>
      <th scope="row" className={f.cardLead}>
        <Link
          className={styles.link}
          to={withParams(location, { task: task.task_id })}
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
      </td>
      <td className={f.cardWide} data-label={t('Proposed')}>
        {shortDate(task.created.at.slice(0, 10))}
      </td>
    </tr>
  );
}
