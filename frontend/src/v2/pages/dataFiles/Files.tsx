/**
 * Data Hub, first part: where the files come in. Several at once, told apart by their names, or
 * one at a time in its own row; the seven example files; and, apart from them, today's check of
 * one file of account snapshots.
 */
import { icons } from '../../../components/icons';
import { Button, ButtonLink } from '../../../components/ui/Button';
import { cx } from '../../../lib/style';
import { SAMPLE_FILES_URL, type FileName, type FilesCheck } from '../../api';
import { Failure } from './Failure';
import styles from './DataFiles.module.css';
import { FILES, MAX_BYTES, MAX_MEGABYTES, REQUIRED_FILES, type Said } from './seven';
import { t } from './messages';
import { Name, NeverSaved, Panel, State } from './parts';
import type { FilesState } from './useFilesCheck';
import { choicesSentence, linkOf, reportOf, shareText, troubleOf, UNLOCKS } from './words';

export const FILES_TITLE_ID = 'files-part-title';
export const WHERE_ID = 'files-where';
export const SNAPSHOT_LINK_ID = 'snapshot-link';
export const pickerId = (file: FileName) => `pick-${file}`;

interface FilesProps {
  state: FilesState;
  /** Whether the server shows the generated history: without it there are no example files. */
  hasExample: boolean;
  onChecks: () => void;
  onFile: (file: FileName) => void;
  onExample: () => void;
  onDiscard: () => void;
  onRemove: (file: FileName) => void;
  /** The address of the check of one file. */
  snapshot: string;
}

export function Files(props: FilesProps) {
  const { state, snapshot } = props;
  return (
    <div className={styles.part}>
      {/* Where the reader is put once the files are gone. */}
      <h2 id={FILES_TITLE_ID} tabIndex={-1} className="sr">
        {t('Files')}
      </h2>
      <div className={styles.pair} data-wide="left">
        <Drop onAdd={state.add} said={state.said} />
        <Where {...props} />
      </div>
      <SevenFiles {...props} />
      <section aria-labelledby="snapshot-title" className={cx(styles.card, styles.entry)}>
        <div>
          <h2 id="snapshot-title">{t('One file of account snapshots')}</h2>
          <p className={styles.text}>
            {t(
              'A file with one row for each account and date has its own check, apart from the seven.',
            )}
          </p>
        </div>
        <ButtonLink id={SNAPSHOT_LINK_ID} to={snapshot}>
          {t('Check one file')} <span aria-hidden="true">→</span>
        </ButtonLink>
      </section>
    </div>
  );
}

/** A file input laid over what stands for it: a click, a key or a drop reaches it. */
function Picker({
  label,
  id,
  multiple = false,
  onPick,
}: {
  label: string;
  id?: string;
  multiple?: boolean;
  onPick: (files: File[]) => void;
}) {
  return (
    <input
      type="file"
      id={id}
      accept=".csv,text/csv"
      multiple={multiple}
      aria-label={label}
      className={styles.picker}
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        // Emptied, so choosing the same file again is a choice too.
        event.target.value = '';
        if (files.length > 0) onPick(files);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const files = [...event.dataTransfer.files];
        if (files.length > 0) onPick(files);
      }}
    />
  );
}

function Drop({ onAdd, said }: { onAdd: (files: File[]) => void; said: readonly Said[] }) {
  return (
    <section aria-labelledby="drop-title" className={styles.card}>
      <h2 id="drop-title" className="sr">
        {t('Add several files at once')}
      </h2>
      <div className={styles.drop}>
        <icons.upload size={24} />
        <span className={styles.dropTitle}>{t('Drop the CSV files here, or choose them')}</span>
        <span className={styles.small}>
          {t.rich(
            'Files are matched by name, such as {0}. One header row, UTF-8, comma-separated.',
            <Name key="name">accounts.csv</Name>,
          )}
        </span>
        <Picker multiple label={t('Choose one or more CSV files')} onPick={onAdd} />
      </div>
      <div role="status" className={styles.said}>
        {said.map((each, i) => (
          <p key={i} data-kind={NEUTRAL.has(each.kind) ? undefined : 'refused'}>
            <SaidWords said={each} />
          </p>
        ))}
      </div>
      <div className={styles.never}>
        <NeverSaved />
        <span className={styles.small}>
          {t(
            'Files are read in memory, checked and discarded. Together at most {0} MB. Use synthetic or test data only.',
            MAX_MEGABYTES,
          )}
        </span>
      </div>
    </section>
  );
}

const NEUTRAL: ReadonlySet<Said['kind']> = new Set(['example_closed', 'own_let_go', 'removed']);

const megabytes = (bytes: number) => Math.ceil((bytes / 1_048_576) * 10) / 10;

function SaidWords({ said }: { said: Said }) {
  switch (said.kind) {
    case 'not_csv':
      return t.rich('{0} was not added: it is not a CSV file.', <Name key="n">{said.given}</Name>);
    case 'unknown_name':
      return t.rich(
        '{0} was not added: its name is not one of the seven. Rename it, or choose it in the row of its file below.',
        <Name key="n">{said.given}</Name>,
      );
    case 'twice':
      return t.rich(
        'Two files named {0} came together, so neither was added. Choose one of them.',
        <Name key="n">{said.file}</Name>,
      );
    case 'same_as':
      return t.rich(
        'This file is already here as {0}, so it was not added as {1}.',
        <Name key="other">{said.other}</Name>,
        <Name key="file">{said.file}</Name>,
      );
    case 'too_large':
      return t(
        'Nothing was added: together the files would be {0} MB, and the limit is {1} MB.',
        megabytes(Math.max(said.bytes, MAX_BYTES + 1)),
        MAX_MEGABYTES,
      );
    case 'example_closed':
      return t('The example is closed. From here on only your own files are checked.');
    case 'own_let_go':
      return t('Your own files were let go. The example stands alone.');
    case 'removed':
      return t.rich('{0} was removed.', <Name key="n">{said.file}</Name>);
  }
}

/** How far the reader is, in one or two sentences, and the next step. */
function Where({ state, hasExample, onChecks, onExample, onDiscard }: FilesProps) {
  const { answer, example, files, busy, failure } = state;
  const added = example ? FILES.length : Object.keys(files).length;
  const missing = REQUIRED_FILES.filter((name) => !example && !files[name]);
  return (
    <section
      id={WHERE_ID}
      tabIndex={-1}
      aria-label={t('Where you are')}
      className={cx(styles.card, styles.where)}
    >
      <p className={styles.text}>{t('{0} of {1} files added', added, FILES.length)}</p>
      <p role="status" className={styles.find}>
        {busy ? (
          t('Checking the files.')
        ) : example && answer ? (
          <>
            {t('The seven example files are checked.')} <NextChoice answer={answer} />
          </>
        ) : missing.length === 2 ? (
          t('Add the two required files to begin.')
        ) : missing.length === 1 ? (
          t.rich('One required file is missing: {0}.', <Name key="n">{missing[0]}</Name>)
        ) : answer && added === FILES.length ? (
          <>
            {t('All seven files are here.')} <NextChoice answer={answer} />
          </>
        ) : answer ? (
          <>
            {t('Both required files are here.')}{' '}
            <NextChoice answer={answer} otherwise={t('Add the rest for the full check.')} />
          </>
        ) : (
          t('The files were not checked.')
        )}
      </p>
      {failure && <Failure error={failure.error} onRetry={state.retry} focusTo={WHERE_ID} />}
      <div className={styles.buttons}>
        {answer ? (
          <Button variant="primary" onClick={onChecks}>
            {t('See the check result')} <span aria-hidden="true">→</span>
          </Button>
        ) : (
          hasExample &&
          !example && (
            <Button variant="primary" onClick={onExample}>
              {t('Use the seven example files')}
            </Button>
          )
        )}
        {added > 0 && <Button onClick={onDiscard}>{t('Discard the files')}</Button>}
      </div>
      {hasExample && (example || added === 0) && (
        <p className={styles.small}>
          {t('The example files are the demo data itself.')}{' '}
          <a href={SAMPLE_FILES_URL} download className={styles.link}>
            {t('Download a small part of them to try')}
          </a>
        </p>
      )}
    </section>
  );
}

function NextChoice({ answer, otherwise }: { answer: FilesCheck; otherwise?: string }) {
  if (answer.blocked_by.length > 0) return t('There is no result until each of them can be read.');
  const sentence = choicesSentence(answer.choices);
  return answer.choices.waiting.length > 0 && sentence ? t(sentence) : (otherwise ?? null);
}

function SevenFiles({ state, onChecks, onFile, onRemove }: FilesProps) {
  return (
    <Panel
      id="seven-title"
      title={t('Seven files')}
      note={t('Two are required. Add the others when you have them.')}
      flush
      aside={
        <p className={styles.legend}>
          <span data-tone="open">
            <b aria-hidden="true">○</b> {t('Waiting')}
          </span>
          <span data-tone="done">
            <b aria-hidden="true">✓</b> {t('Matched')}
          </span>
          <span data-tone="care">
            <b aria-hidden="true">!</b> {t('Your choice')}
          </span>
          <span data-tone="bad">
            <b aria-hidden="true">×</b> {t('To fix')}
          </span>
        </p>
      }
    >
      <div
        role="table"
        aria-label={t('Seven files and their state')}
        className={styles.files}
        data-own={Object.keys(state.files).length > 0 || undefined}
      >
        <div role="row" className={styles.headRow}>
          <span role="columnheader">{t('File')}</span>
          <span role="columnheader">{t('State')}</span>
          <span role="columnheader">{t('What was found')}</span>
          <span role="columnheader">{t('What it unlocks')}</span>
          <span role="columnheader">
            <span className="sr">{t('Choose')}</span>
          </span>
        </div>
        {FILES.map((file) => (
          <FileRow
            key={file}
            file={file}
            state={state}
            onChecks={onChecks}
            onFile={() => onFile(file)}
            onRemove={() => onRemove(file)}
          />
        ))}
      </div>
    </Panel>
  );
}

function FileRow({
  file,
  state,
  onChecks,
  onFile,
  onRemove,
}: {
  file: FileName;
  state: FilesState;
  onChecks: () => void;
  onFile: () => void;
  onRemove: () => void;
}) {
  const own = state.files[file];
  const here = state.example || own !== undefined;
  const required = (REQUIRED_FILES as readonly string[]).includes(file);
  const label = here ? 'Replace {0}' : 'Choose {0}';
  const found = <Found file={file} state={state} here={here} onChecks={onChecks} onFile={onFile} />;
  return (
    <div role="row" className={styles.row}>
      <span role="rowheader" className={styles.fileName}>
        <b translate="no">{file}</b>
        <span data-required={required}>{required ? t('Required') : t('Optional')}</span>
      </span>
      <span role="cell">{stateOf(file, state, here)}</span>
      <span role="cell" className={styles.text}>
        {found}
      </span>
      <span role="cell" className={styles.text}>
        <span className={styles.label}>{t('Unlocks:')} </span>
        {t(UNLOCKS[file])}
      </span>
      <span role="cell" className={styles.pick}>
        <span className={styles.pickButton}>
          {here ? t('Replace') : t('Choose file')}
          <Picker
            id={pickerId(file)}
            label={t(label, file)}
            onPick={(files) => state.add(files.slice(0, 1), file)}
          />
        </span>
        {own && (
          <button
            type="button"
            className={styles.remove}
            aria-label={t('Remove {0}', file)}
            title={t('Remove {0}', file)}
            onClick={onRemove}
          >
            <icons.close size={16} />
          </button>
        )}
      </span>
    </div>
  );
}

/** How many of the file's dates are written in another form, and negative amounts, still to choose. */
function waitingIn(answer: FilesCheck, file: FileName) {
  const found = (check: string) =>
    answer.result?.checks.find(({ id }) => id === check)?.by_file.find((each) => each.file === file)
      ?.found ?? 0;
  const { waiting } = answer.choices;
  return {
    dates: waiting.includes('date_order') ? found('date_format') : 0,
    negative: waiting.includes('negative_amounts') ? found('negative_amount') : 0,
  };
}

function stateOf(file: FileName, { answer, busy }: FilesState, here: boolean) {
  if (!here) {
    return (
      <State mark="○" tone="open">
        {t('Waiting')}
      </State>
    );
  }
  if (busy || !answer) {
    return (
      <State mark={busy ? '…' : '+'} tone="plain">
        {busy ? t('Checking') : t('Added')}
      </State>
    );
  }
  if (troubleOf(answer, file)) {
    return (
      <State mark="×" tone="bad">
        {t('To fix')}
      </State>
    );
  }
  // Without a result nothing was linked, so nothing is matched either.
  if (!answer.result) {
    return (
      <State mark="+" tone="plain">
        {t('Added')}
      </State>
    );
  }
  const { dates, negative } = waitingIn(answer, file);
  return dates + negative > 0 ? (
    <State mark="!" tone="care">
      {t('Your choice')}
    </State>
  ) : (
    <State mark="✓" tone="done">
      {t('Matched')}
    </State>
  );
}

function Found({
  file,
  state: { answer, busy },
  here,
  onChecks,
  onFile,
}: {
  file: FileName;
  state: FilesState;
  here: boolean;
  onChecks: () => void;
  onFile: () => void;
}) {
  if (!here) return t('Not added yet.');
  if (busy) return t('Checking the file.');
  const report = reportOf(answer, file);
  if (!answer || !report) return t('It is checked once both required files are here.');
  const trouble = troubleOf(answer, file);
  if (trouble) {
    return (
      <>
        {trouble === 'unreadable'
          ? t('The server could not read this file.')
          : trouble === 'mapping'
            ? t('Some required fields have no column yet.')
            : trouble === 'not_linked'
              ? t('Its rows name accounts that are not in accounts.')
              : t('No row of it can be used.')}{' '}
        <button
          type="button"
          className={styles.link}
          aria-label={t('See what to fix in {0}', file)}
          onClick={onFile}
        >
          {t('See what to fix')} <span aria-hidden="true">→</span>
        </button>
      </>
    );
  }
  const { dates, negative } = waitingIn(answer, file);
  const rows = report.rows;
  const link = linkOf(answer, file);
  const words =
    dates > 0
      ? t('{0} {0|row|rows}. {1} {1|date is|dates are} not in the standard format.', rows, dates)
      : negative > 0
        ? t('{0} {0|row|rows}. {1} {1|amount is|amounts are} negative.', rows, negative)
        : file === 'accounts' && answer.result
          ? t('{0} {0|row|rows}. Every other file links to it.', rows)
          : !link
            ? t('{0} {0|row|rows}', rows)
            : link.state === 'whole'
              ? t('{0} {0|row|rows}. Every row has a known account.', rows)
              : t(
                  '{0} {0|row|rows}. {1} of rows have a known account.',
                  rows,
                  shareText(link.percent),
                );
  return (
    <>
      {words}
      {dates + negative > 0 && (
        <button
          type="button"
          className={styles.link}
          aria-label={t('Make the choice for {0}', file)}
          onClick={onChecks}
        >
          {t('Make the choice')} <span aria-hidden="true">→</span>
        </button>
      )}
    </>
  );
}
