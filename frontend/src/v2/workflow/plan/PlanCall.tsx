/**
 * "Plan a call" (V2.5, release 1), the same form in a row of Accounts and on Account: which
 * playbook, who calls and by when, all three filled in, so that Enter plans at once. The API
 * says which playbooks apply and refuses a second open task from one; an account that has an
 * open task is told so and led to it.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { Skeleton } from '../../../components/ui/States';
import { dayProblem, firstCallDay, MAX_DAYS } from '../../pages/task/nextDays';
import { apiText } from '../../parts';
import {
  useAccountPlaybooks,
  usePropose,
  type AccountPlaybooks,
  type Task,
  type WorkflowStatus,
} from '../api';
import { forgetForm, isUnsaved, useField, useFormLife } from '../form/unsaved';
import { WORKFLOW_SERVER } from '../messages';
import { addDays, personName, ServerSentence, WorkflowRefusal } from '../parts';
import { taskAddress } from '../taskAddress';
import { t } from './messages';
import { inOrder, openTaskId } from './offer';
import styles from './PlanCall.module.css';

const NOBODY = 'none';

/** The name an account's plan is kept under until it is sent: ``PLAN_FORM`` and the account. */
export const PLAN_FORM = 'plan:';

interface PlanProps {
  accountId: string;
  /** The account's name as the page writes it. */
  name: string;
  renewal: string | null;
  status: WorkflowStatus;
  onClose: () => void;
  onPlanned: (task: Task) => void;
}

interface FormProps extends PlanProps {
  found: AccountPlaybooks;
  propose: ReturnType<typeof usePropose>;
}

export function PlanCall(props: PlanProps) {
  const { accountId, name, onClose: close } = props;
  const form = PLAN_FORM + accountId;
  /** There already when the page was opened: it is not where a returning reader looks first. */
  const [left] = useState(() => isUnsaved(form));
  const onClose = useCallback(() => {
    forgetForm(form);
    close();
  }, [form, close]);
  const found = useAccountPlaybooks(accountId);
  // Held here: the account's own answer may show the new task before the plan's is dealt with,
  // and a form taken away by then would never tell the page that it has planned.
  const propose = usePropose();
  const title = useId();
  const panel = useRef<HTMLDivElement>(null);
  // The keyboard is in the form from the start; until it has a field, the panel holds it.
  useEffect(() => {
    if (left) return;
    const field = panel.current?.querySelector<HTMLElement>('select, input');
    (field ?? panel.current)?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: 'nearest' });
  }, [left]);
  // Its keys, from whichever field has the focus: Escape closes it, and Enter in a list of
  // choices plans, as it does in a field of a form by itself.
  useEffect(() => {
    const box = panel.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Enter' && event.target instanceof HTMLSelectElement) {
        event.preventDefault();
        event.target.form?.requestSubmit();
      }
    };
    box?.addEventListener('keydown', onKey);
    return () => box?.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div ref={panel} role="group" aria-labelledby={title} tabIndex={-1} className={styles.panel}>
      <p id={title} className={styles.title}>
        <span aria-hidden="true">{t('Plan a call')}</span>
        <span className="sr">
          {t.rich(
            'Plan a call with {0}',
            <span key="name" translate="no">
              {name}
            </span>,
          )}
        </span>
      </p>
      {/* What is known stays, also when it could not be read again. */}
      {found.data ? (
        <Offer {...props} onClose={onClose} found={found.data} propose={propose} />
      ) : found.isError ? (
        <>
          <p role="alert" className={styles.said}>
            <WorkflowRefusal error={found.error} />
          </p>
          <div className={styles.buttons}>
            <Button onClick={() => void found.refetch()}>{t('Try again')}</Button>
            <Button onClick={onClose}>{t('Cancel')}</Button>
          </div>
        </>
      ) : (
        <Skeleton
          label={t('Loading what can be planned')}
          rows={3}
          rowHeight={64}
          className={styles.loading}
        />
      )}
    </div>
  );
}

/** What the account's answer allows: the form, the way to its open task, or why neither. */
function Offer(props: FormProps) {
  const { found, propose, onClose } = props;
  const open = openTaskId(found);
  const none = found.evidence.stale
    ? t(
        'The data is more than {0} {0|day|days} old, so no new task starts from it.',
        found.evidence.max_age_days,
      )
    : !found.assessed
      ? t('The rules do not assess this account, so there is nothing to plan from.')
      : found.applicable.length === 0
        ? t('No rule fired, so there is nothing to plan from.')
        : null;
  const sent = propose.isPending || propose.isSuccess;
  if (sent || (open === null && none === null)) return <Form {...props} />;
  return (
    <>
      <p role="status" className={styles.said}>
        {open === null ? none : t('This account already has an open task.')}
      </p>
      <div className={styles.buttons}>
        {open !== null && (
          <ButtonLink variant="primary" to={taskAddress(open)}>
            {t('Open task')}
          </ButtonLink>
        )}
        <Button onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </>
  );
}

function Form({ accountId, renewal, status, onClose, onPlanned, found, propose }: FormProps) {
  const { today } = status.clock;
  const options = inOrder(found.applicable);
  // One plan from one form: neither two quick presses nor one after the answer are two.
  const sending = useRef(false);
  const name = PLAN_FORM + accountId;
  const saved = useFormLife(name);
  const [chosen, setChosen] = useField(name, 'playbook', options[0]?.playbook.playbook_id);
  const [who, setWho] = useField(name, 'who', NOBODY);
  const [day, setDay] = useField(name, 'day', firstCallDay(today, renewal));
  const [problem, setProblem] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const date = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const dateId = useId();
  // The first field takes the focus the panel holds; not from a reader who has moved on.
  useEffect(() => {
    const held = form.current?.closest('[role="group"]');
    if (held && held === document.activeElement) {
      form.current?.querySelector<HTMLElement>('select, input')?.focus();
    }
  }, []);
  const playbook = (options.find((o) => o.playbook.playbook_id === chosen) ?? options[0])?.playbook;
  if (!playbook) return null;
  // Planned, and the page around has not read it yet: the way to it, never a second form.
  if (propose.isSuccess) {
    return (
      <>
        <p role="status" className={styles.said}>
          {t('The call is planned. It waits for a person to approve it.')}
        </p>
        <div className={styles.buttons}>
          <ButtonLink variant="primary" to={taskAddress(propose.data.task.task_id)}>
            {t('Open task')}
          </ButtonLink>
        </div>
      </>
    );
  }
  const several = options.length > 1;
  return (
    <form
      ref={form}
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (sending.current) return;
        // A day may be left out; one half typed reads as none, and is not that.
        const none = day === '' && !date.current?.validity.badInput;
        const wrong = none ? null : dayProblem(day, today);
        setProblem(wrong);
        if (wrong !== null) {
          date.current?.focus();
          return;
        }
        sending.current = true;
        saved(
          propose.mutateAsync(
            {
              account_id: accountId,
              playbook_id: playbook.playbook_id,
              assignee_id: who === NOBODY ? null : who,
              due_date: day || null,
            },
            {
              onSuccess: ({ task }) => {
                forgetForm(name);
                onPlanned(task);
              },
              onError: () => {
                sending.current = false;
              },
            },
          ),
        );
      }}
    >
      {several ? (
        <Select
          layout="stacked"
          label={t('Playbook')}
          value={playbook.playbook_id}
          options={options.map((o) => ({
            value: o.playbook.playbook_id,
            label: apiText(o.playbook.title, WORKFLOW_SERVER).text,
          }))}
          onChange={setChosen}
        />
      ) : (
        <div className={styles.field}>
          <span>{t('Playbook')}</span>
          <strong>
            <ServerSentence text={playbook.title} />
          </strong>
        </div>
      )}
      <Select
        layout="stacked"
        label={t('Assignee')}
        value={who}
        options={[
          { value: NOBODY, label: t('Nobody yet') },
          ...status.assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
        ]}
        onChange={setWho}
      />
      <div className={styles.field}>
        <label htmlFor={dateId}>{t('Due date')}</label>
        <input
          ref={date}
          id={dateId}
          type="date"
          value={day}
          min={today}
          max={addDays(today, MAX_DAYS)}
          aria-invalid={problem !== null}
          aria-describedby={problem === null ? undefined : problemId}
          onChange={(event) => {
            setProblem(null);
            setDay(event.target.value);
          }}
        />
      </div>
      {problem !== null && (
        <p id={problemId} role="alert" className={styles.error}>
          {t(problem)}
        </p>
      )}
      {propose.isError && (
        <div role="alert" className={styles.error}>
          <WorkflowRefusal error={propose.error} change />
        </div>
      )}
      <div className={styles.buttons}>
        <Button type="submit" variant="primary" aria-disabled={propose.isPending}>
          {t('Plan a call')}
        </Button>
        <Button onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}
