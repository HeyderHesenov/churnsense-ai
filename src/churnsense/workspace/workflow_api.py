"""The local workflow preview over HTTP: M3's tasks and M4's outcomes and experiments.

**Three switches, all required.** ``install`` (called by
``churnsense.workspace.api.install``) adds these routes only when the Data Hub
preview is on - ``CHURNSENSE_V2_DATA_HUB_PREVIEW=1`` in a ``local`` deployment -
**and** ``CHURNSENSE_V2_WORKFLOW_PREVIEW=1`` (exactly ``1``). A public demo never
has them, whatever the environment says, and every request checks the
deployment mode again. Without the workflow switch the M1 and M2 routes are
served exactly as before and nothing under ``/api/v2/workflow`` exists.

**The service's own layers first.** Every request passes the existing
middleware: loopback peers only, the allowed hosts and origins (a state-changing
request must come from the same origin), the 64 KB JSON body limit, the in-flight
cap and, for the list and metric reads, the ``query`` budget.

**Local, single-user, stateful.** The routes act as the fixed local demo principal
(``workflow.PRINCIPAL``) and keep their state in the SQLite file of
``workflow_store``. There is no authentication and no tenant isolation, and the
responses say so (``GET /api/v2/workflow/status``).

**Storage failures are answered, not leaked.** A file that is locked longer than
``workflow_store.BUSY_TIMEOUT_MS`` is answered 503 ``workflow_storage_busy`` with
``Retry-After: 1``; a damaged, unreadable, unwritable, unrelated or newer file is
answered 503 ``workflow_storage_unavailable``. Neither response carries a path, a
SQLite message or anything read from the file; the API's log says which failure
it was. A failed change is rolled back whole, and the next request tries the file
again, so the preview recovers by itself once the file can be used.

**The same routes, on a visitor's own workspace.** ``routes`` holds every route but the
status with no guard and no database of its own: each takes the service its including
router binds (``bind``). The status has a route for each kind of workspace, since each
answers in a shape of its own (``status_routes``: the local preview's ``WorkflowStatus``;
``public_status_routes``: ``PublicWorkflowStatus``, an anonymous session's workspace).
``router`` is the local preview's - the local-only check and the configured file, as
above, with ``status_routes``. ``churnsense.workspace.public_api`` includes ``routes``
and ``public_status_routes`` behind the public gate and a visitor's session lease
instead; nothing here changes for the local preview.
"""

from __future__ import annotations

import logging
import os
import threading
from collections.abc import Callable, Mapping
from datetime import date
from pathlib import Path
from typing import Annotated, Final
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi import Path as PathParam
from fastapi.responses import JSONResponse

from churnsense.api import middleware
from churnsense.api.schemas import ErrorResponse
from churnsense.config import Config
from churnsense.workspace import action_lifecycle as lifecycle
from churnsense.workspace import action_schemas as m3
from churnsense.workspace import contract
from churnsense.workspace import experiment_schemas as ex
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.action_playbooks import PlaybookId
from churnsense.workspace.api import _local_only, preview_enabled
from churnsense.workspace.outcome_schemas import SourceSystem
from churnsense.workspace.workbench_api import _known_parameters, _no_parameters
from churnsense.workspace.workflow import WorkflowError, WorkflowService
from churnsense.workspace.workflow_store import StorageBusy, Store, StoreError, configured_path

logger = logging.getLogger(__name__)

#: The environment variable that adds the workflow routes, on top of the preview's own switch.
FLAG: Final = "CHURNSENSE_V2_WORKFLOW_PREVIEW"
PREFIX: Final = "/api/v2/workflow"
_ERRORS: Final = {
    status: {"model": ErrorResponse} for status in (400, 403, 404, 409, 422, 429, 500, 503)
}
_PAGE = Annotated[int, Query(ge=1, le=10_000)]
_PAGE_SIZE = Annotated[int, Query(ge=1, le=wf.MAX_PAGE_SIZE)]
_ACCOUNT = Annotated[str, PathParam(min_length=1, max_length=contract.ID_MAX_LENGTH)]
_VERSION = Annotated[int, PathParam(ge=1, le=10_000)]
STORAGE_UNAVAILABLE: Final = "The local workflow database cannot be used. See the API's log."
STORAGE_BUSY: Final = "The local workflow database is busy. Try again in a moment."
#: The GET routes that read a whole table or the whole synthetic book: the ``query`` budget.
QUERY_PATHS: Final = frozenset(
    f"{PREFIX}{p}"
    for p in (
        "/tasks",
        "/events",
        "/outcomes",
        "/outcome-windows",
        "/coverage",
        "/retention-metrics",
        "/smallest-difference",
    )
)


def workflow_enabled(environ: Mapping[str, str] | None = None, cfg: Config | None = None) -> bool:
    """The preview's own gate holds, and the workflow switch is exactly ``1``."""
    env = os.environ if environ is None else environ
    value = env.get(FLAG)
    if value is None or value == "":
        return False
    if value != "1":
        logger.error("%s must be exactly 1 to enable the V2 workflow preview; it stays off", FLAG)
        return False
    if not preview_enabled(env, cfg):
        logger.error(
            "%s is set, but the V2 preview itself is off (it needs CHURNSENSE_V2_DATA_HUB_PREVIEW=1 "
            "and a local deployment): the workflow preview stays off",
            FLAG,
        )
        return False
    return True


# --- the service, one per database file -------------------------------------------------------

_services: dict[Path, WorkflowService] = {}
_services_lock = threading.Lock()


def service() -> WorkflowService:
    """The workflow service of the configured file: created, migrated and, if new, seeded once."""
    path = configured_path()
    with _services_lock:
        found = _services.get(path)
        if found is None:
            try:
                found = WorkflowService(Store(path))
                found.ensure_scenario()
            except OSError as error:
                # An OSError's text names the path: only its kind is logged.
                logger.error("the V2 workflow database cannot be opened (%s)", type(error).__name__)
                raise StoreError(
                    "the workflow database's file or folder cannot be opened"
                ) from None
            _services[path] = found
        return found


# --- whose service a request uses ---------------------------------------------------------------
#
# The routes below never choose a database themselves. The guard of whichever router
# includes them binds the request's service first (router dependencies run before a
# route's own): the local preview's binds ``service`` (the configured file), and a public
# workspace's binds the service its session lease holds
# (``churnsense.workspace.public_api``). A request nothing has bound is refused, never
# given a default.

_BOUND: Final = "v2_workflow_service"


def bind(request: Request, provide: Callable[[], WorkflowService]) -> None:
    """Make ``provide`` the source of this request's workflow service (``Service``)."""
    setattr(request.state, _BOUND, provide)


def bound_service(request: Request) -> WorkflowService:
    """The service the request's guard bound: a plain ``def``, so opening a file stays off the
    event loop, as it always was."""
    provide = getattr(request.state, _BOUND, None)
    if provide is None:
        raise RuntimeError("no workflow service is bound to this request")
    return provide()


async def _bind_local(request: Request) -> None:
    """The local preview's binding: the configured file's service, opened when a route asks."""
    bind(request, service)


Service = Annotated[WorkflowService, Depends(bound_service)]


async def _workflow_error(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, WorkflowError)
    return middleware.error_response(exc.status, exc.message, error=exc.code, problems=exc.problems)


async def _storage_error(_request: Request, exc: Exception) -> JSONResponse:
    """A storage failure as a 503 with a stable code: no path, no SQLite text, no record."""
    assert isinstance(exc, StoreError)
    if isinstance(exc, StorageBusy):
        logger.warning("the V2 workflow database is busy: %s", exc)
        return middleware.error_response(
            503, STORAGE_BUSY, error="workflow_storage_busy", headers={"Retry-After": "1"}
        )
    logger.error("the V2 workflow database cannot be used: %s", exc)
    return middleware.error_response(503, STORAGE_UNAVAILABLE, error="workflow_storage_unavailable")


#: Every workflow route but the status, with no guard of its own: never included in an
#: application as it is. ``router`` includes it for the local preview;
#: ``churnsense.workspace.public_api`` includes it behind the public gate and a visitor's
#: session lease.
routes = APIRouter(prefix="/workflow")
#: The status, one route for each kind of workspace, since each says what it is in a shape
#: of its own: ``status_routes`` the local preview's, ``public_status_routes`` a public
#: visitor's. Both are as unguarded as ``routes``, and included beside it.
status_routes = APIRouter(prefix="/workflow")
public_status_routes = APIRouter(prefix="/workflow")


# --- status and clock -------------------------------------------------------------------------


@status_routes.get(
    "/status",
    response_model=wf.WorkflowStatus,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def status(svc: Service) -> wf.WorkflowStatus:
    """Who acts in this local preview (a fictional reviewer), its assignees and its simulated date."""
    found = svc.status()
    if not isinstance(found, wf.WorkflowStatus):  # a public workspace: never the local route's
        raise RuntimeError("the local workflow status route was given a public workspace")
    return found


@public_status_routes.get(
    "/status",
    response_model=wf.PublicWorkflowStatus,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def public_status(svc: Service) -> wf.PublicWorkflowStatus:
    """What this demo session's own workspace is, who acts in it (a fictional reviewer), its
    assignees and its simulated date."""
    found = svc.status()
    if not isinstance(found, wf.PublicWorkflowStatus):  # the local file: never a visitor's
        raise RuntimeError("the public workflow status route was given a local workspace")
    return found


@routes.post("/clock/advance", response_model=wf.DemoClock, responses=_ERRORS)
def advance_clock(body: wf.AdvanceClockRequest, svc: Service) -> wf.DemoClock:
    """Move the simulated date forward by whole days, so outcome windows can mature.

    The only way the date changes: it is kept in the local file, never read from the
    machine's clock, and never moves back. A request that names the date it starts from
    (``from_day``) moves it once, however often it is sent.
    """
    return svc.advance_clock(body)


# --- M3 ---------------------------------------------------------------------------------------


@routes.get(
    "/playbooks",
    response_model=m3.PlaybookCatalog,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def playbook_catalog() -> m3.PlaybookCatalog:
    """The built-in playbooks: manual guidance, each approved by a person before work starts."""
    return WorkflowService.catalog()


@routes.get(
    "/accounts/{account_id}/playbooks",
    response_model=wf.AccountPlaybooks,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def account_playbooks(account_id: _ACCOUNT, svc: Service) -> wf.AccountPlaybooks:
    """The playbooks the account's current rule assessment points to, and the account's tasks."""
    return svc.account_playbooks(account_id)


_TASK_SCALARS: Final = frozenset(
    {
        "account_id",
        "assignee_id",
        "playbook_id",
        "agreed",
        "overdue",
        "to_continue",
        "currency",
        "sort",
        "page",
        "page_size",
    }
)


@routes.get(
    "/tasks",
    response_model=m3.TaskPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(_TASK_SCALARS, frozenset({"status"})))],
)
def tasks(
    svc: Service,
    status: Annotated[list[lifecycle.TaskStatus] | None, Query()] = None,
    account_id: Annotated[
        str | None, Query(min_length=1, max_length=contract.ID_MAX_LENGTH)
    ] = None,
    assignee_id: UUID | None = None,
    playbook_id: PlaybookId | None = None,
    agreed: bool | None = None,
    overdue: bool | None = None,
    to_continue: bool | None = None,
    currency: Annotated[str | None, Query(pattern=r"^[A-Z]{3}$")] = None,
    sort: m3.TaskSortKey = "due_date_asc",
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = m3.DEFAULT_PAGE_SIZE,
) -> m3.TaskPage:
    """Tasks, filtered by status, account, assignee, playbook and the currency of the account's
    MRR, and by whether their call is agreed, overdue or to be continued; by due date, by the
    next call's day, newest first or by MRR.

    An account's name, MRR and currency are those of the data's latest snapshot, not of the day
    the task was made. Amounts in different currencies are not comparable, so ``sort=mrr_desc``
    needs ``currency``: without it the answer is 422."""
    query = _validated(
        m3.TaskListQuery,
        {
            "status": tuple(status or ()),
            "account_id": account_id,
            "assignee_id": assignee_id,
            "playbook_id": playbook_id,
            "agreed": agreed,
            "overdue": overdue,
            "to_continue": to_continue,
            "currency": currency,
            "sort": sort,
            "page": page,
            "page_size": page_size,
        },
    )
    return svc.tasks(query)


@routes.get(
    "/tasks/counts",
    response_model=wf.TaskStatusCounts,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def task_counts(svc: Service) -> wf.TaskStatusCounts:
    """How many tasks are in each status, and how many calls are agreed or overdue."""
    return svc.task_counts()


@routes.get(
    "/events",
    response_model=m3.PeriodEventPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset(m3.EventQuery.model_fields)))],
)
def events(
    svc: Service,
    first_day: m3.IsoDate | None = None,
    last_day: m3.IsoDate | None = None,
    calls_only: bool = False,
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = m3.DEFAULT_PAGE_SIZE,
) -> m3.PeriodEventPage:
    """What happened in every task between two days, both included, newest first, and its calls
    counted over the whole period: by result, and by what the customer said about staying.

    Without the two days: the 7 days that end on the simulated date. ``calls_only`` lists only
    the events that record how a call went. What a customer said is not an outcome."""
    query = _validated(
        m3.EventQuery,
        {
            "first_day": first_day,
            "last_day": last_day,
            "calls_only": calls_only,
            "page": page,
            "page_size": page_size,
        },
    )
    return svc.events(query)


@routes.post("/tasks", response_model=m3.TaskDetail, status_code=201, responses=_ERRORS)
def propose_task(body: m3.CreateTaskRequest, svc: Service) -> m3.TaskDetail:
    """Propose a task from a playbook that applies to the account's current assessment.

    The evidence, the playbook version, the creator and the time are the server's;
    the task starts ``proposed`` and no work starts before a person approves it. An
    assessment more than 30 days old on the simulated date proposes nothing (422
    ``stale_assessment``).
    """
    return svc.propose(body)


@routes.get(
    "/tasks/{task_id}",
    response_model=m3.TaskDetail,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def task(task_id: UUID, svc: Service) -> m3.TaskDetail:
    return svc.task(task_id)


@routes.get(
    "/tasks/{task_id}/events",
    response_model=m3.TaskEventPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset({"page", "page_size"})))],
)
def task_events(
    task_id: UUID, svc: Service, page: _PAGE = 1, page_size: _PAGE_SIZE = wf.MAX_PAGE_SIZE
) -> m3.TaskEventPage:
    """The task's audit trail, oldest first."""
    return svc.task_events(task_id, page, page_size)


@routes.post("/tasks/{task_id}/assignee", response_model=m3.TaskDetail, responses=_ERRORS)
def assign_task(task_id: UUID, body: m3.AssignTaskRequest, svc: Service) -> m3.TaskDetail:
    """Assign the task to a demo assignee, or unassign it (``null``). A closed task keeps its own."""
    return svc.assign(task_id, body)


@routes.post("/tasks/{task_id}/transitions", response_model=m3.TaskDetail, responses=_ERRORS)
def transition_task(task_id: UUID, body: m3.TransitionTaskRequest, svc: Service) -> m3.TaskDetail:
    """Move the task as the lifecycle allows; dismissing or cancelling needs a reason."""
    return svc.transition(task_id, body)


@routes.post("/tasks/{task_id}/calls", response_model=m3.TaskDetail, responses=_ERRORS)
def record_call(task_id: UUID, body: m3.RecordCallRequest, svc: Service) -> m3.TaskDetail:
    """Write down how a call went. Without a talk the task stays in progress until the next
    call's day; a talk completes it. An approved task starts by the same request."""
    return svc.record_call(task_id, body)


@routes.post(
    "/tasks/{task_id}/next-call",
    response_model=m3.TaskDetail,
    status_code=201,
    responses=_ERRORS,
)
def plan_next_call(task_id: UUID, body: m3.PlanNextCallRequest, svc: Service) -> m3.TaskDetail:
    """Plan the next call after the talk that completed this task: a new task, approved, due on
    the agreed day, with this one's playbook and evidence. The answer is the new task."""
    return svc.plan_next_call(task_id, body)


@routes.get(
    "/tasks/{task_id}/outcome-candidates",
    response_model=wf.TaskLinkCandidates,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def outcome_candidates(task_id: UUID, svc: Service) -> wf.TaskLinkCandidates:
    """The outcomes of the task's account, and whether each may be linked to it."""
    return svc.link_candidates(task_id)


# --- M4: outcomes and metrics -------------------------------------------------------------------


@routes.post("/outcomes", response_model=wf.OutcomeImportResult, status_code=201, responses=_ERRORS)
def record_outcomes(body: m4.OutcomeImportRequest, svc: Service) -> wf.OutcomeImportResult:
    """Record outcomes of demo accounts as ``manual_import``: all of them, or none."""
    return svc.record_outcomes(body)


@routes.get(
    "/outcomes",
    response_model=wf.OutcomePage,
    responses=_ERRORS,
    dependencies=[
        Depends(
            _known_parameters(
                frozenset(
                    {
                        "account_id",
                        "source_system",
                        "window_start",
                        "window_end",
                        "page",
                        "page_size",
                    }
                )
            )
        )
    ],
)
def outcomes(
    svc: Service,
    account_id: Annotated[
        str | None, Query(min_length=1, max_length=contract.ID_MAX_LENGTH)
    ] = None,
    source_system: SourceSystem | None = None,
    window_start: date | None = None,
    window_end: date | None = None,
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = 25,
) -> wf.OutcomePage:
    filters = _validated(
        wf.OutcomeFilters,
        {
            "account_id": account_id,
            "source_system": source_system,
            "window_start": window_start,
            "window_end": window_end,
        },
    )
    return svc.outcomes(filters, page, page_size)


@routes.post(
    "/outcomes/{outcome_id}/corrections",
    response_model=wf.OutcomeRow,
    status_code=201,
    responses=_ERRORS,
)
def correct_outcome(
    outcome_id: UUID, body: m4.CorrectOutcomeRequest, svc: Service
) -> wf.OutcomeRow:
    """Correct what a recorded outcome says, with the reason; the answer is the outcome as it
    counts now.

    The first record and every correction before it stay (``GET /outcomes`` gives them all), and
    a measure of an earlier day does not change. When the outcome was corrected since it was
    read, the answer is 409 ``outcome_changed``. Sent again under the same ``request_id``, it is
    written once.
    """
    return svc.correct_outcome(outcome_id, body)


@routes.get(
    "/outcome-windows",
    response_model=wf.OutcomeWindows,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def outcome_windows(svc: Service) -> wf.OutcomeWindows:
    """The measurement windows that have outcome records, newest first."""
    return svc.outcome_windows()


_WINDOW_PARAMETERS: Final = frozenset({"window_start", "window_end", "as_of"})


def _metrics_query(window_start: date, window_end: date, as_of: date) -> m4.RetentionMetricsQuery:
    return _validated(
        m4.RetentionMetricsQuery,
        {"window_start": window_start, "window_end": window_end, "as_of": as_of},
    )


@routes.get(
    "/coverage",
    response_model=m4.MeasurementCoverage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(_WINDOW_PARAMETERS))],
)
def coverage(
    window_start: date, window_end: date, as_of: date, svc: Service
) -> m4.MeasurementCoverage:
    """Where every outcome record of one window stands as of ``as_of``.

    ``as_of`` may not be after the simulated date (422 ``as_of_after_today``).
    """
    return svc.coverage(_metrics_query(window_start, window_end, as_of))


@routes.get(
    "/retention-metrics",
    response_model=m4.RetentionMetrics,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(_WINDOW_PARAMETERS))],
)
def retention_metrics(
    window_start: date, window_end: date, as_of: date, svc: Service
) -> m4.RetentionMetrics:
    """Logo retention, and GRR and NRR per currency, of one window as of ``as_of``.

    ``as_of`` may not be after the simulated date (422 ``as_of_after_today``).
    """
    return svc.metrics(_metrics_query(window_start, window_end, as_of))


# --- M4: experiments ------------------------------------------------------------------------------


@routes.get(
    "/experiments",
    response_model=wf.ExperimentOverview,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def experiments(svc: Service) -> wf.ExperimentOverview:
    return svc.experiments()


@routes.post("/experiments", response_model=wf.ExperimentDetail, status_code=201, responses=_ERRORS)
def create_experiment(body: ex.CreateExperimentRequest, svc: Service) -> wf.ExperimentDetail:
    """Declare an experiment (version 1) before its enrollment starts. It is never edited."""
    return svc.create_experiment(body)


@routes.get(
    "/experiments/{experiment_id}",
    response_model=wf.ExperimentDetail,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def experiment(experiment_id: UUID, svc: Service) -> wf.ExperimentDetail:
    return svc.experiment(experiment_id)


@routes.post(
    "/experiments/{experiment_id}/versions",
    response_model=wf.ExperimentDetail,
    status_code=201,
    responses=_ERRORS,
)
def new_version(
    experiment_id: UUID, body: ex.ReviseExperimentRequest, svc: Service
) -> wf.ExperimentDetail:
    """A changed design: the next version of the experiment. Earlier versions stay as they were.

    ``base_version`` must be the newest version (409 ``version_conflict`` otherwise), and the
    design must differ from it (422 ``unchanged_design``).
    """
    return svc.create_experiment(body, experiment_id)


_VERSION_PATH: Final = "/experiments/{experiment_id}/versions/{version}"


@routes.get(
    f"{_VERSION_PATH}/eligible-accounts",
    response_model=wf.EligibleAccountPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset({"page", "page_size"})))],
)
def eligible_accounts(
    experiment_id: UUID,
    version: _VERSION,
    svc: Service,
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = 25,
) -> wf.EligibleAccountPage:
    """Demo accounts this version may enroll on the simulated date, and how many others are not
    offered and why: not paying, already in it, an overlapping assignment elsewhere, stale."""
    return svc.eligible_accounts(experiment_id, version, page, page_size)


@routes.post(
    f"{_VERSION_PATH}/assignments",
    response_model=wf.EnrollmentResult,
    status_code=201,
    responses=_ERRORS,
)
def enroll(
    experiment_id: UUID, version: _VERSION, body: wf.EnrollAccountsRequest, svc: Service
) -> wf.EnrollmentResult:
    """Assign each named eligible account to an arm, at random, on the server: all or none.

    Refused when an account is already in this version (409 ``already_enrolled``), has
    an assignment elsewhere whose outcome window overlaps this one (409
    ``enrolled_elsewhere``, naming no other experiment) or a baseline snapshot more
    than 30 days old (422 ``stale_assessment``).
    """
    return svc.enroll(experiment_id, version, body)


@routes.get(
    f"{_VERSION_PATH}/assignments",
    response_model=wf.AssignmentPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset({"page", "page_size"})))],
)
def assignments(
    experiment_id: UUID,
    version: _VERSION,
    svc: Service,
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = 25,
) -> wf.AssignmentPage:
    return svc.assignments(experiment_id, version, page, page_size)


@routes.get(
    f"{_VERSION_PATH}/outcomes",
    response_model=wf.ExperimentOutcomeLinks,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def experiment_outcomes(
    experiment_id: UUID, version: _VERSION, svc: Service
) -> wf.ExperimentOutcomeLinks:
    """Each assignment matched to the recorded outcome of its own outcome window."""
    return svc.experiment_outcomes(experiment_id, version)


@routes.post(
    f"{_VERSION_PATH}/synthetic-outcomes",
    response_model=wf.SyntheticOutcomeResult,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def synthetic_outcomes(
    experiment_id: UUID, version: _VERSION, svc: Service
) -> wf.SyntheticOutcomeResult:
    """Record synthetic demo outcomes for the matured windows: illustrative, never real results."""
    return svc.generate_synthetic_outcomes(experiment_id, version)


@routes.get(
    f"{_VERSION_PATH}/analysis",
    response_model=ex.ExperimentAnalysis,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset({"as_of"})))],
)
def analysis(
    experiment_id: UUID, version: _VERSION, as_of: date, svc: Service
) -> ex.ExperimentAnalysis:
    """A descriptive summary by assigned arm: no causal effect, no statistical test, no winner.

    ``as_of`` may not be after the simulated date (422 ``as_of_after_today``).
    """
    query = _validated(ex.ExperimentAnalysisQuery, {"as_of": as_of})
    return svc.analyze(experiment_id, version, query.as_of)


@routes.get(
    f"{_VERSION_PATH}/accounts-without-outcome",
    response_model=wf.NotKnownPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset({"page", "page_size"})))],
)
def accounts_without_outcome(
    experiment_id: UUID,
    version: _VERSION,
    svc: Service,
    page: _PAGE = 1,
    page_size: _PAGE_SIZE = 25,
) -> wf.NotKnownPage:
    """The version's accounts whose window has ended without a known outcome, by account ID.

    An outcome recorded as unknown and one never recorded are listed alike, and the
    accounts' arm is not given, so that it cannot influence what is found out. An older
    version is read only (422 ``version_read_only``).
    """
    return svc.not_known(experiment_id, version, page, page_size)


@routes.post(
    f"{_VERSION_PATH}/accounts-without-outcome",
    response_model=wf.RecordedNotKnown,
    status_code=201,
    responses=_ERRORS,
)
def record_account_outcome(
    experiment_id: UUID, version: _VERSION, body: wf.RecordNotKnownRequest, svc: Service
) -> wf.RecordedNotKnown:
    """Record whether one of those accounts was retained or churned, as ``manual_import``.

    A record that said unknown stays as it was first written, and this one counts from
    today on. Sent again under the same ``request_id``, it is written once.
    """
    return svc.record_not_known(experiment_id, version, body)


@routes.get(
    "/smallest-difference",
    response_model=wf.SmallestDifference,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(frozenset(wf.PlanQuery.model_fields)))],
)
def smallest_difference(
    enrollment_start: m3.IsoDate,
    outcome_window_days: int,
    control_percent: int,
    svc: Service,
) -> wf.SmallestDifference:
    """Before a declaration: how small a difference an experiment of this design can show, for
    two shares at 80% power and a 5% level. Not a test, and not a result."""
    query = _validated(
        wf.PlanQuery,
        {
            "enrollment_start": enrollment_start,
            "outcome_window_days": outcome_window_days,
            "control_percent": control_percent,
        },
    )
    return svc.smallest_difference(query)


# --- tasks and outcomes, in time ------------------------------------------------------------------


@routes.get(
    "/task-outcome-links",
    response_model=wf.AssociationList,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def associations(svc: Service) -> wf.AssociationList:
    return svc.associations()


@routes.post(
    "/task-outcome-links",
    response_model=m4.TaskOutcomeAssociation,
    status_code=201,
    responses=_ERRORS,
)
def link(body: m4.LinkTaskOutcomeRequest, svc: Service) -> m4.TaskOutcomeAssociation:
    """Record that a completed task came before an observed outcome: a link in time, not an effect."""
    return svc.link(body)


#: The local preview's workflow routes: a local deployment only (``_local_only``, on every
#: request), each on the configured file's service.
router = APIRouter(
    tags=["v2 workflow preview"], dependencies=[Depends(_local_only), Depends(_bind_local)]
)
router.include_router(status_routes)
router.include_router(routes)


# --- helpers and installation -----------------------------------------------------------------------


def _validated[M](model: type[M], values: Mapping[str, object]) -> M:
    from pydantic import ValidationError

    try:
        return model.model_validate(dict(values))  # type: ignore[attr-defined, no-any-return]
    except ValidationError as error:
        raise WorkflowError(
            422,
            "invalid_input",
            "The request parameters did not match the expected schema.",
            [
                f"{'.'.join(str(p) for p in e['loc']) or 'query'}: {e['msg']}"
                for e in error.errors()
            ],
        ) from None


def install(
    app: FastAPI, environ: Mapping[str, str] | None = None, cfg: Config | None = None
) -> bool:
    """Add the workflow routes to ``app`` if ``workflow_enabled``; whether they were added."""
    if not workflow_enabled(environ, cfg):
        return False
    app.include_router(router, prefix="/api/v2")
    app.add_exception_handler(WorkflowError, _workflow_error)
    app.add_exception_handler(StoreError, _storage_error)
    middleware.add_local_paths(app, queries=QUERY_PATHS)
    logger.warning(
        "the V2 workflow preview is enabled under %s: local only, one fictional reviewer, "
        "no authentication, state in a local SQLite file",
        PREFIX,
    )
    return True
