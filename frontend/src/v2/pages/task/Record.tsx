/** The rest of a task's record: who has it, its playbook's steps, and every change of it. */
import { useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { shortDate } from '../../format';
import {
  useAssign,
  useTaskEvents,
  type DemoPerson,
  type Playbook,
  type Task,
  type TaskEvent,
} from '../../workflow/api';
import { RESULT, SAID, STATUS_LABEL } from '../../workflow/copy';
import { personName, ServerSentence, WorkflowRefusal } from '../../workflow/parts';
import { t } from './messages';
import styles from './Task.module.css';

const NOBODY = 'none';

export function Assignee({
  task,
  assignees,
  late,
}: {
  task: Task;
  assignees: readonly DemoPerson[];
  late: boolean;
}) {
  const assign = useAssign();
  const now = task.assignee_id ?? NOBODY;
  // What the reader chose and has not saved; without a choice, the task's own assignee.
  const [chosen, setChosen] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const message = useRef<HTMLParagraphElement>(null);
  const value = chosen ?? now;
  return (
    <Card titleId="assignee-title">
      <h2 id="assignee-title" className="sr">
        {t('Assignee and due date')}
      </h2>
      <form
        className={styles.assign}
        onSubmit={(event) => {
          event.preventDefault();
          assign.mutate(
            { taskId: task.task_id, assignee: value === NOBODY ? null : value },
            {
              onSuccess: () => {
                setChosen(null);
                setSaved(true);
                // The button goes once there is nothing left to save.
                message.current?.focus();
              },
            },
          );
        }}
      >
        <Select
          layout="stacked"
          label={t('Assignee')}
          value={value}
          options={[
            { value: NOBODY, label: t('Nobody yet') },
            ...assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
          ]}
          onChange={(next) => {
            assign.reset();
            setSaved(false);
            setChosen(next === now ? null : next);
          }}
        />
        {value !== now && (
          <Button type="submit" disabled={assign.isPending}>
            {t('Save assignee')}
          </Button>
        )}
      </form>
      <p ref={message} role="status" tabIndex={-1} className={styles.small}>
        {saved
          ? t('Assignee saved.')
          : !late &&
            task.due_date &&
            t('The due date was set when the task was planned and does not change.')}
      </p>
      {assign.isError && (
        <div role="alert" className={styles.say}>
          <WorkflowRefusal error={assign.error} change />
        </div>
      )}
    </Card>
  );
}

export function Steps({ playbook }: { playbook: Playbook }) {
  return (
    <Card titleId="steps-title">
      <CardHeader
        id="steps-title"
        title={t('Playbook steps, done by a person')}
        subtitle={
          <span className={styles.say}>
            <ServerSentence text={playbook.description} />
          </span>
        }
      />
      <ol className={styles.steps}>
        {playbook.steps.map((step) => (
          <li key={step.position}>
            <strong>
              <ServerSentence text={step.title} />
            </strong>
            <ServerSentence text={step.detail} />
          </li>
        ))}
      </ol>
    </Card>
  );
}

function eventLine(
  event: TaskEvent,
  people: ReadonlyMap<string, string>,
  planned: boolean,
): string {
  const name = (id: string | null | undefined) => people.get(id ?? '') ?? '—';
  const who = name(event.actor_id);
  switch (event.action) {
    case 'task_proposed':
      return planned ? t('{0} planned the next call', who) : t('{0} proposed the task', who);
    case 'task_assigned':
      return event.previous_assignee_id
        ? t(
            '{0} reassigned it from {1} to {2}',
            who,
            name(event.previous_assignee_id),
            name(event.assignee_id),
          )
        : t('{0} assigned it to {1}', who, name(event.assignee_id));
    case 'task_unassigned':
      return event.previous_assignee_id
        ? t('{0} removed the assignee, {1}', who, name(event.previous_assignee_id))
        : t('{0} removed the assignee', who);
    case 'contact_tried':
      return t('{0} recorded a try', who);
    default:
      return t(
        '{0} moved it from {1} to {2}',
        who,
        t(STATUS_LABEL[event.from_status ?? 'proposed']),
        t(STATUS_LABEL[event.to_status ?? 'proposed']),
      );
  }
}

/** How a call went, in one line: "No answer · next call Oct 26", "We talked · Not sure yet". */
function Try({ event }: { event: TaskEvent }) {
  if (!event.result) return null;
  return (
    <strong className={styles.result}>
      {t(RESULT[event.result])}
      {event.said && ` · ${t(SAID[event.said])}`}
      {event.next_call_on && ` · ${t('next call {0}', shortDate(event.next_call_on))}`}
    </strong>
  );
}

/** Every change of the task, the newest first, each with who made it and why. */
export function History({
  taskId,
  planned,
  people,
}: {
  taskId: string;
  /** Planned after a talk: whoever chose the day approved it too, and each has its own line. */
  planned: boolean;
  people: ReadonlyMap<string, string>;
}) {
  const events = useTaskEvents(taskId);
  return (
    <Card titleId="history-title">
      <CardHeader id="history-title" title={t('Task history')} focusable />
      {events.isPending ? (
        <Skeleton label={t('Loading the task')} rows={3} />
      ) : events.isError ? (
        <ErrorState inline onRetry={() => void events.refetch()} focusTo="history-title">
          {t('The task could not be loaded.')}
        </ErrorState>
      ) : (
        <ol reversed aria-labelledby="history-title" className={styles.history}>
          {events.data.events.toReversed().map((event) => (
            <li key={event.event_id}>
              <time dateTime={event.occurred_at}>{shortDate(event.occurred_at.slice(0, 10))}</time>
              <div>
                {eventLine(event, people, planned)}
                <Try event={event} />
                {event.reason && (
                  <span className={styles.quote} translate="no">
                    {event.reason}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
