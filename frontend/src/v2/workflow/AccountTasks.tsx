/**
 * An account's retention tasks, on its page: the playbooks that apply to its
 * current signals (the API decides which, from the M2 assessment), a proposal
 * for one of them, and the account's tasks so far. A proposal names the
 * account, the playbook and, if chosen, an assignee and a due date: the
 * evidence, the status, the proposer and the time are the server's.
 */
import { useState } from 'react';
import { ApiError } from '../../api/client';
import { Link } from '../../app/router';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { Card, CardHeader } from '../../components/ui/Surface';
import { count, shortDate } from '../format';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import styles from '../V2.module.css';
import {
  usePropose,
  useAccountPlaybooks,
  useWorkflowStatus,
  type ApplicablePlaybook,
  type DemoPerson,
  type WorkflowStatus,
} from './api';
import { MANUAL_ONLY } from './copy';
import { t } from './messages';
import {
  DateField,
  EvidenceAge,
  personName,
  ServerSentence,
  StaleEvidenceNote,
  StatusBadge,
  WithWorkflow,
  WorkflowRefusal,
} from './parts';
import f from './Workflow.module.css';

const NOBODY = 'none';

/**
 * An account's tasks. In the public demo they are in the workspace of the visitor's
 * session, so the account page - a stateless read - starts none by itself: the visitor
 * asks to see them, and only then is a session asked for.
 */
export function AccountTasks({ accountId }: { accountId: string }) {
  const [shown, setShown] = useState(false);
  const offer = PUBLIC_PARTS?.accountTasks;
  if (!offer || shown) return <Tasks accountId={accountId} />;
  return (
    <Card titleId="account-tasks-title">
      <CardHeader id="account-tasks-title" title={t(offer.title)} subtitle={t(offer.subtitle)} />
      <div className={styles.stack}>
        <p className={styles.muted}>{t(offer.body)}</p>
        <div>
          <Button size="sm" variant="secondary" onClick={() => setShown(true)}>
            {t(offer.show)}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Tasks({ accountId }: { accountId: string }) {
  const status = useWorkflowStatus();
  // The preview without its workflow switch answers 404: the account page is then as M2 left it.
  if (status.error instanceof ApiError && status.error.status === 404) return null;
  return (
    <Card titleId="account-tasks-title">
      <CardHeader
        id="account-tasks-title"
        title={t('Retention tasks')}
        subtitle={t(COPY.accountTasksSubtitle)}
      />
      <WithWorkflow>{(status) => <Body accountId={accountId} status={status} />}</WithWorkflow>
    </Card>
  );
}

function Body({ accountId, status }: { accountId: string; status: WorkflowStatus }) {
  const found = useAccountPlaybooks(accountId);
  if (found.isPending) return <p className={styles.muted}>{t('Loading the playbooks…')}</p>;
  if (found.isError) {
    if (found.error instanceof ApiError && found.error.status === 404) return null;
    return <WorkflowRefusal error={found.error} />;
  }
  const { applicable, tasks, evidence } = found.data;
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        <strong>{t(MANUAL_ONLY.title)}</strong> {t(MANUAL_ONLY.body)}
      </p>
      {found.data.assessed && (
        <EvidenceAge
          asOf={evidence.as_of_date}
          today={status.clock.today}
          max={evidence.max_age_days}
        />
      )}
      {evidence.stale && <StaleEvidenceNote max={evidence.max_age_days} />}
      {applicable.length === 0 ? (
        <p className={styles.body}>
          {found.data.assessed
            ? t('No playbook applies: the rules found no attention or watch signal.')
            : t('No playbook applies: the rules do not assess this account.')}
        </p>
      ) : (
        <ul aria-label={t('Playbooks that apply')} className={f.options}>
          {applicable.map((option) => (
            <li key={option.playbook.playbook_id} className={f.option}>
              <Proposal
                accountId={accountId}
                option={option}
                assignees={status.assignees}
                today={status.clock.today}
                stale={evidence.stale}
              />
            </li>
          ))}
        </ul>
      )}
      {tasks.length > 0 && (
        <div className={styles.stack}>
          <p className={styles.legend}>{t('Tasks for this account')}</p>
          {found.data.tasks_total > tasks.length && (
            <p className={styles.muted}>
              {t(
                'The newest {0} of the account’s {1} tasks are shown. Each playbook’s open task is found among all of them.',
                count(tasks.length),
                count(found.data.tasks_total),
              )}
            </p>
          )}
          <ul aria-label={t('Tasks for this account')} className={f.timeline}>
            {tasks.map((task) => (
              <li key={task.task_id}>
                <span className={styles.row}>
                  <StatusBadge status={task.status} />
                  <ServerSentence text={task.playbook.title} />
                  <span className={styles.muted}>
                    {t('proposed {0}', shortDate(task.created.at.slice(0, 10)))}
                  </span>
                  <ButtonLink
                    size="xs"
                    variant="ghost"
                    to={`/v2/actions?task=${encodeURIComponent(task.task_id)}`}
                  >
                    {t('Open task')}
                  </ButtonLink>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Proposal({
  accountId,
  option,
  assignees,
  today,
  stale,
}: {
  accountId: string;
  option: ApplicablePlaybook;
  assignees: readonly DemoPerson[];
  today: string;
  stale: boolean;
}) {
  const propose = usePropose();
  const [assignee, setAssignee] = useState<string>(NOBODY);
  const [due, setDue] = useState('');
  const { playbook, evidence, open_task_id: openTask } = option;
  return (
    <>
      <div className={styles.row}>
        <span className={styles.strong}>
          <ServerSentence text={playbook.title} />
        </span>
        <span className={f.codes} aria-label={t('Signals behind it')}>
          {evidence.trigger_codes.map((code) => (
            <span key={code} className={f.code} translate="no">
              {code}
            </span>
          ))}
        </span>
      </div>
      <p className={styles.body}>
        <ServerSentence text={playbook.description} />
      </p>
      {openTask ? (
        <div className={styles.row}>
          <span className={styles.muted}>{t('An open task from this playbook exists.')}</span>
          <ButtonLink
            size="xs"
            variant="secondary"
            to={`/v2/actions?task=${encodeURIComponent(openTask)}`}
          >
            {t('Open task')}
          </ButtonLink>
        </div>
      ) : stale ? (
        <p className={styles.muted}>
          {t('No task is proposed on stale evidence. Newer evidence is needed first.')}
        </p>
      ) : (
        <form
          className={f.form}
          onSubmit={(event) => {
            event.preventDefault();
            propose.mutate({
              account_id: accountId,
              playbook_id: playbook.playbook_id,
              assignee_id: assignee === NOBODY ? null : assignee,
              due_date: due || null,
            });
          }}
        >
          <Select
            layout="stacked"
            label={t('Assignee (optional)')}
            value={assignee}
            options={[
              { value: NOBODY, label: t('Nobody yet') },
              ...assignees.map((p) => ({ value: p.member_id, label: personName(p) })),
            ]}
            onChange={setAssignee}
          />
          <DateField label={t('Due date (optional)')} value={due} min={today} onChange={setDue} />
          <Button type="submit" size="sm" variant="primary" disabled={propose.isPending}>
            {t('Propose a task')}
          </Button>
          {propose.isError && (
            <span role="alert" className={f.formWide}>
              <WorkflowRefusal error={propose.error} />
            </span>
          )}
        </form>
      )}
      {propose.isSuccess && (
        <p role="status" className={f.done}>
          {t('Task proposed. It waits for a person to approve it.')}{' '}
          <Link
            className={f.inlineLink}
            to={`/v2/actions?task=${encodeURIComponent(propose.data.task.task_id)}`}
          >
            {t('Open task')}
          </Link>
        </p>
      )}
    </>
  );
}
