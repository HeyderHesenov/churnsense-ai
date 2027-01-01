"""The local workflow preview: M3's tasks and M4's outcomes and experiments, operational on one machine.

**The contracts decide; this module carries them out.** Every rule comes from
``action_lifecycle``, ``action_playbooks``, ``action_schemas``,
``outcome_schemas``, ``retention_metrics``, ``experiment_schemas`` and
``experiment_analysis``: which playbook applies, which move is allowed, what a
task or an outcome must hold, how retention is measured, who may be enrolled and
how an experiment is described. Nothing here re-implements one of them. This
module supplies what they leave to a service - an identity, a clock, IDs, a random
source, storage (``workflow_store``) - and checks each request against the stored
state before it writes, in the same transaction.

**Server-derived, always.** The actor is ``PRINCIPAL``, a fixed local demo
identity: there is no authentication, no organization and no tenant isolation in
this preview, and none is claimed. Assignees come from ``ASSIGNEES``, a fixed list
of clearly fictional demo people standing in for organization membership. Risk
evidence and the applicable playbook come from the account's current M2
assessment; eligibility and the baseline MRR from its trusted M2 snapshot; arms
from the server's random source; every timestamp from the clock; every outcome's
source from the route that recorded it. A request names an account, a playbook,
a due date, an assignee, a target status, a reason, outcome facts or an
experiment design - never any of those.

**A simulated date, kept in the file.** The Workbench's synthetic accounts are as
of 31 October 2026, so the preview runs on the synthetic timeline. Its date is
stored in the database (``SimulatedClock``) and the machine's clock is never
read: waiting, reloading, restarting the API or changing the system date leave it
exactly where it was. The deterministic scenario (``_seed_scenario``) opens on
``SCENARIO_TODAY``, the snapshot date of the M2 evidence; only the reviewer's
"Move forward" (``advance_clock``) moves it, by whole days, atomically, and never
back. Each change of the day is stamped one second after the one before it, so
every stored time stays in order. This is a demonstration device, stated on every
page, not a business calendar.

**Evidence ages.** M2's rule assessment and baseline snapshots are dated. On the
simulated date, evidence older than ``MAX_EVIDENCE_AGE_DAYS`` is stale: it is
still shown, with its date and age, on every task and assignment that recorded
it, but no new task is proposed and no account is enrolled on it
(``stale_assessment``).

**One experiment at a time per account.** An account is never in two experiment
assignments whose outcome windows overlap - across every experiment and every
version, checked inside the enrollment's own write transaction
(``enrolled_elsewhere``). An assignment whose window has ended does not block a
later one.

**Nothing is inferred.** No outcome is derived from a level, an indicator, a task
or an arm. Synthetic demonstration outcomes come from ``synthetic_outcomes``, which
reads none of those, and are recorded as ``synthetic_demo``; what a person submits
is recorded as ``manual_import``.
"""

from __future__ import annotations

import json
import math
import random
import sqlite3
from collections import Counter
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from fractions import Fraction
from typing import Final
from uuid import UUID, uuid4, uuid5

from pydantic import BaseModel, ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from churnsense.workspace import accounts as accounts_of
from churnsense.workspace import action_lifecycle as lifecycle
from churnsense.workspace import action_playbooks as playbooks
from churnsense.workspace import action_schemas as m3
from churnsense.workspace import contract, retention_metrics, synthetic, synthetic_outcomes
from churnsense.workspace import experiment_analysis as analysis
from churnsense.workspace import experiment_planning as planning
from churnsense.workspace import experiment_schemas as ex
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.accounts import Account
from churnsense.workspace.action_lifecycle import ActionRefused
from churnsense.workspace.workflow_store import (
    CLOCK_FROM_V1,
    CLOCK_LAST_KEY,
    CLOCK_ORIGIN_KEY,
    SCHEMA_VERSION,
    SIMULATED_DATE_KEY,
    SharedCopy,
    Store,
    StoreError,
    StoreProfile,
)

SCENARIO_VERSION: Final = "workflow_scenario.v3"
#: The October pilot is that of version 2: the same accounts in the same arms.
_ARMS_SEED: Final = "workflow_scenario.v2/arms"
_NAMESPACE: Final = UUID("6f1b8f8e-4a77-5b0e-9d0a-2b9b3c1f7e10")
#: The simulated date a new workspace opens on: the M2 snapshot date of the synthetic accounts.
SCENARIO_TODAY: Final = synthetic.DEFAULT_AS_OF
#: The scenario's history, all of it on or before ``SCENARIO_TODAY``: an October pilot,
#: assigned on the 1 October snapshot, whose 30-day outcome window ends on 31 October.
SCENARIO_OUTCOME_WINDOW: Final = (date(2026, 10, 1), date(2026, 10, 31))
SCENARIO_ENROLLED: Final = 80


@dataclass(frozen=True, slots=True)
class Scenario:
    """When the starting scenario happens. What happens in it is the same for both sets."""

    version: str
    today: date
    window: tuple[date, date]
    #: How far its days are moved from those of ``_SCENARIO_TASKS``: whole weeks, so that a
    #: call agreed for a Thursday is on a Thursday.
    moved: timedelta = timedelta(0)

    @property
    def experiment_created(self) -> datetime:
        return datetime.combine(self.window[0], time(8), tzinfo=UTC)

    @property
    def assigned(self) -> datetime:
        return datetime.combine(self.window[0], time(9), tzinfo=UTC)

    @property
    def recorded(self) -> datetime:
        return datetime.combine(self.window[1], time(9, 15), tzinfo=UTC)


#: The generated accounts' scenario, as it has been since version 3.
_GENERATED_SCENARIO: Final = Scenario(SCENARIO_VERSION, SCENARIO_TODAY, SCENARIO_OUTCOME_WINDOW)
SCENARIO_RECORDED: Final = _GENERATED_SCENARIO.recorded
#: The generated history's: the same story, one week earlier, on its own snapshots.
_HISTORY_SCENARIO: Final = Scenario(
    "workflow_scenario.v4",
    date(2026, 10, 25),
    (date(2026, 9, 27), date(2026, 10, 25)),
    moved=timedelta(weeks=-1),
)


def scenario() -> Scenario:
    """The starting scenario of the accounts this process shows."""
    return _HISTORY_SCENARIO if accounts_of.history_shown() else _GENERATED_SCENARIO


#: Evidence older than this, in days on the simulated date, is stale: shown, never acted on.
MAX_EVIDENCE_AGE_DAYS: Final = 30
#: The last simulated date: the contracts' own last date.
LAST_SIMULATED_DATE: Final = contract.LATEST_DATE

PRINCIPAL: Final = wf.DemoPerson(
    member_id=uuid5(_NAMESPACE, "principal/local-demo-reviewer"),
    display_name="Local demo reviewer",
    role="local_demo_principal",
)
ASSIGNEES: Final[tuple[wf.DemoPerson, ...]] = tuple(
    wf.DemoPerson(
        member_id=uuid5(_NAMESPACE, f"assignee/{key}"), display_name=name, role="demo_assignee"
    )
    for key, name in (
        ("demo-csm-1", "Demo CSM 1 (fictional)"),
        ("demo-csm-2", "Demo CSM 2 (fictional)"),
        ("demo-account-manager", "Demo account manager (fictional)"),
    )
)
_ASSIGNEE_IDS: Final = frozenset(p.member_id for p in ASSIGNEES)

NOTE_LOCAL: Final = (
    "Local demonstration workspace: one fictional reviewer acts, with no sign-in, no "
    "organization and no tenant isolation. Do not enter real customer data."
)
NOTE_CLOCK: Final = (
    "The date is simulated on the synthetic timeline of the demo accounts and kept in the local "
    "file: it moves forward only when the reviewer moves it, never with real time."
)
NOTE_PUBLIC: Final = (
    "Anonymous demo session: one fictional reviewer acts in a workspace of this session's own, "
    "held only in the service's memory and removed when the session ends or the service "
    "restarts. There is no sign-in, no account, no organization and no tenant model. Enter "
    "only synthetic or test data."
)
NOTE_PUBLIC_CLOCK: Final = (
    "The date is simulated on the synthetic timeline of the demo accounts and kept in this "
    "session's workspace: it moves forward only when the reviewer moves it, never with real "
    "time, and no other session's date moves with it."
)
NOTE_EVIDENCE: Final = (
    "Rule evidence and baseline snapshots older than 30 days on the simulated date are stale: "
    "they stay visible, but no new task is proposed and no account is enrolled on them."
)
NOTE_SYNTHETIC_OUTCOMES: Final = synthetic_outcomes.BANNER
NOTE_MANUAL_OUTCOMES: Final = (
    "Outcomes submitted in this preview are recorded as manual imports, with the server as "
    "their recorder; synthetic demo outcomes are recorded as synthetic_demo."
)
NOTE_EXPERIMENT: Final = (
    "Experiment versions are immutable: a changed design is a new version. The server "
    "assigns each account to an arm at random, independently of the others, so the arms' "
    "sizes can differ from the allocation; the analysis is descriptive."
)
NOTE_ELIGIBLE: Final = (
    "Eligible accounts are those whose trusted baseline snapshot shows MRR above zero, dated "
    "no later than the assignment and no more than 30 days old, and that have no other "
    "experiment assignment whose outcome window overlaps this one."
)


class WorkflowError(StarletteHTTPException):
    """A request the workflow refuses: a status, a stable code, and the reasons.

    An HTTP exception, so even without ``workflow_api``'s own handler the service's
    existing one answers it in the ``ErrorResponse`` shape with its ``error`` code;
    the handler adds the ``problems``.
    """

    def __init__(self, status: int, code: str, message: str, problems: Sequence[str] = ()) -> None:
        super().__init__(status_code=status, detail=message)
        self.status = status
        self.code = code
        self.error = code
        self.message = message
        self.problems = list(problems) or [message]


def _not_found(what: str) -> WorkflowError:
    return WorkflowError(404, "not_found", f"No {what} with that ID.")


def _reused() -> WorkflowError:
    return WorkflowError(
        409,
        "request_id_reused",
        "This request_id was already used to save something else.",
    )


def _refused(error: ActionRefused) -> WorkflowError:
    return WorkflowError(422, error.code, str(error))


def _stale(freshness: wf.EvidenceFreshness, problems: Sequence[str] = ()) -> WorkflowError:
    return WorkflowError(
        422,
        "stale_assessment",
        f"The assessment evidence of {freshness.as_of_date} is {freshness.age_days} days old on "
        f"the workflow's date; evidence older than {freshness.max_age_days} days is not used for "
        "a new task or enrollment.",
        problems,
    )


def _invalid(error: ValidationError, message: str) -> WorkflowError:
    problems = [
        f"{'.'.join(str(p) for p in e['loc']) or 'record'}: {e['msg']}" for e in error.errors()
    ]
    return WorkflowError(422, "invalid_record", message, problems)


# --- the simulated clock ------------------------------------------------------------------------

#: A simulated day's first stamp: every change of the day is stamped at or after it.
DAY_START: Final = time(9, 0, tzinfo=UTC)
_STEP: Final = timedelta(seconds=1)
_SCENARIO_KEY: Final = "scenario"
#: Which accounts the workspace is about (``AccountSet.mark``). A workspace of the 500 generated
#: accounts has none, as every one written before there was a second set.
_ACCOUNTS_KEY: Final = "accounts"
OTHER_ACCOUNTS: Final = (
    "This workspace was made with other demo accounts, so its tasks and outcomes do not belong "
    "to the accounts shown now. Nothing in it was changed. To start one for these accounts, "
    "reset it with the command below: a copy of this one is kept first."
)
_RESET: Final = ("make v2-preview-reset",)


def _meta(connection: sqlite3.Connection, key: str) -> str | None:
    row = connection.execute("SELECT value FROM workspace_meta WHERE key = ?", (key,)).fetchone()
    return None if row is None else str(row["value"])


def _set_meta(connection: sqlite3.Connection, key: str, value: str) -> None:
    connection.execute(
        "INSERT INTO workspace_meta (key, value) VALUES (?, ?) "
        "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        (key, value),
    )


# --- rows <-> contract records -------------------------------------------------------------------


def _dump(model: BaseModel) -> str:
    return model.model_dump_json()


def _load[M: BaseModel](model: type[M], text: str) -> M:
    """A stored record, validated again: a row that breaks its contract is an error."""
    return model.model_validate_json(text)


def _iso(value: datetime) -> str:
    return value.astimezone(UTC).isoformat()


@dataclass(frozen=True, slots=True)
class SimulatedClock:
    """The preview's date as the file keeps it. Nothing here reads the machine's clock.

    ``today`` is the simulated date; ``last`` the latest time a change was stamped
    with. A change is stamped one second after the previous one, and never before
    the day's ``DAY_START``, so the history stays in order on a day that does not move.
    """

    today: date
    last: datetime | None

    @property
    def now(self) -> datetime:
        start = datetime.combine(self.today, DAY_START)
        return start if self.last is None or self.last < start else self.last

    def next_stamp(self) -> datetime:
        start = datetime.combine(self.today, DAY_START)
        if self.last is None or self.last < start:
            return start
        return min(self.last + _STEP, datetime.combine(self.today, time.max, tzinfo=UTC))


def _clock(connection: sqlite3.Connection) -> SimulatedClock:
    """The stored clock; a workspace that has none yet is on the scenario's day."""
    day, last = _meta(connection, SIMULATED_DATE_KEY), _meta(connection, CLOCK_LAST_KEY)
    try:
        today = scenario().today if day is None else date.fromisoformat(day)
        stamp = None if last is None else datetime.fromisoformat(last)
    except ValueError:
        raise StoreError("the simulated date kept in the workflow database is not valid") from None
    if stamp is not None and (stamp.tzinfo is None or stamp.astimezone(UTC).date() > today):
        raise StoreError("the simulated clock kept in the workflow database is inconsistent")
    return SimulatedClock(today, None if stamp is None else stamp.astimezone(UTC))


def evidence_freshness(as_of: date, today: date) -> wf.EvidenceFreshness:
    """How old M2 evidence of ``as_of`` is on the simulated ``today``, and whether it is stale."""
    age = (today - as_of).days
    return wf.EvidenceFreshness(
        as_of_date=as_of,
        age_days=age,
        max_age_days=MAX_EVIDENCE_AGE_DAYS,
        stale=age > MAX_EVIDENCE_AGE_DAYS,
    )


def _overlaps(windows: Iterable[tuple[date, date]], start: date, end: date) -> bool:
    """Whether a window from ``start`` to ``end`` (both days included) meets any of ``windows``."""
    return any(s <= end and start <= e for s, e in windows)


def _pages(total: int, page: int, page_size: int) -> tuple[int, int]:
    pages = max(1, math.ceil(total / page_size))
    return pages, min(page, pages)


#: The statuses in which a task is open: not in ``lifecycle.TERMINAL``.
_OPEN_STATUSES: Final = tuple(s for s in lifecycle.STATUSES if s not in lifecycle.TERMINAL)
_OPEN_PLACEHOLDERS: Final = ", ".join("?" * len(_OPEN_STATUSES))


#: SQL over ``tasks``. The day a task is worked on: its next call's, else its due date.
_CALL_DAY: Final = "COALESCE(tasks.next_call_on, tasks.due_date)"
_IS_OPEN: Final = "tasks.status IN ('proposed', 'approved', 'in_progress')"
_LAST_RESULT: Final = (
    "(SELECT json_extract(e.record, '$.result') FROM task_events AS e "
    "WHERE e.task_id = tasks.task_id AND json_extract(e.record, '$.action') = 'contact_tried' "
    "ORDER BY e.sequence DESC LIMIT 1)"
)
#: Whoever set the day decides. The last try did when there is one: a day after "no answer" is
#: the caller's own, also on a task that was planned after a talk.
_AGREED: Final = (
    f"({_IS_OPEN} AND CASE WHEN tasks.next_call_on IS NULL THEN tasks.follows IS NOT NULL "
    f"ELSE {_LAST_RESULT} = 'call_back' END)"
)
_OVERDUE: Final = f"({_IS_OPEN} AND COALESCE({_CALL_DAY} < :today, 0))"
#: SQL over ``task_events AS e``. The day of an event, as its stamp in UTC keeps it.
_EVENT_DAY: Final = "substr(json_extract(e.record, '$.occurred_at'), 1, 10)"
_RESULT: Final = "json_extract(e.record, '$.result')"
#: Whom the event's task was assigned to at that moment, from the task's own history.
_ASSIGNED_THEN: Final = (
    "(SELECT json_extract(a.record, '$.assignee_id') FROM task_events AS a "
    "WHERE a.task_id = e.task_id AND a.sequence <= e.sequence "
    "AND json_extract(a.record, '$.action') IN ('task_assigned', 'task_unassigned') "
    "ORDER BY a.sequence DESC LIMIT 1)"
)
#: The days a period of events covers when the request names none: today and the six before it.
EVENT_DAYS: Final = 7
_NEXT_CALL: Final = "(tasks.next_call_on IS NOT NULL OR tasks.follows IS NOT NULL)"
_TO_CONTINUE: Final = f"({_OVERDUE} OR ({_IS_OPEN} AND {_NEXT_CALL} AND {_CALL_DAY} <= :friday))"
_ORDER: Final[dict[m3.TaskSortKey, str]] = {
    "due_date_asc": "due_date IS NULL, due_date, created_at, task_id",
    "created_desc": "created_at DESC, task_id",
    "call_day_asc": f"{_CALL_DAY} IS NULL, {_CALL_DAY}, renewal_of(account_id) IS NULL, "
    "renewal_of(account_id), created_at, task_id",
    # Within one currency only: ``TaskListQuery`` refuses it without the filter.
    "mrr_desc": "mrr_order(account_id), account_id, created_at, task_id",
}
#: The example tasks of every version of the scenario have an ID made from a name (``_sid``,
#: a UUID of version 5); a task planned later has a random one (version 4).
_IS_EXAMPLE: Final = "substr(tasks.task_id, 15, 1) = '5'"
#: Above every MRR the contract accepts, counted in its smallest fraction.
_MRR_ABOVE_ALL: Final = 10 ** (contract.MRR_INTEGER_DIGITS + contract.MRR_FRACTION_DIGITS)


def _days(today: date) -> dict[str, str]:
    """The two days the expressions above compare with: today, and this week's Friday (on a
    Saturday or a Sunday, the next one)."""
    friday = today + timedelta(days=(4 - today.weekday()) % 7)
    return {"today": today.isoformat(), "friday": friday.isoformat()}


def _renewal_of(account_id: str) -> str | None:
    found = accounts_of.chosen().find(account_id)
    day = None if found is None else found.latest.renewal_date
    return None if day is None else day.isoformat()


def _currency_of(account_id: str) -> str | None:
    found = accounts_of.chosen().find(account_id)
    return None if found is None else found.latest.currency


def _mrr_order(account_id: str) -> str | None:
    """A text that comes first for the highest MRR. Exact: in SQLite an amount would be a
    binary fraction."""
    found = accounts_of.chosen().find(account_id)
    if found is None:
        return None
    amount = int(found.latest.mrr.scaleb(contract.MRR_FRACTION_DIGITS))
    return str(_MRR_ABOVE_ALL - amount).zfill(len(str(_MRR_ABOVE_ALL)))


def _name_of(account_id: str) -> str | None:
    found = accounts_of.chosen().find(account_id)
    return None if found is None else found.latest.account_name


#: What the data says of a task's account, for the filter and the orders above: asked of the
#: data with every request, and in no file of the workspace.
_OF_THE_ACCOUNT: Final = {
    "renewal_of": _renewal_of,
    "currency_of": _currency_of,
    "mrr_order": _mrr_order,
}


def _account(account_id: str) -> Account:
    found = accounts_of.chosen().find(account_id)
    if found is None:
        raise WorkflowError(404, "unknown_account", "No synthetic demo account with that ID.")
    return found


def _contradicts_snapshots(fact: m4.OutcomeSubmission) -> str | None:
    """Why a submitted outcome cannot be the demo account's, by its own snapshots; or None.

    The account bills in one currency, so an outcome in another is not its outcome; and
    where a snapshot is dated on the window's first day, that snapshot's MRR is the
    starting MRR. A window starting between snapshots keeps the MRR the person entered.
    """
    found = accounts_of.chosen().find(fact.account_id)
    if found is None:
        return None
    currencies = {s.currency for s in found.snapshots}
    if fact.currency not in currencies:
        return f"the account bills in {', '.join(sorted(currencies))}, not {fact.currency}"
    at_start = next((s for s in found.snapshots if s.as_of_date == fact.window_start), None)
    if at_start is not None and (
        at_start.currency != fact.currency or at_start.mrr != fact.starting_mrr
    ):
        return (
            f"the account's snapshot of {fact.window_start.isoformat()} shows a starting MRR "
            f"of {at_start.mrr} {at_start.currency}"
        )
    return None


#: Why a version enrolls nobody on a date, with the refusal ``enroll`` gives.
_ENROLLMENT_CLOSED: Final[dict[wf.EnrollmentClosed, str]] = {
    "version_superseded": "Only the newest version of an experiment enrolls accounts.",
    "enrollment_not_started": "Enrollment has not started yet.",
    "enrollment_closed": "Enrollment has ended.",
}


def _enrollment_closed(
    definition: ex.ExperimentDefinition, newest: int, today: date
) -> wf.EnrollmentClosed | None:
    """Why ``definition`` enrolls nobody on ``today``; None while it enrolls."""
    if definition.version != newest:
        return "version_superseded"
    if today < definition.enrollment_start:
        return "enrollment_not_started"
    if today > definition.enrollment_end:
        return "enrollment_closed"
    return None


#: SQL: every known outcome - the data's own and the workspace's (``AccountSet.prepare``) - beside
#: the last correction of it written on or before a day
#: (its one parameter). Whatever reads outcomes reads this, so that a correction counts in
#: all of them alike.
_OUTCOMES: Final = (
    "known_outcomes AS o LEFT JOIN outcome_corrections AS c ON c.outcome_id = o.outcome_id "
    "AND c.sequence = (SELECT MAX(sequence) FROM outcome_corrections "
    "WHERE outcome_id = o.outcome_id AND substr(recorded_at, 1, 10) <= ?)"
)
#: SQL over ``_OUTCOMES``: where the value that counts came from.
_OUTCOME_SOURCE: Final = "COALESCE(c.source_system, o.source_system)"


# --- the service --------------------------------------------------------------------------------


class WorkflowService:
    """M3 and M4, operational on one local SQLite file."""

    def __init__(
        self,
        store: Store,
        rng: random.Random | None = None,
        new_id: Callable[[], UUID] = uuid4,
    ) -> None:
        store.prepare = accounts_of.chosen().prepare
        self.store = store
        self._rng = rng if rng is not None else random.SystemRandom()
        self._new_id = new_id

    # --- clock and status ---------------------------------------------------------------------

    @staticmethod
    def _stamp(connection: sqlite3.Connection) -> datetime:
        """The time of the change being written: stored with it, in its own transaction."""
        clock = _clock(connection)
        at = clock.next_stamp()
        _set_meta(connection, SIMULATED_DATE_KEY, clock.today.isoformat())
        _set_meta(connection, CLOCK_LAST_KEY, at.isoformat())
        return at

    @staticmethod
    def _today(connection: sqlite3.Connection) -> date:
        return _clock(connection).today

    def ensure_scenario(self) -> bool:
        """Seed the scenario into a database that has never held one; whether it did.

        Runs on a new, empty file only (no ``scenario`` mark): an existing database is
        never reset or changed here. The confirmed reset is ``reset_scenario``.
        """

        def work(connection: sqlite3.Connection) -> bool:
            if (
                _meta(connection, _SCENARIO_KEY) is not None
                or _meta(connection, SIMULATED_DATE_KEY) is not None
            ):
                return False
            for table in ("tasks", "outcomes", "experiments"):
                if connection.execute(f"SELECT EXISTS (SELECT 1 FROM {table})").fetchone()[0]:
                    return False
            self._seed(connection)
            return True

        return self.store.write(work)

    def reset_scenario[T](self, keep: Callable[[], T] | None = None) -> T | None:
        """Drop every record and seed the scenario again. Only the confirmed reset calls it,
        with ``keep``: its copy of the file, made under the reset's write lock first."""
        return self.store.reset(self._seed, keep=keep)

    def status(self) -> wf.WorkflowStatus | wf.PublicWorkflowStatus:
        """What this workspace is, said by its store's own profile, never guessed: the local
        preview's file (``WorkflowStatus``, as it always was), or a public visitor's session
        workspace (``PublicWorkflowStatus``: the store opened with the public profile, which
        only ``churnsense.workspace.public_sessions`` uses)."""
        public = self.store.profile.public

        def work(connection: sqlite3.Connection) -> wf.WorkflowStatus | wf.PublicWorkflowStatus:
            clock = _clock(connection)
            origin = _meta(connection, CLOCK_ORIGIN_KEY)
            if origin not in (None, CLOCK_FROM_V1):
                raise StoreError(
                    "the simulated date's origin kept in the workflow database is not valid"
                )
            common = {
                "principal": PRINCIPAL,
                "assignees": ASSIGNEES,
                "clock": self._clock_out(clock),
                "evidence_max_age_days": MAX_EVIDENCE_AGE_DAYS,
                "evidence": evidence_freshness(accounts_of.chosen().as_of, clock.today),
                "clock_origin": "scenario" if origin is None else "migrated_from_v1",
                "schema_version": SCHEMA_VERSION,
                "scenario_version": _meta(connection, _SCENARIO_KEY) or "none",
            }
            if public:
                return wf.PublicWorkflowStatus(
                    mode="public_demo",
                    authentication="anonymous_session",
                    tenant_isolation="none",
                    workspace_isolation="per_session",
                    storage="ephemeral_session_sqlite",
                    workspace="shared" if self.store.shared else "own",
                    notes=(NOTE_PUBLIC, NOTE_PUBLIC_CLOCK, NOTE_EVIDENCE),
                    **common,
                )
            return wf.WorkflowStatus(
                mode="local_preview",
                authentication="none",
                tenant_isolation="none",
                storage="local_sqlite",
                notes=(NOTE_LOCAL, NOTE_CLOCK, NOTE_EVIDENCE),
                **common,
            )

        return self._read(work)

    @staticmethod
    def _clock_out(clock: SimulatedClock) -> wf.DemoClock:
        return wf.DemoClock(
            now=clock.now,
            today=clock.today,
            simulated=True,
            dataset_as_of=accounts_of.chosen().as_of,
        )

    def advance_clock(self, request: wf.AdvanceClockRequest) -> wf.DemoClock:
        """Move the simulated date forward by whole days: read and written in one transaction,
        so two moves at once both count, unless they name the day they start from
        (``from_day``): two moves from one day end on the later of their two days. The time of
        day of the last change is kept."""

        def work(connection: sqlite3.Connection) -> wf.DemoClock:
            clock = _clock(connection)
            start = clock.today if request.from_day is None else request.from_day
            if start > clock.today:
                raise WorkflowError(
                    409, "clock_changed", "The simulated date is before the day this move starts."
                )
            if (LAST_SIMULATED_DATE - start).days < request.days:
                raise WorkflowError(
                    422, "clock_limit", "The simulated date cannot move past the contracts' range."
                )
            day = start + timedelta(days=request.days)
            if day <= clock.today:
                return self._clock_out(clock)
            moved = SimulatedClock(day, clock.last)
            _set_meta(connection, SIMULATED_DATE_KEY, moved.today.isoformat())
            return self._clock_out(moved)

        return self._write(work)

    # --- M3: playbooks and tasks ----------------------------------------------------------------

    @staticmethod
    def catalog() -> m3.PlaybookCatalog:
        return m3.catalog_out()

    def account_playbooks(self, account_id: str) -> wf.AccountPlaybooks:
        found = _account(account_id)
        assessment = found.assessment
        matches = playbooks.applicable(assessment)

        def work(connection: sqlite3.Connection) -> wf.AccountPlaybooks:
            freshness = evidence_freshness(assessment.as_of_date, self._today(connection))
            account_id = found.account_id
            # The open task of each playbook, however many tasks the account has: at most one
            # per playbook (the partial unique index), so this is small and always complete.
            open_by_playbook = {
                row["playbook_id"]: row["task_id"]
                for row in connection.execute(
                    "SELECT playbook_id, task_id FROM tasks WHERE account_id = ? "
                    f"AND status IN ({_OPEN_PLACEHOLDERS})",
                    (account_id, *_OPEN_STATUSES),
                )
            }
            total = int(
                connection.execute(
                    "SELECT COUNT(*) FROM tasks WHERE account_id = ?", (account_id,)
                ).fetchone()[0]
            )
            rows = connection.execute(
                "SELECT record FROM tasks WHERE account_id = ? "
                "ORDER BY created_at DESC, task_id DESC LIMIT ?",
                (account_id, wf.MAX_PAGE_SIZE),
            ).fetchall()
            tasks = tuple(_load(m3.RetentionTask, r["record"]) for r in rows)
            return wf.AccountPlaybooks(
                account_id=found.account_id,
                assessed=assessment.assessed,
                level=assessment.level,
                assessment_as_of_date=assessment.as_of_date,
                evidence=freshness,
                applicable=tuple(
                    wf.ApplicablePlaybook(
                        playbook=m3.playbook_out(match.playbook),
                        evidence=m3.task_evidence(match),
                        open_task_id=open_by_playbook.get(match.playbook.playbook_id),
                    )
                    for match in matches
                ),
                tasks=tasks,
                tasks_total=total,
                notes=(m3.NOTE_GUIDANCE, m3.NOTE_MANUAL, m3.NOTE_RULES, NOTE_EVIDENCE),
            )

        return self._read(work)

    def propose(self, request: m3.CreateTaskRequest) -> m3.TaskDetail:
        found = _account(request.account_id)
        self._check_assignee(request.assignee_id)

        def work(connection: sqlite3.Connection) -> m3.TaskDetail:
            now = self._stamp(connection)
            freshness = evidence_freshness(found.assessment.as_of_date, now.date())
            if freshness.stale:
                raise _stale(freshness)
            try:
                proposal = m3.check_proposal(request, found.assessment, now.date())
            except ActionRefused as refused:
                raise _refused(refused) from None
            self._refuse_duplicate(connection, proposal.account_id, proposal.playbook.playbook_id)
            stamp = m3.Stamp(by=PRINCIPAL.member_id, at=now)
            task = m3.RetentionTask(
                task_id=self._new_id(),
                account_id=proposal.account_id,
                playbook=proposal.playbook,
                evidence=proposal.evidence,
                status="proposed",
                assignee_id=proposal.assignee_id,
                due_date=proposal.due_date,
                created=stamp,
                updated_at=now,
            )
            self._insert_task(connection, task)
            self._event(connection, task, "task_proposed", now, to_status="proposed")
            if task.assignee_id is not None:
                self._event(connection, task, "task_assigned", now, assignee=task.assignee_id)
            return self._detail(connection, task)

        return self._write(work)

    @staticmethod
    def _refuse_duplicate(
        connection: sqlite3.Connection, account_id: str, playbook_id: str
    ) -> None:
        if connection.execute(
            f"SELECT 1 FROM tasks WHERE account_id = ? AND playbook_id = ? AND {_IS_OPEN}",
            (account_id, playbook_id),
        ).fetchone():
            raise WorkflowError(
                409,
                "duplicate_open_task",
                "This account already has an open task from this playbook.",
            )

    def _check_assignee(self, assignee: UUID | None) -> None:
        if assignee is not None and assignee not in _ASSIGNEE_IDS:
            raise WorkflowError(
                422, "unknown_assignee", "The assignee is not one of the demo assignees."
            )

    @staticmethod
    def _insert_task(connection: sqlite3.Connection, task: m3.RetentionTask) -> None:
        connection.execute(
            "INSERT INTO tasks (task_id, account_id, playbook_id, status, assignee_id, due_date, "
            "next_call_on, follows, created_at, updated_at, record) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                str(task.task_id),
                task.account_id,
                task.playbook.playbook_id,
                task.status,
                None if task.assignee_id is None else str(task.assignee_id),
                None if task.due_date is None else task.due_date.isoformat(),
                None if task.next_call_on is None else task.next_call_on.isoformat(),
                None if task.follows is None else str(task.follows),
                _iso(task.created.at),
                _iso(task.updated_at),
                _dump(task),
            ),
        )

    @staticmethod
    def _update_task(connection: sqlite3.Connection, task: m3.RetentionTask) -> None:
        connection.execute(
            "UPDATE tasks SET status = ?, assignee_id = ?, next_call_on = ?, updated_at = ?, "
            "record = ? WHERE task_id = ?",
            (
                task.status,
                None if task.assignee_id is None else str(task.assignee_id),
                None if task.next_call_on is None else task.next_call_on.isoformat(),
                _iso(task.updated_at),
                _dump(task),
                str(task.task_id),
            ),
        )

    def _event(
        self,
        connection: sqlite3.Connection,
        task: m3.RetentionTask,
        action: m3.AuditAction,
        at: datetime,
        *,
        from_status: str | None = None,
        to_status: str | None = None,
        assignee: UUID | None = None,
        previous: UUID | None = None,
        reason: str | None = None,
        call: m3.RecordCallRequest | None = None,
        request_id: UUID | None = None,
    ) -> m3.TaskAuditEvent:
        sequence = (
            connection.execute(
                "SELECT COALESCE(MAX(sequence), 0) FROM task_events WHERE task_id = ?",
                (str(task.task_id),),
            ).fetchone()[0]
            + 1
        )
        event = m3.TaskAuditEvent(
            event_id=request_id or self._new_id(),
            task_id=task.task_id,
            sequence=sequence,
            action=action,
            actor_id=PRINCIPAL.member_id,
            occurred_at=at,
            from_status=from_status,
            to_status=to_status,
            assignee_id=assignee,
            previous_assignee_id=previous,
            reason=reason,
            result=None if call is None else call.result,
            said=None if call is None else call.said,
            next_call_on=None if call is None else call.next_call_on,
        )
        self._insert_event(connection, event)
        return event

    @staticmethod
    def _insert_event(connection: sqlite3.Connection, event: m3.TaskAuditEvent) -> None:
        connection.execute(
            "INSERT INTO task_events (event_id, task_id, sequence, record) VALUES (?, ?, ?, ?)",
            (str(event.event_id), str(event.task_id), event.sequence, _dump(event)),
        )

    @staticmethod
    def _seen(connection: sqlite3.Connection, request_id: UUID | None) -> m3.TaskAuditEvent | None:
        """What an earlier request with this ID wrote: its ID is the event's own, so the
        table's key admits it once."""
        if request_id is None:
            return None
        row = connection.execute(
            "SELECT record FROM task_events WHERE event_id = ?", (str(request_id),)
        ).fetchone()
        return None if row is None else _load(m3.TaskAuditEvent, row["record"])

    @staticmethod
    def _task(connection: sqlite3.Connection, task_id: UUID) -> m3.RetentionTask:
        row = connection.execute(
            "SELECT record FROM tasks WHERE task_id = ?", (str(task_id),)
        ).fetchone()
        if row is None:
            raise _not_found("task")
        return _load(m3.RetentionTask, row["record"])

    @staticmethod
    def _tries(connection: sqlite3.Connection, task_id: UUID) -> m3.Tries:
        """How many calls were recorded on the task, and the last one, from its own events."""
        rows = connection.execute(
            "SELECT record FROM task_events WHERE task_id = ? "
            "AND json_extract(record, '$.action') = 'contact_tried' ORDER BY sequence",
            (str(task_id),),
        ).fetchall()
        if not rows:
            return m3.Tries(count=0, last=None)
        last = _load(m3.TaskAuditEvent, rows[-1]["record"])
        return m3.Tries(
            count=len(rows),
            last=m3.LastTry(on=last.occurred_at.date(), result=last.result, said=last.said),
        )

    @classmethod
    def _last_contact(
        cls, connection: sqlite3.Connection, task: m3.RetentionTask
    ) -> m3.LastTry | None:
        """What happened last time: the task's own last try, else the talk it follows."""
        own = cls._tries(connection, task.task_id).last
        if own is not None or task.follows is None:
            return own
        return cls._tries(connection, task.follows).last

    @staticmethod
    def _followed_by(connection: sqlite3.Connection, task_id: UUID) -> m3.NextCall | None:
        row = connection.execute(
            "SELECT record FROM tasks WHERE follows = ? AND status <> 'cancelled' "
            "ORDER BY created_at DESC, task_id LIMIT 1",
            (str(task_id),),
        ).fetchone()
        if row is None:
            return None
        task = _load(m3.RetentionTask, row["record"])
        day = task.next_call_on or task.due_date
        assert day is not None  # a call planned after a talk always has its day
        return m3.NextCall(
            task_id=task.task_id, status=task.status, on=day, assignee_id=task.assignee_id
        )

    @classmethod
    def _detail(cls, connection: sqlite3.Connection, task: m3.RetentionTask) -> m3.TaskDetail:
        current = playbooks.BY_ID[task.playbook.playbook_id]
        if current.version != task.playbook.version:
            raise WorkflowError(
                409, "playbook_version_gone", "The task's playbook version is no longer served."
            )
        return m3.TaskDetail(
            task=task,
            playbook=m3.playbook_out(current),
            next_statuses=lifecycle.next_statuses(task.status),
            tries=cls._tries(connection, task.task_id),
            last_contact=cls._last_contact(connection, task),
            followed_by=cls._followed_by(connection, task.task_id),
            notes=(m3.NOTE_GUIDANCE, m3.NOTE_MANUAL),
        )

    def task(self, task_id: UUID) -> m3.TaskDetail:
        return self._read(lambda c: self._detail(c, self._task(c, task_id)))

    def task_events(self, task_id: UUID, page: int, page_size: int) -> m3.TaskEventPage:
        def work(connection: sqlite3.Connection) -> m3.TaskEventPage:
            self._task(connection, task_id)
            total = connection.execute(
                "SELECT COUNT(*) FROM task_events WHERE task_id = ?", (str(task_id),)
            ).fetchone()[0]
            pages, page_ = _pages(total, page, page_size)
            rows = connection.execute(
                "SELECT record FROM task_events WHERE task_id = ? ORDER BY sequence "
                "LIMIT ? OFFSET ?",
                (str(task_id), page_size, (page_ - 1) * page_size),
            ).fetchall()
            return m3.TaskEventPage(
                task_id=task_id,
                total=total,
                page=page_,
                page_size=page_size,
                pages=pages,
                events=tuple(_load(m3.TaskAuditEvent, r["record"]) for r in rows),
            )

        return self._read(work)

    def events(self, query: m3.EventQuery) -> m3.PeriodEventPage:
        """The events of every task in a period, newest first, and its calls counted whole."""

        def work(connection: sqlite3.Connection) -> m3.PeriodEventPage:
            last = query.last_day or self._today(connection)
            first = query.first_day or last - timedelta(days=EVENT_DAYS - 1)
            source = (
                "FROM task_events AS e JOIN tasks ON tasks.task_id = e.task_id "
                f"WHERE {_EVENT_DAY} BETWEEN :first AND :last"
            )
            period = {"first": first.isoformat(), "last": last.isoformat()}
            found: Counter[tuple[str, str | None]] = Counter()
            for row in connection.execute(
                f"SELECT {_RESULT} AS result, json_extract(e.record, '$.said') AS said, "
                f"COUNT(*) AS n {source} AND {_RESULT} IS NOT NULL GROUP BY result, said",
                period,
            ):
                found[row["result"], row["said"]] = row["n"]
            accounts = connection.execute(
                f"SELECT COUNT(DISTINCT tasks.account_id) {source} AND {_RESULT} = 'talked'",
                period,
            ).fetchone()[0]
            by_result = {
                r: sum(n for (result, _), n in found.items() if result == r)
                for r in m3.CallResultCounts.model_fields
            }
            listed = f"{source} AND {_RESULT} IS NOT NULL" if query.calls_only else source
            total = connection.execute(f"SELECT COUNT(*) {listed}", period).fetchone()[0]
            pages, page = _pages(total, query.page, query.page_size)
            rows = connection.execute(
                f"SELECT e.record, tasks.account_id, {_ASSIGNED_THEN} AS assigned_to {listed} "
                "ORDER BY json_extract(e.record, '$.occurred_at') DESC, e.task_id, "
                "e.sequence DESC LIMIT :limit OFFSET :offset",
                {**period, "limit": query.page_size, "offset": (page - 1) * query.page_size},
            ).fetchall()
            return m3.PeriodEventPage(
                first_day=first,
                last_day=last,
                calls_only=query.calls_only,
                calls=m3.CallCounts(
                    total=sum(by_result.values()),
                    accounts_talked_to=accounts,
                    by_result=m3.CallResultCounts(**by_result),
                    by_said=m3.CustomerSaidCounts(
                        **{s: found["talked", s] for s in m3.CustomerSaidCounts.model_fields}
                    ),
                ),
                total=total,
                page=page,
                page_size=query.page_size,
                pages=pages,
                rows=tuple(
                    m3.PeriodEvent(
                        account_id=r["account_id"],
                        account_name=_name_of(r["account_id"]),
                        assigned_to=None if r["assigned_to"] is None else UUID(r["assigned_to"]),
                        event=_load(m3.TaskAuditEvent, r["record"]),
                    )
                    for r in rows
                ),
            )

        return self._read(work)

    def tasks(self, query: m3.TaskListQuery) -> m3.TaskPage:
        where: list[str] = ["1 = 1"]
        values: dict[str, object] = {}
        if query.status:
            names = [f"status_{n}" for n in range(len(query.status))]
            where.append(f"status IN ({', '.join(f':{n}' for n in names)})")
            values.update(zip(names, query.status, strict=True))
        for column, value in (
            ("account_id", query.account_id),
            ("assignee_id", None if query.assignee_id is None else str(query.assignee_id)),
            ("playbook_id", query.playbook_id),
        ):
            if value is not None:
                where.append(f"{column} = :{column}")
                values[column] = value
        if query.currency is not None:
            where.append("currency_of(account_id) = :currency")
            values["currency"] = query.currency
        for expression, wanted in (
            (_AGREED, query.agreed),
            (_OVERDUE, query.overdue),
            (_TO_CONTINUE, query.to_continue),
        ):
            if wanted is not None:
                where.append(expression if wanted else f"NOT {expression}")
        order = _ORDER[query.sort]
        if query.to_continue:
            order = f"{_NEXT_CALL} DESC, {order}"
        clause = " AND ".join(where)

        def work(connection: sqlite3.Connection) -> m3.TaskPage:
            for name, answer in _OF_THE_ACCOUNT.items():
                connection.create_function(name, 1, answer, deterministic=True)
            params = {**values, **_days(self._today(connection))}
            total = connection.execute(
                f"SELECT COUNT(*) FROM tasks WHERE {clause}", params
            ).fetchone()[0]
            pages, page = _pages(total, query.page, query.page_size)
            rows = connection.execute(
                f"SELECT record, {_AGREED} AS agreed FROM tasks WHERE {clause} ORDER BY {order} "
                "LIMIT :limit OFFSET :offset",
                {**params, "limit": query.page_size, "offset": (page - 1) * query.page_size},
            ).fetchall()
            return m3.TaskPage(
                total=total,
                page=page,
                page_size=query.page_size,
                pages=pages,
                sort=query.sort,
                filters=m3.TaskFilters(
                    **query.model_dump(include=set(m3.TaskFilters.model_fields))
                ),
                rows=tuple(self._row(connection, r) for r in rows),
                notes=(m3.NOTE_GUIDANCE, m3.NOTE_MANUAL),
            )

        return self._read(work)

    @classmethod
    def _row(cls, connection: sqlite3.Connection, row: sqlite3.Row) -> m3.TaskRow:
        task = _load(m3.RetentionTask, row["record"])
        found = accounts_of.chosen().find(task.account_id)
        latest = None if found is None else found.latest
        return m3.TaskRow(
            **task.model_dump(),
            account_name=None if latest is None else latest.account_name,
            mrr=None if latest is None else latest.mrr,
            currency=None if latest is None else latest.currency,
            agreed=bool(row["agreed"]),
            last_contact=cls._last_contact(connection, task),
        )

    def task_counts(self) -> wf.TaskStatusCounts:
        def work(connection: sqlite3.Connection) -> wf.TaskStatusCounts:
            counts = dict.fromkeys(lifecycle.STATUSES, 0)
            for row in connection.execute(
                "SELECT status, COUNT(*) AS n FROM tasks GROUP BY status"
            ):
                counts[row["status"]] = row["n"]
            calls = connection.execute(
                f"SELECT COALESCE(SUM({_AGREED}), 0) AS agreed, "
                f"COALESCE(SUM({_AGREED} AND {_OVERDUE}), 0) AS agreed_overdue, "
                f"COALESCE(SUM({_OVERDUE}), 0) AS overdue, "
                f"COALESCE(SUM({_IS_EXAMPLE}), 0) AS examples FROM tasks",
                _days(self._today(connection)),
            ).fetchone()
            return wf.TaskStatusCounts(
                total=sum(counts.values()),
                agreed=calls["agreed"],
                agreed_overdue=calls["agreed_overdue"],
                overdue=calls["overdue"],
                examples=calls["examples"],
                **counts,
            )

        return self._read(work)

    def assign(self, task_id: UUID, request: m3.AssignTaskRequest) -> m3.TaskDetail:
        self._check_assignee(request.assignee_id)

        def work(connection: sqlite3.Connection) -> m3.TaskDetail:
            task = self._task(connection, task_id)
            current = None if task.assignee_id is None else str(task.assignee_id)
            new = None if request.assignee_id is None else str(request.assignee_id)
            try:
                lifecycle.validate_assignment(task.status, current, new)
            except ActionRefused as refused:
                raise _refused(refused) from None
            now = self._stamp(connection)
            changed = task.model_copy(
                update={"assignee_id": request.assignee_id, "updated_at": now}
            )
            changed = m3.RetentionTask.model_validate(changed.model_dump())
            self._update_task(connection, changed)
            if request.assignee_id is None:
                self._event(connection, changed, "task_unassigned", now, previous=task.assignee_id)
            else:
                self._event(
                    connection,
                    changed,
                    "task_assigned",
                    now,
                    assignee=request.assignee_id,
                    previous=task.assignee_id,
                )
            return self._detail(connection, changed)

        return self._write(work)

    def transition(self, task_id: UUID, request: m3.TransitionTaskRequest) -> m3.TaskDetail:
        def work(connection: sqlite3.Connection) -> m3.TaskDetail:
            task = self._task(connection, task_id)
            try:
                lifecycle.validate_transition(task.status, request.to_status, request.reason)
            except ActionRefused as refused:
                raise _refused(refused) from None
            now = self._stamp(connection)
            changed = self._move(connection, task, request.to_status, now, reason=request.reason)
            return self._detail(connection, changed)

        return self._write(work)

    def _move(
        self,
        connection: sqlite3.Connection,
        task: m3.RetentionTask,
        target: lifecycle.TransitionTarget,
        now: datetime,
        *,
        reason: str | None = None,
        call: m3.RecordCallRequest | None = None,
    ) -> m3.RetentionTask:
        """Write one move the lifecycle has allowed, and its event. ``call`` is the talk that
        completes the task: its note and what was said are the completion's."""
        by = PRINCIPAL.member_id
        stamp = m3.Stamp(by=by, at=now)
        # A next call belongs to a task in progress: closing the task leaves it to the history.
        update: dict[str, object] = {"status": target, "updated_at": now, "next_call_on": None}
        if target == "approved":
            update["approved"] = stamp
        elif target == "in_progress":
            update["started"] = stamp
        elif target == "completed":
            note, said = (reason, None) if call is None else (call.note, call.said)
            update["completed"] = m3.Completion(by=by, at=now, note=note, said=said)
        else:
            assert reason is not None  # the request contract requires it
            update["closed"] = m3.Closure(by=by, at=now, reason=reason)
        changed = m3.RetentionTask.model_validate({**task.model_dump(), **_plain(update)})
        self._update_task(connection, changed)
        self._event(
            connection,
            changed,
            "status_changed",
            now,
            from_status=task.status,
            to_status=target,
            reason=reason,
        )
        return changed

    def record_call(self, task_id: UUID, request: m3.RecordCallRequest) -> m3.TaskDetail:
        """Write down how a call went, in one transaction: the try, an event of its own, and
        what follows from it. An approved task starts by it; a talk completes the task;
        without a talk it stays in progress and keeps the day of the next call. A request sent
        again under its own ID writes nothing, whatever has happened to the task since."""

        def work(connection: sqlite3.Connection) -> m3.TaskDetail:
            task = self._task(connection, task_id)
            if (seen := self._seen(connection, request.request_id)) is not None:
                asked = (request.result, request.said, request.next_call_on, request.note)
                if (seen.task_id, seen.action) != (task_id, "contact_tried") or asked != (
                    seen.result,
                    seen.said,
                    seen.next_call_on,
                    seen.reason,
                ):
                    raise _reused()
                return self._detail(connection, task)
            try:
                lifecycle.validate_call_status(task.status)
                lifecycle.validate_call(
                    request.result, request.said, request.next_call_on, self._today(connection)
                )
            except ActionRefused as refused:
                raise _refused(refused) from None
            if task.status == "approved":
                task = self._move(connection, task, "in_progress", self._stamp(connection))
            now = self._stamp(connection)
            if request.result != "talked":
                task = m3.RetentionTask.model_validate(
                    {
                        **task.model_dump(),
                        "next_call_on": request.next_call_on,
                        "updated_at": now,
                    }
                )
                self._update_task(connection, task)
            self._event(
                connection,
                task,
                "contact_tried",
                now,
                reason=request.note,
                call=request,
                request_id=request.request_id,
            )
            if request.result == "talked":
                task = self._move(
                    connection, task, "completed", self._stamp(connection), call=request
                )
            return self._detail(connection, task)

        return self._write(work)

    def plan_next_call(self, task_id: UUID, request: m3.PlanNextCallRequest) -> m3.TaskDetail:
        """The next call after the talk that completed ``task_id``: a task of its own that
        follows it, with its playbook and its evidence as recorded, already approved. Sent
        again under its own ID, the answer is the task it made the first time."""
        self._check_assignee(request.assignee_id)

        def work(connection: sqlite3.Connection) -> m3.TaskDetail:
            talk = self._task(connection, task_id)
            if (seen := self._seen(connection, request.request_id)) is not None:
                made = self._task(connection, seen.task_id)
                if (
                    seen.action,
                    made.follows,
                    made.due_date,
                    self._first_assignee(connection, made),
                ) != (
                    "task_proposed",
                    task_id,
                    request.due_date,
                    request.assignee_id,
                ):
                    raise _reused()
                return self._detail(connection, made)
            said = None if talk.completed is None else talk.completed.said
            account = _account(talk.account_id).latest
            try:
                lifecycle.validate_next_call(talk.status, said, account.status)
                lifecycle.validate_next_day(request.due_date, self._today(connection))
            except ActionRefused as refused:
                raise _refused(refused) from None
            self._refuse_duplicate(connection, talk.account_id, talk.playbook.playbook_id)
            by = PRINCIPAL.member_id
            created, approved = self._stamp(connection), self._stamp(connection)
            task = m3.RetentionTask(
                task_id=self._new_id(),
                account_id=talk.account_id,
                playbook=talk.playbook,
                evidence=talk.evidence,
                status="approved",
                assignee_id=request.assignee_id,
                due_date=request.due_date,
                follows=talk.task_id,
                created=m3.Stamp(by=by, at=created),
                approved=m3.Stamp(by=by, at=approved),
                updated_at=approved,
            )
            self._insert_task(connection, task)
            self._event(
                connection,
                task,
                "task_proposed",
                created,
                to_status="proposed",
                request_id=request.request_id,
            )
            if task.assignee_id is not None:
                self._event(connection, task, "task_assigned", created, assignee=task.assignee_id)
            self._event(
                connection,
                task,
                "status_changed",
                approved,
                from_status="proposed",
                to_status="approved",
            )
            return self._detail(connection, task)

        return self._write(work)

    @staticmethod
    def _first_assignee(connection: sqlite3.Connection, task: m3.RetentionTask) -> UUID | None:
        """Who a planned call was given to when it was made: its second event, if that names one."""
        row = connection.execute(
            "SELECT record FROM task_events WHERE task_id = ? AND sequence = 2",
            (str(task.task_id),),
        ).fetchone()
        return None if row is None else _load(m3.TaskAuditEvent, row["record"]).assignee_id

    @staticmethod
    def _same_accounts(connection: sqlite3.Connection) -> None:
        """Refuse a workspace made with another set of accounts: its tasks and outcomes name
        accounts these are not. Nothing of it is changed."""
        if _meta(connection, _SCENARIO_KEY) is None:
            return  # nothing was put into it yet
        if (_meta(connection, _ACCOUNTS_KEY) or accounts_of.GENERATED) != accounts_of.chosen().mark:
            raise WorkflowError(409, "other_accounts", OTHER_ACCOUNTS, _RESET)

    def _read[R](self, work: Callable[[sqlite3.Connection], R]) -> R:
        def checked(connection: sqlite3.Connection) -> R:
            self._same_accounts(connection)
            return work(connection)

        return self.store.read(checked)

    def _write[R](self, work: Callable[[sqlite3.Connection], R]) -> R:
        """A write whose contract violations are refusals, never a 500 or a half-written change."""

        def checked(connection: sqlite3.Connection) -> R:
            self._same_accounts(connection)
            return work(connection)

        try:
            return self.store.write(checked)
        except ValidationError as error:
            raise _invalid(error, "The change would break a recorded contract.") from None
        except sqlite3.IntegrityError:
            raise WorkflowError(
                409, "conflict", "The change conflicts with a record that already exists."
            ) from None

    # --- M4: outcomes and metrics ---------------------------------------------------------------

    def record_outcomes(self, request: m4.OutcomeImportRequest) -> wf.OutcomeImportResult:
        """Record what a person submitted, as ``manual_import``; all of it or none."""
        unknown = [
            f"outcome {n}: no synthetic demo account with that ID"
            for n, o in enumerate(request.outcomes, start=1)
            if accounts_of.chosen().find(o.account_id) is None
        ]
        if unknown:
            raise WorkflowError(
                422, "unknown_account", "Outcomes are recorded for demo accounts only.", unknown
            )
        if contradictions := [
            f"outcome {n}: {problem}"
            for n, o in enumerate(request.outcomes, start=1)
            if (problem := _contradicts_snapshots(o))
        ]:
            raise WorkflowError(
                422,
                "contradicts_snapshot",
                "An outcome contradicts the demo account's own snapshots.",
                contradictions,
            )

        def work(connection: sqlite3.Connection) -> wf.OutcomeImportResult:
            now = self._stamp(connection)
            recorded = self._record(connection, request.outcomes, "manual_import", now)
            return wf.OutcomeImportResult(recorded=tuple(recorded))

        return self._write(work)

    def _record(
        self,
        connection: sqlite3.Connection,
        facts: Iterable[m4.OutcomeSubmission],
        source: m4.SourceSystem,
        now: datetime,
    ) -> list[m4.AccountOutcome]:
        problems: list[str] = []
        outcomes: list[m4.AccountOutcome] = []
        assignments = self._assignments_by_account(connection)
        for n, fact in enumerate(facts, start=1):
            if fact.observed_on > now.date():
                problems.append(f"outcome {n}: observed_on is after today's date in the preview")
                continue
            if connection.execute(
                "SELECT 1 FROM known_outcomes WHERE account_id = ? AND window_start = ? AND window_end = ?",
                (fact.account_id, fact.window_start.isoformat(), fact.window_end.isoformat()),
            ).fetchone():
                problems.append(
                    f"outcome {n}: this account and measurement window already have an outcome"
                )
                continue
            outcome = m4.AccountOutcome(
                **fact.model_dump(),
                outcome_id=self._new_id(),
                provenance=m4.OutcomeProvenance(
                    source_system=source, recorded=m3.Stamp(by=PRINCIPAL.member_id, at=now)
                ),
            )
            for definition, assignment in assignments.get(fact.account_id, ()):
                if analysis.outcome_window(definition, assignment) == (
                    fact.window_start,
                    fact.window_end,
                ) and (mismatch := analysis.baseline_mismatch(assignment, outcome)):
                    problems.append(
                        f"outcome {n}: {mismatch[1]} (experiment assignment of this window)"
                    )
            outcomes.append(outcome)
        if problems:
            raise WorkflowError(422, "outcomes_refused", "No outcome was recorded.", problems)
        for outcome in outcomes:
            self._insert_outcome(connection, outcome)
        return outcomes

    @staticmethod
    def _insert_outcome(connection: sqlite3.Connection, outcome: m4.AccountOutcome) -> None:
        connection.execute(
            "INSERT INTO outcomes (outcome_id, account_id, window_start, window_end, "
            "source_system, recorded_at, record) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                str(outcome.outcome_id),
                outcome.account_id,
                outcome.window_start.isoformat(),
                outcome.window_end.isoformat(),
                outcome.provenance.source_system,
                _iso(outcome.provenance.recorded.at),
                _dump(outcome),
            ),
        )

    @staticmethod
    def _insert_correction(
        connection: sqlite3.Connection, correction: m4.OutcomeCorrection
    ) -> None:
        connection.execute(
            "INSERT INTO outcome_corrections (correction_id, outcome_id, sequence, "
            "source_system, recorded_at, record) VALUES (?, ?, ?, ?, ?, ?)",
            (
                str(correction.correction_id),
                str(correction.outcome_id),
                correction.sequence,
                correction.provenance.source_system,
                _iso(correction.provenance.recorded.at),
                _dump(correction),
            ),
        )

    @staticmethod
    def _recorded(
        connection: sqlite3.Connection,
        as_of: date,
        rest: str = "",
        params: Sequence[object] = (),
    ) -> list[tuple[m4.AccountOutcome, m4.OutcomeCorrection | None]]:
        """Each outcome's first record with the correction that counts on ``as_of``."""
        return [
            (
                _load(m4.AccountOutcome, r["record"]),
                None if r["correction"] is None else _load(m4.OutcomeCorrection, r["correction"]),
            )
            for r in connection.execute(
                f"SELECT o.record, c.record AS correction FROM {_OUTCOMES} {rest}",
                (as_of.isoformat(), *params),
            )
        ]

    @classmethod
    def _all_outcomes(
        cls, connection: sqlite3.Connection, as_of: date = date.max
    ) -> list[m4.AccountOutcome]:
        """Every outcome as it counts on ``as_of``: a correction written later is not seen.

        The data's own are read once and kept (``AccountSet.outcomes``); only what the
        workspace holds is read again. A record is in the workspace when a person wrote it,
        or wrote a correction or a link beside it (``_own``)."""
        held = [
            m4.corrected(*pair)
            for pair in cls._recorded(connection, as_of, "WHERE o.written > 0 ORDER BY o.written")
        ]
        if not (given := accounts_of.chosen().outcomes()):
            return held
        ids = {o.outcome_id for o in held}
        return [o for o in given if o.outcome_id not in ids] + held

    @staticmethod
    def _own(connection: sqlite3.Connection, outcome_id: UUID) -> None:
        """Take the data's own record into the workspace, as it stands, before something is
        written about it: a correction and a link belong to a record of the same file."""
        connection.execute(
            "INSERT INTO outcomes (outcome_id, account_id, window_start, window_end, "
            "source_system, recorded_at, record) SELECT outcome_id, account_id, window_start, "
            "window_end, source_system, recorded_at, record FROM known_outcomes "
            "WHERE outcome_id = ? AND written = 0",
            (str(outcome_id),),
        )

    def outcomes(self, filters: wf.OutcomeFilters, page: int, page_size: int) -> wf.OutcomePage:
        where, params = ["1 = 1"], []
        for column, value in (
            ("o.account_id", filters.account_id),
            (_OUTCOME_SOURCE, filters.source_system),
            (
                "o.window_start",
                None if filters.window_start is None else filters.window_start.isoformat(),
            ),
            (
                "o.window_end",
                None if filters.window_end is None else filters.window_end.isoformat(),
            ),
        ):
            if value is not None:
                where.append(f"{column} = ?")
                params.append(value)
        clause = " AND ".join(where)

        def work(connection: sqlite3.Connection) -> wf.OutcomePage:
            total = connection.execute(
                f"SELECT COUNT(*) FROM {_OUTCOMES} WHERE {clause}",
                [date.max.isoformat(), *params],
            ).fetchone()[0]
            pages, page_ = _pages(total, page, page_size)
            found = self._recorded(
                connection,
                date.max,
                f"WHERE {clause} ORDER BY o.window_end DESC, o.account_id LIMIT ? OFFSET ?",
                [*params, page_size, (page_ - 1) * page_size],
            )
            return wf.OutcomePage(
                total=total,
                page=page_,
                page_size=page_size,
                pages=pages,
                filters=filters,
                rows=tuple(self._outcome_row(m4.corrected(*pair)) for pair in found),
                first_records=tuple(first for first, fix in found if fix is not None),
                corrections=tuple(
                    correction
                    for first, fix in found
                    if fix is not None
                    for correction in self._corrections(connection, first.outcome_id)
                ),
                notes=(
                    retention_metrics.NOTE_RECORDED,
                    NOTE_MANUAL_OUTCOMES,
                    NOTE_SYNTHETIC_OUTCOMES,
                ),
            )

        return self._read(work)

    @staticmethod
    def _outcome_row(outcome: m4.AccountOutcome) -> wf.OutcomeRow:
        return wf.OutcomeRow(**outcome.model_dump(), account_name=_name_of(outcome.account_id))

    @staticmethod
    def _corrections(
        connection: sqlite3.Connection, outcome_id: UUID
    ) -> tuple[m4.OutcomeCorrection, ...]:
        """Every correction of one outcome, in the order they were written."""
        return tuple(
            _load(m4.OutcomeCorrection, r["record"])
            for r in connection.execute(
                "SELECT record FROM outcome_corrections WHERE outcome_id = ? ORDER BY sequence",
                (str(outcome_id),),
            )
        )

    def correct_outcome(self, outcome_id: UUID, request: m4.CorrectOutcomeRequest) -> wf.OutcomeRow:
        """Put right what a recorded outcome says, with the reason, as ``manual_import``.

        A further record: the first one and every correction before it stay. It is written
        today, so a measure of an earlier day is what it was. Any recorded outcome can be
        corrected, whatever its source, and by the same answers and refusals whether or not
        its account is in an experiment: neither says so. A request that did not see the last
        correction is refused; one sent again under its own ID writes nothing.
        """

        def work(connection: sqlite3.Connection) -> wf.OutcomeRow:
            outcome = self._outcome(connection, outcome_id)
            written = self._corrections(connection, outcome_id)
            seen = next((c for c in written if c.correction_id == request.request_id), None)
            if seen is not None:
                if (seen.sequence - 1, seen.status, seen.ending_mrr, seen.reason) != (
                    request.corrections_seen,
                    request.status,
                    request.ending_mrr,
                    request.reason,
                ):
                    raise _reused()
                return self._outcome_row(outcome)
            if self._found_by(connection, request.request_id) is not None:
                raise _reused()
            if request.corrections_seen != len(written):
                raise WorkflowError(
                    409,
                    "outcome_changed",
                    "This outcome was corrected since it was read: read it again first.",
                )
            if (outcome.status, outcome.ending_mrr) == (request.status, request.ending_mrr):
                raise WorkflowError(
                    422, "nothing_to_correct", "The outcome already says this, with this MRR."
                )
            now = self._stamp(connection)
            correction = m4.OutcomeCorrection(
                correction_id=request.request_id,
                outcome_id=outcome_id,
                sequence=len(written) + 1,
                status=request.status,
                ending_mrr=request.ending_mrr,
                observed_on=now.date(),
                provenance=m4.OutcomeProvenance(
                    source_system="manual_import",
                    recorded=m3.Stamp(by=PRINCIPAL.member_id, at=now),
                ),
                reason=request.reason,
            )
            fixed = m4.corrected(outcome, correction)
            self._own(connection, outcome_id)
            self._insert_correction(connection, correction)
            return self._outcome_row(fixed)

        return self._write(work)

    def outcome_windows(self) -> wf.OutcomeWindows:
        def work(connection: sqlite3.Connection) -> wf.OutcomeWindows:
            rows = connection.execute(
                "SELECT window_start, window_end, COUNT(*) AS n, "
                f"SUM({_OUTCOME_SOURCE} = 'synthetic_demo') AS synthetic, "
                f"SUM({_OUTCOME_SOURCE} = 'manual_import') AS manual "
                f"FROM {_OUTCOMES} GROUP BY window_start, window_end "
                f"ORDER BY window_end DESC, window_start DESC LIMIT {wf.MAX_WINDOWS_LISTED}",
                (date.max.isoformat(),),
            ).fetchall()
            total = connection.execute(
                "SELECT COUNT(*) FROM (SELECT 1 FROM known_outcomes GROUP BY window_start, window_end)"
            ).fetchone()[0]
            return wf.OutcomeWindows(
                total=total,
                windows=tuple(
                    wf.OutcomeWindow(
                        window_start=date.fromisoformat(r["window_start"]),
                        window_end=date.fromisoformat(r["window_end"]),
                        records=r["n"],
                        synthetic_demo=r["synthetic"],
                        manual_import=r["manual"],
                    )
                    for r in rows
                ),
            )

        return self._read(work)

    def metrics(self, query: m4.RetentionMetricsQuery) -> m4.RetentionMetrics:
        try:
            window = m4.MeasurementWindow(start=query.window_start, end=query.window_end)
        except ValidationError as error:
            raise _invalid(error, "The measurement window is not valid.") from None

        def work(connection: sqlite3.Connection) -> list[m4.AccountOutcome]:
            self._check_as_of(connection, query.as_of)
            return self._all_outcomes(connection, query.as_of)

        outcomes = self._read(work)
        return retention_metrics.retention_metrics(outcomes, window, query.as_of)

    def _check_as_of(self, connection: sqlite3.Connection, as_of: date) -> None:
        """Refuse a measurement date after the simulated date: what follows it is not known yet,
        so a window that has not matured is never counted as missing."""
        today = self._today(connection)
        if as_of > today:
            raise WorkflowError(
                422,
                "as_of_after_today",
                f"The measurement date {as_of} is after the workflow's date {today}: outcomes "
                "after it are not known yet.",
            )

    def coverage(self, query: m4.RetentionMetricsQuery) -> m4.MeasurementCoverage:
        return self.metrics(query).coverage

    # --- M4: experiments ------------------------------------------------------------------------

    def create_experiment(
        self, request: ex.CreateExperimentRequest, experiment_id: UUID | None = None
    ) -> wf.ExperimentDetail:
        """Record version 1 of a new experiment, or the next version of ``experiment_id``.

        A new experiment's name is its own: a second experiment of the same name (a double
        submit, say) is refused. A revision names the version it changes; it is refused if a
        newer version exists, or if it changes nothing.
        """

        def work(connection: sqlite3.Connection) -> wf.ExperimentDetail:
            if experiment_id is None:
                wanted = request.name.strip().casefold()
                for row in connection.execute(
                    "SELECT e.record FROM experiments e WHERE e.version = "
                    "(SELECT MAX(version) FROM experiments WHERE experiment_id = e.experiment_id)"
                ):
                    if _load(ex.ExperimentDefinition, row["record"]).name.strip().casefold() == (
                        wanted
                    ):
                        raise WorkflowError(
                            409,
                            "experiment_exists",
                            "An experiment of that name exists. Revise it as a new version, "
                            "or give this one another name.",
                        )
                target, version = self._new_id(), 1
            else:
                latest_row = connection.execute(
                    "SELECT record FROM experiments WHERE experiment_id = ? "
                    "ORDER BY version DESC LIMIT 1",
                    (str(experiment_id),),
                ).fetchone()
                if latest_row is None:
                    raise _not_found("experiment")
                latest = _load(ex.ExperimentDefinition, latest_row["record"])
                based_on = getattr(request, "base_version", latest.version)
                if based_on != latest.version:
                    raise WorkflowError(
                        409,
                        "version_conflict",
                        f"Version {latest.version} is the newest; the revision was based on "
                        f"version {based_on}. Read the newest version and revise it.",
                    )
                if request.design() == latest.model_dump(include=set(request.design())):
                    raise WorkflowError(
                        422,
                        "unchanged_design",
                        "The design is the same as the newest version's; nothing to record.",
                    )
                target, version = experiment_id, latest.version + 1
            now = self._stamp(connection)
            if request.enrollment_start < now.date():
                raise WorkflowError(
                    422,
                    "enrollment_start_in_past",
                    "An experiment is declared before its enrollment starts: the enrollment "
                    "start cannot be before today's date in the preview.",
                )
            definition = ex.ExperimentDefinition(
                **request.design(),
                experiment_id=target,
                version=version,
                created=m3.Stamp(by=PRINCIPAL.member_id, at=now),
            )
            self._insert_experiment(connection, definition)
            return self._experiment_detail(connection, target)

        return self._write(work)

    @staticmethod
    def _insert_experiment(
        connection: sqlite3.Connection, definition: ex.ExperimentDefinition
    ) -> None:
        connection.execute(
            "INSERT INTO experiments (experiment_id, version, created_at, record) VALUES (?, ?, ?, ?)",
            (
                str(definition.experiment_id),
                definition.version,
                _iso(definition.created.at),
                _dump(definition),
            ),
        )

    @staticmethod
    def _definition(
        connection: sqlite3.Connection, experiment_id: UUID, version: int
    ) -> ex.ExperimentDefinition:
        row = connection.execute(
            "SELECT record FROM experiments WHERE experiment_id = ? AND version = ?",
            (str(experiment_id), version),
        ).fetchone()
        if row is None:
            raise _not_found("experiment version")
        return _load(ex.ExperimentDefinition, row["record"])

    @staticmethod
    def _assignments(
        connection: sqlite3.Connection, definition: ex.ExperimentDefinition
    ) -> list[ex.ExperimentAssignment]:
        return [
            _load(ex.ExperimentAssignment, r["record"])
            for r in connection.execute(
                "SELECT record FROM assignments WHERE experiment_id = ? AND experiment_version = ? "
                "ORDER BY assigned_at, account_id",
                (str(definition.experiment_id), definition.version),
            )
        ]

    def _assignments_by_account(
        self, connection: sqlite3.Connection, accounts: Sequence[str] | None = None
    ) -> dict[str, list[tuple[ex.ExperimentDefinition, ex.ExperimentAssignment]]]:
        """Every assignment of every experiment and version, by account (or of ``accounts``)."""
        definitions = {
            (r["experiment_id"], r["version"]): _load(ex.ExperimentDefinition, r["record"])
            for r in connection.execute("SELECT experiment_id, version, record FROM experiments")
        }
        sql, params = "SELECT experiment_id, experiment_version, record FROM assignments", []
        if accounts is not None:
            sql += f" WHERE account_id IN ({', '.join('?' * len(accounts))})"
            params = list(accounts)
        found: dict[str, list[tuple[ex.ExperimentDefinition, ex.ExperimentAssignment]]] = {}
        for r in connection.execute(sql, params):
            assignment = _load(ex.ExperimentAssignment, r["record"])
            definition = definitions[(r["experiment_id"], r["experiment_version"])]
            found.setdefault(assignment.account_id, []).append((definition, assignment))
        return found

    def _windows(
        self, connection: sqlite3.Connection, accounts: Sequence[str] | None = None
    ) -> dict[str, list[tuple[date, date]]]:
        """Each account's outcome windows, from every experiment and version it was assigned in."""
        return {
            account: [analysis.outcome_window(d, a) for d, a in pairs]
            for account, pairs in self._assignments_by_account(connection, accounts).items()
        }

    def _summary(
        self, connection: sqlite3.Connection, definition: ex.ExperimentDefinition
    ) -> wf.ExperimentVersionSummary:
        arms = dict(
            connection.execute(
                "SELECT arm, COUNT(*) FROM assignments WHERE experiment_id = ? AND "
                "experiment_version = ? GROUP BY arm",
                (str(definition.experiment_id), definition.version),
            ).fetchall()
        )
        control, treatment = arms.get("control", 0), arms.get("treatment", 0)
        return wf.ExperimentVersionSummary(
            definition=definition,
            assigned=control + treatment,
            control=control,
            treatment=treatment,
        )

    def _experiment_detail(
        self, connection: sqlite3.Connection, experiment_id: UUID
    ) -> wf.ExperimentDetail:
        rows = connection.execute(
            "SELECT record FROM experiments WHERE experiment_id = ? ORDER BY version",
            (str(experiment_id),),
        ).fetchall()
        if not rows:
            raise _not_found("experiment")
        return wf.ExperimentDetail(
            experiment_id=experiment_id,
            versions=tuple(
                self._summary(connection, _load(ex.ExperimentDefinition, r["record"])) for r in rows
            ),
            notes=(NOTE_EXPERIMENT, ex.DESCRIPTIVE_STATEMENT),
        )

    def experiment(self, experiment_id: UUID) -> wf.ExperimentDetail:
        return self._read(lambda c: self._experiment_detail(c, experiment_id))

    def experiments(self) -> wf.ExperimentOverview:
        def work(connection: sqlite3.Connection) -> wf.ExperimentOverview:
            rows = connection.execute(
                "SELECT e.record FROM experiments e JOIN (SELECT experiment_id, MAX(version) AS v "
                "FROM experiments GROUP BY experiment_id) newest "
                "ON e.experiment_id = newest.experiment_id AND e.version = newest.v "
                f"ORDER BY e.created_at DESC LIMIT {ex.MAX_EXPERIMENTS_LISTED}"
            ).fetchall()
            total = connection.execute(
                "SELECT COUNT(DISTINCT experiment_id) FROM experiments"
            ).fetchone()[0]
            return wf.ExperimentOverview(
                total=total,
                experiments=tuple(
                    self._summary(connection, _load(ex.ExperimentDefinition, r["record"]))
                    for r in rows
                ),
            )

        return self._read(work)

    def eligible_accounts(
        self, experiment_id: UUID, version: int, page: int, page_size: int
    ) -> wf.EligibleAccountPage:
        """The accounts this version may enroll on the simulated date, under ``enroll``'s rules:
        paying, not in this version, no overlapping assignment elsewhere, evidence not stale."""

        def work(connection: sqlite3.Connection) -> wf.EligibleAccountPage:
            definition = self._definition(connection, experiment_id, version)
            today = self._today(connection)
            newest = connection.execute(
                "SELECT MAX(version) FROM experiments WHERE experiment_id = ?",
                (str(experiment_id),),
            ).fetchone()[0]
            here = {a.account_id for a in self._assignments(connection, definition)}
            windows = self._windows(connection)
            end = today + timedelta(days=definition.outcome_window_days)
            found = self._eligible_page(here, windows, today, end, page, page_size)
            if closed := _enrollment_closed(definition, newest, today):
                # Nobody can be enrolled into this version now: no account is offered.
                return found.model_copy(
                    update={"total": 0, "page": 1, "pages": 1, "rows": (), "closed": closed}
                )
            return found

        return self._read(work)

    @staticmethod
    def _eligible_page(
        here: set[str],
        windows: dict[str, list[tuple[date, date]]],
        today: date,
        end: date,
        page: int,
        page_size: int,
    ) -> wf.EligibleAccountPage:
        shown = accounts_of.chosen()
        paying = shown.paying()
        overlapping = {
            account_id
            for account_id in windows.keys() - here
            if _overlaps(windows[account_id], today, end)
        }
        free = [a for a in paying if a not in here and a not in overlapping]
        excluded = Counter(
            "already_in_this_version" if a in here else "overlapping_assignment"
            for a in paying
            if a in here or a in overlapping
        )
        # The accounts' snapshots are of one date, so their age is one too.
        freshness = evidence_freshness(shown.as_of, today)
        if freshness.stale:
            excluded["stale_assessment"], free = len(free), []
        pages, page_ = _pages(len(free), page, page_size)
        start = (page_ - 1) * page_size
        rows = []
        for account_id in free[start : start + page_size]:
            latest = _account(account_id).latest
            rows.append(
                wf.EligibleAccount(
                    account_id=account_id,
                    account_name=latest.account_name,
                    snapshot_date=latest.as_of_date,
                    snapshot_age_days=freshness.age_days,
                    baseline_mrr=latest.mrr,
                    currency=latest.currency,
                )
            )
        return wf.EligibleAccountPage(
            total=len(free),
            page=page_,
            page_size=page_size,
            pages=pages,
            rows=tuple(rows),
            excluded=wf.EligibilityExclusions(
                not_paying=shown.dataset().accounts - len(paying),
                already_in_this_version=excluded["already_in_this_version"],
                overlapping_assignment=excluded["overlapping_assignment"],
                stale_assessment=excluded["stale_assessment"],
            ),
            max_evidence_age_days=MAX_EVIDENCE_AGE_DAYS,
            notes=(NOTE_ELIGIBLE,),
        )

    def enroll(
        self, experiment_id: UUID, version: int, request: wf.EnrollAccountsRequest
    ) -> wf.EnrollmentResult:
        """Assign every named account to an arm at random, or none of them."""
        accounts = {}
        problems = []
        for account_id in request.account_ids:
            found = accounts_of.chosen().find(account_id)
            if found is None:
                problems.append(f"{account_id}: no synthetic demo account with that ID")
                continue
            try:
                accounts[account_id] = ex.eligibility_evidence(found.latest)
            except ValidationError:
                problems.append(
                    f"{account_id}: not eligible: its baseline snapshot does not show MRR above zero"
                )
        if problems:
            raise WorkflowError(422, "not_eligible", "No account was enrolled.", problems)

        def work(connection: sqlite3.Connection) -> wf.EnrollmentResult:
            definition = self._definition(connection, experiment_id, version)
            newest = connection.execute(
                "SELECT MAX(version) FROM experiments WHERE experiment_id = ?",
                (str(experiment_id),),
            ).fetchone()[0]
            now = self._stamp(connection)
            today = now.date()
            if closed := _enrollment_closed(definition, newest, today):
                raise WorkflowError(422, closed, _ENROLLMENT_CLOSED[closed])
            enrolled = {a.account_id for a in self._assignments(connection, definition)}
            if repeated := [a for a in request.account_ids if a in enrolled]:
                raise WorkflowError(
                    409,
                    "already_enrolled",
                    "No account was enrolled: some are already in this experiment version.",
                    [f"{a}: already enrolled" for a in repeated],
                )
            # Every experiment and version, read under this transaction's write lock: a
            # concurrent enrollment either committed before (and is seen) or waits.
            windows = self._windows(connection, request.account_ids)
            end = today + timedelta(days=definition.outcome_window_days)
            if elsewhere := [
                a for a in request.account_ids if _overlaps(windows.get(a, ()), today, end)
            ]:
                raise WorkflowError(
                    409,
                    "enrolled_elsewhere",
                    "No account was enrolled: some already have an experiment assignment whose "
                    "outcome window overlaps this one.",
                    [f"{a}: an overlapping experiment assignment exists" for a in elsewhere],
                )
            stale = {
                a: freshness
                for a in request.account_ids
                if (freshness := evidence_freshness(accounts[a].snapshot_date, today)).stale
            }
            if stale:
                first = next(iter(stale.values()))
                raise _stale(
                    first,
                    [
                        f"{a}: its baseline snapshot of {f.as_of_date} is {f.age_days} days old"
                        for a, f in stale.items()
                    ],
                )
            made = tuple(
                self._assign(connection, definition, accounts[a], now) for a in request.account_ids
            )
            analysis.check_assignments(definition, self._assignments(connection, definition))
            return wf.EnrollmentResult(assignments=made)

        return self._write(work)

    def _assign(
        self,
        connection: sqlite3.Connection,
        definition: ex.ExperimentDefinition,
        evidence: ex.EligibilityEvidence,
        at: datetime,
    ) -> ex.ExperimentAssignment:
        arm = (
            "control"
            if self._rng.randrange(100) < definition.allocation("control")
            else "treatment"
        )
        assignment = ex.ExperimentAssignment(
            assignment_id=self._new_id(),
            experiment_id=definition.experiment_id,
            experiment_version=definition.version,
            account_id=evidence.account_id,
            arm=arm,
            assigned_at=at,
            assignment_method="server_randomized",
            eligibility=evidence,
        )
        self._insert_assignment(connection, assignment)
        return assignment

    @staticmethod
    def _insert_assignment(
        connection: sqlite3.Connection, assignment: ex.ExperimentAssignment
    ) -> None:
        connection.execute(
            "INSERT INTO assignments (assignment_id, experiment_id, experiment_version, account_id, "
            "arm, assigned_at, record) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                str(assignment.assignment_id),
                str(assignment.experiment_id),
                assignment.experiment_version,
                assignment.account_id,
                assignment.arm,
                _iso(assignment.assigned_at),
                _dump(assignment),
            ),
        )

    def assignments(
        self, experiment_id: UUID, version: int, page: int, page_size: int
    ) -> wf.AssignmentPage:
        def work(connection: sqlite3.Connection) -> wf.AssignmentPage:
            definition = self._definition(connection, experiment_id, version)
            found = self._assignments(connection, definition)
            pages, page_ = _pages(len(found), page, page_size)
            start = (page_ - 1) * page_size
            return wf.AssignmentPage(
                total=len(found),
                page=page_,
                page_size=page_size,
                pages=pages,
                rows=tuple(found[start : start + page_size]),
            )

        return self._read(work)

    def experiment_outcomes(self, experiment_id: UUID, version: int) -> wf.ExperimentOutcomeLinks:
        def work(connection: sqlite3.Connection) -> wf.ExperimentOutcomeLinks:
            definition = self._definition(connection, experiment_id, version)
            found = self._assignments(connection, definition)
            by_key = {o.key: o for o in self._all_outcomes(connection)}
            links = []
            for assignment in found:
                start, end = analysis.outcome_window(definition, assignment)
                outcome = by_key.get((assignment.account_id, start, end))
                if outcome is not None:
                    try:
                        links.append(analysis.link_outcome(definition, assignment, outcome))
                    except ActionRefused as refused:
                        raise _refused(refused) from None
            return wf.ExperimentOutcomeLinks(
                links=tuple(links), assignments=len(found), without_outcome=len(found) - len(links)
            )

        return self._read(work)

    def analyze(self, experiment_id: UUID, version: int, as_of: date) -> ex.ExperimentAnalysis:
        def work(connection: sqlite3.Connection) -> ex.ExperimentAnalysis:
            definition = self._definition(connection, experiment_id, version)
            self._check_as_of(connection, as_of)
            found = self._assignments(connection, definition)
            if late := [a for a in found if a.assigned_on > as_of]:
                raise WorkflowError(
                    422,
                    "as_of_before_assignment",
                    f"as_of is before {len(late)} assignment(s) were made; choose a later date.",
                )
            windows = {(a.account_id, *analysis.outcome_window(definition, a)) for a in found}
            outcomes = [o for o in self._all_outcomes(connection, as_of) if o.key in windows]
            return analysis.analyze(definition, found, outcomes, as_of)

        return self._read(work)

    # --- the accounts without a known outcome, whichever arm they are in ---

    def _newest_only(
        self, connection: sqlite3.Connection, experiment_id: UUID, version: int
    ) -> ex.ExperimentDefinition:
        definition = self._definition(connection, experiment_id, version)
        newest = connection.execute(
            "SELECT MAX(version) FROM experiments WHERE experiment_id = ?", (str(experiment_id),)
        ).fetchone()[0]
        if version != newest:
            raise WorkflowError(
                422,
                "version_read_only",
                "A newer version of this experiment was declared, so this one changes no more.",
            )
        return definition

    def _not_known(
        self, connection: sqlite3.Connection, definition: ex.ExperimentDefinition
    ) -> list[tuple[ex.ExperimentAssignment, tuple[date, date], m4.AccountOutcome | None]]:
        """The accounts whose window has ended and whose outcome is not known, by account ID:
        recorded as unknown (then with that record) or not recorded at all."""
        today = self._today(connection)
        outcomes = {o.key: o for o in self._all_outcomes(connection)}
        found = []
        for assignment in self._assignments(connection, definition):
            window = analysis.outcome_window(definition, assignment)
            outcome = outcomes.get((assignment.account_id, *window))
            if window[1] <= today and (outcome is None or outcome.status == "unknown"):
                found.append((assignment, window, outcome))
        return sorted(found, key=lambda f: f[0].account_id)

    def not_known(
        self, experiment_id: UUID, version: int, page: int, page_size: int
    ) -> wf.NotKnownPage:
        """The version's accounts without a known outcome, in one list and one shape. The arm is
        not in it: whoever looks must not look harder in one of them."""

        def work(connection: sqlite3.Connection) -> wf.NotKnownPage:
            definition = self._newest_only(connection, experiment_id, version)
            found = self._not_known(connection, definition)
            pages, page_ = _pages(len(found), page, page_size)
            start = (page_ - 1) * page_size
            rows = []
            for assignment, window, _ in found[start : start + page_size]:
                account = accounts_of.chosen().find(assignment.account_id)
                rows.append(
                    wf.NotKnownAccount(
                        account_id=assignment.account_id,
                        account_name=None if account is None else account.latest.account_name,
                        window_start=window[0],
                        window_end=window[1],
                        currency=assignment.eligibility.currency,
                        starting_mrr=assignment.eligibility.baseline_mrr,
                    )
                )
            return wf.NotKnownPage(
                total=len(found), page=page_, page_size=page_size, pages=pages, rows=tuple(rows)
            )

        return self._read(work)

    def record_not_known(
        self, experiment_id: UUID, version: int, request: wf.RecordNotKnownRequest
    ) -> wf.RecordedNotKnown:
        """Record what a person found out about one of those accounts, as ``manual_import``.

        An account without a record gets its outcome; one recorded as unknown gets a
        correction, and its first record stays. The caller is not told which of the two it
        was, in the answer or in a refusal: in an experiment it can say which arm the
        account is in. Observed today, so an analysis of an earlier day is what it was. A
        request sent again under its own ID writes nothing.
        """

        def work(connection: sqlite3.Connection) -> wf.RecordedNotKnown:
            definition = self._definition(connection, experiment_id, version)
            assignment = next(
                (
                    a
                    for a in self._assignments(connection, definition)
                    if a.account_id == request.account_id
                ),
                None,
            )
            window = None if assignment is None else analysis.outcome_window(definition, assignment)
            if (seen := self._found_by(connection, request.request_id)) is not None:
                asked = (request.account_id, window, request.status, request.ending_mrr)
                if seen != asked or assignment is None:
                    raise _reused()
            else:
                self._newest_only(connection, experiment_id, version)
                if assignment is None or window is None:
                    raise WorkflowError(
                        422, "not_enrolled", "This account is not in this experiment version."
                    )
                if window[1] > self._today(connection):
                    raise WorkflowError(
                        422, "window_not_ended", "The account's outcome window has not ended yet."
                    )
                waiting = {a.account_id: o for a, _, o in self._not_known(connection, definition)}
                if request.account_id not in waiting:
                    raise WorkflowError(
                        409, "outcome_known", "The outcome of this account is already known."
                    )
                self._find_out(connection, request, assignment, window, waiting[request.account_id])
            return wf.RecordedNotKnown(
                account_id=request.account_id,
                status=request.status,
                ending_mrr=request.ending_mrr,
                currency=assignment.eligibility.currency,
                remaining=len(self._not_known(connection, definition)),
            )

        return self._write(work)

    def _find_out(
        self,
        connection: sqlite3.Connection,
        request: wf.RecordNotKnownRequest,
        assignment: ex.ExperimentAssignment,
        window: tuple[date, date],
        unknown: m4.AccountOutcome | None,
    ) -> None:
        """Write the outcome, or the correction of ``unknown``, by the same checks for both."""
        now = self._stamp(connection)
        fact = m4.OutcomeSubmission(
            account_id=request.account_id,
            window_start=window[0],
            window_end=window[1],
            observed_on=now.date(),
            status=request.status,
            currency=assignment.eligibility.currency,
            starting_mrr=assignment.eligibility.baseline_mrr,
            ending_mrr=request.ending_mrr,
        )
        if problem := _contradicts_snapshots(fact):
            raise WorkflowError(
                422,
                "contradicts_snapshot",
                "An outcome contradicts the demo account's own snapshots.",
                [problem],
            )
        provenance = m4.OutcomeProvenance(
            source_system="manual_import", recorded=m3.Stamp(by=PRINCIPAL.member_id, at=now)
        )
        if unknown is None:
            outcome = m4.AccountOutcome(
                **fact.model_dump(), outcome_id=request.request_id, provenance=provenance
            )
        else:
            written = connection.execute(
                "SELECT COUNT(*) FROM outcome_corrections WHERE outcome_id = ?",
                (str(unknown.outcome_id),),
            ).fetchone()[0]
            correction = m4.OutcomeCorrection(
                correction_id=request.request_id,
                outcome_id=unknown.outcome_id,
                sequence=written + 1,
                status=request.status,
                ending_mrr=request.ending_mrr,
                observed_on=now.date(),
                provenance=provenance,
            )
            outcome = m4.corrected(unknown, correction)
        if mismatch := analysis.baseline_mismatch(assignment, outcome):
            raise WorkflowError(422, *mismatch)
        if unknown is None:
            self._insert_outcome(connection, outcome)
        else:
            self._own(connection, unknown.outcome_id)
            self._insert_correction(connection, correction)

    @staticmethod
    def _found_by(
        connection: sqlite3.Connection, request_id: UUID
    ) -> tuple[str, tuple[date, date], str, Decimal | None] | None:
        """What an earlier request with this ID recorded: its ID is the record's own, whether
        that is an outcome or a correction of one."""
        for sql in (
            "SELECT record, NULL AS correction FROM known_outcomes WHERE outcome_id = ?",
            "SELECT o.record, c.record AS correction FROM outcome_corrections AS c "
            "JOIN outcomes AS o ON o.outcome_id = c.outcome_id WHERE c.correction_id = ?",
        ):
            row = connection.execute(sql, (str(request_id),)).fetchone()
            if row is not None:
                fix = row["correction"]
                outcome = m4.corrected(
                    _load(m4.AccountOutcome, row["record"]),
                    None if fix is None else _load(m4.OutcomeCorrection, fix),
                )
                window = (outcome.window_start, outcome.window_end)
                return (outcome.account_id, window, outcome.status, outcome.ending_mrr)
        return None

    # --- before a declaration ---

    def smallest_difference(self, query: wf.PlanQuery) -> wf.SmallestDifference:
        """The smallest difference an experiment of this design can probably show.

        The accounts are those ``enroll`` would take on its first day; the share expected to
        leave is the one Measure shows for the last ended window of the same length.
        """

        def work(connection: sqlite3.Connection) -> wf.SmallestDifference:
            today = self._today(connection)
            start = query.enrollment_start
            days = timedelta(days=query.outcome_window_days)
            accounts = self._eligible_page(
                set(), self._windows(connection), start, start + days, 1, 1
            ).total
            row = connection.execute(
                "SELECT window_start, window_end FROM known_outcomes WHERE window_end <= ? AND "
                "julianday(window_end) - julianday(window_start) = ? "
                "ORDER BY window_end DESC LIMIT 1",
                (today.isoformat(), query.outcome_window_days),
            ).fetchone()
            expected = smallest = None
            if row is not None:
                window = m4.MeasurementWindow(
                    start=date.fromisoformat(row["window_start"]),
                    end=date.fromisoformat(row["window_end"]),
                )
                kept = retention_metrics.retention_metrics(
                    self._all_outcomes(connection, today), window, today
                ).logo_retention
                if kept.denominator:
                    churned = kept.denominator - kept.numerator
                    expected = wf.ExpectedLeavers(
                        window_start=window.start,
                        window_end=window.end,
                        churned=churned,
                        observed=kept.denominator,
                        percent=retention_metrics.percent(churned, kept.denominator),
                    )
                    smallest = planning.smallest_points(
                        Fraction(churned, kept.denominator), accounts, query.control_percent
                    )
            return wf.SmallestDifference(
                query=query,
                accounts=accounts,
                expected=expected,
                power_percent=planning.POWER_PERCENT,
                level_percent=planning.LEVEL_PERCENT,
                smallest_points=smallest,
            )

        return self._read(work)

    def generate_synthetic_outcomes(
        self, experiment_id: UUID, version: int
    ) -> wf.SyntheticOutcomeResult:
        """Synthetic demo outcomes for the version's matured windows; reads no arm and no level."""

        def work(connection: sqlite3.Connection) -> wf.SyntheticOutcomeResult:
            definition = self._definition(connection, experiment_id, version)
            now = self._stamp(connection)
            existing = {o.key for o in self._all_outcomes(connection)}
            facts, missing, already, immature = [], 0, 0, 0
            for assignment in self._assignments(connection, definition):
                start, end = analysis.outcome_window(definition, assignment)
                if end > now.date():
                    immature += 1
                    continue
                if (assignment.account_id, start, end) in existing:
                    already += 1
                    continue
                evidence = assignment.eligibility
                fact = _synthetic_fact(
                    assignment.account_id, start, end, evidence.baseline_mrr, evidence.currency
                )
                if fact is None:
                    missing += 1
                else:
                    facts.append(fact)
            self._record(connection, facts, "synthetic_demo", now)
            return wf.SyntheticOutcomeResult(
                banner=synthetic_outcomes.BANNER,
                recorded=len(facts),
                left_missing=missing,
                already_recorded=already,
                immature=immature,
            )

        return self._write(work)

    # --- tasks and outcomes, in time ------------------------------------------------------------

    @staticmethod
    def _outcome(connection: sqlite3.Connection, outcome_id: UUID) -> m4.AccountOutcome:
        found = WorkflowService._recorded(
            connection, date.max, "WHERE o.outcome_id = ?", (str(outcome_id),)
        )
        if not found:
            raise _not_found("outcome")
        return m4.corrected(*found[0])

    @staticmethod
    def _links(
        connection: sqlite3.Connection, task_id: UUID | None = None
    ) -> tuple[m4.TaskOutcomeAssociation, ...]:
        """The links, each with its outcome's status as it counts now: the link's own row keeps
        the status it was made on."""
        sql = f"SELECT l.record, c.record AS correction FROM {_OUTCOMES} "
        sql += "JOIN task_outcome_links AS l ON l.outcome_id = o.outcome_id"
        params = [date.max.isoformat()]
        if task_id is not None:
            sql, params = sql + " WHERE l.task_id = ?", [*params, str(task_id)]
        rows = connection.execute(
            sql + f" ORDER BY l.created_at DESC LIMIT {wf.MAX_LINKS_LISTED}", params
        ).fetchall()
        links = []
        for row in rows:
            link = _load(m4.TaskOutcomeAssociation, row["record"])
            if row["correction"] is not None:
                correction = _load(m4.OutcomeCorrection, row["correction"])
                link = link.model_copy(update={"outcome_status": correction.status})
            links.append(link)
        return tuple(links)

    def link(self, request: m4.LinkTaskOutcomeRequest) -> m4.TaskOutcomeAssociation:
        def work(connection: sqlite3.Connection) -> m4.TaskOutcomeAssociation:
            task = self._task(connection, request.task_id)
            outcome = self._outcome(connection, request.outcome_id)
            if connection.execute(
                "SELECT 1 FROM task_outcome_links WHERE task_id = ? AND outcome_id = ?",
                (str(task.task_id), str(outcome.outcome_id)),
            ).fetchone():
                raise WorkflowError(
                    409, "already_linked", "This task and outcome are already linked."
                )
            now = self._stamp(connection)
            try:
                association = m4.associate(
                    task, outcome, self._new_id(), m3.Stamp(by=PRINCIPAL.member_id, at=now)
                )
            except ActionRefused as refused:
                raise _refused(refused) from None
            self._own(connection, outcome.outcome_id)
            connection.execute(
                "INSERT INTO task_outcome_links (association_id, task_id, outcome_id, created_at, "
                "record) VALUES (?, ?, ?, ?, ?)",
                (
                    str(association.association_id),
                    str(task.task_id),
                    str(outcome.outcome_id),
                    _iso(now),
                    _dump(association),
                ),
            )
            return association

        return self._write(work)

    def link_candidates(self, task_id: UUID) -> wf.TaskLinkCandidates:
        def work(connection: sqlite3.Connection) -> wf.TaskLinkCandidates:
            task = self._task(connection, task_id)
            linked = self._links(connection, task_id)
            already = {  # every link of the task, not only the newest page of them
                UUID(r["outcome_id"])
                for r in connection.execute(
                    "SELECT outcome_id FROM task_outcome_links WHERE task_id = ?", (str(task_id),)
                )
            }
            candidates, refused = [], []
            for pair in self._recorded(
                connection,
                date.max,
                "WHERE o.account_id = ? ORDER BY o.window_end DESC",
                (task.account_id,),
            ):
                outcome = m4.corrected(*pair)
                if outcome.outcome_id in already:
                    continue
                try:
                    relationship = m4.check_association(task, outcome)
                except ActionRefused as error:
                    refused.append(
                        wf.NotLinkable(
                            outcome_id=outcome.outcome_id, code=error.code, message=str(error)
                        )
                    )
                else:
                    candidates.append(wf.LinkCandidate(outcome=outcome, relationship=relationship))
            return wf.TaskLinkCandidates(
                task_id=task_id,
                candidates=tuple(candidates),
                not_linkable=tuple(refused),
                linked=linked,
                note=m4.ASSOCIATION_NOTE,
            )

        return self._read(work)

    def associations(self) -> wf.AssociationList:
        def work(connection: sqlite3.Connection) -> wf.AssociationList:
            total = connection.execute("SELECT COUNT(*) FROM task_outcome_links").fetchone()[0]
            return wf.AssociationList(
                associations=tuple(
                    wf.LinkRow(**link.model_dump(), account_name=_name_of(link.account_id))
                    for link in self._links(connection)
                ),
                total=total,
                note=m4.ASSOCIATION_NOTE,
            )

        return self._read(work)

    # --- the deterministic scenario -------------------------------------------------------------

    def _seed(self, connection: sqlite3.Connection) -> None:
        """The sample scenario, written into ``connection``'s transaction. Deterministic."""
        _seed_scenario(connection)


def _plain(update: dict[str, object]) -> dict[str, object]:
    return {k: v.model_dump() if isinstance(v, BaseModel) else v for k, v in update.items()}


def _synthetic_fact(
    account_id: str, start: date, end: date, starting: Decimal, currency: str
) -> m4.OutcomeSubmission | None:
    """A synthetic outcome: the account's own snapshot of the window's last day if it has one
    (so nothing the Workbench shows is contradicted), else a seeded draw."""
    found = accounts_of.chosen().find(account_id)
    shown = (
        None
        if found is None
        else next(
            (s for s in found.snapshots if s.as_of_date == end and s.currency == currency), None
        )
    )
    drawn = (
        synthetic_outcomes.draw(account_id, start, end, starting, currency)
        if shown is None
        else synthetic_outcomes.from_snapshot(account_id, start, end, starting, shown.mrr, currency)
    )
    if drawn.status == "missing":
        return None
    return m4.OutcomeSubmission(
        account_id=account_id,
        window_start=start,
        window_end=end,
        observed_on=end,
        status=drawn.status,
        currency=currency,
        starting_mrr=starting,
        ending_mrr=drawn.ending_mrr,
    )


def _sid(key: str) -> UUID:
    return uuid5(_NAMESPACE, f"{scenario().version}/{key}")


@dataclass(frozen=True)
class _Example:
    """One task of the scenario: what it is about and what happened to it, by day of October."""

    playbook_id: str
    made: int
    due: date
    #: (day, what happened, further facts): a status, or how a call went.
    steps: tuple[tuple[int, str, dict[str, object]], ...] = ()


def _november(day: int) -> date:
    return date(2026, 11, day)


_APPROVED: Final = "approved"
_STARTED: Final = "in_progress"
#: The scenario's sixteen tasks: 3 completed, 3 in progress, 4 approved, 4 proposed, 1
#: dismissed, 1 cancelled. Two in progress wait for a next call this week, one of them on a
#: day the customer named. Every person, note and result is made up, and each note says so.
_SCENARIO_TASKS: Final = (
    _Example(
        "renewal_readiness",
        19,
        _november(2),
        (
            (19, _APPROVED, {}),
            (20, _STARTED, {}),
            (28, "talked", {"said": "plans_to_stay", "note": "They want to renew (synthetic)."}),
        ),
    ),
    _Example(
        "customer_reengagement",
        20,
        _november(3),
        (
            (20, _APPROVED, {}),
            (22, "no_answer", {"next_call_on": date(2026, 10, 26)}),
            (
                29,
                "talked",
                {"said": "not_sure", "note": "Waiting for next year's budget (synthetic)."},
            ),
        ),
    ),
    _Example(
        "payment_resolution",
        21,
        _november(4),
        (
            (21, _APPROVED, {}),
            (
                23,
                "call_back",
                {
                    "next_call_on": date(2026, 10, 30),
                    "note": "On holiday until Friday (synthetic).",
                },
            ),
            (
                30,
                "talked",
                {"said": "plans_to_leave", "note": "The price is too high (synthetic)."},
            ),
        ),
    ),
    _Example(
        "renewal_readiness",
        26,
        _november(5),
        (
            (27, _APPROVED, {}),
            (30, "no_answer", {"next_call_on": _november(2)}),
        ),
    ),
    _Example(
        "product_usage_investigation",
        26,
        _november(6),
        (
            (27, _APPROVED, {}),
            (
                29,
                "call_back",
                {"next_call_on": _november(5), "note": "Asked for a call on Thursday (synthetic)."},
            ),
        ),
    ),
    _Example(
        "adoption_coverage_improvement",
        27,
        _november(9),
        ((28, _APPROVED, {}), (30, _STARTED, {})),
    ),
    _Example("payment_resolution", 27, _november(4), ((28, _APPROVED, {}),)),
    _Example("renewal_readiness", 27, _november(6), ((29, _APPROVED, {}),)),
    _Example("customer_reengagement", 28, _november(10), ((29, _APPROVED, {}),)),
    _Example("renewal_readiness", 28, _november(11), ((30, _APPROVED, {}),)),
    _Example("payment_resolution", 29, _november(6)),
    _Example("renewal_readiness", 29, _november(9)),
    _Example("product_usage_investigation", 30, _november(12)),
    _Example("adoption_coverage_improvement", 30, _november(13)),
    _Example(
        "renewal_readiness",
        19,
        _november(2),
        ((20, "dismissed", {"note": "Duplicate of an existing account review (synthetic)."}),),
    ),
    _Example(
        "product_usage_investigation",
        20,
        _november(3),
        (
            (21, _APPROVED, {}),
            (23, "cancelled", {"note": "Support is already in touch (synthetic)."}),
        ),
    ),
)
#: No example's account renews before the last of their days: a due date and a next call
#: stand before the renewal, as the days the page itself offers.
_SCENARIO_LAST_DAY: Final = _november(14)


def _place_on(account: Account, day: date) -> int | None:
    """Which of the account's snapshots is dated ``day``; None if it was not there yet."""
    return next((n for n, s in enumerate(account.snapshots) if s.as_of_date == day), None)


def _seed_scenario(connection: sqlite3.Connection) -> None:
    """Write the deterministic sample scenario and set the simulated date to its last day.

    Everything in it happened on or before that day, the date of the M2 evidence, so the
    workspace opens with fresh evidence and nothing in the future. For the 500 generated
    accounts the days are those named here; the generated history's are one week earlier, on
    its own snapshots (``Scenario``):

    * an October pilot, "Renewal check-in pilot (synthetic)", declared on 1 October,
      with ``SCENARIO_ENROLLED`` accounts that were paying on the 1 October snapshot
      assigned at random by a seeded generator (the same arms after every reset);
    * synthetic demo outcomes (``synthetic_demo``) of the window 1 to 31 October for
      every account paying on 1 October: ``_synthetic_fact`` reads each account's own
      31 October snapshot, never a signal, and leaves some records missing or unknown. The
      generated history brings its own (``AccountSet.outcomes``), so none is written here;
    * sixteen retention tasks made from 19 to 30 October on the 1 October assessment, the
      newest there was, with their full audit trails: calls that nobody answered, a day a
      customer named, and talks with what was said (``_SCENARIO_TASKS``).

    The pilot's windows end on 31 October, so its accounts can join another
    experiment from 1 November: the overlap rule shows on the first move forward.
    """
    shown, told = accounts_of.chosen(), scenario()
    rng = random.Random(_ARMS_SEED)
    start, end = told.window
    principal = PRINCIPAL.member_id
    book = [(a, then) for a in shown.scenario_book() if (then := _place_on(a, start)) is not None]
    baseline = {a.account_id: a.snapshots[then] for a, then in book}
    paying = [a for a, _ in book if baseline[a.account_id].mrr > 0]

    # Outcomes of the October window, read from each account's own snapshot of its last day.
    given = shown.outcomes()
    outcomes: dict[str, m4.AccountOutcome] = {o.account_id: o for o in given}
    for account in () if given else paying:
        first = baseline[account.account_id]
        fact = _synthetic_fact(account.account_id, start, end, first.mrr, first.currency)
        if fact is None:
            continue
        outcome = m4.AccountOutcome(
            **fact.model_dump(),
            outcome_id=_sid(f"outcome/{account.account_id}"),
            provenance=m4.OutcomeProvenance(
                source_system="synthetic_demo",
                recorded=m3.Stamp(by=principal, at=told.recorded),
            ),
        )
        outcomes[account.account_id] = outcome
        WorkflowService._insert_outcome(connection, outcome)

    # The October pilot and its assignments, on the 1 October snapshot.
    definition = ex.ExperimentDefinition(
        name="Renewal check-in pilot (synthetic)",
        objective="Describe logo retention of accounts offered a human-led renewal check-in "
        "against accounts handled as usual, in the synthetic demo workspace.",
        hypothesis="Accounts offered a renewal check-in show a different logo retention rate "
        f"over {(end - start).days} days than accounts handled as usual.",
        arms=(
            ex.ArmDesign(arm="control", allocation_percent=50, description="Handled as usual."),
            ex.ArmDesign(
                arm="treatment",
                allocation_percent=50,
                description="Offered a human-led renewal check-in (simulated, nothing is sent).",
            ),
        ),
        enrollment_start=start,
        enrollment_end=start + timedelta(days=6),
        outcome_window_days=(end - start).days,
        experiment_id=_sid("experiment"),
        version=1,
        created=m3.Stamp(by=principal, at=told.experiment_created),
    )
    WorkflowService._insert_experiment(connection, definition)
    for account in paying[:SCENARIO_ENROLLED]:
        evidence = ex.eligibility_evidence(baseline[account.account_id])
        arm = "control" if rng.randrange(100) < definition.allocation("control") else "treatment"
        assignment = ex.ExperimentAssignment(
            assignment_id=_sid(f"assignment/{account.account_id}"),
            experiment_id=definition.experiment_id,
            experiment_version=1,
            account_id=account.account_id,
            arm=arm,
            assigned_at=told.assigned,
            assignment_method="server_randomized",
            eligibility=evidence,
        )
        WorkflowService._insert_assignment(connection, assignment)

    # Each task's account is the first one free whose playbook applied on 1 October and still
    # does on 31 October, so the task and the account's own page tell the same; a completed
    # task's account has an observed outcome to link.
    free: dict[str, list[tuple[Account, playbooks.Match]]] = {}
    for account, then in book:
        before = playbooks.applicable(account.assessments[then])
        now = playbooks.applicable(account.assessment)
        renewal = account.latest.renewal_date
        if (
            before
            and now
            and before[0].playbook.playbook_id == now[0].playbook.playbook_id
            and (renewal is None or renewal > _SCENARIO_LAST_DAY + told.moved)
        ):
            free.setdefault(before[0].playbook.playbook_id, []).append((account, before[0]))
    last = told.recorded
    for n, example in enumerate(_SCENARIO_TASKS, start=1):
        talked = any(what == "talked" for _, what, _ in example.steps)
        offered = free[example.playbook_id]
        account, match = next(
            (a, m)
            for a, m in offered
            if not talked
            or ((o := outcomes.get(a.account_id)) and o.status in m4.OBSERVED_STATUSES)
        )
        offered.remove((account, match))
        last = max(last, _seed_task(connection, n, account.account_id, match, example))

    _set_meta(connection, _SCENARIO_KEY, told.version)
    if shown.mark != accounts_of.GENERATED:
        _set_meta(connection, _ACCOUNTS_KEY, shown.mark)
    _set_meta(connection, SIMULATED_DATE_KEY, told.today.isoformat())
    _set_meta(connection, CLOCK_LAST_KEY, _iso(last))


def _seed_task(
    connection: sqlite3.Connection,
    n: int,
    account_id: str,
    match: playbooks.Match,
    example: _Example,
) -> datetime:
    """One scenario task and its audit trail; the time of its last event."""
    principal = PRINCIPAL.member_id
    p = match.playbook
    moved = scenario().moved
    assignee = ASSIGNEES[n % len(ASSIGNEES)].member_id

    def on(day: int, hour: int) -> datetime:
        return datetime(2026, 10, day, hour, n, tzinfo=UTC) + moved

    created = on(example.made, 9)
    status = "proposed"
    stamps: dict[str, object] = {}
    events: list[dict[str, object]] = [
        {"action": "task_proposed", "to_status": "proposed", "at": created},
        {"action": "task_assigned", "assignee_id": str(assignee), "at": created},
    ]

    def move(target: str, at: datetime, reason: object = None) -> None:
        nonlocal status
        events.append(
            {
                "action": "status_changed",
                "from_status": status,
                "to_status": target,
                "reason": reason,
                "at": at,
            }
        )
        status = target

    for day, what, facts in example.steps:
        note = facts.get("note")
        if what == "approved":
            stamps["approved"] = m3.Stamp(by=principal, at=on(day, 10))
            move(what, on(day, 10))
        elif what in {"dismissed", "cancelled"}:
            stamps["closed"] = m3.Closure(by=principal, at=on(day, 16), reason=note)
            move(what, on(day, 16), note)
        else:
            if status == "approved":  # work starts by hand, or by the first call
                stamps["started"] = m3.Stamp(by=principal, at=on(day, 13))
                move("in_progress", on(day, 13))
            if what == "in_progress":
                continue
            said, day_named = facts.get("said"), facts.get("next_call_on")
            assert day_named is None or isinstance(day_named, date)
            stamps["next_call_on"] = None if day_named is None else day_named + moved
            events.append(
                {
                    "action": "contact_tried",
                    "result": what,
                    "said": said,
                    "next_call_on": stamps["next_call_on"],
                    "reason": note,
                    "at": on(day, 14),
                }
            )
            if what == "talked":
                stamps["completed"] = m3.Completion(
                    by=principal, at=on(day, 15), note=note, said=said
                )
                move("completed", on(day, 15))  # the call's own event has the words
    last = events[-1]["at"]
    assert isinstance(last, datetime)
    task = m3.RetentionTask(
        task_id=_sid(f"task/{n}"),
        account_id=account_id,
        playbook=m3.PlaybookRef(playbook_id=p.playbook_id, version=p.version, title=p.title),
        evidence=m3.task_evidence(match),
        status=status,
        assignee_id=assignee,
        due_date=example.due + moved,
        created=m3.Stamp(by=principal, at=created),
        updated_at=last,
        **stamps,
    )
    WorkflowService._insert_task(connection, task)
    for sequence, event in enumerate(events, start=1):
        at = event.pop("at")
        record = m3.TaskAuditEvent(
            event_id=_sid(f"task/{n}/event/{sequence}"),
            task_id=task.task_id,
            sequence=sequence,
            actor_id=principal,
            occurred_at=at,
            **event,
        )
        WorkflowService._insert_event(connection, record)
    return last


def shared_scenario(profile: StoreProfile) -> WorkflowService:
    """The starting scenario as the one copy that visitors without a workspace read."""
    return WorkflowService(SharedCopy(_seed_scenario, profile=profile))


def scenario_summary() -> dict[str, object]:
    """What the scenario holds, for the reset script's message."""
    told = scenario()
    return {
        "version": told.version,
        "opens_on": told.today.isoformat(),
        "outcome_window": [d.isoformat() for d in told.window],
        "experiment_assignments": SCENARIO_ENROLLED,
        "tasks": len(_SCENARIO_TASKS),
    }


def dumps(value: object) -> str:
    return json.dumps(value, indent=2, sort_keys=True)
