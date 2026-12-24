/** What the task list asks for: the statuses in the order of the work, and the page's size. */
import type { TaskStatus } from '../../workflow/api';

/** A task in one of these still waits for somebody. */
export const OPEN_STATUSES = [
  'proposed',
  'approved',
  'in_progress',
] as const satisfies readonly TaskStatus[];
/** The lifecycle ends here: such a task no longer changes. */
export const FINISHED_STATUSES = [
  'completed',
  'dismissed',
  'cancelled',
] as const satisfies readonly TaskStatus[];
export const STATUSES = [...OPEN_STATUSES, ...FINISHED_STATUSES] as const;

export const PAGE_SIZE = 25;

export function isOpen(status: TaskStatus): boolean {
  return (OPEN_STATUSES as readonly TaskStatus[]).includes(status);
}
