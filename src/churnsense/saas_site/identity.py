"""Which file the server may read, how to tell that it is the right one, and its fixed words.

The file says which generator, version, seed, scale and builder made it, and the hash of what it
holds. ``check`` compares all of that with this code and with the rows themselves: the build
stops, and the server does not start, on any difference.
"""

from __future__ import annotations

import hashlib
import sqlite3
import zlib
from datetime import date, timedelta
from pathlib import Path
from typing import Final

from churnsense.config import PROJECT_ROOT
from churnsense.saas_history import expected, generate, store
from churnsense.saas_site import rules
from churnsense.saas_site import schemas as year_out
from churnsense.workspace import workbench
from churnsense.workspace import workbench_schemas as out

FORMAT: Final = "saas_site.v1"
#: Not under ``build/``: the image may hold no folder of that name.
SITE_FILE: Final = PROJECT_ROOT / "site_data" / "accounts.sqlite3"

#: The modules whose text decides what the file holds. A file made by another version of any of
#: them is another file.
BUILDERS: Final = (
    "saas_forecast/choose.py",
    "saas_forecast/features.py",
    "saas_forecast/measure.py",
    "saas_forecast/model.py",
    "saas_forecast/proof.py",
    "saas_forecast/protocol.py",
    "saas_forecast/reasons.py",
    "saas_forecast/rules.py",
    "saas_history/expected.py",
    "saas_history/generate.py",
    "saas_history/store.py",
    "saas_site/build.py",
    "saas_site/cohorts.py",
    "saas_site/example.py",
    "saas_site/forecast.py",
    "saas_site/forecast_schemas.py",
    "saas_site/identity.py",
    "saas_site/rules.py",
    "saas_site/schemas.py",
    "workspace/action_playbooks.py",
    "workspace/contract.py",
    "workspace/data_files/checks.py",
    "workspace/data_files/columns.py",
    "workspace/data_files/contracts.py",
    "workspace/data_files/countries.py",
    "workspace/data_files/schemas.py",
    "workspace/mapping.py",
    "workspace/outcome_schemas.py",
    "workspace/portfolio.py",
    "workspace/preview.py",
    "workspace/privacy.py",
    "workspace/reader.py",
    "workspace/retention_metrics.py",
    "workspace/risk.py",
    "workspace/schemas.py",
    "workspace/snapshot.py",
    "workspace/synthetic.py",
    "workspace/synthetic_outcomes.py",
    "workspace/validate.py",
    "workspace/workbench.py",
    "workspace/workbench_schemas.py",
)
_CONTENT: Final = {
    "accounts": "number",
    "rows": "number",
    "details": "number",
    "years": "number",
    "outcomes": "outcome_id",
    "scenario_accounts": "number",
    "answers": "name",
    "example_answers": "state",
    "example_files": "name",
    "forecasts": "number",
    "past_calls": "day, way, currency, place",
}
_PACKED: Final = frozenset({"details", "years", "example_answers", "example_files"})

#: Each order of the list, as an index. ``call_group`` is 0 outside attention, and the number of
#: signals counts only inside it, as ``workbench._ordered`` has it.
_RENEWAL: Final = "days_to_renewal IS NULL, days_to_renewal"
ORDERS: Final = {
    "call_order": f"level_rank, call_group, {_RENEWAL}, "
    "CASE WHEN call_group > 0 THEN -signals ELSE 0 END",
    "priority": f"level_rank, {_RENEWAL}",
    "renewal_asc": _RENEWAL,
    "mrr_desc": "currency, mrr DESC",
}
#: The orders by the forecast. Who has none comes last, each kind under its own heading.
FORECAST_ORDERS: Final = {
    "forecast": "standing, chance DESC",
    "expected_loss": "currency, standing, loss DESC",
}

NOTE_HISTORY: Final = (
    "Nothing is worked out for a request: the generated history is assessed once, when the "
    "site's data file is built. Accounts uploaded to the Data Hub preview are not kept and do "
    "not appear here."
)
NOTE_RULES: Final = (
    f"Assessed by transparent rules ({rules.METHOD_VERSION}), not by a model: there is no "
    "probability. The thresholds are initial operational heuristics, not validated against "
    "real churn outcomes, and a signal identifies no cause of churn."
)
NOTE_NOT_ASSESSED: Final = (
    "Accounts on a trial, accounts whose trial ended without a subscription and canceled "
    "accounts are not assessed: the rules apply to accounts with an active paid subscription, "
    "so these are not accounts without risk."
)
NOTE_WEEKLY: Final = (
    "Usage is the average week of the four weeks before a snapshot. Snapshots are 28 days apart."
)
TOLD: Final = workbench.Told(
    method_version=rules.METHOD_VERSION,
    rules=rules.describe(),
    statement=NOTE_RULES,
    summary_notes=(workbench.NOTE_SYNTHETIC, NOTE_NOT_ASSESSED, NOTE_WEEKLY, NOTE_HISTORY),
    trials_end=True,
)
LIST_NOTES: Final = (
    workbench.NOTE_SYNTHETIC,
    NOTE_RULES,
    NOTE_NOT_ASSESSED,
    NOTE_WEEKLY,
    workbench.NOTE_CURRENCY,
)
DETAIL_NOTES: Final = (workbench.NOTE_SYNTHETIC, NOTE_RULES, NOTE_WEEKLY, NOTE_HISTORY)
YEAR_DEFINITIONS: Final = {
    "weeks": "The last 52 weeks of the data, Monday to Sunday. Use is what was counted in that "
    "week; seats are those paid for on its Sunday.",
    "seasons": "Weeks in which most accounts are used less: those that begin in December on the "
    "19th or later, and those that begin in August.",
    "slow_tickets": "Support tickets opened in the period that took more than 72 hours to "
    "resolve, or have been open for more than 72 hours.",
    "late_invoices": "Invoices due in the period that were paid after their due date, or are "
    "past it and unpaid.",
    "rules": "What the rules said every four weeks, knowing only what was known on that day.",
}


#: How many weeks the answer for one account goes back.
YEAR_WEEKS: Final = 52


def year_starts(as_of: date) -> date:
    return as_of - timedelta(weeks=YEAR_WEEKS) + timedelta(days=1)


def year_seasons(as_of: date) -> list[year_out.Season]:
    """The weeks of the year before ``as_of`` that the generator makes quiet (``generate``, usage):
    those that begin in December on the 19th or later, and those that begin in August."""
    weeks = [year_starts(as_of) + timedelta(weeks=w) for w in range(YEAR_WEEKS)]
    quiet = {
        "holidays": [d for d in weeks if d.month == 12 and d.day >= 19],
        "august": [d for d in weeks if d.month == 8],
    }
    return [
        year_out.Season(kind=kind, starts=found[0], ends=found[-1] + timedelta(days=6))
        for kind, found in quiet.items()
        if found
    ]


class SiteMismatch(RuntimeError):
    """The file is not the one this code makes from the site's data."""


def builder_sha256() -> str:
    package = Path(store.__file__).resolve().parents[1]
    digest = hashlib.sha256()
    for name in BUILDERS:
        digest.update(name.encode() + b"\0" + (package / name).read_bytes() + b"\0")
    return digest.hexdigest()


def made_by(seed: int, scale: int) -> dict[str, str]:
    return {
        "format": FORMAT,
        "version": generate.VERSION,
        "generator_sha256": store.generator_sha256(),
        "builder_sha256": builder_sha256(),
        "seed": str(seed),
        "scale": str(scale),
        "as_of": str(generate.AS_OF),
    }


def dataset_info(accounts: int, seed: int, scale: int) -> out.DatasetInfo:
    return out.DatasetInfo(
        source="synthetic",
        generator_version=generate.VERSION,
        seed=seed,
        accounts=accounts,
        as_of_date=generate.AS_OF.item(),
        snapshots_per_account=4,
        snapshot_interval_days=rules.SNAPSHOT_DAYS,
        scale=scale,
    )


def contents_sha256(con: sqlite3.Connection) -> str:
    """The hash of every row, unpacked: the same on every machine and SQLite version."""
    digest = hashlib.sha256()
    for table, key in _CONTENT.items():
        digest.update(table.encode() + b"\0")
        for row in con.execute(f"SELECT * FROM {table} ORDER BY {key}"):
            for value in row:
                if table in _PACKED and isinstance(value, bytes):
                    value = zlib.decompress(value)
                digest.update(value if isinstance(value, bytes) else repr(value).encode())
                digest.update(b"\0")
    return digest.hexdigest()


def connect(path: Path) -> sqlite3.Connection:
    # ``immutable``: no lock file beside it, so a read-only disk will do. The rows never change,
    # so a connection may be handed from one thread to another.
    return sqlite3.connect(
        f"{path.resolve().as_uri()}?mode=ro&immutable=1", uri=True, check_same_thread=False
    )


def check(path: Path) -> str:
    """The hash of what the file holds, or ``SiteMismatch``."""
    if not path.is_file():
        raise SiteMismatch(f"{path.name} does not exist: make it with `make saas-site`")
    seed, scale = expected.SITE
    con = connect(path)
    try:
        said = dict(con.execute("SELECT name, value FROM meta"))
        wrong = [name for name, value in made_by(seed, scale).items() if said.get(name) != value]
        if wrong:
            raise SiteMismatch(f"{path.name} was built from another {', '.join(wrong)}")
        holds = contents_sha256(con)
    except (sqlite3.DatabaseError, zlib.error) as error:
        raise SiteMismatch(f"{path.name} is not a readable site file") from error
    finally:
        con.close()
    if said.get("contents_sha256") != holds:
        raise SiteMismatch(f"{path.name} does not hold what was written into it")
    return holds
