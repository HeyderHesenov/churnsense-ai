/**
 * Data Hub, third part: how far the files carry each analysis, and how many of the paying
 * accounts sent usage in each week. A week whose tracking failed is striped and named.
 */
import { useId, useState, type PointerEvent } from 'react';
import { ButtonLink } from '../../../components/ui/Button';
import type { FileName, FilesCheck, FilesResult } from '../../api';
import { longDate, monthName } from '../../format';
import styles from './DataFiles.module.css';
import { ANALYSES } from './seven';
import { t } from './messages';
import { Name, NameList, Panel, State, Waits } from './parts';
import { ANALYSIS, shareText, VERDICT } from './words';

type Support = FilesResult['supports'][number];
type Coverage = NonNullable<FilesResult['coverage']>;
type Week = Coverage['weeks'][number];

const TONE = {
  ready: 'done',
  with_care: 'plain',
  pilot_only: 'open',
  not_enough: 'bad',
  waiting: 'open',
} as const;

export function Supports({ result, answer }: { result: FilesResult; answer: FilesCheck }) {
  return (
    <div className={styles.part}>
      <Panel
        id="supports-title"
        title={t('What this data can support')}
        note={t('How far the files can carry each analysis, and which files it needs.')}
      >
        <ul aria-labelledby="supports-title" className={styles.supports}>
          {ANALYSES.map((analysis) => {
            const support = result.supports.find((each) => each.analysis === analysis);
            if (!support) return null;
            const [mark, word] = VERDICT[support.verdict];
            return (
              <li key={analysis}>
                <State mark={mark} tone={TONE[support.verdict]}>
                  {t(word)}
                </State>
                <b>{t(ANALYSIS[analysis])}</b>
                <span className={styles.text}>
                  <Reason support={support} />
                  <Waits on={support.waits_for} className={styles.block} />
                </span>
                <span className={styles.chips}>
                  {support.needs.map((file) => (
                    <Need key={file} file={file} missing={support.missing.includes(file)} />
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
      {result.coverage ? (
        <UsageCoverage coverage={result.coverage} />
      ) : (
        <Panel id="coverage-title" title={t('Weekly usage coverage')}>
          <p className={styles.text}>
            {answer.missing_files.includes('usage_weekly')
              ? t.rich('Not checked. Needs {0}.', <Name key="n">usage_weekly</Name>)
              : t.rich('Not checked: {0} could not be used.', <Name key="n">usage_weekly</Name>)}
          </p>
        </Panel>
      )}
    </div>
  );
}

function Need({ file, missing }: { file: FileName; missing: boolean }) {
  return (
    <span className={styles.need} data-missing={missing || undefined}>
      <span aria-hidden="true">{missing ? '○' : '✓'}</span>
      <Name>{file}</Name>
      <span className="sr">{missing ? t(', not added') : t(', added')}</span>
    </span>
  );
}

function Reason({ support }: { support: Support }) {
  const { analysis, verdict, missing } = support;
  const weeks = support.weeks ?? 0;
  const share = (percent: string | null | undefined) => shareText(percent ?? '0');
  if (verdict === 'waiting') {
    return t.rich('Waits for {0}.', <NameList key="n" names={missing} />);
  }
  if (analysis === 'cohorts') {
    if (verdict === 'not_enough') {
      return t(
        '{0} {0|week|weeks} of history and the accepted rows do not make a group to follow.',
        weeks,
      );
    }
    return Number(support.unusable_percent ?? 0) === 0
      ? t('Start and end dates on every subscription, {0} weeks of history.', weeks)
      : t(
          '{0} {0|week|weeks} of history. {1} of subscription rows cannot be used.',
          weeks,
          share(support.unusable_percent),
        );
  }
  if (analysis === 'reasons') {
    if (support.cancellations == null || support.without_reason == null) {
      return t('The files do not say which subscriptions were canceled, or why.');
    }
    return verdict === 'not_enough'
      ? t(
          '{0} {0|cancellation|cancellations}, {1} without a reason: too few reasons to compare.',
          support.cancellations,
          support.without_reason,
        )
      : t(
          '{0} of cancellations have no reason, and stated reasons can be wrong.',
          share(support.without_reason_percent),
        );
  }
  return verdict === 'pilot_only'
    ? t(
        'Calls went to accounts chosen by staff; only the randomised pilot gives a fair comparison.',
      )
    : t(
        'Staff choose whom to call, and the files hold no randomised pilot large enough to compare.',
      );
}

const HEIGHT = [0, 50, 100] as const;

function UsageCoverage({ coverage }: { coverage: Coverage }) {
  const { weeks } = coverage;
  const stripes = useId();
  const hint = useId();
  const [read, setRead] = useState<number | null>(null);
  const last = weeks.length - 1;
  const at = read === null ? null : Math.min(read, last);
  const across = (i: number) => `${((i / weeks.length) * 100).toFixed(4)}%`;
  const middle = (i: number) => `${(((i + 0.5) / weeks.length) * 100).toFixed(4)}%`;
  const gaps = gapRuns(weeks);
  const follow = (event: PointerEvent<HTMLInputElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - left) / width));
    setRead(Math.min(last, Math.floor(share * weeks.length)));
  };
  const said = (week: Week | undefined) => {
    if (!week) return '';
    const share =
      week.percent === null
        ? t('too few paying accounts to say')
        : t('{0} of paying accounts sent usage', shareText(week.percent));
    return `${t('Week of {0}', longDate(week.week))}: ${share}${week.gap ? `. ${t('Tracking gap')}` : ''}`;
  };
  return (
    <Panel
      id="coverage-title"
      title={t('Weekly usage coverage')}
      note={
        <>
          {t(
            'Share of paying accounts with a usage row, week by week, {0} {0|week|weeks}.',
            weeks.length,
          )}{' '}
          <Waits on={coverage.waits_for} />
        </>
      }
      aside={
        <p className={styles.legend}>
          <span>
            <svg className={styles.key} aria-hidden="true">
              <rect width="100%" height="100%" data-fill="usage" />
            </svg>{' '}
            {t('Usage received')}
          </span>
          {gaps.length > 0 && (
            <span>
              <svg className={styles.key} aria-hidden="true">
                <rect width="100%" height="100%" fill={`url(#${stripes})`} />
              </svg>{' '}
              {t('Tracking gap')}
            </span>
          )}
        </p>
      }
    >
      <p aria-hidden="true" className={styles.reading} data-idle={at === null || undefined}>
        {at === null
          ? t('Move along the bars to read a week, or use the arrow keys.')
          : said(weeks[at])}
      </p>
      <div className={styles.plot} role="group" aria-label={summary(weeks)}>
        <svg className={styles.coverage} aria-hidden="true">
          <defs>
            <pattern
              id={stripes}
              width="4"
              height="4"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="4" height="4" data-fill="stripe-ground" />
              <rect width="2" height="4" data-fill="stripe" />
            </pattern>
          </defs>
          {HEIGHT.map((share) => (
            <g key={share}>
              <line x2="100%" y1={`${String(100 - share)}%`} y2={`${String(100 - share)}%`} />
              <text x="0" dx="-8" dy="4" y={`${String(100 - share)}%`} textAnchor="end">
                {shareText(String(share))}
              </text>
            </g>
          ))}
          {weeks.map(({ week, percent, gap }, i) =>
            percent === null ? null : (
              <rect
                key={week}
                x={across(i)}
                width={`${(92 / weeks.length).toFixed(4)}%`}
                y={`${(100 - Number(percent)).toFixed(1)}%`}
                height={`${percent}%`}
                data-fill={gap ? undefined : 'usage'}
                fill={gap ? `url(#${stripes})` : undefined}
                data-read={i === at || undefined}
              />
            ),
          )}
          {gaps.map(([from, to]) => (
            <text key={from} x={middle((from + to) / 2)} y="-8" textAnchor="middle" data-strong="">
              {t('Tracking gap')}
            </text>
          ))}
          {ticks(weeks).map(([i, anchor], n) => (
            <text
              key={i}
              x={anchor === 'end' ? '100%' : anchor === 'start' ? '0' : middle(i)}
              y="100%"
              dy="18"
              textAnchor={anchor}
              data-second={n % 2 === 1 || undefined}
            >
              {monthName(weeks[i]?.week ?? '', true)}
            </text>
          ))}
        </svg>
        <input
          type="range"
          className={styles.reader}
          min={0}
          max={last}
          step={1}
          value={at ?? 0}
          aria-label={t('Read usage coverage by week')}
          aria-describedby={hint}
          aria-valuetext={said(weeks[at ?? 0])}
          onChange={(event) => setRead(Number(event.target.value))}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible')) setRead((week) => week ?? 0);
          }}
          onBlur={() => setRead(null)}
          onPointerDown={follow}
          onPointerMove={follow}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setRead(null);
          }}
        />
      </div>
      <p id={hint} className={styles.text}>
        {gaps.length > 0
          ? t('Missing usage in these weeks is treated as unknown, not as zero.')
          : t('No week stands out: usage was tracked throughout.')}
        {coverage.weeks_omitted > 0 && (
          <> {t('{0} earlier {0|week is|weeks are} not drawn.', coverage.weeks_omitted)}</>
        )}
      </p>
    </Panel>
  );
}

/** Weeks of a gap that stand side by side share one name over them. */
function gapRuns(weeks: readonly Week[]): (readonly [from: number, to: number])[] {
  const runs: [number, number][] = [];
  weeks.forEach(({ gap }, i) => {
    if (!gap) return;
    const run = runs.at(-1);
    if (run && run[1] === i - 1) run[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}

/** Up to five names under the bars, the first and the last at the edges. */
function ticks(weeks: readonly Week[]): (readonly [number, 'start' | 'middle' | 'end'])[] {
  const last = weeks.length - 1;
  if (last < 8)
    return last > 0
      ? [
          [0, 'start'],
          [last, 'end'],
        ]
      : [[0, 'start']];
  return [
    [0, 'start'],
    [Math.round(last / 4), 'middle'],
    [Math.round(last / 2), 'middle'],
    [Math.round((last * 3) / 4), 'middle'],
    [last, 'end'],
  ];
}

/** The bars in one sentence, for who cannot see them: the usual range, and the gaps. */
function summary(weeks: readonly Week[]): string {
  const range = (of: readonly Week[]) => {
    const shares = of.map(({ percent }) => percent ?? '').filter(Boolean);
    shares.sort((a, b) => Number(a) - Number(b));
    return [shareText(shares[0] ?? '0'), shareText(shares.at(-1) ?? '0')] as const;
  };
  const usual = weeks.filter(({ percent, gap }) => percent !== null && !gap);
  const lost = weeks.filter(({ gap }) => gap);
  if (usual.length + lost.length === 0) return t('Weekly usage coverage');
  const words = t('Usage coverage is from {0} to {1} a week.', ...range(usual));
  return lost.length === 0
    ? words
    : `${words} ${t(
        'In {0} {0|week|weeks} with a tracking gap it is from {1} to {2}.',
        lost.length,
        ...range(lost),
      )}`;
}

/** A part that waits for a result: why, and where to go. */
export function NoResult({ answer, checks }: { answer: FilesCheck; checks: string }) {
  return (
    <section aria-labelledby="no-result-title" className={styles.empty}>
      <h2 id="no-result-title">{t('There is no result yet.')}</h2>
      <p>{t.rich('To fix first: {0}.', <NameList key="f" names={answer.blocked_by} />)}</p>
      <ButtonLink to={checks} variant="primary">
        {t('See the check result')}
      </ButtonLink>
    </section>
  );
}
