/**
 * Data Hub, second part: what the checks found. The choices only the reader can make come first;
 * then every check, and why its problem matters; then each file by itself.
 */
import { useId, useState } from 'react';
import { icons } from '../../../components/icons';
import { Segmented } from '../../../components/ui/Toggle';
import { cx } from '../../../lib/style';
import type { ChoiceName, FileName, FilesCheck, FilesResult } from '../../api';
import { count, shortDate } from '../../format';
import { Failure } from './Failure';
import styles from './DataFiles.module.css';
import { FileDetail } from './FileDetail';
import { CHECKS, FILES } from './seven';
import { handled, t } from './messages';
import { Name, NameList, NeverSaved, Panel, State, Waits } from './parts';
import { Definitions } from './ServerNotes';
import type { FilesState } from './useFilesCheck';
import {
  CHECK_WORDS,
  CHOICE,
  choicesSentence,
  HANDLING,
  linkOf,
  neededChoices,
  NPS_SCALE,
  troubleOf,
} from './words';

type Check = FilesResult['checks'][number];
const VERDICT_ID = 'checks-verdict';

export const detailId = (file: FileName) => `detail-${file}`;

/** Opens a file's own part and puts the reader there, if it is on the page. */
export function showFile(file: FileName): boolean {
  const detail = document.getElementById(detailId(file))?.querySelector('details');
  if (!detail) return false;
  detail.open = true;
  detail.querySelector('summary')?.focus();
  detail.scrollIntoView({ block: 'start' });
  return true;
}

interface Props {
  state: FilesState;
  answer: FilesCheck;
  onDiscard: () => void;
}

export function CheckResult({ state, answer, onDiscard }: Props) {
  const { result } = answer;
  return (
    <div className={styles.part} aria-busy={state.busy}>
      <div className={styles.pair} data-wide="right">
        <Verdict state={state} answer={answer} onDiscard={onDiscard} />
        {result && <Figures result={result} />}
      </div>
      {result?.stray_dates && <StrayDates dates={result.stray_dates} />}
      {result && <Checks state={state} result={result} answer={answer} />}
      <section aria-labelledby="by-file-title" className={cx(styles.card, styles.flush)}>
        <div className={styles.head}>
          <div>
            <h2 id="by-file-title">{t('Each file by itself')}</h2>
            <p className={styles.text}>{t('Its rows, its columns, what was set aside and why.')}</p>
          </div>
        </div>
        {answer.files.map((report) => (
          <FileDetail key={report.file} report={report} answer={answer} state={state} />
        ))}
      </section>
      <Definitions answer={answer} />
    </div>
  );
}

function Verdict({ state, answer, onDiscard }: Props) {
  const { result, choices } = answer;
  const needed = neededChoices(choices);
  const sentence = choicesSentence(choices);
  const cohorts = result?.supports.find(({ analysis }) => analysis === 'cohorts')?.verdict;
  const troubled = FILES.filter((file) => troubleOf(answer, file));
  return (
    <section
      id={VERDICT_ID}
      tabIndex={-1}
      aria-label={t('Verdict')}
      className={cx(styles.card, styles.where)}
    >
      <p role="status" className={styles.find}>
        {!result ? (
          <>
            {t('There is no result yet.')}{' '}
            {t.rich('To fix first: {0}.', <NameList key="f" names={answer.blocked_by} />)}
          </>
        ) : (
          <>
            {cohorts === 'ready'
              ? t('Ready for cohorts.')
              : cohorts === 'with_care'
                ? t('Cohorts are possible, with care.')
                : t('Not enough for cohorts.')}{' '}
            {sentence && t(sentence)}
          </>
        )}
      </p>
      {needed.length > 0 && (
        <p className={styles.chips}>
          {needed.map((name) => (
            <Pip key={name} name={name} answer={answer} />
          ))}
        </p>
      )}
      {troubled.length > 0 && (
        <ul className={styles.troubles} aria-label={t('To fix')}>
          {troubled.map((file) => (
            <li key={file}>
              <Trouble file={file} answer={answer} />{' '}
              <button type="button" className={styles.link} onClick={() => showFile(file)}>
                {t.rich('Open {0}', <Name key="f">{file}</Name>)} <span aria-hidden="true">↓</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {state.failure && (
        <Failure error={state.failure.error} onRetry={state.retry} focusTo={VERDICT_ID} />
      )}
      <div className={styles.never}>
        <NeverSaved />
        <button type="button" className={styles.link} onClick={onDiscard}>
          {t('Discard now')}
        </button>
      </div>
    </section>
  );
}

function Pip({ name, answer }: { name: ChoiceName; answer: FilesCheck }) {
  const made = madeChoice(name, answer.choices);
  return (
    <State mark={made ? '✓' : '?'} tone={made ? 'done' : 'open'}>
      {t(made ?? CHOICE[name].name)}
    </State>
  );
}

/** The choice as made, in words; null while it waits. */
function madeChoice(name: ChoiceName, choices: FilesCheck['choices']): string | null {
  const options: Readonly<Record<string, readonly [string, string]>> = CHOICE[name].options;
  const value = choices[name];
  return value === null ? null : (options[value]?.[1] ?? null);
}

/** What is wrong with a file as a whole, with the column that is to blame where one is. */
export function Trouble({ file, answer }: { file: FileName; answer: FilesCheck }) {
  const name = <Name key="file">{file}</Name>;
  switch (troubleOf(answer, file)) {
    case 'unreadable':
      return t.rich('{0} could not be read.', name);
    case 'mapping':
      return t.rich('Some required fields of {0} have no column yet.', name);
    case 'invalid':
      return t.rich('No row of {0} can be used.', name);
    case 'not_linked': {
      const link = linkOf(answer, file);
      if (!link) return null;
      const column = <Name key="column">{link.column?.name ?? 'account_id'}</Name>;
      return (
        <>
          {t.rich(
            '{0} does not link: its column {1} holds other IDs than accounts.csv.',
            name,
            column,
          )}{' '}
          {link.better_column
            ? t.rich(
                'The IDs of accounts.csv are in its column {0}: read the account from there.',
                <Name key="better">{link.better_column.name}</Name>,
              )
            : link.accounts_column
              ? t.rich(
                  'These IDs are in the column {0} of accounts.csv: read account_id from there.',
                  <Name key="accounts">{link.accounts_column.name}</Name>,
                )
              : t('No column of the two files holds the same IDs.')}
        </>
      );
    }
    default:
      return null;
  }
}

function Figures({ result }: { result: FilesResult }) {
  const checked = result.checks.filter(({ state }) => state === 'checked').length;
  const span =
    result.first_day && result.last_day
      ? t('{0} to {1}', shortDate(result.first_day), shortDate(result.last_day))
      : '—';
  const figures: readonly (readonly [string, number, string])[] = [
    ['Rows read', result.rows, t('across all files')],
    ['Linked tables', result.linked_files, t('joined by account ID')],
    ['Weeks of history', result.weeks, span],
    ['Problems found', result.problems, t('by {0} {0|check|checks}', checked)],
  ];
  return (
    <section aria-label={t('Key figures')} className={styles.figures}>
      {figures.map(([name, value, under]) => (
        <div key={name} className={styles.card}>
          <span className={styles.small}>{t(name)}</span>
          <b className={styles.big}>{count(value)}</b>
          <span className={styles.small}>{under}</span>
        </div>
      ))}
    </section>
  );
}

/** Dates no figure of the history is made from: where they are, for the reader to correct. */
function StrayDates({ dates }: { dates: NonNullable<FilesResult['stray_dates']> }) {
  return (
    <Panel
      id="stray-title"
      title={t('Dates left out of the history')}
      note={t(
        'They are far from all the other dates, so they are probably mistakes. The weeks of history and every figure of the last day are worked out without them.',
      )}
    >
      <ul className={styles.notes}>
        {dates.map(({ file, field, before, after }) => (
          <li key={`${file}.${field}`}>
            {t.rich(
              '{0}, column {1}',
              <Name key="file">{`${file}.csv`}</Name>,
              <Name key="field">{field}</Name>,
            )}
            :{' '}
            {[
              before > 0 && t('{0} {0|row|rows} before it', before),
              after > 0 && t('{0} {0|row|rows} after it', after),
            ]
              .filter(Boolean)
              .join(', ')}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Checks({
  state,
  answer,
  result,
}: {
  state: FilesState;
  answer: FilesCheck;
  result: FilesResult;
}) {
  return (
    <Panel
      id="checks-title"
      title={t('{0} {0|check|checks}', CHECKS.length)}
      note={t('Open a row to see why the problem matters for the analysis.')}
      flush
    >
      <div role="table" aria-label={t('Data checks')} className={styles.checks}>
        <div role="row" className={styles.headRow}>
          <span role="columnheader">{t('Check')}</span>
          <span role="columnheader">{t('Tables')}</span>
          <span role="columnheader" data-num="">
            {t('Found')}
          </span>
          <span role="columnheader">{t('Handling')}</span>
          <span role="columnheader">
            <span className="sr">{t('Explanation')}</span>
          </span>
        </div>
        {result.checks.map((check) => (
          <CheckRow key={check.id} check={check} state={state} answer={answer} />
        ))}
      </div>
    </Panel>
  );
}

const CHOICE_OF: Partial<Record<Check['id'], ChoiceName>> = {
  date_format: 'date_order',
  negative_amount: 'negative_amounts',
};

function CheckRow({
  check,
  state,
  answer,
}: {
  check: Check;
  state: FilesState;
  answer: FilesCheck;
}) {
  const [open, setOpen] = useState(false);
  const why = useId();
  const [name, reason] = CHECK_WORDS[check.id];
  const label = t(name, ...NPS_SCALE);
  const choice = CHOICE_OF[check.id];
  const waiting = choice !== undefined && answer.choices.waiting.includes(choice);
  return (
    <div role="row" className={styles.check} data-waiting={waiting || undefined}>
      <div>
        <span role="rowheader">{label}</span>
        <span role="cell" className={styles.small}>
          <Name>{check.by_file.map(({ file }) => file).join(', ') || '—'}</Name>
        </span>
        <span role="cell" data-num="">
          {check.found === null ? '—' : count(check.found)}
        </span>
        <span role="cell" className={styles.text}>
          {check.state === 'not_checked' ? (
            t.rich('Not checked. Needs {0}.', <NameList key="n" names={check.missing} />)
          ) : check.handling !== 'choice' ? (
            <>
              {check.found === 0 ? '—' : handled(HANDLING[check.handling])}
              <Waits on={check.waits_for} className={styles.block} />
            </>
          ) : choice && neededChoices(answer.choices).includes(choice) ? (
            <Chooser name={choice} state={state} />
          ) : (
            '—'
          )}
        </span>
        <span role="cell">
          <button
            type="button"
            className={styles.expand}
            aria-expanded={open}
            aria-controls={open ? why : undefined}
            aria-label={t('{0}: why it matters', label)}
            onClick={() => setOpen(!open)}
          >
            <icons.chevronDown size={14} />
          </button>
        </span>
      </div>
      {open && (
        <p role="cell" id={why} className={styles.text}>
          {t(reason, ...NPS_SCALE)}
          {check.id === 'date_format' && <DateEvidence answer={answer} />}
        </p>
      )}
    </div>
  );
}

/** What the dates themselves say of their order: it helps to choose. */
function DateEvidence({ answer }: { answer: FilesCheck }) {
  const evidence = answer.choices.date_evidence;
  if (!evidence || evidence.dates === 0) return null;
  return (
    <span className={styles.block}>
      {t(
        'Of these {0} {0|date|dates}, {1} can only be read with the day first and {2} only with the month first. {3} can be read either way.',
        evidence.dates,
        evidence.day_first_only,
        evidence.month_first_only,
        evidence.either + evidence.same,
      )}
      {evidence.neither > 0 && <> {t('{0} are no date in either order.', evidence.neither)}</>}
    </span>
  );
}

function Chooser({ name, state }: { name: ChoiceName; state: FilesState }) {
  const { name: label, options } = CHOICE[name];
  const chosen = state.choices[name];
  return (
    <Segmented
      label={t(label)}
      value={chosen ?? ''}
      options={Object.entries<readonly [string, string]>(options).map(([value, [short]]) => ({
        value,
        label: t(short),
      }))}
      onChange={(value) => {
        if (value !== chosen) state.choose({ [name]: value });
      }}
    />
  );
}
