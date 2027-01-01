/**
 * Cohorts, third part: where recurring revenue came from and where it went, one currency at a
 * time. The amounts are written to the cent, so that the start and the six parts beside each
 * other add up to the end, as the API says they do.
 */
import { useId } from 'react';
import { Card, CardHeader } from '../../../components/ui/Surface';
import { TermTip } from '../../../components/ui/TermTip';
import { Segmented } from '../../../components/ui/Toggle';
import { money, moneyShort } from '../../../lib/format';
import type { CurrencyMovement, RevenueMonth, RevenueMovement } from '../../api';
import { amount, longDate, shortDate } from '../../format';
import { FIRST_WEEK } from '../../weekly';
import { percentText } from '../workbench/signals';
import styles from './Cohorts.module.css';
import {
  CAME_IN,
  largestIn,
  LEFT,
  leftInAYear,
  monthScale,
  monthShown,
  percentOf,
  pointWidth,
  steps,
  WHOLE_AT,
  type Part,
} from './figures';
import { t } from './messages';
import { Key } from './Retention';

const PART: Readonly<Record<Part, string>> = {
  new: 'New',
  expansion: 'Expansion',
  price_rise: 'Price rise',
  returned: 'Returned',
  departures: 'Churn',
  contraction: 'Contraction',
};
const MOST: Readonly<Record<(typeof CAME_IN)[number], string>> = {
  new: 'New customers added the most',
  expansion: 'Growing customers added the most',
  price_rise: 'Price rises added the most',
  returned: 'Returned customers added the most',
};
const MONTHS = [
  ['January', 'Jan'],
  ['February', 'Feb'],
  ['March', 'Mar'],
  ['April', 'Apr'],
  ['May', 'May'],
  ['June', 'Jun'],
  ['July', 'Jul'],
  ['August', 'Aug'],
  ['September', 'Sep'],
  ['October', 'Oct'],
  ['November', 'Nov'],
  ['December', 'Dec'],
] as const;

const wordsOf = (month: string) => MONTHS[Number(month.slice(5)) - 1];
const shortMonth = (month: string) => t(wordsOf(month)?.[1] ?? month);
const longMonth = (month: string) => `${t(wordsOf(month)?.[0] ?? month)} ${month.slice(0, 4)}`;

/** An amount with its sign: what came in is above zero, what left below it. */
function signed(value: string, currency: string): string {
  const figure = amount(value.replace('-', ''), currency);
  const sum = Number(value);
  return sum === 0 ? figure : `${sum > 0 ? '+' : '−'}${figure}`;
}
const short = (value: string, currency: string) => moneyShort(Number(value), currency);

export function Revenue({
  data,
  currency,
  month,
  onCurrency,
  onMonth,
}: {
  data: RevenueMovement;
  currency: string;
  month: string;
  onCurrency: (currency: string) => void;
  onMonth: (month: string) => void;
}) {
  const shown = data.currencies.find((each) => each.currency === currency) ?? data.currencies[0];
  if (!shown) return null;
  return (
    <div className={styles.part}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.find} aria-live="polite">
            {story(shown)}
          </h2>
          <p className={styles.text}>
            {t('One currency at a time. Amounts in different currencies are never added.')}
          </p>
        </div>
        <Segmented
          label={t('Currency')}
          value={shown.currency}
          onChange={onCurrency}
          options={data.currencies.map((each) => ({ value: each.currency, label: each.currency }))}
        />
      </div>
      <Together movement={shown} />
      <ByMonth movement={shown} named={month} onMonth={onMonth} />
      <AYear currencies={data.currencies} chosen={shown.currency} />
    </div>
  );
}

/** Which side was larger, and where the MRR went: nothing is said that the amounts do not. */
function story({ currency, total }: CurrencyMovement): string {
  const net = Number(total.came_in) + Number(total.left);
  const words = [
    short(total.start_mrr, currency),
    short(total.end_mrr, currency),
    total.months,
  ] as const;
  if (net > 0) {
    return t(
      'More came in than left. {0} MRR grew from {1} to {2} in {3} {3|month|months}.',
      currency,
      ...words,
    );
  }
  return net < 0
    ? t(
        'More left than came in. {0} MRR fell from {1} to {2} in {3} {3|month|months}.',
        currency,
        ...words,
      )
    : t(
        'As much came in as left. {0} MRR is {1}, as it was {2} {2|month|months} before.',
        currency,
        words[1],
        words[2],
      );
}

function Together({ movement: { currency, months, total } }: { movement: CurrencyMovement }) {
  const [first, last] = [months[0]?.month ?? '', months.at(-1)?.month ?? ''];
  const places = steps(total.start_mrr, total.parts);
  const most = largestIn(total.parts);
  const whole =
    Math.max(
      Number(total.start_mrr),
      Number(total.end_mrr),
      ...Object.values(places).map(({ to }) => to),
    ) * 1.01;
  const part = (name: Part, fill: 'in' | 'out') => {
    const { from, to } = places[name];
    return (
      <Row
        key={name}
        kind="part"
        label={t(PART[name])}
        value={signed(total.parts[name], currency)}
        bar={{
          from: Math.min(from, to) / whole,
          to: Math.max(from, to) / whole,
          end: to / whole,
          fill,
        }}
      />
    );
  };
  return (
    <Card titleId="together-title">
      <CardHeader
        id="together-title"
        title={most ? t(MOST[most]) : t('Nothing came in')}
        subtitle={t(
          'All {0} months together, from {1} to {2}.',
          total.months,
          longMonth(first),
          longMonth(last),
        )}
      />
      <div role="table" aria-labelledby="together-title" className={styles.steps}>
        <Row
          kind="total"
          label={t('Start of {0}', longMonth(first))}
          value={amount(total.start_mrr, currency)}
          bar={at(Number(total.start_mrr) / whole)}
        />
        <Row kind="side" label={t('Came in')} value={signed(total.came_in, currency)} />
        {CAME_IN.map((name) => part(name, 'in'))}
        <Row kind="side" label={t('Left')} value={signed(total.left, currency)} />
        {LEFT.map((name) => part(name, 'out'))}
        <Row
          kind="total"
          label={t('End of {0}', longMonth(last))}
          value={amount(total.end_mrr, currency)}
          bar={at(Number(total.end_mrr) / whole)}
        />
      </div>
    </Card>
  );
}

const at = (share: number) => ({ from: 0, to: share, end: share, fill: 'whole' as const });

function Row({
  kind,
  label,
  value,
  bar,
}: {
  kind: 'total' | 'side' | 'part';
  label: string;
  value: string;
  bar?: { from: number; to: number; end: number; fill: 'in' | 'out' | 'whole' };
}) {
  return (
    <div role="row" className={styles.step} data-kind={kind}>
      <span role="rowheader">{label}</span>
      {bar && (
        <svg aria-hidden="true">
          <line x1={percentOf(bar.end, 1)} x2={percentOf(bar.end, 1)} y1="-14" y2="30" />
          <rect
            x={percentOf(bar.from, 1)}
            y="1"
            width={percentOf(bar.to - bar.from, 1)}
            height="14"
            rx="3"
            data-fill={bar.fill}
          />
        </svg>
      )}
      <span role="cell" data-part={kind}>
        {value}
      </span>
    </div>
  );
}

function ByMonth({
  movement,
  named,
  onMonth,
}: {
  movement: CurrencyMovement;
  named: string;
  onMonth: (month: string) => void;
}) {
  const group = useId();
  const { currency, months, total } = movement;
  const shown = monthShown(movement, named);
  const scale = monthScale(months);
  const place = (value: number) => percentOf(scale.top - value, scale.top - scale.bottom);
  const zero = place(0);
  const worse = total.months_more_left;
  return (
    <Card titleId="months-title">
      <CardHeader
        id="months-title"
        title={
          worse.length === 0
            ? t('In no month did more leave than come in')
            : worse.length === 1
              ? t('Only in {0} did more leave than come in', longMonth(worse[0] ?? ''))
              : t('More left than came in during {0} of {1} months', worse.length, months.length)
        }
        subtitle={t('MRR by month, in {0}. Choose a month to see its six parts.', currency)}
      />
      <div className={styles.byMonth}>
        <div className={styles.chart}>
          <svg aria-hidden="true" className={styles.scaleLines}>
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line
                  x2="100%"
                  y1={place(tick)}
                  y2={place(tick)}
                  data-line={tick === 0 ? 'zero' : 'grid'}
                />
                <text x="0" dx="-8" y={place(tick)} dy="4" textAnchor="end">
                  {tick === 0 ? '0' : `${tick > 0 ? '+' : ''}${moneyShort(tick, currency)}`}
                </text>
              </g>
            ))}
            <text x="100%" dx="-2" y="10" textAnchor="end" data-strong="">
              {t('Came in ↑')}
            </text>
            <text x="100%" dx="-2" y="100%" dy="-4" textAnchor="end" data-strong="">
              {t('Left ↓')}
            </text>
          </svg>
          <div role="radiogroup" aria-label={t('Choose a month')} className={styles.months}>
            {months.map((each) => (
              <label key={each.month}>
                <input
                  type="radio"
                  name={group}
                  value={each.month}
                  checked={each === shown}
                  onChange={() => onMonth(each.month)}
                  aria-label={t(
                    '{0}: came in {1}, left {2}',
                    longMonth(each.month),
                    signed(each.came_in, currency),
                    signed(each.left, currency),
                  )}
                />
                <svg aria-hidden="true">
                  <rect
                    x="24%"
                    width="52%"
                    y={place(Number(each.came_in))}
                    height={percentOf(Number(each.came_in), scale.top - scale.bottom)}
                    rx="3"
                    data-fill="in"
                  />
                  <rect
                    x="24%"
                    width="52%"
                    y={zero}
                    height={percentOf(-Number(each.left), scale.top - scale.bottom)}
                    rx="3"
                    transform="translate(0 3)"
                    data-fill="out"
                  />
                </svg>
                <span aria-hidden="true">{shortMonth(each.month)}</span>
              </label>
            ))}
          </div>
        </div>
        {shown && <Month month={shown} currency={currency} />}
        {shown && <OneWeek month={shown} currency={currency} />}
      </div>
    </Card>
  );
}

function Month({ month, currency }: { month: RevenueMonth; currency: string }) {
  const sides = [
    { name: 'Came in', fill: 'in', value: month.came_in, parts: CAME_IN },
    { name: 'Left', fill: 'out', value: month.left, parts: LEFT },
  ] as const;
  return (
    <section aria-label={t('The chosen month')} aria-live="polite" className={styles.month}>
      <h3>{longMonth(month.month)}</h3>
      <dl>
        <div data-kind="total">
          <dt>{t('MRR at the start')}</dt>
          <dd>{amount(month.start_mrr, currency)}</dd>
        </div>
        {sides.map(({ name, fill, value, parts }) => [
          <div key={name} data-kind="side">
            <dt>
              <svg aria-hidden="true" className={styles.key}>
                <rect width="100%" height="100%" rx="2" data-fill={fill} />
              </svg>
              {t(name)}
            </dt>
            <dd>{signed(value, currency)}</dd>
          </div>,
          ...parts.map((part) => (
            <div key={part} data-kind="part">
              <dt>{t(PART[part])}</dt>
              <dd>{signed(month.parts[part], currency)}</dd>
            </div>
          )),
        ])}
        <div data-kind="total">
          <dt>{t('MRR at the end')}</dt>
          <dd>{amount(month.end_mrr, currency)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** In a month in which more left than came in: how much of it was the joiners of one week. */
function OneWeek({ month, currency }: { month: RevenueMonth; currency: string }) {
  const week = month.largest_departure_week;
  if (!month.more_left_than_came || !week) return null;
  const { starts, ends } = week.joined;
  // The days of that week, a year or more later: where its annual contracts come up again.
  const renews = week.is_first && ends.slice(5, 7) === '11' && month.month.endsWith('-11');
  return (
    <div className={styles.oneWeek}>
      <p>
        {t(
          'In {0}, {1} of the MRR lost in {2} came from {3} {3|account that|accounts that} joined in one week, {4} to {5}.',
          currency,
          percentText(week.percent),
          longMonth(month.month),
          week.accounts,
          shortDate(starts),
          shortDate(ends),
        )}{' '}
        {renews && t('Annual contracts from that week renew in early November.')}
      </p>
      {week.is_first && <p>{t(FIRST_WEEK)}</p>}
    </div>
  );
}

const MEASURES = [
  {
    of: 'nrr',
    name: 'Net revenue retention',
    ask: 'What is net revenue retention?',
    meaning:
      'Of the MRR these accounts paid at the start, how much they pay now, after growth, smaller plans and departures. Above {0} means growth covered the losses.',
  },
  {
    of: 'grr',
    name: 'Gross revenue retention',
    ask: 'What is gross revenue retention?',
    meaning: 'The same, but growth is not counted. It can never be above {0}.',
  },
  {
    of: 'customers_kept',
    name: 'Customers kept',
    ask: 'What is customers kept?',
    meaning: 'The share of accounts, not money, that were still customers at the end.',
  },
] as const;

/** What became of everyone who was a customer a year before, each currency by itself. */
function AYear({
  currencies,
  chosen,
}: {
  currencies: readonly CurrencyMovement[];
  chosen: string;
}) {
  const point = pointWidth(
    currencies.flatMap(({ year }) => MEASURES.map(({ of }) => year[of].percent)),
  );
  const nrr = currencies.map(({ year }) => Number(year.nrr.percent));
  const left = percentText(String(Math.round(leftInAYear(currencies) * 100)));
  const whole = percentText('100');
  return (
    <Card titleId="year-title" variant="flush">
      <div className={styles.cardHead}>
        <CardHeader
          id="year-title"
          title={
            nrr.every((share) => share > 100)
              ? t(
                  'About {0} of customers left, but the rest now pay more than everyone did a year ago',
                  left,
                )
              : nrr.every((share) => share < 100)
                ? t(
                    'About {0} of customers left, and the rest now pay less than everyone did a year ago',
                    left,
                  )
                : t('About {0} of customers left in a year', left)
          }
          subtitle={t(
            'Accounts that were customers a year before {0}. Each bar starts at {1}, where they began.',
            longDate(currencies[0]?.year.ends ?? ''),
            whole,
          )}
        />
      </div>
      <div role="table" aria-label={t('Retention by currency')} className={styles.year}>
        <div role="row">
          <span role="columnheader">{t('Currency')}</span>
          {MEASURES.map(({ of, name, ask, meaning }) => (
            <span key={of} role="columnheader">
              {t(name)}{' '}
              <TermTip term={t(name)} label={t(ask)}>
                {t(meaning, whole)}
              </TermTip>
            </span>
          ))}
        </div>
        {currencies.map(({ currency, year }) => (
          <div key={currency} role="row" data-chosen={currency === chosen ? '' : undefined}>
            <span role="rowheader">
              <b translate="no">{currency}</b>
              <small>
                {t(
                  '{0} {0|account|accounts} · {1} at the start',
                  year.accounts,
                  money(Number(year.start_mrr), currency),
                )}
              </small>
            </span>
            {MEASURES.map(({ of, name }) => {
              const share = year[of].percent;
              const away = Number(share) - 100;
              const wide = Math.abs(away) * point;
              return (
                <span key={of} role="cell">
                  <span aria-hidden="true" className={styles.label}>
                    {t(name)}
                  </span>
                  <b>{percentText(share)}</b>
                  <svg aria-hidden="true">
                    <line x2="100%" y1="50%" y2="50%" data-line="grid" />
                    <rect
                      x={`${String(away > 0 ? WHOLE_AT : WHOLE_AT - wide)}%`}
                      y="4"
                      width={`${String(wide)}%`}
                      height="14"
                      rx="3"
                      data-fill={away > 0 ? 'in' : 'out'}
                    />
                    <line
                      x1={`${String(WHOLE_AT)}%`}
                      x2={`${String(WHOLE_AT)}%`}
                      y1="-3"
                      y2="25"
                      data-line="whole"
                    />
                  </svg>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className={`${styles.cardFoot} ${styles.legend}`}>
        <Key drawn={<line x1="50%" x2="50%" y2="100%" data-line="whole" />}>
          {t('{0}, a year ago', whole)}
        </Key>
        <Key drawn={<rect width="100%" height="100%" rx="3" data-fill="in" />}>
          {t('More than a year ago')}
        </Key>
        <Key drawn={<rect width="100%" height="100%" rx="3" data-fill="out" />}>
          {t('Less than a year ago')}
        </Key>
      </p>
    </Card>
  );
}
