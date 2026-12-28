/**
 * What the accounts pay each month: one column for each currency, its amounts as the API
 * wrote them. Nothing here meets another currency. Where the columns do not fit, each row
 * lists its currencies one under another, their codes beside the amounts.
 */
import type { ReactNode } from 'react';
import type { CurrencySummary } from '../../api';
import { amount } from '../../format';
import { LevelBadge } from '../../parts';
import styles from './Portfolio.module.css';
import { exposedShare, LEVELS } from './figures';
import { t } from './messages';

const accounts = (value: number) => t('{0} {0|account|accounts}', value);

export function Money({ currencies }: { currencies: readonly CurrencySummary[] }) {
  return (
    <section aria-labelledby="money-title" className={styles.card}>
      <h2 id="money-title" className={styles.title}>
        {t('What they pay each month')}
      </h2>
      {currencies.length === 0 ? (
        <p className={styles.sub}>{t('No account holds recurring revenue.')}</p>
      ) : (
        <>
          <p className={styles.sub}>
            {t('Each currency stands alone. They are never added together.')}
          </p>
          <div
            role="table"
            aria-label={t('Monthly recurring revenue by currency')}
            className={styles.money}
          >
            <div role="row" className={styles.codes}>
              <span role="columnheader">
                <span className="sr">{t('Amount')}</span>
              </span>
              {currencies.map(({ currency }) => (
                <span key={currency} role="columnheader" translate="no">
                  {currency}
                </span>
              ))}
            </div>
            <Row
              kind="active"
              name={t('Active MRR')}
              currencies={currencies}
              value={(c) => c.active_mrr}
              note={(c) => accounts(c.eligible_accounts)}
            />
            <Row
              kind="exposed"
              name={t('Exposed MRR: Attention and Watch')}
              currencies={currencies}
              value={(c) => c.exposed_mrr}
              note={(c) => {
                const share = exposedShare(c);
                return share === null ? null : t('{0} of active MRR', share);
              }}
            />
            {LEVELS.map((level) => (
              <Row
                key={level}
                kind="level"
                name={<LevelBadge level={level} />}
                currencies={currencies}
                value={(c) => c[`${level}_mrr`]}
                note={(c) => accounts(c.levels[level])}
              />
            ))}
          </div>
          <p className={styles.small}>
            {t('Exposed MRR is the full MRR of accounts with a signal. It is not lost revenue.')}
          </p>
        </>
      )}
    </section>
  );
}

interface RowProps {
  kind: 'active' | 'exposed' | 'level';
  name: ReactNode;
  currencies: readonly CurrencySummary[];
  value: (of: CurrencySummary) => string;
  note: (of: CurrencySummary) => string | null;
}

function Row({ kind, name, currencies, value, note }: RowProps) {
  return (
    <div role="row" className={styles.moneyRow} data-kind={kind}>
      <span role="rowheader">{name}</span>
      {currencies.map((c) => (
        <span key={c.currency} role="cell">
          {/* The column's name, where the columns are stacked and their names are out of sight. */}
          <span aria-hidden="true" className={styles.code} translate="no">
            {c.currency}
          </span>
          <span className={styles.amount}>{amount(value(c), c.currency)}</span>{' '}
          <span className={styles.note}>{note(c)}</span>
        </span>
      ))}
    </div>
  );
}
