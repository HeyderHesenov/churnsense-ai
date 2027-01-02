"""Customer Intelligence and the Retention Workbench: their responses, as OpenAPI states them.

Money is ``Decimal`` and leaves as a JSON string ("1250.50"), as in the Data Hub
preview (``schemas``): no amount passes through a binary float, and no total
adds two currencies. An assessment is rule-based and says so; no model here has
a field for a probability, and every list is bounded.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from churnsense.workspace.risk import IndicatorCode

Level = Literal["attention", "watch", "no_signals"]
LevelFilter = Literal["attention", "watch", "no_signals", "not_assessed"]
SortKey = Literal["priority", "renewal_asc", "mrr_desc", "call_order"]
#: An attention account's place in ``call_order``: ``workbench.call_group`` says which is which.
CallGroup = Literal[1, 2, 3, 4]
#: What an account is, in the answers. ``trial_ended`` is not a word of the Data Hub's contract
#: (``schemas.AccountStatus``): the trial ended without a paid subscription, so the account
#: never was a customer and cannot be ``canceled``. Only the generated history has such accounts.
AccountState = Literal["trialing", "active", "past_due", "paused", "canceled", "trial_ended"]


BillingInterval = Literal["annual", "monthly"]


def _absent(value: object) -> bool:
    """A field only the generated history has is left out of other answers, never null there."""
    return value is None


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class DatasetInfo(_Model):
    """Where the accounts come from: a deterministic generator, never a customer."""

    source: Literal["synthetic"] = "synthetic"
    generator_version: str
    seed: int
    accounts: int
    as_of_date: date
    snapshots_per_account: int
    snapshot_interval_days: int
    scale: int | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history: how large its set is. Such an answer gives "
        "usage as the average week of the four weeks before a snapshot, never of 30 days, and "
        "an account that joined later has fewer snapshots.",
    )


class WeeklyUsage(_Model):
    """The average week of the four weeks ``usage_period_start`` to ``usage_period_end``."""

    active_users: Decimal | None
    sessions: Decimal | None
    key_actions: Decimal | None


class SnapshotRecord(_Model):
    """One account at one date, in the canonical contract ``account_snapshot.v0``."""

    account_external_id: str
    as_of_date: date
    status: AccountState
    mrr: Decimal
    currency: str
    account_name: str | None = None
    customer_since: date | None = None
    renewal_date: date | None = None
    canceled_at: date | None = None
    cancellation_reason: str | None = None
    segment: str | None = None
    company_size_band: str | None = None
    industry: str | None = None
    active_users: int | None = None
    seats_purchased: int | None = None
    sessions_30d: int | None = None
    key_actions_30d: int | None = None
    last_activity_at: date | None = None
    usage_period_start: date | None = None
    usage_period_end: date | None = None
    weekly: WeeklyUsage | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history, in place of the three counts above.",
    )


class EvidenceValue(_Model):
    """A value a rule read: the canonical field, the snapshot it is from, the value."""

    field: str
    as_of_date: date
    value: int | date | str


class Indicator(_Model):
    code: IndicatorCode = Field(description="Stable code of the rule that fired.")
    severity: Literal["attention", "watch"]
    title: str
    explanation: str = Field(description="What was observed, in business terms.")
    observed: Decimal | None = Field(
        description="The value the rule compared, in `unit`. A percentage is cut to one "
        "decimal place for reading; the level was decided on the exact whole-number values."
    )
    unit: Literal["days", "percent"] | None
    rule: str = Field(description="The rule and its thresholds, in words.")
    observed_on: date = Field(description="The snapshot date the evidence is from.")
    compared_with: date | None = Field(
        description="For a usage trend: the earlier snapshot whose 30-day period was compared."
    )
    evidence: list[EvidenceValue]


class RuleNotApplied(_Model):
    rule: IndicatorCode
    reason: str


class Assessment(_Model):
    """A rule-based assessment of one snapshot. Not a prediction: there is no probability."""

    method: Literal["rules"]
    method_version: str
    as_of_date: date
    eligibility: Literal["assessed", "not_assessed"] = Field(
        description="assessed: an active or past_due account. not_assessed: a trialing, "
        "paused or canceled account, which these rules do not apply to - not one without risk."
    )
    level: Level | None = Field(description="null when the account is not assessed.")
    not_assessed_reason: str | None
    indicators: list[Indicator] = Field(description="Attention first, then watch.")
    rules_not_applied: list[RuleNotApplied] = Field(
        description="Rules the snapshot's data could not support, and why."
    )
    trend_compared_with: date | None


class AccountRow(_Model):
    account_id: str
    account_name: str | None
    status: AccountState
    segment: str | None
    company_size_band: str | None
    industry: str | None
    currency: str
    mrr: Decimal
    renewal_date: date | None
    days_to_renewal: int | None = Field(
        description="Days from the snapshot to a valid upcoming renewal of an assessed "
        "account; null otherwise."
    )
    assessment: Assessment
    next_step_context: str = Field(
        description="What the evidence points the team to look at first. Not a proven intervention."
    )
    call_group: CallGroup | None = Field(
        default=None,
        description="Only with sort=call_order. Which attention accounts the row stands with: "
        "1 the renewal rule and at least one other signal, 2 payment past due without a close "
        "renewal, 3 the renewal rule alone, 4 the other signals; null outside attention. An "
        "order of work, not a prediction.",
    )
    billing_interval: BillingInterval | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history. A monthly account has no renewal date.",
    )


class ListGroup(_Model):
    """One heading of ``sort=call_order``: the matching accounts on every page, not on one."""

    level: Level | None = Field(description="null for the accounts that are not assessed.")
    call_group: CallGroup | None = Field(description="1 to 4 within attention, else null.")
    accounts: int


class AppliedFilters(_Model):
    level: list[LevelFilter]
    status: list[AccountState]
    currency: str | None
    segment: str | None
    renewal_within_days: int | None
    q: str | None


class AccountPage(_Model):
    """The prioritised account list: one page of the accounts that match."""

    dataset: DatasetInfo
    total: int = Field(description="Accounts matching the filters.")
    page: int
    page_size: int
    pages: int
    sort: SortKey
    filters: AppliedFilters
    rows: list[AccountRow]
    notes: list[str]
    groups: list[ListGroup] | None = Field(
        default=None,
        description="Only with sort=call_order: every heading in the order of the list, zero "
        "included, with its accounts among all that match. They add up to total.",
    )


class Subscription(_Model):
    status: AccountState
    mrr: Decimal
    currency: str
    customer_since: date | None
    tenure_days: int | None = Field(
        description="Days from customer_since to the snapshot. In the generated history, only the "
        "days it was a customer: not those after it left, nor those before it came back."
    )
    renewal_date: date | None
    days_to_renewal: int | None
    canceled_at: date | None
    cancellation_reason: str | None
    billing_interval: BillingInterval | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history. A monthly account has no renewal date.",
    )
    returned_on: date | None = Field(
        default=None,
        exclude_if=_absent,
        description="The day the account last came back after it had left. Only of the generated "
        "history, and only of an account that came back.",
    )
    earlier_days_known: bool | None = Field(
        default=None,
        exclude_if=_absent,
        description="With returned_on. false: when it left before its first return is not in the "
        "data, so tenure_days begins with that return and not with customer_since.",
    )


class HistoryEntry(_Model):
    snapshot: SnapshotRecord
    assessment: Assessment = Field(
        description="The rules applied to this snapshot with only this and earlier snapshots."
    )


class AccountDetail(_Model):
    """One account: its latest snapshot and assessment, and its bounded history."""

    dataset: DatasetInfo
    account_id: str
    account_name: str | None
    latest: SnapshotRecord
    subscription: Subscription
    assessment: Assessment
    next_step_context: str
    history: list[HistoryEntry] = Field(description="Every snapshot, oldest first.")
    notes: list[str]


class LevelCounts(_Model):
    attention: int
    watch: int
    no_signals: int


class NotAssessedCounts(_Model):
    trialing: int
    paused: int
    canceled: int
    trial_ended: int | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history: trials that ended without a paid "
        "subscription. These accounts never were customers.",
    )


class CurrencySummary(_Model):
    """One currency's accounts and recurring revenue. Never added to another currency's."""

    currency: str
    accounts: int
    eligible_accounts: int
    excluded_accounts: int
    levels: LevelCounts
    active_mrr: Decimal = Field(
        description="MRR of the assessed (active and past_due) accounts in this currency."
    )
    attention_mrr: Decimal
    watch_mrr: Decimal
    no_signals_mrr: Decimal
    exposed_mrr: Decimal = Field(
        description="attention_mrr + watch_mrr: the gross recurring revenue of accounts "
        "showing attention or watch signals. Not predicted loss, expected churn, revenue "
        "saved, retention impact or recoverable revenue."
    )


class RenewalWindow(_Model):
    from_days: int
    to_days: int
    severity: Literal["attention", "watch"]
    accounts: int


class RuleDescription(_Model):
    code: IndicatorCode
    rule: str


class RuleCount(_Model):
    """How many assessed accounts one rule marks, attention and watch together."""

    code: IndicatorCode
    accounts: int


class Methodology(_Model):
    method: Literal["rules"]
    method_version: str
    rules: list[RuleDescription]
    statement: str


class FirstWeekRenewals(_Model):
    """How many of the nearest renewals belong to the first week of the generated history.

    The generator starts many accounts at once in that week, and annual contracts renew on the
    day they began: a crowd of renewals then is how the demo data begins.
    """

    joined_from: date
    joined_to: date
    to_days: int = Field(description="The end of the rule window nearest to today.")
    accounts: int = Field(description="Assessed accounts of that week renewing in the window.")
    of: int = Field(description="Every assessed account renewing in the window.")


class PortfolioSummary(_Model):
    """Every portfolio number, computed by the service: a front end only shows them."""

    dataset: DatasetInfo
    total_accounts: int
    eligible_accounts: int
    excluded_accounts: int
    not_assessed: NotAssessedCounts
    levels: LevelCounts
    currencies: list[CurrencySummary] = Field(description="One entry per currency, by code.")
    renewals: list[RenewalWindow] = Field(
        description="Assessed accounts renewing within each rule window. Counts, not amounts."
    )
    methodology: Methodology
    definitions: dict[str, str]
    notes: list[str]
    rule_counts: list[RuleCount] | None = Field(
        default=None,
        description="Assessed accounts each rule marks, one entry per rule, zero included. An "
        "account under several rules is counted once in each, so the counts are never added.",
    )
    first_week_renewals: FirstWeekRenewals | None = Field(
        default=None,
        exclude_if=_absent,
        description="Only of the generated history.",
    )
