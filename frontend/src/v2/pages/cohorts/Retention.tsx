/**
 * Cohorts, first part: of the customers who joined in each quarter, the share still here one,
 * two and more quarters later. A quarter that has not come yet is an empty place, never a zero.
 */
import { useId, type ReactNode } from 'react';
import { Card, CardHeader } from '../../../components/ui/Surface';
import type { RetentionByQuarter } from '../../api';
import { count } from '../../format';
import { percentText } from '../workbench/signals';
import styles from './Cohorts.module.css';
import { heat, heatScale, percentOf, quarterOf, quartersLater, steepest } from './figures';
import { t } from './messages';
import { inWords, yearNamed } from './words';

const QUARTERS = ['Q1 {=0}', 'Q2 {=0}', 'Q3 {=0}', 'Q4 {=0}'] as const;
const STILL_HERE = [
  'Of customers who joined in the first quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.',
  'Of customers who joined in the second quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.',
  'Of customers who joined in the third quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.',
  'Of customers who joined in the fourth quarter of {=0}, {1} are still here {2} {2|quarter|quarters} later.',
] as const;

/** One of four sentences or names, by the quarter of the year. */
const ofQuarter = (words: readonly string[], quarter: number) => words[quarter - 1] ?? '';
const nameOf = (joined: string) => {
  const { quarter, year } = quarterOf(joined);
  return t(ofQuarter(QUARTERS, quarter), year);
};

export function Retention({ data }: { data: RetentionByQuarter }) {
  return (
    <div className={styles.part}>
      <div className={styles.pair}>
        <Finding data={data} />
        <TrialsAndReturns data={data} />
      </div>
      <Quarters rows={data.quarters} />
    </div>
  );
}

/** The group followed for longest, and where it is now. */
function Finding({ data }: { data: RetentionByQuarter }) {
  const followed = data.quarters.find((row) => row.cells.length > 0);
  const last = followed?.cells.at(-1);
  if (!followed || !last) return null;
  const { quarter, year } = quarterOf(followed.quarter);
  return (
    <section aria-label={t('Main finding')} className={styles.finding}>
      <p className={styles.find}>
        {t.rich(
          ofQuarter(STILL_HERE, quarter),
          yearNamed(year),
          <b key="share">{percentText(last.percent)}</b>,
          inWords(followed.cells.length),
        )}
      </p>
      <p className={styles.text}>
        {t('The group had {0} {0|customer|customers} when it started.', followed.customers)}
      </p>
    </section>
  );
}

function TrialsAndReturns({ data: { trials, returned } }: { data: RetentionByQuarter }) {
  const stripes = useId();
  const share = (n: number) => percentOf(n, trials.started);
  return (
    <section aria-label={t('Trials and returns')} className={styles.beside}>
      <div>
        <p className={styles.small}>{t('Left and returned')}</p>
        <p className={styles.big}>{count(returned.returns)}</p>
        <p className={styles.small}>
          {t(
            '{0|return|returns}, by {1} {1|customer|customers}',
            returned.returns,
            returned.customers,
          )}
        </p>
      </div>
      <div className={styles.trials}>
        <p className={styles.small}>
          {t('Trials started')} <b>{count(trials.started)}</b>
        </p>
        <svg
          role="img"
          aria-label={t(
            'Of {0} {0|trial|trials}, {1} converted, {2} expired and {3} are still running.',
            trials.started,
            trials.converted,
            trials.ended_unpaid,
            trials.running,
          )}
          className={styles.stack}
        >
          <Stripes id={stripes} />
          <rect width={share(trials.converted)} height="100%" data-fill="in" />
          <rect
            x={share(trials.converted)}
            width={share(trials.ended_unpaid)}
            height="100%"
            data-fill="whole"
          />
          <rect
            x={share(trials.converted + trials.ended_unpaid)}
            width={share(trials.running)}
            height="100%"
            fill={`url(#${stripes})`}
          />
          {/* The ground between two parts. */}
          {[trials.converted, trials.converted + trials.ended_unpaid].map((at, i) => (
            <line key={i} x1={share(at)} x2={share(at)} y2="100%" />
          ))}
        </svg>
        <p className={styles.legend}>
          <Key drawn={<rect width="100%" height="100%" data-fill="in" />}>
            {t('{0} converted', trials.converted)}
          </Key>
          <Key drawn={<rect width="100%" height="100%" data-fill="whole" />}>
            {t('{0} expired', trials.ended_unpaid)}
          </Key>
          <Key drawn={<rect width="100%" height="100%" fill={`url(#${stripes})`} />}>
            {t('{0} running', trials.running)}
          </Key>
        </p>
      </div>
    </section>
  );
}

function Stripes({ id }: { id: string }) {
  return (
    <defs>
      <pattern
        id={id}
        width="4"
        height="4"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="4" height="4" data-fill="ground" />
        <rect width="2" height="4" data-fill="in" />
      </pattern>
    </defs>
  );
}

export function Key({ drawn, children }: { drawn: ReactNode; children: ReactNode }) {
  return (
    <span>
      <svg aria-hidden="true" className={styles.key}>
        {drawn}
      </svg>
      {children}
    </span>
  );
}

function Quarters({ rows }: { rows: RetentionByQuarter['quarters'] }) {
  const later = quartersLater(rows);
  const scale = heatScale(rows);
  const most = steepest(rows);
  const shade = useId();
  return (
    <Card titleId="quarters-title" className={styles.quarters}>
      <CardHeader
        id="quarters-title"
        title={t('Customers still here, by quarter joined')}
        subtitle={
          <>
            {t(
              'Read a row from left to right: the share of that group still customers one, two and more quarters after joining.',
            )}
            <span>
              {t(
                'The first time a customer leaves counts: one who came back is not counted again.',
              )}
            </span>
          </>
        }
        aside={
          <p className={styles.legend}>
            <span>
              {percentText(String(scale.low))}
              <svg aria-hidden="true" className={styles.scale}>
                <defs>
                  <linearGradient id={shade}>
                    <stop offset="0" data-stop="low" />
                    <stop offset="1" data-stop="high" />
                  </linearGradient>
                </defs>
                <rect width="100%" height="100%" rx="3" fill={`url(#${shade})`} />
              </svg>
              {percentText(String(scale.high))}
            </span>
            <span>
              <i className={styles.notYet} /> {t('Not reached yet')}
            </span>
          </p>
        }
      />
      <div
        role="table"
        aria-label={[
          t('Share of customers still here, by quarter joined.'),
          most === null
            ? ''
            : t('On average the share falls most in quarter {0} after joining.', most),
        ]
          .join(' ')
          .trim()}
        className={styles.heat}
      >
        <div role="row" className={styles.heatRow}>
          <span role="columnheader">{t('Joined')}</span>
          {later.map((n) => (
            <span key={n} role="columnheader">
              {t.rich(
                '{0}{1}',
                <span key="word" className={styles.wide}>
                  {t('Quarter')}&nbsp;
                </span>,
                n,
              )}
            </span>
          ))}
        </div>
        {rows.map((row) => (
          <div key={row.quarter} role="row" className={styles.heatRow}>
            <span role="rowheader">
              <b>{nameOf(row.quarter)}</b>{' '}
              <small>
                {count(row.customers)}
                <span className={styles.wide}> {t('{0|customer|customers}', row.customers)}</span>
              </small>
            </span>
            {later.map((n) => {
              const cell = row.cells[n - 1];
              return cell ? (
                <span key={n} role="cell" className={styles.heatCell}>
                  <svg aria-hidden="true">
                    <rect width="100%" height="100%" fillOpacity={heat(cell.percent, scale)} />
                  </svg>
                  <Share value={cell.percent} />
                </span>
              ) : (
                <span key={n} role="cell" className={styles.notYet}>
                  <span className="sr">{t('Not reached yet')}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className={styles.small}>
        {t(
          'Percentages in every cell. An empty dashed cell is a quarter that has not happened yet, not zero.',
        )}
      </p>
    </Card>
  );
}

/** A share, and its sign where the cell has room for it: the line below says what it is. */
function Share({ value }: { value: string }) {
  const text = percentText(value);
  const sign = text.search(/\s*%$/u);
  return (
    <b>
      {text.slice(0, sign)}
      <span className={styles.wide}>{text.slice(sign)}</span>
    </b>
  );
}
