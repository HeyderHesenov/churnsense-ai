import { afterEach, describe, expect, it } from 'vitest';
import { resetLanguage, setLanguage } from '../../../i18n/lang';
import { inWords, yearNamed } from './words';

afterEach(resetLanguage);

describe('a year in a sentence', () => {
  it('takes the ending its last word has in Azerbaijani, and none elsewhere', () => {
    expect(yearNamed('2025')).toBe('2025');
    setLanguage('az');
    expect(
      ['2022', '2023', '2024', '2025', '2026', '2027', '2028', '2029', '2030', '2040'].map(
        yearNamed,
      ),
    ).toEqual([
      '2022-ci',
      '2023-cü',
      '2024-cü',
      '2025-ci',
      '2026-cı',
      '2027-ci',
      '2028-ci',
      '2029-cu',
      '2030-cu',
      '2040-cı',
    ]);
  });
});

describe('a count in words', () => {
  it('is words up to twelve, and digits after', () => {
    setLanguage('az');
    expect(inWords(6)).toEqual({ count: 6, text: 'altı' });
    expect(inWords(11)).toEqual({ count: 11, text: 'on bir' });
    expect(inWords(13)).toBe(13);
  });
});
