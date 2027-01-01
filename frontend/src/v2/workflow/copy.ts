/**
 * The workflow pages' own words (English source; shown through ``t``), in one
 * place so the tests can hold them to the project's rules: no causal claim, no
 * claim of impact, synthetic outcomes always marked as such, and a link between
 * a task and an outcome described as what it is: an order in time.
 */
import { releaseOpen } from '../../app/releases';
import { V2_PUBLIC } from '../flag';
import { COPY } from '../profile';
import type { CallResult, CustomerSaid, TaskStatus } from './api';

/** The banner every page showing a synthetic outcome carries, word for word. */
export const SYNTHETIC_FACTS_BANNER =
  'Synthetic demo outcomes — illustrative only, not real customer results.';

/** What the workspace is: the local preview's file, or the public session's (``profile``). */
export const LOCAL_WORKSPACE = COPY.workspace;

export const SIMULATED_DATE = COPY.simulatedDate;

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
  recover: COPY.expiredRecover,
  kept: COPY.expiredKept,
  carried: COPY.expiredCarried,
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

export const MANUAL_FACTS = COPY.manualFacts;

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

/** How far the date moves at once: the API's ``MAX_CLOCK_ADVANCE_DAYS``, which a pytest keeps equal. */
export const MAX_SKIP_DAYS = 120;

/** How a call went, and what the customer said about staying: neither is an outcome. */
export const RESULT: Record<CallResult, string> = {
  talked: 'We talked',
  call_back: 'Asked to call back',
  no_answer: 'No answer',
};
export const SAID: Record<CustomerSaid, string> = {
  plans_to_stay: 'Plans to stay',
  not_sure: 'Not sure yet',
  plans_to_leave: 'Plans to leave',
};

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
  said_required: 'Choose what they said about staying.',
  said_not_allowed: 'A value is not valid. Each reason is listed below.',
  next_call_required: 'Choose a day, today or later.',
  next_call_in_past: 'Choose a day, today or later.',
  next_call_too_far: 'Choose a day within a year.',
  next_call_not_allowed: 'A value is not valid. Each reason is listed below.',
  talk_required: 'A next call is planned only after a talk.',
  account_left: 'The account has left, so no next call is planned.',
  duplicate_open_task: 'This account already has an open task from this playbook.',
  request_id_reused:
    'This was already sent once with other content, so nothing was saved now. Reload the page and look before you save again.',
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
  clock_limit: releaseOpen(1)
    ? 'The date cannot move past the end of the demo.'
    : 'The simulated date cannot move past the end of the demo timeline.',
  clock_changed:
    'This demo is on an earlier day now, so the date was not moved. Look at the day and skip ahead again.',
  enrollment_not_started: 'Enrollment has not started yet.',
  enrollment_closed: 'Enrollment has ended.',
  version_superseded: 'Only the newest version of an experiment enrolls accounts.',
  version_read_only: 'Only the newest version of an experiment can be completed.',
  not_enrolled: 'This account is not in this experiment version.',
  window_not_ended: 'The account’s outcome window has not ended yet.',
  outcome_known: 'The outcome of this account is already known.',
  outcome_changed:
    'This outcome was corrected in the meantime, so nothing was saved. Look at what it says now, then correct it if it is still wrong.',
  nothing_to_correct: 'The outcome already says this, with this MRR.',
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
  // The local preview's own file: the public demo's workspaces answer with codes of their
  // own (``public/copy``), and a public build holds neither of these.
  ...(V2_PUBLIC
    ? {}
    : {
        workflow_storage_unavailable: 'The local workflow file cannot be used. See the API’s log.',
        workflow_storage_busy: 'The local workflow file is busy. Try again in a moment.',
        other_accounts:
          'This workspace was made with other demo accounts, so its tasks and outcomes do not belong to the accounts shown now. Nothing in it was changed. To start one for these accounts, reset it with the command below: a copy of this one is kept first.',
      }),
  rate_limited: 'Too many requests in a short time. Wait a moment and try again.',
  // A read is refused so as well, and then no change was: V2.5 says what it is.
  ...(releaseOpen(1)
    ? { too_many_in_flight: 'Too many requests in a short time. Wait a moment and try again.' }
    : {}),
};

/**
 * What is refused because the task has moved on, in another tab say: the sentence above is all
 * there is to say, and the API's own reason, in English, says it once more. Not shown in V2.5.
 */
export const SAYS_ALL: ReadonlySet<string> = new Set(
  releaseOpen(1)
    ? [
        'approval_required',
        'terminal_status',
        'transition_not_allowed',
        'no_op_transition',
        'no_op_assignment',
        'unknown_account',
      ]
    : [],
);

export const REFUSED = 'The change was refused.';
export const UNREACHABLE = COPY.unreachableWorkflow;
/** Of a change, not a read: it may have been made. Said in V2.5. */
export const MAYBE_SAVED = releaseOpen(1)
  ? 'No answer came back, so this may already be saved. Look whether it is on the page before you send it again.'
  : UNREACHABLE;
