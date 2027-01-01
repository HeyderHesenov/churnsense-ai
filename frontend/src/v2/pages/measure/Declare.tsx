/**
 * The declaration of a new experiment, or with ``base`` of its next version: the design then
 * starts as the newest one's. Above the fields stands which difference it could show.
 */
import { useId, useRef, useState, type SyntheticEvent } from 'react';
import { V25_HISTORY } from '../../../app/words';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import {
  useCreateTrial,
  useReviseTrial,
  type TrialDesign,
  type TrialVersion,
} from '../../workflow/api';
import { LongField } from '../../workflow/form/LongField';
import { forgetForm, useField, useFormLife } from '../../workflow/form/unsaved';
import { useOnce } from '../../workflow/once';
import { addDays, DateField, TextField, WorkflowRefusal } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';
import { t } from './messages';
import styles from './Page.module.css';
import { SmallestDifference } from './SmallestDifference';

/** As long as the last window that has ended, so that the page can say what would show. */
const WINDOW_DAYS = V25_HISTORY ? 28 : 30;
const CONTROL_SHARES = ['50', '30', '70'] as const;
/** Days an outcome is waited for, and days accounts may be enrolled in: the API's limits. */
const [LEAST, MOST] = [7, 366];
type ControlShare = (typeof CONTROL_SHARES)[number];

/** The name a declaration is kept under until it is sent: a new one, or a version's next. */
export const declarationOf = (base?: TrialVersion): string =>
  base ? `declare:${base.definition.experiment_id}:${String(base.definition.version)}` : 'declare';

function shareOf(base: TrialVersion | undefined): ControlShare {
  const control = base?.definition.arms.find((a) => a.arm === 'control')?.allocation_percent;
  return CONTROL_SHARES.find((share) => share === String(control)) ?? '50';
}

export function Declare({
  today,
  base,
  onDeclared,
}: {
  today: string;
  base?: TrialVersion;
  onDeclared: (trialId: string) => void;
}) {
  const create = useCreateTrial();
  const revise = useReviseTrial();
  const once = useOnce();
  const sending = base ? revise : create;
  const was = base?.definition;
  const kept = declarationOf(base);
  const saved = useFormLife(kept);
  const [name, setName] = useField(kept, 'name', was?.name ?? '');
  const [objective, setObjective] = useField(kept, 'objective', was?.objective ?? '');
  const [hypothesis, setHypothesis] = useField(kept, 'hypothesis', was?.hypothesis ?? '');
  const [first, setFirst] = useField(kept, 'first', today);
  const [last, setLast] = useField(kept, 'last', addDays(today, 6));
  const [days, setDays] = useField(kept, 'days', String(was?.outcome_window_days ?? WINDOW_DAYS));
  const [control, setControl] = useField<ControlShare>(kept, 'control', shareOf(base));
  // The date may move while the form is open: what was typed stays, and no past start is offered.
  const start = first !== '' && first < today ? today : first;
  const end = last !== '' && last < today ? addDays(today, 6) : last;

  const [wrong, setWrong] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const problem = useId();
  /** The first field that cannot be right, by its place among the fields, and what to write. */
  const check = (): [field: number, say: string] | null => {
    const empty = [name, objective, hypothesis].findIndex((text) => text.trim() === '');
    if (empty >= 0) return [empty, t('Write a name, an objective and a hypothesis.')];
    if (start === '' || end < start) return [4, t('Enrollment cannot end before it starts.')];
    if (end > addDays(start, MOST - 1)) return [4, t('Enrollment lasts at most {0} days.', MOST)];
    if (!/^\d+$/.test(days.trim()) || Number(days) < LEAST || Number(days) > MOST)
      return [5, t('Write the outcome window in whole days, {0} to {1}.', LEAST, MOST)];
    return null;
  };

  const describe = (arm: 'control' | 'treatment', fallback: string) =>
    was?.arms.find((a) => a.arm === arm)?.description ?? t(fallback);
  const send = (event: SyntheticEvent) => {
    event.preventDefault();
    const found = check();
    setWrong(found?.[1] ?? null);
    if (found) {
      sending.reset();
      form.current?.querySelectorAll<HTMLElement>('input, textarea')[found[0]]?.focus();
      return;
    }
    const design: TrialDesign = {
      name,
      objective,
      hypothesis,
      arms: [
        {
          arm: 'control',
          allocation_percent: Number(control),
          description: describe('control', 'Business as usual.'),
        },
        {
          arm: 'treatment',
          allocation_percent: 100 - Number(control),
          description: describe('treatment', 'A human-led check-in (simulated; nothing is sent).'),
        },
      ],
      enrollment_start: start,
      enrollment_end: end,
      outcome_window_days: Number(days),
      primary_metric: 'logo_retention_rate',
      randomization_unit: 'account',
      analysis_principle: 'intention_to_treat',
    };
    once((done) => {
      const options = {
        onSettled: done,
        onSuccess: (made: { experiment_id: string }) => {
          forgetForm(kept);
          onDeclared(made.experiment_id);
        },
      };
      saved(
        was
          ? revise.mutateAsync(
              { trialId: was.experiment_id, baseVersion: was.version, design },
              options,
            )
          : create.mutateAsync(design, options),
      );
    });
  };
  return (
    <form
      ref={form}
      noValidate
      aria-describedby={wrong ? problem : undefined}
      className={styles.part}
      aria-label={was ? t('Declare version {0}', was.version + 1) : t('Declare a new experiment')}
      onSubmit={send}
    >
      {was && (
        <p className={styles.text}>
          {t('This becomes version {0}.', was.version + 1)}{' '}
          {t('Version {0} stays as it is and can only be read.', was.version)}
        </p>
      )}
      <SmallestDifference start={start} days={days} control={control} />
      <div className={f.form}>
        <LongField label={t('Name')} value={name} onChange={setName} maxLength={120} />
        <LongField
          label={t('Objective')}
          value={objective}
          onChange={setObjective}
          maxLength={1000}
        />
        <LongField
          label={t('Hypothesis')}
          value={hypothesis}
          onChange={setHypothesis}
          maxLength={1000}
        />
        <DateField label={t('Enrollment starts')} value={start} min={today} onChange={setFirst} />
        <DateField label={t('Enrollment ends')} value={end} min={start} onChange={setLast} />
        <TextField
          label={t('Outcome window, days')}
          value={days}
          onChange={setDays}
          inputMode="numeric"
          maxLength={3}
        />
        <Select
          layout="stacked"
          label={t('Control share')}
          value={control}
          options={CONTROL_SHARES.map((value) => ({ value, label: t('{0}% control', value) }))}
          onChange={setControl}
        />
      </div>
      {wrong && (
        <p id={problem} role="alert" className={styles.wrong}>
          {wrong}
        </p>
      )}
      {sending.isError && (
        <div role="alert" className={styles.text}>
          <WorkflowRefusal error={sending.error} change />
        </div>
      )}
      <div className={styles.acts}>
        <Button type="submit" variant="primary" aria-disabled={sending.isPending}>
          {was ? t('Declare version {0}', was.version + 1) : t('Declare the experiment')}
        </Button>
        <span className={styles.small}>
          {t('A declared experiment never changes: a changed design is a new version.')}
        </span>
      </div>
    </form>
  );
}
