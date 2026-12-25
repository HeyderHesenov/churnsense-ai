/**
 * The one card that changes a task: the step its lifecycle allows next, as the API lists
 * them (``next_statuses``) - for a task in progress, how the call went (``Call``) - and the
 * ways to close it, each with a reason. A closed task has no step: it says so, and names the
 * next open task.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Surface';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import {
  useRecordCall,
  useTaskMove,
  useTasks,
  type CallAnswer,
  type CallResult,
  type TaskDetail,
  type TaskStatus,
  type TaskTarget,
} from '../../workflow/api';
import { MOVE_LABEL, STATUS_LABEL } from '../../workflow/copy';
import { WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import { isOpen, OPEN_STATUSES } from '../actions/list';
import { Call, RESULT, SAID, Tries } from './Call';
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

/** Reasons given often: before anybody agreed to the task, after several calls, and between. */
function commonReasons({ task, tries }: TaskDetail): readonly string[] {
  if (task.status === 'proposed') return ['Planned by mistake', 'Somebody is already in touch'];
  return tries.count > 1
    ? ['No answer after several tries', 'Somebody is already in touch']
    : ['Somebody is already in touch', 'The account asked for no calls'];
}

export function NextStep({
  detail,
  today,
  renewal,
}: {
  detail: TaskDetail;
  today: string;
  renewal: string | null;
}) {
  const { task, next_statuses: next } = detail;
  const move = useTaskMove();
  const call = useRecordCall();
  const pending = move.isPending || call.isPending;
  const error = move.error ?? call.error;
  const [answer, setAnswer] = useState<CallResult | null>(null);
  /** How many tries were saved here: each starts the next one's form empty. */
  const [saved, setSaved] = useState(0);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [done, setDone] = useState<TaskTarget | 'tried' | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  // The button a person pressed goes away with what it did (or stands disabled until the
  // answer), so focus is given a place: the answer once there is one, else the heading.
  type Place = 'title' | 'message' | 'problem';
  const [focus, setFocus] = useState<{ on: Place; n: number } | null>(null);
  useEffect(() => {
    if (focus) ({ title, message, problem })[focus.on].current?.focus();
  }, [focus]);
  const send = (on: Place) => setFocus((last) => ({ on, n: (last?.n ?? 0) + 1 }));

  /** Before another step: what the last one answered no longer stands here. */
  const clear = () => {
    move.reset();
    call.reset();
    setDone(null);
  };
  const ask = (to: Closing | null) => {
    if (pending) return;
    clear();
    setClosing(to);
    send('title');
  };
  const go = (to: TaskTarget, reason?: string) => {
    clear();
    move.mutate(
      { taskId: task.task_id, to, reason },
      {
        onSuccess: () => {
          setDone(to);
          setClosing(null);
          send('message');
        },
        onError: () => send('problem'),
      },
    );
  };
  const record = (made: CallAnswer) => {
    clear();
    call.mutate(
      { taskId: task.task_id, call: made },
      {
        onSuccess: () => {
          setDone(made.result === 'talked' ? 'completed' : 'tried');
          setAnswer(null);
          setSaved((n) => n + 1);
          send('message');
        },
        onError: () => send('problem'),
      },
    );
  };

  const ended = !isOpen(task.status);
  // A task closed meanwhile (in another tab, say) has nothing left to give a reason for.
  const why = closing !== null && next.includes(closing) ? closing : null;
  // A task in progress asks how the call went, not only whether it is done.
  const calls = why === null && task.status === 'in_progress' && next.includes('completed');
  const answered = calls ? answer : null;
  // On a phone the card leaves the bottom edge for its own place, and the reader goes with it.
  const narrow = useMediaQuery('(max-width: 860px)');
  useEffect(() => {
    if (narrow && answered) title.current?.closest('section')?.scrollIntoView({ block: 'start' });
  }, [narrow, answered]);
  return (
    <Card titleId="step-title" className={styles.step} stick={why === null && answered === null}>
      <h2 id="step-title" ref={title} tabIndex={-1}>
        {t(
          why
            ? QUESTION[why]
            : calls
              ? 'How did the call go?'
              : (TITLE[task.status] ?? STATUS_LABEL[task.status]),
        )}
      </h2>
      <p ref={message} role="status" tabIndex={-1} className={styles.said}>
        {done === 'tried'
          ? t('Saved in the history.')
          : done === 'approved'
            ? t('Approved.')
            : done && t('Moved to {0}.', t(STATUS_LABEL[done]))}
      </p>
      {why ? (
        <Why
          key={why}
          to={why}
          reasons={commonReasons(detail)}
          pending={pending}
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
          {calls && (
            <>
              <Tries detail={detail} />
              <Call
                key={saved}
                answer={answer}
                onAnswer={(to) => {
                  clear();
                  setAnswer(to);
                }}
                today={today}
                renewal={renewal}
                pending={pending}
                onSave={record}
              />
            </>
          )}
          {next
            .filter((to) => !closes(to) && !(calls && to === 'completed'))
            .map((to) => (
              <Button
                key={to}
                variant="primary"
                className={styles.go}
                disabled={pending}
                onClick={() => go(to)}
              >
                {t(MOVE_LABEL[to])}
              </Button>
            ))}
          {answered === null && next.some(closes) && (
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
      {error && (
        <div ref={problem} role="alert" tabIndex={-1} className={styles.say}>
          <WorkflowRefusal error={error} />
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
      {/* Only what a call's own record says: a task completed without one shows no result. */}
      {task.completed?.said && (
        <div>
          <p className={styles.legend}>
            {t(RESULT.talked)} · {t(SAID[task.completed.said])}
          </p>
          {task.completed.note && (
            <p className={styles.quote} translate="no">
              {task.completed.note}
            </p>
          )}
        </div>
      )}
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
    <ButtonLink to={taskAddress(task.task_id)} through variant="primary" className={styles.go}>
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
