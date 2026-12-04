import { describe, expect, it } from 'vitest';
import { setLanguage } from '../i18n/lang';
import { amount, count, longDate, shortDate } from './format';

describe('V2 figures in each language', () => {
  const sample = () => [
    longDate('2026-10-31'),
    shortDate('2026-03-05'),
    amount('1250.5', 'EUR'),
    amount('99', 'GBP'),
    amount('12000.1234', 'USD'),
    count(7043),
    longDate('not a date'),
  ];

  it('are unchanged in English', () => {
    expect(sample()).toEqual([
      'October 31, 2026',
      'Mar 5, 2026',
      '€1,250.50',
      '£99.00',
      '$12,000.1234',
      '7,043',
      'not a date',
    ]);
  });

  it('are Azerbaijani, every amount in its own currency', () => {
    setLanguage('az');
    expect(sample()).toEqual([
      '31 oktyabr 2026',
      '5 mar 2026',
      '1.250,50 €',
      '99,00 £',
      '12.000,1234 $',
      '7.043',
      'not a date',
    ]);
  });

  it('are Russian, with the genitive month and "г."', () => {
    setLanguage('ru');
    expect(sample()).toEqual([
      '31 октября 2026 г.',
      '5 мар. 2026 г.',
      '1 250,50 €',
      '99,00 £',
      '12 000,1234 $',
      '7 043',
      'not a date',
    ]);
  });
});
