/**
 * What was observed of the account after a completed task, as an order in time and nothing
 * more: the outcomes linked to it, those that can be linked, and how many cannot.
 */
import { Button, ButtonLink } from '../../../components/ui/Button';
import { ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { amount, shortDate } from '../../format';
import {
  useLink,
  type LinkCandidates,
  type Task,
  type useLinkCandidates,
} from '../../workflow/api';
import { FACT_STATUS_LABEL, SOURCE_LABEL, TEMPORAL_LINK } from '../../workflow/copy';
import { useOnce } from '../../workflow/once';
import { WorkflowRefusal } from '../../workflow/parts';
import { t } from './messages';
import styles from './Task.module.css';

export function Afterwards({
  task,
  found,
}: {
  task: Task;
  found: ReturnType<typeof useLinkCandidates>;
}) {
  return (
    <Card titleId="after-title">
      <CardHeader id="after-title" title={t('What happened afterwards')} focusable />
      {found.isPending ? (
        <Skeleton label={t('Loading the task')} rows={2} />
      ) : found.isError ? (
        <ErrorState inline onRetry={() => void found.refetch()} focusTo="after-title">
          {t('The task could not be loaded.')}
        </ErrorState>
      ) : (
        <Outcomes task={task} found={found.data} />
      )}
      {!found.isPending && (
        <ButtonLink to="/v2/measure?tab=outcomes" className={styles.start}>
          {t('Record an outcome')} <span aria-hidden="true">→</span>
        </ButtonLink>
      )}
    </Card>
  );
}

function Outcomes({
  task,
  found: { candidates, linked, not_linkable: refused },
}: {
  task: Task;
  found: LinkCandidates;
}) {
  const link = useLink();
  const once = useOnce();
  const none = candidates.length + linked.length + refused.length === 0;
  return (
    <>
      {linked.length > 0 && (
        <ol aria-label={t('Linked outcomes')} className={styles.history}>
          {task.completed && (
            <li>
              <time dateTime={task.completed.at}>{shortDate(task.completed.at.slice(0, 10))}</time>
              <span>{t('The task was completed')}</span>
            </li>
          )}
          {linked.map((a) => (
            <li key={a.association_id}>
              <time dateTime={a.window_end}>{shortDate(a.window_end)}</time>
              <span>
                {t(
                  'Outcome observed: {0}, window {1} to {2}',
                  t(FACT_STATUS_LABEL[a.outcome_status]),
                  shortDate(a.window_start),
                  shortDate(a.window_end),
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {candidates.length > 0 && (
        <ul aria-label={t('Outcomes that can be linked')} className={styles.outcomes}>
          {candidates.map(({ outcome: fact }) => (
            <li key={fact.outcome_id}>
              <strong>{t(FACT_STATUS_LABEL[fact.status])}</strong>
              <span>
                {t(
                  'Window {0} to {1}, observed {2}',
                  shortDate(fact.window_start),
                  shortDate(fact.window_end),
                  shortDate(fact.observed_on),
                )}
              </span>
              <span>
                {t(
                  'MRR {0} → {1}',
                  amount(fact.starting_mrr, fact.currency),
                  fact.ending_mrr === null ? '—' : amount(fact.ending_mrr, fact.currency),
                )}
              </span>
              <span>{t(SOURCE_LABEL[fact.provenance.source_system])}</span>
              <Button
                size="xs"
                aria-disabled={link.isPending}
                onClick={() =>
                  once((done) =>
                    link.mutate(
                      { taskId: task.task_id, factId: fact.outcome_id },
                      {
                        onSettled: done,
                        // The outcome moves to the linked ones, and its button goes with it.
                        onSuccess: () => document.getElementById('after-title')?.focus(),
                      },
                    ),
                  )
                }
              >
                {t('Link as an order in time')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {refused.length > 0 && (
        <p className={styles.say}>
          {t('{0} {0|outcome|outcomes} of this account cannot be linked.', refused.length)}
        </p>
      )}
      {linked.length > 0 && (
        <p className={styles.say}>
          {t('This is an order in time. It does not show that the call changed anything.')}
        </p>
      )}
      {candidates.length > 0 && <p className={styles.say}>{t(TEMPORAL_LINK.body)}</p>}
      {none && (
        <p className={styles.say}>
          {t(
            'No outcome of this account has been recorded since the task was completed. What was said on the call is not an outcome: whether the account stays is seen later.',
          )}
        </p>
      )}
      {link.isError && (
        <div role="alert" className={styles.say}>
          <WorkflowRefusal error={link.error} change />
        </div>
      )}
    </>
  );
}
