/**
 * One outcome written by hand: every field is the person's. What cannot be right is said before
 * it is sent, in the page's words; the server checks them all.
 */
import { V25_HISTORY } from '../../../app/words';
import { useId, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { shortDate } from '../../format';
import { useRecordFacts } from '../../workflow/api';
import { FACT_STATUS_LABEL, MANUAL_FACTS } from '../../workflow/copy';
import { forgetForm, useField, useFormLife } from '../../workflow/form/unsaved';
import { useOnce } from '../../workflow/once';
import { addDays, DateField, TextField, WorkflowRefusal } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';
import { t } from './messages';
import styles from './Page.module.css';
import { isAmount, isPaid, outcomeReason } from './written';

const STATUSES = ['retained', 'churned', 'unknown'] as const;

/** The name it is kept under until it is recorded. */
export const OUTCOME_FORM = 'outcome';

export function RecordOutcome({ today }: { today: string }) {
  const record = useRecordFacts();
  const once = useOnce();
  const saved = useFormLife(OUTCOME_FORM);
  const [account, setAccount] = useField(OUTCOME_FORM, 'account', '');
  const [start, setStart] = useField(OUTCOME_FORM, 'start', addDays(today, -30));
  const [end, setEnd] = useField(OUTCOME_FORM, 'end', today);
  const [status, setStatus] = useField<(typeof STATUSES)[number]>(
    OUTCOME_FORM,
    'status',
    'retained',
  );
  const [currency, setCurrency] = useField(OUTCOME_FORM, 'currency', 'USD');
  const [starting, setStarting] = useField(OUTCOME_FORM, 'starting', '');
  const [ending, setEnding] = useField(OUTCOME_FORM, 'ending', '');
  const [wrong, setWrong] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const problem = useId();
  /** The first field that cannot be right, by its place among the inputs, and what to write. */
  const check = (): [field: number, say: string] | null => {
    if (account.trim() === '') return [0, t('Write the ID of the account.')];
    if (start === '' || end <= start) return [2, t('The window must end after it starts.')];
    if (end > today)
      return [2, t('The window cannot end after today in this demo, {0}.', shortDate(today))];
    if (!/^[A-Za-z]{3}$/.test(currency.trim()))
      return [3, t('Write the currency in three letters: USD.')];
    if (!isAmount(starting.trim())) return [4, t('Write the starting MRR with a point: 1250.50.')];
    if (status === 'retained' && !isPaid(ending.trim()))
      return [5, t('Write an amount above zero, with a point: 1250.50.')];
    return null;
  };
  return (
    <form
      ref={form}
      noValidate
      aria-describedby={wrong ? problem : undefined}
      className={styles.part}
      aria-label={t('Record an outcome')}
      onSubmit={(event) => {
        event.preventDefault();
        const found = check();
        setWrong(found?.[1] ?? null);
        if (found) {
          record.reset();
          form.current?.querySelectorAll('input')[found[0]]?.focus();
          return;
        }
        once((done) =>
          saved(
            record.mutateAsync(
              [
                {
                  account_id: account.trim(),
                  window_start: start,
                  window_end: end,
                  observed_on: end,
                  status,
                  currency: currency.trim().toUpperCase(),
                  starting_mrr: starting.trim(),
                  ending_mrr:
                    status === 'unknown'
                      ? null
                      : status === 'churned'
                        ? '0'
                        : ending.trim() || null,
                },
              ],
              { onSettled: done, onSuccess: () => forgetForm(OUTCOME_FORM) },
            ),
          ),
        );
      }}
    >
      <p className={styles.small}>
        <strong>{t(MANUAL_FACTS.title)}</strong> {t(MANUAL_FACTS.body)}
      </p>
      <div className={f.form}>
        <TextField
          label={t('Account ID')}
          value={account}
          onChange={setAccount}
          maxLength={128}
          placeholder={V25_HISTORY ? 'SYN-10002' : 'DEMO-ACC-000001'}
        />
        <DateField label={t('Window starts')} value={start} onChange={setStart} />
        <DateField label={t('Window ends (observed on)')} value={end} onChange={setEnd} />
        <Select
          layout="stacked"
          label={t('Outcome')}
          value={status}
          options={STATUSES.map((value) => ({ value, label: t(FACT_STATUS_LABEL[value]) }))}
          onChange={setStatus}
        />
        <TextField label={t('Currency')} value={currency} onChange={setCurrency} maxLength={3} />
        <TextField
          label={t('Starting MRR')}
          value={starting}
          onChange={setStarting}
          inputMode="decimal"
          maxLength={20}
        />
        {status === 'retained' && (
          <TextField
            label={t('Ending MRR')}
            value={ending}
            onChange={setEnding}
            inputMode="decimal"
            maxLength={20}
          />
        )}
      </div>
      {wrong && (
        <p id={problem} role="alert" className={styles.wrong}>
          {wrong}
        </p>
      )}
      {record.isError && (
        <div role="alert" className={styles.text}>
          <WorkflowRefusal error={record.error} change reason={outcomeReason} />
        </div>
      )}
      <div className={styles.acts}>
        <Button type="submit" variant="primary" aria-disabled={record.isPending}>
          {t('Record the outcome')}
        </Button>
        {record.isSuccess && (
          <span role="status" className={styles.done}>
            {t('Recorded as a manual import.')}
          </span>
        )}
      </div>
    </form>
  );
}
