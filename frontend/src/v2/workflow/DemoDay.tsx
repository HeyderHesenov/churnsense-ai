/**
 * The end of a page that lives by the workspace (Actions and Measure; V2.5, release 1): whose
 * workspace it is and what it never does, which day it is in the demo, and the ways to skip
 * ahead and to begin again.
 *
 * It stands once the page above it does: every read of the workflow that the page began has
 * been answered, so that no late one pushes it down under a hand.
 */
import { useIsFetching, useQueryClient, type Query } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { V2_PUBLIC } from '../flag';
import { longDate, shortDate } from '../format';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import { useSkipAhead, workflowKeys, type WorkflowStatus } from './api';
import { MAX_SKIP_DAYS } from './copy';
import styles from './DemoDay.module.css';
import { t } from './messages';
import { addDays, LocalNote, personName, unanswered, WorkflowRefusal } from './parts';

const STEPS = [1, 7, 30] as const;

const AWAITED = {
  queryKey: workflowKeys.all,
  predicate: (query: Query) => query.state.status === 'pending',
};

/** Whether the page has stood once: a read that comes later is one its reader asked for. */
export function useStands(): boolean {
  const client = useQueryClient();
  const awaited = useIsFetching(AWAITED);
  const [stands, setStands] = useState(false);
  useEffect(() => {
    // Asked anew, once the page above has sent what the last answer let it send.
    const timer = setTimeout(() => {
      if (client.isFetching(AWAITED) === 0) setStands(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [client, awaited]);
  return stands;
}

export function DemoDay({ status }: { status: WorkflowStatus }) {
  const stands = useStands();
  const skip = useSkipAhead();
  const [other, setOther] = useState(false);
  const form = useId();
  const { clock, evidence, principal } = status;
  // Set by the press itself: the second one of a double press comes before the page is drawn
  // again, when the first is not yet known to be on its way.
  const busy = useRef(false);
  const ahead = (days: number) => {
    if (busy.current) return;
    busy.current = true;
    skip.mutate(
      { days, from_day: clock.today },
      {
        onSettled: () => {
          busy.current = false;
        },
      },
    );
  };
  // The answer was lost, and the day as read again shows that the date has moved.
  const asked = skip.variables;
  const moved =
    unanswered(skip.error) &&
    asked !== undefined &&
    clock.today >= addDays(asked.from_day, asked.days);
  return (
    <footer className={styles.end} hidden={!stands}>
      <p className={styles.small}>
        <strong>{t(COPY.actingAs, personName(principal))}</strong>{' '}
        {t(
          'ChurnSense sends nothing to a customer, and no work starts before a person approves the task.',
        )}
      </p>
      {!V2_PUBLIC && <LocalNote />}
      <section aria-label={t('Time in this demo')} className={styles.strip}>
        {/* A status: a new day is read out, wherever the focus is. */}
        <p role="status">
          {t.rich('Today in this demo: {0}', <strong key="d">{shortDate(clock.today)}</strong>)}
        </p>
        <div role="group" aria-label={t('Skip ahead in time')} className={styles.steps}>
          <span>{t('Skip ahead')}</span>
          {STEPS.map((days) => (
            // Not disabled while the date moves: a disabled button would lose the focus.
            <Button
              key={days}
              variant="quiet"
              aria-disabled={skip.isPending}
              onClick={() => ahead(days)}
            >
              {t('{0} {0|day|days}', days)}
            </Button>
          ))}
          <Button
            variant="quiet"
            aria-expanded={other}
            aria-controls={form}
            onClick={() => setOther(!other)}
          >
            {t('another number')}
          </Button>
        </div>
        {PUBLIC_PARTS?.WorkspaceSlot && (
          <PUBLIC_PARTS.WorkspaceSlot status={status} line={PUBLIC_PARTS.firstPlan?.()} />
        )}
        <div id={form} hidden={!other} className={styles.wide}>
          {other && <OtherNumber busy={skip.isPending} onSkip={ahead} />}
        </div>
        {skip.isError && !moved && (
          <div role="alert" className={styles.wide}>
            <WorkflowRefusal error={skip.error} />
          </div>
        )}
        <p className={`${styles.small} ${styles.wide}`}>
          {t(
            'What comes of a call or an experiment is seen only weeks later. Skip ahead to see it without waiting.',
          )}
        </p>
        {clock.today > evidence.as_of_date && (
          <p className={`${styles.small} ${styles.wide}`}>
            {t(COPY.dataStays, longDate(evidence.as_of_date), evidence.age_days)}
          </p>
        )}
      </section>
    </footer>
  );
}

/** Any number of days, up to what the API moves at once. */
function OtherNumber({ busy, onSkip }: { busy: boolean; onSkip: (days: number) => void }) {
  const [days, setDays] = useState('');
  const field = useId();
  return (
    <form
      className={styles.other}
      onSubmit={(event) => {
        event.preventDefault();
        onSkip(Number(days));
      }}
    >
      <label htmlFor={field}>{t('Days, 1 to {0}', MAX_SKIP_DAYS)}</label>
      <input
        id={field}
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_SKIP_DAYS}
        step={1}
        required
        value={days}
        onChange={(event) => setDays(event.target.value)}
      />
      <Button type="submit" aria-disabled={busy}>
        {t('Skip ahead')}
      </Button>
    </form>
  );
}
