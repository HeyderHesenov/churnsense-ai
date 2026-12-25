"""The Retention Action Center's task lifecycle: six statuses and the moves between them.

**Contracts and checks only.** Nothing here creates, stores, changes or reads a
task. Each function takes the facts it needs and either returns or raises
``ActionRefused``. A future authenticated service calls them before it changes
anything, and writes the audit event itself.

**Human approval comes first.** A task is ``proposed`` and no work starts until
a person approves it:

=============== =========================================
current         allowed next
=============== =========================================
``proposed``    ``approved``, ``dismissed``, ``cancelled``
``approved``    ``in_progress``, ``cancelled``
``in_progress`` ``completed``, ``cancelled``
``completed``   none: terminal
``dismissed``   none: terminal
``cancelled``   none: terminal
=============== =========================================

A move to the status a task already has is refused, not ignored. Dismissing or
cancelling needs a reason. A terminal task is never reopened. There are no
custom statuses and no configurable workflow.

**A call has a result.** ``talked``, ``call_back`` or ``no_answer``. After the last two the
task stays ``in_progress`` and needs the day of the next call; ``talked`` needs what the
customer said about staying, and completes the task. Moving a task to ``completed``
without any of this stays allowed: the record then holds no result.

**A next call after a talk is a task of its own.** The talk's task stays closed. The new one
follows it and starts ``approved``: whoever agreed the day with the customer approved it.

No function here takes the identity of whoever acts. A future service takes it
from the authenticated principal, never from a request.
"""

from __future__ import annotations

from datetime import date
from types import MappingProxyType
from typing import Final, Literal

from churnsense.exceptions import SchemaValidationError

TaskStatus = Literal["proposed", "approved", "in_progress", "completed", "dismissed", "cancelled"]
#: The statuses a transition may move a task to: nothing moves a task back to proposed.
TransitionTarget = Literal["approved", "in_progress", "completed", "dismissed", "cancelled"]

#: How a call went: "we talked", "asked to call back", "no answer".
CallResult = Literal["talked", "call_back", "no_answer"]
#: What the customer said about staying. It is not an outcome: whether the account stayed is
#: recorded, and measured, apart (``outcome_schemas``).
CustomerSaid = Literal["plans_to_stay", "not_sure", "plans_to_leave"]

STATUSES: Final[tuple[str, ...]] = (
    "proposed",
    "approved",
    "in_progress",
    "completed",
    "dismissed",
    "cancelled",
)
#: Every allowed move, and nothing else. A status with no next status is terminal.
TRANSITIONS: Final = MappingProxyType(
    {
        "proposed": frozenset({"approved", "dismissed", "cancelled"}),
        "approved": frozenset({"in_progress", "cancelled"}),
        "in_progress": frozenset({"completed", "cancelled"}),
        "completed": frozenset(),
        "dismissed": frozenset(),
        "cancelled": frozenset(),
    }
)
TERMINAL: Final = frozenset(s for s, allowed in TRANSITIONS.items() if not allowed)
#: Moves that close a task without completing it, so a person must say why.
REASON_REQUIRED: Final = frozenset({"dismissed", "cancelled"})
#: Statuses a task reaches only after a person approved it.
APPROVED_STATUSES: Final = frozenset({"approved", "in_progress", "completed"})
#: Statuses a task reaches only after work started.
STARTED_STATUSES: Final = frozenset({"in_progress", "completed"})
#: A due date is at most this many days after the day it is set.
MAX_DUE_DAYS: Final = 366
#: The next call is at most this many days after the day it is set.
MAX_NEXT_CALL_DAYS: Final = 366


class ActionRefused(SchemaValidationError):
    """A lifecycle, assignment, due-date or playbook rule refused the request.

    A ``SchemaValidationError``, so the service's existing handler answers it as a
    422 ``invalid_input`` with the reason in ``problems``. ``code`` names the rule,
    so a caller can tell the refusals apart without reading the text.
    """

    def __init__(self, code: str, message: str) -> None:
        # Not ``super().__init__(message, [message])``: that would repeat the message in
        # the text ("reason: reason").
        super().__init__(message)
        self.problems = [message]
        self.code = code


def _known(status: str, role: str) -> None:
    if status not in TRANSITIONS:
        raise ActionRefused("unknown_status", f"{role} status is not one of {', '.join(STATUSES)}")


def next_statuses(status: str) -> tuple[str, ...]:
    """The statuses ``status`` may move to, in ``STATUSES`` order; none for a terminal one."""
    _known(status, "the current")
    return tuple(s for s in STATUSES if s in TRANSITIONS[status])


def validate_transition(current: str, target: str, reason: str | None = None) -> None:
    """Refuse a move the lifecycle does not allow; return if it does.

    ``reason`` is checked only for being present and not blank: its length and
    characters are the request contract's to check.
    """
    _known(current, "the current")
    _known(target, "the requested")
    if target == current:
        raise ActionRefused(
            "no_op_transition", f"the task is already {current}: nothing would change"
        )
    if current in TERMINAL:
        raise ActionRefused(
            "terminal_status", f"the task is {current}, a final status: it cannot be reopened"
        )
    if target not in TRANSITIONS[current]:
        if target in STARTED_STATUSES and current == "proposed":
            raise ActionRefused(
                "approval_required",
                f"a proposed task must be approved before it can be {target}",
            )
        allowed = ", ".join(sorted(TRANSITIONS[current]))
        raise ActionRefused(
            "transition_not_allowed",
            f"a task that is {current} can move only to {allowed}, not to {target}",
        )
    if target in REASON_REQUIRED and (reason is None or not reason.strip()):
        raise ActionRefused("reason_required", f"a reason is required to move a task to {target}")


def validate_assignment(status: str, current: str | None, new: str | None) -> None:
    """Refuse an assignment change on a closed task, or one that changes nothing.

    ``current`` and ``new`` are member identifiers (``None``: unassigned). Whether
    ``new`` is a member of the task's organization is the future service's check:
    no membership exists here.
    """
    _known(status, "the current")
    if status in TERMINAL:
        raise ActionRefused(
            "terminal_status", f"the task is {status}: its assignee can no longer change"
        )
    if new == current:
        raise ActionRefused(
            "no_op_assignment",
            "the task is already unassigned"
            if new is None
            else "the task already has that assignee",
        )


def validate_due_date(due: date, today: date) -> None:
    """Refuse a due date before ``today`` or more than ``MAX_DUE_DAYS`` after it.

    ``today`` is the service's date for the organization, passed in: nothing
    here reads a clock.
    """
    days = (due - today).days
    if days < 0:
        raise ActionRefused("due_date_in_past", "the due date is before today")
    if days > MAX_DUE_DAYS:
        raise ActionRefused(
            "due_date_too_far", f"the due date is more than {MAX_DUE_DAYS} days from today"
        )


def validate_call(result: str, said: str | None, next_call_on: date | None, today: date) -> None:
    """Refuse a call's record that says too little, or something that does not belong to it.

    ``talked`` needs what the customer said and takes no next call: the talk completes the
    task. The other two need the next call's day, from ``today`` to ``MAX_NEXT_CALL_DAYS``
    ahead, and nothing was said. A day on or after the renewal is accepted: the customer
    may have named it.
    """
    if result == "talked":
        if said is None:
            raise ActionRefused(
                "said_required", "a talk needs what the customer said about staying"
            )
        if next_call_on is not None:
            raise ActionRefused(
                "next_call_not_allowed",
                "a talk completes the task, so it takes no day for a next call",
            )
        return
    if said is not None:
        raise ActionRefused(
            "said_not_allowed", "only a talk records what the customer said about staying"
        )
    if next_call_on is None:
        raise ActionRefused(
            "next_call_required", "a call without a talk needs the day of the next call"
        )
    validate_next_day(next_call_on, today)


def validate_next_day(day: date, today: date) -> None:
    """Refuse a next call before ``today`` or more than ``MAX_NEXT_CALL_DAYS`` after it."""
    days = (day - today).days
    if days < 0:
        raise ActionRefused("next_call_in_past", "the next call's day is before today")
    if days > MAX_NEXT_CALL_DAYS:
        raise ActionRefused(
            "next_call_too_far",
            f"the next call's day is more than {MAX_NEXT_CALL_DAYS} days from today",
        )


def validate_next_call(status: str, said: str | None, account_status: str) -> None:
    """Refuse to plan the next call from anything but a talk, or for an account that left.

    ``said`` is the completion's: only a talk has it. The age of the evidence, the signals of
    today and the renewal are not asked about: the call comes from the talk, not from them.
    """
    _known(status, "the current")
    if status != "completed" or said is None:
        raise ActionRefused(
            "talk_required", "a next call is planned only from a task that a talk completed"
        )
    if account_status == "canceled":
        raise ActionRefused("account_left", "the account has left: no next call is planned")


def validate_call_status(status: str) -> None:
    """Refuse a call on a task nobody approved, or on a closed one."""
    _known(status, "the current")
    if status in TERMINAL:
        raise ActionRefused(
            "terminal_status", f"the task is {status}, a final status: no call is recorded on it"
        )
    if status == "proposed":
        raise ActionRefused(
            "approval_required", "a proposed task must be approved before a call is recorded on it"
        )
