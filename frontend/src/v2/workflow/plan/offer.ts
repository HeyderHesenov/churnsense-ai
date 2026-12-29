/**
 * What can be planned for an account (V2.5, release 1), and which of its open tasks comes
 * next. The API decides which playbooks apply; the page only puts the first of them first.
 */
import { ApiError } from '../../../api/client';
import { PUBLIC_PARTS } from '../../public/parts';
import {
  useTasks,
  useWorkflowStatus,
  type AccountPlaybooks,
  type PlaybookId,
  type Task,
  type WorkflowStatus,
} from '../api';
import { isGone } from '../parts';

/** A task in one of these still waits for somebody. */
const OPEN: readonly Task['status'][] = ['proposed', 'approved', 'in_progress'];
/** The most the API gives in one answer. */
const MOST = 100;

/** The order the design plans in: what is owed, then the renewal, then the use. */
const FIRST: readonly PlaybookId[] = [
  'payment_resolution',
  'renewal_readiness',
  'customer_reengagement',
  'product_usage_investigation',
  'adoption_coverage_improvement',
];

export function inOrder(
  applicable: AccountPlaybooks['applicable'],
): AccountPlaybooks['applicable'] {
  const place = (id: PlaybookId) => FIRST.indexOf(id);
  return [...applicable].sort(
    (a, b) => place(a.playbook.playbook_id) - place(b.playbook.playbook_id),
  );
}

/** The day a task waits for: its next call's, else its due date; one without a day comes last. */
const dayOf = (task: Task) => task.next_call_on ?? task.due_date ?? '9999-12-31';

/** The open task of ``tasks`` whose day is nearest. */
export function nearest<T extends Task>(tasks: readonly T[]): T | null {
  return tasks
    .filter(({ status }) => OPEN.includes(status))
    .reduce<T | null>((best, task) => (best && dayOf(best) <= dayOf(task) ? best : task), null);
}

/** The ID of the account's open task, also of one that is not among its newest. */
export function openTaskId({ tasks, applicable }: AccountPlaybooks): string | null {
  return (
    nearest(tasks)?.task_id ??
    applicable.find((option) => option.open_task_id)?.open_task_id ??
    null
  );
}

export interface Workspace {
  /** The demo's tasks are not part of this build's API: no word of them on the page. */
  absent: boolean;
  /** The workspace, once it can be read. */
  status: WorkflowStatus | null;
  /** Why it cannot be read, but for ``absent``. */
  error: Error | null;
  /** ``error`` is no refusal the demo has its own words for (WorkspaceNotices), but a failure. */
  failed: boolean;
  retry: () => void;
}

/** The workspace beside a page that is read without it. */
export function useWorkspace(): Workspace {
  const status = useWorkflowStatus();
  const absent = status.error instanceof ApiError && status.error.status === 404;
  // Kept while it is known: a lost network never takes the form somebody is filling in.
  const known = isGone(status.error) || absent ? null : (status.data ?? null);
  const error = absent || known ? null : status.error;
  return {
    absent,
    status: known,
    error,
    failed: error !== null && !PUBLIC_PARTS?.publicRefusalOf(error),
    retry: () => void status.refetch(),
  };
}

export interface Planning extends Workspace {
  /** The open task of each account that has one, the nearest of several; null until known. */
  tasks: ReadonlyMap<string, Task> | null;
}

/** The workspace and its open tasks for a list of accounts: one request, not one for each row. */
export function usePlanning(): Planning {
  const workspace = useWorkspace();
  const read = workspace.status !== null;
  const tasks = useTasks({ status: [...OPEN], sort: 'call_day_asc', page_size: MOST }, read);
  const next = new Map<string, Task>();
  for (const { account_id: id } of tasks.data?.rows ?? []) {
    if (next.has(id)) continue;
    const first = nearest(tasks.data?.rows.filter((task) => task.account_id === id) ?? []);
    if (first) next.set(id, first);
  }
  return {
    ...workspace,
    retry: () => {
      workspace.retry();
      if (read) void tasks.refetch();
    },
    tasks: tasks.data && read ? next : null,
    failed: workspace.failed || (tasks.isError && !tasks.data && read),
  };
}
