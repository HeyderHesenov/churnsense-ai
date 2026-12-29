/**
 * Measure (M4, local workflow preview): what was observed after the fact.
 * Logo retention, GRR and NRR per currency, and how much of a window has an
 * observed outcome; experiments declared before enrollment, arms assigned by
 * the server, and a descriptive intention-to-treat comparison; outcomes a person
 * records by hand; and the task-outcome links, as an order in time. Every
 * figure is the API's: nothing here computes a rate, imputes an outcome or
 * names a better arm.
 */
import { useState, type ReactNode } from 'react';
import { param, useParams } from '../../app/params';
import { releaseOpen } from '../../app/releases';
import { Link } from '../../app/router';
import { Header } from '../../components/shell/Header';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { InfoNote } from '../../components/ui/InfoNote';
import { Page } from '../../components/ui/Page';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState, Skeleton } from '../../components/ui/States';
import { Card, CardHeader, StatTile } from '../../components/ui/Surface';
import { SECTION } from '../copy';
import { COPY } from '../profile';
import { PUBLIC_PARTS } from '../public/parts';
import { amount, count, shortDate } from '../format';
import styles from '../V2.module.css';
import {
  useAssociations,
  useCreateTrial,
  useEligible,
  useEnroll,
  useFacts,
  useFactWindows,
  useGenerateSynthetic,
  useRecordFacts,
  useRetentionMeasures,
  useReviseTrial,
  useTrial,
  useTrialAnalysis,
  useTrials,
  type AmountRatio,
  type ArmSummary,
  type CountRatio,
  type EligiblePage,
  type FactSubmission,
  type RecordedFact,
  type TrialAnalysis,
  type TrialDesign,
  type TrialVersion,
  type WorkflowStatus,
} from '../workflow/api';
import {
  ARM_LABEL,
  DESCRIPTIVE_ONLY,
  FACT_STATUS_LABEL,
  MANUAL_FACTS,
  SMALL_ARM_MATURED,
  SOURCE_LABEL,
  STALE_EVIDENCE,
  TEMPORAL_LINK,
} from '../workflow/copy';
import { DemoDay } from '../workflow/DemoDay';
import { t } from '../workflow/messages';
import {
  addDays,
  DateField,
  ExpiredWorkspace,
  LocalNote,
  NameSelect,
  ServerSentence,
  SyntheticFactsBanner,
  TextField,
  WithWorkflow,
  WorkflowRefusal,
  WorkspaceBar,
} from '../workflow/parts';
import { taskAddress } from '../workflow/taskAddress';
import f from '../workflow/Workflow.module.css';
import { t as tm } from './measure/messages';
import m from './measure/Measure.module.css';
import { NotKnown } from './measure/NotKnown';
import { notKnownIn, RangeNotes, RangesMeet, rateOf } from './measure/Range';
import { SmallestDifference } from './measure/SmallestDifference';

const MEASURE_PARAMS = {
  window: param.text({ pattern: /^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/, maxLength: 21 }),
  trial: param.text({ pattern: /^[0-9a-f-]{36}$/, maxLength: 36 }),
  /** The experiment version shown; 0 is the newest, the one that enrolls. */
  version: param.int({ min: 0, max: 10_000, fallback: 0 }),
  page: param.int({ min: 1, max: 10_000, fallback: 1 }),
};

export default function MeasurePage() {
  return (
    <>
      <Header section={t(SECTION)} page={t('Measure')} />
      <Page>
        <PageHeader eyebrow={t(COPY.measureEyebrow)} title={t('Measure')}>
          {t(
            'What was observed after the fact: retention by window and currency, experiments described by assigned arm, and outcomes recorded by hand. Nothing here says why an account stayed or left.',
          )}
        </PageHeader>
        {PUBLIC_PARTS?.OpeningNotice && <PUBLIC_PARTS.OpeningNotice />}
        <WithWorkflow>{(status) => <Body status={status} />}</WithWorkflow>
      </Page>
    </>
  );
}

function Body({ status }: { status: WorkflowStatus }) {
  const [state, set] = useParams(MEASURE_PARAMS);
  const today = status.clock.today;
  return (
    <div className={`${styles.stack} ${f.fitControls}`}>
      {!releaseOpen(1) && <WorkspaceBar status={status} />}
      <ExpiredWorkspace status={status} />
      <SyntheticFactsBanner />
      {!releaseOpen(1) && <LocalNote />}
      <Measures today={today} chosen={state.window} onWindow={(window) => set({ window })} />
      <Trials
        today={today}
        chosen={state.trial}
        chosenVersion={state.version}
        onTrial={(trial) => set({ trial, version: 0 })}
        onVersion={(version) => set({ version })}
      />
      <RecordFact today={today} />
      <Facts page={state.page} onPage={(page) => set({ page })} />
      <LinksCard />
      {releaseOpen(1) && <DemoDay status={status} />}
    </div>
  );
}

/**
 * A measure with no value, and why, in the page's words: the API's reason is one of
 * two, told apart by the window's end and the workflow's date.
 */
function percentOf(ratio: CountRatio | AmountRatio, windowEnd: string, today: string): ReactNode {
  if (ratio.percent !== null) return t('{0}%', ratio.percent);
  return (
    <span className={styles.muted}>
      {windowEnd > today
        ? t(
            'The window ends on {0}, after the workflow’s date: its outcomes are not mature yet.',
            shortDate(windowEnd),
          )
        : t('No matured account in this window has an observed outcome.')}
    </span>
  );
}

/** How each measure is defined, named and worded by the page; the API's own text otherwise. */
const DEFINITIONS: Readonly<Record<string, { label: string; text?: string }>> = {
  starting_cohort: { label: 'Starting cohort' },
  matured: {
    label: 'Matured',
    text: 'The outcome window ended on or before the measurement date, and the outcome was observed on or before it.',
  },
  logo_retention: { label: 'Logo retention' },
  grr: { label: 'GRR' },
  nrr: { label: 'NRR' },
  coverage: { label: 'Outcome coverage' },
  rounding: { label: 'Rounding' },
};

// --- retention measures ---------------------------------------------------------------------

function Measures({
  today,
  chosen,
  onWindow,
}: {
  today: string;
  chosen: string;
  onWindow: (window: string) => void;
}) {
  const windows = useFactWindows();
  const list = windows.data?.windows ?? [];
  const keyOf = (w: { window_start: string; window_end: string }) =>
    `${w.window_start}_${w.window_end}`;
  const current = list.find((w) => keyOf(w) === chosen) ?? list[0];
  const measures = useRetentionMeasures(
    current ? { start: current.window_start, end: current.window_end } : null,
    today,
  );
  return (
    <Card titleId="measures-title">
      <CardHeader
        id="measures-title"
        title={t('Retention by window')}
        subtitle={t('As of {0}, the workflow’s date', shortDate(today))}
        aside={
          list.length > 0 && current ? (
            <Select
              label={t('Outcome window')}
              value={keyOf(current)}
              options={list.map((w) => ({
                value: keyOf(w),
                label: t('{0} to {1}', shortDate(w.window_start), shortDate(w.window_end)),
              }))}
              onChange={onWindow}
            />
          ) : undefined
        }
      />
      {windows.data && <ListedOf shown={list.length} total={windows.data.total} />}
      {windows.isPending ? (
        <Skeleton label={t('Loading the measures…')} rows={2} />
      ) : list.length === 0 || !current ? (
        <EmptyState title={t('No outcome is recorded yet')}>
          {t('Record an outcome below, or generate synthetic outcomes for an experiment.')}
        </EmptyState>
      ) : measures.isError ? (
        <WorkflowRefusal error={measures.error} />
      ) : !measures.data ? (
        <Skeleton label={t('Loading the measures…')} rows={2} />
      ) : (
        <div className={styles.stack}>
          <p className={styles.muted}>
            {t(
              '{0} {0|record|records} in this window: {1} manual, {2} synthetic.',
              current.records,
              current.manual_import,
              current.synthetic_demo,
            )}
          </p>
          <div className={styles.tiles}>
            <StatTile
              label={t('Logo retention')}
              value={percentOf(measures.data.logo_retention, current.window_end, today)}
              sub={t(
                '{0} of {1} accounts with an observed outcome',
                measures.data.logo_retention.numerator,
                measures.data.logo_retention.denominator,
              )}
            />
            <StatTile
              label={t('Outcome coverage')}
              value={percentOf(measures.data.coverage.counts.coverage, current.window_end, today)}
              sub={t(
                '{0} observed of {1} matured',
                measures.data.coverage.counts.observed,
                measures.data.coverage.counts.matured,
              )}
            />
            <StatTile
              label={t('Unknown outcomes')}
              value={count(measures.data.coverage.counts.unknown)}
              sub={t('Counted as neither retained nor churned')}
            />
            <StatTile
              label={t('Not yet observed')}
              value={count(measures.data.coverage.counts.not_yet_observed)}
              sub={t('Never counted as churned or zero MRR')}
            />
          </div>
          {measures.data.revenue.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${f.rowCards}`}>
                <caption className="sr">{t('Revenue retention by currency')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('Currency')}</th>
                    <th scope="col" className={styles.num}>
                      GRR
                    </th>
                    <th scope="col" className={styles.num}>
                      NRR
                    </th>
                    <th scope="col" className={styles.num}>
                      {t('Starting MRR, observed')}
                    </th>
                    <th scope="col" className={styles.num}>
                      {t('Starting MRR, unknown')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {measures.data.revenue.map((r) => (
                    <tr key={r.currency}>
                      <th scope="row" translate="no" className={f.cardLead}>
                        {r.currency}
                      </th>
                      <td className={`${styles.num} ${f.cardWide}`} data-label="GRR">
                        {percentOf(r.grr, current.window_end, today)}
                      </td>
                      <td className={`${styles.num} ${f.cardWide}`} data-label="NRR">
                        {percentOf(r.nrr, current.window_end, today)}
                      </td>
                      <td
                        className={`${styles.num} ${f.cardWide}`}
                        data-label={t('Starting MRR, observed')}
                      >
                        {amount(r.grr.denominator, r.currency)}
                      </td>
                      <td
                        className={`${styles.num} ${f.cardWide}`}
                        data-label={t('Starting MRR, unknown')}
                      >
                        {amount(r.unknown_starting_mrr, r.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul aria-label={t('How these are measured')} className={styles.list}>
            {Object.entries(measures.data.definitions).map(([name, text]) => {
              const known = DEFINITIONS[name];
              return (
                <li key={name}>
                  {known ? (
                    <span className={styles.strong}>{t(known.label)}</span>
                  ) : (
                    <span className={styles.mono} translate="no">
                      {name}
                    </span>
                  )}
                  : {known?.text ? t(known.text) : <ServerSentence text={text} />}
                </li>
              );
            })}
            {measures.data.notes.map((note) => (
              <li key={note}>
                <ServerSentence text={note} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

// --- experiments ----------------------------------------------------------------------------

function Trials({
  today,
  chosen,
  chosenVersion,
  onTrial,
  onVersion,
}: {
  today: string;
  chosen: string;
  chosenVersion: number;
  onTrial: (trial: string) => void;
  onVersion: (version: number) => void;
}) {
  const trials = useTrials();
  const list = trials.data?.experiments ?? [];
  const current = list.find((v) => v.definition.experiment_id === chosen) ?? list[0];
  return (
    <Card titleId="trials-title">
      <CardHeader
        id="trials-title"
        title={t('Experiments')}
        subtitle={t('Declared before enrollment · arms assigned by the server · descriptive')}
        aside={
          list.length > 1 && current ? (
            <NameSelect
              label={t('Experiment')}
              value={current.definition.experiment_id}
              options={list.map((v) => ({
                value: v.definition.experiment_id,
                label: v.definition.name,
              }))}
              onChange={onTrial}
            />
          ) : undefined
        }
      />
      <div className={styles.stack}>
        <InfoNote title={t(DESCRIPTIVE_ONLY.title)}>{t(DESCRIPTIVE_ONLY.body)}</InfoNote>
        {trials.data && <ListedOf shown={list.length} total={trials.data.total} />}
        {trials.isPending ? (
          <Skeleton label={t('Loading the experiments…')} rows={2} />
        ) : current ? (
          <Trial
            key={current.definition.experiment_id}
            newest={current}
            today={today}
            chosenVersion={chosenVersion}
            onVersion={onVersion}
          />
        ) : (
          <p className={styles.muted}>{t('No experiment is declared yet.')}</p>
        )}
        {/* Keyed by the date: a form opened before the date moved never offers a past start. */}
        <NewTrial key={today} today={today} onCreated={onTrial} />
      </div>
    </Card>
  );
}

const ENROLL_SIZES = ['10', '20', '50'] as const;

/**
 * One experiment: every version readable as it was declared, with its own counts and
 * analysis; only the newest one enrolls accounts.
 */
function Trial({
  newest,
  today,
  chosenVersion,
  onVersion,
}: {
  newest: TrialVersion;
  today: string;
  chosenVersion: number;
  onVersion: (version: number) => void;
}) {
  const detail = useTrial(newest.definition.experiment_id);
  const versions = detail.data?.versions ?? [newest];
  const latest = versions[versions.length - 1] ?? newest;
  const version = versions.find((v) => v.definition.version === chosenVersion) ?? latest;
  const active = version.definition.version === latest.definition.version;
  const d = version.definition;
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        {/* A person's own words for the design: data, kept as written. */}
        <span className={styles.strong} translate="no">
          {d.name}
        </span>
        <span className={f.code} translate="no">
          v{d.version}
        </span>
        <span className={f.versionTag} data-active={active}>
          {active ? t('Newest version: the one that enrolls') : t('Superseded: read only')}
        </span>
        {versions.length > 1 && (
          <span className={f.barControls}>
            <Select
              label={t('Version')}
              value={String(d.version)}
              options={versions.map((v) => ({
                value: String(v.definition.version),
                label:
                  v === latest
                    ? t('Version {0} · enrolls', v.definition.version)
                    : t('Version {0} · superseded', v.definition.version),
              }))}
              onChange={(value) => onVersion(Number(value))}
            />
          </span>
        )}
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>{t('Objective')}</dt>
          <dd className={f.wrap} translate="no">
            {d.objective}
          </dd>
        </div>
        <div>
          <dt>{t('Hypothesis')}</dt>
          <dd className={f.wrap} translate="no">
            {d.hypothesis}
          </dd>
        </div>
        <div>
          <dt>{t('Arms')}</dt>
          <dd>
            {d.arms.map((arm) => (
              <span key={arm.arm} className={f.armLine}>
                {t('{0}: {1}%', t(ARM_LABEL[arm.arm]), arm.allocation_percent)} ·{' '}
                <span translate="no">{arm.description}</span>
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>{t('Enrollment')}</dt>
          <dd>{t('{0} to {1}', shortDate(d.enrollment_start), shortDate(d.enrollment_end))}</dd>
        </div>
        <div>
          <dt>{t('Outcome window')}</dt>
          <dd>{t('{0} {0|day|days} after assignment', d.outcome_window_days)}</dd>
        </div>
        <div>
          <dt>{t('Declared')}</dt>
          <dd>{shortDate(d.created.at.slice(0, 10))}</dd>
        </div>
        <div>
          <dt>{t('Assigned')}</dt>
          <dd>
            {t(
              '{0} · control {1}, treatment {2}',
              version.assigned,
              version.control,
              version.treatment,
            )}
          </dd>
        </div>
      </dl>
      {active ? (
        <Enrollment version={version} today={today} />
      ) : (
        <p className={styles.muted}>
          {releaseOpen(1)
            ? tm('Read only. A newer version was declared, so this one changes no more.')
            : t(
                'Only the newest version enrolls accounts. This one is kept exactly as it was declared, with its assignments and outcomes.',
              )}
        </p>
      )}
      {version.assigned > 0 && (
        <Analysis
          key={d.version}
          trialId={d.experiment_id}
          version={d.version}
          asOf={today}
          active={active}
        />
      )}
      {active && (
        <NewTrial
          key={`revise-${String(d.version)}-${today}`}
          today={today}
          base={version}
          onCreated={() => onVersion(0)}
        />
      )}
    </div>
  );
}

function Enrollment({ version, today }: { version: TrialVersion; today: string }) {
  const d = version.definition;
  const eligible = useEligible(d.experiment_id, d.version);
  const enroll = useEnroll();
  const generate = useGenerateSynthetic();
  const [size, setSize] = useState<(typeof ENROLL_SIZES)[number]>('10');
  const open = today >= d.enrollment_start && today <= d.enrollment_end;
  const rows = eligible.data?.rows ?? [];
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        {open ? (
          <>
            <Select
              label={t('Accounts to enroll')}
              value={size}
              options={ENROLL_SIZES.map((value) => ({ value, label: value }))}
              onChange={setSize}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={enroll.isPending || rows.length === 0}
              onClick={() =>
                enroll.mutate({
                  trialId: d.experiment_id,
                  version: d.version,
                  accounts: rows.slice(0, Number(size)).map((r) => r.account_id),
                })
              }
            >
              {t('Enroll the next eligible accounts')}
            </Button>
          </>
        ) : (
          <span className={styles.muted}>
            {today < d.enrollment_start
              ? t('Enrollment has not started yet.')
              : t('Enrollment has ended.')}
          </span>
        )}
        <Button
          size="sm"
          variant="secondary"
          disabled={generate.isPending || version.assigned === 0}
          onClick={() => generate.mutate({ trialId: d.experiment_id, version: d.version })}
        >
          {t('Generate synthetic outcomes')}
        </Button>
      </div>
      {eligible.data && open && <Eligibility page={eligible.data} />}
      {enroll.isSuccess && (
        <p role="status" className={f.done}>
          {t(
            '{0} {0|account|accounts} enrolled; the server assigned each arm at random.',
            enroll.data.assignments.length,
          )}
        </p>
      )}
      {enroll.isError && (
        <div role="alert">
          <WorkflowRefusal error={enroll.error} />
        </div>
      )}
      {generate.isSuccess && (
        <div role="status" className={styles.stack}>
          <SyntheticFactsBanner />
          <p className={styles.body}>
            {t(
              '{0} recorded, {1} left missing on purpose, {2} not yet matured, {3} already recorded.',
              generate.data.recorded,
              generate.data.left_missing,
              generate.data.immature,
              generate.data.already_recorded,
            )}
          </p>
        </div>
      )}
      {generate.isError && (
        <div role="alert">
          <WorkflowRefusal error={generate.error} />
        </div>
      )}
    </div>
  );
}

/** Who may be enrolled, the age of the snapshot that admits them, and who is left out and why. */
function Eligibility({ page }: { page: EligiblePage }) {
  const oldest = page.rows.reduce<EligiblePage['rows'][number] | null>(
    (found, row) =>
      found === null || row.snapshot_age_days > found.snapshot_age_days ? row : found,
    null,
  );
  const left = page.excluded;
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>
        {t('{0} eligible {0|account|accounts} not yet enrolled.', page.total)}
        {oldest && (
          <>
            {' '}
            {t(
              'Baseline snapshot of {0}: {1} {1|day|days} old on the simulated date (the limit is {2}).',
              shortDate(oldest.snapshot_date),
              oldest.snapshot_age_days,
              page.max_evidence_age_days,
            )}
          </>
        )}
      </p>
      <p className={styles.muted}>
        {t(
          'Not offered: {0} not paying, {1} already in this version, {2} in an experiment whose outcome window overlaps, {3} on stale evidence.',
          left.not_paying,
          left.already_in_this_version,
          left.overlapping_assignment,
          left.stale_assessment,
        )}
      </p>
      {left.stale_assessment > 0 && (
        <InfoNote title={t(STALE_EVIDENCE.title)}>
          {t(STALE_EVIDENCE.body, page.max_evidence_age_days)}
        </InfoNote>
      )}
    </div>
  );
}

function armName(arm: ArmSummary['arm']): string {
  return t(ARM_LABEL[arm]).toLowerCase();
}

/** One arm, or both joined in the reader's language. */
function armList(arms: readonly ArmSummary['arm'][]): string {
  const [first, second] = arms.map(armName);
  return second === undefined ? (first ?? '') : t('{0} and {1}', first ?? '', second);
}

/** Each arm with a count of the kind, as "control: 2, treatment: 3". */
function armCounts(
  arms: readonly ArmSummary[],
  field: 'immature' | 'missing' | 'unknown' | 'matured',
): string {
  return arms
    .filter((arm) => arm[field] > 0)
    .map((arm) => t('{0}: {1}', armName(arm.arm), count(arm[field])))
    .join(', ');
}

function ittComparisonUnavailable(arms: readonly ArmSummary[]): string {
  return t(
    'The comparison needs a complete-data ITT retention rate in both arms. Not available for: {0}.',
    armList(arms.filter((s) => s.itt_retention_rate.percent === null).map((s) => s.arm)),
  );
}

/**
 * A limitation in the page's words, from its code and the analysis's own counts; the
 * API's sentence only for a code this page does not know.
 */
function limitation(code: string, message: string, a: TrialAnalysis): ReactNode {
  const arms: readonly ArmSummary[] = [a.control, a.treatment];
  switch (code) {
    case 'descriptive_only':
      return t(
        'The comparison describes observed outcomes by assigned arm. It does not establish causality or statistical significance.',
      );
    case 'immature_assignments':
      return t(
        'Not yet in the matured population, as their outcome window ends after the measurement date: {0}.',
        armCounts(arms, 'immature'),
      );
    case 'missing_outcomes':
      return t(
        'Assigned accounts with no outcome recorded and observed by the measurement date: {0}.',
        armCounts(arms, 'missing'),
      );
    case 'unknown_outcomes':
      return t(
        'Assigned accounts with an outcome recorded as unknown: {0}.',
        armCounts(arms, 'unknown'),
      );
    case 'incomplete_outcome_data':
      return t(
        'The ITT retention rate is unavailable for {0}: missing and unknown outcomes are not imputed. The observed-outcome diagnostic leaves those accounts out, so it is not the ITT estimate.',
        armList(
          arms
            .filter((s) => s.itt_retention_rate.unavailable === 'incomplete_outcome_data')
            .map((s) => s.arm),
        ),
      );
    case 'itt_comparison_unavailable':
      return ittComparisonUnavailable(arms);
    case 'small_arm':
      return t(
        'Arms with fewer than {0} matured accounts: {1}. Each account moves the rate by several points.',
        count(SMALL_ARM_MATURED),
        armCounts(
          arms.filter((s) => s.matured > 0 && s.matured < SMALL_ARM_MATURED),
          'matured',
        ),
      );
    case 'outcomes_not_used':
      return t(
        'Outcome records that match no assignment’s account and outcome window, and are not in this analysis: {0}.',
        count(a.outcomes_not_used),
      );
    default:
      return <ServerSentence text={message} />;
  }
}

function ittRate(arm: ArmSummary): ReactNode {
  const rate = arm.itt_retention_rate;
  if (rate.percent !== null) return t('{0}%', rate.percent);
  return (
    <span className={styles.muted}>
      {rate.unavailable === 'no_matured_assignments'
        ? t('No assignment in this arm has matured yet.')
        : t(
            'Incomplete: {0} missing and {1} unknown of {2} matured. No outcome is imputed, so there is no ITT rate.',
            rate.missing,
            rate.unknown,
            rate.population,
          )}
    </span>
  );
}

function Analysis({
  trialId,
  version,
  asOf,
  active,
}: {
  trialId: string;
  version: number;
  asOf: string;
  /** The newest version: an older one is only read. */
  active: boolean;
}) {
  const analysis = useTrialAnalysis(trialId, version, asOf);
  const ranges = releaseOpen(1);
  if (analysis.isPending) return <Skeleton label={t('Loading the analysis…')} rows={2} />;
  // Read again after an answer below was lost, it may fail too: what is being written stays.
  if (analysis.isError && !(ranges && analysis.data))
    return <WorkflowRefusal error={analysis.error} />;
  const a = analysis.data;
  const arms: readonly ArmSummary[] = [a.control, a.treatment];
  const diff = a.itt_retention_rate_difference;
  const observed = a.observed_outcome_difference;
  return (
    <div className={styles.stack}>
      <p className={styles.legend}>
        {t('Version {0}: intention-to-treat description as of {1}', version, shortDate(a.as_of))}
      </p>
      {analysis.isError && <WorkflowRefusal error={analysis.error} />}
      {ranges && <RangesMeet analysis={a} />}
      <div className={styles.tableWrap}>
        <table className={`${styles.table} ${f.rowCards}`}>
          <caption className="sr">{t('Assigned accounts by arm')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Arm')}</th>
              <th scope="col" className={styles.num}>
                {t('Assigned')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Matured')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Retained')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Churned')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Unknown')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Missing')}
              </th>
              <th scope="col">{t('ITT retention')}</th>
            </tr>
          </thead>
          <tbody>
            {arms.map((arm) => (
              <tr key={arm.arm}>
                <th scope="row" className={f.cardLead}>
                  {t(ARM_LABEL[arm.arm])}
                </th>
                {(
                  [
                    ['Assigned', arm.assigned],
                    ['Matured', arm.matured],
                    ['Retained', arm.retained],
                    ['Churned', arm.churned],
                    ['Unknown', arm.unknown],
                    ['Missing', arm.missing],
                  ] as const
                ).map(([label, value]) => (
                  <td key={label} className={`${styles.num} ${f.cardWide}`} data-label={t(label)}>
                    {count(value)}
                  </td>
                ))}
                <td className={f.cardWide} data-label={t('ITT retention')}>
                  {ranges && rateOf(arm) !== null ? (
                    <span className={m.rate}>{rateOf(arm)}</span>
                  ) : (
                    ittRate(arm)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ranges && <RangeNotes analysis={a} />}
      {ranges && active && <NotKnown trialId={trialId} version={version} due={notKnownIn(a)} />}
      <dl className={styles.facts}>
        <div>
          <dt>{t('ITT difference, treatment minus control')}</dt>
          <dd>
            {diff.treatment_minus_control_pp !== null ? (
              t('{0} pp', diff.treatment_minus_control_pp)
            ) : (
              <span className={styles.muted}>{ittComparisonUnavailable(arms)}</span>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('Observed outcomes only (a diagnostic, not the ITT estimate)')}</dt>
          <dd>
            {observed.treatment_minus_control_pp !== null ? (
              t('{0} pp', observed.treatment_minus_control_pp)
            ) : (
              <span className={styles.muted}>
                {t(
                  'The diagnostic needs an observed outcome in both arms. None for: {0}.',
                  armList(
                    arms
                      .filter((s) => s.observed_outcome_diagnostic.observed === 0)
                      .map((s) => s.arm),
                  ),
                )}
              </span>
            )}
          </dd>
        </div>
      </dl>
      <ul aria-label={t('Limitations')} className={styles.list}>
        <li>
          <ServerSentence text={a.statement} />
        </li>
        {a.limitations.map((l) => (
          <li key={l.code}>{limitation(l.code, l.message, a)}</li>
        ))}
      </ul>
    </div>
  );
}

const CONTROL_SHARES = ['50', '30', '70'] as const;
type ControlShare = (typeof CONTROL_SHARES)[number];

function shareOf(base: TrialVersion | undefined): ControlShare {
  const control = String(
    base?.definition.arms.find((a) => a.arm === 'control')?.allocation_percent,
  );
  return CONTROL_SHARES.find((share) => share === control) ?? '50';
}

/**
 * A new experiment, or with ``base`` its next version: the design starts as the
 * newest one's, and the versions before it stay exactly as they were.
 */
function NewTrial({
  today,
  base,
  onCreated,
}: {
  today: string;
  base?: TrialVersion;
  onCreated: (trial: string) => void;
}) {
  const create = useCreateTrial();
  const revise = useReviseTrial();
  const sending = base ? revise : create;
  const was = base?.definition;
  const [name, setName] = useState(was?.name ?? '');
  const [objective, setObjective] = useState(was?.objective ?? '');
  const [hypothesis, setHypothesis] = useState(was?.hypothesis ?? '');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 6));
  const [days, setDays] = useState(String(was?.outcome_window_days ?? 30));
  const [control, setControl] = useState<ControlShare>(shareOf(base));
  const [shown, setShown] = useState(false);
  const describe = (arm: 'control' | 'treatment', fallback: string) =>
    was?.arms.find((a) => a.arm === arm)?.description ?? t(fallback);
  return (
    <details className={f.option} onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary className={styles.strong}>
        {was ? t('Revise as version {0}', was.version + 1) : t('Declare a new experiment')}
      </summary>
      {releaseOpen(1) && shown && (
        <SmallestDifference start={start} days={days} control={control} />
      )}
      <form
        className={f.form}
        onSubmit={(event) => {
          event.preventDefault();
          const design: TrialDesign = {
            name,
            objective,
            hypothesis,
            arms: [
              {
                arm: 'control',
                allocation_percent: Number(control),
                description: describe('control', 'Business as usual.'),
              },
              {
                arm: 'treatment',
                allocation_percent: 100 - Number(control),
                description: describe(
                  'treatment',
                  'A human-led check-in (simulated; nothing is sent).',
                ),
              },
            ],
            enrollment_start: start,
            enrollment_end: end,
            outcome_window_days: Number(days),
            primary_metric: 'logo_retention_rate',
            randomization_unit: 'account',
            analysis_principle: 'intention_to_treat',
          };
          if (was) {
            revise.mutate(
              { trialId: was.experiment_id, baseVersion: was.version, design },
              { onSuccess: (made) => onCreated(made.experiment_id) },
            );
          } else {
            create.mutate(design, { onSuccess: (made) => onCreated(made.experiment_id) });
          }
        }}
      >
        <TextField label={t('Name')} value={name} onChange={setName} maxLength={120} multiline />
        <TextField
          label={t('Objective')}
          value={objective}
          onChange={setObjective}
          maxLength={1000}
          multiline
        />
        <TextField
          label={t('Hypothesis')}
          value={hypothesis}
          onChange={setHypothesis}
          maxLength={1000}
          multiline
        />
        <DateField label={t('Enrollment starts')} value={start} min={today} onChange={setStart} />
        <DateField label={t('Enrollment ends')} value={end} min={start} onChange={setEnd} />
        <TextField
          label={t('Outcome window, days')}
          value={days}
          onChange={setDays}
          inputMode="numeric"
          maxLength={3}
        />
        <Select
          layout="stacked"
          label={t('Control share')}
          value={control}
          options={CONTROL_SHARES.map((value) => ({
            value,
            label: t('{0}% control', value),
          }))}
          onChange={setControl}
        />
        <Button type="submit" size="sm" variant="primary" disabled={sending.isPending}>
          {was ? t('Declare version {0}', was.version + 1) : t('Declare the experiment')}
        </Button>
        {sending.isError && (
          <span role="alert" className={f.formWide}>
            <WorkflowRefusal error={sending.error} />
          </span>
        )}
      </form>
      <p className={styles.muted}>
        {was
          ? t(
              'The new version enrolls from now on. Version {0} and those before it stay readable exactly as they were, with their assignments and outcomes, and enroll no one.',
              was.version,
            )
          : t(
              'A declared experiment never changes: a changed design is a new version. Arms are always chosen by the server.',
            )}
      </p>
    </details>
  );
}

// --- outcomes recorded by hand --------------------------------------------------------------

const FACT_STATUSES = ['retained', 'churned', 'unknown'] as const;

function RecordFact({ today }: { today: string }) {
  const record = useRecordFacts();
  const [account, setAccount] = useState('');
  const [start, setStart] = useState(addDays(today, -30));
  const [end, setEnd] = useState(today);
  const [state, setState] = useState<(typeof FACT_STATUSES)[number]>('retained');
  const [currency, setCurrency] = useState('USD');
  const [starting, setStarting] = useState('');
  const [ending, setEnding] = useState('');
  return (
    <Card titleId="record-title">
      <CardHeader
        id="record-title"
        title={t('Record an outcome')}
        subtitle={t('Stored as a manual import, for a demo account')}
      />
      <div className={styles.stack}>
        <p className={styles.muted}>
          <strong>{t(MANUAL_FACTS.title)}</strong> {t(MANUAL_FACTS.body)}
        </p>
        <form
          className={f.form}
          onSubmit={(event) => {
            event.preventDefault();
            const fact: FactSubmission = {
              account_id: account.trim(),
              window_start: start,
              window_end: end,
              observed_on: end,
              status: state,
              currency: currency.trim().toUpperCase(),
              starting_mrr: starting.trim(),
              ending_mrr:
                state === 'unknown' ? null : state === 'churned' ? '0' : ending.trim() || null,
            };
            record.mutate([fact]);
          }}
        >
          <TextField
            label={t('Account ID')}
            value={account}
            onChange={setAccount}
            maxLength={128}
            placeholder="DEMO-ACC-000001"
          />
          <DateField label={t('Window starts')} value={start} onChange={setStart} />
          <DateField label={t('Window ends (observed on)')} value={end} onChange={setEnd} />
          <Select
            layout="stacked"
            label={t('Outcome')}
            value={state}
            options={FACT_STATUSES.map((value) => ({
              value,
              label: t(FACT_STATUS_LABEL[value]),
            }))}
            onChange={setState}
          />
          <TextField label={t('Currency')} value={currency} onChange={setCurrency} maxLength={3} />
          <TextField
            label={t('Starting MRR')}
            value={starting}
            onChange={setStarting}
            inputMode="decimal"
            maxLength={20}
          />
          {state === 'retained' && (
            <TextField
              label={t('Ending MRR')}
              value={ending}
              onChange={setEnding}
              inputMode="decimal"
              maxLength={20}
            />
          )}
          <Button type="submit" size="sm" variant="primary" disabled={record.isPending}>
            {t('Record the outcome')}
          </Button>
          {record.isError && (
            <span role="alert" className={f.formWide}>
              <WorkflowRefusal error={record.error} />
            </span>
          )}
        </form>
        {record.isSuccess && (
          <p role="status" className={f.done}>
            {t('Recorded as a manual import.')}
          </p>
        )}
      </div>
    </Card>
  );
}

function Facts({ page, onPage }: { page: number; onPage: (page: number) => void }) {
  const facts = useFacts(page);
  if (!facts.data) return null;
  const synthetic = facts.data.rows.some((r) => r.provenance.source_system === 'synthetic_demo');
  return (
    <Card titleId="facts-title" variant="flush">
      <div className={f.flushHeader}>
        <CardHeader
          id="facts-title"
          title={t('Recorded outcomes')}
          subtitle={t('{0} {0|record|records}, newest window first', facts.data.total)}
        />
      </div>
      {synthetic && (
        <div className={styles.inset}>
          <SyntheticFactsBanner />
        </div>
      )}
      <div className={styles.tableWrap}>
        <table className={`${styles.table} ${f.rowCards}`}>
          <caption className="sr">{t('Recorded outcomes')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Account')}</th>
              <th scope="col">{t('Window')}</th>
              <th scope="col">{t('Outcome')}</th>
              <th scope="col" className={styles.num}>
                {t('Starting MRR')}
              </th>
              <th scope="col" className={styles.num}>
                {t('Ending MRR')}
              </th>
              <th scope="col">{t('Source')}</th>
            </tr>
          </thead>
          <tbody>
            {facts.data.rows.map((r) => (
              // The outcome as it counts, with the record it corrects beside it.
              <tr key={r.outcome_id}>
                <th scope="row" translate="no" className={f.cardLead}>
                  {r.account_id}
                </th>
                <td className={f.cardWide} data-label={t('Window')}>
                  {t('{0} to {1}', shortDate(r.window_start), shortDate(r.window_end))}
                </td>
                <td className={f.cardAside}>
                  {t(FACT_STATUS_LABEL[r.status])}
                  {releaseOpen(1) && (
                    <FirstRecord
                      now={r}
                      first={facts.data.first_records.find((o) => o.outcome_id === r.outcome_id)}
                    />
                  )}
                </td>
                <td className={`${styles.num} ${f.cardWide}`} data-label={t('Starting MRR')}>
                  {amount(r.starting_mrr, r.currency)}
                </td>
                <td className={`${styles.num} ${f.cardWide}`} data-label={t('Ending MRR')}>
                  {r.ending_mrr === null ? '—' : amount(r.ending_mrr, r.currency)}
                </td>
                <td className={f.cardWide} data-label={t('Source')}>
                  {t(SOURCE_LABEL[r.provenance.source_system])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.inset}>
        <Pagination
          page={facts.data.page}
          pages={facts.data.pages}
          onPage={onPage}
          note={t('{0} {0|record|records} shown of {1}', facts.data.rows.length, facts.data.total)}
        />
      </div>
    </Card>
  );
}

/** What was recorded first about an outcome that was corrected since, and both days. */
function FirstRecord({ now, first }: { now: RecordedFact; first: RecordedFact | undefined }) {
  if (!first) return null;
  const day = (o: RecordedFact) => shortDate(o.provenance.recorded.at.slice(0, 10));
  return (
    <span className={m.first}>
      {tm('First record: {0}, {1}', t(FACT_STATUS_LABEL[first.status]).toLowerCase(), day(first))}
      <br />
      {tm('Correction: {0}', day(now))}
    </span>
  );
}

/** Said when a list holds only the latest of more records than it shows. */
function ListedOf({ shown, total }: { shown: number; total: number }) {
  if (total <= shown) return null;
  return (
    <p className={styles.muted}>
      {t('The latest {0} of {1} are listed here.', count(shown), count(total))}
    </p>
  );
}

function LinksCard() {
  const links = useAssociations();
  if (!links.data) return null;
  return (
    <Card titleId="links-title">
      <CardHeader
        id="links-title"
        title={t('Tasks and outcomes, in time')}
        subtitle={t('{0} {0|link|links}', links.data.total)}
      />
      <div className={styles.stack}>
        <InfoNote title={t(TEMPORAL_LINK.title)}>{t(TEMPORAL_LINK.body)}</InfoNote>
        <ListedOf shown={links.data.associations.length} total={links.data.total} />
        {links.data.associations.length === 0 ? (
          <p className={styles.muted}>
            {t('No link yet. Open a completed task on the Actions page to link it.')}
          </p>
        ) : (
          <ul aria-label={t('Task-outcome links')} className={styles.list}>
            {links.data.associations.map((a) => (
              <li key={a.association_id}>
                {releaseOpen(1) ? (
                  <Link className={f.inlineLink} to={taskAddress(a.task_id)}>
                    <span translate="no">{a.account_id}</span>
                  </Link>
                ) : (
                  <span translate="no">{a.account_id}</span>
                )}{' '}
                · <ServerSentence text={a.playbook.title} />{' '}
                {t(
                  'completed {0}; {1} in the window {2} to {3}',
                  shortDate(a.task_completed_on),
                  t(FACT_STATUS_LABEL[a.outcome_status]).toLowerCase(),
                  shortDate(a.window_start),
                  shortDate(a.window_end),
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
