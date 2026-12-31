/**
 * Measure, third part: what became of each account in a window, as recorded. A person adds an
 * outcome, or corrects one with a reason: the first record and every correction stay below it.
 * And beside the outcomes, the tasks that were completed before them.
 */
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../api/client';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { InfoNote } from '../../../components/ui/InfoNote';
import { Pagination } from '../../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { Link } from '../../../app/router';
import { amount, shortDate } from '../../format';
import { nameOf } from '../../names';
import {
  useAssociations,
  useCorrectFact,
  useFacts,
  type CorrectionAsked,
  type FactCorrection,
  type FactPage,
  type FactRow,
} from '../../workflow/api';
import { FACT_STATUS_LABEL, SOURCE_LABEL, TEMPORAL_LINK } from '../../workflow/copy';
import { useOnce } from '../../workflow/once';
import { forgetForm, isUnsaved } from '../../workflow/form/unsaved';
import { ServerSentence, unanswered, WorkflowRefusal } from '../../workflow/parts';
import { taskAddress } from '../../workflow/taskAddress';
import { Correct } from './Correct';
import { Corrections } from './Corrections';
import { ListedOf } from './ListedOf';
import { t } from './messages';
import styles from './Page.module.css';
import { OUTCOME_FORM, RecordOutcome } from './RecordOutcome';

export function Outcomes({
  today,
  page,
  people,
  onPage,
}: {
  today: string;
  page: number;
  people: ReadonlyMap<string, string>;
  onPage: (page: number) => void;
}) {
  const facts = useFacts(page);
  // Asked for at once, and shown once the records above it are answered: how high a record is
  // is not known before, and what stands on the page does not move.
  const links = useAssociations();
  const [recording, setRecording] = useState(() => isUnsaved(OUTCOME_FORM));
  return (
    <div className={styles.part}>
      <Card titleId="facts-title" variant="flush">
        <div className={styles.cardHead}>
          <CardHeader
            id="facts-title"
            focusable
            title={t('Recorded outcomes')}
            subtitle={
              facts.data
                ? t('{0} {0|record|records}, newest window first', facts.data.total)
                : t('Recorded by account')
            }
            aside={
              <Button
                aria-expanded={recording}
                aria-controls="record-outcome"
                onClick={() => {
                  if (recording) forgetForm(OUTCOME_FORM);
                  setRecording(!recording);
                }}
              >
                {t(recording ? 'Close the form' : 'Record an outcome')}
              </Button>
            }
          />
        </div>
        <div id="record-outcome" hidden={!recording} className={styles.cardPart}>
          {recording && <RecordOutcome today={today} />}
        </div>
        {facts.isError && (
          <div className={styles.cardPart}>
            <ErrorState inline onRetry={() => void facts.refetch()} focusTo="facts-title">
              <WorkflowRefusal error={facts.error} />
            </ErrorState>
          </div>
        )}
        {facts.data ? (
          facts.data.total === 0 ? (
            <EmptyState title={t('No outcome is recorded yet')}>
              {t('Record one here, or generate synthetic outcomes for an experiment.')}
            </EmptyState>
          ) : (
            <>
              <Records
                key={facts.data.page}
                facts={facts.data}
                waiting={facts.isPlaceholderData}
                people={people}
              />
              <div className={styles.pages}>
                <Pagination
                  page={facts.data.page}
                  pages={facts.data.pages}
                  onPage={onPage}
                  note={t(
                    '{0} {0|record|records} shown of {1}',
                    facts.data.rows.length,
                    facts.data.total,
                  )}
                />
              </div>
            </>
          )
        ) : (
          !facts.isError && (
            <div className={styles.cardPart}>
              <Skeleton label={t('Loading the outcomes…')} rows={10} rowHeight={58} />
            </div>
          )
        )}
      </Card>
      {!facts.isPending && <Links links={links} />}
    </div>
  );
}

/** What was sent, and how many corrections its writer had seen. */
interface Asked {
  row: FactRow;
  seen: number;
  sent?: CorrectionAsked;
}

/** Refused for what the record says by now: the page shows that before another press. */
const isOutdated = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'outcome_changed' || error.code === 'nothing_to_correct');

function Records({
  facts,
  waiting,
  people,
}: {
  facts: FactPage;
  waiting: boolean;
  people: ReadonlyMap<string, string>;
}) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const correct = useCorrectFact();
  const once = useOnce();
  /** One ID for one content: sent again after a lost answer, it is never a second correction. */
  const ids = useRef(new Map<string, string>());
  const message = useRef<HTMLParagraphElement>(null);
  const correctionsOf = (row: FactRow): readonly FactCorrection[] =>
    facts.corrections.filter((c) => c.outcome_id === row.outcome_id);

  // The answer was lost, and the record as read again has the correction as its last one.
  const latest = asked && correctionsOf(asked.row).at(-1);
  const arrived =
    asked?.sent !== undefined &&
    unanswered(correct.error) &&
    latest !== undefined &&
    latest !== null &&
    latest.sequence > asked.seen &&
    latest.status === asked.sent.status &&
    latest.reason === asked.sent.reason &&
    Number(latest.ending_mrr) === Number(asked.sent.ending_mrr);
  if (arrived) {
    setSaid(asked.row.outcome_id);
    setAsked(null);
    correct.reset();
  }
  useEffect(() => {
    if (said) message.current?.focus();
  }, [said]);

  const toggle = (row: FactRow) => {
    if (correct.isPending) return; // what is being sent is not changed under it
    correct.reset();
    setSaid(null);
    setAsked(
      asked?.row.outcome_id === row.outcome_id ? null : { row, seen: correctionsOf(row).length },
    );
  };
  const save = (
    row: FactRow,
    content: Omit<CorrectionAsked, 'request_id' | 'corrections_seen'>,
  ) => {
    if (!asked) return;
    // Refused because of a later correction: that one is on the page now, so it is seen. Any
    // other refusal (busy, too many requests) said nothing of the record.
    const seen = isOutdated(correct.error) ? correctionsOf(row).length : asked.seen;
    const key = JSON.stringify([row.outcome_id, seen, content]);
    const id = ids.current.get(key) ?? crypto.randomUUID();
    ids.current.set(key, id);
    const body = { ...content, request_id: id, corrections_seen: seen };
    once((done) => {
      setAsked({ row, seen, sent: body });
      correct.mutate(
        { factId: row.outcome_id, body },
        {
          onSettled: done,
          onSuccess: () => {
            setAsked(null);
            setSaid(row.outcome_id);
          },
        },
      );
    });
  };

  const names = ['Account', 'Outcome', 'Starting MRR', 'Ending MRR', 'Window', 'Source'];
  return (
    <div
      role="table"
      aria-label={t('Recorded outcomes')}
      aria-busy={waiting}
      className={styles.records}
    >
      <div role="row" className={styles.columns}>
        {names.map((name) => (
          <span key={name} role="columnheader">
            {t(name)}
          </span>
        ))}
        <span role="columnheader">
          <span className="sr">{t('Correct')}</span>
        </span>
      </div>
      {facts.rows.map((row) => {
        const open = asked?.row.outcome_id === row.outcome_id;
        const corrections = correctionsOf(row);
        const first = facts.first_records.find((o) => o.outcome_id === row.outcome_id);
        const done = said === row.outcome_id;
        const name = nameOf(row.account_name ?? row.account_id);
        return [
          <div role="row" key={row.outcome_id} className={styles.row}>
            <span role="rowheader" translate="no" className={styles.who}>
              {name}
              {row.account_name && <small>{row.account_id}</small>}
            </span>
            <span role="cell">{t(FACT_STATUS_LABEL[row.status])}</span>
            <span role="cell">
              <Label>{t('Starting MRR')}</Label>
              {amount(row.starting_mrr, row.currency)}
            </span>
            <span role="cell">
              <Label>{t('Ending MRR')}</Label>
              {row.ending_mrr === null ? '—' : amount(row.ending_mrr, row.currency)}
            </span>
            <span role="cell">
              <Label>{t('Window')}</Label>
              {t('{0} to {1}', shortDate(row.window_start), shortDate(row.window_end))}
            </span>
            <span role="cell">
              <Label>{t('Source')}</Label>
              {t(SOURCE_LABEL[row.provenance.source_system])}
            </span>
            <span role="cell">
              <Button
                variant="quiet"
                aria-expanded={open}
                aria-label={t('Correct: {0}', name)}
                onClick={() => toggle(row)}
              >
                {t('Correct')}
              </Button>
            </span>
          </div>,
          (open || done || corrections.length > 0) && (
            <div role="row" key={`${row.outcome_id}-more`} className={styles.more}>
              <div role="cell" aria-colspan={names.length + 1}>
                {done && (
                  <p ref={message} role="status" tabIndex={-1} className={styles.done}>
                    {t('The correction is saved. The first record stays below.')}
                  </p>
                )}
                {first && corrections.length > 0 && (
                  <Corrections first={first} corrections={corrections} people={people} />
                )}
                {open && (
                  <Correct
                    row={row}
                    name={name}
                    pending={correct.isPending}
                    error={correct.error}
                    onSave={(content) => save(row, content)}
                    onCancel={() => toggle(row)}
                  />
                )}
              </div>
            </div>
          ),
        ];
      })}
    </div>
  );
}

/** The column's name where its heading is out of sight; a screen reader has the heading. */
function Label({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className={styles.label}>
      {children}
    </span>
  );
}

function Links({ links }: { links: ReturnType<typeof useAssociations> }) {
  const list = links.data?.associations ?? [];
  return (
    <Card titleId="links-title">
      <CardHeader
        id="links-title"
        focusable
        title={t('Tasks and outcomes, in time')}
        subtitle={links.data ? t('{0} {0|link|links}', links.data.total) : t('Recorded by account')}
      />
      <InfoNote title={t(TEMPORAL_LINK.title)}>{t(TEMPORAL_LINK.body)}</InfoNote>
      {links.isError ? (
        <ErrorState inline onRetry={() => void links.refetch()} focusTo="links-title">
          <WorkflowRefusal error={links.error} />
        </ErrorState>
      ) : !links.data ? (
        <Skeleton label={t('Loading the links…')} rows={1} rowHeight={44} />
      ) : (
        <>
          <ListedOf shown={list.length} total={links.data.total} />
          {list.length > 0 && (
            <ul aria-label={t('Task-outcome links')} className={styles.links}>
              {list.map((a) => (
                <li key={a.association_id}>
                  <Link to={taskAddress(a.task_id)} translate="no">
                    {nameOf(a.account_name ?? a.account_id)}
                    {a.account_name && <small>{a.account_id}</small>}
                  </Link>
                  <span>
                    <ServerSentence text={a.playbook.title} />{' '}
                    {t(
                      'completed {0}; {1} in the window {2} to {3}',
                      shortDate(a.task_completed_on),
                      t(FACT_STATUS_LABEL[a.outcome_status]).toLowerCase(),
                      shortDate(a.window_start),
                      shortDate(a.window_end),
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.acts}>
            {list.length === 0 && (
              <p className={styles.text}>
                {t('No link yet. A completed task can be linked once its account has an outcome.')}
              </p>
            )}
            <ButtonLink to="/v2/actions" className={styles.after}>
              {t('Open Actions')} <span aria-hidden="true">→</span>
            </ButtonLink>
          </div>
        </>
      )}
    </Card>
  );
}
