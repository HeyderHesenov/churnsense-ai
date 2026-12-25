/**
 * What to read before the call: the account's facts, what the rules see, and what to ask.
 * The signals the task was planned on are the API's record of that day; the facts and the
 * rules without a signal are the account's own (``GET /api/v2/accounts/{id}``), and wait
 * for it: a figure that has not arrived is not shown.
 */
import type { ReactNode } from 'react';
import { Link } from '../../../app/router';
import { ErrorState } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import type { AccountDetail, Indicator } from '../../api';
import { STATUS_LABEL } from '../../copy';
import { amount, shortDate } from '../../format';
import { LevelBadge } from '../../parts';
import type { Task, WorkflowStatus } from '../../workflow/api';
import { daysBetween, EvidenceAge } from '../../workflow/parts';
import { SIGNAL_TITLE, type Code } from '../workbench/signals';
import { t } from './messages';
import styles from './Task.module.css';

/** Each rule by what it looks at, for the list of those with nothing to say. */
const RULE: Readonly<Record<Code, string>> = {
  payment_past_due: 'Payment past due',
  renewal_due: 'Renewal date',
  inactivity: 'No recent activity',
  sessions_decline: 'Fewer sessions',
  key_actions_decline: 'Fewer key actions',
  low_active_user_coverage: 'Few seats in use',
};
const CODES = Object.keys(RULE) as Code[];

/** A question for what the rules point at; the last one fits every call. */
const QUESTIONS: readonly (readonly [codes: readonly Code[], question: string])[] = [
  [['payment_past_due'], 'Is something holding up the invoice on your side?'],
  [['renewal_due'], 'What do you need from us before you decide on the renewal?'],
  [
    ['inactivity', 'sessions_decline', 'key_actions_decline'],
    'Has anything changed in how your team works with the product?',
  ],
  [['low_active_user_coverage'], 'Who on your team uses the product today, and who has stopped?'],
  [CODES, 'What is going well, and what is not?'],
];
const ASKED = 3;

/** The signals of the task first, then what else the rules see on the account now. */
function signalsOf(task: Task, account: AccountDetail | undefined): Code[] {
  const now: readonly Indicator[] = account?.assessment.indicators ?? [];
  return [...new Set([...task.evidence.indicators, ...now].map(({ code }) => code))];
}

/** How far the renewal is from the workspace's date, in words. */
function renewal(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days < 0) return t('the renewal date has passed');
  if (days === 0) return t('renews today');
  if (days === 1) return t('renews tomorrow');
  return t('renews in {0} days', days);
}

function Facts({ account, today }: { account: AccountDetail; today: string }) {
  const { mrr, currency, status, renewal_date: date } = account.subscription;
  return (
    <dl className={styles.three}>
      <div>
        <dt>MRR</dt>
        <dd>{amount(mrr, currency)}</dd>
      </div>
      <div>
        <dt>{t('Status')}</dt>
        <dd>{t(STATUS_LABEL[status])}</dd>
      </div>
      <div>
        <dt>{date ? renewal(date, today) : t('Renewal date')}</dt>
        <dd>{date ? shortDate(date) : t('No renewal date')}</dd>
      </div>
    </dl>
  );
}

/** The signals behind the task, their level, their date and how old they are. */
export function Signals({
  codes,
  task,
  status,
  labelledBy,
}: {
  codes: readonly Code[];
  task: Task;
  status: WorkflowStatus;
  labelledBy: string;
}) {
  return (
    <>
      <ul aria-labelledby={labelledBy} className={styles.plain}>
        {codes.map((code) => (
          <li key={code}>{t(SIGNAL_TITLE[code])}</li>
        ))}
      </ul>
      <p className={styles.evidence}>
        <LevelBadge level={task.evidence.account_level} />
        <EvidenceAge
          asOf={task.evidence.assessment_as_of_date}
          today={status.clock.today}
          max={status.evidence_max_age_days}
        />
      </p>
    </>
  );
}

export function Prepare({
  task,
  status,
  account,
  last: before,
  failed,
  onRetry,
}: {
  task: Task;
  status: WorkflowStatus;
  account: AccountDetail | undefined;
  /** What happened last time, when this call follows a talk. */
  last: ReactNode;
  /** The account could not be read; the task still can be worked on. */
  failed: boolean;
  onRetry: () => void;
}) {
  const seen = signalsOf(task, account);
  // A rule that could not be applied has not said "no signal".
  const unread = new Set<Code>(account?.assessment.rules_not_applied.map(({ rule }) => rule));
  const quiet = account ? CODES.filter((code) => !seen.includes(code) && !unread.has(code)) : [];
  const last = QUESTIONS.length - 1;
  const questions = QUESTIONS.filter(
    ([codes], i) => i === last || codes.some((code) => seen.includes(code)),
  ).slice(0, ASKED);
  return (
    <Card titleId="prepare-title">
      <CardHeader id="prepare-title" title={t('Before the call')} focusable />
      {before}
      {account && <Facts account={account} today={status.clock.today} />}
      {failed && (
        <ErrorState inline onRetry={onRetry} focusTo="prepare-title">
          {t('The account’s facts could not be loaded.')}
        </ErrorState>
      )}
      <div className={`${styles.pair} ${styles.part}`}>
        <div>
          <h3 id="seen-title">{t('What the rules see')}</h3>
          <Signals codes={seen} task={task} status={status} labelledBy="seen-title" />
        </div>
        {quiet.length > 0 && (
          <div>
            <h3 id="quiet-title">{t('No signal from')}</h3>
            <ul aria-labelledby="quiet-title" className={styles.plain}>
              {quiet.map((code) => (
                <li key={code}>{t(RULE[code])}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className={styles.part}>
        <h3 id="ask-title">{t('What to ask')}</h3>
        <ul aria-labelledby="ask-title" className={styles.questions}>
          {questions.map(([, question]) => (
            <li key={question}>{t(question)}</li>
          ))}
        </ul>
      </div>
      <div className={styles.ends}>
        <p className={styles.small}>{t('The demo data has no phone numbers.')}</p>
        <AccountLink accountId={task.account_id} />
      </div>
    </Card>
  );
}

export function AccountLink({ accountId }: { accountId: string }) {
  return (
    <Link className={styles.link} to={`/v2/account?id=${encodeURIComponent(accountId)}`}>
      {t('Open the account page')} <span aria-hidden="true">→</span>
    </Link>
  );
}
