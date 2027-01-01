/**
 * The last 52 weeks of an account (V2.5, release 2): its use, the calls and notices, slow
 * support tickets, late invoices and what the rules said, on one axis of time. It is an answer
 * of its own: until it is here the block keeps its room, and when it fails the rest of the page
 * stands. A week without data, and a week in which there was no customer, are two things.
 */
import { useId, useState, type PointerEvent, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/States';
import { useAccountYear, type AccountDetail, type AccountYear } from '../../api';
import { LEVEL_LABEL } from '../../copy';
import { amount, count, longDate, monthName, shortDate } from '../../format';
import { addDays } from '../../workflow/parts';
import styles from './Year.module.css';
import { t } from './yearMessages';
import {
  blankYear,
  isAway,
  isDrawn,
  isThere,
  isUnknown,
  lastSeats,
  monthsOf,
  NAMED_WEEKS,
  placeOf,
  runs,
  seatPath,
  topOf,
  usePath,
  WEEKS_AHEAD,
  within,
  type YearWeek,
} from './weeks';

type Shown = Omit<AccountYear, 'dataset'>;
type Event = AccountYear['events'][number];

const EVENT: Readonly<Record<Event['kind'], string>> = {
  success_call: 'Success call',
  price_increase_notice: 'Price increase notice',
  primary_contact_changed: 'Primary contact changed',
};
const TITLE_ID = 'year-title';

export function Year({ data }: { data: AccountDetail }) {
  const answer = useAccountYear(data.account_id);
  const year: Shown = answer.data ?? blankYear(data.dataset.as_of_date);
  const waits = answer.data === undefined;
  return (
    <section aria-labelledby={TITLE_ID} className={styles.card}>
      <div className={styles.head}>
        <div>
          <h2 id={TITLE_ID} tabIndex={-1}>
            {t('The last {0} weeks', year.weeks.length)}
          </h2>
          <p>{t('Use, support, payments and what the rules said, on one time axis.')}</p>
        </div>
        <Legend />
      </div>
      <div className={styles.body}>
        {/* The same rows with nothing in them keep the room of those to come. */}
        <div className={waits ? styles.hidden : undefined} aria-hidden={waits || undefined}>
          <Timeline year={year} sub={data.subscription} waits={waits} />
        </div>
        {waits && (
          <div className={styles.over}>
            {answer.isError ? (
              <div role="alert" className={styles.failed}>
                <h3>{t('Something went wrong')}</h3>
                <p>
                  {t(
                    'The last {0} weeks could not be loaded. Nothing was changed.',
                    year.weeks.length,
                  )}
                </p>
                <Button
                  variant="primary"
                  onClick={() => {
                    void answer.refetch();
                    // This goes while it is asked for again; the block's title stays.
                    document.getElementById(TITLE_ID)?.focus();
                  }}
                >
                  {t('Try again')}
                </Button>
              </div>
            ) : (
              <Skeleton
                label={t('Loading the last {0} weeks', year.weeks.length)}
                rows={1}
                className={styles.skeleton}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// --- the marks, alike in the legend and on the axis ------------------------------------------------

function Mark({ kind, x = '50%' }: { kind: Event['kind']; x?: string }) {
  return (
    <svg x={x} y="50%" className={styles.mark}>
      {kind === 'success_call' ? (
        <circle r="5.5" data-mark="call" />
      ) : kind === 'price_increase_notice' ? (
        <path d="M0 -7L7 0L0 7L-7 0Z" data-mark="price" />
      ) : (
        <rect x="-4.5" y="-4.5" width="9" height="9" data-mark="contact" />
      )}
    </svg>
  );
}

/** Two hatches: the weeks nobody was there, and the time that has not come. */
function Hatch({ id, kind }: { id: string; kind: 'away' | 'ahead' }) {
  return (
    <defs>
      <pattern
        id={id}
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform={kind === 'away' ? 'rotate(45)' : 'rotate(-45)'}
      >
        <rect width={kind === 'away' ? 2 : 4} height="8" data-hatch={kind} />
      </pattern>
    </defs>
  );
}

function Legend() {
  const hatch = useId();
  const key = (mark: ReactNode, name: string) => (
    <li>
      <svg aria-hidden="true">{mark}</svg>
      {name}
    </li>
  );
  return (
    <ul className={styles.legend}>
      {key(<Mark kind="success_call" />, t('Success call'))}
      {key(<Mark kind="price_increase_notice" />, t('Price notice'))}
      {key(<Mark kind="primary_contact_changed" />, t('Contact changed'))}
      {key(
        <>
          <Hatch id={hatch} kind="away" />
          <rect width="100%" height="100%" fill={`url(#${hatch})`} />
        </>,
        t('Not a customer'),
      )}
    </ul>
  );
}

// --- the axis and its rows -------------------------------------------------------------------------

/** Near the left end a word begins at its place, near the right one it ends there. */
const side = (at: number) => (at < 50 ? ('start' as const) : ('end' as const));
const percent = (at: number) => `${String(at)}%`;

function Timeline({
  year,
  sub,
  waits,
}: {
  year: Shown;
  sub: AccountDetail['subscription'];
  waits: boolean;
}) {
  const hint = useId();
  const [read, setRead] = useState<number | null>(null);
  const { weeks, period } = year;
  const at = (date: string) => placeOf(date, period.starts, weeks.length);
  const across = (week: number) => (week / (weeks.length + WEEKS_AHEAD)) * 100;
  const today = across(weeks.length);
  const renewal = sub.renewal_date;
  const near = renewal !== null && at(renewal) <= 100;
  const left =
    sub.canceled_at !== null && sub.canceled_at >= period.starts ? sub.canceled_at : null;

  /** What stands in every row: today, a renewal that is near, and the week being read. */
  const upright = (
    <>
      <line x1={percent(today)} x2={percent(today)} y2="100%" data-line="today" />
      {near && (
        <line x1={percent(at(renewal))} x2={percent(at(renewal))} y2="100%" data-line="renewal" />
      )}
      {read !== null && (
        <line
          x1={percent(across(read + 0.5))}
          x2={percent(across(read + 0.5))}
          y2="100%"
          data-line="read"
        />
      )}
    </>
  );
  const holidays = year.seasons.find(({ kind }) => kind === 'holidays');
  const august = year.seasons.find(({ kind }) => kind === 'august');
  const follow = (event: PointerEvent<HTMLInputElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const week = Math.floor(share * (weeks.length + WEEKS_AHEAD));
    setRead(Math.min(weeks.length - 1, Math.max(0, week)));
  };
  const number = (n: number) => (waits ? '–' : count(n));
  return (
    <>
      {/* One height whatever it says, so reading the weeks moves nothing. */}
      <div aria-hidden="true" data-reading="" className={styles.reading}>
        {read === null ? (
          <span>{t('Move along the weeks to read one, or use the arrow keys.')}</span>
        ) : (
          said(year, read).map((line, i) =>
            i === 0 ? <b key={i}>{line}</b> : <span key={i}>{line}</span>,
          )
        )}
      </div>
      <div className={styles.rows}>
        <div className={styles.row} data-row="dates">
          <span />
          <svg aria-hidden="true">
            <line x1={percent(today)} x2={percent(today)} y1="20" y2="100%" data-line="today" />
            {near && (
              <line
                x1={percent(at(renewal))}
                x2={percent(at(renewal))}
                y1="21"
                y2="100%"
                data-line="renewal"
              />
            )}
            {/* Further right it would cross the words of today. */}
            {left && at(left) < 50 && (
              <line
                x1={percent(at(left))}
                x2={percent(at(left))}
                y1="18"
                y2="100%"
                data-line="left"
              />
            )}
            <text x={percent(today)} dx="-6" y="33" textAnchor="end">
              {t('Today, {0}', shortDate(period.ends))}
            </text>
            {renewal && (
              <text x="100%" y="12" textAnchor="end" data-strong="">
                {near
                  ? t('Renewal, {0}', shortDate(renewal))
                  : t('Renewal, {0} →', shortDate(renewal))}
              </text>
            )}
            {left && (
              <text x={percent(at(left))} y="12" textAnchor={side(at(left))} data-strong="">
                {t('Left, {0}', shortDate(left))}
              </text>
            )}
          </svg>
        </div>

        <div className={styles.row} data-row="use">
          <Name sub={t('dashed line: seats bought')}>{t('Weekly active users')}</Name>
          <Use
            year={year}
            holidays={holidays}
            across={across}
            left={left === null ? null : at(left)}
          >
            {upright}
          </Use>
        </div>

        <Row
          name={t('Calls and notices')}
          sub={number(year.events.length)}
          items={year.events.map((e) => `${shortDate(e.on)}: ${t(EVENT[e.kind])}`)}
        >
          {upright}
          {year.events.map((event, i) => (
            <Mark key={i} kind={event.kind} x={percent(at(event.on))} />
          ))}
        </Row>
        <Row
          name={t('Slow support tickets')}
          sub={t('{0}, open or over {1} hours', number(year.slow_tickets.length), SLOW_HOURS)}
          long
          items={year.slow_tickets.map(
            (ticket) => `${shortDate(ticket.opened_on)}: ${slow(ticket)}`,
          )}
        >
          {upright}
          {year.slow_tickets.map((ticket, i) => (
            <Tick key={i} x={at(ticket.opened_on)} />
          ))}
        </Row>
        <Row
          name={t('Late or open invoices')}
          sub={number(year.late_invoices.length)}
          items={year.late_invoices.map((bill) => `${shortDate(bill.due_on)}: ${late(bill)}`)}
        >
          {upright}
          {year.late_invoices.map((bill, i) => (
            <Tick key={i} x={at(bill.due_on)} />
          ))}
        </Row>
        <Row
          name={t('Rules said')}
          sub={t('every {0} weeks', RULES_EVERY)}
          items={year.rules.map(
            (rule) =>
              `${shortDate(rule.as_of_date)}: ${t(LEVEL_LABEL[rule.level ?? 'not_assessed'])}`,
          )}
        >
          {upright}
          {year.rules.map((rule) => (
            <circle
              key={rule.as_of_date}
              // What was known at the end of that day.
              cx={percent(at(addDays(rule.as_of_date, 1)))}
              cy="50%"
              r="6"
              data-level={rule.level ?? 'not_assessed'}
            />
          ))}
        </Row>
        <div className={styles.row} data-row="months">
          <span />
          <svg aria-hidden="true">
            {monthsOf(period).map((month, i) => (
              <text
                key={month}
                x={percent(at(month))}
                y="15"
                data-month={i % 4 === 0 ? 'always' : i % 2 === 0 ? 'wide' : 'never'}
              >
                {monthName(month, i === 0 || month.slice(5, 7) === '01')}
              </text>
            ))}
          </svg>
        </div>

        <input
          type="range"
          className={styles.reader}
          min={0}
          max={weeks.length - 1}
          step={1}
          value={read ?? weeks.length - 1}
          aria-label={t('Read the timeline by week')}
          aria-describedby={hint}
          aria-valuetext={said(year, read ?? weeks.length - 1).join('; ')}
          onChange={(event) => setRead(Number(event.target.value))}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible'))
              setRead((week) => week ?? weeks.length - 1);
          }}
          onBlur={() => setRead(null)}
          onPointerDown={follow}
          onPointerMove={follow}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse') setRead(null);
          }}
        />
      </div>
      <div className={styles.notes}>
        <p id={hint}>
          {t('A break in the line means no usage data arrived that week. It is unknown, not zero.')}
        </p>
        {holidays && august && (
          <p>
            {t(
              'In most accounts use falls in the holiday weeks ({0} – {1}) and in August ({2} – {3}), so a signal right after them may come from the season.',
              shortDate(holidays.starts),
              shortDate(holidays.ends),
              shortDate(august.starts),
              shortDate(august.ends),
            )}
          </p>
        )}
      </div>
    </>
  );
}

/** The API's own definition of a slow ticket, and how often it asks the rules. */
const SLOW_HOURS = 72;
const RULES_EVERY = 4;

function Name({ sub, long, children }: { sub: string; long?: boolean; children: ReactNode }) {
  return (
    <p className={styles.name} data-long={long || undefined}>
      {children} <small>{sub}</small>
    </p>
  );
}

function Row({
  name,
  sub,
  long = false,
  items,
  children,
}: {
  name: string;
  sub: string;
  /** On a phone ``sub`` has a line of its own. */
  long?: boolean;
  /** Each mark in words, for who does not see it. */
  items: readonly string[];
  children: ReactNode;
}) {
  return (
    <div className={styles.row} data-row="marks">
      <Name sub={sub} long={long}>
        {name}
      </Name>
      <div>
        <svg aria-hidden="true">
          {children}
          {items.length === 0 && (
            <text x="0" y="50%" dy="4">
              {t('None in these weeks')}
            </text>
          )}
        </svg>
        {items.length === 0 ? (
          <p className="sr">{t('None in these weeks')}</p>
        ) : (
          <ul className="sr">
            {items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const Tick = ({ x }: { x: number }) => (
  <svg x={percent(x)} y="50%" className={styles.mark}>
    <rect x="-1.5" y="-10" width="3" height="20" data-mark="tick" />
  </svg>
);

function Use({
  year: { weeks, period },
  holidays,
  across,
  left,
  children,
}: {
  year: Shown;
  holidays: AccountYear['seasons'][number] | undefined;
  across: (week: number) => number;
  left: number | null;
  children: ReactNode;
}) {
  const [away, ahead] = [useId(), useId()];
  const top = topOf(weeks);
  const today = across(weeks.length);
  const last = lastSeats(weeks);
  const seats = weeks[last]?.seats ?? null;
  const nobody = weeks.every(isAway);
  const nothing = !nobody && !weeks.some(isDrawn);
  const joined = weeks.findIndex(isThere);
  const quiet = holidays && [
    placeOf(holidays.starts, period.starts, weeks.length),
    placeOf(addDays(holidays.ends, 1), period.starts, weeks.length),
  ];
  return (
    <div role="img" aria-label={summary(weeks)}>
      <svg aria-hidden="true">
        <Hatch id={away} kind="away" />
        <Hatch id={ahead} kind="ahead" />
        {quiet && (
          <rect
            x={percent(quiet[0] ?? 0)}
            width={percent((quiet[1] ?? 0) - (quiet[0] ?? 0))}
            height="100%"
            data-fill="holidays"
          />
        )}
        {runs(weeks, isAway).map(({ from, to }) => (
          <rect
            key={from}
            x={percent(across(from))}
            width={percent(across(to) - across(from))}
            height="100%"
            fill={`url(#${away})`}
          />
        ))}
        <rect
          x={percent(today)}
          width={percent(100 - today)}
          height="100%"
          fill={`url(#${ahead})`}
        />
        {children}
        {left !== null && <line x1={percent(left)} x2={percent(left)} y2="100%" data-line="left" />}
        {quiet && (
          <text x={percent(quiet[0] ?? 0)} dx="4" y="16">
            {t('Holiday weeks')}
          </text>
        )}
        {runs(weeks, ({ state }) => state === 'trial').map(({ from, to }) => {
          const end = side(across(from));
          return (
            <text
              key={from}
              x={percent(across(end === 'start' ? from : to))}
              y="100%"
              dy="-8"
              textAnchor={end}
            >
              {t('Trial')}
            </text>
          );
        })}
        {!nobody &&
          runs(weeks, isAway)
            .filter(({ from, to }) => to - from >= NAMED_WEEKS)
            .map(({ from, to }) => (
              <text
                key={from}
                x={percent(across((from + to) / 2))}
                y="55%"
                textAnchor="middle"
                data-strong=""
              >
                {from < joined ? t('Not a customer yet') : t('Not a customer')}
              </text>
            ))}
        {seats !== null && (
          <text
            x={percent(across(last + 1))}
            dx="-6"
            y={percent(100 - (seats / top) * 100)}
            dy="-7"
            textAnchor="end"
          >
            {t('{0} {0|seat|seats}', seats)}
          </text>
        )}
        {/* Last, so that no word covers the data. */}
        <svg
          viewBox={`0 0 ${String(weeks.length + WEEKS_AHEAD)} 100`}
          preserveAspectRatio="none"
          width="100%"
          height="100%"
        >
          <path d={seatPath(weeks, top)} data-path="seats" />
          <path d={usePath(weeks, top)} data-path="use" />
        </svg>
      </svg>
      {(nobody || nothing) && (
        <p className={styles.nothing}>
          <span>
            {nobody
              ? t('Not a customer in these {0} weeks.', weeks.length)
              : t(
                  'No usage data received in these {0} weeks. This is unknown, not zero.',
                  weeks.length,
                )}
          </span>
        </p>
      )}
    </div>
  );
}

// --- the same in words -----------------------------------------------------------------------------

function summary(weeks: readonly YearWeek[]): string {
  const use = weeks.filter(isDrawn).map((week) => week.active_users ?? 0);
  if (weeks.every(isAway)) return t('Not a customer in these {0} weeks.', weeks.length);
  if (use.length === 0)
    return t('No usage data received in these {0} weeks. This is unknown, not zero.', weeks.length);
  const [away, unknown] = [weeks.filter(isAway).length, weeks.filter(isUnknown).length];
  return [
    t(
      'Weekly active users: between {0} and {1}, and {2} in the last week with data.',
      count(Math.min(...use)),
      count(Math.max(...use)),
      count(use.at(-1) ?? 0),
    ),
    ...(unknown > 0
      ? [t('{0} {0|week|weeks} without usage data: unknown, not zero.', unknown)]
      : []),
    ...(away > 0 ? [t('{0} {0|week|weeks} not as a customer.', away)] : []),
  ].join(' ');
}

const slow = ({ hours, resolved_on }: AccountYear['slow_tickets'][number]) =>
  resolved_on === null
    ? t('open for {0} {0|hour|hours}', hours)
    : t('solved after {0} {0|hour|hours}', hours);

const late = (bill: AccountYear['late_invoices'][number]) =>
  bill.paid_on === null
    ? t('{0} unpaid, {1} {1|day|days} late', amount(bill.amount, bill.currency), bill.days_late)
    : t('{0} paid {1} {1|day|days} late', amount(bill.amount, bill.currency), bill.days_late);

/** What the account was and how much it was used in a week. */
function usedIn(weeks: readonly YearWeek[], i: number): string {
  const week = weeks[i];
  if (!week) return '';
  const { state, active_users: users, seats, sessions, key_actions: actions } = week;
  if (isAway(week)) {
    const before = weeks[i - 1]?.state;
    return before === 'trial'
      ? t('The trial ended')
      : before === 'customer'
        ? t('The account left')
        : t('Not a customer');
  }
  return [
    state === 'trial' ? t('Trial') : t('{0} {0|seat|seats}', seats ?? 0),
    ...(users === null
      ? [t('no usage data arrived: unknown, not zero')]
      : [
          t('{0} active {0|user|users}', users),
          ...(sessions === null ? [] : [t('{0} {0|session|sessions}', sessions)]),
          ...(actions === null ? [] : [t('{0} key {0|action|actions}', actions)]),
        ]),
  ].join(' · ');
}

/** A week in three lines: when, its use, and what happened in it. */
function said(year: Shown, i: number): string[] {
  const week = year.weeks[i];
  if (!week) return [];
  const here = <T,>(all: readonly T[], on: (each: T) => string) => within(week.starts_on, all, on);
  const tickets = here(year.slow_tickets, (ticket) => ticket.opened_on);
  const happened = [
    ...new Set(here(year.events, (e) => e.on).map((e) => t(EVENT[e.kind]))),
    ...(tickets.length > 1
      ? [
          t(
            '{0} slow support {0|ticket|tickets}, up to {1} {1|hour|hours}',
            tickets.length,
            Math.max(...tickets.map(({ hours }) => hours)),
          ),
        ]
      : tickets.map((ticket) => `${t('Slow support ticket')}: ${slow(ticket)}`)),
    ...here(year.late_invoices, (bill) => bill.due_on).map(
      (bill) => `${t('Late or open invoice')}: ${late(bill)}`,
    ),
    ...here(year.rules, (rule) => rule.as_of_date).map(
      (rule) => `${t('Rules said')}: ${t(LEVEL_LABEL[rule.level ?? 'not_assessed'])}`,
    ),
  ];
  return [
    t('Week of {0}', longDate(week.starts_on)),
    usedIn(year.weeks, i),
    ...(happened.length > 0 ? [happened.join(' · ')] : []),
  ];
}
