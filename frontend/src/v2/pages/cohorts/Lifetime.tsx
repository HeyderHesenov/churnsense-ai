/**
 * Cohorts, second part: the share still customers at each week since they joined, by how they
 * are billed or how large they are. The lines are the API's weeks; the figures beside them and
 * the sentences are its readings after each annual renewal.
 */
import { useId, useState, type PointerEvent } from 'react';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { TermTip } from '../../../components/ui/TermTip';
import { Segmented } from '../../../components/ui/Toggle';
import { decimal } from '../../../lib/format';
import type { CustomerLifetime } from '../../api';
import { count, shortDate } from '../../format';
import { FIRST_WEEK } from '../../weekly';
import { percentText } from '../workbench/signals';
import styles from './Cohorts.module.css';
import {
  ageAtStart,
  apart,
  band,
  drawnWeeks,
  inOrder,
  LAST_WEEK,
  MONTHS_NAMED,
  monthsAt,
  percentOf,
  RENEWALS,
  stepped,
  weekOfMonth,
} from './figures';
import { t } from './messages';

type Group = CustomerLifetime['splits'][number]['groups'][number];
type By = 'billing' | 'segment';

const SPLIT = { billing: 'billing_interval', segment: 'segment' } as const;
/** What the page calls the API's groups; any other is shown by its own name. */
const GROUP: Readonly<Record<string, string>> = {
  annual: 'Annual',
  monthly: 'Monthly',
  Enterprise: 'Enterprise',
  'Mid-Market': 'Mid-Market',
  SMB: 'SMB',
};
const nameOf = ({ group }: Group) => t.known(GROUP[group] ?? group);
const SHARES = [100, 75, 50, 25, 0];
/** The names at the lines' ends take two lines of 15 px on a drawing 330 px high. */
const NAME_GAP = 10;

const across = (week: number) => percentOf(week, LAST_WEEK);
const down = (share: string) => `${String(100 - Number(share))}%`;

export function Lifetime({
  data,
  by,
  onBy,
}: {
  data: CustomerLifetime;
  by: By;
  onBy: (by: By) => void;
}) {
  const groups = data.splits.find((split) => split.by === SPLIT[by])?.groups ?? [];
  return (
    <div className={styles.lifetime}>
      <Card titleId="lifetime-title">
        <CardHeader
          id="lifetime-title"
          title={t('Share still customers, by month since joining')}
          subtitle={t('One reading a week. The soft band is the {0} range.', percentText('95'))}
          aside={
            <Segmented
              label={t('Compare by')}
              value={by}
              onChange={onBy}
              options={[
                { value: 'billing', label: t('Billing') },
                { value: 'segment', label: t('Segment') },
              ]}
            />
          }
        />
        <Lines key={by} data={data} groups={groups} renewals={by === 'billing'} />
      </Card>
      <Readings groups={groups} by={by} />
    </div>
  );
}

/** What the lines show, in the words a screen reader hears: the first reading and the last. */
function summary(groups: readonly Group[]): string {
  const [first] = groups;
  const readings = [...new Set([first?.readings[0], first?.readings.at(-1)])].filter(
    (reading) => reading !== undefined,
  );
  return readings
    .map(({ months }) => {
      const shares = groups.map((group) => {
        const reading = group.readings.find((each) => each.months === months);
        return `${nameOf(group)} ${reading ? percentText(reading.percent) : '—'}`;
      });
      return t('Still customers after {0} {0|month|months}: {1}.', months, shares.join(', '));
    })
    .join(' ');
}

function Lines({
  data,
  groups,
  renewals,
}: {
  data: CustomerLifetime;
  groups: readonly Group[];
  renewals: boolean;
}) {
  const hint = useId();
  /** The week read, under the pointer or by the keys; nothing is, until one is asked for. */
  const [read, setRead] = useState<number | null>(null);
  const lines = groups.map((group) => ({ group, weeks: drawnWeeks(group.weeks) }));
  const annual = lines.find(({ group }) => group.group === 'annual')?.weeks;
  const ends = lines.map(({ weeks }) => weeks.at(-1));
  const names = apart(
    ends.map((end) => 100 - Number(end?.percent ?? 0)),
    NAME_GAP,
    100,
  );
  const last = (lines[0]?.weeks.length ?? 1) - 1;
  const at = read === null ? null : Math.min(read, last);
  const month = (week: number) => t('Month {0}, week {1}', decimal(monthsAt(week), 1), week);
  const said = (i: number) =>
    lines.flatMap(({ group, weeks }) => {
      const point = weeks[i];
      return point
        ? [
            t(
              '{0} {1} ({2} to {3}) · {4} {4|account|accounts}',
              nameOf(group),
              percentText(point.percent),
              percentText(point.low),
              percentText(point.high),
              point.observed,
            ),
          ]
        : [];
    });
  const follow = (event: PointerEvent<HTMLInputElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setRead(Math.round(Math.min(1, Math.max(0, (event.clientX - left) / width)) * last));
  };
  return (
    <>
      {/* One height whatever it says, so reading the lines moves nothing. */}
      <div aria-hidden="true" className={styles.reading} data-lines={lines.length}>
        {at === null ? (
          <p className={styles.small}>
            {t('Move along the lines to read a week, or use the arrow keys.')}
          </p>
        ) : (
          <>
            <b>{month(at)}</b>
            {said(at).map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </>
        )}
      </div>
      <div className={styles.plot} role="group" aria-label={summary(groups)}>
        <svg className={styles.lines} aria-hidden="true">
          {SHARES.map((share) => (
            <g key={share}>
              <line x2="100%" y1={down(String(share))} y2={down(String(share))} data-line="grid" />
              <text x="0" dx="-8" dy="4" y={down(String(share))} textAnchor="end">
                {percentText(String(share))}
              </text>
            </g>
          ))}
          <svg viewBox={`0 0 ${String(LAST_WEEK)} 100`} preserveAspectRatio="none">
            {lines.map(({ weeks }, i) => (
              <path key={i} d={band(weeks)} data-band={i} />
            ))}
            {lines.map(({ weeks }, i) => (
              <path key={i} d={stepped(weeks)} data-group={i} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {renewals && annual && (
            <>
              {RENEWALS.map((week) => (
                <line
                  key={week}
                  x1={across(week)}
                  x2={across(week)}
                  y1="-8"
                  y2={down(annual[week]?.percent ?? '100')}
                  data-line="renewal"
                />
              ))}
              <line
                x1={across(RENEWALS[0])}
                x2={across(RENEWALS[2])}
                y1="-8"
                y2="-8"
                data-line="renewal"
              />
              <text x={across(RENEWALS[1])} y="-16" textAnchor="middle" data-strong="">
                {t('Annual contracts renew')}
              </text>
            </>
          )}
          {lines.map(({ group }, i) => (
            <text key={i} x="100%" y={`${String(names[i] ?? 0)}%`}>
              <tspan x="100%" dx="8" dy="-3" data-name={i}>
                {nameOf(group)}
              </tspan>
              <tspan x="100%" dx="8" dy="15">
                {percentText(ends[i]?.percent ?? '0')}
              </tspan>
            </text>
          ))}
          {at !== null && (
            <>
              <line x1={across(at)} x2={across(at)} y2="100%" data-line="read" />
              {lines.map(({ weeks }, i) => (
                <circle
                  key={i}
                  cx={across(at)}
                  cy={down(weeks[at]?.percent ?? '0')}
                  r="4.5"
                  data-dot={i}
                />
              ))}
            </>
          )}
        </svg>
        <input
          type="range"
          className={styles.reader}
          min={0}
          max={last}
          step={1}
          value={at ?? 0}
          aria-label={t('Read the share still customers by month')}
          aria-describedby={hint}
          aria-valuetext={`${month(at ?? 0)}: ${said(at ?? 0).join(', ')}`}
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
      <div className={styles.under}>
        <svg className={styles.ticks} aria-hidden="true">
          {MONTHS_NAMED.map((m) => (
            <text key={m} x={across(weekOfMonth(m))} y="14" textAnchor="middle">
              {m}
            </text>
          ))}
          <text x="100%" dx="16" y="14">
            {t('months')}
          </text>
        </svg>
        <p id={hint} className={styles.observed}>
          {t('Accounts observed at that month')} <Observed data={data} />
        </p>
        {lines.map(({ group, weeks }, i) => (
          <svg key={i} className={styles.ticks} aria-hidden="true">
            {MONTHS_NAMED.map((m, n) => (
              <text
                key={m}
                x={across(weekOfMonth(m))}
                y="14"
                textAnchor="middle"
                data-second={n % 2 === 1 ? '' : undefined}
              >
                {count(weeks[weekOfMonth(m)]?.observed ?? 0)}
              </text>
            ))}
            <text x="100%" dx="16" y="14" data-name={i}>
              {nameOf(group)}
            </text>
          </svg>
        ))}
      </div>
    </>
  );
}

/** Why the number followed rises with age, and what the crowd of one week is. */
function Observed({ data }: { data: CustomerLifetime }) {
  const { largest_week: week, largest_week_customers, largest_week_is_first } = data.before_data;
  return (
    <TermTip
      term={t('Accounts observed at that month')}
      label={t('What is the number of accounts observed?')}
    >
      {t(
        'The count can rise. Accounts that were customers before the data starts ({0}) are counted only from the age they had then. {1} of them joined in one week, {2} to {3}, so the count jumps near month {4}.',
        shortDate(data.data_starts),
        largest_week_customers,
        shortDate(week.starts),
        shortDate(week.ends),
        ageAtStart(week.starts, data.data_starts),
      )}{' '}
      {largest_week_is_first && t(FIRST_WEEK)}
    </TermTip>
  );
}

function Readings({ groups, by }: { groups: readonly Group[]; by: By }) {
  const [first, ...later] = groups[0]?.readings ?? [];
  const share = (group: Group, months: number) =>
    group.readings.find((reading) => reading.months === months)?.percent;
  const said = (group: Group, months: number) => {
    const value = share(group, months);
    return value === undefined ? '—' : percentText(value);
  };
  if (!first) return null;
  return (
    <section aria-labelledby="readings-title" className={styles.readings}>
      <div>
        <h2 id="readings-title">{t('After {0} {0|month|months}', first.months)}</h2>
        <p className={styles.text}>
          {t('Share still customers, with the first annual renewal done.')}
        </p>
      </div>
      <dl className={styles.bars}>
        {groups.map((group, i) => (
          <div key={group.group}>
            <dt>{nameOf(group)}</dt>
            <dd>{said(group, first.months)}</dd>
            <dd aria-hidden="true">
              <svg className={styles.track}>
                <rect width="100%" height="100%" rx="4" data-fill="track" />
                <rect
                  width={percentOf(Number(share(group, first.months) ?? 0))}
                  height="100%"
                  rx="4"
                  data-bar={i}
                />
              </svg>
            </dd>
          </div>
        ))}
      </dl>
      {later.length > 0 && (
        <table className={styles.later}>
          <caption className="sr">{t('Share still customers, later')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Later')}</th>
              {later.map(({ months }) => (
                <th key={months} scope="col">
                  {t('{0} {0|month|months}', months)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.group}>
                <th scope="row">{nameOf(group)}</th>
                {later.map(({ months }) => (
                  <td key={months}>{said(group, months)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={styles.caution}>
        {!inOrder(groups)
          ? t('This is what was observed. It does not show why one group stays longer.')
          : by === 'billing'
            ? t(
                'Annual customers stay longer. This does not show that moving a customer to annual billing would make them stay.',
              )
            : t(
                'Larger customers stay longer. This does not show that company size is the reason.',
              )}
      </p>
    </section>
  );
}
