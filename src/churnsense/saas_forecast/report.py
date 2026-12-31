"""The report of the proof as Markdown, from the stored results of the seeds."""

from __future__ import annotations

import statistics
from collections.abc import Callable, Mapping, Sequence
from typing import Any, Final

from churnsense.saas_forecast import protocol

Result = Mapping[str, Any]
WAYS: Final = {"forecast": "forecast", "simple": "simple way", "rules": "rules"}
CALLS: Final = str(protocol.CALLS)


def _found(result: Result, way: str, calls: str = CALLS, what: str = "leavers") -> Any:
    return result["found"][calls][way][what]


def _table(head: Sequence[str], rows: Sequence[Sequence[object]], left: int = 1) -> list[str]:
    """A table whose first ``left`` columns are words and the rest numbers."""
    marks = ["---"] * left + ["---:"] * (len(head) - left)
    lines = [head, marks, *rows]
    return [*("| " + " | ".join(str(cell) for cell in line) + " |" for line in lines), ""]


def _signed(value: float, digits: int = 0) -> str:
    rounded = round(value, digits)
    # Zero has no sign: "-0" says nothing.
    return f"{rounded:+.{digits}f}" if rounded else f"{0:.{digits}f}"


def _percent(value: float) -> str:
    return f"{100 * value:.1f}%"


def _mean(results: Sequence[Result], of: Callable[[Result], float]) -> float:
    return statistics.fmean(of(r) for r in results)


def _more_mrr(results: Sequence[Result]) -> list[tuple[int, str]]:
    """The seeds and currencies where the simple way finds more MRR than the forecast."""
    return [
        (r["seed"], currency)
        for r in results
        for currency, amount in _found(r, "simple", what="mrr").items()
        if amount > _found(r, "forecast", what="mrr")[currency]
    ]


def _yes(passed: bool) -> str:
    return "passed" if passed else "**not passed**"


def _verdict(found: Mapping[str, Any]) -> list[str]:
    if found["percentage"]:
        answer = (
            "**The forecast has passed: its order finds more leavers than the simple way, and its "
            "probabilities are right on average.**"
        )
    elif found["order"]:
        answer = (
            "**The order has passed, the percentage has not: the order finds more leavers than the "
            "simple way, but the probability may not be shown on a page.**"
        )
    else:
        answer = "**The forecast has not passed. By the protocol, no forecast is shown.**"
    mean, low, high = found["simple"]
    r_mean, r_low, r_high = found["rules"]
    on_simple, on_rules = found["site"]
    least, (least_ratio, most_ratio) = protocol.LEAST_GAIN, protocol.RATIO_WITHIN
    ratios = ", ".join(f"{h} days {ratio:.3f}" for h, ratio in found["ratios"].items())
    return [
        answer,
        "",
        *_table(
            ("Condition", "Result", "Numbers"),
            (
                (
                    f"(a) at least {least:.0f} more leavers in 100 calls than the simple way, "
                    "interval above zero",
                    _yes(found["passed"]["a"]),
                    f"mean {_signed(mean, 1)}, 95% interval {_signed(low, 1)} to {_signed(high, 1)}",
                ),
                (
                    "(b) more than the rules, interval above zero",
                    _yes(found["passed"]["b"]),
                    f"mean {_signed(r_mean, 1)}, 95% interval {_signed(r_low, 1)} to "
                    f"{_signed(r_high, 1)}",
                ),
                (
                    f"(c) on seed {protocol.SITE_SEED} no fewer than either",
                    _yes(found["passed"]["c"]),
                    f"{_signed(on_simple)} against the simple way, {_signed(on_rules)} against the "
                    "rules",
                ),
                (
                    f"(d) mean forecast over the share that left within {least_ratio} to "
                    f"{most_ratio}",
                    _yes(found["passed"]["d"]),
                    ratios,
                ),
            ),
            left=3,
        ),
    ]


def _place(site: Result, tested: Sequence[Result]) -> str:
    def gain(r: Result) -> int:
        return _found(r, "forecast") - _found(r, "simple")

    better = sum(gain(r) > gain(site) for r in tested)
    equal = sum(gain(r) == gain(site) for r in tested)
    also = f" and {equal} an equal one" if equal else ""
    return (
        f"Seed {site['seed']}, the site's own, has a difference of {_signed(gain(site))}. Of the "
        f"{len(tested)} test seeds, {better} have a larger one{also}. It was used to build the "
        "model and is not counted in the mean."
    )


def _seeds(built: Sequence[Result], tested: Sequence[Result]) -> list[str]:
    def row(r: Result, name: str) -> tuple[object, ...]:
        forecast, simple, rules = (_found(r, way) for way in WAYS)
        a, b = (r["resampled"][f"forecast_minus_{way}"] for way in ("simple", "rules"))
        return (
            name,
            forecast,
            simple,
            rules,
            _signed(forecast - simple),
            f"{_signed(a[0])} to {_signed(a[1])}",
            _signed(forecast - rules),
            f"{_signed(b[0])} to {_signed(b[1])}",
        )

    def mean(way: str) -> str:
        return f"{_mean(tested, lambda r: _found(r, way)):.1f}"

    rows = [row(r, str(r["seed"])) for r in tested]
    rows.append(
        (
            "**mean of the ten**",
            *(mean(way) for way in WAYS),
            _signed(_mean(tested, lambda r: _found(r, "forecast") - _found(r, "simple")), 1),
            "",
            _signed(_mean(tested, lambda r: _found(r, "forecast") - _found(r, "rules")), 1),
            "",
        )
    )
    rows += [row(r, f"{r['seed']} (built with)") for r in built]
    head = (
        "Seed",
        "Forecast",
        "Simple way",
        "Rules",
        "Forecast minus simple",
        "95%",
        "minus rules",
        "95%",
    )
    return _table(head, rows)


def _calls(tested: Sequence[Result]) -> list[str]:
    rows = []
    for calls in tested[0]["found"]:
        total = 4 * int(calls)
        means = [_mean(tested, lambda r, w=way, c=calls: _found(r, w, c)) for way in WAYS]
        kinds = [
            _mean(tested, lambda r, w=way, c=calls: _found(r, w, c, "accounts")) for way in WAYS
        ]
        wins = sum(_found(r, "forecast", calls) > _found(r, "simple", calls) for r in tested)
        rows.append(
            (
                calls,
                total,
                *(f"{m:.1f} ({k:.1f})" for m, k in zip(means, kinds, strict=True)),
                f"{wins} of {len(tested)}",
            )
        )
    head = (
        "Calls a date",
        "Calls in all",
        "Forecast",
        "Simple way",
        "Rules",
        "Seeds where the forecast finds more than the simple way",
    )
    return _table(head, rows, left=0)


def _mrr(results: Sequence[Result]) -> list[str]:
    rows = []
    for r in results:
        for currency in _found(r, "forecast", what="mrr"):
            amounts = [_found(r, way, what="mrr")[currency] for way in WAYS]
            rows.append((r["seed"], currency, *(f"{amount:,.2f}" for amount in amounts)))
    return _table(("Seed", "Currency", "Forecast", "Simple way", "Rules"), rows, left=2)


def _tiers(tested: Sequence[Result]) -> list[str]:
    def cell(tenth: int, horizon: int, what: str) -> str:
        return _percent(_mean(tested, lambda r: r["tiers"][str(horizon)][tenth][what]))

    rows = [
        (k + 1, *(cell(k, h, what) for h in protocol.HORIZONS for what in ("forecast", "left")))
        for k in range(10)
    ]
    head = ["Tenth, from the lowest"]
    for horizon in protocol.HORIZONS:
        head += [f"{horizon} days: forecast", "left"]
    return _table(head, rows)


def _ratios(built: Sequence[Result], tested: Sequence[Result]) -> list[str]:
    head = ["Seed"]
    for horizon in protocol.HORIZONS:
        head += [f"{horizon} days: ratio", "PR-AUC", "share that left"]
    rows = []
    for r in (*tested, *built):
        cells: list[object] = [r["seed"]]
        for h in map(str, protocol.HORIZONS):
            share = r["leavers"][h] / r["rows"]["test"]
            cells += [f"{r['ratio'][h]:.3f}", f"{r['pr_auc'][h]:.3f}", _percent(share)]
        rows.append(cells)
    return _table(head, rows)


def _groups(tested: Sequence[Result]) -> list[str]:
    names = list(dict.fromkeys(name for r in tested for name in r["groups"]))
    rows = []
    for name in names:
        of = [r["groups"][name] for r in tested if name in r["groups"]]
        left, forecast = _mean(of, lambda g: g["left"]), _mean(of, lambda g: g["forecast"])
        scores = [g["pr_auc"] for g in of if g["pr_auc"] is not None]
        score = statistics.fmean(scores) if scores else None
        rows.append(
            (
                name,
                f"{_mean(of, lambda g: g['rows']):,.0f}",
                f"{_mean(of, lambda g: g['leavers']):,.0f}",
                _percent(left),
                _percent(forecast),
                "-" if left == 0 else f"{forecast / left:.2f}",
                "-" if score is None else f"{score:.3f}",
                "-" if score is None or left == 0 else f"{score / left:.1f}",
            )
        )
    head = (
        "Group",
        "Rows",
        "Leavers",
        "Left",
        "Forecast",
        "Ratio",
        "PR-AUC",
        "PR-AUC over the share that left",
    )
    return _table(head, rows)


def text(built: Sequence[Result], tested: Sequence[Result], found: Mapping[str, Any]) -> str:
    site = next(r for r in built if r["seed"] == protocol.SITE_SEED)
    more = _more_mrr([*tested, site])
    pairs = sum(len(_found(r, "simple", what="mrr")) for r in (*tested, site))
    if more:
        listed = ", ".join(f"{seed} {currency}" for seed, currency in more)
        money = (
            f"**In {len(more)} of {pairs} pairs of a seed and a currency the simple way finds "
            f"leavers with more MRR than the forecast does:** {listed}. The numbers are below."
        )
    else:
        money = "In no seed and no currency does the simple way find leavers with more MRR."
    commits = sorted({r["made_by"]["commit"][:12] for r in tested})
    lines = [
        "# The proof of the forecast: results",
        "",
        "**All of the data is synthetic.** The generator wrote the relations that the model finds. "
        "This result does not show that the forecast would work for real customers.",
        "",
        "Written by `make saas-forecast-report` from the result of each seed in this folder. The "
        "rules were fixed before: [the protocol](../../docs/V2_FORECAST_PROOF.md).",
        "",
        *_verdict(found),
        money,
        "",
        "## Each seed",
        "",
        "Leavers found in 100 calls: 25 on each of four dates. The interval beside a difference is "
        "inside the seed, from drawing its accounts again, each with all of its dates; it decides "
        "nothing.",
        "",
        *_seeds(built, tested),
        _place(site, tested),
        "",
        "## Other numbers of calls",
        "",
        "Mean of the ten test seeds: leavers found and, in brackets, how many different accounts "
        "they are. One account can be called on more than one date.",
        "",
        *_calls(tested),
        "## Probabilities",
        "",
        "Ratio: the mean forecast over the share that left. PR-AUC of a forecast that knows "
        "nothing is the share that left.",
        "",
        *_ratios(built, tested),
        "The accounts of a seed in ten equal groups by their forecast; mean of the ten test seeds:",
        "",
        *_tiers(tested),
        "## Weak groups",
        "",
        "Leaving within 90 days, mean of the ten test seeds. A row is an account on one date. The "
        "share that left differs between groups, so PR-AUC is also given over it: how much better "
        "than knowing nothing.",
        "",
        *_groups(tested),
        "## MRR of the leavers found",
        "",
        "In 100 calls. Each currency on its own: amounts in two currencies are never added up. An "
        "account found on two dates counts on each. The test seeds, then the site's.",
        "",
        *_mrr([*tested, site]),
        f"Made from commit {', '.join(commits)}.",
    ]
    return "\n".join(lines) + "\n"
