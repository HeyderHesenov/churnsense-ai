/**
 * Measure, V2.5 release 1 (``/v2/measure``): what happened afterwards, in three parts. How many
 * customers stayed, what the experiments show, and the outcomes as they were recorded. The API
 * works out every figure shown here; nothing on the page says why an account stayed or left.
 */
import { param, useParams, type Values } from '../../app/params';
import { Header } from '../../components/shell/Header';
import { Page } from '../../components/ui/Page';
import { PageTabs, pageTabs } from '../../components/ui/PageTabs';
import { SECTION } from '../copy';
import { dayOf, PageTop } from '../DataLine';
import { PUBLIC_PARTS } from '../public/parts';
import { useWorkflowStatus, type WorkflowStatus } from '../workflow/api';
import { SYNTHETIC_FACTS_BANNER } from '../workflow/copy';
import { DemoDay } from '../workflow/DemoDay';
import { ExpiredWorkspace, personName, WithWorkflow } from '../workflow/parts';
import f from '../workflow/Workflow.module.css';
import { Experiments } from './measure/Experiments';
import { t } from './measure/messages';
import { Outcomes } from './measure/Outcomes';
import styles from './measure/Page.module.css';
import { Retention } from './measure/Retention';

const TABS = pageTabs([
  { value: 'retention', label: 'Retention', hint: 'By window and currency' },
  { value: 'experiments', label: 'Experiments', hint: 'Compared by lot' },
  { value: 'outcomes', label: 'Outcomes', hint: 'Recorded by account' },
]);
const MEASURE_PARAMS = {
  /** The part shown; an address from before the parts names none (``partOf``). */
  tab: param.optional(['retention', 'experiments', 'outcomes']),
  /** "2026-10-01_2026-10-31": an outcome window's start and end, as the API names it. */
  window: param.text({ pattern: /^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/, maxLength: 21 }),
  trial: param.text({ pattern: /^[0-9a-f-]{36}$/, maxLength: 36 }),
  /** The experiment's version; the newest without one. */
  version: param.optionalInt({ min: 0, max: 10_000 }),
  page: param.optionalInt({ min: 1, max: 10_000 }),
};
type State = Values<typeof MEASURE_PARAMS>;

/**
 * The part an address opens. The tab it names comes first; without one, what it chooses: an
 * experiment is the narrowest choice, then a page of the outcomes, then a window.
 */
function partOf({ tab, trial, version, page }: State) {
  if (tab) return tab;
  if (trial || version !== null) return 'experiments';
  return page === null ? 'retention' : 'outcomes';
}

export default function MeasureRulesPage() {
  const status = useWorkflowStatus();
  return (
    <>
      <Header section={t(SECTION)} page={t('Measure')} />
      <Page>
        <PageTop title={t('Measure')} today={dayOf(status)}>
          {t('What happened afterwards. Only a comparison by lot may be read as an effect.')}
        </PageTop>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
        {/* Kept while its data is known: a lost network leaves what was read and typed. */}
        <WithWorkflow keep>{(workspace) => <Body status={workspace} />}</WithWorkflow>
      </Page>
    </>
  );
}

function Body({ status }: { status: WorkflowStatus }) {
  const [state, set] = useParams(MEASURE_PARAMS);
  const { today } = status.clock;
  const tab = partOf(state);
  const people = new Map<string, string>(
    [status.principal, ...status.assignees].map((p) => [p.member_id, personName(p)]),
  );
  return (
    <div className={`${styles.body} ${f.fitControls}`}>
      <ExpiredWorkspace status={status} />
      <p role="note" aria-label={t('About these outcomes')} className={styles.small}>
        {t(SYNTHETIC_FACTS_BANNER)}
      </p>
      <div className={styles.tabs}>
        <PageTabs
          def={{
            ...TABS,
            tabs: TABS.tabs.map((each) => ({ ...each, label: t(each.label), hint: t(each.hint) })),
          }}
          hinted
          label={t('Measure sections')}
          value={tab}
          onChange={(next) => {
            if (next !== tab) set({ tab: next });
          }}
        >
          {tab === 'retention' ? (
            <Retention
              today={today}
              chosen={state.window}
              onWindow={(window) => set({ tab, window })}
            />
          ) : tab === 'experiments' ? (
            <Experiments
              today={today}
              trial={state.trial}
              version={state.version}
              onChoose={(chosen) => set({ tab, ...chosen })}
            />
          ) : (
            <Outcomes
              today={today}
              page={state.page ?? 1}
              people={people}
              onPage={(page) => set({ tab, page })}
            />
          )}
        </PageTabs>
        {/* Each part's own end: it waits for what stands above it. */}
        <DemoDay key={tab} status={status} />
      </div>
    </div>
  );
}
