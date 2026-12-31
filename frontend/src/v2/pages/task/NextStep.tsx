/**
 * The one card that changes a task: the step its lifecycle allows next, as the API lists
 * them (``next_statuses``) - for a task in progress, how the call went (``Call``) - and the
 * ways to close it, each with a reason. A closed task has no step: it says so, and names the
 * next open task.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '../../../api/client';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Surface';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import {
  usePlanNextCall,
  useRecordCall,
  useTaskMove,
  useTasks,
  type CallAnswer,
  type CallResult,
  type DemoPerson,
  type NextCallPlan,
  type TaskDetail,
  type TaskStatus,
  type TaskTarget,
} from '../../workflow/api';
import { MOVE_LABEL, RESULT, SAID, STATUS_LABEL } from '../../workflow/copy';
import { CharactersLeft } from '../../workflow/form/CharactersLeft';
import { forgetForm, heldFor, isUnsaved, useField, useFormLife } from '../../workflow/form/unsaved';
import { useOnce } from '../../workflow/once';
import { personName, unanswered, WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import { isOpen, OPEN_STATUSES } from '../actions/list';
import { Call, Tries } from './Call';
import { t } from './messages';
import { PlanNextCall, type Plan } from './NextCall';
import { shortDate } from '../../format';
import { nameOf } from '../../names';
import { AccountLink } from './Prepare';
import styles from './Task.module.css';

type Closing = 'dismissed' | 'cancelled';
const CLOSINGS: readonly Closing[] = ['dismissed', 'cancelled'];
const closes = (to: TaskTarget): to is Closing => to === 'dismissed' || to === 'cancelled';

/** The names the task's forms are kept under: no other task has them. */
const formsOf = (taskId: string) => ({
  call: `call:${taskId}`,
  next: `next:${taskId}`,
  why: (to: Closing) => `${to}:${taskId}`,
});
const REASON = 500;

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

/** Whether the API says that this call was already written once, with other content. */
const earlierSaved = (error: unknown) =>
  error instanceof ApiError && error.code === 'request_id_reused';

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
  assignees,
}: {
  detail: TaskDetail;
  today: string;
  renewal: string | null;
  assignees: readonly DemoPerson[];
}) {
  const { task, next_statuses: next } = detail;
  const move = useTaskMove();
  const call = useRecordCall();
  const plan = usePlanNextCall();
  const once = useOnce();
  const pending = move.isPending || call.isPending || plan.isPending;
  const forms = formsOf(task.task_id);
  const callSaved = useFormLife(forms.call);
  const nextSaved = useFormLife(forms.next);
  /**
   * The ID of each save that has not been answered yet. Sent again as it was, it is the same
   * save, which the API writes once. A next call is another save with anything changed; a call
   * keeps its ID also when the form was changed, since nobody knows whether the first one was
   * written: if it was, the API refuses the changed one, and the person reads that, instead
   * of one call standing as two tries. They last as long as the form they were sent from, also
   * when the page is left and its form is there again: given up and opened again, it starts
   * another save, also one that says the same.
   */
  const held = `saves:${task.task_id}`;
  const unsettled = heldFor(held, 'ids', () => new Map<string, string>());
  /** The answer whose save was lost: chosen anew, it is a form opened again. */
  const lost = heldFor(held, 'lost', () => new Map<'answer', CallResult>());
  const keyOf = (content: CallAnswer | NextCallPlan) =>
    JSON.stringify([task.task_id, 'result' in content ? 'call' : content]);
  const withId = <C extends CallAnswer | NextCallPlan>(content: C): C => {
    const key = keyOf(content);
    const id = unsettled.get(key) ?? crypto.randomUUID();
    unsettled.set(key, id);
    return { ...content, request_id: id };
  };
  const settled = (content: CallAnswer | NextCallPlan) => unsettled.delete(keyOf(content));

  // A save whose answer was lost, and which the task as read again shows to be done.
  const nextError = plan.error ?? call.data?.refused;
  const wanted = plan.variables?.next ?? call.variables?.next;
  const talkFound =
    unanswered(call.error) &&
    Boolean(task.completed?.said) &&
    task.completed?.said === call.variables?.call.said;
  const nextFound =
    unanswered(nextError) &&
    detail.followed_by !== null &&
    detail.followed_by.on === wanted?.due_date &&
    detail.followed_by.assignee_id === wanted.assignee_id;
  const error = move.error ?? (talkFound ? null : call.error) ?? (nextFound ? null : nextError);
  const [answer, setAnswer] = useField<CallResult | null>(forms.call, 'answer', null, false);
  /** How many tries were saved here: each starts the next one's form empty. */
  const [saved, setSaved] = useState(0);
  const [closing, setClosing] = useState<Closing | null>(
    () => CLOSINGS.find((to) => isUnsaved(forms.why(to))) ?? null,
  );
  const [done, setDone] = useState<TaskTarget | { back: string } | null>(null);
  /** The next call being planned after a saved talk; with what was chosen, if it was not sent. */
  const [planning, setPlanning] = useField<{ day: string | null; who: string | null } | null>(
    forms.next,
    'start',
    null,
  );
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
  // The error that had focus is gone: what was found instead takes it.
  const found = talkFound || nextFound;
  useEffect(() => {
    if (found) message.current?.focus();
  }, [found]);
  const send = (on: Place) => setFocus((last) => ({ on, n: (last?.n ?? 0) + 1 }));

  /** Before another step: what the last one answered no longer stands here. */
  const clear = () => {
    move.reset();
    call.reset();
    plan.reset();
    setDone(null);
  };
  const ask = (to: Closing | null) => {
    if (pending) return;
    clear();
    if (closing) forgetForm(forms.why(closing));
    setClosing(to);
    send('title');
  };
  const go = (to: TaskTarget, reason?: string) => {
    once((settle) => {
      clear();
      move.mutate(
        { taskId: task.task_id, to, reason },
        {
          onSettled: settle,
          onSuccess: () => {
            setDone(to);
            if (closing) forgetForm(forms.why(closing));
            setClosing(null);
            send('message');
          },
          onError: () => send('problem'),
        },
      );
    });
  };
  const asked = ({ day, who }: Plan) => ({ due_date: day, assignee_id: who });
  const planNext = (next: Plan) => {
    clear();
    setPlanning(next); // as chosen, to be sent again if it is refused
    nextSaved(
      plan.mutateAsync(
        { talk: detail, next: withId(asked(next)) },
        {
          onSuccess: () => {
            settled(asked(next));
            forgetForm(forms.next);
            send('message');
          },
          onError: () => send('problem'),
        },
      ),
    );
  };
  const record = (made: CallAnswer, next: Plan | null) => {
    clear();
    callSaved(
      call.mutateAsync(
        { taskId: task.task_id, call: withId(made), next: next && withId(asked(next)) },
        {
          onSuccess: ({ refused }) => {
            settled(made);
            lost.clear();
            if (next && !refused) settled(asked(next));
            setDone(made.result === 'talked' ? 'completed' : { back: made.next_call_on ?? '' });
            forgetForm(forms.call);
            setSaved((n) => n + 1);
            // The talk is saved: its next call waits here, as chosen, to be sent again.
            setPlanning(refused ? next : null);
            send(refused ? 'problem' : 'message');
          },
          onError: (failed) => {
            if (unanswered(failed)) lost.set('answer', lost.get('answer') ?? made.result);
            // The earlier try is saved and stands above: pressed again, this is another call.
            else if (earlierSaved(failed)) settled(made);
            // Should the talk turn out to be saved, the next call was never asked for: it waits.
            setPlanning(next);
            send('problem');
          },
        },
      ),
    );
  };

  const ended = !isOpen(task.status);
  // Nothing more can be said of a closed task, whoever closed it.
  useEffect(() => {
    if (!ended) return;
    const { call: tried, why: reason } = formsOf(task.task_id);
    for (const form of [tried, ...CLOSINGS.map(reason)]) forgetForm(form);
  }, [ended, task.task_id]);
  // Nor planned twice: the next call is there, also when the answer to its plan was lost.
  const followed = detail.followed_by !== null;
  useEffect(() => {
    if (followed) forgetForm(formsOf(task.task_id).next);
  }, [followed, task.task_id]);
  // A task closed meanwhile (in another tab, say) has nothing left to give a reason for.
  const why = closing !== null && next.includes(closing) ? closing : null;
  // A task in progress asks how the call went, not only whether it is done.
  const calls = why === null && task.status === 'in_progress' && next.includes('completed');
  const answered = calls ? answer : null;
  // Only a talk has a next call, and only one: the API names it once it is planned.
  const canPlan = Boolean(task.completed?.said) && detail.followed_by === null;
  const plans = canPlan && planning !== null;
  // On a phone the card leaves the bottom edge for its own place, and the reader goes with it.
  const narrow = useMediaQuery('(max-width: 860px)');
  // Not for an answer that stood there when the page was opened: Back has its own place.
  const stood = useRef(answered);
  useEffect(() => {
    if (narrow && answered && answered !== stood.current)
      title.current?.closest('section')?.scrollIntoView({ block: 'start' });
    if (answered !== stood.current) stood.current = null;
  }, [narrow, answered]);
  return (
    <Card
      titleId="step-title"
      className={styles.step}
      stick={why === null && answered === null && !plans}
    >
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
        {talkFound
          ? plans
            ? t('The talk is saved. Its next call is not planned yet.')
            : t('Moved to {0}.', t(STATUS_LABEL.completed))
          : done !== null && typeof done === 'object'
            ? t('Saved. The task comes back on {0}.', shortDate(done.back))
            : done === 'approved'
              ? t('Approved.')
              : done
                ? t('Moved to {0}.', t(STATUS_LABEL[done]))
                : (plan.isSuccess || nextFound) &&
                  wanted?.due_date &&
                  t('The next call is planned: {0}.', shortDate(wanted.due_date))}
      </p>
      {why ? (
        <Why
          key={why}
          form={forms.why(why)}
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
                form={forms.call}
                answer={answer}
                onAnswer={(to) => {
                  clear();
                  // Another answer in the same form may still be about the same call.
                  if (to === null || to === lost.get('answer')) {
                    unsettled.clear();
                    lost.clear();
                  }
                  // Given up, and with it the next call it was to be followed by.
                  if (to === null) forgetForm(forms.next);
                  setAnswer(to);
                }}
                today={today}
                renewal={renewal}
                assignees={assignees}
                assignee={task.assignee_id}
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
                onClick={(event) => {
                  // The second click of a double one falls on the next step, which stands
                  // where this one did: it is not a decision to take that step as well.
                  if (event.detail <= 1) go(to);
                }}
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
          {ended && (
            <Ended detail={detail} assignees={assignees}>
              {plans ? (
                <PlanNextCall
                  form={forms.next}
                  start={planning}
                  today={today}
                  renewal={renewal}
                  assignees={assignees}
                  pending={pending}
                  onPlan={planNext}
                />
              ) : (
                canPlan && (
                  <Button
                    onClick={() => {
                      clear();
                      setPlanning({ day: null, who: task.assignee_id }, false);
                      send('title');
                    }}
                  >
                    {t('Plan the next call')}
                  </Button>
                )
              )}
            </Ended>
          )}
        </>
      )}
      {Boolean(error) && (
        <div ref={problem} role="alert" tabIndex={-1} className={styles.say}>
          {move.error === null && unanswered(error) ? (
            t(
              'No answer came back, so this may already be saved. Save it again: the same call is never written twice.',
            )
          ) : earlierSaved(call.error) ? (
            t(
              'Your earlier save went through, so the changed one was not saved. Read the last try above. Save again only if this was another call.',
            )
          ) : (
            <WorkflowRefusal error={error} change />
          )}
        </div>
      )}
    </Card>
  );
}

/** Why the task is closed: a common reason, or the person's own words. */
function Why({
  form,
  to,
  reasons,
  pending,
  onSend,
  onKeep,
}: {
  form: string;
  to: Closing;
  reasons: readonly string[];
  pending: boolean;
  onSend: (reason: string) => void;
  onKeep: () => void;
}) {
  const [reason, setReason] = useField(form, 'reason', '');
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
      <div>
        <label className={styles.field}>
          {t('Reason (required)')}
          {/* A person's own words: kept as written, never machine-translated. */}
          <textarea
            ref={field}
            translate="no"
            value={reason}
            rows={2}
            maxLength={REASON}
            required
            aria-invalid={missing}
            aria-describedby={missing ? problem : undefined}
            onChange={(event) => write(event.target.value)}
          />
        </label>
        <CharactersLeft text={reason} max={REASON} />
      </div>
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

function Ended({
  detail: { task, followed_by: next },
  assignees,
  children,
}: {
  detail: TaskDetail;
  assignees: readonly DemoPerson[];
  children: ReactNode;
}) {
  const caller = assignees.find((p) => p.member_id === next?.assignee_id);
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
      {next && (
        <ButtonLink to={taskAddress(next.task_id)} through className={styles.planned}>
          <span>
            {t('Next call: {0}', shortDate(next.on))} ·{' '}
            {caller ? personName(caller) : t('Nobody yet')}
          </span>
          <span aria-hidden="true">→</span>
        </ButtonLink>
      )}
      {children}
      <NextTask closed={task.task_id} planned={next?.task_id} />
      <AccountLink accountId={task.account_id} />
    </>
  );
}

/**
 * The first open task in the order of work, or the way back to the list. Not ``planned``, the
 * next call of this very talk: it has a link of its own, and waits for its day. Nor the task
 * just ``closed``, which the list of before still holds until it is read again.
 */
function NextTask({ closed, planned }: { closed: string; planned: string | undefined }) {
  const open = useTasks({ status: [...OPEN_STATUSES], page_size: 3, sort: 'call_day_asc' });
  if (!open.data) return <div className={styles.awaited} />;
  const task = open.data.rows.find(({ task_id: id }) => id !== planned && id !== closed);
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
          <span key="name" translate="no">
            {nameOf(task.account_name ?? task.account_id)}
          </span>,
        )}
      </span>
      <span aria-hidden="true">→</span>
    </ButtonLink>
  );
}
