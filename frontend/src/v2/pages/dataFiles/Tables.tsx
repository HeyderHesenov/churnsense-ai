/**
 * Data Hub, fourth part: how the files hang together by the account, what was read of each, and
 * what no cleaning can bring back.
 */
import type { FileName, FilesCheck, FilesResult } from '../../api';
import { count } from '../../format';
import styles from './DataFiles.module.css';
import { FILES } from './seven';
import { t } from './messages';
import { Name, NameList, Panel, Waits } from './parts';
import { shareText } from './words';

/** Where each file stands beside accounts: its row, left (0) or right (1). In the files' order. */
const PLACES = [
  ['subscriptions', 0, 0],
  ['usage_weekly', 1, 0],
  ['invoices', 0, 1],
  ['support_tickets', 1, 1],
  ['account_events', 2, 0],
  ['nps_surveys', 2, 1],
] as const satisfies readonly (readonly [FileName, number, number])[];

interface Props {
  result: FilesResult;
  answer: FilesCheck;
}

export function Tables({ result, answer }: Props) {
  return (
    <div className={styles.part}>
      <Panel
        id="map-title"
        title={t('How the tables link')}
        note={t.rich(
          'Share of rows in each table whose account exists in {0}.',
          <Name key="n">accounts</Name>,
        )}
      >
        <Map answer={answer} result={result} />
        {result.links.some(({ state }) => state === 'partly') && (
          <p className={styles.small}>
            {t.rich(
              'A dashed line means some rows point to an account that is not in {0}. Those rows are set aside.',
              <Name key="n">accounts</Name>,
            )}
          </p>
        )}
      </Panel>
      <div className={styles.pair} data-wide="left">
        <FilesRead answer={answer} result={result} />
        <Gaps result={result} />
      </div>
    </div>
  );
}

const rowsOf = (answer: FilesCheck, file: FileName) =>
  answer.files.find((report) => report.file === file);

function Map({ answer, result }: Props) {
  const accounts = rowsOf(answer, 'accounts');
  return (
    <ul className={styles.map} aria-labelledby="map-title">
      <li className={styles.hub}>
        <b translate="no">accounts</b>
        <span className={styles.small}>{t('{0} {0|row|rows}', accounts?.rows ?? 0)}</span>
      </li>
      {PLACES.map(([file, row, side]) => {
        const report = rowsOf(answer, file);
        const link = result.links.find((each) => each.file === file);
        const unreadable = report?.status === 'unreadable';
        const state = link?.state ?? (report ? 'not_linked' : 'absent');
        return (
          <li key={file} data-row={row} data-side={side} data-state={state}>
            <span className={styles.line}>
              {state === 'absent'
                ? null
                : state === 'not_linked'
                  ? t('Not linked')
                  : shareText(link?.percent ?? '0')}
            </span>
            <span className={styles.table}>
              <b translate="no">{file}</b>
              <span className={styles.small}>
                {!report
                  ? t('Not added yet.')
                  : unreadable
                    ? t('Not read')
                    : t('{0} {0|row|rows}', report.rows)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function FilesRead({ answer, result }: Props) {
  const repeated = answer.files.reduce((sum, file) => sum + file.repeated, 0);
  return (
    <Panel id="read-title" title={t('Files read')} flush>
      <div role="table" aria-labelledby="read-title" className={styles.read}>
        <div role="row" className={styles.headRow}>
          <span role="columnheader">{t('File')}</span>
          {['Rows', 'Columns', 'Duplicates', 'Known account'].map((name) => (
            <span key={name} role="columnheader" data-num="">
              {t(name)}
            </span>
          ))}
        </div>
        {FILES.map((name) => {
          const report = rowsOf(answer, name);
          const link = result.links.find((each) => each.file === name);
          const read = report && report.status !== 'unreadable';
          return (
            <div key={name} role="row" className={styles.row}>
              <span role="rowheader" translate="no">
                {name}
              </span>
              {read ? (
                <>
                  <span role="cell" data-num="" data-strong="">
                    {count(report.rows)}
                  </span>
                  <Figure name="Columns">{count(report.column_count)}</Figure>
                  <Figure name="Duplicates">{count(report.repeated)}</Figure>
                  <Figure name="Known account">{link ? shareText(link.percent) : '–'}</Figure>
                </>
              ) : (
                <span role="cell" data-num="" data-span="" className={styles.small}>
                  {report ? t('Not read') : t('Not added yet.')}
                </span>
              )}
            </div>
          );
        })}
        <div role="row" className={styles.row} data-total="">
          <span role="rowheader">{t('All files')}</span>
          <span role="cell" data-num="" data-strong="">
            {count(result.rows)}
          </span>
          <span role="cell" />
          <Figure name="Duplicates">{count(repeated)}</Figure>
          <span role="cell" />
        </div>
      </div>
    </Panel>
  );
}

function Figure({ name, children }: { name: string; children: string }) {
  return (
    <span role="cell" data-num="">
      <span className={styles.label}>{t(name)} </span>
      {children}
    </span>
  );
}

function Gaps({ result: { missing } }: { result: FilesResult }) {
  const share = (percent: string | null) => (percent === null ? null : shareText(percent));
  const gaps: readonly {
    figure: string | null;
    words: string;
    needs: readonly string[];
    waits?: typeof missing.paying_waits_for;
  }[] = [
    {
      figure: missing.paying_never_used === null ? null : count(missing.paying_never_used),
      words: t('paying {0|account|accounts} never sent usage.', missing.paying_never_used ?? 0),
      needs: ['usage_weekly'],
      waits: missing.paying_waits_for,
    },
    {
      figure: share(missing.surveys_unanswered_percent),
      words: t('of surveys were not answered.'),
      needs: ['nps_surveys'],
    },
    {
      figure: share(missing.cancellations_without_reason_percent),
      words: t('of cancellations have no reason.'),
      needs: ['subscriptions.end_reason', 'subscriptions.cancellation_reason'],
    },
  ];
  return (
    <Panel
      id="missing-title"
      title={t('What is missing')}
      note={t('Gaps that no cleaning step can fill.')}
    >
      <ul aria-labelledby="missing-title" className={styles.gaps}>
        {gaps.map(({ figure, words, needs, waits = [] }) => (
          <li key={words}>
            <b className={styles.big}>{figure ?? '—'}</b>
            <span className={styles.text}>{words}</span>
            {figure === null ? (
              <span className={styles.small}>
                {t.rich('Not checked. Needs {0}.', <NameList key="n" names={needs} />)}
              </span>
            ) : (
              <Waits on={waits} />
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
