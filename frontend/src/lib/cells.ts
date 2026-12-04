import type { Schemas } from '../api/client';
import { tLabel } from './labels';

/** The fewest customers a group needs for its churn to be shown (the API's ``MIN_CELL``),
 * for the responses that do not serve it. */
export const MIN_CUSTOMERS = 20;

/** Why a group's churn is not shown, in the words a page puts in its place, in the reader's language. */
export function hiddenText(cell: Schemas['SuppressedCell'], minimum: number): string {
  if (cell.n === 0) return tLabel('no customers');
  switch (cell.reason) {
    case 'withheld':
      return tLabel(
        'not shown: too few churners or stayers, or the tables together would give a group of fewer than {0} away',
        minimum,
      );
    case 'cross_partition':
      return tLabel('not shown: with an earlier release report it would give a small group away');
    case 'too_few':
      return tLabel('fewer than {0} customers', minimum);
  }
}
