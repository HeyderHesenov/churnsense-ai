/** What a plan starts from: the first playbook, the nearest open task, the day it is due. */
import { firstCallDay } from '../../pages/task/nextDays';
import type { AccountPlaybooks, Task } from '../api';
import { inOrder, nearest, openTaskId } from './offer';

type Applicable = AccountPlaybooks['applicable'];
const option = (playbook_id: string, open_task_id: string | null = null) =>
  ({ playbook: { playbook_id }, open_task_id }) as unknown as Applicable[number];
const task = (id: string, status: Task['status'], due: string | null, call: string | null = null) =>
  ({ task_id: id, status, due_date: due, next_call_on: call }) as unknown as Task;

it('puts payment first, then renewal, inactivity, usage and coverage', () => {
  const ids = [
    'adoption_coverage_improvement',
    'product_usage_investigation',
    'customer_reengagement',
    'renewal_readiness',
    'payment_resolution',
  ];
  const given = ids.map((id) => option(id));
  expect(inOrder(given).map((o) => o.playbook.playbook_id)).toEqual([...ids].reverse());
  expect(given.map((o) => o.playbook.playbook_id)).toEqual(ids);
});

describe('the task of an account', () => {
  it.each<[string, Task[], string | null]>([
    ['none', [], null],
    [
      'closed ones only',
      [task('a', 'completed', '2026-11-02'), task('b', 'dismissed', null)],
      null,
    ],
    [
      'the nearest day',
      [task('a', 'proposed', '2026-11-09'), task('b', 'approved', '2026-11-03')],
      'b',
    ],
    [
      'the next call before the due date',
      [task('a', 'approved', '2026-11-04'), task('b', 'in_progress', '2026-11-20', '2026-11-02')],
      'b',
    ],
    [
      'one without a day last',
      [task('a', 'proposed', null), task('b', 'proposed', '2027-01-01')],
      'b',
    ],
    [
      'a closed one never',
      [task('a', 'cancelled', '2026-11-01'), task('b', 'proposed', null)],
      'b',
    ],
  ])('%s', (_name, tasks, id) => {
    expect(nearest(tasks)?.task_id ?? null).toBe(id);
  });

  it('is found by its playbook when it is not among the newest', () => {
    const answer = (tasks: Task[], applicable: Applicable) =>
      ({ tasks, applicable }) as unknown as AccountPlaybooks;
    expect(openTaskId(answer([], [option('renewal_readiness'), option('x', 'old')]))).toBe('old');
    expect(openTaskId(answer([], [option('renewal_readiness')]))).toBeNull();
    expect(openTaskId(answer([task('a', 'proposed', null)], [option('x', 'old')]))).toBe('a');
  });
});

describe('the day a first call is due', () => {
  // 31 October 2026 is a Saturday, 6 November the Friday after it.
  it.each([
    ['2026-10-31', null, '2026-11-06'],
    ['2026-11-06', null, '2026-11-06'], // a Friday: today
    ['2026-11-07', null, '2026-11-13'],
    ['2026-11-02', null, '2026-11-06'],
    ['2026-10-31', '2026-11-07', '2026-11-06'], // the renewal after that Friday: nothing changes
    ['2026-10-31', '2026-11-06', '2026-11-05'], // on it: the day before
    ['2026-10-31', '2026-11-03', '2026-11-02'],
    ['2026-10-31', '2026-11-02', '2026-10-31'], // the last working day has passed: today
    ['2026-10-31', '2026-10-31', '2026-10-31'], // renews today
    ['2026-11-20', '2026-10-31', '2026-11-20'], // passed: never a day before today
    ['2026-11-11', '2026-10-31', '2026-11-11'],
  ])('on %s with the renewal on %s: %s', (today, renewal, day) => {
    expect(firstCallDay(today, renewal)).toBe(day);
  });
});
