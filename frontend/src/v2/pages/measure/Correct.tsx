/**
 * What is right about a recorded outcome, and why. The account, its window, its currency and
 * its starting MRR are the record's own and stay; the ending MRR is the person's to write.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Segmented } from '../../../components/ui/Toggle';
import { shortDate } from '../../format';
import type { CorrectionAsked, FactRow, KnownStatus } from '../../workflow/api';
import { FACT_STATUS_LABEL } from '../../workflow/copy';
import { LongField } from '../../workflow/form/LongField';
import { useField, useFormLife } from '../../workflow/form/unsaved';
import { TextField, unanswered, WorkflowRefusal } from '../../workflow/parts';
import { t } from './messages';
import styles from './Page.module.css';
import { isPaid } from './written';

const ANSWERS = ['retained', 'churned'] as const satisfies readonly KnownStatus[];

export function Correct({
  row,
  name,
  kept,
  offered,
  back,
  pending,
  error,
  onSave,
  onCancel,
}: {
  row: FactRow;
  name: string;
  /** The name its words are kept under until it is saved. */
  kept: string;
  /** What the form offers first. */
  offered: KnownStatus;
  /** Open because its words were waiting, not by a press: the focus stays where it is. */
  back: boolean;
  pending: boolean;
  error: unknown;
  onSave: (
    content: Pick<CorrectionAsked, 'status' | 'ending_mrr' | 'reason'>,
    saved: (saving: Promise<unknown>) => void,
  ) => void;
  onCancel: () => void;
}) {
  const saved = useFormLife(kept);
  const [status, setStatus] = useField(kept, 'status', offered);
  const [ending, setEnding] = useField(kept, 'ending', '');
  const [reason, setReason] = useField(kept, 'reason', '');
  const [wrong, setWrong] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const problemId = useId();
  const end = shortDate(row.window_end);
  useEffect(() => {
    if (!back) form.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [back]);
  useEffect(() => {
    if (error) problem.current?.focus();
  }, [error]);
  return (
    <form
      ref={form}
      noValidate
      aria-label={t('Correct: {0}', name)}
      aria-describedby={wrong ? problemId : undefined}
      className={styles.correct}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const mrr = ending.trim();
        if (status === 'retained' && !isPaid(mrr)) {
          setWrong(t('Write an amount above zero, with a point: 1250.50.'));
          form.current?.querySelector('input')?.focus();
        } else if (reason.trim() === '') {
          setWrong(t('Write why it is corrected.'));
          form.current?.querySelector('textarea')?.focus();
        } else {
          setWrong(null);
          onSave(
            { status, ending_mrr: status === 'retained' ? mrr : '0', reason: reason.trim() },
            saved,
          );
        }
      }}
    >
      <div className={styles.acts}>
        <span className={styles.text}>{t('What is right')}</span>
        <Segmented
          label={t('What is right')}
          value={status}
          options={ANSWERS.map((value) => ({ value, label: t(FACT_STATUS_LABEL[value]) }))}
          onChange={setStatus}
        />
      </div>
      {status === 'retained' ? (
        <TextField
          label={t('MRR on {0}, in {1}', end, row.currency)}
          value={ending}
          onChange={setEnding}
          inputMode="decimal"
          maxLength={20}
        />
      ) : (
        <p className={styles.text}>{t('Its MRR on {0} is recorded as zero.', end)}</p>
      )}
      <LongField
        label={t('Reason (required)')}
        value={reason}
        onChange={setReason}
        maxLength={500}
      />
      {wrong && (
        <p id={problemId} role="alert" className={styles.wrong}>
          {wrong}
        </p>
      )}
      {error !== null && (
        <div ref={problem} role="alert" tabIndex={-1} className={styles.text}>
          {unanswered(error) ? (
            t(
              'No answer came back, so this may already be saved. Save it again: the same outcome is never written twice.',
            )
          ) : (
            <WorkflowRefusal error={error} />
          )}
        </div>
      )}
      <div className={styles.acts}>
        <Button type="submit" variant="primary" aria-disabled={pending}>
          {t('Save the correction')}
        </Button>
        <Button
          aria-disabled={pending}
          onClick={() => {
            if (pending) return;
            // The form goes: focus returns to the button that opened it.
            form.current
              ?.closest('[role="row"]')
              ?.previousElementSibling?.querySelector<HTMLButtonElement>('button')
              ?.focus();
            onCancel();
          }}
        >
          {t('Cancel')}
        </Button>
        <span className={styles.small}>
          {t('The first record stays, and so does what was measured for an earlier day.')}
        </span>
      </div>
    </form>
  );
}
