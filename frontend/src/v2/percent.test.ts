import { describe, expect, it } from 'vitest';
import { cents, cutPercent } from './percent';

describe('a share a page works out', () => {
  it('is cut to one decimal and never rounded up', () => {
    expect(cutPercent(2999, 10000)).toBe('29.9%');
    expect(cutPercent(9999, 10000)).toBe('99.9%');
    expect(cutPercent(2, 3)).toBe('66.6%');
    expect(cutPercent(0, 7)).toBe('0.0%');
    expect(cutPercent(7, 7)).toBe('100.0%');
  });

  it('is exact for every whole tenth of a percent, whatever floating point makes of it', () => {
    for (let tenths = 0; tenths <= 1000; tenths += 1) {
      for (const whole of [1000, 7000, 123000, 98765432000]) {
        const shown = cutPercent((whole / 1000) * tenths, whole);
        expect(shown).toBe(`${(tenths / 10).toFixed(1)}%`);
      }
    }
  });

  it('takes amounts in whole cents', () => {
    expect(cents('0.57')).toBe(57);
    expect(cents('1.15')).toBe(115);
    expect(cents('2180361.10')).toBe(218036110);
  });
});
