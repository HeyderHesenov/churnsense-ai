import type { Schemas } from '../api/client';
import { setLanguage } from '../i18n/lang';
import { forgetMissingMessages, missingMessages } from '../i18n/translate';
import { hiddenText } from './cells';

beforeEach(() => forgetMissingMessages());

type Reason = Schemas['SuppressedCell']['reason'];

function hidden(n: number, reason: Reason): Schemas['SuppressedCell'] {
  return { row: 'Two year', column: null, n, reason, suppressed: true };
}

describe('hiddenText', () => {
  it('says a small group is too small', () => {
    expect(hiddenText(hidden(12, 'too_few'), 20)).toBe('fewer than 20 customers');
  });

  it('says an empty group holds nobody', () => {
    expect(hiddenText(hidden(0, 'too_few'), 20)).toBe('no customers');
  });

  it('says why a group is withheld, without saying which of the two reasons it is', () => {
    expect(hiddenText(hidden(304, 'withheld'), 20)).toBe(
      'not shown: too few churners or stayers, or the tables together would give a group of fewer than 20 away',
    );
  });

  it('says why a level is withheld across partitions', () => {
    expect(hiddenText(hidden(1034, 'cross_partition'), 20)).toBe(
      'not shown: with an earlier release report it would give a small group away',
    );
  });

  it('names the minimum it is given', () => {
    expect(hiddenText(hidden(3, 'too_few'), 30)).toBe('fewer than 30 customers');
    expect(hiddenText(hidden(60, 'withheld'), 30)).toContain('fewer than 30 away');
  });

  it('says it in Azerbaijani, with no case ending glued to the number', () => {
    setLanguage('az');
    expect(hiddenText(hidden(0, 'too_few'), 20)).toBe('müştəri yoxdur');
    expect(hiddenText(hidden(12, 'too_few'), 30)).toBe('30 müştəridən az');
    expect(hiddenText(hidden(304, 'withheld'), 20)).toContain('20 nəfərdən kiçik qrupu');
    expect(missingMessages()).toEqual([]);
  });

  it('says it in Russian, with the plural the number takes', () => {
    setLanguage('ru');
    expect(hiddenText(hidden(12, 'too_few'), 20)).toBe('меньше 20 клиентов');
    expect(hiddenText(hidden(12, 'too_few'), 21)).toBe('меньше 21 клиента');
    expect(hiddenText(hidden(12, 'too_few'), 22)).toBe('меньше 22 клиентов');
    expect(hiddenText(hidden(60, 'withheld'), 21)).toMatch(/меньше 21 человека$/);
    expect(hiddenText(hidden(60, 'withheld'), 25)).toMatch(/меньше 25 человек$/);
    expect(hiddenText(hidden(1034, 'cross_partition'), 20)).toBe(
      'не показано: вместе с отчётом прежнего выпуска это раскрыло бы малую группу',
    );
    expect(missingMessages()).toEqual([]);
  });
});
