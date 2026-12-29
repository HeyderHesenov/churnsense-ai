/**
 * The retention tasks as a table (V2.5, release 1): one row a task, its account the link that
 * opens it. On a narrower page the assignee and the day go to a second line, and on a phone each
 * task is a card of its own; the roles keep it a row of a table.
 */
import { Link } from '../../../app/router';
import { amount, shortDate } from '../../format';
import { nameOf } from '../../names';
import type { TaskRow } from '../../workflow/api';
import { t } from '../../workflow/messages';
import { daysBetween, ServerSentence, StatusBadge } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import styles from './Actions.module.css';
import { callDay, isOpen } from './list';

export function TaskRows({
  caption,
  tasks,
  people,
  today,
}: {
  caption: string;
  tasks: readonly TaskRow[];
  people: ReadonlyMap<string, string>;
  /** The workspace's date: with it an open task past its day says how many days. */
  today: string;
}) {
  return (
    <div role="table" aria-label={caption} className={styles.table}>
      <div role="row" className={`${styles.row} ${styles.columns}`}>
        {[t('Account'), t('Task'), t('Status'), t('Assignee'), t('Due'), 'MRR'].map((name) => (
          <span key={name} role="columnheader">
            {name}
          </span>
        ))}
      </div>
      {tasks.map((task) => (
        <div key={task.task_id} role="row" className={`${styles.row} ${styles.task}`}>
          <span role="rowheader">
            <Link className={styles.name} to={taskAddress(task.task_id)} translate="no">
              {nameOf(task.account_name ?? task.account_id)} <small>{task.account_id}</small>
            </Link>
          </span>
          <span role="cell">
            <ServerSentence text={task.playbook.title} />
          </span>
          <span role="cell">
            <StatusBadge status={task.status} />
          </span>
          <span role="cell" className={styles.quiet}>
            <Label>{t('Assignee')}</Label>
            {task.assignee_id ? (people.get(task.assignee_id) ?? '—') : t('Nobody yet')}
          </span>
          <span role="cell" className={styles.quiet}>
            <Label>{t('Due')}</Label>
            <Due task={task} today={today} />
          </span>
          <span role="cell">
            {task.mrr && task.currency ? amount(task.mrr, task.currency) : '—'}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The column's name where its heading is out of sight; a screen reader has the heading. */
function Label({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className={styles.label}>
      {children}
    </span>
  );
}

function Due({ task, today }: { task: TaskRow; today: string }) {
  const day = callDay(task);
  if (!day) return <>—</>;
  const open = isOpen(task.status);
  const late = open ? daysBetween(day, today) : 0;
  // Who gave the day: "agreed" is said only of one the customer or a talk gave.
  const given = task.agreed ? 'agreed with the customer' : task.next_call_on && 'to try again';
  return (
    <>
      <span className={styles.day}>{open && day === today ? t('Today') : shortDate(day)}</span>{' '}
      {late > 0 && <strong>{t('{0} {0|day|days} overdue', late)}</strong>}{' '}
      {given && <small>{t(given)}</small>}
    </>
  );
}
