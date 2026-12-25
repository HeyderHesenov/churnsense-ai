/**
 * The one card that changes a task: the step its lifecycle allows next, as the API lists
 * them (``next_statuses``), and the ways to close it, each with a reason. A closed task has
 * no step: it says so, and names the next open task.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Surface';
import {
  useMove,
  useTasks,
  type TaskDetail,
  type TaskStatus,
  type TaskTarget,
} from '../../workflow/api';
import { MOVE_LABEL, STATUS_LABEL } from '../../workflow/copy';
import { WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import { isOpen, OPEN_STATUSES } from '../actions/list';
import { t } from './messages';
import { AccountLink } from './Prepare';
import styles from './Task.module.css';

type Closing = 'dismissed' | 'cancelled';
const closes = (to: TaskTarget): to is Closing => to === 'dismissed' || to === 'cancelled';

const QUESTION: Record<Closing, string> = {
  dismissed: 'Why is this task not needed?',
  cancelled: 'Why is the task cancelled?',
};
const CONFIRM: Record<Closing, string> = {
  dismissed: 'Dismiss the task',
  cancelled: 'Cancel the task',
};

const TITLE: Partial<Record<TaskStatus, string>> = {
  proposed: 'Waiting for approval',
  approved: 'Approved, ready to call',
};

/** Reasons given often, by whether anybody has agreed to the task yet. */
function commonReasons(status: TaskStatus): readonly string[] {
  return status === 'proposed'
    ? ['Planned by mistake', 'Somebody is already in touch']
    : ['Somebody is already in touch', 'The account asked for no calls'];
}

export function NextStep({ detail }: { detail: TaskDetail }) {
  const { task, next_statuses: next } = detail;
  const move = useMove();
  const [closing, setClosing] = useState<Closing | null>(null);
  const [moved, setMoved] = useState<TaskTarget | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  // The button a person pressed goes away with what it did, so focus is given a place:
  // the answer once there is one, else the card's heading.
  const [focus, setFocus] = useState<{ on: 'title' | 'message'; n: number } | null>(null);
  useEffect(() => {
    if (focus) (focus.on === 'title' ? title : message).current?.focus();
  }, [focus]);
  const send = (on: 'title' | 'message') => setFocus((last) => ({ on, n: (last?.n ?? 0) + 1 }));

  const ask = (to: Closing | null) => {
    move.reset();
    setMoved(null);
    setClosing(to);
    send('title');
  };
  const go = (to: TaskTarget, reason?: string) => {
    setMoved(null);
    move.mutate(
      { taskId: task.task_id, to, reason },
      {
        onSuccess: () => {
          setMoved(to);
          setClosing(null);
          send('message');
        },
      },
    );
  };

  const ended = !isOpen(task.status);
  // A task closed meanwhile (in another tab, say) has nothing left to give a reason for.
  const why = closing !== null && next.includes(closing) ? closing : null;
  return (
    <Card titleId="step-title" className={styles.step} stick={why === null}>
      <h2 id="step-title" ref={title} tabIndex={-1}>
        {t(why ? QUESTION[why] : (TITLE[task.status] ?? STATUS_LABEL[task.status]))}
      </h2>
      <p ref={message} role="status" tabIndex={-1} className={styles.said}>
        {moved &&
          (moved === 'approved' ? t('Approved.') : t('Moved to {0}.', t(STATUS_LABEL[moved])))}
      </p>
      {why ? (
        <Why
          key={why}
          to={why}
          reasons={commonReasons(task.status)}
          pending={move.isPending}
          onSend={(reason) => go(why, reason)}
          onKeep={() => ask(null)}
        />
      ) : (
        <>
          {task.status === 'proposed' && (
            <p className={styles.say}>
              {t(
                'Read why the account is here. Work starts only after a person approves the task.',
              )}
            </p>
          )}
          {next
            .filter((to) => !closes(to))
            .map((to) => (
              <Button
                key={to}
                variant="primary"
                className={styles.go}
                disabled={move.isPending}
                onClick={() => go(to)}
              >
                {t(MOVE_LABEL[to])}
              </Button>
            ))}
          {next.some(closes) && (
            <div className={styles.closes}>
              {next.filter(closes).map((to) => (
                <button key={to} type="button" className={styles.link} onClick={() => ask(to)}>
                  {t(MOVE_LABEL[to])}
                </button>
              ))}
            </div>
          )}
          {ended && <Ended detail={detail} />}
        </>
      )}
      {move.isError && (
        <div role="alert" className={styles.say}>
          <WorkflowRefusal error={move.error} />
        </div>
      )}
    </Card>
  );
}

/** Why the task is closed: a common reason, or the person's own words. */
function Why({
  to,
  reasons,
  pending,
  onSend,
  onKeep,
}: {
  to: Closing;
  reasons: readonly string[];
  pending: boolean;
  onSend: (reason: string) => void;
  onKeep: () => void;
}) {
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const problem = useId();
  const write = (text: string) => {
    setReason(text);
    setMissing(false);
  };
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (reason.trim() === '') {
          setMissing(true);
          field.current?.focus();
        } else onSend(reason.trim());
      }}
    >
      <div role="group" aria-label={t('Common reasons')} className={styles.reasons}>
        {reasons.map((source) => (
          <button
            key={source}
            type="button"
            className={styles.reason}
            aria-pressed={reason === t(source)}
            onClick={() => write(t(source))}
          >
            {t(source)}
          </button>
        ))}
      </div>
      <label className={styles.field}>
        {t('Reason (required)')}
        {/* A person's own words: kept as written, never machine-translated. */}
        <textarea
          ref={field}
          translate="no"
          value={reason}
          rows={2}
          maxLength={500}
          required
          aria-invalid={missing}
          aria-describedby={missing ? problem : undefined}
          onChange={(event) => write(event.target.value)}
        />
      </label>
      {missing && (
        <p id={problem} role="alert" className={styles.error}>
          {t('Write a reason first.')}
        </p>
      )}
      <Button type="submit" variant="primary" className={styles.go} disabled={pending}>
        {t(CONFIRM[to])}
      </Button>
      <button type="button" className={styles.link} onClick={onKeep}>
        {t('Keep the task')}
      </button>
    </form>
  );
}

function Ended({ detail: { task } }: { detail: TaskDetail }) {
  return (
    <>
      <p className={styles.say}>{t('This task is closed. Its record no longer changes.')}</p>
      {task.closed && (
        <div>
          <p className={styles.legend}>{t('Reason')}</p>
          <p className={styles.quote} translate="no">
            {task.closed.reason}
          </p>
        </div>
      )}
      <NextTask />
      <AccountLink accountId={task.account_id} />
    </>
  );
}

/** The first open task in the order of work, or the way back to the list. */
function NextTask() {
  const open = useTasks({ status: [...OPEN_STATUSES], page_size: 1, sort: 'due_date_asc' });
  if (!open.data) return null;
  const [task] = open.data.rows;
  if (!task) {
    return (
      <ButtonLink to="/v2/actions" variant="primary" className={styles.go}>
        {t('No open task left. Back to Actions')} <span aria-hidden="true">→</span>
      </ButtonLink>
    );
  }
  return (
    <ButtonLink to={taskAddress(task.task_id)} variant="primary" className={styles.go}>
      <span>
        {t.rich(
          'Next: {0}',
          <span key="id" translate="no">
            {task.account_id}
          </span>,
        )}
      </span>
      <span aria-hidden="true">→</span>
    </ButtonLink>
  );
}
