"""What the site answers about the forecast: one account's, the portfolio's, and its evidence.

Everything was worked out when the site's file was built (``forecast``); nothing here is made for
a request. Money is ``Decimal`` and leaves as a JSON string, one currency at a time. So does a
percentage, and each says how it was rounded. The forecast and the rules are two opinions: no
field here adds them up into one score or level.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, Field

from churnsense.workspace.workbench_schemas import (
    AccountRow,
    AppliedFilters,
    DatasetInfo,
    Level,
)

#: Whether there is a forecast, and if not, why.
Standing = Literal["forecast", "too_new", "not_paying"]
STANDINGS: Final[tuple[Standing, ...]] = ("forecast", "too_new", "not_paying")
#: The 90-day chance against the average: below it, up to twice, up to four times, and above.
Tier = Literal["below_average", "one_to_two", "two_to_four", "four_or_more"]
TIERS: Final[tuple[Tier, ...]] = ("below_average", "one_to_two", "two_to_four", "four_or_more")
#: What a reason is about, and below it which of the forecast's groups it is.
About = Literal[
    "renewal",
    "usage",
    "support",
    "contract",
    "survey",
    "customer_age",
    "payment",
    "price",
    "calls",
    "contact",
]
ReasonCode = Literal[
    "renewal",
    "usage_falling",
    "usage_low",
    "usage_missing",
    "support",
    "contract",
    "survey",
    "customer_age",
    "payment",
    "price",
    "calls",
    "contact_changed",
]
ABOUT: Final[dict[ReasonCode, About]] = {
    "renewal": "renewal",
    "usage_falling": "usage",
    "usage_low": "usage",
    "usage_missing": "usage",
    "support": "support",
    "contract": "contract",
    "survey": "survey",
    "customer_age": "customer_age",
    "payment": "payment",
    "price": "price",
    "calls": "calls",
    "contact_changed": "contact",
}
Way = Literal["forecast", "simple", "rules"]
View = Literal["only_rules", "only_forecast", "early_warning", "too_new"]
VIEWS: Final[tuple[View, ...]] = ("only_rules", "only_forecast", "early_warning", "too_new")
ForecastOrder = Literal["forecast", "expected_loss"]

#: Shown as "less than" this, never as zero.
SMALLEST_PERCENT: Final = Decimal("0.1")
NOTE_SYNTHETIC: Final = (
    "All of the data is synthetic. The generator wrote the relations the model finds, so this "
    "does not show how well a forecast would do for real customers."
)
NOTE_TWO_OPINIONS: Final = (
    "The forecast and the rules are two separate opinions. They are shown beside each other and "
    "never added up into one score."
)

DEFINITIONS: Final = {
    "chance": "The chance that the account cancels its core subscription within 30, 60 or 90 days "
    "after the day the forecast was made for. A chance under 0.1% is not zero: show it as less "
    "than 0.1%.",
    "average": "Of the accounts the same model was tested on, on four past days, the share that "
    "left within 90 days. The tiers are measured against it.",
    "tier": "The 90-day chance against that average: below it, one to two times, two to four "
    "times, and four times or more.",
    "expected_loss": "The 90-day chance multiplied by the MRR of the core subscription. Add-ons "
    "are not in it, so it can be less than the chance multiplied by the MRR shown elsewhere. It "
    "is an average over many accounts, not what one account will cost, and amounts in two "
    "currencies are never added. A total is rounded once, so it can differ by some cents from the "
    "sum of its accounts.",
    "reasons": "Up to three things that raised this account's chance most, the strongest first. "
    "They say what the model leaned on, not why a customer leaves.",
    "no_reasons": "Nothing raised the chance of this account noticeably above the average. It "
    "is an answer, not missing data.",
    "calls": "How recently the team called the account is one of the things the model sees. It "
    "does not show that a call makes a customer leave: the team calls accounts it worries about.",
    "too_new": "A customer for 60 days or less has too little history for a forecast. Only the "
    "rules assess it.",
    "not_paying": "The forecast is of accounts with a paid core subscription. An account on a "
    "trial, or one that has left, has none.",
}


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


# --- one account ----------------------------------------------------------------------------------


class Average(_Model):
    """What the tiers are measured against: a share counted on past days, not a forecast."""

    percent: Decimal = Field(description="Rounded to four decimal places.")
    left: int
    accounts: int = Field(description="An account counts once on each of the past days.")


class Chance(_Model):
    days: Literal[30, 60, 90]
    percent: Decimal = Field(
        description="Rounded to two decimal places. Under `smallest_percent` it is shown as less "
        "than that, never as zero."
    )


class Reason(_Model):
    code: ReasonCode
    about: About


class ExpectedLoss(_Model):
    amount: Decimal = Field(description="The unrounded 90-day chance times `mrr`, to the cent.")
    mrr: Decimal
    currency: str
    mrr_is: Literal["core_subscription"] = Field(
        description="Which MRR it is: of the core subscription alone. The MRR of the account's "
        "row includes its add-ons."
    )


class AccountForecast(_Model):
    """The forecast of one account, or why it has none."""

    account_id: str
    standing: Standing
    made_for: date = Field(description="The forecast knows what had happened by the end of it.")
    model_version: str = Field(description="The same as the proof's (`ForecastEvidence`).")
    chances: list[Chance] | None = Field(
        description="Within 30, 60 and 90 days, never falling. null without a forecast."
    )
    tier: Tier | None
    times_average: Decimal | None = Field(
        description="The 90-day chance over the average, cut to one decimal place."
    )
    expected_loss: ExpectedLoss | None
    reasons: list[Reason] | None = Field(
        description="Up to three, the strongest first. Empty: nothing raises the chance "
        "noticeably (`definitions.no_reasons`). null: there is no forecast."
    )
    customer_days: int | None = Field(description="Only with `too_new`.")


class ForecastShared(_Model):
    """What every answer with an account's forecast says once."""

    average: Average
    smallest_percent: Decimal
    definitions: dict[str, str]
    notes: list[str]


class AccountForecastAnswer(ForecastShared):
    dataset: DatasetInfo
    forecast: AccountForecast


class ForecastRow(_Model):
    account: AccountRow
    forecast: AccountForecast
    early_warning: bool = Field(description="The rules see a signal other than the renewal.")


class ViewCount(_Model):
    view: View
    accounts: int


class StandingCount(_Model):
    standing: Standing
    accounts: int


class ForecastPage(ForecastShared):
    """The accounts by their forecast: those with one first, then the too new, then the rest."""

    dataset: DatasetInfo
    total: int = Field(description="Accounts matching the filters and the view.")
    page: int
    page_size: int
    pages: int
    order: ForecastOrder
    view: View | None
    tier: list[Tier]
    filters: AppliedFilters
    headings: list[StandingCount] = Field(
        description="In the order of the list, zero included. They add up to total."
    )
    views: list[ViewCount] = Field(
        description="Each view under the same filters. An account can be in two of them."
    )
    rows: list[ForecastRow]


# --- the portfolio --------------------------------------------------------------------------------


class ForecastCounts(_Model):
    paying: int
    with_forecast: int
    too_new: int
    not_paying: int


class CurrencyForecast(_Model):
    currency: str
    accounts: int
    expected_leavers: Decimal
    expected_loss: Decimal
    mrr: Decimal = Field(description="Core subscriptions of the accounts with a forecast.")


class Horizon(_Model):
    """What is expected within some days, for the accounts with a forecast."""

    days: Literal[30, 60, 90]
    mean_percent: Decimal
    expected_leavers: Decimal = Field(description="The sum of the chances, to one decimal place.")
    currencies: list[CurrencyForecast] = Field(description="Never added to one another.")


class TierSummary(_Model):
    tier: Tier
    accounts: int
    expected_leavers: Decimal = Field(description="Within 90 days.")
    tested: int = Field(description="Accounts of this tier on the four past days.")
    tested_left: int = Field(description="How many of those left within 90 days.")
    tested_left_percent: Decimal = Field(description="Rounded to one decimal place.")


class LevelTier(_Model):
    level: Level
    tier: Tier
    accounts: int


class LevelCount(_Model):
    level: Level
    accounts: int


class CallsByCurrency(_Model):
    currency: str
    accounts: int
    calls: int


class CallRow(_Model):
    place: int = Field(description="In its own currency: places of two currencies do not compare.")
    account_id: str
    account_name: str
    level: Level = Field(description="What the rules say, beside the forecast and not in it.")
    forecast: AccountForecast


class CallList(_Model):
    """Who to call first by expected loss: the calls divided by the accounts of each currency."""

    calls: int
    currencies: list[CallsByCurrency]
    rows: list[CallRow]
    also_simple_way: int = Field(
        description="How many of them the simple way would call too: billed yearly and renewing "
        "within 90 days, the highest MRR first."
    )
    also_rules: int = Field(description="And how many by the rules: Attention, highest MRR first.")


class PastDay(_Model):
    """An earlier forecast and what then happened, within 90 days."""

    day: date
    accounts: int
    expected: Decimal = Field(description="To one decimal place.")
    left: int


class FirstWeekEffect(_Model):
    """How much of today's mean is how the demo data begins, and not what customers did."""

    joined_from: date
    joined_to: date
    accounts: int
    mean_percent: Decimal
    others_mean_percent: Decimal


class ForecastOverview(ForecastShared):
    dataset: DatasetInfo
    made_for: date
    model_version: str
    accounts: ForecastCounts
    horizons: list[Horizon]
    tiers: list[TierSummary]
    levels_by_tier: list[LevelTier] = Field(
        description="Accounts with a forecast, by what the rules say and by tier."
    )
    too_new_levels: list[LevelCount]
    views: list[ViewCount]
    call_list: CallList
    past_days: list[PastDay] = Field(
        description="All four days of the test. One alone misleads: the forecast was too low on "
        "some and too high on another."
    )
    first_week: FirstWeekEffect


# --- the evidence ---------------------------------------------------------------------------------


class Found(_Model):
    """What one way of choosing whom to call found: accounts that left within 90 days."""

    leavers: Decimal
    accounts: Decimal = Field(description="Different accounts: one can be called on two days.")


class CallsFound(_Model):
    calls_a_day: int
    calls: int = Field(description="On the four days together.")
    forecast: Found
    simple: Found
    rules: Found


class CallsFoundMean(CallsFound):
    seeds_ahead: int = Field(description="Seeds where the forecast found more than simple.")


class SeedFound(_Model):
    seed: int
    forecast: int
    simple: int
    rules: int


class Gain(_Model):
    """Leavers more in 100 calls: the mean of the ten seeds and its 95% interval."""

    against: Literal["simple", "rules"]
    mean: Decimal
    low: Decimal
    high: Decimal


class Fit(_Model):
    """Whether the chances were right on average, and how well they sorted the accounts."""

    days: Literal[30, 60, 90]
    ratio: Decimal = Field(description="The mean forecast over the share that left: 1 is right.")
    left_percent: Decimal
    pr_auc: Decimal = Field(
        description="How well the accounts that left stand above the others. A forecast that "
        "knows nothing has the share that left."
    )


class Tenth(_Model):
    tenth: int = Field(description="1 is the tenth of the accounts with the lowest forecast.")
    forecast_percent: Decimal
    left_percent: Decimal


class Tenths(_Model):
    days: Literal[30, 60, 90]
    tenths: list[Tenth]


class GroupFit(_Model):
    """The 90-day forecast among some of the accounts."""

    about: Literal["segment", "currency", "billing", "customer_age", "usage_data"]
    group: str
    accounts: Decimal
    leavers: Decimal
    left_percent: Decimal
    forecast_percent: Decimal
    pr_auc: Decimal | None
    times_share: Decimal | None = Field(
        description="PR-AUC over the share that left: how many times better than knowing nothing."
    )


class MrrFound(_Model):
    """MRR of the accounts found in 100 calls, for one seed and one currency."""

    seed: int
    currency: str
    forecast: Decimal
    simple: Decimal
    rules: Decimal


class Measured(_Model):
    """One set of data, or the mean of several, measured in the same way."""

    seeds: list[int]
    calls: list[CallsFound]
    fit: list[Fit]
    tenths: list[Tenths]
    groups: list[GroupFit]


class TestSeeds(Measured):
    """Ten sets of data the model had never seen: the evidence. Every figure is their mean."""

    __test__ = False  # not a test, whatever pytest makes of its name

    calls: list[CallsFoundMean]  # type: ignore[assignment]
    found: list[SeedFound] = Field(description="Leavers in 100 calls, seed by seed.")
    gains: list[Gain]


class SimpleFindsMore(_Model):
    """Where the simple way finds leavers with more MRR than the forecast does."""

    pairs: int = Field(description="Pairs of a seed and a currency.")
    of: int
    which: list[MrrFound]


class ForecastEvidence(_Model):
    """How the forecast did on data it had not seen, from the stored results of its proof."""

    dataset: DatasetInfo
    model_version: str
    test_days: list[date]
    training_days: list[date]
    headline: CallsFoundMean = Field(
        description="100 calls, the mean of the ten seeds the model had never seen."
    )
    stayed_percent: Decimal = Field(
        description="Of the headline's calls by the forecast, the share that went to accounts "
        "that did not leave within 90 days."
    )
    tested: TestSeeds
    site: Measured = Field(
        description="The data this site shows. It was used while the model was built and did "
        "better than the mean, so it is not the evidence."
    )
    mrr: list[MrrFound] = Field(description="The ten seeds, then the site's.")
    simple_finds_more: SimpleFindsMore
    not_seen: list[
        Literal[
            "after_the_day",
            "cancellation_reasons",
            "generators_hidden_facts",
            "pilot_groups",
        ]
    ] = Field(description="What the model is not given.")
    definitions: dict[str, str]
    notes: list[str]
