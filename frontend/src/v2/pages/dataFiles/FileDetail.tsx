/**
 * One file by itself: what today's check of a single file also says, for this file's own
 * contract. Its row counts, the columns it was read with and a form to change them, what was set
 * aside by field, every listed problem and warning, its sums, its first accepted rows and the
 * server's notes.
 */
import { StatTile } from '../../../components/ui/Surface';
import { icons } from '../../../components/icons';
import type { FileReport, FilesCheck } from '../../api';
import { amount, count } from '../../format';
import { Mapping, type Contract } from '../dataHub/Mapping';
import { fieldLabel, Issues } from '../dataHub/Results';
import { detailId, Trouble } from './CheckResult';
import { ApiError } from '../../../api/client';
import styles from './DataFiles.module.css';
import { fileIssueWords } from './issues';
import { t } from './messages';
import { Name, State, Waits } from './parts';
import { ServerNotes } from './ServerNotes';
import type { FilesState } from './useFilesCheck';
import { troubleOf } from './words';

const STATUS: Readonly<Record<FileReport['status'], readonly [string, string]>> = {
  valid: ['✓', 'Every row can be used'],
  partially_valid: ['!', 'Some rows cannot be used'],
  invalid: ['×', 'No row can be used'],
  mapping_required: ['×', 'Required fields to map'],
  unreadable: ['×', 'Not read'],
};

interface Props {
  report: FileReport;
  answer: FilesCheck;
  state: FilesState;
}

export function FileDetail({ report, answer, state }: Props) {
  const { file } = report;
  const trouble = troubleOf(answer, file);
  // Without a result no row was looked up in accounts yet, so "every row" would be too much.
  const unlinked = !answer.result && trouble === null && file !== 'accounts';
  const [mark, words] = unlinked ? ['+', 'Read, not linked yet'] : STATUS[report.status];
  const tone = trouble ? 'bad' : report.status === 'valid' && !unlinked ? 'done' : 'plain';
  return (
    <div id={detailId(file)} role="group" aria-label={file} className={styles.detail}>
      <details open={trouble !== null || undefined}>
        <summary>
          <b translate="no">{file}</b>
          <State mark={trouble === 'not_linked' ? '×' : mark} tone={tone}>
            {trouble === 'not_linked' ? t('Not linked') : t(words)}
          </State>
          <span className={styles.small}>{t('{0} {0|row|rows}', report.rows)}</span>
          <icons.chevronDown size={16} />
        </summary>
        <div className={styles.detailBody}>
          {trouble && (
            <div className={styles.failure}>
              <p>
                <Trouble file={file} answer={answer} />
              </p>
              {report.status === 'unreadable' && <Unreadable report={report} />}
            </div>
          )}
          {report.status !== 'unreadable' && report.status !== 'mapping_required' && (
            <Counts report={report} />
          )}
          <Columns report={report} state={state} answer={answer} />
          <ByField report={report} />
          {report.problems.length > 0 && (
            <Issues
              id={`${file}-problems`}
              kind="problem"
              issues={report.problems}
              omitted={report.problems_omitted}
              wordsOf={fileIssueWords}
            />
          )}
          {report.warnings.length > 0 && (
            <Issues
              id={`${file}-warnings`}
              kind="warning"
              issues={report.warnings}
              omitted={report.warnings_omitted}
              wordsOf={fileIssueWords}
            />
          )}
          <Totals report={report} />
          <FirstRows report={report} />
          {report.notes.length > 0 && (
            <section aria-labelledby={`${file}-notes`}>
              <h3 id={`${file}-notes`}>{t('Notes from the server')}</h3>
              <ServerNotes notes={report.notes} label={t('Notes from the server')} />
            </section>
          )}
        </div>
      </details>
    </div>
  );
}

/** The server's own reason: it names the reader's columns, so it stays as it was written. */
function Unreadable({ report }: { report: FileReport }) {
  const reasons = [report.unreadable, ...report.unreadable_details].filter((x) => x !== null);
  return (
    <ul aria-label={t('Reasons, as the server wrote them')} className={styles.notes}>
      {reasons.map((reason) => (
        <li key={reason} lang="en" translate="no">
          {reason}
        </li>
      ))}
    </ul>
  );
}

function Counts({ report }: { report: FileReport }) {
  const { rows, accepted, set_aside, waiting, repeated, blank_rows } = report;
  const share = (n: number) => `${((n / rows) * 100).toFixed(3)}%`;
  return (
    <section aria-label={t('Row counts')} className={styles.counts}>
      <div>
        <StatTile compact label={t('Rows read')} value={count(rows)} />
        <StatTile compact label={t('Accepted')} value={count(accepted)} />
        <StatTile compact label={t('Set aside, rows')} value={count(set_aside)} />
        {waiting > 0 && (
          <StatTile compact label={t('Waiting for your choice')} value={count(waiting)} />
        )}
        <StatTile compact label={t('Exact repeats removed')} value={count(repeated)} />
        <StatTile compact label={t('Blank rows skipped')} value={count(blank_rows)} />
      </div>
      {rows > 0 && (
        <svg
          role="img"
          aria-label={t('{0} of {1} {1|row|rows} can be used', accepted, rows)}
          className={styles.bar}
        >
          <rect width="100%" height="100%" data-fill="track" />
          <rect width={share(accepted)} height="100%" data-fill="in" />
        </svg>
      )}
    </section>
  );
}

/** The columns as read, and a form to change them; the example's are as they are. */
function Columns({ report, state, answer }: Props) {
  const { file } = report;
  const reading = state.readings[file];
  if (state.example || !reading) return null;
  const contract: Contract = {
    fields: report.contract.map(({ name }) => name),
    required: report.contract.filter(({ required }) => required).map(({ name }) => name),
    fieldName: (field) => {
      const label = fieldLabel(field);
      const needed = report.contract.some(({ name, required }) => name === field && required);
      return `${label ? `${label} (${field})` : field}${needed ? ` · ${t('required')}` : ''}`;
    },
    statuses: report.statuses,
    statusName: (status) => status,
  };
  const refused = report.status === 'unreadable';
  const form = (
    <Mapping
      id={`${file}-`}
      contract={contract}
      preview={reading}
      draft={state.drafts[file] ?? {}}
      onDraft={(draft) => state.draft(file, draft)}
      statusRows={state.statusRows}
      onStatusRows={state.translate}
      onCheck={() => state.map(file)}
      busy={state.busy}
      refused={
        refused && report.unreadable !== null
          ? new ApiError(422, 'mapping', [report.unreadable, ...report.unreadable_details])
          : null
      }
    />
  );
  return (
    <details className={styles.columns} open={troubleOf(answer, file) !== null || undefined}>
      <summary>
        {t('Columns: {0} read, {1} not read', reading.mapping.applied.length, ignored(reading))}
      </summary>
      {form}
    </details>
  );
}

const ignored = ({ columns }: { columns: NonNullable<FileReport['columns']> }) =>
  columns.ignored.length + columns.dropped_personal.length;

function ByField({ report }: { report: FileReport }) {
  const { file, rejected_by_field: tallies, problems } = report;
  if (tallies.length === 0) return null;
  return (
    <section aria-labelledby={`${file}-fields`}>
      <h3 id={`${file}-fields`}>{t('Set aside, by field')}</h3>
      <ul aria-labelledby={`${file}-fields`} className={styles.tallies}>
        {tallies.map(({ field, code, rows }) => {
          const issue = problems.find((each) => each.field === field && each.code === code);
          const words = issue && fileIssueWords(issue, 'problem');
          return (
            <li key={`${field ?? ''}-${code}`}>
              <b>{field === null ? t('whole row') : <Name>{field}</Name>}</b>
              <span className={styles.text}>{words ? words.text : <Name>{code}</Name>}</span>
              <span data-num="">{t('{0} {0|row|rows}', rows)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Totals({ report }: { report: FileReport }) {
  const { file, totals } = report;
  if (totals.length === 0) return null;
  const paid = file === 'subscriptions';
  return (
    <section aria-labelledby={`${file}-totals`}>
      <h3 id={`${file}-totals`}>
        {paid ? t('MRR on the last day of the data') : t('Accepted invoices')}
      </h3>
      <p className={styles.small}>
        {t('By currency, as the server added them. Two currencies are never added together.')}{' '}
        <Waits on={report.totals_waits_for} />
      </p>
      <ul aria-labelledby={`${file}-totals`} className={styles.tallies}>
        {totals.map((total) => (
          <li key={total.currency}>
            <b translate="no">{total.currency}</b>
            <span className={styles.text}>
              {paid
                ? t('{0} {0|paying account|paying accounts}', total.count)
                : t('{0} {0|invoice|invoices}', total.count)}
            </span>
            <span data-num="">{amount(total.amount, total.currency)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FirstRows({ report }: { report: FileReport }) {
  const { file, fields, preview } = report;
  if (preview.length === 0) return null;
  return (
    <section aria-labelledby={`${file}-rows`}>
      <h3 id={`${file}-rows`}>{t('First accepted rows')}</h3>
      <ol aria-labelledby={`${file}-rows`} className={styles.firstRows}>
        {preview.map(({ row, values }) => (
          <li key={row}>
            <span className={styles.small}>{t('row {0}', row)}</span>
            <dl>
              {fields.map((field, i) => (
                <div key={field}>
                  <dt translate="no">{field}</dt>
                  <dd translate="no">{values[i] ?? '—'}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
    </section>
  );
}
