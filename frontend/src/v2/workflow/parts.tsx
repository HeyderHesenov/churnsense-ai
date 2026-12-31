/**
 * Pieces the workflow pages share: the workspace bar (who acts, on which
 * simulated date, and the control that moves it), the synthetic-outcomes
 * banner, a task's status, and a refusal told in the page's own words.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { MAIN_ID } from '../../components/shell/Shell';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { InfoNote } from '../../components/ui/InfoNote';
import { language } from '../../i18n/lang';
import { V2_PUBLIC } from '../flag';
import { longDate, shortDate } from '../format';
import { ApiText } from '../parts';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import field from '../../components/ui/Field.module.css';
import styles from '../V2.module.css';
import {
  useAdvanceClock,
  useReadStatusAgain,
  useWorkflowStatus,
  type DemoPerson,
  type TaskStatus,
  type WorkflowStatus,
} from './api';
import {
  EXPIRED_WORKSPACE,
  LOCAL_WORKSPACE,
  MAYBE_SAVED,
  REFUSAL,
  REFUSED,
  SAYS_ALL,
  SIMULATED_DATE,
  STALE_EVIDENCE,
  STATUS_LABEL,
  SYNTHETIC_FACTS_BANNER,
  UNREACHABLE,
} from './copy';
import { t, WORKFLOW_SERVER } from './messages';
import { useOnce } from './once';
import f from './Workflow.module.css';

const STEPS = ['1', '7', '30'] as const;

/**
 * A fictional person's name, in the reader's language. In the public demo the one
 * principal - named by the API for its local role - is the demo reviewer: told by the
 * structured role, never by matching or rewriting the name.
 */
export function personName(person: DemoPerson): string {
  if (PUBLIC_PARTS && person.role === 'local_demo_principal') return t(PUBLIC_PARTS.reviewer);
  return t(person.display_name);
}

/**
 * Who acts and on which date; the date moves forward here, and only here. With V2.5 release 1
 * the pages end with ``DemoDay`` instead.
 */
export function WorkspaceBar({ status }: { status: WorkflowStatus }) {
  const advance = useAdvanceClock();
  const [days, setDays] = useState<(typeof STEPS)[number]>('7');
  const { clock, principal } = status;
  return (
    <div role="region" aria-label={t('Workflow workspace')} className={f.bar}>
      <span className={f.barTag}>{t(COPY.workflowTag)}</span>
      <span className={f.barFact}>
        {t.rich('Simulated date {0}', <strong key="d">{longDate(clock.today)}</strong>)}
      </span>
      <span className={f.barFact}>
        {t.rich('Acting as {0}', <strong key="p">{personName(principal)}</strong>)}
      </span>
      <span className={f.barFact}>{t('No sign-in, no organization')}</span>
      <span className={f.barControls}>
        <Select
          label={t('Move the date forward')}
          value={days}
          options={STEPS.map((value) => ({ value, label: t('{0} {0|day|days}', Number(value)) }))}
          onChange={setDays}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={advance.isPending}
          onClick={() => advance.mutate(Number(days))}
        >
          {t('Move forward')}
        </Button>
        {PUBLIC_PARTS && <PUBLIC_PARTS.NewSessionButton />}
      </span>
      {advance.isError && (
        <span role="alert" className={f.barError}>
          <WorkflowRefusal error={advance.error} />
        </span>
      )}
    </div>
  );
}

/**
 * When the synthetic snapshot itself is stale on the simulated date, the whole
 * workspace says so once, under its bar, with the one way back: the confirmed
 * reset. Nothing on the page rewrites the date or works around the limit.
 */
export function ExpiredWorkspace({ status }: { status: WorkflowStatus }) {
  const title = useId();
  const { evidence } = status;
  if (!evidence.stale) return null;
  return (
    <div role="note" aria-labelledby={title} className={f.expired}>
      <p>
        <strong id={title}>{t(EXPIRED_WORKSPACE.title)}</strong>{' '}
        {t(
          EXPIRED_WORKSPACE.body,
          longDate(evidence.as_of_date),
          evidence.age_days,
          evidence.max_age_days,
        )}
      </p>
      {PUBLIC_PARTS ? (
        <>
          <p>{t(EXPIRED_WORKSPACE.recover, longDate(status.clock.dataset_as_of))}</p>
          <p>
            <PUBLIC_PARTS.NewSessionButton />
          </p>
        </>
      ) : (
        <LocalRecovery status={status} />
      )}
    </div>
  );
}

/** The local preview's way back: its reset, backup and restore commands. */
function LocalRecovery({ status }: { status: WorkflowStatus }) {
  const { carried, kept } = EXPIRED_WORKSPACE;
  return (
    <>
      {status.clock_origin === 'migrated_from_v1' && carried !== null && <p>{t(carried)}</p>}
      <p>
        {t.rich(
          EXPIRED_WORKSPACE.recover,
          <code key="c" translate="no">
            {LOCAL_COMMANDS.reset}
          </code>,
          longDate(status.clock.dataset_as_of),
        )}
      </p>
      {kept !== null && (
        <p>
          {t.rich(
            kept,
            <code key="b" translate="no">
              {LOCAL_COMMANDS.backup}
            </code>,
            <code key="r" translate="no">
              {LOCAL_COMMANDS.restore}
            </code>,
          )}
        </p>
      )}
    </>
  );
}

/** The local preview's commands: named in its build only. */
const LOCAL_COMMANDS = V2_PUBLIC
  ? { reset: '', backup: '', restore: '' }
  : {
      reset: 'make v2-preview-reset',
      backup: 'make v2-preview-backup',
      restore: 'make v2-preview-restore',
    };

/** Whether a refused read means that what was read before is not there any more. */
export function isGone(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 404);
}

/**
 * The workflow's status, or the page's own message while it cannot be had. With ``keep`` a
 * page that has the status stays when reading it again fails (the network is down, say), and
 * so does what a person has typed on it; only a workspace that is gone takes the page away.
 * And what could not be read is asked for again from here: the reason and the button stay
 * until the answer is there, so the focus is not lost on the way.
 */
export function WithWorkflow({
  children,
  keep = false,
}: {
  children: (status: WorkflowStatus) => ReactNode;
  keep?: boolean;
}) {
  const status = useWorkflowStatus();
  const again = useReadStatusAgain();
  const once = useOnce();
  // The refusal a person asked about again: a query asked anew has forgotten it.
  const [asked, setAsked] = useState<Error | null>(null);
  const [answers, setAnswers] = useState(0);
  useEffect(() => {
    // The button may have gone with the problem, and the focus with it.
    if (answers > 0 && document.activeElement === document.body)
      document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
  }, [answers]);
  const error = status.error ?? (status.isPending ? asked : null);
  if (error && !(keep && status.data && !isGone(error))) {
    const retry = () => {
      if (!keep) return void status.refetch();
      once((done) => {
        setAsked(error);
        void again().then(() => {
          setAsked(null);
          setAnswers((times) => times + 1);
          done();
        });
      });
    };
    // The public demo's session refusals say what happened and offer the visitor's way on.
    if (PUBLIC_PARTS && error instanceof ApiError && PUBLIC_PARTS.publicRefusalOf(error)) {
      return <PUBLIC_PARTS.SessionProblem error={error} onRetry={retry} />;
    }
    return (
      <InfoNote title={t('The workflow is not available.')}>
        <WorkflowRefusal error={error} />
        {keep && (
          <>
            {' '}
            <Button size="sm" aria-disabled={status.isFetching} onClick={retry}>
              {t('Try again')}
            </Button>
          </>
        )}
      </InfoNote>
    );
  }
  if (!status.data) return <p className={styles.muted}>{t('Loading the workflow…')}</p>;
  return <>{children(status.data)}</>;
}

/** The local-only caveat and what the simulated date is, under the bar. */
export function LocalNote() {
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        <strong>{t(LOCAL_WORKSPACE.title)}</strong> {t(LOCAL_WORKSPACE.body)}
      </p>
      <p className={styles.muted}>
        <strong>{t(SIMULATED_DATE.title)}</strong> {t(SIMULATED_DATE.body)}
      </p>
    </div>
  );
}

/** Whole days from one ISO date to another (UTC dates, so no time zone moves them). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * The date of the M2 evidence and its age on the simulated date, by the API's own
 * limit: older than it, the evidence is marked stale and nothing new is based on it.
 */
export function EvidenceAge({ asOf, today, max }: { asOf: string; today: string; max: number }) {
  const age = daysBetween(asOf, today);
  const stale = age > max;
  return (
    <span className={styles.muted}>
      {t('Evidence from the rules as of {0}', shortDate(asOf))} ·{' '}
      <span className={stale ? f.stale : undefined}>
        {stale
          ? t('{0} {0|day|days} old: stale', age)
          : t('{0} {0|day|days} old on the simulated date', age)}
      </span>
    </span>
  );
}

/** Said wherever stale evidence is shown: readable, never acted on. */
export function StaleEvidenceNote({ max }: { max: number }) {
  return <InfoNote title={t(STALE_EVIDENCE.title)}>{t(STALE_EVIDENCE.body, max)}</InfoNote>;
}

/** Shown wherever a synthetic outcome, or a measure built on one, is on the page. */
export function SyntheticFactsBanner() {
  return (
    <div role="note" aria-label={t('About these outcomes')} className={f.syntheticBanner}>
      <span className={f.syntheticTag}>{t('Synthetic')}</span>
      <span>{t(SYNTHETIC_FACTS_BANNER)}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={f.status} data-status={status}>
      {t(STATUS_LABEL[status])}
    </span>
  );
}

/** A fixed sentence the workflow API wrote, in the reader's language when it is a known one. */
export function ServerSentence({ text }: { text: string }) {
  return <ApiText text={text} known={WORKFLOW_SERVER} />;
}

/**
 * Whether nobody knows what became of a request: no answer came, or none that the API wrote.
 * What it asked for may be done. A refusal the API gave, by its code, says that it is not.
 */
export function unanswered(error: unknown): boolean {
  if (!(error instanceof ApiError)) return Boolean(error);
  if (PUBLIC_PARTS?.publicRefusalOf(error)) return false;
  return error.status === 0 || (error.status >= 500 && !Object.hasOwn(REFUSAL, error.code));
}

/**
 * A refusal in the page's words, by the API's code; the reasons a 422 lists
 * describe the reader's own input and are shown as the API wrote them, but for those that
 * ``reason`` says in the page's words. With ``change`` the request was one: unanswered, it
 * may have been done.
 */
export function WorkflowRefusal({
  error,
  change = false,
  reason,
}: {
  error: unknown;
  change?: boolean;
  reason?: (problem: string) => string | null;
}) {
  if (!(error instanceof ApiError)) return <>{t(REFUSED)}</>;
  if (PUBLIC_PARTS?.publicRefusalOf(error)) return <PUBLIC_PARTS.PublicRefusalText error={error} />;
  if (unanswered(error)) return <>{t(change ? MAYBE_SAVED : UNREACHABLE)}</>;
  const said = Object.hasOwn(REFUSAL, error.code) ? REFUSAL[error.code] : undefined;
  const lang = language() === 'en' ? undefined : 'en';
  return (
    <span className={f.refusal}>
      <span>{said ? t(said) : t(REFUSED)}</span>
      {error.problems.length > 0 && !SAYS_ALL.has(error.code) && (
        <ul aria-label={t('Reasons')} className={styles.list}>
          {error.problems.map((problem, i) => {
            const own = reason?.(problem) ?? null;
            return (
              <li key={`${String(i)}-${problem}`} lang={own === null ? lang : undefined}>
                {own ?? problem}
              </li>
            );
          })}
        </ul>
      )}
    </span>
  );
}

/** A labelled date input; the value is an ISO date or ''. */
export function DateField({
  label,
  value,
  onChange,
  min,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string | undefined;
}) {
  return (
    <label className={styles.label}>
      {label}
      <input
        type="date"
        className={styles.control}
        value={value}
        min={min}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/** A labelled one-line text input. */
export function TextField({
  label,
  value,
  onChange,
  maxLength = 200,
  inputMode,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  inputMode?: 'decimal' | 'numeric' | 'text';
  placeholder?: string | undefined;
  /** A name or a sentence or two (an objective, a hypothesis): across the whole form row,
      shown whole and wrapping, never cut at the field's edge. */
  multiline?: boolean;
}) {
  const className = multiline ? `${styles.label} ${f.formWide}` : styles.label;
  if (multiline) {
    return (
      <label className={className}>
        {label}
        {/* What a person wrote is kept as written, so page translation leaves it alone. */}
        <textarea
          className={f.textarea}
          translate="no"
          value={value}
          maxLength={maxLength}
          rows={2}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  }
  return (
    <label className={className}>
      {label}
      <input
        className={styles.control}
        value={value}
        maxLength={maxLength}
        inputMode={inputMode}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/** ``iso`` plus ``days``, as an ISO date (UTC, so no time zone moves it). */
export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * A choice among names a person wrote (an experiment's name): shown as written,
 * never translated, in the dashboard's own field style.
 */
export function NameSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <span className={field.field}>
      <label htmlFor={id} className={field.label}>
        {label}
      </label>
      <select
        id={id}
        className={field.select}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} translate="no">
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}
