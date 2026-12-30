/**
 * How a call went (V2.5, release 1): one of three answers, and what each needs. After "asked
 * to call back" and "no answer" the task stays in progress and needs the day of the next
 * call; "we talked" needs what they said about staying, completes the task, and may plan the
 * next call. The page offers a day (``nextDays``) and a person may choose another. The API
 * decides the rest: the day of the try, its number, the task's status.
 */
import { useId, useRef, useState, type RefObject } from 'react';
import { Button } from '../../../components/ui/Button';
import { shortDate } from '../../format';
import type {
  CallAnswer,
  CallResult,
  CustomerSaid,
  DemoPerson,
  TaskDetail,
} from '../../workflow/api';
import { RESULT, SAID } from '../../workflow/copy';
import { CharactersLeft } from '../../workflow/form/CharactersLeft';
import { useField } from '../../workflow/form/unsaved';
import { t } from './messages';
import { NextCallFields, WhoCalls, type Plan } from './NextCall';
import { dayProblem, offeredDay } from './nextDays';
import styles from './Task.module.css';

const RESULTS = Object.keys(RESULT) as CallResult[];
const SAIDS = Object.keys(SAID) as CustomerSaid[];

/** Of the demo's people, the one who can talk about the terms. */
const manager = (people: readonly DemoPerson[]) =>
  people.find((p) => p.display_name.startsWith('Demo account manager'))?.member_id;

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

const NOTE = 500;

interface CallProps {
  /** The name what is entered here is kept under until it is saved. */
  form: string;
  /** The answer chosen so far; pressing it again takes it back. */
  answer: CallResult | null;
  onAnswer: (answer: CallResult | null) => void;
  today: string;
  /** The account's renewal date, when it has one and it could be read. */
  renewal: string | null;
  assignees: readonly DemoPerson[];
  /** Who has the task: the next call is theirs unless another is chosen. */
  assignee: string | null;
  pending: boolean;
  /** ``plan``: the next call after a talk, when one is wanted. */
  onSave: (call: CallAnswer, plan: Plan | null) => void;
}

export function Call({
  form,
  answer,
  onAnswer,
  today,
  renewal,
  assignees,
  assignee,
  pending,
  onSave,
}: CallProps) {
  const [said, setSaid] = useField<CustomerSaid | null>(form, 'said', null);
  // What a person chose; until then the day and the caller the page offers.
  const [chosenDay, setChosenDay] = useField<string | null>(form, 'day', null);
  const [chosenWho, setChosenWho] = useField<string | null | undefined>(form, 'who', undefined);
  const [note, setNote] = useField(form, 'note', '');
  const [problem, setProblem] = useState<string | null>(null);
  const saidGroup = useRef<HTMLDivElement>(null);
  const dayField = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const talked = answer === 'talked';
  const day = chosenDay ?? offeredDay(answer, said, today, renewal);
  const leaves = talked && said === 'plans_to_leave';
  const terms = manager(assignees);
  const who = chosenWho === undefined ? ((leaves ? terms : null) ?? assignee) : chosenWho;
  const [wrong, setWrong] = useState<'said' | 'day'>('day');
  const stop = (part: 'said' | 'day', sentence: string) => {
    setWrong(part);
    setProblem(sentence);
    if (part === 'said') saidGroup.current?.querySelector('button')?.focus();
    else dayField.current?.focus();
  };
  const save = () => {
    if (answer === null) return;
    const words = note.trim() === '' ? {} : { note: note.trim() };
    // Half a date is no date to the browser: a promised day is never left out in silence.
    const badDay =
      talked && day === '' && !dayField.current?.validity.badInput ? null : dayProblem(day, today);
    if (answer === 'talked' && said === null) stop('said', 'Choose what they said about staying.');
    else if (badDay !== null) stop('day', badDay);
    else if (answer !== 'talked') onSave({ result: answer, next_call_on: day, ...words }, null);
    else if (said !== null)
      onSave({ result: answer, said, ...words }, day === '' ? null : { day, who });
  };
  const described = (part: 'said' | 'day') =>
    problem !== null && wrong === part ? problemId : undefined;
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
          setChosenDay(null);
          setChosenWho(undefined);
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
            describedBy={described('said')}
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
          <div>
            <label className={styles.field}>
              {t(talked ? 'What was said and agreed? (optional)' : 'Note (optional)')}
              {/* A person's own words: kept as written, never machine-translated. */}
              <textarea
                translate="no"
                value={note}
                rows={3}
                maxLength={NOTE}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <CharactersLeft text={note} max={NOTE} />
          </div>
          <NextCallFields
            ref={dayField}
            day={day}
            onDay={(next) => {
              if (pending) return;
              setProblem(null);
              setChosenDay(next);
            }}
            optional={talked}
            today={today}
            renewal={renewal}
            problem={described('day')}
            who={talked && <WhoCalls assignees={assignees} who={who} onWho={setChosenWho} />}
            note={
              leaves && who !== null && who === terms
                ? t(
                    'An account that plans to leave goes to the account manager, who can talk about the terms.',
                  )
                : null
            }
          />
          {problem !== null && (
            <p id={problemId} role="alert" className={styles.error}>
              {t(problem)}
            </p>
          )}
          <Button type="submit" variant="primary" className={styles.go} disabled={pending}>
            {t(
              !talked
                ? 'Save this try'
                : day === ''
                  ? 'Save and finish the task'
                  : 'Save and plan the next call',
            )}
          </Button>
          <p className={styles.small}>
            {talked
              ? `${t('This records what they said.')} ${t('Whether the account stays is seen later.')}`
              : t('The task stays in progress and comes back on that day.')}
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
