"""The forecast as the site shows it, worked out once while the site's file is built.

The proof's own model (``saas_forecast``, frozen) is trained here on the ten training days of the
site's data, measured again on the four test days, and asked about everybody on the data's last
day. Only what it answers goes into the file: no model, no training row, nothing a server could
run. The build stops when the measured result is not the one the proof stored, so what the site
shows and what the proof speaks of are one model (``version``).

Nothing here changes the frozen modules; they are called as they are. Nothing here is imported
by the server, which reads ready rows (``book``).
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal
from typing import Any, Final

import numpy as np
import pandas as pd
import shap
import sklearn

from churnsense.saas_forecast import choose, features, measure, model, proof, protocol, reasons
from churnsense.saas_history import expected
from churnsense.saas_site import cohorts
from churnsense.saas_site import forecast_schemas as out
from churnsense.workspace import workbench
from churnsense.workspace import workbench_schemas as shown

#: The one horizon everything but the three chances is about.
MAIN: Final = 90
LEVELS: Final[tuple[shown.Level, ...]] = ("attention", "watch", "no_signals")
#: A chance is settled here and nowhere else: past this many decimal places two processors may
#: differ, and no figure the site shows needs more.
SETTLED: Final = 9

NOTE_FIRST_WEEK: Final = (
    "Today's mean chance is above the share that left in the test mainly because of how the demo "
    "data begins: many accounts start in its first week, and their yearly contracts renew "
    "together in early November."
)
NOTE_TEST_DAYS: Final = (
    "The four past days are of the data this site shows, which was used while the model was "
    "built. The evidence is the ten sets of data it had never seen."
)
NOTE_SITE_SEED: Final = (
    "The data this site shows was used while the model was built, and the forecast does better "
    "on it than on the mean of the ten new sets. So the headline is the mean of the ten."
)
NOTE_MOST_STAY: Final = (
    "Most of the calls go to accounts that would not have left: leaving is rare, and the forecast "
    "only makes finding it more likely."
)
NOTE_MRR: Final = (
    "The forecast finds more leavers, not always more MRR: in some sets of data and currencies "
    "the simple way finds leavers who pay more."
)
NOTE_MONTHLY: Final = (
    "The forecast is weakest for accounts billed monthly: they have no renewal date to lean on."
)
NOTE_CALLS: Final = (
    "This tests whether the forecast finds the accounts that leave. Whether a call keeps them is "
    "another question, and nothing here answers it."
)
EVIDENCE_DEFINITIONS: Final = {
    "forecast": "Called in the order of expected loss: the 90-day chance times the MRR.",
    "simple": "Called without a model: accounts billed yearly that renew within 90 days, the "
    "highest MRR first.",
    "rules": "Called by the rules: accounts at the level Attention, the highest MRR first.",
    "calls": "On each of four past days the calls are divided between the currencies by their "
    "numbers of accounts. An account found left within 90 days of its day.",
    "interval": "The 95% interval of the mean of ten sets of data, each counted as one.",
    "groups": "PR-AUC of two groups can only be compared over the share that left in each.",
}


class ForecastMismatch(RuntimeError):
    """The model trained here is not the one its proof speaks of."""


# --- which model it is ----------------------------------------------------------------------------


def _sha256(parts: Mapping[str, str]) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()


def version_of(sources: str, data: str, libraries: Mapping[str, str]) -> str:
    """The model's name: from its frozen sources, the data it learned from, and the libraries."""
    parts = {"sources": sources, "data": data, **libraries}
    return f"saas-forecast.{_sha256(parts)[:16]}"


def data_sha256() -> str:
    """The site's tables, as ``build`` has just compared them with what is expected."""
    return _sha256(expected.TABLES_SHA256[expected.SITE])


def version() -> str:
    """Of the model this process trains."""
    libraries = {
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scikit-learn": sklearn.__version__,
    }
    return version_of(proof.sources_sha256(), data_sha256(), libraries)


def proven_version(stored: Mapping[str, Any]) -> str:
    """Of the model a stored result of the site's seed was measured with."""
    made_by = stored["made_by"]
    libraries = {name: made_by[name] for name in ("numpy", "pandas", "scikit-learn")}
    return version_of(made_by["sources_sha256"], data_sha256(), libraries)


def proof_sha256() -> str:
    """The stored results the evidence is made of."""
    digest = hashlib.sha256()
    for seed in (protocol.SITE_SEED, *protocol.TEST_SEEDS):
        digest.update(proof.result_path(seed).read_bytes() + b"\0")
    return digest.hexdigest()


# --- figures --------------------------------------------------------------------------------------


def _exact(value: float) -> Decimal:
    return Decimal(repr(float(value)))


def rounded(value: float | Decimal, places: int) -> Decimal:
    exact = value if isinstance(value, Decimal) else _exact(value)
    return exact.quantize(Decimal(1).scaleb(-places), ROUND_HALF_UP)


def percent(share: float | Decimal, places: int) -> Decimal:
    exact = share if isinstance(share, Decimal) else _exact(share)
    return rounded(exact * 100, places)


def _mean(values: Sequence[float]) -> Decimal:
    exact = [_exact(v) for v in values]
    return sum(exact, Decimal(0)) / len(exact)


# --- the model, trained and compared with its proof -----------------------------------------------


@dataclass(frozen=True)
class Trained:
    fitted: model.Forecast
    #: The accounts of the four test days: who, in what state, what came of it, and the chances.
    past: pd.DataFrame
    average: out.Average
    version: str

    @property
    def share(self) -> Decimal:
        """The average as an exact ratio: the tiers are measured against it."""
        return Decimal(self.average.left) / self.average.accounts


def settled(fitted: model.Forecast, known: pd.DataFrame) -> dict[int, np.ndarray]:
    """The chances of each row, settled once: everything shown is made from these."""
    chances = {days: np.round(chance, SETTLED) for days, chance in fitted.chances(known).items()}
    if not (
        (chances[30] <= chances[60]).all()
        and (chances[60] <= chances[90]).all()
        and (chances[30] >= 0).all()
        and (chances[90] <= 1).all()
    ):
        raise ForecastMismatch("a chance within more days is smaller than within fewer")
    return chances


def measured_again(past: pd.DataFrame) -> dict[str, Any]:
    """The result of the site's seed as the proof measures it, from the model trained here."""
    happened = measure.left(past)
    chance = {days: past[f"p{days}"].to_numpy(float) for days in protocol.HORIZONS}
    return {
        "rows": len(past),
        "accounts": int(past.account_id.nunique()),
        "leavers": {str(h): int(happened[h].sum()) for h in protocol.HORIZONS},
        "found": {
            str(calls): {way: measure._found(past, way, calls) for way in choose.WAYS}
            for calls in measure.CALLS
        },
        "ratio": {str(h): float(chance[h].mean() / happened[h].mean()) for h in protocol.HORIZONS},
        "tiers": {str(h): measure._tiers(chance[h], happened[h], past) for h in protocol.HORIZONS},
        "groups": measure._groups(past, chance[MAIN]),
    }


#: Counts must be the stored ones; a mean or a score may differ by the last of its digits that
#: another processor works out otherwise.
TOLERANCE: Final = 1e-5


def differences(stored: Any, again: Any, where: str = "") -> list[str]:
    """Every figure of ``again`` that is not the stored one."""
    if isinstance(again, Mapping):
        if not isinstance(stored, Mapping) or set(stored) != set(again):
            return [f"{where}: other parts"]
        return [d for k in again for d in differences(stored[k], again[k], f"{where}/{k}")]
    if isinstance(again, list):
        if not isinstance(stored, list) or len(stored) != len(again):
            return [f"{where}: another length"]
        return [
            d
            for n, (a, b) in enumerate(zip(stored, again, strict=True))
            for d in differences(a, b, f"{where}/{n}")
        ]
    if isinstance(again, float) and isinstance(stored, (int, float)):
        same = abs(stored - again) <= TOLERANCE
    else:
        same = stored == again
    return [] if same else [f"{where}: {stored} in the proof, {again} here"]


def compare(stored: Mapping[str, Any], past: pd.DataFrame, here: str) -> None:
    """Raise ``ForecastMismatch`` unless the model trained here is the proof's."""
    if proof.sources_sha256() != proof.FROZEN_SHA256:
        raise ForecastMismatch("the forecast's sources are not the frozen ones")
    if (proven := proven_version(stored)) != here:
        raise ForecastMismatch(f"the proof is of the model {proven}, and this one is {here}")
    again = measured_again(past)
    kept = {name: stored[name] for name in again} | {"rows": stored["rows"]["test"]}
    if wrong := differences(kept, again):
        raise ForecastMismatch(
            f"the model does not find what its proof did ({len(wrong)} figures): "
            + "; ".join(wrong[:5])
        )


def train(known: features.Facts) -> Trained:
    """Learn from the ten training days, and measure on the four test days."""
    learned = measure.panel(known, protocol.TRAINING_DAYS, with_rules=False)
    fitted = model.fit(learned.known, measure.left(learned.rows))
    tested = measure.panel(known, protocol.TEST_DAYS, with_rules=True)
    chances = settled(fitted, tested.known)
    past = tested.rows.assign(**{f"p{days}": chance for days, chance in chances.items()})
    here = version()
    [stored] = proof.read([protocol.SITE_SEED])
    compare(stored, past, here)
    left, rows = int(past.left90.sum()), len(past)
    average = out.Average(percent=percent(Decimal(left) / rows, 4), left=left, accounts=rows)
    return Trained(fitted, past, average, here)


# --- the accounts today ---------------------------------------------------------------------------


def tier_of(times: Decimal) -> out.Tier:
    """The tier of a chance that is ``times`` the average."""
    return out.TIERS[sum(times >= border for border in (1, 2, 4))]


def _cut(value: Decimal, places: int) -> Decimal:
    return value.quantize(Decimal(1).scaleb(-places), ROUND_DOWN)


@dataclass(frozen=True)
class Today:
    """Everybody with a forecast on the data's last day, by position in the accounts."""

    rows: pd.DataFrame
    said: dict[int, out.AccountForecast]


def today(known: features.Facts, trained: Trained) -> Today:
    day = cohorts.AS_OF
    now = measure.panel(known, (day,), with_rules=True)
    chances = settled(trained.fitted, now.known)
    # What is after the data's last day is not known: nobody is said to have left or stayed.
    rows = now.rows.drop(columns=[f"left{h}" for h in protocol.HORIZONS])
    rows = rows.assign(**{f"p{days}": chance for days, chance in chances.items()})
    why = reasons.reasons(reasons.contributions(trained.fitted, now.known))
    said, tiers, losses = {}, [], []
    for n, r in enumerate(rows.itertuples(index=False)):
        chance, mrr = _exact(r.p90), cohorts.money(round(r.mrr * 100))
        times = chance / trained.share
        loss = rounded(chance * mrr, 2)
        tiers.append(tier_of(times))
        losses.append(loss)
        said[int(r.account)] = out.AccountForecast(
            account_id=r.account_id,
            standing="forecast",
            made_for=day,
            model_version=trained.version,
            chances=[
                out.Chance(days=days, percent=percent(getattr(r, f"p{days}"), 2))
                for days in protocol.HORIZONS
            ],
            tier=tiers[-1],
            times_average=_cut(times, 1),
            expected_loss=out.ExpectedLoss(
                amount=loss, mrr=mrr, currency=r.currency, mrr_is="core_subscription"
            ),
            reasons=[out.Reason(code=code, about=out.ABOUT[code]) for code in why[n]],
            customer_days=None,
        )
    return Today(rows.assign(tier=tiers, loss=losses), said)


def without(
    account_id: str, customer_days: int | None, standing: out.Standing, trained: Trained
) -> out.AccountForecast:
    """What an account without a forecast is told, and why."""
    return out.AccountForecast(
        account_id=account_id,
        standing=standing,
        made_for=cohorts.AS_OF,
        model_version=trained.version,
        chances=None,
        tier=None,
        times_average=None,
        expected_loss=None,
        reasons=None,
        customer_days=customer_days if standing == "too_new" else None,
    )


# --- the portfolio --------------------------------------------------------------------------------


def _sum(values: Any) -> Decimal:
    return sum((_exact(v) for v in values), Decimal(0))


def _horizons(rows: pd.DataFrame) -> list[out.Horizon]:
    found = []
    for days in protocol.HORIZONS:
        chance = rows[f"p{days}"]
        currencies = []
        for currency, mine in rows.groupby("currency"):
            mrr = [cohorts.money(round(m * 100)) for m in mine.mrr]
            chances = [_exact(p) for p in mine[f"p{days}"]]
            currencies.append(
                out.CurrencyForecast(
                    currency=str(currency),
                    accounts=len(mine),
                    expected_leavers=rounded(sum(chances, Decimal(0)), 1),
                    expected_loss=rounded(
                        sum((p * m for p, m in zip(chances, mrr, strict=True)), Decimal(0)), 2
                    ),
                    mrr=sum(mrr, Decimal(0)),
                )
            )
        found.append(
            out.Horizon(
                days=days,
                mean_percent=percent(_sum(chance) / len(chance), 2),
                expected_leavers=rounded(_sum(chance), 1),
                currencies=currencies,
            )
        )
    return found


def _tiers(rows: pd.DataFrame, trained: Trained) -> list[out.TierSummary]:
    past = trained.past
    then = np.array([tier_of(_exact(p) / trained.share) for p in past.p90])
    found = []
    for tier in out.TIERS:
        mine, tested = rows[rows.tier == tier], past[then == tier]
        left = int(tested.left90.sum())
        found.append(
            out.TierSummary(
                tier=tier,
                accounts=len(mine),
                expected_leavers=rounded(_sum(mine.p90), 1),
                tested=len(tested),
                tested_left=left,
                tested_left_percent=percent(Decimal(left) / len(tested), 1),
            )
        )
    return found


def _call_list(
    rows: pd.DataFrame, said: Today, levels: Mapping[int, shown.Level], names: Sequence[str]
) -> out.CallList:
    calls = protocol.CALLS
    called = {way: choose.called(rows, way, calls) for way in choose.WAYS}
    accounts = Counter(rows.currency)
    given = choose.divide(calls, dict(accounts))
    listed = []
    for currency in sorted(given, key=lambda c: (-given[c], c)):
        mine = rows[(rows.currency == currency).to_numpy() & called["forecast"]]
        for place, n in enumerate(choose.order(mine, "forecast"), start=1):
            i = int(mine.account.iat[n])
            listed.append(
                out.CallRow(
                    place=place,
                    account_id=said.said[i].account_id,
                    account_name=names[i],
                    level=levels[i],
                    forecast=said.said[i],
                )
            )
    return out.CallList(
        calls=calls,
        currencies=[
            out.CallsByCurrency(currency=c, accounts=accounts[c], calls=given[c])
            for c in sorted(given, key=lambda c: (-given[c], c))
        ],
        rows=listed,
        also_simple_way=int((called["forecast"] & called["simple"]).sum()),
        also_rules=int((called["forecast"] & called["rules"]).sum()),
    )


def _past_days(past: pd.DataFrame) -> list[out.PastDay]:
    return [
        out.PastDay(
            day=date.fromisoformat(str(day)),
            accounts=len(mine),
            expected=rounded(_sum(mine.p90), 1),
            left=int(mine.left90.sum()),
        )
        for day, mine in past.groupby("day")
    ]


def _first_week(rows: pd.DataFrame, since: np.ndarray) -> out.FirstWeekEffect:
    week = cohorts.span_of(cohorts.FIRST_WEEK)
    joined = since[rows.account.to_numpy()]
    first = (joined >= np.datetime64(week.starts, "D")) & (joined <= np.datetime64(week.ends, "D"))
    mine, others = rows[first], rows[~first]
    return out.FirstWeekEffect(
        joined_from=week.starts,
        joined_to=week.ends,
        accounts=len(mine),
        mean_percent=percent(_sum(mine.p90) / len(mine), 1),
        others_mean_percent=percent(_sum(others.p90) / len(others), 1),
    )


def early_warning(indicators: Sequence[str]) -> bool:
    """Whether the rules see anything besides a close renewal."""
    return any(code != "renewal_due" for code in indicators)


def views_of(
    standing: out.Standing, level: shown.Level | None, tier: out.Tier | None, early: bool
) -> list[out.View]:
    """The views an account is in."""
    inside = {
        "only_rules": level == "attention" and tier == "below_average",
        "only_forecast": level == "no_signals" and tier in ("two_to_four", "four_or_more"),
        "early_warning": early,
        "too_new": standing == "too_new",
    }
    return [view for view in out.VIEWS if inside[view]]


# --- the evidence ---------------------------------------------------------------------------------

Result = Mapping[str, Any]
_HORIZONS: Final = tuple(str(h) for h in protocol.HORIZONS)


def _calls_found(results: Sequence[Result], calls: str) -> dict[str, Any]:
    def found(way: str) -> out.Found:
        return out.Found(
            leavers=rounded(_mean([r["found"][calls][way]["leavers"] for r in results]), 1),
            accounts=rounded(_mean([r["found"][calls][way]["accounts"] for r in results]), 1),
        )

    return {
        "calls_a_day": int(calls),
        "calls": results[0]["found"][calls]["forecast"]["calls"],
        **{way: found(way) for way in choose.WAYS},
    }


def _fit(results: Sequence[Result]) -> list[out.Fit]:
    return [
        out.Fit(
            days=int(h),  # type: ignore[arg-type]
            ratio=rounded(_mean([r["ratio"][h] for r in results]), 3),
            left_percent=percent(_mean([r["leavers"][h] / r["rows"]["test"] for r in results]), 1),
            pr_auc=rounded(_mean([r["pr_auc"][h] for r in results]), 3),
        )
        for h in _HORIZONS
    ]


def _tenths(results: Sequence[Result]) -> list[out.Tenths]:
    return [
        out.Tenths(
            days=int(h),  # type: ignore[arg-type]
            tenths=[
                out.Tenth(
                    tenth=k + 1,
                    forecast_percent=percent(
                        _mean([r["tiers"][h][k]["forecast"] for r in results]), 1
                    ),
                    left_percent=percent(_mean([r["tiers"][h][k]["left"] for r in results]), 1),
                )
                for k in range(10)
            ],
        )
        for h in _HORIZONS
    ]


#: The proof's names of the groups, as the answer names them.
_GROUPS: Final = {
    "customer for 180 days or less": ("customer_age", "180_days_or_less"),
    "customer for longer": ("customer_age", "longer"),
    "no usage data in 4 weeks": ("usage_data", "none_in_4_weeks"),
    "with usage data": ("usage_data", "some"),
}


def _group_fits(results: Sequence[Result]) -> list[out.GroupFit]:
    found = []
    for name in dict.fromkeys(name for r in results for name in r["groups"]):
        of = [r["groups"][name] for r in results if name in r["groups"]]
        scores = [g["pr_auc"] for g in of if g["pr_auc"] is not None]
        left = _mean([g["left"] for g in of])
        score = _mean(scores) if scores else None
        about, group = _GROUPS.get(name) or name.split(": ", 1)
        found.append(
            out.GroupFit(
                about=about,
                group=group,
                accounts=rounded(_mean([g["rows"] for g in of]), 0),
                leavers=rounded(_mean([g["leavers"] for g in of]), 0),
                left_percent=percent(left, 1),
                forecast_percent=percent(_mean([g["forecast"] for g in of]), 1),
                pr_auc=None if score is None else rounded(score, 3),
                times_share=None if score is None or not left else rounded(score / left, 1),
            )
        )
    return found


def _measured(results: Sequence[Result]) -> dict[str, Any]:
    return {
        "seeds": [r["seed"] for r in results],
        "fit": _fit(results),
        "tenths": _tenths(results),
        "groups": _group_fits(results),
    }


def _mrr_found(r: Result, currency: str) -> out.MrrFound:
    found = r["found"][str(protocol.CALLS)]
    return out.MrrFound(
        seed=r["seed"],
        currency=currency,
        **{way: rounded(found[way]["mrr"][currency], 2) for way in choose.WAYS},
    )


def evidence(
    site: Result, tested: Sequence[Result], dataset: shown.DatasetInfo, version_: str
) -> out.ForecastEvidence:
    """The stored results of the proof, as the page shows them. Nothing here is measured anew."""
    main = str(protocol.CALLS)

    def mean_of(calls: str) -> out.CallsFoundMean:
        ahead = sum(
            r["found"][calls]["forecast"]["leavers"] > r["found"][calls]["simple"]["leavers"]
            for r in tested
        )
        return out.CallsFoundMean(**_calls_found(tested, calls), seeds_ahead=ahead)

    gains = []
    for against in ("simple", "rules"):
        mean, low, high = (rounded(x, 1) for x in proof.interval(proof.gains(tested, against)))
        gains.append(out.Gain(against=against, mean=mean, low=low, high=high))
    headline = mean_of(main)
    mrr = [_mrr_found(r, c) for r in (*tested, site) for c in r["found"][main]["forecast"]["mrr"]]
    more = [m for m in mrr if m.simple > m.forecast]
    leavers = _mean([r["found"][main]["forecast"]["leavers"] for r in tested])
    return out.ForecastEvidence(
        dataset=dataset,
        model_version=version_,
        test_days=list(protocol.TEST_DAYS),
        training_days=list(protocol.TRAINING_DAYS),
        headline=headline,
        stayed_percent=percent(1 - leavers / headline.calls, 1),
        tested=out.TestSeeds(
            **_measured(tested),
            calls=[mean_of(calls) for calls in tested[0]["found"]],
            found=[
                out.SeedFound(
                    seed=r["seed"], **{w: r["found"][main][w]["leavers"] for w in choose.WAYS}
                )
                for r in tested
            ],
            gains=gains,
        ),
        site=out.Measured(
            **_measured([site]),
            calls=[out.CallsFound(**_calls_found([site], calls)) for calls in site["found"]],
        ),
        mrr=mrr,
        simple_finds_more=out.SimpleFindsMore(pairs=len(more), of=len(mrr), which=more),
        not_seen=[
            "after_the_day",
            "cancellation_reasons",
            "generators_hidden_facts",
            "pilot_groups",
        ],
        definitions=EVIDENCE_DEFINITIONS,
        notes=[
            out.NOTE_SYNTHETIC,
            NOTE_SITE_SEED,
            NOTE_MOST_STAY,
            NOTE_MRR,
            NOTE_MONTHLY,
            NOTE_CALLS,
        ],
    )


# --- the file -------------------------------------------------------------------------------------

TABLES: Final = """
CREATE TABLE forecasts (
  number INTEGER PRIMARY KEY, search TEXT NOT NULL, status TEXT NOT NULL, level TEXT NOT NULL,
  currency TEXT NOT NULL, segment TEXT NOT NULL, days_to_renewal INTEGER,
  standing INTEGER NOT NULL, tier INTEGER, chance INTEGER, loss INTEGER,
  only_rules INTEGER NOT NULL, only_forecast INTEGER NOT NULL, early_warning INTEGER NOT NULL,
  too_new INTEGER NOT NULL, body TEXT NOT NULL);
CREATE TABLE past_calls (
  day TEXT NOT NULL, way TEXT NOT NULL, currency TEXT NOT NULL, place INTEGER NOT NULL,
  calls_a_day INTEGER NOT NULL, account_id TEXT NOT NULL, mrr INTEGER NOT NULL,
  chance30 TEXT NOT NULL, chance60 TEXT NOT NULL, chance90 TEXT NOT NULL, level TEXT NOT NULL,
  left30 INTEGER NOT NULL, left60 INTEGER NOT NULL, left90 INTEGER NOT NULL,
  model_version TEXT NOT NULL, PRIMARY KEY (day, way, currency, place)) WITHOUT ROWID;
"""


def _past_calls(
    con: sqlite3.Connection, trained: Trained, levels_on: Callable[[date], Mapping[int, str]]
) -> None:
    """The lists of the four test days, for what the demo will say a call found (step 16).

    Of the forecast and of the simple way, as far as 100 calls a day reach. ``calls_a_day`` is the
    fewest (10, 25, 50, 100) whose list has the account. This is the one place of the file that
    knows what came after a day, and no address gives it.
    """
    for day, mine in trained.past.groupby("day"):
        mine = mine.reset_index(drop=True)
        levels = levels_on(date.fromisoformat(str(day)))
        for way in ("forecast", "simple"):
            fewest = np.zeros(len(mine), int)
            for calls in sorted(measure.CALLS, reverse=True):
                fewest[choose.called(mine, way, calls)] = calls
            for currency in sorted(mine.currency.unique()):
                own = mine[(mine.currency == currency).to_numpy()]
                for place, n in enumerate(choose.order(own, way), start=1):
                    r = own.iloc[n]
                    if not (calls := int(fewest[own.index[n]])):
                        continue
                    con.execute(
                        f"INSERT INTO past_calls VALUES ({','.join('?' * 15)})",
                        (
                            str(day),
                            way,
                            currency,
                            place,
                            calls,
                            r.account_id,
                            round(float(r.mrr) * 100),
                            *(str(percent(r[f"p{days}"], 2)) for days in protocol.HORIZONS),
                            levels[int(r.account)],
                            *(int(r[f"left{days}"]) for days in protocol.HORIZONS),
                            trained.version,
                        ),
                    )


def write(
    con: sqlite3.Connection,
    known: features.Facts,
    numbers: Sequence[int],
    names: Sequence[str],
    entries: Sequence[workbench.Entry],
    dataset: shown.DatasetInfo,
    levels_on: Callable[[date], Mapping[int, str]],
) -> dict[str, str]:
    """Train, compare with the proof, and write everything the site says of the forecast.

    ``entries`` are the accounts as the site shows them, in the order of ``numbers``;
    ``levels_on`` gives the rules' level of each account on another day. Returns what the file
    says of the model (``meta``).
    """
    con.executescript(TABLES)
    trained = train(known)
    now = today(known, trained)
    since = features._d(known.accounts.customer_since)
    last = np.datetime64(cohorts.AS_OF, "D")
    by_position = now.rows.set_index("account")
    marked = by_position.attention
    levels: dict[int, shown.Level] = {}
    counts: Counter[str] = Counter()
    views: Counter[str] = Counter()
    pairs: Counter[tuple[str, str]] = Counter()
    too_new: Counter[str] = Counter()
    for i, (number, entry) in enumerate(zip(numbers, entries, strict=True)):
        s, level = entry.latest, entry.assessment.level
        said = now.said.get(i)
        if said is None:
            standing: out.Standing = "too_new" if s.mrr > 0 else "not_paying"
            days = int((last - since[i]).astype(int)) if standing == "too_new" else None
            if standing == "too_new" and (days is None or days > features.MIN_CUSTOMER_DAYS):
                raise ForecastMismatch(f"{s.account_external_id} has no forecast for no reason")
            said = without(s.account_external_id, days, standing, trained)
        elif level is None or (level == "attention") != bool(marked.loc[i]):
            raise ForecastMismatch(f"{s.account_external_id}: the proof's rules say another level")
        if level is not None:
            levels[i] = level
        early = early_warning([x.code for x in entry.assessment.indicators])
        inside = views_of(said.standing, level, said.tier, early)
        counts[said.standing] += 1
        views.update(inside)
        if said.tier is not None and level is not None:
            pairs[level, said.tier] += 1
        elif said.standing == "too_new" and level is not None:
            too_new[level] += 1
        has = said.standing == "forecast"
        loss = said.expected_loss
        con.execute(
            f"INSERT INTO forecasts VALUES ({','.join('?' * 16)})",
            (
                number,
                f"{s.account_external_id}\n{s.account_name}".casefold(),
                s.status,
                level or "not_assessed",
                s.currency,
                (s.segment or "").casefold(),
                entry.days_to_renewal,
                out.STANDINGS.index(said.standing),
                out.TIERS.index(said.tier) if said.tier else None,
                round(float(by_position.p90.loc[i]) * 10**SETTLED) if has else None,
                int(loss.amount.scaleb(2)) if loss else None,
                *(int(view in inside) for view in out.VIEWS),
                said.model_dump_json(),
            ),
        )
    rows = now.rows
    shared = {
        "average": trained.average,
        "smallest_percent": out.SMALLEST_PERCENT,
        "definitions": out.DEFINITIONS,
    }
    overview = out.ForecastOverview(
        **shared,
        notes=[
            out.NOTE_SYNTHETIC,
            out.NOTE_TWO_OPINIONS,
            NOTE_FIRST_WEEK,
            NOTE_TEST_DAYS,
            NOTE_CALLS,
        ],
        dataset=dataset,
        made_for=cohorts.AS_OF,
        model_version=trained.version,
        accounts=out.ForecastCounts(
            paying=counts["forecast"] + counts["too_new"],
            with_forecast=counts["forecast"],
            too_new=counts["too_new"],
            not_paying=counts["not_paying"],
        ),
        horizons=_horizons(rows),
        tiers=_tiers(rows, trained),
        levels_by_tier=[
            out.LevelTier(level=level, tier=tier, accounts=pairs[level, tier])
            for level in LEVELS
            for tier in out.TIERS
        ],
        too_new_levels=[out.LevelCount(level=x, accounts=too_new[x]) for x in LEVELS],
        views=[out.ViewCount(view=view, accounts=views[view]) for view in out.VIEWS],
        call_list=_call_list(rows, now, levels, names),
        past_days=_past_days(trained.past),
        first_week=_first_week(rows, since),
    )
    [site], tested = proof.read([protocol.SITE_SEED]), proof.read(protocol.TEST_SEEDS)
    answers = {
        "forecast": overview,
        "evidence": evidence(site, tested, dataset, trained.version),
    }
    con.executemany(
        "INSERT INTO answers VALUES (?,?)",
        [(name, answer.model_dump_json()) for name, answer in answers.items()],
    )
    _past_calls(con, trained, levels_on)
    return {
        "forecast_version": trained.version,
        "forecast_average": trained.average.model_dump_json(),
        "forecast_proof_sha256": proof_sha256(),
        "forecast_reasons_by": f"shap {shap.__version__}",
    }
