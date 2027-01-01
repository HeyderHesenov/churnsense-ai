"""The rules on the generated history: the engine's own decisions, said in weeks.

The history knows usage by week. As in the proof (``saas_forecast.rules``), the engine
(``workspace.risk``) is given the average week of the last 4 and of the 4 before, on snapshots
28 days apart, as whole hundredths, and so are the seats they are compared with. It decides
every level and every signal; nothing here has a threshold of its own.

What the engine says of these snapshots is not what a reader may be told: it writes "30-day
sessions", and its numbers are a hundred times the real ones. ``assess`` puts the real weekly
averages back and says each sentence of the usage rules in weeks. The other sentences are the
engine's, word for word.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Final

from churnsense.workspace import risk
from churnsense.workspace.snapshot import Snapshot

SNAPSHOT_DAYS: Final = 28
USAGE_WEEKS: Final = 4
RULES: Final = risk.Rules(trend_min_gap_days=SNAPSHOT_DAYS, trend_max_gap_days=SNAPSHOT_DAYS)
#: The same thresholds as ``risk.METHOD_VERSION``, over weeks instead of 30 days.
METHOD_VERSION: Final = f"{risk.METHOD_VERSION}-weekly"
#: An account whose trial ended without a paid subscription. It never was a customer, so it is
#: not ``canceled``; the Data Hub's contract has no word for it, because no customer has it.
TRIAL_ENDED: Final = "trial_ended"
TRIAL_ENDED_REASON: Final = (
    "Trial ended: the account never had a paid subscription, so these retention rules do not apply."
)
MONTHLY_NO_RENEWAL: Final = "The account pays monthly, so it has no renewal date."

_WORDS: Final = {
    "sessions_decline": ("sessions_30d", "sessions"),
    "key_actions_decline": ("key_actions_30d", "key product actions"),
}
#: The engine's name of a usage count, and the name of the weekly average it was given.
WEEKLY: Final = {
    "active_users": "weekly_active_users",
    "sessions_30d": "weekly_sessions",
    "key_actions_30d": "weekly_key_actions",
}


@dataclass(frozen=True, slots=True)
class Week:
    """The average week of the 4 weeks a snapshot closes, in whole hundredths."""

    active_users: int | None
    sessions: int | None
    key_actions: int | None


def hundredths(value: int) -> str:
    """A whole number of hundredths as a reader writes it: 1425 is ``14.25``."""
    return f"{value // 100}.{value % 100:02}"


def _read(value: int) -> str:
    return f"{value // 100:,}.{value % 100:02}"


def _rule(code: str) -> str:
    if code in _WORDS:
        return (
            f"Average weekly {_WORDS[code][1]} over 4 weeks against the 4 weeks before (a "
            f"snapshot {SNAPSHOT_DAYS} days earlier): attention at a fall of "
            f"{RULES.decline_attention_percent}% or more; watch from "
            f"{RULES.decline_watch_percent}% to under {RULES.decline_attention_percent}%."
        )
    if code == "low_active_user_coverage":
        return (
            "Average weekly active users as a share of purchased seats: attention below "
            f"{RULES.coverage_attention_below_percent}%; watch from "
            f"{RULES.coverage_attention_below_percent}% to below "
            f"{RULES.coverage_watch_below_percent}%."
        )
    return RULES.text(code)


def describe() -> dict[str, str]:
    """Every rule in words, in the engine's order."""
    return {code: _rule(code) for code in risk.RULE_ORDER}


def _said(i: risk.Indicator) -> risk.Indicator:
    """The engine's indicator with the real averages, in the words of weeks."""
    if i.code in _WORDS:
        words = _WORDS[i.code][1]
        before, now = i.evidence
        assert isinstance(before.value, int) and isinstance(now.value, int)
        explanation = (
            f"Average weekly {words} fell from {_read(before.value)} to {_read(now.value)} "
            f"({i.observed}% lower) against the 4 weeks to {before.as_of_date.isoformat()}."
        )
        evidence = tuple(
            replace(e, field=WEEKLY[e.field], value=hundredths(int(str(e.value))))
            for e in i.evidence
        )
    elif i.code == "low_active_user_coverage":
        users, seats = i.evidence
        assert isinstance(users.value, int) and isinstance(seats.value, int)
        bought = seats.value // 100
        explanation = (
            f"{_read(users.value)} active users in an average week for {bought:,} purchased "
            f"seat{'' if bought == 1 else 's'}: {i.observed}% coverage."
        )
        evidence = (
            replace(users, field=WEEKLY[users.field], value=hundredths(users.value)),
            replace(seats, value=bought),
        )
    else:
        return replace(i, rule=_rule(i.code))
    return replace(i, explanation=explanation, rule=_rule(i.code), evidence=evidence)


def _skipped(r: risk.SkippedRule, *, compared: bool, before: Week | None) -> risk.SkippedRule:
    """Why a rule was not applied, in the words of weeks."""
    if r.rule == "renewal_due":
        return replace(r, reason=MONTHLY_NO_RENEWAL)
    if r.rule == "low_active_user_coverage":
        return replace(r, reason="No week of usage is known for the last 4 weeks.")
    if r.rule not in _WORDS:
        return r
    metric, words = _WORDS[r.rule]
    if not compared:
        reason = (
            f"No snapshot {SNAPSHOT_DAYS} days before this one, so there are no earlier 4 weeks "
            "to compare."
        )
    elif before is not None and getattr(before, metric.removesuffix("_30d")) == 0:
        reason = f"The 4 weeks before had no {words}, so a decline cannot be measured."
    else:
        reason = f"Weekly {words} are not known for both periods, so no trend."
    return replace(r, reason=reason)


def _given(s: Snapshot, week: Week) -> Snapshot:
    """What the engine is given: the averages as hundredths, and the seats like them."""
    return replace(
        s,
        active_users=week.active_users,
        sessions_30d=week.sessions,
        key_actions_30d=week.key_actions,
        seats_purchased=None if s.seats_purchased is None else s.seats_purchased * 100,
    )


def assess(
    current: Snapshot, week: Week, earlier: Sequence[tuple[Snapshot, Week]] = ()
) -> risk.Assessment:
    """The engine's assessment of ``current``, said in weeks. ``current`` holds no usage itself."""
    if current.status == TRIAL_ENDED:
        return risk.Assessment(
            account_id=current.account_external_id,
            as_of_date=current.as_of_date,
            status=current.status,
            assessed=False,
            level=None,
            not_assessed_reason=TRIAL_ENDED_REASON,
            indicators=(),
            skipped=(),
            trend_baseline=None,
            method_version=METHOD_VERSION,
        )
    found = risk.assess(_given(current, week), [_given(s, w) for s, w in earlier], RULES)
    before = next((w for s, w in earlier if s.as_of_date == found.trend_baseline), None)
    return replace(
        found,
        method_version=METHOD_VERSION,
        indicators=tuple(_said(i) for i in found.indicators),
        skipped=tuple(
            _skipped(r, compared=found.trend_baseline is not None, before=before)
            for r in found.skipped
        ),
    )


def average(value: int | None) -> Decimal | None:
    """An average as the API gives it: hundredths, exactly."""
    return None if value is None else Decimal(value).scaleb(-2)
