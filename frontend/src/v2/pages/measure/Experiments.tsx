/**
 * Measure, second part: the experiments, one at a time. A design is declared before anyone is
 * enrolled, the server draws each account's arm, and the page describes what was observed: it
 * runs no test and calls no arm better. Every version stays readable as it was declared.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Disclosure } from '../../../components/ui/Disclosure';
import { Select } from '../../../components/ui/Field';
import { ErrorState, Skeleton } from '../../../components/ui/States';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { shortDate } from '../../format';
import v2 from '../../V2.module.css';
import {
  useEligible,
  useTrial,
  useTrialAnalysis,
  useTrials,
  type EligiblePage,
  type TrialAnalysis,
  type TrialVersion,
} from '../../workflow/api';
import { ARM_LABEL } from '../../workflow/copy';
import { forgetForm, isUnsaved } from '../../workflow/form/unsaved';
import { addDays, NameSelect, WorkflowRefusal } from '../../workflow/parts';
import f from '../../workflow/Workflow.module.css';
import { AsOf } from './AsOf';
import { declarationOf, Declare } from './Declare';
import { Enroll, Generate } from './Enroll';
import { useHeld } from './held';
import { ListedOf } from './ListedOf';
import { t } from './messages';
import styles from './Page.module.css';
import { Result } from './Result';

/** One version as it is on one day: all of it read for that day, or none of it shown. */
interface Shown {
  day: string;
  version: TrialVersion;
  versions: readonly TrialVersion[];
  analysis: TrialAnalysis | null;
  eligible: EligiblePage | null;
}

const enrolling = ({ definition: d }: TrialVersion, day: string) =>
  day >= d.enrollment_start && day <= d.enrollment_end;

export function Experiments({
  today,
  trial,
  version,
  onChoose,
}: {
  today: string;
  trial: string;
  version: number | null;
  onChoose: (chosen: { trial?: string; version: number | null }) => void;
}) {
  const trials = useTrials();
  const list = trials.data?.experiments ?? [];
  const newest = list.find((v) => v.definition.experiment_id === trial) ?? list[0];
  const id = newest?.definition.experiment_id ?? null;
  const detail = useTrial(id);
  const versions = detail.data?.versions;
  const last = versions?.at(-1);
  const chosen = versions?.find((v) => v.definition.version === version) ?? last;
  const number = chosen?.definition.version ?? 0;
  const assigned = (chosen?.assigned ?? 0) > 0;
  const open = chosen !== undefined && chosen === last && enrolling(chosen, today);
  const analysis = useTrialAnalysis(assigned ? id : null, number, today);
  const eligible = useEligible(open ? id : null, number, today);

  const result = analysis.data;
  // Without the list of eligible accounts the rest is still shown, and the reason above it.
  const offered = eligible.data ?? (eligible.isError ? null : undefined);
  const { shown, waiting } = useHeld(
    useMemo<Shown | null>(() => {
      if (!versions || !chosen) return null;
      if ((assigned && !result) || (open && offered === undefined)) return null;
      return {
        day: today,
        version: chosen,
        versions,
        analysis: (assigned && result) || null,
        eligible: (open && offered) || null,
      };
    }, [today, versions, chosen, assigned, result, open, offered]),
  );
  const failed = [trials, detail, analysis, eligible].find((query) => query.isError);

  const [declaring, setDeclaring] = useState(() => isUnsaved(declarationOf()));
  // The new one is told by its name, once it stands in its place: focus goes to it.
  const [made, setMade] = useState<string | null>(null);
  const declared = (trialId: string) => {
    setDeclaring(false);
    setMade(trialId);
    onChoose({ trial: trialId, version: null });
  };
  return (
    <Card titleId="trials-title">
      <CardHeader
        id="trials-title"
        focusable
        title={t('Your experiments')}
        subtitle={`${t('Declare first, then enroll.')} ${t('The server assigns the arms by lot, runs no statistical test and calls no arm better.')}`}
        aside={
          <Button
            aria-expanded={declaring}
            aria-controls="declare-new"
            onClick={() => {
              if (declaring) forgetForm(declarationOf());
              setDeclaring(!declaring);
            }}
          >
            {t(declaring ? 'Close the form' : 'Declare a new experiment')}
          </Button>
        }
      />
      <div id="declare-new" hidden={!declaring}>
        {declaring && <Declare today={today} onDeclared={declared} />}
      </div>
      {failed && (
        <ErrorState inline onRetry={() => void failed.refetch()} focusTo="trials-title">
          <WorkflowRefusal error={failed.error} />
        </ErrorState>
      )}
      {trials.data && <ListedOf shown={list.length} total={trials.data.total} />}
      {list.length > 1 && id && (
        <NameSelect
          label={t('Experiment')}
          value={id}
          options={list.map((v) => ({
            value: v.definition.experiment_id,
            label: v.definition.name,
          }))}
          onChange={(next) => onChoose({ trial: next, version: null })}
        />
      )}
      {trials.data && list.length === 0 ? (
        <p className={styles.text}>{t('No experiment has been declared in this workspace yet.')}</p>
      ) : shown ? (
        <Experiment
          key={shown.version.definition.experiment_id}
          shown={shown}
          today={today}
          waiting={waiting && !failed}
          focus={made === shown.version.definition.experiment_id}
          onFocused={() => setMade(null)}
          onVersion={(next) => onChoose({ version: next })}
          onRevised={() => {
            setMade(shown.version.definition.experiment_id);
            onChoose({ version: null });
          }}
        />
      ) : (
        !failed && <Skeleton label={t('Loading the experiments…')} rows={3} rowHeight={120} />
      )}
    </Card>
  );
}

const STAGES = ['Declared', 'Enrollment', 'Waiting for outcomes', 'Result'] as const;

/** Where the version is on its way, from its dates and what the API says of its windows. */
function stageOf({ day, version, analysis }: Shown): number {
  const d = version.definition;
  if (day < d.enrollment_start) return 0;
  if (day <= d.enrollment_end || !analysis) return 1;
  return analysis.control.immature + analysis.treatment.immature > 0 ? 2 : 3;
}

/** The stage in a sentence. An experiment nobody was enrolled in stays where it ended. */
function stageText({ day, version, analysis }: Shown): string {
  const d = version.definition;
  if (day < d.enrollment_start)
    return `${t('Enrollment has not started yet.')} ${t('It opens on {0}.', shortDate(d.enrollment_start))}`;
  if (day <= d.enrollment_end)
    return `${t('Enrollment is open until {0}.', shortDate(d.enrollment_end))} ${
      version.assigned === 0
        ? t('No account is enrolled yet.')
        : t('{0} {0|account is|accounts are} enrolled so far.', version.assigned)
    }`;
  if (!analysis)
    return `${t('Enrollment ended on {0} without an account.', shortDate(d.enrollment_end))} ${t('Declare a new version with later dates.')}`;
  const due = analysis.control.immature + analysis.treatment.immature;
  if (due === 0) return t('The outcome windows have ended. Now the outcomes can be observed.');
  return `${t('Enrollment has ended.')} ${t(
    '{0} {0|account is|accounts are} still inside the outcome window. The last window ends by {1}.',
    due,
    shortDate(addDays(d.enrollment_end, d.outcome_window_days)),
  )}`;
}

function Experiment({
  shown,
  today,
  waiting,
  focus,
  onFocused,
  onVersion,
  onRevised,
}: {
  shown: Shown;
  today: string;
  waiting: boolean;
  focus: boolean;
  onFocused: () => void;
  onVersion: (version: number) => void;
  onRevised: () => void;
}) {
  const { version, versions, analysis, eligible } = shown;
  const d = version.definition;
  const latest = versions.at(-1);
  const active = version === latest;
  const stage = stageOf(shown);
  const [revising, setRevising] = useState(() => isUnsaved(declarationOf(version)));
  const name = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focus || waiting) return;
    name.current?.focus();
    onFocused();
  }, [focus, waiting, onFocused]);
  return (
    <article className={styles.trial} aria-labelledby="trial-name" aria-busy={waiting}>
      <div className={styles.trialHead}>
        <div>
          {/* A person's own words for the design: data, kept as written. */}
          <h3 ref={name} id="trial-name" tabIndex={-1} translate="no">
            {d.name}
          </h3>
          <p className={styles.text}>
            {t('Enrollment {0} to {1}', shortDate(d.enrollment_start), shortDate(d.enrollment_end))}
            {' · '}
            {t('outcome window {0} {0|day|days}', d.outcome_window_days)}
            {' · '}
            {t('control {0}', t('{0}%', shareOf(version, 'control')))}
          </p>
        </div>
        {versions.length > 1 ? (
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
        ) : (
          <span className={styles.small}>{t('Version {0}', d.version)}</span>
        )}
      </div>
      <AsOf day={shown.day} waiting={waiting} />
      <ol className={styles.stages} aria-label={t('Stages')}>
        {STAGES.map((label, index) => (
          <li
            key={label}
            data-past={index < stage || undefined}
            aria-current={index === stage ? 'step' : undefined}
          >
            {t(label)}
          </li>
        ))}
      </ol>
      <p className={styles.text}>
        {active
          ? stageText(shown)
          : t('Read only. A newer version was declared, so this one changes no more.')}
      </p>
      {active && eligible && <Enroll version={version} eligible={eligible} />}
      {active && version.assigned > 0 && <Generate version={version} />}
      {analysis && <Result key={d.version} analysis={analysis} active={active} />}
      <Disclosure summary={t('Objective, hypothesis and arms')}>
        <dl className={v2.facts}>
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
          {d.arms.map((arm) => (
            <div key={arm.arm}>
              <dt>{t('{0}: {1}%', t(ARM_LABEL[arm.arm]), arm.allocation_percent)}</dt>
              <dd className={f.wrap} translate="no">
                {arm.description}
              </dd>
            </div>
          ))}
          <div>
            <dt>{t('Declared')}</dt>
            <dd>{shortDate(d.created.at.slice(0, 10))}</dd>
          </div>
        </dl>
      </Disclosure>
      {active && (
        <>
          <Button
            variant="quiet"
            className={styles.lead}
            aria-expanded={revising}
            aria-controls="declare-version"
            onClick={() => {
              if (revising) forgetForm(declarationOf(version));
              setRevising(!revising);
            }}
          >
            {t(revising ? 'Close the form' : 'Declare a new version')}
          </Button>
          <div id="declare-version" hidden={!revising}>
            {revising && (
              <Declare
                key={d.version}
                today={today}
                base={version}
                onDeclared={() => {
                  setRevising(false);
                  onRevised();
                }}
              />
            )}
          </div>
        </>
      )}
    </article>
  );
}

const shareOf = ({ definition }: TrialVersion, arm: 'control' | 'treatment'): number =>
  definition.arms.find((a) => a.arm === arm)?.allocation_percent ?? 0;
