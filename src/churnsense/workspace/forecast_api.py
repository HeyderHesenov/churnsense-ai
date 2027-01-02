"""The forecast over HTTP: four reads of what the site's file holds (``saas_site.forecast``).

* ``GET /api/v2/forecast`` - the portfolio: tiers, expected leavers and losses, the rules beside
  the forecast, and the first 25 calls.
* ``GET /api/v2/forecast/evidence`` - how the forecast did on data it had not seen.
* ``GET /api/v2/forecast/accounts`` - the accounts by their forecast, filtered, in four views.
* ``GET /api/v2/forecast/accounts/{account_id}`` - one account's.

They are release 4 of V2.5: there only where ``deployment.v2_forecast`` says ``shown``, which is
checked when they are installed and again on every request. They are addresses of their own, so
no other answer of V2 knows of the forecast, and each is the same whether it is shown or not.
Nothing is worked out for a request: no model is in this process, nor in the image.
"""

from __future__ import annotations

from typing import Annotated, Any, Final

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi import Path as PathParam

from churnsense.saas_site import forecast_schemas as out
from churnsense.workspace import accounts as accounts_of
from churnsense.workspace import contract, workbench
from churnsense.workspace import workbench_schemas as shown
from churnsense.workspace.api import _local_only
from churnsense.workspace.workbench_api import (
    _ERRORS,
    _SEARCH,
    LIST_REPEATABLE,
    LIST_SCALARS,
    _known_parameters,
    _no_parameters,
    _trimmed,
)

FORECAST_PATH: Final = "/forecast"
EVIDENCE_PATH: Final = f"{FORECAST_PATH}/evidence"
ACCOUNTS_PATH: Final = f"{FORECAST_PATH}/accounts"
#: Every one spends the per-client ``query`` budget; those of one account lie under the last.
QUERY_PATHS: Final = frozenset({FORECAST_PATH, EVIDENCE_PATH, ACCOUNTS_PATH})
_SCALARS: Final = (LIST_SCALARS - {"sort"}) | {"order", "view"}


def forecasts() -> Any:
    """The accounts, where their forecast is shown; else there is no such address."""
    if not accounts_of.forecast_shown():
        raise HTTPException(status_code=404, detail="Not Found")
    return accounts_of.chosen()


Forecasts = Annotated[Any, Depends(forecasts)]
#: Never included as it is: ``router`` and ``public_api`` put their guard before it.
routes = APIRouter()


@routes.get(
    FORECAST_PATH,
    response_model=out.ForecastOverview,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def forecast(found: Forecasts) -> Response:
    """How many accounts may leave within 30, 60 and 90 days and what they pay, per currency;
    the four tiers, what the rules say of the same accounts, and who to call first."""
    return found.answer("forecast")


@routes.get(
    EVIDENCE_PATH,
    response_model=out.ForecastEvidence,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def forecast_evidence(found: Forecasts) -> Response:
    """What the forecast, a simple way and the rules each found on data the model had never
    seen, where the forecast is weak, and whether its chances were right on average."""
    return found.answer("evidence")


@routes.get(
    ACCOUNTS_PATH,
    response_model=out.ForecastPage,
    responses=_ERRORS,
    dependencies=[Depends(_known_parameters(_SCALARS, LIST_REPEATABLE | {"tier"}))],
)
def forecast_accounts(
    found: Forecasts,
    level: Annotated[list[shown.LevelFilter] | None, Query()] = None,
    status: Annotated[list[shown.AccountState] | None, Query()] = None,
    tier: Annotated[list[out.Tier] | None, Query()] = None,
    currency: Annotated[str | None, Query(pattern=r"^[A-Z]{3}$")] = None,
    segment: Annotated[
        str | None, Query(min_length=1, max_length=contract.LABEL_MAX_LENGTH, pattern=_SEARCH)
    ] = None,
    renewal_within_days: Annotated[int | None, Query(ge=0, le=366)] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100, pattern=_SEARCH)] = None,
    view: out.View | None = None,
    order: out.ForecastOrder = "forecast",
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[
        int, Query(ge=1, le=workbench.MAX_PAGE_SIZE)
    ] = workbench.DEFAULT_PAGE_SIZE,
) -> out.ForecastPage:
    """The accounts with the highest chance of leaving first.

    ``order=expected_loss`` puts the highest expected loss first, and only within one
    ``currency``. Accounts too new for a forecast come after those with one, and accounts that
    do not pay after them; ``headings`` counts each. ``view`` keeps the accounts where only the
    rules point (``only_rules``: Attention with a forecast below the average), where only the
    forecast does (``only_forecast``: no signal and twice the average or more), those with a
    signal other than the renewal (``early_warning``), or the too new (``too_new``); ``views``
    counts all four under the same filters. A page past the end is the last page.
    """
    filters = workbench.Filters(
        level=workbench.level_filter(level or ()),
        status=workbench.status_filter(status or ()),
        currency=currency,
        segment=_trimmed(segment),
        renewal_within_days=renewal_within_days,
        q=_trimmed(q),
    )
    tiers = tuple(t for t in out.TIERS if t in (tier or ()))
    return found.forecast_page(filters, order, view, tiers, page, page_size)


@routes.get(
    f"{ACCOUNTS_PATH}/{{account_id}}",
    response_model=out.AccountForecastAnswer,
    responses=_ERRORS,
    dependencies=[Depends(_no_parameters)],
)
def account_forecast(
    found: Forecasts,
    account_id: Annotated[str, PathParam(min_length=1, max_length=contract.ID_MAX_LENGTH)],
) -> out.AccountForecastAnswer:
    """One account's chance of leaving within 30, 60 and 90 days and what raises it most, or why
    it has no forecast."""
    answer = found.account_forecast(account_id)
    if answer is None:
        raise HTTPException(status_code=404, detail=found.unknown)
    return answer


#: The local preview's: a local deployment only (``_local_only``, on every request).
router = APIRouter(tags=["v2 forecast"], dependencies=[Depends(_local_only)])
router.include_router(routes)
