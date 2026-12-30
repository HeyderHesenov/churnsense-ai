/** One outcome written by hand: every field is the person's; the server checks them all. */
import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Field';
import { useRecordFacts } from '../../workflow/api';
import { FACT_STATUS_LABEL, MANUAL_FACTS } from '../../workflow/copy';
import { useOnce } from '../../workflow/once';
import { addDays, DateField, TextField, WorkflowRefusal } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';
import { t } from './messages';
import styles from './Page.module.css';

const STATUSES = ['retained', 'churned', 'unknown'] as const;

export function RecordOutcome({ today }: { today: string }) {
  const record = useRecordFacts();
  const once = useOnce();
  const [account, setAccount] = useState('');
  const [start, setStart] = useState(addDays(today, -30));
  const [end, setEnd] = useState(today);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('retained');
  const [currency, setCurrency] = useState('USD');
  const [starting, setStarting] = useState('');
  const [ending, setEnding] = useState('');
  return (
    <form
      className={styles.part}
      aria-label={t('Record an outcome')}
      onSubmit={(event) => {
        event.preventDefault();
        once((done) =>
          record.mutate(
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
                  status === 'unknown' ? null : status === 'churned' ? '0' : ending.trim() || null,
              },
            ],
            { onSettled: done },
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
          placeholder="DEMO-ACC-000001"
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
      {record.isError && (
        <div role="alert" className={styles.text}>
          <WorkflowRefusal error={record.error} />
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
