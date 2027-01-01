"""Customer Intelligence and the Retention Workbench over HTTP: reads of synthetic data.

* ``GET /api/v2/portfolio/summary`` - counts and per-currency MRR, computed here.
* ``GET /api/v2/accounts`` - the prioritised account list, filtered, sorted, paged.
* ``GET /api/v2/accounts/{account_id}`` - one account, its evidence and history.
* ``GET /api/v2/accounts/{account_id}/year`` - its last 52 weeks (generated history only).
* ``GET /api/v2/cohorts/retention``, ``/lifetime``, ``/revenue`` (generated history only).

**Two guards, one set of routes.** ``routes`` holds the reads with no guard of
their own, and is never included in an application as it is:

* ``router`` - the local preview's: ``churnsense.workspace.api.install`` adds it with the
  Data Hub preview, under the same rule (the environment sets
  ``CHURNSENSE_V2_DATA_HUB_PREVIEW=1`` and the deployment is ``local``), and each request
  checks the mode again (``_local_only``).
* ``churnsense.workspace.public_api`` includes ``routes`` behind the public synthetic V2
  gate instead (``public_gate.require``, on every request). There they need no demo
  session and hold no workspace: nothing they read is a visitor's.

The two never meet in one process: the local preview needs ``deployment.mode: local``,
the public gate ``public_demo``.

**Synthetic, stateless.** Which accounts these are is the configuration's
(``accounts.chosen``). The 500 generated ones are made for every request
(``synthetic``) and discarded with the response; the generated history is read from
the one file made at the image's build (``saas_site``), and only it has the cohorts,
the movement of revenue and an account's 52 weeks. Nothing an upload to the preview
contained is here: the preview keeps nothing to give.

A query parameter the route does not take, or a single-valued one given twice,
is refused with a 422 rather than ignored, so a misspelt filter never returns an
unfiltered list that looks filtered.
"""

from __future__ import annotations

from typing import Annotated, Any, Final

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi import Path as PathParam
from fastapi.exceptions import RequestValidationError
from pydantic import TypeAdapter, ValidationError

from churnsense.api.schemas import ErrorResponse
from churnsense.exceptions import SchemaValidationError
from churnsense.saas_site import schemas as history_out
from churnsense.workspace import accounts as accounts_of
from churnsense.workspace import contract, workbench
from churnsense.workspace import workbench_schemas as out
from churnsense.workspace.api import _local_only
from churnsense.workspace.schemas import AccountStatus

SUMMARY_PATH: Final = "/portfolio/summary"
ACCOUNTS_PATH: Final = "/accounts"
RETENTION_PATH: Final = "/cohorts/retention"
LIFETIME_PATH: Final = "/cohorts/lifetime"
REVENUE_PATH: Final = "/cohorts/revenue"
#: Every read that spends the per-client ``query`` budget, besides what lies under the list's:
#: of either set of accounts, and those only the generated history has.
QUERY_PATHS: Final = frozenset({SUMMARY_PATH, ACCOUNTS_PATH})
HISTORY_QUERY_PATHS: Final = frozenset({RETENTION_PATH, LIFETIME_PATH, REVENUE_PATH})
#: The list's query parameters; those that take one value, and those that may repeat.
LIST_SCALARS: Final = frozenset(
    {"currency", "segment", "renewal_within_days", "q", "sort", "page", "page_size"}
)
LIST_REPEATABLE: Final = frozenset({"level", "status"})
#: Search text: printable, bounded.
_SEARCH = r"^[^\x00-\x1f\x7f]+$"
_ERRORS: Final = {status: {"model": ErrorResponse} for status in (400, 403, 404, 422, 429, 500)}


def _known_parameters(allowed: frozenset[str], repeatable: frozenset[str] = frozenset()):
    def check(request: Request) -> None:
        params = request.query_params
        if unknown := sorted(set(params.keys()) - allowed - repeatable):
            raise SchemaValidationError(
                f"unknown query parameter(s): {len(unknown)}; this route takes "
                f"{sorted(allowed | repeatable) or 'none'}"
            )
        if repeated := sorted(k for k in allowed if len(params.getlist(k)) > 1):
            raise SchemaValidationError(
                f"query parameter(s) {repeated} take one value each, not several"
            )

    return check


_no_parameters = _known_parameters(frozenset())


_CONTRACT_STATUS: Final = TypeAdapter(AccountStatus)


def _known_statuses(request: Request) -> None:
    """``trial_ended`` is a status of the generated history only: elsewhere it is refused as
    any other word that is not one, before the route's own check can offer it."""
    if accounts_of.history_shown():
        return
    problems = []
    for n, value in enumerate(request.query_params.getlist("status")):
        try:
            _CONTRACT_STATUS.validate_python(value)
        except ValidationError as error:
            problems += [{**e, "loc": ("query", "status", n)} for e in error.errors()]
    if problems:
        raise RequestValidationError(problems)


def _history() -> Any:
    """The generated history, where it is what this process shows; else there is no such address."""
    if not accounts_of.history_shown():
        raise HTTPException(status_code=404, detail="Not Found")
    return accounts_of.chosen()


#: The reads, with no guard of their own: never included in an application as they are.
#: ``router`` includes them for the local preview; ``churnsense.workspace.public_api``
#: behind the public gate.
routes = APIRouter()


def _trimmed(text: str | None) -> str | None:
    """A typed filter without its surrounding spaces; nothing but spaces filters nothing."""
    return (text.strip() or None) if text is not None else None


@routes.get(
    SUMMARY_PATH,
    response_model=out.PortfolioSummary,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def portfolio_summary() -> out.PortfolioSummary | Response:
    """Account counts by rule level and status, and MRR per currency, of the synthetic book.

    Every amount is per currency; no total adds two. Exposed MRR is the gross MRR of
    accounts with attention or watch signals - not a forecast of lost or saved revenue.
    """
    return accounts_of.chosen().summary()


@routes.get(
    ACCOUNTS_PATH,
    response_model=out.AccountPage,
    # ``call_group`` and ``groups`` are left out, not null, where the order has none. Every
    # other field is set where the answer is made, or it would be left out too.
    response_model_exclude_unset=True,
    responses=_ERRORS,
    dependencies=[
        Depends(_known_parameters(LIST_SCALARS, LIST_REPEATABLE)),
        Depends(_known_statuses),
    ],
)
def accounts(
    level: Annotated[list[out.LevelFilter] | None, Query()] = None,
    status: Annotated[list[out.AccountState] | None, Query()] = None,
    currency: Annotated[str | None, Query(pattern=r"^[A-Z]{3}$")] = None,
    segment: Annotated[
        str | None, Query(min_length=1, max_length=contract.LABEL_MAX_LENGTH, pattern=_SEARCH)
    ] = None,
    renewal_within_days: Annotated[int | None, Query(ge=0, le=366)] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100, pattern=_SEARCH)] = None,
    sort: out.SortKey = "priority",
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[
        int, Query(ge=1, le=workbench.MAX_PAGE_SIZE)
    ] = workbench.DEFAULT_PAGE_SIZE,
) -> out.AccountPage:
    """The accounts the rules point at first: attention, then watch, then no signals.

    ``priority`` (the default) orders by level, then the nearest renewal, then the
    account ID; ``renewal_asc`` by the nearest renewal; ``mrr_desc`` by MRR, and only
    within one ``currency``. ``call_order`` is an order of work: the levels as in
    ``priority``, and within attention the renewals with another signal, then the late
    payments, then the other renewals, then the rest; each row gives its
    ``call_group`` and ``groups`` counts every heading over the whole filtered list.
    ``renewal_within_days`` keeps assessed accounts renewing within that many days.
    ``q`` searches the account ID and name. A page past the end is the last page.
    """
    filters = workbench.Filters(
        level=workbench.level_filter(level or ()),
        status=workbench.status_filter(status or ()),
        currency=currency,
        segment=_trimmed(segment),
        renewal_within_days=renewal_within_days,
        q=_trimmed(q),
    )
    return accounts_of.chosen().page(filters, sort, page, page_size)


@routes.get(
    f"{ACCOUNTS_PATH}/{{account_id}}",
    response_model=out.AccountDetail,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def account(
    account_id: Annotated[str, PathParam(min_length=1, max_length=contract.ID_MAX_LENGTH)],
) -> out.AccountDetail | Response:
    """One synthetic account: its latest snapshot, rule assessment, evidence and history.

    Each historical assessment reads only that snapshot and earlier ones.
    """
    shown = accounts_of.chosen()
    found = shown.detail(account_id)
    if found is None:
        raise HTTPException(status_code=404, detail=shown.unknown)
    return found


# --- only of the generated history: with the other accounts these four are not installed ---------

#: As ``routes``, never included as it is.
history_routes = APIRouter()


@history_routes.get(
    f"{ACCOUNTS_PATH}/{{account_id}}/year",
    response_model=history_out.AccountYear,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def account_year(
    history: Annotated[Any, Depends(_history)],
    account_id: Annotated[str, PathParam(min_length=1, max_length=contract.ID_MAX_LENGTH)],
) -> Response:
    """The last 52 weeks of one account: its use, the calls and notices, slow support tickets,
    late invoices, and what the rules said every four weeks."""
    found = history.year(account_id)
    if found is None:
        raise HTTPException(status_code=404, detail=history.unknown)
    return found


@history_routes.get(
    RETENTION_PATH,
    response_model=history_out.RetentionByQuarter,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def cohort_retention(history: Annotated[Any, Depends(_history)]) -> Response:
    """Of the customers who joined in each quarter, how many had not left 3, 6, 9... months
    later; with the trials, and those who came back."""
    return history.answer("retention")


@history_routes.get(
    LIFETIME_PATH,
    response_model=history_out.CustomerLifetime,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def customer_lifetime(history: Annotated[Any, Depends(_history)]) -> Response:
    """The share still customers by age, by billing and by segment, with its 95% range."""
    return history.answer("lifetime")


@history_routes.get(
    REVENUE_PATH,
    response_model=history_out.RevenueMovement,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def revenue_movement(history: Annotated[Any, Depends(_history)]) -> Response:
    """What came into the MRR and what left it, month by month and per currency, and what
    became of the accounts of a year before."""
    return history.answer("revenue")


#: The local preview's reads: a local deployment only (``_local_only``, on every request).
router = APIRouter(tags=["v2 retention workbench"], dependencies=[Depends(_local_only)])
router.include_router(routes)
history_router = APIRouter(tags=router.tags, dependencies=router.dependencies)
history_router.include_router(history_routes)
