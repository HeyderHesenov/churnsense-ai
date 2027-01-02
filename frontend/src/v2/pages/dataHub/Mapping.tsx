/**
 * The mapping the file was read with, and a form to change it: one choice of
 * field per column, and any status values to translate. The form only gathers
 * the reader's choices; the server decides whether they are a valid mapping
 * and says why not (``MappingFailure``). The required-field marks follow the
 * reader's choices as they are made; nothing here checks a mapping.
 *
 * The contract is the account snapshot's own unless another is given: each of the seven files
 * of V2.5, release 2 (``dataFiles``) has one, and the server says which fields it has.
 */
import { useId, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { Card, CardHeader } from '../../../components/ui/Surface';
import type { AccountStatus, ColumnRef, ImportPreview, Pairs } from '../../api';
import { STATUS_LABEL } from '../../copy';
import { CANONICAL_FIELDS, FIELD_LABELS, isRequired, REQUIRED, STATUSES } from '../../fields';
import styles from '../../V2.module.css';
import own from './DataHub.module.css';
import { MappingFailure } from './Failure';
import { t } from './messages';

/** The field chosen for each column, by the column's position; '' for none. */
export type Draft = Readonly<Record<number, string>>;

export interface StatusRow {
  key: number;
  source: string;
  target: string;
}

/** What a mapping reads: the columns as the server found them. */
export type Read = Pick<ImportPreview, 'mapping' | 'columns'>;

/** The fields a column can be read into, and how the page says them. */
export interface Contract {
  fields: readonly string[];
  required: readonly string[];
  /** A field in the list of choices. */
  fieldName: (field: string) => string;
  /** The values of its status field; none where it has no such field. */
  statuses: readonly string[];
  statusName: (status: string) => string;
}

const SNAPSHOT: Contract = {
  fields: CANONICAL_FIELDS,
  required: REQUIRED,
  fieldName,
  statuses: STATUSES,
  statusName: (status) => `${t(STATUS_LABEL[status as AccountStatus])} (${status})`,
};

/** The most translations the server accepts in one status mapping. */
export const MAX_STATUS_ROWS = 100;

/** The draft the server's own mapping gives: every applied column, its field. */
export function draftOf({ mapping }: Pick<Read, 'mapping'>): Draft {
  return Object.fromEntries(mapping.applied.map((m) => [m.column.position, m.field]));
}

/** The reader's mapping as the pairs the server reads: one per column given a field. */
export function mappingPairs({ mapping, columns }: Read, draft: Draft): Pairs {
  return [...mapping.applied.map((m) => m.column), ...columns.ignored]
    .filter((column) => !withheld(column) && (draft[column.position] ?? '') !== '')
    .sort((a, b) => a.position - b.position)
    .map((column) => [column.name, draft[column.position] ?? ''] as const);
}

/** The translations the reader filled in; a row left blank (or only spaces) is not one. */
export function statusPairs(rows: readonly StatusRow[]): Pairs {
  return rows
    .filter((row) => row.source.trim() !== '')
    .map((row) => [row.source, row.target] as const);
}

/** A column whose name was withheld (it is itself an email address or a phone number). */
export function withheld(column: ColumnRef): boolean {
  return column.name === `[column ${String(column.position)}]`;
}

/** How the server matched a column, in the reader's words. */
const MATCH_LABEL = {
  exact: 'exact',
  normalised: 'normalised',
  explicit: 'explicit',
} as const;

interface MappingProps {
  preview: Read;
  contract?: Contract;
  /** What its ids begin with, where a page has more than one. */
  id?: string;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  statusRows: readonly StatusRow[];
  onStatusRows: (rows: StatusRow[]) => void;
  onCheck: () => void;
  busy: boolean;
  /** The last check's refusal, if it was refused. */
  refused: unknown;
}

export function Mapping({
  preview,
  contract = SNAPSHOT,
  id = '',
  draft,
  onDraft,
  statusRows,
  onStatusRows,
  onCheck,
  busy,
  refused,
}: MappingProps) {
  const { mapping, columns } = preview;
  const served = draftOf(preview);
  const matchOf = new Map(mapping.applied.map((m) => [m.column.position, m.match]));
  const suggestionOf = new Map(mapping.suggestions.map((m) => [m.column.position, m.field]));
  const mappable = [...mapping.applied.map((m) => m.column), ...columns.ignored].sort(
    (a, b) => a.position - b.position,
  );
  const nextKey = statusRows.reduce((most, row) => Math.max(most, row.key), 0) + 1;
  /** The column the reader has chosen for ``field``, if any. */
  const chosen = (field: string) =>
    mappable.find((column) => !withheld(column) && draft[column.position] === field);
  const required = contract.required.map((field) => ({ field, column: chosen(field) }));
  const unresolved = mapping.unresolved.filter((u) => !chosen(u.field));

  return (
    <Card titleId={`${id}mapping-title`}>
      <CardHeader
        id={`${id}mapping-title`}
        title={t('Column mapping')}
        subtitle={
          mapping.source === 'explicit'
            ? t('Read with the mapping you sent: a column it leaves out is not read.')
            : t(
                'Read with the server’s suggestions: exact and normalised name matches only. An ambiguous match is never chosen for you.',
              )
        }
      />
      <div className={styles.stack}>
        <p className={own.stateLabel} id={`${id}required-title`}>
          {t(
            'Required by the contract · {0}',
            t('{0} of {1} chosen', required.filter((r) => r.column).length, required.length),
          )}
        </p>
        <ul aria-labelledby={`${id}required-title`} className={own.chips}>
          {required.map(({ field, column }) => (
            <li key={field} className={own.chip} data-done={column ? 'true' : 'false'}>
              <span className={own.chipMark} aria-hidden="true">
                {column ? '✓' : '!'}
              </span>
              <span className={styles.mono} translate="no">
                {field}
              </span>
              {column ? (
                <>
                  <span className={own.chipFrom} aria-hidden="true" translate="no">
                    {t('← {=0}', column.name)}
                  </span>
                  <span className="sr">
                    {t.rich('read from column {=0}', <span translate="no">{column.name}</span>)}
                  </span>
                </>
              ) : (
                <span className={own.chipFrom}>{t('not mapped')}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
      {unresolved.length > 0 && (
        <ul aria-label={t('Unresolved fields')} className={styles.list}>
          {unresolved.map((u) => (
            <li key={u.field}>
              {u.reason === 'ambiguous'
                ? t.rich(
                    '{=0} matches more than one column ({=1}): choose one.',
                    fieldCode(u.field),
                    <span translate="no">{u.candidates.map((c) => columnName(c)).join(', ')}</span>,
                  )
                : t.rich(
                    '{=0} matches no column: choose the column that holds it.',
                    fieldCode(u.field),
                  )}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.tableWrap}>
        <table className={`${styles.table} ${own.cards} ${own.mappingCards}`}>
          <caption>{t('Each column of your file and the contract field it is read into.')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Column')}</th>
              <th scope="col">{t('Read into')}</th>
              <th scope="col">{t('How it was matched')}</th>
            </tr>
          </thead>
          <tbody>
            {mappable.map((column) => {
              const value = draft[column.position] ?? '';
              const match = matchOf.get(column.position);
              const suggestion = suggestionOf.get(column.position);
              return (
                <ColumnRow
                  key={column.position}
                  column={column}
                  contract={contract}
                  value={value}
                  how={
                    value !== (served[column.position] ?? '')
                      ? t('your choice')
                      : match
                        ? t(MATCH_LABEL[match])
                        : suggestion
                          ? t.rich('suggested: {=0}', fieldCode(suggestion))
                          : '—'
                  }
                  onChange={(field) => onDraft({ ...draft, [column.position]: field })}
                  disabled={busy}
                />
              );
            })}
          </tbody>
        </table>
      </div>
      {columns.dropped_personal.length > 0 && (
        <p className={styles.muted}>
          <strong>{t('Never read:')}</strong>{' '}
          <span translate="no">
            {columns.dropped_personal.map((c) => columnName(c)).join(', ')}
          </span>
          .{' '}
          {t(
            'Their names say they hold personal identifiers, so the server drops them before mapping. A column whose name is itself an email address or phone number is withheld and cannot be mapped.',
          )}
        </p>
      )}
      {contract.statuses.length > 0 && (
        <StatusTranslations
          contract={contract}
          rows={statusRows}
          nextKey={nextKey}
          onRows={onStatusRows}
          disabled={busy}
        />
      )}
      {refused !== null && <MappingFailure error={refused} />}
      <div className={styles.row}>
        <Button variant="primary" onClick={onCheck} disabled={busy}>
          {busy ? t('Checking…') : t('Check the file with this mapping')}
        </Button>
        <span className={styles.muted}>
          {t(
            'Sends the same file again with your mapping. The server applies it as complete: a column set to “Not read” is ignored.',
          )}
        </span>
      </div>
    </Card>
  );
}

function ColumnRow({
  column,
  contract,
  value,
  how,
  onChange,
  disabled,
}: {
  column: ColumnRef;
  contract: Contract;
  value: string;
  how: ReactNode;
  onChange: (field: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const hidden = withheld(column);
  return (
    <tr>
      <th scope="row" className={styles.strong} data-area="column">
        <label htmlFor={id} translate="no">
          {columnName(column)}
        </label>
      </th>
      <td data-area="pick">
        <select
          id={id}
          className={`${styles.control} ${own.select}`}
          value={value}
          disabled={disabled || hidden}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{t('Not read')}</option>
          {contract.fields.map((field) => (
            <option key={field} value={field}>
              {contract.fieldName(field)}
            </option>
          ))}
        </select>
        {hidden && (
          <span className={styles.cellNote}>
            {t('Its name is itself contact data, so it is withheld and cannot be mapped.')}
          </span>
        )}
      </td>
      <td data-area="how">
        <span className={styles.muted}>{how}</span>
      </td>
    </tr>
  );
}

function StatusTranslations({
  contract,
  rows,
  nextKey,
  onRows,
  disabled,
}: {
  contract: Contract;
  rows: readonly StatusRow[];
  nextKey: number;
  onRows: (rows: StatusRow[]) => void;
  disabled: boolean;
}) {
  const update = (key: number, change: Partial<StatusRow>) =>
    onRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>
        {t('Status translations: a status value of your file, read as a contract status')}
      </legend>
      <div className={styles.stack}>
        {rows.map((row, i) => (
          <div key={row.key} className={own.statusRow}>
            <label className={styles.label}>
              {t('Value in your file {0}', i + 1)}
              <input
                className={styles.control}
                value={row.source}
                maxLength={256}
                disabled={disabled}
                translate="no"
                onChange={(event) => update(row.key, { source: event.target.value })}
              />
            </label>
            <label className={styles.label}>
              {t('Read as')}
              <select
                className={styles.control}
                value={row.target}
                disabled={disabled}
                onChange={(event) => update(row.key, { target: event.target.value })}
              >
                {contract.statuses.map((status) => (
                  <option key={status} value={status}>
                    {contract.statusName(status)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => onRows(rows.filter((r) => r.key !== row.key))}
              aria-label={t('Remove status translation {0}', i + 1)}
            >
              {t('Remove')}
            </Button>
          </div>
        ))}
        <div className={styles.row}>
          <Button
            size="sm"
            disabled={disabled || rows.length >= MAX_STATUS_ROWS}
            onClick={() =>
              onRows([...rows, { key: nextKey, source: '', target: contract.statuses[0] ?? '' }])
            }
          >
            {t('Add a status translation')}
          </Button>
          <span className={styles.muted}>
            {t(
              'Values already in the contract’s statuses, in any case, need no translation. Up to {0}.',
              MAX_STATUS_ROWS,
            )}
          </span>
        </div>
      </div>
    </fieldset>
  );
}

/** A field in the mapping's list: its label, its name, and whether the contract requires it. */
function fieldName(field: string): string {
  const label = (FIELD_LABELS as Record<string, string>)[field];
  if (!label) return field;
  return `${t(label)} (${field})${isRequired(field) ? ` · ${t('required')}` : ''}`;
}

function fieldCode(field: string) {
  return (
    <span className={styles.mono} translate="no">
      {field}
    </span>
  );
}

function columnName(column: ColumnRef): string {
  return `${column.name} (#${String(column.position)})`;
}
