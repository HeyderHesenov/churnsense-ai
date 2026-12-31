"""The proof of ``docs/V2_FORECAST_PROOF.md``: run it, check it, write its report.

    python -m churnsense.saas_forecast.proof build            # seeds 777, 101 and 202
    python -m churnsense.saas_forecast.proof test [SEED ...]  # seeds 2001 to 2010, once
    python -m churnsense.saas_forecast.proof check SEED       # run a seed again and compare
    python -m churnsense.saas_forecast.proof report           # the report, from the results

Each seed's result is a file of its own in ``reports/saas_forecast/``: counts, sums and shares,
no row of data. The data is made in memory and gone with the process; nothing of it is written.

``test`` keeps the order the protocol asks for. It refuses unless the protocol is the hashed one,
the model's sources are the frozen ones, everything is committed, and the seed has no result yet.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import platform
import statistics
import subprocess
import sys
import time
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, Final

import numpy as np
import pandas as pd
import sklearn
from scipy import stats

from churnsense.config import PROJECT_ROOT
from churnsense.saas_forecast import measure, protocol, report
from churnsense.saas_history import generate

RESULTS: Final = PROJECT_ROOT / "reports" / "saas_forecast"
REPORT: Final = RESULTS / "proof.md"
#: Everything a result depends on. Changed after the test seeds were opened, it is another model.
SOURCES: Final = (
    "saas_forecast/choose.py",
    "saas_forecast/features.py",
    "saas_forecast/measure.py",
    "saas_forecast/model.py",
    "saas_forecast/protocol.py",
    "saas_forecast/rules.py",
    "saas_history/generate.py",
    "workspace/risk.py",
)
#: Their hash when the model was frozen, before the first test seed was generated.
FROZEN_SHA256: Final = "fdc123a064afd33a9a25bb7f47e90240451b82fff55532845c5ed46ffd274d78"


class Refused(RuntimeError):
    """The protocol does not allow this run."""


def sources_sha256() -> str:
    digest = hashlib.sha256()
    for name in SOURCES:
        digest.update(name.encode() + b"\0")
        digest.update((PROJECT_ROOT / "src/churnsense" / name).read_bytes() + b"\0")
    return digest.hexdigest()


def result_path(seed: int) -> Path:
    return RESULTS / f"seed-{seed}.json"


def _git(*arguments: str) -> str:
    return subprocess.run(
        ["git", *arguments], cwd=PROJECT_ROOT, capture_output=True, text=True, check=True
    ).stdout.strip()


def allow_test(seed: int) -> None:
    """Raise ``Refused`` unless the protocol lets ``seed`` be opened now."""
    if seed not in (*protocol.TEST_SEEDS, *protocol.SECOND_TEST_SEEDS):
        raise Refused(f"{seed} is not a test seed")
    if protocol.digest() != protocol.PROTOCOL_SHA256:
        raise Refused("the protocol is not the one that was hashed")
    if sources_sha256() != FROZEN_SHA256:
        raise Refused("the model is not the one that was frozen")
    if result_path(seed).exists():
        raise Refused(f"seed {seed} was opened before; `check` runs it again and compares")
    # The results of the other seeds may lie there, not committed yet.
    if _git("status", "--porcelain", "--", ".", f":!{RESULTS.relative_to(PROJECT_ROOT)}"):
        raise Refused("commit everything first: the result must name the commit it came from")


def run(seed: int) -> dict[str, Any]:
    """The seed's data, made in memory, and what the three ways find in it."""
    started = time.perf_counter()
    result = measure.evaluate(generate.generate(seed, protocol.SCALE), seed)
    print(f"seed {seed}: {time.perf_counter() - started:.0f} s", flush=True)
    return result


def _made_by() -> dict[str, str]:
    return {
        "commit": _git("rev-parse", "HEAD"),
        "protocol_sha256": protocol.digest(),
        "sources_sha256": sources_sha256(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scikit-learn": sklearn.__version__,
        "machine": f"{platform.system()} {platform.machine()}",
    }


def write(seed: int) -> None:
    result = run(seed)
    RESULTS.mkdir(parents=True, exist_ok=True)
    text = json.dumps({"made_by": _made_by(), **result}, indent=1) + "\n"
    result_path(seed).write_text(text, encoding="utf-8")


def read(seeds: Sequence[int]) -> list[dict[str, Any]]:
    return [json.loads(result_path(seed).read_text(encoding="utf-8")) for seed in seeds]


# --- the verdict -------------------------------------------------------------------------------


def interval(values: Sequence[float]) -> tuple[float, float, float]:
    """The mean of the seeds and the ends of its 95% t-interval; one seed is one unit."""
    mean, n = statistics.fmean(values), len(values)
    half = float(stats.t.ppf(0.975, n - 1)) * statistics.stdev(values) / n**0.5
    return mean, mean - half, mean + half


def gains(results: Sequence[Mapping[str, Any]], against: str) -> list[int]:
    """Leavers the forecast found more than ``against``, in 100 calls, for each seed."""
    calls = str(protocol.CALLS)
    return [
        r["found"][calls]["forecast"]["leavers"] - r["found"][calls][against]["leavers"]
        for r in results
    ]


def verdict(site: Mapping[str, Any], tested: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """The protocol's four conditions, each with its numbers."""
    simple = interval(gains(tested, "simple"))
    ruled = interval(gains(tested, "rules"))
    [on_simple], [on_rules] = gains([site], "simple"), gains([site], "rules")
    ratios = {
        str(h): statistics.fmean(r["ratio"][str(h)] for r in tested) for h in protocol.HORIZONS
    }
    low, high = protocol.RATIO_WITHIN
    passed = {
        "a": simple[0] >= protocol.LEAST_GAIN and simple[1] > 0,
        "b": ruled[1] > 0,
        "c": on_simple >= 0 and on_rules >= 0,
        "d": all(low <= ratio <= high for ratio in ratios.values()),
    }
    return {
        "passed": passed,
        "simple": simple,
        "rules": ruled,
        "site": (on_simple, on_rules),
        "ratios": ratios,
        #: The order may be shown; and the percentage only with (d) as well.
        "order": passed["a"] and passed["b"] and passed["c"],
        "percentage": all(passed.values()),
    }


def written_report() -> str:
    """The report, from the stored results alone."""
    built, tested = read(protocol.BUILD_SEEDS), read(protocol.TEST_SEEDS)
    site = next(r for r in built if r["seed"] == protocol.SITE_SEED)
    return report.text(built, tested, verdict(site, tested))


# --- the command -------------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="The proof of the V2.5 forecast.")
    parser.add_argument("command", choices=("build", "test", "check", "report"))
    parser.add_argument("seeds", type=int, nargs="*")
    args = parser.parse_args(argv)
    try:
        match args.command:
            case "build":
                for seed in args.seeds or protocol.BUILD_SEEDS:
                    if seed not in protocol.BUILD_SEEDS:
                        raise Refused(f"{seed} is not a seed to build with")
                    write(seed)
            case "test":
                for seed in args.seeds or protocol.TEST_SEEDS:
                    allow_test(seed)
                    write(seed)
            case "check":
                for seed in args.seeds:
                    [stored] = read([seed])
                    if run(seed) != {k: v for k, v in stored.items() if k != "made_by"}:
                        print(f"seed {seed}: NOT the stored result", file=sys.stderr)
                        return 1
                    print(f"seed {seed}: the stored result again")
            case "report":
                REPORT.write_text(written_report(), encoding="utf-8")
                print(REPORT.relative_to(PROJECT_ROOT))
    except Refused as error:
        print(f"refused: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
