/**
 * The workflow pages' own words (English source; shown through ``t``), in one
 * place so the tests can hold them to the project's rules: no causal claim, no
 * claim of impact, synthetic outcomes always marked as such, and a link between
 * a task and an outcome described as what it is: an order in time.
 */
import type { TaskStatus } from './api';

/** The banner every page showing a synthetic outcome carries, word for word. */
export const SYNTHETIC_FACTS_BANNER =
  'Synthetic demo outcomes — illustrative only, not real customer results.';

export const LOCAL_WORKSPACE = {
  title: 'Local workflow preview.',
  body: 'Tasks, outcomes and experiments are kept in a SQLite file on this machine. One fictional reviewer acts, with no sign-in and no organization; the assignees are fictional too. Nothing is sent to a customer, and nothing runs by itself.',
};

export const SIMULATED_DATE = {
  title: 'A simulated date.',
  body: 'The demo accounts live on a synthetic timeline, so the workflow keeps its own date in its local file. It starts on October 31, 2026, the date of the newest account snapshot, and moves only forward, only when you move it: never with real time, a reload or a restart.',
};

/** Evidence from the M2 snapshot, judged on the simulated date by the API's own limit. */
export const STALE_EVIDENCE = {
  title: 'Stale evidence.',
  body: 'This evidence is more than {0} {0|day|days} old on the simulated date. It stays readable, but no new task is proposed and no account is enrolled on it.',
};

/**
 * The whole workspace's evidence is stale: the date never moves back, so only the
 * confirmed reset (docs/V2_PREVIEW_RUNTIME.md) brings fresh evidence again.
 */
export const EXPIRED_WORKSPACE = {
  title: 'This workspace’s evidence has expired.',
  body: 'The synthetic snapshot of {0} is {1} {1|day|days} old on the simulated date, past the {2}-day limit, so nothing new can be proposed or enrolled here. Everything already recorded stays readable.',
  recover:
    'The date only moves forward and the synthetic snapshot never changes, so recalculating gives the same date: only a reset makes the evidence fresh again. Run {0} and confirm the file path it prints. It first keeps a whole copy of this workspace beside the local file, then erases every record from the file and starts the demo scenario again on {1}.',
  kept: 'The copy keeps every task with its audit history, every outcome, experiment version and assignment. {0} keeps a copy without resetting; {1} puts a kept copy back, with its own dates.',
  carried:
    'This workspace was carried over from an earlier preview version, whose date followed the machine’s clock: its date was kept as it stood, never moved back.',
};

export const MANUAL_ONLY = {
  title: 'Manual, and approved first.',
  body: 'A playbook is guidance for a person. Nothing is sent to a customer, no discount or campaign is applied, and no work starts before a person approves the task.',
};

export const TEMPORAL_LINK = {
  title: 'An order in time, not an effect.',
  body: 'A link records that a completed task came before an observed outcome of the same account. It does not show that the task changed the outcome, and it is not revenue saved or churn avoided.',
};

export const DESCRIPTIVE_ONLY = {
  title: 'Descriptive only.',
  body: 'Accounts are compared by the arm they were assigned to, every one of them (intention to treat). No statistical test is run, no arm is called better, and the comparison does not establish that the treatment changed retention.',
};

export const MANUAL_FACTS = {
  title: 'Recorded as a manual import.',
  body: 'An outcome you enter is stored with “Manual import” as its source and the local reviewer as its recorder. Enter only demo facts: this preview has no sign-in.',
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  proposed: 'Proposed',
  approved: 'Approved',
  in_progress: 'In progress',
  completed: 'Completed',
  dismissed: 'Dismissed',
  cancelled: 'Cancelled',
};

/** The button that moves a task to each status. */
export const MOVE_LABEL: Record<Exclude<TaskStatus, 'proposed'>, string> = {
  approved: 'Approve',
  in_progress: 'Start work',
  completed: 'Mark completed',
  dismissed: 'Dismiss',
  cancelled: 'Cancel task',
};

export const FACT_STATUS_LABEL = {
  retained: 'Retained',
  churned: 'Churned',
  unknown: 'Unknown',
} as const;

export const SOURCE_LABEL = {
  manual_import: 'Manual import',
  synthetic_demo: 'Synthetic demo',
  billing_system: 'Billing system',
  crm: 'CRM',
} as const;

export const ARM_LABEL = { control: 'Control', treatment: 'Treatment' } as const;

/**
 * Below this many matured accounts an arm is listed under the ``small_arm`` limitation:
 * the API's ``experiment_analysis.SMALL_ARM_MATURED``, which a pytest keeps equal.
 */
export const SMALL_ARM_MATURED = 30;

/**
 * Why the API refused, in the page's own words, by its stable ``error`` code. A
 * code not listed here is told as a general refusal; the reasons a 422 lists
 * are shown beside it as the API wrote them.
 */
export const REFUSAL: Readonly<Record<string, string>> = {
  approval_required: 'A person must approve the task before work starts.',
  terminal_status: 'The task is closed; a closed task never changes again.',
  transition_not_allowed: 'The task cannot move to that status from where it is.',
  reason_required: 'Dismissing or cancelling a task needs a reason.',
  no_op_transition: 'The task already has that status.',
  no_op_assignment: 'The task already has that assignee.',
  playbook_not_applicable: 'This playbook does not apply to the account’s current signals.',
  account_not_assessed: 'The rules do not assess this account, so no playbook applies.',
  unknown_assignee: 'Choose one of the fictional demo assignees.',
  due_date_in_past: 'The due date is before the workflow’s date.',
  due_date_too_far: 'The due date is more than a year after the workflow’s date.',
  duplicate_open_task: 'This account already has an open task from this playbook.',
  playbook_version_gone: 'The task’s playbook version is no longer served.',
  not_found: 'It no longer exists, or never did.',
  unknown_account: 'There is no demo account with that ID.',
  outcomes_refused: 'No outcome was recorded. Each reason is listed below.',
  invalid_record: 'The record breaks its contract. Each reason is listed below.',
  invalid_input: 'A value is not valid. Each reason is listed below.',
  validation_error: 'A value is not valid. Each reason is listed below.',
  conflict: 'It conflicts with a record that already exists.',
  enrollment_start_in_past: 'Enrollment must start on or after the workflow’s date.',
  not_eligible: 'No account was enrolled: some are not eligible. Each reason is listed below.',
  already_enrolled: 'No account was enrolled: some are already in this experiment version.',
  enrolled_elsewhere:
    'No account was enrolled: some already have an experiment assignment whose outcome window overlaps this one.',
  stale_assessment:
    'The evidence is more than 30 days old on the simulated date, so nothing new is based on it.',
  as_of_after_today: 'The measurement date is after the workflow’s simulated date.',
  clock_limit: 'The simulated date cannot move past the end of the demo timeline.',
  enrollment_not_started: 'Enrollment has not started yet.',
  enrollment_closed: 'Enrollment has ended.',
  version_superseded: 'Only the newest version of an experiment enrolls accounts.',
  as_of_before_assignment: 'The analysis date is before the assignments.',
  outcome_not_observed: 'Only a retained or churned outcome can be linked.',
  task_after_window: 'The task was completed after the outcome window ended.',
  task_not_completed: 'Only a completed task can be linked.',
  account_mismatch: 'The task and the outcome are of different accounts.',
  already_linked: 'This task and outcome are already linked.',
  window_mismatch:
    'The outcome’s window is not the assignment’s outcome window. The reason below gives the right dates.',
  currency_mismatch:
    'The outcome’s currency is not the currency of the account’s baseline when it was enrolled.',
  baseline_mismatch:
    'The outcome’s starting MRR is not the account’s baseline MRR from when it was enrolled.',
  unknown_playbook:
    'That playbook is not in the catalog. Reload the page to see the playbooks that apply now.',
  unknown_status: 'That is not one of the task statuses. Reload the page and choose again.',
  contradicts_snapshot:
    'No outcome was recorded: one contradicts the demo account’s own snapshots (its currency, or its MRR on the window’s first day). Each reason is listed below.',
  experiment_exists:
    'An experiment of that name exists. Revise it as a new version, or give this one another name.',
  version_conflict:
    'A newer version was declared meanwhile. Read the newest version, then revise that one.',
  unchanged_design: 'The design is the same as the newest version’s, so no version was added.',
  workflow_storage_unavailable: 'The local workflow file cannot be used. See the API’s log.',
  workflow_storage_busy: 'The local workflow file is busy. Try again in a moment.',
  rate_limited: 'Too many requests in a short time. Wait a moment and try again.',
};

export const REFUSED = 'The change was refused.';
export const UNREACHABLE =
  'The workflow could not be reached. The local server may be unreachable, or its workflow switch may be off.';
