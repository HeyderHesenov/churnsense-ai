# V2 Retention Action Center foundation (M3)

The third piece of ChurnSense V2. The V2 workflow is
**Data → Understand risk → Prioritize → Act → Measure**:

| Step | Milestone | State |
|---|---|---|
| Data | M1 Data Hub preview (`docs/V2_DATA_HUB_PREVIEW.md`) | Served locally, stateless |
| Understand risk, Prioritize | M2 Customer Intelligence and Retention Workbench (`docs/V2_RETENTION_WORKBENCH.md`) | Served locally, synthetic, stateless |
| Act | **M3 Retention Action Center: this document** | **Operational locally**: served behind the workflow switch, stored in a local SQLite file, one fictional reviewer |
| Measure | M4 Retention Impact and Experiments (`docs/V2_RETENTION_IMPACT_EXPERIMENTS.md`) | Operational locally, the same way |

M3 is the Act step. It finds a playbook for an M2 risk indicator, proposes a
retention task, assigns it, requires a person's approval before work starts,
moves it through its lifecycle, and keeps the evidence for why it was proposed.

**M3 is operational locally, as a portfolio demo.** With the local workflow
preview switched on (`CHURNSENSE_V2_WORKFLOW_PREVIEW=1`, beside the V2 preview's
own switch, in a `local` deployment only), the API serves the task routes below,
stores tasks and their audit events in a local SQLite file, and the V2 front end
has an Actions page and a task card on each account. It is **not** a production
service: there is no sign-in, no organization and no tenant isolation; one fixed,
fictional local reviewer acts, and the assignees are fictional demo people.
Nothing is sent to a customer, and no playbook runs by itself.

M3 has two layers:

- **the contracts** - a fixed, versioned playbook catalog; typed, validated
  request and response models; pure functions that check playbook applicability
  and lifecycle moves - which decide every rule;
- **the local workflow service** (`docs/V2_PREVIEW_RUNTIME.md`, "The local
  workflow") which carries them out on stored state and derives everything a
  request may not carry.

The code is in `src/churnsense/workspace/`, apart from V1 and from M1 and M2:

| Module | What it does |
|---|---|
| `action_playbooks.py` | The playbook catalog, its indexes and applicability (`applicable`, `require_applicable`) |
| `action_lifecycle.py` | Task statuses, the transition table and the checks for transitions, assignment and due dates |
| `action_schemas.py` | The API's typed requests and responses, and `check_proposal` |
| `workflow.py` | The local service: proposals, assignment, moves and audit events on stored state (M3), and M4's outcomes and experiments |
| `workflow_store.py` | The local SQLite file: schema versions, foreign keys, append-only triggers, transactions |
| `workflow_api.py` | The routes under `/api/v2/workflow`, behind both switches and `deployment.mode: local` |
| `workflow_schemas.py` | The local preview's own response models (status, counts, the account's playbooks) |

Tests are in `tests/test_workspace_action_center.py` (the contracts),
`tests/test_workspace_workflow.py` (the service), `tests/test_workspace_workflow_store.py`
(the file) and `tests/test_workspace_workflow_api.py` (the routes and their gate).

## Playbooks

The catalog is `action_playbooks.CATALOG`, version `action_playbooks.v1`. It is
built into the code. Nothing in it comes from a model, a language model, an
external service or generated text. Each playbook is a frozen record, its
ordered steps are a tuple, and the indexes `BY_ID` and `BY_TRIGGER` are
read-only mappings.

### Mapping to M2 indicators

The triggers are the exact indicator codes of the M2 rule engine
(`risk.RULE_ORDER`, rules version `workbench_rules.v1`). The M2 engine is the
source of truth. Each code triggers exactly one playbook, and no playbook has
any other trigger. The module refuses to import if that stops being true.

| M2 indicator code | Playbook (`playbook_id`, version 1) |
|---|---|
| `payment_past_due` | Payment resolution (`payment_resolution`) |
| `renewal_due` | Renewal readiness (`renewal_readiness`) |
| `inactivity` | Customer re-engagement (`customer_reengagement`) |
| `sessions_decline` | Product usage investigation (`product_usage_investigation`) |
| `key_actions_decline` | Product usage investigation (`product_usage_investigation`) |
| `low_active_user_coverage` | Adoption coverage improvement (`adoption_coverage_improvement`) |

The two usage-decline indicators are closely related, so they share one
playbook. An account with both gets one match that holds both indicators.

### Playbook fields

Every playbook has:

- a stable `playbook_id`;
- an explicit `version`;
- a `title` and a `description`;
- its trigger codes;
- ordered steps, each with a title and a detail;
- `execution: "manual_only"`;
- `requires_human_approval: true`.

A playbook that is not manual, does not require approval, has no steps, or has
no triggers or repeated triggers cannot be constructed.

Steps, in order:

- **Payment resolution:**
  1. Review the billing status through the company's authorized billing process.
  2. Investigate the reported payment issue.
  3. Recommend a human follow-up.
  4. Record the findings and next steps.
- **Renewal readiness:**
  1. Review the renewal date and account context.
  2. Review usage and account history.
  3. Prepare a human-led renewal discussion.
  4. Record risks, questions and agreed next steps.
- **Customer re-engagement:**
  1. Review the activity history.
  2. Investigate possible reasons for reduced activity.
  3. Recommend a human-led check-in.
  4. Record findings and follow-up actions.
- **Product usage investigation:**
  1. Review the usage change in its historical context.
  2. Investigate workflow or adoption barriers.
  3. Recommend product guidance or enablement.
  4. Record findings and follow-up actions.
- **Adoption coverage improvement:**
  1. Review the active-user coverage signal.
  2. Identify adoption gaps.
  3. Recommend onboarding or enablement.
  4. Record findings and follow-up actions.

No step makes an offer or a discount. No step contacts a customer
automatically.

### Applicability

`applicable(assessment)` reads the indicators that an M2 assessment already
holds, and nothing else. It does not re-read a threshold, recalculate a level
or infer a new indicator. When an assessment has several playbooks, they are
listed in the assessment's own order: attention before watch, then by rule
order. The playbook for the lead signal comes first.

These get no playbook:

- an account that is **not assessed** (trialing, paused or canceled);
- an assessed account with **no signals**;
- an indicator code the catalog does not know.

An assessment made by rules other than `workbench_rules.v1` is refused. The
catalog's triggers are written for that rules version.

`require_applicable(assessment, playbook_id)` returns the match, or raises
`ActionRefused` with one of these codes:

- `unknown_playbook`;
- `account_not_assessed`;
- `playbook_not_applicable`.

**A playbook is guidance for a human-led review.** It is not evidence that any
action will keep an account or recover revenue. It does not predict the effect
of an intervention.

## The retention task contract

These are the shapes the local service returns. They are in
`action_schemas.py`. Every model is frozen and refuses unknown fields. Every
list is bounded, and every timestamp must carry a time zone. A refusal never
quotes the value it refused.

### `RetentionTask`

| Field | Meaning |
|---|---|
| `task_id` | UUID, issued by the server |
| `account_id` | The M2 account identifier (`account_external_id`): 1–128 characters, trimmed, no control characters |
| `playbook` | `playbook_id`, `version` and `title` of the playbook version the task follows |
| `evidence` | Why the task exists (see below) |
| `status` | One of the six lifecycle statuses |
| `assignee_id` | A member UUID, or null |
| `due_date` | A calendar date, or null. Set when the task is proposed, and never changed |
| `next_call_on` | The day of the next call, set by the last try; only while the task is in progress, else null |
| `follows` | The task whose talk this one is the next call of, set by the server; else null |
| `created` | `{by, at}`: the creator and the time, set by the server |
| `updated_at` | The time of the latest change |
| `approved` | `{by, at}` once a person approved the task |
| `started` | `{by, at}` once work started |
| `completed` | `{by, at, note, said}` for a completed task. `said` is what the customer said about staying, when a talk completed it; null when it was completed without a result. It is not an outcome |
| `closed` | `{by, at, reason}` for a dismissed or cancelled task |

The contract checks that a task agrees with its status:

- Every record its path required is present, and no other.
- An approved, in-progress or completed task has `approved`.
- An in-progress or completed task has `started`.
- A dismissed task was never approved.
- A cancelled task may carry the approval and start it reached, but never a
  start without an approval.
- `created`, `approved`, `started`, and `completed` or `closed` are in time
  order. `updated_at` is no earlier than the last of them.

### Evidence traceability

`TaskEvidence` records why the task was proposed. It holds:

- `assessment_as_of_date`, the snapshot the assessment read;
- `method` (`rules`) and `method_version`;
- the account's M2 `account_level` on that date;
- `trigger_codes`;
- the triggering `indicators`.

The indicators are in M2's own response shape (`workbench_schemas.Indicator`).
Each one keeps its explanation, its rule text, its observed value, and the
canonical fields and snapshot dates it read. A later reader can see which
account the task concerns and which assessment snapshot it relates to. They can
also see the exact values that made the playbook apply, after the account's
data has moved on.

The contract checks that the evidence is consistent:

- The codes match the indicators one to one, in order.
- Every indicator is from the assessed snapshot.
- An attention indicator implies the attention level.
- A task's evidence names only indicators its playbook version covers.

### Audit events

`TaskAuditEvent` is one recorded change to a task. Its fields are:

- `event_id`;
- `task_id`;
- `sequence`, starting at 1;
- `action`;
- `actor_id`;
- `occurred_at`;
- `from_status`, `to_status`, `assignee_id` and `reason`, as the action needs;
- `previous_assignee_id`, only on `task_assigned` and `task_unassigned`: who
  the task was assigned to before, never the same as `assignee_id`. The
  history reads "reassigned from X to Y" rather than only the new name.

`action` is one of:

- `task_proposed`: always event 1, from null to `proposed`. It may name an
  initial assignee.
- `task_assigned` / `task_unassigned`: names the assignee or none. No status
  change.
- `status_changed`: both statuses. The move must pass the lifecycle check,
  including its reason rule.
- `contact_tried`: how a call went. `result` is `talked`, `call_back` or
  `no_answer`; `said` (`plans_to_stay`, `not_sure`, `plans_to_leave`) comes with
  `talked` only, `next_call_on` with the other two only, and `reason` holds the
  optional note. The day of the try is `occurred_at`. It carries no status: a
  status that changes with it is an event of its own beside it.

The server writes the events. No request creates one.

## Lifecycle and approval

`action_lifecycle.py` defines the six statuses and the transition table
(`TRANSITIONS`):

| Current status | Allowed next statuses |
|---|---|
| `proposed` | `approved`, `dismissed`, `cancelled` |
| `approved` | `in_progress`, `cancelled` |
| `in_progress` | `completed`, `cancelled` |
| `completed` | none (terminal) |
| `dismissed` | none (terminal) |
| `cancelled` | none (terminal) |

`validate_transition(current, target, reason)` is pure and deterministic. It
returns when the move is allowed. Otherwise it raises `ActionRefused` with one
of these codes:

| Code | When |
|---|---|
| `unknown_status` | Either status is not one of the six |
| `no_op_transition` | The task already has the target status |
| `terminal_status` | The task is completed, dismissed or cancelled, so it is never reopened |
| `approval_required` | A proposed task is moved to `in_progress` or `completed`: a person must approve it first |
| `transition_not_allowed` | Any other move outside the table |
| `reason_required` | A move to `dismissed` or `cancelled` without a non-blank reason |

Two other checks are also pure:

- `validate_assignment(status, current, new)` refuses a change on a terminal
  task (`terminal_status`) and a change that changes nothing
  (`no_op_assignment`).
- `validate_due_date(due, today)` refuses a date before `today`
  (`due_date_in_past`) or more than 366 days after it (`due_date_too_far`).
  `today` is passed in, so nothing reads a clock.

### How a call went

One request (`RecordCallRequest`: `result`, `said`, `next_call_on`, `note`)
records a try and does what follows from it, in one transaction:

| Result | Needs | The task |
|---|---|---|
| `no_answer`, `call_back` | `next_call_on` | stays `in_progress` and waits for that day |
| `talked` | `said` | is completed; the note and `said` are kept in `completed` |

An `approved` task becomes `in_progress` by the same request. `validate_call`
and `validate_call_status` are pure, as the checks above are, and refuse with:

| Code | When |
|---|---|
| `next_call_required` | No day after `no_answer` or `call_back` |
| `next_call_in_past` / `next_call_too_far` | The day is before `today`, or more than 366 days after it |
| `next_call_not_allowed` | A day after `talked` |
| `said_required` / `said_not_allowed` | `talked` without `said`, or another result with it |
| `approval_required` / `terminal_status` | The task is `proposed`, or closed |

A day after the renewal is accepted: the page says so before it is saved. The
due date never changes. Moving a task to `completed` without a result stays
allowed; such a task, and every task from before this rule, shows no result,
and none is read out of its note.

### The next call after a talk

A talk completes its task, so its next call is a task of its own.
`PlanNextCallRequest` (`due_date`, `assignee_id`) makes it in one transaction: a task
that `follows` the talk, `approved` by the person who chose the day, with the talk's
playbook and its evidence as recorded, under the date it was assessed. It starts from
what the customer said, so the age of that evidence does not stop it; every other new
task still needs fresh evidence. It is refused with:

| Code | When |
|---|---|
| `talk_required` | The task was not completed by a talk |
| `account_left` | The account's latest snapshot says `canceled` |
| `duplicate_open_task` (409) | The account has an open task from the same playbook, as when the next call is already planned |
| `next_call_in_past` / `next_call_too_far` | As for the day of a try |

A call is **agreed** when the customer or a talk gave its day: the last try is
`call_back`, or no try has been made on a task that follows a talk. After `no_answer`
nobody agreed to the day. A call is **overdue** when the task is open and its day
(`next_call_on`, else `due_date`) is before the workspace's date. Both are derived by
the server from the records, over all tasks, and never stored.

### A save sent again

An answer can be lost after the service has written what was asked. So `RecordCallRequest`
and `PlanNextCallRequest` take an optional `request_id`, the client's own ID for one save.
It becomes the `event_id` of the event the save writes (`contact_tried`, or the new task's
`task_proposed`), so no column is added and the table's primary key admits it once.

- The same ID with the same content writes nothing, and the answer is the task as it is
  now - for a next call, the task made the first time. This holds also when the task has
  since been closed or the day has passed.
- The same ID with other content, on another task or talk, or already the ID of any other
  event, is refused: 409 `request_id_reused`.
- A request without an ID is written each time, as before.

`ActionRefused` is a `SchemaValidationError`. The service's existing handler
already answers that as a 422 `invalid_input` in the standard `ErrorResponse`
shape, with the reason in `problems`. The `code` attribute names the rule. No
new error framework is added.

The lifecycle is deliberately small. It has no custom statuses, no
configurable state machine and no workflow engine.

## The local API

These routes are served only with **both** V2 switches on
(`CHURNSENSE_V2_DATA_HUB_PREVIEW=1` and `CHURNSENSE_V2_WORKFLOW_PREVIEW=1`) in a
deployment whose `deployment.mode` is `local`. Otherwise they are not in the
OpenAPI schema and every one answers 404; a public demo never installs them,
whatever its environment says. They sit behind the service's own layers
(loopback, hosts, same-origin writes, the 64 KB JSON limit, rate limits).

| Operation | Request | Response |
|---|---|---|
| Workflow status (principal, assignees, simulated date) | `GET /api/v2/workflow/status` | `WorkflowStatus` |
| List playbooks | `GET /api/v2/workflow/playbooks` | `PlaybookCatalog` |
| An account's applicable playbooks and tasks | `GET /api/v2/workflow/accounts/{account_id}/playbooks` | `AccountPlaybooks` |
| Propose a task | `POST /api/v2/workflow/tasks` with `CreateTaskRequest` | `TaskDetail` (201) |
| List tasks | `GET /api/v2/workflow/tasks` with `TaskListQuery` | `TaskPage` |
| Task counts by status | `GET /api/v2/workflow/tasks/counts` | `TaskStatusCounts` |
| Events of every task in a period | `GET /api/v2/workflow/events` with `EventQuery` | `PeriodEventPage` |
| Task detail | `GET /api/v2/workflow/tasks/{task_id}` | `TaskDetail` |
| Task audit trail | `GET /api/v2/workflow/tasks/{task_id}/events` | `TaskEventPage` |
| Assign or unassign | `POST /api/v2/workflow/tasks/{task_id}/assignee` with `AssignTaskRequest` | `TaskDetail` |
| Approve, start, complete, dismiss, cancel | `POST /api/v2/workflow/tasks/{task_id}/transitions` with `TransitionTaskRequest` | `TaskDetail` |
| Write down how a call went | `POST /api/v2/workflow/tasks/{task_id}/calls` with `RecordCallRequest` | `TaskDetail` |
| Plan the next call after a talk | `POST /api/v2/workflow/tasks/{task_id}/next-call` with `PlanNextCallRequest` | `TaskDetail` of the new task (201) |

A refusal is the service's `ErrorResponse`: `error` is the rule's stable code
(`approval_required`, `terminal_status`, `duplicate_open_task`,
`playbook_not_applicable`, `unknown_playbook`, `unknown_status`, ...),
`problems` lists the reasons. Every code the workflow can send has its own
sentence on the page in English, Azerbaijani and Russian; a test scans the
service's sources for codes and fails on one without words. A second open
task from the same playbook for the same account is refused with 409 (a partial
unique index enforces it even under concurrent requests). Every change and its
audit event are written in one transaction: a failed audit write leaves no task
and no event.

A task is proposed only on fresh evidence. The M2 assessment is dated 31 October
2026; once it is more than 30 days old on the simulated date
(`MAX_EVIDENCE_AGE_DAYS`), a proposal is refused with `422 stale_assessment`.
`AccountPlaybooks.evidence` gives its date, its age in days, the limit and
whether it is stale, and the account's task card shows them. Its `tasks` are the
newest ones with `tasks_total` beside them, so the card says "newest N of M",
and an open task is found by its own query, never only among the newest; the applicable
playbooks stay readable, and existing tasks keep moving through their lifecycle.
The task card on Actions shows the same date and age, marked stale past the
limit. After a move, the page announces the new status in a `role="status"`
message and moves keyboard focus to it (the button pressed may no longer
exist); a background refresh never takes focus.

### Requests

- **`CreateTaskRequest`** takes `account_id`, `playbook_id`, an optional
  `due_date` and an optional `assignee_id`. Nothing else is accepted.
  - The `due_date` must be `YYYY-MM-DD`. A timestamp or a number is refused.
  - A task always starts `proposed`, so the request has no status.
- **`AssignTaskRequest`** requires `assignee_id`. `null` unassigns, so an empty
  body is refused rather than read as an unassignment.
- **`TransitionTaskRequest`** takes `to_status` and an optional `reason`.
  - `to_status` is one of `approved`, `in_progress`, `completed`, `dismissed`
    or `cancelled`. Nothing moves a task back to `proposed`.
  - `reason` is required to dismiss or cancel. Otherwise it is an optional note
    for the audit trail.
  - `reason` is trimmed and at most 500 characters. Line breaks are allowed;
    other control characters are not.
  - The request has no actor field.
- **`TaskListQuery`** filters by `status`, `account_id`, `assignee_id` and
  `playbook_id`.
  - `agreed`, `overdue` and `to_continue` (true or false) keep the calls the server
    says are so. To continue are the overdue ones, and the next calls due by the end of
    this working week.
  - `sort` is `due_date_asc`, `call_day_asc` (`next_call_on`, else `due_date`) or
    `created_desc`.
  - Pages work like the M2 list: `page` from 1, `page_size` from 1 to 100,
    default 25.

### Responses

- **`TaskDetail`** holds the task and the full playbook version it follows.
  It also holds `next_statuses`, the lifecycle's allowed moves from the
  current status, and `tries`: how many calls were recorded, and the day and
  result of the last. `last_contact` is what happened last time, also in the talk the
  task follows, and `followed_by` is the next call planned after this talk. They are
  computed by the server, not by a browser.
- **`TaskPage`** holds the total, the page, the pages, the sort, the applied
  filters and at most `page_size` rows, each a task with `agreed` and `last_contact`.
- **`TaskEventPage`** holds one task's audit events in increasing sequence.
- **`PeriodEventPage`** holds the events of every task between two days, both
  included, newest first, each with its account and who had the task at that moment.
  Without the two days it is the 7 days that end on the workspace's date.
  `calls_only` lists only the events that record how a call went. `calls` counts them
  over the whole period, whatever the page: every try by its result, what customers said
  about staying, and the different accounts talked to. Only a recorded `result` counts;
  nothing is read from a note, and what a customer said is not an outcome.
- **`TaskStatusCounts`** holds how many tasks are in each status now, how many calls are
  agreed (and of them overdue), and how many open tasks are overdue.

### Checking a proposal

`check_proposal(request, assessment, today)` shows the check the future
service must make before it stores anything:

1. The assessment must be the requested account's.
2. The playbook must apply to that assessment.
3. The due date must be in range.

It returns a `TaskProposal` with the playbook reference and the evidence, taken
from the server's assessment. It creates, stores and changes nothing.

## Trust boundaries: tenant and actor

A production workspace would be multi-tenant and authenticated; the local
preview is neither (one fixed reviewer, no organization). The contracts are
built so a client cannot claim an identity or evidence, and the local service
already keeps the actor and evidence rules: the actor is always the local
principal, evidence is copied from the server's own M2 assessment, and every
status and timestamp is the server's.

- **`organization_id` is never accepted from a client.** The service takes the
  organization from the authenticated session. The service must also verify
  that the account, the task and the assignee belong to that organization
  before it reads or changes anything. An assignee must be an authorized
  member of the same organization.
- **The actor is never accepted from a client.** No request has `actor_id`,
  `created_by`, `approved_by` or `completed_by`. The service takes the actor
  from the authenticated principal. It fills in the `created`, `approved`,
  `started`, `completed` and `closed` records and every audit event's
  `actor_id`.
- **Evidence is never accepted from a client.** No request has a risk level, an
  MRR, indicators, trigger codes, a playbook version, a status or timestamps.
  A playbook is checked against the account's current persisted assessment.
  The evidence a task keeps is copied from that assessment by the server.

`SERVER_DERIVED_FIELDS` lists these names. Every request model refuses unknown
fields (`extra="forbid"`), so a field such as `organization_id` is a 422, not
something quietly ignored. The tests send each server-derived field to each
request model and expect a refusal.

The server must derive these identities because a request body is controlled
by whoever sends it. If the body could name the organization, a member of one
organization could reach another organization's accounts. If it could name the
actor, approvals and the audit trail would record whatever the caller claimed.
If it could carry evidence, a task could be justified by numbers M2 never
produced.

## Implemented now, and deferred

**Implemented (M3), operational locally:**

- the playbook catalog and its exact M2 mapping;
- applicability from the account's current M2 assessment;
- typed request and response contracts with their consistency rules;
- the lifecycle table and its transition, assignment and due-date checks;
- the routes above, with the proposal, assignment and move checks applied to
  stored state, and an append-only audit event for every change, in one
  transaction;
- persistence in a local SQLite file (`docs/V2_PREVIEW_RUNTIME.md`);
- a fixed local demo principal ("Local demo reviewer") and three fictional
  demo assignees, standing in for authentication and organization membership;
- a simulated date for due dates and the audit trail (the synthetic accounts
  are as of 31 October 2026);
- the Actions page (`/v2/actions`) and a task card on each account page
  (`/v2/account`), in English, Azerbaijani and Russian. In a
  build with V2.5 release 1 open a task has a page of its own
  (`/v2/actions/task?id=`), where a person writes how the call went and
  plans the next one, and the list begins with the calls to continue; without it
  the task opens above the list;
- tests: contracts, service, storage, routes and gate, front-end components,
  and browser journeys (`frontend/e2e/v2-workflow.spec.ts`, Journey A).

**Still production-only.** None of these exist:

- authentication, authorization, organizations, memberships, tenant isolation
  or row-level security; the local principal is not an identity;
- a managed or shared database, backups, migrations beyond the local file's own
  schema versions;
- notifications (email, SMS, Slack), Stripe, CRM or other integrations;
- automatic customer outreach or automatic playbook execution;
- agents, language-model calls or generated actions;
- background jobs, schedulers or queues;
- any deployment: the public demo and the default build have none of it.

M3 does not change:

- M1 or M2 behaviour, thresholds, synthetic data or validation;
- the V1 model, its scoring, thresholds, evaluation or API behaviour;
- the middleware, the public demo or any deployment file.

## How a production implementation would connect

A later authenticated, multi-tenant phase can keep the contracts and the
service's checks and replace what the local preview supplies:

1. An authentication layer establishes the principal - the organization and
   the member - in place of the fixed local reviewer.
2. A managed database stores tasks and audit events under the organization,
   with the same constraints (one open task per account and playbook,
   append-only events) and keeps each account's latest M2 assessment.
3. The routes keep validating with these models, load the organization's
   account and assessment, call `check_proposal`, `validate_transition`,
   `validate_assignment` and `validate_due_date`, and write the task and its
   audit event together, with the principal as actor.
4. The V2 feature gates and the V1 layers (loopback or proxy, hosts, origins,
   body limits, rate limits) stay in front of those routes.
