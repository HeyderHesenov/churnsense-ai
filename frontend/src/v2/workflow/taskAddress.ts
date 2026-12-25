/**
 * Where a task is read and worked on: its own page once release 1 of V2.5 is open, the card
 * above the task list before that.
 */
import { releaseOpen } from '../../app/releases';

export function taskAddress(taskId: string): string {
  const id = encodeURIComponent(taskId);
  return releaseOpen(1) ? `/v2/actions/task?id=${id}` : `/v2/actions?task=${id}`;
}
