/** The days a next call is offered on: by how the call went, never at a weekend, and before the renewal. */
import type { CallResult, CustomerSaid } from '../../workflow/api';
import { beforeRenewal, offeredDay, workingDayIn } from './nextDays';

// 2 November 2026 is a Monday.
const MONDAY = '2026-11-02';

describe('the day a next call is offered on', () => {
  it.each<[CallResult, CustomerSaid | null, string]>([
    ['no_answer', null, '2026-11-03'],
    ['call_back', null, '2026-11-09'],
    ['talked', 'not_sure', '2026-11-16'],
    ['talked', 'plans_to_leave', '2026-11-03'],
    ['talked', 'plans_to_stay', ''],
    ['talked', null, ''],
  ])('after %s, %s: %s', (answer, said, day) => {
    expect(offeredDay(answer, said, MONDAY, null)).toBe(day);
  });

  it('a day at the weekend becomes Monday', () => {
    expect(workingDayIn('2026-11-06', 1)).toBe('2026-11-09'); // Friday: not Saturday
    expect(workingDayIn('2026-11-07', 1)).toBe('2026-11-09'); // Saturday: not Sunday
    expect(workingDayIn(MONDAY, 30)).toBe('2026-12-02');
  });

  it.each([
    ['2026-11-17', '2026-11-16'], // the day after the offered one: nothing changes
    ['2026-11-16', '2026-11-13'], // on the day itself: the Friday before
    ['2026-11-12', '2026-11-11'],
    ['2026-11-09', '2026-11-06'], // a Monday: the last working day before it
    ['2026-11-03', '2026-11-02'], // tomorrow: only today is left
    ['2026-11-02', '2026-11-16'], // today, or passed: there is no day before it
    ['2026-10-01', '2026-11-16'],
  ])('with a renewal on %s a call in two weeks is offered on %s', (renewal, day) => {
    expect(offeredDay('talked', 'not_sure', MONDAY, renewal)).toBe(day);
  });

  it('keeps the day when no working day is left before the renewal', () => {
    // Saturday today, the renewal on Monday: the last working day was yesterday.
    expect(beforeRenewal('2026-11-09', '2026-11-09', '2026-11-07')).toBe('2026-11-09');
  });
});
