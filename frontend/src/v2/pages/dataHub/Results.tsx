/**
 * What the server said the file would import: its verdict, its counts, its
 * MRR per snapshot date and currency, every listed problem and warning, the
 * first accepted rows and its notes. Every figure is the response's own; the
 * accepted/rejected bar only draws the server's two counts against its third.
 */
import { useState } from 'react';
import { Card, CardHeader, StatTile } from '../../../components/ui/Surface';
import { serverText } from '../../../components/ui/ServerText';
import { language } from '../../../i18n/lang';
import { translator } from '../../../i18n/translate';
import type { ImportPreview, RowIssue } from '../../api';
import { PREVIEW_STATUS, STATUS_LABEL } from '../../copy';
import { FIELD_LABELS } from '../../fields';
import { amount, count, shortDate } from '../../format';
import styles from '../../V2.module.css';
import own from './DataHub.module.css';
import { issueWords, type IssueWords } from './issues';
import { DATAHUB_SERVER, t } from './messages';

const VERDICT_MARK = { valid: '✓', partially_valid: '!', invalid: '×', mapping_required: '⇄' };

export function Verdict({ preview }: { preview: ImportPreview }) {
  const words = PREVIEW_STATUS[preview.status];
  return (
    <div className={own.status} data-status={preview.status} role="status">
      <span className={own.statusMark} aria-hidden="true">
        {VERDICT_MARK[preview.status]}
      </span>
      <span className={own.statusText}>
        <span className={own.statusTitle}>{t(words.title)}</span>
        <span className={styles.body}>{t(words.body)}</span>
        <span className={styles.muted}>
          {t.rich(
            'Nothing was imported or stored: this is a preview against contract {=0}.',
            <span className={styles.mono} translate="no">
              {preview.contract_version}
            </span>,
          )}
        </span>
      </span>
    </div>
  );
}

export function Counts({ preview }: { preview: ImportPreview }) {
  const { summary } = preview;
  const total = summary.rows_processed;
  const checked = summary.accepted + summary.rejected > 0;
  return (
    <div className={styles.stack}>
      <div className={own.tiles} aria-label={t('Row counts')} role="group">
        <StatTile compact label={t('Rows read')} value={count(summary.rows_processed)} />
        <StatTile compact label={t('Accepted')} value={count(summary.accepted)} />
        <StatTile compact label={t('Rejected')} value={count(summary.rejected)} />
        <StatTile compact label={t('Warnings')} value={count(summary.warnings)} />
        <StatTile compact label={t('Blank rows skipped')} value={count(summary.blank_rows)} />
      </div>
      {checked && total > 0 && (
        <svg
          className={own.bar}
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          role="img"
          aria-label={t(
            '{0} accepted and {1} rejected of {2} rows read',
            summary.accepted,
            summary.rejected,
            total,
          )}
        >
          <rect className={own.barTrack} x="0" y="0" width="100" height="8" />
          <rect
            className={own.barAccepted}
            x="0"
            y="0"
            width={((summary.accepted / total) * 100).toFixed(3)}
            height="8"
          />
          <rect
            className={own.barRejected}
            x={((summary.accepted / total) * 100).toFixed(3)}
            y="0"
            width={((summary.rejected / total) * 100).toFixed(3)}
            height="8"
          />
        </svg>
      )}
    </div>
  );
}

export function MrrTotals({ preview }: { preview: ImportPreview }) {
  const { mrr_totals: totals, mrr_totals_omitted: omitted } = preview.summary;
  if (totals.length === 0) return null;
  return (
    <Card titleId="totals-title" variant="flush">
      <div className={styles.stack}>
        <div className={own.panelInset}>
          <CardHeader
            id="totals-title"
            title={t('MRR of the accepted rows')}
            subtitle={t(
              'Per snapshot date and currency, as the server added them. Two currencies are never added together.',
            )}
          />
        </div>
        <div className={styles.tableWrap}>
          <table
            className={`${styles.table} ${own.cards} ${own.totalCards}`}
            aria-label={t('MRR totals')}
          >
            <thead>
              <tr>
                <th scope="col">{t('Snapshot date')}</th>
                <th scope="col">{t('Currency')}</th>
                <th scope="col" className={styles.num}>
                  {t('Accounts')}
                </th>
                <th scope="col" className={styles.num}>
                  {t('MRR')}
                </th>
              </tr>
            </thead>
            <tbody>
              {totals.map((total) => (
                <tr key={`${total.as_of_date}-${total.currency}`}>
                  <td data-area="date">{shortDate(total.as_of_date)}</td>
                  <td data-area="currency" className={styles.mono} translate="no">
                    {total.currency}
                  </td>
                  <td data-area="accounts" className={styles.num}>
                    <span className={own.wideOnly}>{count(total.accounts)}</span>
                    <span className={own.narrowOnly}>
                      {t('{0} {0|account|accounts}', total.accounts)}
                    </span>
                  </td>
                  <td data-area="mrr" className={`${styles.num} ${styles.strong}`}>
                    {amount(total.mrr, total.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {omitted > 0 && (
          <p className={`${styles.muted} ${own.panelInset}`}>
            {t('{0} more {0|total|totals} not listed.', omitted)}
          </p>
        )}
      </div>
    </Card>
  );
}

/** A field's plain name in the reader's language; its code is shown beside it. */
export function fieldLabel(field: string): string | null {
  const label = (FIELD_LABELS as Record<string, string>)[field];
  return label ? t(label) : null;
}

/** The fields the issues name, in the contract's order; the whole row last. */
function fieldsOf(issues: readonly RowIssue[]): (string | null)[] {
  const named = new Set(issues.map((issue) => issue.field));
  const order = Object.keys(FIELD_LABELS);
  const known = order.filter((field) => named.has(field));
  const other = [...named].filter(
    (field): field is string => field !== null && !order.includes(field),
  );
  return [...known, ...other, ...(named.has(null) ? [null] : [])];
}

export function Issues({
  id,
  kind,
  issues,
  omitted,
  wordsOf = issueWords,
}: {
  id: string;
  kind: 'problem' | 'warning';
  issues: readonly RowIssue[];
  omitted: number;
  /** How an issue is said, where the file is not an account snapshot. */
  wordsOf?: typeof issueWords;
}) {
  const [only, setOnly] = useState<string | null | undefined>(undefined);
  const fields = fieldsOf(issues);
  // A filter for a field no longer listed (a new check) shows every row again.
  const filter = only !== undefined && fields.includes(only) ? only : undefined;
  const shown = filter === undefined ? issues : issues.filter((issue) => issue.field === filter);
  const problems = kind === 'problem';
  const subtitle =
    issues.length === 0
      ? problems
        ? t('No row was rejected.')
        : t('No warnings.')
      : problems
        ? t('Each rejected row with its reason. Row numbers count the header as row 1.')
        : t('Kept rows with something to check. Row numbers count the header as row 1.');
  return (
    <Card titleId={id} variant="flush">
      <div className={styles.stack}>
        <div className={own.panelInset}>
          <CardHeader
            id={id}
            title={problems ? t('Rejected rows') : t('Warnings')}
            subtitle={subtitle}
          />
        </div>
        {problems && fields.length > 1 && (
          <div
            role="group"
            aria-label={t('Show the rejected rows of one field')}
            className={`${own.filter} ${own.panelInset}`}
          >
            {[undefined, ...fields].map((field) => (
              <button
                key={field === undefined ? 'all' : (field ?? 'row')}
                type="button"
                className={own.filterChip}
                aria-pressed={filter === field}
                onClick={() => setOnly(field)}
              >
                {field === undefined
                  ? t('All')
                  : field === null
                    ? t('whole row')
                    : (fieldLabel(field) ?? field)}
              </button>
            ))}
          </div>
        )}
        {shown.length > 0 && (
          <div className={styles.tableWrap}>
            <table
              className={`${styles.table} ${own.cards} ${own.issueCards}`}
              aria-labelledby={id}
            >
              <thead>
                <tr>
                  <th scope="col" className={styles.num}>
                    {t('Row')}
                  </th>
                  <th scope="col">{t('Field')}</th>
                  <th scope="col">{t('Code')}</th>
                  <th scope="col">{t('What the server found')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((issue, i) => (
                  <IssueRow
                    key={`${String(issue.row)}-${issue.code}-${String(i)}`}
                    issue={issue}
                    words={wordsOf(issue, kind)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {omitted > 0 && (
          <p className={`${styles.muted} ${own.panelInset}`}>
            {t('{0} more not listed: the server keeps the list short.', omitted)}
          </p>
        )}
      </div>
    </Card>
  );
}

function IssueRow({ issue, words }: { issue: RowIssue; words: IssueWords }) {
  const label = issue.field === null ? null : fieldLabel(issue.field);
  return (
    <tr>
      <td data-area="row" className={styles.num}>
        <span className={own.wideOnly}>{count(issue.row)}</span>
        <span className={own.narrowOnly}>{t('row {0}', issue.row)}</span>
      </td>
      <td data-area="field">
        {issue.field === null ? (
          t('whole row')
        ) : (
          <>
            {label && <span className={styles.strong}>{label}</span>}
            <span className={`${styles.mono} ${label ? styles.cellNote : ''}`} translate="no">
              {issue.field}
            </span>
          </>
        )}
      </td>
      <td data-area="code" className={styles.mono} translate="no">
        {issue.code}
      </td>
      <td data-area="message">
        {words.text}
        {words.detail !== null && (
          <span className={styles.cellNote} lang="en" translate="no">
            {words.detail}
          </span>
        )}
      </td>
    </tr>
  );
}

export function PreviewRows({ preview }: { preview: ImportPreview }) {
  const rows = preview.preview;
  if (rows.length === 0) return null;
  return (
    <Card titleId="rows-title" variant="flush">
      <div className={styles.stack}>
        <div className={own.panelInset}>
          <CardHeader
            id="rows-title"
            title={t('First accepted rows')}
            subtitle={t('{0} {0|row|rows} as the contract reads them, in file order.', rows.length)}
          />
        </div>
        <div className={styles.tableWrap}>
          <table
            className={`${styles.table} ${own.cards} ${own.rowCards}`}
            aria-labelledby="rows-title"
          >
            <thead>
              <tr>
                <th scope="col" className={styles.num}>
                  {t('Row')}
                </th>
                <th scope="col">{t('Account')}</th>
                <th scope="col">{t('Snapshot')}</th>
                <th scope="col">{t('Status')}</th>
                <th scope="col" className={styles.num}>
                  {t('MRR')}
                </th>
                <th scope="col">{t('Renewal')}</th>
                <th scope="col">{t('Segment')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.row}>
                  <td data-area="row" className={styles.num}>
                    <span className={own.wideOnly}>{count(row.row)}</span>
                    <span className={own.narrowOnly}>{t('row {0}', row.row)}</span>
                  </td>
                  <td data-area="account" translate="no">
                    <span className={styles.strong}>
                      {row.account_name ?? row.account_external_id}
                    </span>
                    {row.account_name && (
                      <span className={`${styles.cellNote} ${styles.mono}`}>
                        {row.account_external_id}
                      </span>
                    )}
                  </td>
                  <td data-area="snapshot">
                    <span className={own.narrowOnly}>{t('Snapshot')} </span>
                    {shortDate(row.as_of_date)}
                  </td>
                  <td data-area="status">{t(STATUS_LABEL[row.status])}</td>
                  <td data-area="mrr" className={styles.num}>
                    {amount(row.mrr, row.currency)}
                  </td>
                  <td data-area="renewal">
                    <span className={own.narrowOnly}>{t('Renewal')} </span>
                    {row.renewal_date ? shortDate(row.renewal_date) : '—'}
                  </td>
                  <td data-area="segment" translate="no">
                    {row.segment ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

const server = translator(DATAHUB_SERVER);

/** The server's notes that carry a value, and the value each holds. */
const VALUED_NOTES: readonly (readonly [RegExp, string, (match: string) => string | number])[] = [
  [
    /^Rows were not validated: map the required field\(s\) (.+) and send the file again with a mapping\.$/,
    'Rows were not validated: map the required field(s) {=0} and send the file again with a mapping.',
    (fields) => fields,
  ],
  [
    /^(\d[\d,]*) status value\(s\) written in another case were read as the lowercase canonical status\.$/,
    '{0} status value(s) written in another case were read as the lowercase canonical status.',
    (n) => Number(n.replaceAll(',', '')),
  ],
  [
    /^(\d[\d,]*) status value\(s\) were translated by status_mapping\.$/,
    '{0} status value(s) were translated by status_mapping.',
    (n) => Number(n.replaceAll(',', '')),
  ],
];

/** A note in the reader's language when it is one the server always writes; else as sent. */
function note(text: string): { text: string; lang: 'en' | undefined } {
  if (language() !== 'en') {
    for (const [pattern, source, value] of VALUED_NOTES) {
      const match = pattern.exec(text);
      if (match?.[1] !== undefined)
        return { text: server(source, value(match[1])), lang: undefined };
    }
  }
  return serverText(text, DATAHUB_SERVER);
}

export function PreviewNotes({ preview }: { preview: ImportPreview }) {
  if (preview.notes.length === 0) return null;
  return (
    <Card titleId="notes-title">
      <CardHeader id="notes-title" title={t('Notes from the server')} />
      <ul aria-label={t('Notes from the server')} className={styles.list}>
        {preview.notes.map((text) => {
          const shown = note(text);
          return (
            <li key={text} lang={shown.lang}>
              {shown.text}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
