/**
 * How a call went (V2.5, release 1): one of three answers, and what each needs. After "asked
 * to call back" and "no answer" the task stays in progress and needs the day of the next
 * call, which a person chooses; "we talked" needs what they said about staying, and completes
 * the task. The API decides the rest: the day of the try, its number, the task's status.
 */
import { useId, useRef, useState, type RefObject } from 'react';
import { Button } from '../../../components/ui/Button';
import { shortDate } from '../../format';
import type { CallAnswer, CallResult, CustomerSaid, TaskDetail } from '../../workflow/api';
import { addDays, daysBetween } from '../../workflow/parts';
import { t } from './messages';
import styles from './Task.module.css';

export const RESULT: Record<CallResult, string> = {
  talked: 'We talked',
  call_back: 'Asked to call back',
  no_answer: 'No answer',
};
export const SAID: Record<CustomerSaid, string> = {
  plans_to_stay: 'Plans to stay',
  not_sure: 'Not sure yet',
  plans_to_leave: 'Plans to leave',
};
const RESULTS = Object.keys(RESULT) as CallResult[];
const SAIDS = Object.keys(SAID) as CustomerSaid[];

/** The API's own limit (``action_lifecycle.MAX_NEXT_CALL_DAYS``). */
const MAX_DAYS = 366;

/** How many calls were tried, how the last one went, and the day of the next. */
export function Tries({ detail: { task, tries } }: { detail: TaskDetail }) {
  if (!tries.last) return null;
  return (
    <p className={styles.say}>
      {t('{0} {0|try|tries} so far.', tries.count)}{' '}
      {t('Last: {0}, {1}.', t(RESULT[tries.last.result]), shortDate(tries.last.on))}
      {task.next_call_on && ` ${t('Next call: {0}.', shortDate(task.next_call_on))}`}
    </p>
  );
}

interface CallProps {
  /** The answer chosen so far; pressing it again takes it back. */
  answer: CallResult | null;
  onAnswer: (answer: CallResult | null) => void;
  today: string;
  /** The account's renewal date, when it has one and it could be read. */
  renewal: string | null;
  pending: boolean;
  onSave: (call: CallAnswer) => void;
}

export function Call({ answer, onAnswer, today, renewal, pending, onSave }: CallProps) {
  const [said, setSaid] = useState<CustomerSaid | null>(null);
  const [day, setDay] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const saidGroup = useRef<HTMLDivElement>(null);
  const dayField = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const talked = answer === 'talked';
  const stop = (sentence: string) => {
    setProblem(sentence);
    if (talked) saidGroup.current?.querySelector('button')?.focus();
    else dayField.current?.focus();
  };
  const save = () => {
    if (answer === null) return;
    const words = note.trim() === '' ? {} : { note: note.trim() };
    if (answer === 'talked') {
      if (said === null) stop('Choose what they said about staying.');
      else onSave({ result: answer, said, ...words });
    } else if (day === '' || day < today) stop('Choose a day, today or later.');
    else if (daysBetween(today, day) > MAX_DAYS) stop('Choose a day within a year.');
    else onSave({ result: answer, next_call_on: day, ...words });
  };
  const described = problem === null ? undefined : problemId;
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Choices
        className={styles.answers}
        labelledBy="step-title"
        labels={RESULT}
        values={RESULTS}
        chosen={answer}
        onChoose={(next) => {
          if (pending) return; // what is being sent is not changed under it
          setSaid(null);
          setProblem(null);
          onAnswer(next);
        }}
      />
      {talked && (
        <div>
          <p id="said-title" className={styles.legend}>
            {t('What did they say about staying?')}
          </p>
          <Choices
            ref={saidGroup}
            className={styles.reasons}
            labelledBy="said-title"
            describedBy={described}
            labels={SAID}
            values={SAIDS}
            chosen={said}
            onChoose={(next) => {
              if (pending) return;
              setProblem(null);
              setSaid(next);
            }}
          />
        </div>
      )}
      {answer !== null && (
        <>
          <label className={styles.field}>
            {t(talked ? 'What was said and agreed? (optional)' : 'Note (optional)')}
            {/* A person's own words: kept as written, never machine-translated. */}
            <textarea
              translate="no"
              value={note}
              rows={3}
              maxLength={500}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          {!talked && (
            <div className={styles.next}>
              <label className={styles.field}>
                {t('Next call')}
                <input
                  ref={dayField}
                  type="date"
                  value={day}
                  min={today}
                  max={addDays(today, MAX_DAYS)}
                  required
                  aria-invalid={problem !== null}
                  aria-describedby={described}
                  onChange={(event) => {
                    setProblem(null);
                    setDay(event.target.value);
                  }}
                />
              </label>
              {/* There before its words, so that they are read out when they come. */}
              <p role="status" className={styles.small}>
                {renewal !== null &&
                  renewal >= today &&
                  day > renewal &&
                  t('The renewal is on {0}, before this call.', shortDate(renewal))}
              </p>
            </div>
          )}
          {problem !== null && (
            <p id={problemId} role="alert" className={styles.error}>
              {t(problem)}
            </p>
          )}
          <Button type="submit" variant="primary" className={styles.go} disabled={pending}>
            {t(talked ? 'Save and finish the task' : 'Save this try')}
          </Button>
          <p className={styles.small}>
            {talked
              ? `${t('This records what they said.')} ${t('Whether the account stays is seen later.')}`
              : t('The task stays in progress.')}
          </p>
        </>
      )}
    </form>
  );
}

/** One of a few answers, each a button; the chosen one is pressed, and a press takes it back. */
function Choices<V extends string>({
  ref,
  className,
  labelledBy,
  describedBy,
  labels,
  values,
  chosen,
  onChoose,
}: {
  ref?: RefObject<HTMLDivElement | null>;
  className: string | undefined;
  labelledBy: string;
  describedBy?: string | undefined;
  labels: Record<V, string>;
  values: readonly V[];
  chosen: V | null;
  onChoose: (value: V | null) => void;
}) {
  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={className}
    >
      {values.map((value) => (
        <button
          key={value}
          type="button"
          className={styles.reason}
          aria-pressed={value === chosen}
          onClick={() => onChoose(value === chosen ? null : value)}
        >
          {t(labels[value])}
        </button>
      ))}
    </div>
  );
}
