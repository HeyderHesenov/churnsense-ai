/**
 * The next call (V2.5, release 1): its day, four days ready to choose, and after a talk who
 * makes it. The day the page offers stands in the field; a person may take any other. The same
 * fields stand in the form of a call and in "Plan the next call" of a finished talk.
 */
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { shortDate } from '../../format';
import type { DemoPerson } from '../../workflow/api';
import { addDays, daysBetween, personName } from '../../workflow/parts';
import { t } from './messages';
import { beforeRenewal, QUICK_DAYS, workingDayIn } from './nextDays';
import styles from './Task.module.css';

/** The API's own limit (``action_lifecycle.MAX_NEXT_CALL_DAYS``). */
const MAX_DAYS = 366;
const NOBODY = 'none';

export interface Plan {
  day: string;
  who: string | null;
}

/** Why ``day`` cannot be a next call, in the page's words; null when it can. */
export function dayProblem(day: string, today: string): string | null {
  if (day === '' || day < today) return 'Choose a day, today or later.';
  return daysBetween(today, day) > MAX_DAYS ? 'Choose a day within a year.' : null;
}

/** What to know of the day beside the renewal; null when the renewal has passed or is later. */
function renewalNote(day: string, renewal: string | null, today: string): string | null {
  if (renewal === null || renewal < today || day < renewal) return null;
  return day === renewal
    ? t('The renewal is on {0}, the day of this call.', shortDate(renewal))
    : t('The renewal is on {0}, before this call.', shortDate(renewal));
}

export function NextCallFields({
  ref,
  day,
  onDay,
  optional = false,
  today,
  renewal,
  problem,
  who,
  note,
}: {
  ref: RefObject<HTMLInputElement | null>;
  day: string;
  onDay: (day: string) => void;
  /** After a talk a next call is a choice, and "No next call" one of its days. */
  optional?: boolean;
  today: string;
  renewal: string | null;
  /** The id of the sentence that says what is wrong with the day. */
  problem: string | undefined;
  /** Who calls, when that is asked: only once there is a day. */
  who?: ReactNode;
  note?: string | null;
}) {
  return (
    <div className={styles.next}>
      <label className={styles.field}>
        {t(optional ? 'Next call (optional)' : 'Next call')}
        <input
          ref={ref}
          type="date"
          value={day}
          min={today}
          max={addDays(today, MAX_DAYS)}
          required={!optional}
          aria-invalid={problem !== undefined}
          aria-describedby={problem}
          onChange={(event) => onDay(event.target.value)}
        />
      </label>
      <div role="group" aria-label={t('Quick choice of the day')} className={styles.days}>
        {optional && (
          <button
            type="button"
            className={styles.reason}
            aria-pressed={day === ''}
            onClick={() => {
              // A date half typed is no value, so React sees nothing to take away.
              if (ref.current) ref.current.value = '';
              onDay('');
            }}
          >
            {t('No next call')}
          </button>
        )}
        {QUICK_DAYS.map(([label, days]) => {
          const value = workingDayIn(today, days);
          return (
            <button
              key={label}
              type="button"
              className={styles.reason}
              aria-pressed={day === value}
              onClick={() => onDay(value)}
            >
              {t(label)}
            </button>
          );
        })}
      </div>
      {day !== '' && who}
      {/* There before its words, so that they are read out when they come. */}
      <p role="status" className={styles.small}>
        {day !== '' && (renewalNote(day, renewal, today) ?? note)}
      </p>
    </div>
  );
}

export function WhoCalls({
  assignees,
  who,
  onWho,
}: {
  assignees: readonly DemoPerson[];
  who: string | null;
  onWho: (who: string | null) => void;
}) {
  return (
    <Select
      layout="stacked"
      label={t('Who calls')}
      value={who ?? NOBODY}
      options={[
        { value: NOBODY, label: t('Nobody yet') },
        ...assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
      ]}
      onChange={(next) => onWho(next === NOBODY ? null : next)}
    />
  );
}

/** The next call of a talk that is already saved: the day, who calls, and one button. */
export function PlanNextCall({
  start,
  today,
  renewal,
  assignees,
  pending,
  onPlan,
}: {
  /** What was chosen before and could not be sent; else who had the talk, and no day yet. */
  start: { day: string | null; who: string | null };
  today: string;
  renewal: string | null;
  assignees: readonly DemoPerson[];
  pending: boolean;
  onPlan: (plan: Plan) => void;
}) {
  const [day, setDay] = useState(
    () => start.day ?? beforeRenewal(workingDayIn(today, 7), renewal, today),
  );
  const [who, setWho] = useState(start.who);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const problemId = useId();
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const wrong = dayProblem(day, today);
        setProblem(wrong);
        if (wrong === null) onPlan({ day, who });
        else field.current?.focus();
      }}
    >
      <NextCallFields
        ref={field}
        day={day}
        onDay={(next) => {
          setProblem(null);
          setDay(next);
        }}
        today={today}
        renewal={renewal}
        problem={problem === null ? undefined : problemId}
        who={<WhoCalls assignees={assignees} who={who} onWho={setWho} />}
      />
      {problem !== null && (
        <p id={problemId} role="alert" className={styles.error}>
          {t(problem)}
        </p>
      )}
      <Button type="submit" variant="primary" className={styles.go} disabled={pending}>
        {t('Plan the next call')}
      </Button>
      <p className={styles.small}>{t('It starts from the talk, so old data does not stop it.')}</p>
    </form>
  );
}
