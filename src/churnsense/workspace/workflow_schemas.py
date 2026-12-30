"""The local workflow preview's own shapes: what M3's and M4's contracts leave to a service.

The contracts (``action_schemas``, ``outcome_schemas``, ``experiment_schemas``)
stay authoritative for every task, event, outcome, metric, experiment,
assignment, analysis and link. This module adds only what a local, single-user
preview needs around them: who is acting (a fixed local demo principal, not an
authenticated person), the fictional assignees, the preview's simulated date,
task counts, the playbooks that apply to one account, how old their evidence is,
the accounts an experiment may enroll and why others are not offered, several
enrollments at once, and the results of generating synthetic demonstration
outcomes.

The same rules hold as in the contracts: frozen, unknown fields refused, lists
bounded, and no request carries an actor, a status, a timestamp, an arm, a
source, an amount or any risk evidence.
"""

from __future__ import annotations

from collections import Counter
from datetime import date
from decimal import Decimal
from typing import Final, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from churnsense.workspace.action_schemas import (
    IsoDate,
    Playbook,
    RequestId,
    RetentionTask,
    TaskEvidence,
)
from churnsense.workspace.experiment_schemas import (
    MAX_EXPERIMENTS_LISTED,
    MAX_OUTCOME_WINDOW_DAYS,
    MIN_OUTCOME_WINDOW_DAYS,
    ExperimentAssignment,
    ExperimentDefinition,
    ExperimentOutcome,
)
from churnsense.workspace.outcome_schemas import (
    AccountId,
    AccountOutcome,
    KnownStatus,
    Money,
    OutcomeCorrection,
    OutcomeDate,
    SourceSystem,
    TaskOutcomeAssociation,
    TaskOutcomeRelationship,
)

MAX_ENROLL_PER_REQUEST: Final = 100
MAX_CLOCK_ADVANCE_DAYS: Final = 120
MAX_PAGE_SIZE: Final = 100
#: How many outcome windows and task-outcome links a list holds, newest first.
MAX_WINDOWS_LISTED: Final = 100
MAX_LINKS_LISTED: Final = 200


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True, frozen=True)


# --- who and when -----------------------------------------------------------------------------


class DemoPerson(_Model):
    """A fictional person of the local demo workspace: not a user account or a member."""

    member_id: UUID
    display_name: str
    role: Literal["local_demo_principal", "demo_assignee"]


class DemoClock(_Model):
    """The preview's simulated date, kept in the local file: it moves only when the reviewer
    moves it, never with real time."""

    now: AwareDatetime = Field(
        description="The time the latest change was stamped with, or the day's start."
    )
    today: date
    simulated: Literal[True]
    dataset_as_of: date = Field(description="The Workbench's fixed synthetic snapshot date.")


class EvidenceFreshness(_Model):
    """How old dated M2 evidence is on the simulated date, by the server's one policy."""

    as_of_date: date
    age_days: int
    max_age_days: int = Field(ge=0)
    stale: bool = Field(description="Older than max_age_days: no new task or enrollment on it.")

    @model_validator(mode="after")
    def _stale_follows_the_age(self) -> EvidenceFreshness:
        if self.stale != (self.age_days > self.max_age_days):
            raise ValueError("stale must follow from the age and the policy")
        return self


class WorkflowStatus(_Model):
    """What the local workflow preview is, who acts in it and what day it is there."""

    mode: Literal["local_preview"]
    authentication: Literal["none"]
    tenant_isolation: Literal["none"]
    principal: DemoPerson
    assignees: tuple[DemoPerson, ...]
    clock: DemoClock
    evidence_max_age_days: int = Field(
        ge=0,
        description="M2 evidence older than this on the simulated date is stale: shown, but no "
        "new task is proposed and no account is enrolled on it.",
    )
    evidence: EvidenceFreshness = Field(
        description="The Workbench's synthetic snapshot (``clock.dataset_as_of``) on the simulated "
        "date. When stale, nothing new can be proposed or enrolled anywhere in the workspace, "
        "and since the date never moves back, only the confirmed reset makes it fresh again."
    )
    clock_origin: Literal["scenario", "migrated_from_v1"] = Field(
        description="Where the simulated date came from: the scenario, or a version 1 file's "
        "machine-clock offset, carried over as it stood when the file was migrated."
    )
    storage: Literal["local_sqlite"]
    schema_version: int
    scenario_version: str
    notes: tuple[str, ...]


class PublicWorkflowStatus(_Model):
    """What a public visitor's demo workspace is, who acts in it and what day it is there.

    The public counterpart of ``WorkflowStatus``, for a workspace made for one anonymous
    session (``churnsense.workspace.public_sessions``). Kept apart on purpose: the local
    preview's answer stays exactly as it was, and neither can be mistaken for the other.
    There is still no tenant or organization of any kind - ``tenant_isolation`` says so -
    and what keeps one visitor's workspace from another's is the session alone
    (``workspace_isolation``).
    """

    mode: Literal["public_demo"]
    authentication: Literal["anonymous_session"] = Field(
        description="No sign-in: an anonymous demo session, held in a cookie the server set."
    )
    tenant_isolation: Literal["none"] = Field(
        description="There is no tenant or organization model: nothing here is a tenant."
    )
    workspace_isolation: Literal["per_session"] = Field(
        description="Each demo session has a workspace of its own, which no other session "
        "can read or change; it is not a tenant, an account or an organization."
    )
    workspace: Literal["own", "shared"] = Field(
        description="own: the workspace of the caller's session. shared: the one read-only copy "
        "of the starting scenario, given to a caller without a session, and only when the "
        "request asks for it. A change needs a session, whose workspace starts as that copy."
    )
    principal: DemoPerson
    assignees: tuple[DemoPerson, ...]
    clock: DemoClock
    evidence_max_age_days: int = Field(
        ge=0,
        description="M2 evidence older than this on the simulated date is stale: shown, but no "
        "new task is proposed and no account is enrolled on it.",
    )
    evidence: EvidenceFreshness = Field(
        description="The Workbench's synthetic snapshot (``clock.dataset_as_of``) on the simulated "
        "date. When stale, nothing new can be proposed or enrolled in this workspace, and since "
        "the date never moves back, only a new demo session makes it fresh again."
    )
    clock_origin: Literal["scenario", "migrated_from_v1"] = Field(
        description="Where the simulated date came from: the scenario, for every new workspace."
    )
    storage: Literal["ephemeral_session_sqlite"] = Field(
        description="A database of this session's own, in memory-backed storage: removed when "
        "the session ends or the service restarts, and never kept anywhere else."
    )
    schema_version: int
    scenario_version: str
    notes: tuple[str, ...]


class AdvanceClockRequest(_Model):
    """Move the simulated date forward. It never moves back."""

    days: int = Field(ge=1, le=MAX_CLOCK_ADVANCE_DAYS, strict=True)  # a JSON number, not true
    from_day: IsoDate | None = Field(
        default=None,
        description="Optional: the simulated date the person saw. The date then moves to "
        "``days`` after it and no further, so a request sent twice, or again after an answer "
        "that was lost, moves it once; a date already there or later is answered as it is.",
    )


# --- M3 around the contract -------------------------------------------------------------------


class TaskStatusCounts(_Model):
    """How many tasks are in each status, and how many calls are agreed or overdue: counted by
    the server over every task."""

    total: int = Field(ge=0)
    proposed: int = Field(ge=0)
    approved: int = Field(ge=0)
    in_progress: int = Field(ge=0)
    completed: int = Field(ge=0)
    dismissed: int = Field(ge=0)
    cancelled: int = Field(ge=0)
    agreed: int = Field(ge=0, description="Open tasks whose day was agreed with the customer.")
    agreed_overdue: int = Field(ge=0, description="Agreed calls whose day has passed.")
    overdue: int = Field(ge=0, description="Open tasks whose day has passed.")
    examples: int = Field(
        ge=0,
        description="How many of ``total`` are the example tasks the workspace started with; "
        "the others were planned in it.",
    )

    @model_validator(mode="after")
    def _adds_up(self) -> TaskStatusCounts:
        parts = (
            self.proposed,
            self.approved,
            self.in_progress,
            self.completed,
            self.dismissed,
            self.cancelled,
        )
        if sum(parts) != self.total:
            raise ValueError("the status counts must add up to the total")
        if self.examples > self.total:
            raise ValueError("the example tasks are among the tasks")
        return self


class ApplicablePlaybook(_Model):
    """A playbook the account's current assessment points to, with the evidence it would record."""

    playbook: Playbook
    evidence: TaskEvidence
    open_task_id: UUID | None = Field(
        description="The account's open task from this playbook, if any: a second is refused."
    )


class AccountPlaybooks(_Model):
    """The playbooks that apply to one account now, and its tasks: derived by the server."""

    account_id: AccountId
    assessed: bool
    level: Literal["attention", "watch", "no_signals"] | None
    assessment_as_of_date: date
    evidence: EvidenceFreshness = Field(
        description="The assessment's age on the simulated date: a stale one proposes nothing."
    )
    applicable: tuple[ApplicablePlaybook, ...]
    tasks: tuple[RetentionTask, ...] = Field(
        max_length=MAX_PAGE_SIZE, description="The account's newest tasks, newest first."
    )
    tasks_total: int = Field(ge=0, description="How many tasks the account has in all.")
    notes: tuple[str, ...]


class LinkCandidate(_Model):
    outcome: AccountOutcome
    relationship: TaskOutcomeRelationship


class NotLinkable(_Model):
    outcome_id: UUID
    code: str
    message: str


class TaskLinkCandidates(_Model):
    """The outcomes of a task's account, and whether each may be linked to the task."""

    task_id: UUID
    candidates: tuple[LinkCandidate, ...]
    not_linkable: tuple[NotLinkable, ...]
    linked: tuple[TaskOutcomeAssociation, ...]
    note: str


class LinkRow(TaskOutcomeAssociation):
    """A link in a list, with the account's name as the data has it now: never kept with it."""

    account_name: str | None = Field(
        description="The account's name in the data; null when it has none, or the data has no "
        "such account."
    )


class AssociationList(_Model):
    associations: tuple[LinkRow, ...] = Field(
        max_length=MAX_LINKS_LISTED, description="The newest links, newest first."
    )
    total: int = Field(ge=0, description="How many links there are in all.")
    note: str


# --- M4 around the contract -------------------------------------------------------------------


class OutcomeFilters(_Model):
    account_id: AccountId | None = None
    source_system: SourceSystem | None = None
    window_start: date | None = None
    window_end: date | None = None


class OutcomeRow(AccountOutcome):
    """An outcome in a list, with the account's name as the data has it now: never kept with it."""

    account_name: str | None = Field(
        description="The account's name in the data; null when it has none, or the data has no "
        "such account."
    )


class OutcomePage(_Model):
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=MAX_PAGE_SIZE)
    pages: int = Field(ge=1)
    filters: OutcomeFilters
    rows: tuple[OutcomeRow, ...] = Field(
        max_length=MAX_PAGE_SIZE,
        description="Each outcome as it counts today: its last correction, or its first record.",
    )
    first_records: tuple[AccountOutcome, ...] = Field(
        default=(),
        max_length=MAX_PAGE_SIZE,
        description="Of the rows that were corrected, the record as it was first written.",
    )
    corrections: tuple[OutcomeCorrection, ...] = Field(
        default=(),
        description="Every correction of the rows, each outcome's own in the order they were "
        "written: the last one is what its row says.",
    )
    notes: tuple[str, ...]


class OutcomeImportResult(_Model):
    recorded: tuple[AccountOutcome, ...]


class OutcomeWindow(_Model):
    """One measurement window that has records, and how many of each source."""

    window_start: date
    window_end: date
    records: int = Field(ge=1)
    synthetic_demo: int = Field(ge=0)
    manual_import: int = Field(ge=0)


class OutcomeWindows(_Model):
    windows: tuple[OutcomeWindow, ...] = Field(
        max_length=MAX_WINDOWS_LISTED, description="The latest windows, latest first."
    )
    total: int = Field(ge=0, description="How many windows have outcomes in all.")


class ExperimentVersionSummary(_Model):
    definition: ExperimentDefinition
    assigned: int = Field(ge=0)
    control: int = Field(ge=0)
    treatment: int = Field(ge=0)


class ExperimentDetail(_Model):
    """Every version of one experiment, newest last. A version is never edited."""

    experiment_id: UUID
    versions: tuple[ExperimentVersionSummary, ...] = Field(min_length=1)
    notes: tuple[str, ...]


class ExperimentOverview(_Model):
    experiments: tuple[ExperimentVersionSummary, ...] = Field(
        max_length=MAX_EXPERIMENTS_LISTED,
        description="Each experiment's newest version, the most recently declared first.",
    )
    total: int = Field(ge=0, description="How many experiments there are in all.")


class EnrollAccountsRequest(_Model):
    """Ask the server to assign several accounts. A client names accounts and nothing else."""

    account_ids: tuple[AccountId, ...] = Field(min_length=1, max_length=MAX_ENROLL_PER_REQUEST)

    @model_validator(mode="after")
    def _each_once(self) -> EnrollAccountsRequest:
        if any(n > 1 for n in Counter(self.account_ids).values()):
            raise ValueError("each account may be named once")
        return self


class EnrollmentResult(_Model):
    assignments: tuple[ExperimentAssignment, ...]


class AssignmentPage(_Model):
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=MAX_PAGE_SIZE)
    pages: int = Field(ge=1)
    rows: tuple[ExperimentAssignment, ...] = Field(max_length=MAX_PAGE_SIZE)


class EligibleAccount(_Model):
    """An account the trusted baseline snapshot admits, free to be enrolled in this version."""

    account_id: AccountId
    account_name: str | None
    snapshot_date: date
    snapshot_age_days: int = Field(ge=0)
    baseline_mrr: Decimal
    currency: str


class EligibilityExclusions(_Model):
    """Why the other demo accounts are not offered, counted. Each account is counted once, under
    the first reason that applies; another experiment is never named."""

    not_paying: int = Field(ge=0)
    already_in_this_version: int = Field(ge=0)
    overlapping_assignment: int = Field(
        ge=0, description="An assignment elsewhere whose outcome window overlaps this one's."
    )
    stale_assessment: int = Field(ge=0)


EnrollmentClosed = Literal["version_superseded", "enrollment_not_started", "enrollment_closed"]


class EligibleAccountPage(_Model):
    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=MAX_PAGE_SIZE)
    pages: int = Field(ge=1)
    rows: tuple[EligibleAccount, ...] = Field(max_length=MAX_PAGE_SIZE)
    excluded: EligibilityExclusions
    closed: EnrollmentClosed | None = Field(
        default=None,
        description="Why this version enrolls nobody on the simulated date; then no account is "
        "offered. None while it enrolls.",
    )
    max_evidence_age_days: int = Field(ge=0)
    notes: tuple[str, ...]


class NotKnownAccount(_Model):
    """An account of an experiment version whose outcome is due and not known. Nothing here
    says which arm it is in, or whether an outcome was recorded as unknown or not at all."""

    account_id: AccountId
    account_name: str | None
    window_start: date
    window_end: date
    currency: str
    starting_mrr: Decimal = Field(description="MRR on the window's first day.")


class NotKnownPage(_Model):
    """The accounts without a known outcome, by account ID."""

    total: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=MAX_PAGE_SIZE)
    pages: int = Field(ge=1)
    rows: tuple[NotKnownAccount, ...] = Field(max_length=MAX_PAGE_SIZE)


class RecordNotKnownRequest(_Model):
    """What a person found out about one account of that list. The window, the currency and
    the starting MRR are the server's: they were settled when the account was enrolled."""

    request_id: RequestId
    account_id: AccountId
    status: KnownStatus
    ending_mrr: Money = Field(
        description="MRR on the window's last day: above zero when retained, zero when churned."
    )

    @model_validator(mode="after")
    def _amount_fits(self) -> RecordNotKnownRequest:
        if (self.status == "retained") != (self.ending_mrr > 0):
            raise ValueError("retained needs an ending_mrr above zero, churned exactly zero")
        return self


class RecordedNotKnown(_Model):
    """What was recorded, and how many accounts still have no known outcome."""

    account_id: AccountId
    status: KnownStatus
    ending_mrr: Decimal
    currency: str
    remaining: int = Field(ge=0)


class PlanQuery(_Model):
    """The parts of a design that decide how small a difference it can show."""

    enrollment_start: OutcomeDate
    outcome_window_days: int = Field(ge=MIN_OUTCOME_WINDOW_DAYS, le=MAX_OUTCOME_WINDOW_DAYS)
    control_percent: int = Field(ge=1, le=99)


class ExpectedLeavers(_Model):
    """The share of accounts that left in one measured window, all currencies counted alike."""

    window_start: date
    window_end: date
    churned: int = Field(ge=0)
    observed: int = Field(ge=1, description="Accounts with a known outcome in that window.")
    percent: Decimal = Field(description="churned / observed x 100, cut to one decimal place.")


class SmallestDifference(_Model):
    """How small a difference an experiment of this design can show, before it is declared."""

    query: PlanQuery
    accounts: int = Field(
        ge=0,
        description="Accounts that could be enrolled on enrollment_start, by the rules of "
        "enrollment itself: every one of them, so a smaller experiment shows less.",
    )
    expected: ExpectedLeavers | None = Field(
        description="From the last ended window of the same length; null when there is none, or "
        "when none of its outcomes is known."
    )
    power_percent: int
    level_percent: int
    smallest_points: Decimal | None = Field(
        description="Percentage points, rounded up to one decimal place; null when there is no "
        "expected share, or when not even a treatment arm that nobody leaves would show."
    )


class ExperimentOutcomeLinks(_Model):
    """Each assignment matched to the recorded outcome of its own window, where one exists."""

    links: tuple[ExperimentOutcome, ...]
    assignments: int = Field(ge=0)
    without_outcome: int = Field(ge=0)


class SyntheticOutcomeResult(_Model):
    """What generating synthetic demonstration outcomes for an experiment did."""

    banner: str
    recorded: int = Field(ge=0)
    left_missing: int = Field(ge=0, description="Drawn as missing: no record is written.")
    already_recorded: int = Field(ge=0)
    immature: int = Field(ge=0, description="The outcome window has not ended on today's date.")
