import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as f from '../lib/format';
import { readPreference } from '../lib/preferences';
import { language, resetLanguage, setLanguage, useLanguage } from './lang';
import {
  counted,
  forgetMissingMessages,
  missingMessages,
  placeholders,
  translator,
} from './translate';

const t = translator(
  {
    '{0} {0|account|accounts}': ['{0} hesab', '{0} {0|аккаунт|аккаунта|аккаунтов}'],
    'Column {=0} is missing': ['{=0} sütunu yoxdur', 'Нет столбца {=0}'],
    '{0} of {1}': ['{1} içindən {0}', '{0} из {1}'],
  },
  { Accounts: ['Hesablar', 'Аккаунты'] },
);

describe('the language', () => {
  it('starts in English, is remembered and written to <html lang>', () => {
    expect(language()).toBe('en');
    setLanguage('ru');
    expect(language()).toBe('ru');
    expect(readPreference('language')).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
  });

  it('comes back from the saved preference, and an unknown one is English', () => {
    window.localStorage.setItem('churnsense:language', 'az');
    resetLanguage();
    expect(language()).toBe('az');
    window.localStorage.setItem('churnsense:language', 'fr');
    resetLanguage();
    expect(language()).toBe('en');
  });

  it('re-renders whoever reads it', () => {
    function Probe() {
      useLanguage();
      return <p>{t('Accounts')}</p>;
    }
    render(<Probe />);
    expect(screen.getByText('Accounts')).toBeInTheDocument();
    act(() => setLanguage('az'));
    expect(screen.getByText('Hesablar')).toBeInTheDocument();
  });
});

describe('messages', () => {
  it('fall back to English source, and record what was missing', () => {
    forgetMissingMessages();
    setLanguage('az');
    expect(t('Not in any dictionary')).toBe('Not in any dictionary');
    expect(missingMessages()).toEqual(['Not in any dictionary']);
  });

  it('look in the dictionaries in order', () => {
    setLanguage('ru');
    expect(t('Accounts')).toBe('Аккаунты');
  });

  it('take Russian plural forms one, few and many', () => {
    setLanguage('ru');
    const forms = [1, 2, 5, 11, 21, 22, 25, 111, 1500].map((n) => t('{0} {0|account|accounts}', n));
    expect(forms).toEqual([
      '1 аккаунт',
      '2 аккаунта',
      '5 аккаунтов',
      '11 аккаунтов',
      '21 аккаунт',
      '22 аккаунта',
      '25 аккаунтов',
      '111 аккаунтов',
      '1\u00a0500 аккаунтов',
    ]);
  });

  it('keep English plurals and Azerbaijani singular nouns', () => {
    expect(t('{0} {0|account|accounts}', 1)).toBe('1 account');
    expect(t('{0} {0|account|accounts}', 7043)).toBe('7,043 accounts');
    setLanguage('az');
    expect(t('{0} {0|account|accounts}', 7043)).toBe('7.043 hesab');
  });

  it('count a value shown in its own format', () => {
    setLanguage('ru');
    expect(t('{0} {0|account|accounts}', counted(3, 'три'))).toBe('три аккаунта');
  });

  it('insert {=0} exactly, and reorder placeholders', () => {
    setLanguage('az');
    expect(t('Column {=0} is missing', 'MonthlyCharges')).toBe('MonthlyCharges sütunu yoxdur');
    expect(t('{0} of {1}', 3, 10)).toBe('10 içindən 3');
  });

  it('name their placeholders for the catalog checks', () => {
    expect(placeholders('{0} {0|a|b} at {=1}, {2}')).toEqual(['0', '2', '=1']);
    expect(placeholders('{not one} {x}')).toEqual([]);
  });

  it('fill React nodes into a rich message', () => {
    setLanguage('ru');
    render(<p>{t.rich('{0} of {1}', <b key="a">3</b>, 10)}</p>);
    expect(screen.getByText('3').tagName).toBe('B');
    expect(screen.getByText(/из 10/)).toBeInTheDocument();
  });
});

describe('figures in each language', () => {
  const sample = () => [
    f.int(7043),
    f.pct(0.265),
    f.probability(0.3612),
    f.cut(0.36),
    f.cutKey(0.36),
    f.money(-1234.4),
    f.cents(105.9),
    f.moneyShort(26579),
    f.moneyShort(14_090_000),
    f.moneyK(226_179),
    f.signedPoints(0.317),
    f.times(2.36),
    f.months(5),
  ];

  it('are unchanged in English', () => {
    expect(sample()).toEqual([
      '7,043',
      '26.5%',
      '0.361',
      '0.36',
      '0.36',
      '−$1,234',
      '$105.90',
      '$26.6k',
      '$14.1M',
      '$226.2k',
      '+31.7',
      '2.36×',
      '5 months',
    ]);
  });

  it('use Azerbaijani separators and words, the currency kept', () => {
    setLanguage('az');
    expect(sample()).toEqual([
      '7.043',
      '26,5%',
      '0,361',
      '0,36',
      '0.36',
      '−1.234 $',
      '105,90 $',
      '26,6 min $',
      '14,1 mln $',
      '226,2 min $',
      '+31,7',
      '2,36×',
      '5 ay',
    ]);
  });

  it('use Russian separators, words and month forms', () => {
    setLanguage('ru');
    expect(sample()).toEqual([
      '7 043',
      '26,5 %',
      '0,361',
      '0,36',
      '0.36',
      '−1 234 $',
      '105,90 $',
      '26,6 тыс. $',
      '14,1 млн $',
      '226,2 тыс. $',
      '+31,7',
      '2,36×',
      '5 месяцев',
    ]);
    expect([f.months(1), f.months(3), f.months(11), f.months(21)]).toEqual([
      '1 месяц',
      '3 месяца',
      '11 месяцев',
      '21 месяц',
    ]);
  });
});
