/**
 * The days a next call is offered on. They are only offered: a person chooses, and the API
 * takes any day from today to a year ahead. A day at the weekend becomes Monday.
 */
import type { CallResult, CustomerSaid } from '../../workflow/api';
import { addDays, daysBetween } from '../../workflow/parts';

/** The API's own limit for a planned day (``action_lifecycle.MAX_NEXT_CALL_DAYS``). */
export const MAX_DAYS = 366;

/** Why ``day`` cannot be the day of a call, in the page's words; null when it can. */
export function dayProblem(day: string, today: string): string | null {
  if (day === '' || day < today) return 'Choose a day, today or later.';
  return daysBetween(today, day) > MAX_DAYS ? 'Choose a day within a year.' : null;
}

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const isWeekend = (day: string) => weekday(day) === 0 || weekday(day) === 6;

/** ``days`` after ``today``; a Saturday or a Sunday becomes the Monday after it. */
export function workingDayIn(today: string, days: number): string {
  const day = addDays(today, days);
  return addDays(day, weekday(day) === 6 ? 2 : weekday(day) === 0 ? 1 : 0);
}

export const QUICK_DAYS = [
  ['Next working day', 1],
  ['In a week', 7],
  ['In two weeks', 14],
  ['In a month', 30],
] as const;

/**
 * ``day``, or the last working day before the renewal when ``day`` is not before it. Once the
 * renewal has passed, or no working day is left before it, the day stays as it is.
 */
export function beforeRenewal(day: string, renewal: string | null, today: string): string {
  if (renewal === null || renewal <= today || day < renewal) return day;
  const last = lastWorkingDayBefore(renewal);
  return last >= today ? last : day;
}

function lastWorkingDayBefore(date: string): string {
  let last = addDays(date, -1);
  while (isWeekend(last)) last = addDays(last, -1);
  return last;
}

/**
 * The day a first call is due: the Friday that is today or comes next, or the last working day
 * before a renewal that comes first. With no such day left, or the renewal passed, today: a
 * day in the past is never offered.
 */
export function firstCallDay(today: string, renewal: string | null): string {
  const friday = addDays(today, (5 - weekday(today) + 7) % 7);
  if (renewal === null || friday < renewal) return friday;
  const last = lastWorkingDayBefore(renewal);
  return last > today ? last : today;
}

/** In how many days a call is offered, by how this one went; none after "plans to stay". */
const AFTER: Record<Exclude<CallResult, 'talked'> | CustomerSaid, number | null> = {
  no_answer: 1,
  call_back: 7,
  plans_to_stay: null,
  not_sure: 14,
  plans_to_leave: 1,
};

/** The day the page offers after a call, or '' when it offers none. */
export function offeredDay(
  answer: CallResult | null,
  said: CustomerSaid | null,
  today: string,
  renewal: string | null,
): string {
  const how = answer === 'talked' ? said : answer;
  const days = how === null ? null : AFTER[how];
  return days === null ? '' : beforeRenewal(workingDayIn(today, days), renewal, today);
}
