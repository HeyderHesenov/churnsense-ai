/**
 * The account's call and its tasks (V2.5, release 1): the button that plans one or opens
 * the open task, and under it every task of the account. All of it is the workspace's: it comes
 * later than the account, and what stands around it keeps its place.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '../../../app/router';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { Disclosure } from '../../../components/ui/Disclosure';
import { cx } from '../../../lib/style';
import type { AccountDetail } from '../../api';
import { shortDate } from '../../format';
import { nameOf } from '../../names';
import { PUBLIC_PARTS } from '../../public/parts';
import {
  useAccountPlaybooks,
  type AccountPlaybooks,
  type WorkflowStatus,
} from '../../workflow/api';
import { MANUAL_ONLY, STATUS_LABEL as TASK_STATUS } from '../../workflow/copy';
import { forgetForm, isUnsaved } from '../../workflow/form/unsaved';
import { EvidenceAge, ServerSentence, StatusBadge } from '../../workflow/parts';
import { inOrder, nearest, openTaskId, type Workspace } from '../../workflow/plan/offer';
import { PLAN_FORM, PlanCall } from '../../workflow/plan/PlanCall';
import { taskAddress } from '../../workflow/taskAddress';
import styles from './Account.module.css';
import { t } from './messages';

const PLAN_ID = 'plan-call';

export function Tasks({ account, workspace }: { account: AccountDetail; workspace: Workspace }) {
  const { absent, status, failed, retry } = workspace;
  // Not before the workspace: a build without the demo's tasks is asked for none.
  const found = useAccountPlaybooks(status ? account.account_id : null);
  // A plan begun and not sent stands open again.
  const [open, setOpen] = useState(() => isUnsaved(PLAN_FORM + account.account_id));
  const [planned, setPlanned] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    document.getElementById(PLAN_ID)?.focus();
  }, []);
  if (absent) return null;
  const data = status ? found.data : undefined;
  const task = data ? openTaskId(data) : null;
  // A call could be planned here, were the data not too old for it.
  const plannable = data !== undefined && task === null && planReason(data) === null;
  const old = data?.evidence.stale ?? false;
  // The form stays until it has said that it planned, also when the task is known before.
  const shown = open && !(planned && task !== null);
  const shared = status?.mode === 'public_demo' && status.workspace === 'shared';
  return (
    <div className={styles.tasks}>
      <p role="status" className="sr">
        {planned && task && t('The call is planned. It waits for a person to approve it.')}
      </p>
      <div
        className={styles.go}
        data-reason={account.assessment.indicators.length === 0 ? '' : undefined}
      >
        {data ? (
          <Offer
            data={data}
            task={task}
            open={shown}
            arrived={planned}
            onOpen={() => {
              setPlanned(false);
              if (shown) forgetForm(PLAN_FORM + account.account_id);
              setOpen(!shown);
            }}
          />
        ) : (
          (failed || (status && found.isError)) && (
            <p className={styles.small}>
              {t('The tasks could not be loaded.')}{' '}
              <button
                type="button"
                onClick={() => {
                  if (failed) retry();
                  else void found.refetch();
                }}
              >
                {t('Try again')}
              </button>
            </p>
          )
        )}
        {shown && status && data && (
          <div className={styles.plan}>
            <PlanCall
              accountId={account.account_id}
              name={nameOf(account.account_name ?? account.account_id)}
              renewal={account.subscription.renewal_date}
              status={status}
              onClose={close}
              onPlanned={() => setPlanned(true)}
            />
          </div>
        )}
      </div>
      <p className={cx(styles.small, styles.say)}>
        <span className={cx(!(old && plannable) && styles.away)}>
          {t(
            'The data is more than {0} {0|day|days} old, so no new task starts from it.',
            status?.evidence.max_age_days ?? 0,
          )}
        </span>
        {PUBLIC_PARTS?.firstPlan && (
          <span className={cx(!(shared && !old && plannable) && styles.away)}>
            {PUBLIC_PARTS.firstPlan()}
          </span>
        )}
      </p>
      <div className={styles.all}>{data && status && <All data={data} status={status} />}</div>
    </div>
  );
}

/** Why no call can be planned from the rules' evidence; null when one can. */
function planReason({ assessed, applicable }: AccountPlaybooks): string | null {
  if (!assessed)
    return t('The rules do not assess this account, so there is nothing to plan from.');
  if (applicable.length === 0) return t('No rule fired, so there is nothing to plan from.');
  return null;
}

function Offer({
  data,
  task,
  open,
  arrived,
  onOpen,
}: {
  data: AccountPlaybooks;
  task: string | null;
  open: boolean;
  /** Planned here a moment ago: the way to it takes the focus of the form. */
  arrived: boolean;
  onOpen: () => void;
}) {
  const link = useRef<HTMLSpanElement>(null);
  const focus = arrived && task !== null;
  useEffect(() => {
    if (focus) link.current?.querySelector('a')?.focus();
  }, [focus]);
  if (task !== null) {
    const next = nearest(data.tasks);
    return (
      <span ref={link}>
        <ButtonLink variant="secondary" to={taskAddress(task)}>
          {next?.next_call_on
            ? t('Call {0}', shortDate(next.next_call_on))
            : next
              ? t('Task: {0}', t(TASK_STATUS[next.status]))
              : t('Open task')}
          <span aria-hidden="true">→</span>
        </ButtonLink>
      </span>
    );
  }
  const reason = planReason(data);
  if (reason !== null) return <p className={styles.small}>{reason}</p>;
  // Too old to plan from: the line below the button's place says so.
  if (data.evidence.stale) return null;
  return (
    <Button id={PLAN_ID} variant="secondary" aria-expanded={open} onClick={onOpen}>
      {t('Plan a call')}
    </Button>
  );
}

function All({ data, status }: { data: AccountPlaybooks; status: WorkflowStatus }) {
  const { tasks, tasks_total: total, evidence } = data;
  return (
    <Disclosure summary={t('All tasks of this account ({0})', total)}>
      <div className={styles.allBody}>
        {tasks.length === 0 ? (
          <p>{t('This account has no tasks yet.')}</p>
        ) : (
          <ul aria-label={t('Tasks for this account')}>
            {tasks.map((task) => (
              <li key={task.task_id}>
                <Link to={taskAddress(task.task_id)}>
                  <ServerSentence text={task.playbook.title} />
                </Link>
                <span>
                  <StatusBadge status={task.status} />{' '}
                  {t('proposed {0}', shortDate(task.created.at.slice(0, 10)))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {total > tasks.length && (
          <p>{t('The newest {0} of {1} tasks are shown.', tasks.length, total)}</p>
        )}
        {data.applicable.length > 0 && <p>{t('Playbooks that apply')}</p>}
        {data.applicable.length > 0 && (
          <dl aria-label={t('Playbooks that apply')}>
            {inOrder(data.applicable).map(({ playbook }) => (
              <div key={playbook.playbook_id}>
                <dt>
                  <ServerSentence text={playbook.title} />
                </dt>
                <dd>
                  <ServerSentence text={playbook.description} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p>
          <strong>{t(MANUAL_ONLY.title)}</strong> {t(MANUAL_ONLY.body)}
        </p>
        {data.assessed && (
          <EvidenceAge
            asOf={evidence.as_of_date}
            today={status.clock.today}
            max={evidence.max_age_days}
          />
        )}
      </div>
    </Disclosure>
  );
}
