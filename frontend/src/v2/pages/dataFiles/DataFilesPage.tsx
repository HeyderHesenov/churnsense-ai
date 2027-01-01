/**
 * Data Hub, V2.5 release 2 (``/v2/data-hub``): the reader's own files, up to seven, checked
 * together. Four parts, the one shown in the address: the files, what the checks found, what the
 * data can carry, and how the tables hang together. The page opens with no file; what it holds is
 * in memory only (``useFilesCheck``) and goes with the page or with "Discard the files". Today's
 * check of one file of account snapshots is a part of its own, unchanged.
 */
import { useLayoutEffect, useRef } from 'react';
import { hrefTo, param, useParams } from '../../../app/params';
import { Link } from '../../../app/router';
import { Header } from '../../../components/shell/Header';
import { Button } from '../../../components/ui/Button';
import { Page } from '../../../components/ui/Page';
import { PageTabs, pageTabs } from '../../../components/ui/PageTabs';
import { Skeleton } from '../../../components/ui/States';
import { usePortfolioSummary, type FileName } from '../../api';
import { SECTION } from '../../copy';
import { PageTop } from '../../DataLine';
import DataHubPage from '../DataHubPage';
import { CheckResult, showFile } from './CheckResult';
import styles from './DataFiles.module.css';
import { Failure } from './Failure';
import { Files, FILES_TITLE_ID, pickerId, SNAPSHOT_LINK_ID, WHERE_ID } from './Files';
import { ANALYSES, CHECKS, FILES, REQUIRED_FILES } from './seven';
import { t } from './messages';
import { NameList } from './parts';
import { NoResult, Supports } from './Supports';
import { Tables } from './Tables';
import { useFilesCheck, type FilesState } from './useFilesCheck';

const PATH = '/v2/data-hub';
const TABS = pageTabs([
  { value: 'files', label: 'Files', hint: '{0} required, {1} optional' },
  { value: 'checks', label: 'Check result', hint: '{0} {0|check|checks}' },
  { value: 'supports', label: 'What it supports', hint: '{0} {0|analysis|analyses}' },
  { value: 'tables', label: 'Tables and links', hint: '{0} {0|file|files}' },
]);
const HINTS = {
  files: [REQUIRED_FILES.length, FILES.length - REQUIRED_FILES.length],
  checks: [CHECKS.length],
  supports: [ANALYSES.length],
  tables: [FILES.length],
} as const;
const PARAMS = {
  ...TABS.schema,
  /** ``snapshot``: the check of one file of account snapshots, in place of the seven. */
  check: param.choice(['files', 'snapshot'], 'files'),
};
const BACK_ID = 'seven-files-link';

/** Whether the reader could be put there: it may not be on the page yet. */
function focusOn(id: string): boolean {
  const element = document.getElementById(id);
  element?.focus();
  return element !== null;
}

export default function DataFilesPage() {
  const [{ tab, check }, set] = useParams(PARAMS);
  const state = useFilesCheck();
  const summary = usePortfolioSummary().data;
  // Only the generated history has example files. Until the server says otherwise it is shown.
  const hasExample = summary === undefined || summary.dataset.scale != null;

  // What was pressed may be gone with what it changed: the reader is put where the page goes on.
  const next = useRef<(() => boolean) | null>(null);
  useLayoutEffect(() => {
    if (next.current?.()) next.current = null;
  });
  const shown = useRef(check);
  useLayoutEffect(() => {
    if (shown.current === check) return;
    shown.current = check;
    focusOn(check === 'snapshot' ? BACK_ID : SNAPSHOT_LINK_ID);
  }, [check]);

  const show = (part: typeof tab) => {
    if (part !== tab) set({ tab: part });
  };
  const discard = () => {
    next.current = () => focusOn(FILES_TITLE_ID);
    state.discard();
    show('files');
  };

  if (check === 'snapshot') {
    return (
      <DataHubPage
        before={
          <Link id={BACK_ID} to={hrefTo(PATH, PARAMS, {})} className={styles.back}>
            <span aria-hidden="true">←</span> {t('Back to the seven files')}
          </Link>
        }
      />
    );
  }
  return (
    <>
      <Header section={t(SECTION)} page={t('Data Hub')} />
      <Page>
        <PageTop title={t('Data Hub')}>
          {t(
            'Check your own files, linked by account ID. The other pages keep showing the demo data.',
          )}
        </PageTop>
        <div className={styles.tabs}>
          <PageTabs
            def={{
              ...TABS,
              tabs: TABS.tabs.map((each) => ({
                ...each,
                label: t(each.label),
                hint: t(each.hint, ...HINTS[each.value]),
              })),
            }}
            hinted
            label={t('Data Hub sections')}
            value={tab}
            onChange={show}
          >
            {tab === 'files' ? (
              <Files
                state={state}
                hasExample={hasExample}
                onChecks={() => show('checks')}
                onFile={(file: FileName) => {
                  next.current = () => showFile(file);
                  show('checks');
                }}
                onExample={() => {
                  next.current = () => focusOn(WHERE_ID);
                  state.takeExample();
                }}
                onDiscard={discard}
                onRemove={(file) => {
                  next.current = () => focusOn(pickerId(file));
                  state.remove(file);
                }}
                snapshot={hrefTo(PATH, PARAMS, { check: 'snapshot' })}
              />
            ) : (
              <Result tab={tab} state={state} onDiscard={discard} onFiles={() => show('files')} />
            )}
          </PageTabs>
        </div>
      </Page>
    </>
  );
}

/** One of the three parts that need an answer; before it, what is missing. */
function Result({
  tab,
  state,
  onDiscard,
  onFiles,
}: {
  tab: 'checks' | 'supports' | 'tables';
  state: FilesState;
  onDiscard: () => void;
  onFiles: () => void;
}) {
  const { answer, busy, failure, files } = state;
  if (answer) {
    if (tab === 'checks') {
      return <CheckResult state={state} answer={answer} onDiscard={onDiscard} />;
    }
    if (!answer.result) {
      return <NoResult answer={answer} checks={hrefTo(PATH, PARAMS, { tab: 'checks' })} />;
    }
    return tab === 'supports' ? (
      <Supports result={answer.result} answer={answer} />
    ) : (
      <Tables result={answer.result} answer={answer} />
    );
  }
  if (busy) return <Skeleton label={t('Checking the files.')} rows={3} rowHeight={120} />;
  if (failure) {
    return (
      <section id="result-failed" tabIndex={-1} className={styles.empty}>
        <Failure error={failure.error} onRetry={state.retry} focusTo="result-failed" />
      </section>
    );
  }
  const missing = REQUIRED_FILES.filter((name) => !files[name]);
  const none = Object.keys(files).length === 0;
  return (
    <section aria-labelledby="empty-title" className={styles.empty}>
      <h2 id="empty-title">{none ? t('No file has been added') : t('There is no result yet.')}</h2>
      <p>
        {none
          ? t(
              'Start with accounts and subscriptions. Both need the account ID, so that their rows can be linked.',
            )
          : t.rich('Still needed: {0}.', <NameList key="n" names={missing} />)}
      </p>
      <Button variant="primary" onClick={onFiles}>
        {none ? t('Add the first file') : t('Back to the files')}
      </Button>
    </section>
  );
}
