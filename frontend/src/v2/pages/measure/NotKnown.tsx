/**
 * The accounts of an experiment whose outcome is due and not known, and what a person found
 * out about each. The API lists them without their arm and without saying whether an outcome
 * was recorded as unknown or never recorded: either could tell the arm, so the page has
 * nothing to hide.
 *
 * Both answers take two steps, alike, and a mistake is corrected under Outcomes. The ending
 * MRR of an account that stayed is the person's to write; it is never filled in for them,
 * because it goes into GRR and NRR.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ErrorState, Skeleton } from '../../../components/ui/States';
import { amount, shortDate } from '../../format';
import { nameOf as named } from '../../names';
import {
  NOT_KNOWN_SHOWN,
  useNotKnown,
  useRecordNotKnown,
  type KnownStatus,
  type NotKnownAccount,
} from '../../workflow/api';
import { FACT_STATUS_LABEL } from '../../workflow/copy';
import { useOnce } from '../../workflow/once';
import { unanswered, WorkflowRefusal } from '../../workflow/parts';
import { t } from './messages';
import styles from './Measure.module.css';

const ANSWERS = ['retained', 'churned'] as const satisfies readonly KnownStatus[];
const SAVE = { retained: 'Save as retained', churned: 'Save as churned' } as const;
const nameOf = (account: NotKnownAccount) => named(account.account_name ?? account.account_id);

export function NotKnown({
  trialId,
  version,
  due,
  onShown,
}: {
  trialId: string;
  version: number;
  /** How many there are, by the analysis on the page. */
  due: number;
  /** Told when the accounts are on the page and when they are not: an arm's figures hide then. */
  onShown?: (shown: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<{ account: NotKnownAccount; status: KnownStatus } | null>(
    null,
  );
  const [said, setSaid] = useState<{ name: string; status: KnownStatus } | null>(null);
  const list = useNotKnown(trialId, version, open);
  const record = useRecordNotKnown();
  const once = useOnce();
  /**
   * One ID for each account, however its form is changed or opened again: an account's outcome
   * is recorded here once, so a second try after a lost answer can never be another record.
   */
  const ids = useRef(new Map<string, string>());
  const message = useRef<HTMLParagraphElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const listId = useId();

  const left = open && list.data ? list.data.total : due;
  const listed = open && left > 0;
  useLayoutEffect(() => onShown?.(listed), [onShown, listed]);
  // The answer was lost, and the list as read again no longer has the account.
  const gone =
    asked !== null &&
    record.isError &&
    list.data !== undefined &&
    !list.data.rows.some((row) => row.account_id === asked.account.account_id);
  const found = gone && unanswered(record.error);
  useEffect(() => {
    if (said ?? found) message.current?.focus();
  }, [said, found]);
  useEffect(() => {
    if (record.isError && !found) problem.current?.focus();
  }, [record.isError, record.failureReason, found]);

  const ask = (account: NotKnownAccount, status: KnownStatus) => {
    if (record.isPending) return; // what is being sent is not changed under it
    record.reset();
    setSaid(null);
    setAsked((was) =>
      was?.account.account_id === account.account_id && was.status === status
        ? null
        : { account, status },
    );
  };
  const save = (account: NotKnownAccount, status: KnownStatus, ending: string) => {
    const id = ids.current.get(account.account_id) ?? crypto.randomUUID();
    ids.current.set(account.account_id, id);
    once((done) =>
      record.mutate(
        {
          trialId,
          version,
          body: { request_id: id, account_id: account.account_id, status, ending_mrr: ending },
        },
        {
          onSettled: done,
          onSuccess: () => {
            setAsked(null);
            setSaid({ name: nameOf(account), status });
          },
        },
      ),
    );
  };

  const refusal = record.isError && !found && (
    <div ref={problem} role="alert" tabIndex={-1} className={styles.say}>
      {unanswered(record.error) ? (
        t(
          'No answer came back, so this may already be saved. Save it again: the same outcome is never written twice.',
        )
      ) : (
        <WorkflowRefusal error={record.error} />
      )}
    </div>
  );
  if (due === 0 && !open && !said) return null;
  return (
    <div className={styles.notKnown}>
      {left > 0 && (
        <div className={styles.opener}>
          <Button
            variant="secondary"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            onClick={() => {
              if (record.isPending) return;
              record.reset();
              setAsked(null);
              setSaid(null);
              setOpen(!open);
            }}
          >
            {t(open ? 'Close the list' : 'Record the unknown outcomes')}
          </Button>
          <span className={styles.small}>
            {t('Whether an account stayed is usually seen from its payments.')}
          </span>
        </div>
      )}
      {(open || said) && (
        <p ref={message} role="status" tabIndex={-1} className={styles.say}>
          {said &&
            `${t('Recorded for {0}: {1}.', said.name, t(FACT_STATUS_LABEL[said.status]).toLowerCase())} `}
          {found && `${t('The outcome of {0} is recorded.', nameOf(asked.account))} `}
          {left === 0
            ? t('No account without a known outcome is left.')
            : `${t('{0} {0|account|accounts} without a known outcome.', left)} ${
                left > NOT_KNOWN_SHOWN
                  ? `${t('The first 6 are shown, and a recorded one makes room for the next.')} `
                  : ''
              }${t('The arm is not shown, so that it cannot influence the answer.')} ${t('The arms’ figures are hidden while this list is open, so that they do not tell an arm either.')}`}
        </p>
      )}
      {gone && refusal}
      {open && (
        // There before the list is: the button above says that it controls it.
        <div id={listId} className={styles.list}>
          {list.isPending ? (
            <Skeleton
              label={t('Loading the accounts…')}
              rows={Math.min(due, NOT_KNOWN_SHOWN)}
              className={styles.wait}
            />
          ) : list.data === undefined ? (
            <ErrorState inline onRetry={() => void list.refetch()} focusTo="trials-title">
              <WorkflowRefusal error={list.error} />
            </ErrorState>
          ) : (
            list.data.rows.length > 0 && (
              <ul aria-label={t('Accounts without a known outcome')}>
                {list.data.rows.map((account) => {
                  const status =
                    asked?.account.account_id === account.account_id ? asked.status : null;
                  return (
                    <li key={account.account_id}>
                      <span className={styles.who} translate="no">
                        <strong>{nameOf(account)}</strong>
                        <small>{account.account_id}</small>
                      </span>
                      <span className={styles.answers}>
                        {ANSWERS.map((value) => (
                          <Button
                            key={value}
                            variant="secondary"
                            aria-label={`${t(FACT_STATUS_LABEL[value])}: ${nameOf(account)}`}
                            aria-expanded={status === value}
                            onClick={() => ask(account, value)}
                          >
                            {t(FACT_STATUS_LABEL[value])}
                          </Button>
                        ))}
                      </span>
                      {status !== null && (
                        <Answer
                          key={status}
                          account={account}
                          status={status}
                          pending={record.isPending}
                          onSave={(ending) => save(account, status, ending)}
                          onCancel={() => ask(account, status)}
                        >
                          {refusal}
                        </Answer>
                      )}
                    </li>
                  );
                })}
              </ul>
            )
          )}
        </div>
      )}
    </div>
  );
}

/** The second step of one answer: the MRR of an account that stayed, or that it is now zero. */
function Answer({
  account,
  status,
  pending,
  onSave,
  onCancel,
  children,
}: {
  account: NotKnownAccount;
  status: KnownStatus;
  pending: boolean;
  onSave: (ending: string) => void;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  const [ending, setEnding] = useState('');
  const [wrong, setWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const problem = useId();
  const retained = status === 'retained';
  const end = shortDate(account.window_end);
  // The buttons above opened this: focus goes to what it asks, or to what it says.
  useEffect(() => {
    (field.current ?? form.current)?.focus();
  }, []);
  return (
    <form
      ref={form}
      noValidate
      tabIndex={-1}
      aria-label={`${t(FACT_STATUS_LABEL[status])}: ${nameOf(account)}`}
      className={styles.answer}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const written = ending.trim();
        if (retained && !(/^\d[\d.]*$/.test(written) && Number(written) > 0)) {
          setWrong(true);
          field.current?.focus();
        } else onSave(retained ? written : '0');
      }}
    >
      <p className={styles.say}>
        {t(
          'MRR on {0}: {1}',
          shortDate(account.window_start),
          amount(account.starting_mrr, account.currency),
        )}
      </p>
      {retained ? (
        <>
          <label className={styles.field}>
            {t('MRR on {0}, in {1}', end, account.currency)}
            <input
              ref={field}
              value={ending}
              inputMode="decimal"
              maxLength={20}
              autoComplete="off"
              required
              aria-invalid={wrong}
              aria-describedby={wrong ? problem : undefined}
              onChange={(event) => {
                setWrong(false);
                setEnding(event.target.value);
              }}
            />
          </label>
          {wrong ? (
            <p id={problem} role="alert" className={styles.error}>
              {t('Write an amount above zero, with a point: 1250.50.')}
            </p>
          ) : (
            <p className={styles.small}>
              {t('Write its MRR on {0}, also when nothing had changed by then.', end)}
            </p>
          )}
        </>
      ) : (
        <p className={styles.say}>{t('Its MRR on {0} is recorded as zero.', end)}</p>
      )}
      {children}
      <div className={styles.opener}>
        <Button type="submit" variant="primary" disabled={pending}>
          {t(SAVE[status])}
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => {
            // The form goes: focus returns to the button that opened it.
            form.current
              ?.closest('li')
              ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
              ?.focus();
            onCancel();
          }}
        >
          {t('Cancel')}
        </Button>
        <span className={styles.small}>
          {t('A mistake can be corrected later, under Outcomes.')}
        </span>
      </div>
    </form>
  );
}
