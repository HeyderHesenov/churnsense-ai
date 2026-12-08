/**
 * Pieces the workflow pages share: the workspace bar (who acts, on which
 * simulated date, and the control that moves it), the synthetic-outcomes
 * banner, a task's status, and a refusal told in the page's own words.
 */
import { useId, useState, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { InfoNote } from '../../components/ui/InfoNote';
import { language } from '../../i18n/lang';
import { longDate, shortDate } from '../format';
import { ApiText } from '../parts';
import field from '../../components/ui/Field.module.css';
import styles from '../V2.module.css';
import { useAdvanceClock, useWorkflowStatus, type TaskStatus, type WorkflowStatus } from './api';
import {
  EXPIRED_WORKSPACE,
  LOCAL_WORKSPACE,
  REFUSAL,
  REFUSED,
  SIMULATED_DATE,
  STALE_EVIDENCE,
  STATUS_LABEL,
  SYNTHETIC_FACTS_BANNER,
  UNREACHABLE,
} from './copy';
import { t, WORKFLOW_SERVER } from './messages';
import f from './Workflow.module.css';

const STEPS = ['1', '7', '30'] as const;

/** Who acts and on which date; the date moves forward here, and only here. */
export function WorkspaceBar({ status }: { status: WorkflowStatus }) {
  const advance = useAdvanceClock();
  const [days, setDays] = useState<(typeof STEPS)[number]>('7');
  const { clock, principal } = status;
  return (
    <div role="region" aria-label={t('Workflow workspace')} className={f.bar}>
      <span className={f.barTag}>{t('Local workflow')}</span>
      <span className={f.barFact}>
        {t.rich('Simulated date {0}', <strong key="d">{longDate(clock.today)}</strong>)}
      </span>
      <span className={f.barFact}>
        {t.rich('Acting as {0}', <strong key="p">{t(principal.display_name)}</strong>)}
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
      {status.clock_origin === 'migrated_from_v1' && <p>{t(EXPIRED_WORKSPACE.carried)}</p>}
      <p>
        {t.rich(
          EXPIRED_WORKSPACE.recover,
          <code key="c" translate="no">
            make v2-preview-reset
          </code>,
          longDate(status.clock.dataset_as_of),
        )}
      </p>
      <p>
        {t.rich(
          EXPIRED_WORKSPACE.kept,
          <code key="b" translate="no">
            make v2-preview-backup
          </code>,
          <code key="r" translate="no">
            make v2-preview-restore
          </code>,
        )}
      </p>
    </div>
  );
}

/** The workflow's status, or the page's own message while it cannot be had. */
export function WithWorkflow({ children }: { children: (status: WorkflowStatus) => ReactNode }) {
  const status = useWorkflowStatus();
  if (status.isPending) return <p className={styles.muted}>{t('Loading the workflow…')}</p>;
  if (status.isError) {
    return (
      <InfoNote title={t('The workflow is not available.')}>
        <WorkflowRefusal error={status.error} />
      </InfoNote>
    );
  }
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
 * A refusal in the page's words, by the API's code; the reasons a 422 lists
 * describe the reader's own input and are shown as the API wrote them.
 */
export function WorkflowRefusal({ error }: { error: unknown }) {
  if (!(error instanceof ApiError)) return <>{t(REFUSED)}</>;
  if (error.status === 0 || (error.status >= 500 && !Object.hasOwn(REFUSAL, error.code))) {
    return <>{t(UNREACHABLE)}</>;
  }
  const said = Object.hasOwn(REFUSAL, error.code) ? REFUSAL[error.code] : undefined;
  const lang = language() === 'en' ? undefined : 'en';
  return (
    <span className={f.refusal}>
      <span>{said ? t(said) : t(REFUSED)}</span>
      {error.problems.length > 0 && (
        <ul aria-label={t('Reasons')} className={styles.list}>
          {error.problems.map((problem, i) => (
            <li key={`${String(i)}-${problem}`} lang={lang}>
              {problem}
            </li>
          ))}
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
