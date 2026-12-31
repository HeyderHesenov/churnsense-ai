"""What the one file of the SaaS history costs: to build, to keep and to read.

    python scripts/measure_saas_history.py FILE [--seed 777] [--scale 4] [--read-only]

Builds ``FILE`` (``churnsense.saas_history.store``) in a process of its own and prints its time
and peak memory, the size of the file and of each table, and how long three reads take, each on
a connection opened for it, as a request would open one:

* one account's last 52 weeks of usage;
* one page of 25 accounts in the order of MRR, each with its plan, its last four weeks and its
  unpaid invoices;
* the whole summary: paying accounts, their MRR and the accounts with an overdue invoice, for
  each currency on its own.

The queries read the clean tables as they are, with nothing worked out in advance: step 13 may
only be faster. No page and no endpoint uses this. ``--read-only`` measures a file that exists.
"""

from __future__ import annotations

import argparse
import json
import platform
import random
import resource
import sqlite3
import statistics
import subprocess
import sys
import time
from pathlib import Path

from churnsense.saas_history import expected, generate, store

LIMIT_MB = 150
#: Days since 1970, as the file keeps its dates.
AS_OF = int(generate.AS_OF.astype("int64"))
WEEKS_52 = AS_OF - 52 * 7
PAGE = 25

#: The accounts paying on ``:today``, each with its core subscription and its whole MRR.
PAYING = """
    SELECT account_id, currency, SUM(mrr) AS mrr,
           MAX(CASE WHEN product = 'core' THEN plan END) AS plan
    FROM subscriptions
    WHERE plan <> 'Trial' AND started_at <= :today AND (ended_at IS NULL OR ended_at > :today)
    GROUP BY account_id HAVING plan IS NOT NULL
"""
OVERDUE = "issued_at <= :today AND due_at < :today AND (paid_at IS NULL OR paid_at > :today)"
READS = {
    "one account, 52 weeks": (
        "SELECT * FROM usage_weekly WHERE account_id = :account AND week_start > :since"
    ),
    "a page of 25 accounts": f"""
        WITH page AS (SELECT * FROM ({PAYING}) WHERE currency = :currency
                      ORDER BY mrr DESC, account_id LIMIT {PAGE} OFFSET :offset)
        SELECT page.*, a.account_name, a.segment,
               (SELECT AVG(active_users) FROM usage_weekly u
                 WHERE u.account_id = page.account_id AND u.week_start > :today - 28) AS users,
               (SELECT COUNT(*) FROM invoices i
                 WHERE i.account_id = page.account_id AND {OVERDUE}) AS overdue
        FROM page JOIN accounts a USING (account_id) ORDER BY mrr DESC, account_id
    """,
    "the whole summary": f"""
        SELECT currency, COUNT(*) AS accounts, SUM(mrr) AS mrr,
               SUM(account_id IN (SELECT account_id FROM invoices WHERE {OVERDUE})) AS overdue
        FROM ({PAYING}) GROUP BY currency
    """,
}
#: How often each read is made: enough for a 95th percentile, over in some seconds.
TIMES = {"one account, 52 weeks": 400, "a page of 25 accounts": 60, "the whole summary": 60}


def peak_mb() -> float:
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return peak / (1e6 if sys.platform == "darwin" else 1e3)


def build_here(path: Path, seed: int, scale: int) -> dict[str, float]:
    start = time.perf_counter()
    tables = generate.generate(seed, scale)
    generated, generated_peak = time.perf_counter(), peak_mb()
    store.build(path, seed, scale, tables)
    return {
        "generate_s": round(generated - start, 1),
        "generate_peak_mb": round(generated_peak),
        "write_and_check_s": round(time.perf_counter() - generated, 1),
        "peak_mb": round(peak_mb()),
    }


def table_sizes(path: Path, seed: int, scale: int) -> dict[str, float]:
    """Megabytes by table, where this SQLite can say; else nothing."""
    con = store.connect(path, seed, scale)
    try:
        rows = con.execute("SELECT name, SUM(pgsize) FROM dbstat GROUP BY name ORDER BY 2 DESC")
        return {name: round(size / 1e6, 1) for name, size in rows}
    except sqlite3.OperationalError:
        return {}
    finally:
        con.close()


def rows_of(path: Path, seed: int, scale: int) -> dict[str, int]:
    con = store.connect(path, seed, scale)
    try:
        return {
            name: con.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]
            for name in store.COLUMNS
        }
    finally:
        con.close()


def read_times(path: Path, seed: int, scale: int) -> dict[str, dict[str, float]]:
    con = store.connect(path, seed, scale)
    accounts = [row[0] for row in con.execute("SELECT account_id FROM accounts")]
    con.close()
    pick = random.Random(0)
    found = {}
    for name, query in READS.items():
        took, most = [], 0
        for _ in range(TIMES[name]):
            asked = {
                "today": AS_OF,
                "since": WEEKS_52,
                "account": pick.choice(accounts),
                "currency": pick.choice(("USD", "EUR", "GBP")),
                "offset": PAGE * pick.randrange(20),
            }
            start = time.perf_counter()
            con = store.connect(path, seed, scale)
            most = max(most, len(con.execute(query, asked).fetchall()))
            con.close()
            took.append(1000 * (time.perf_counter() - start))
        found[name] = {
            "rows": most,
            "median_ms": round(statistics.median(took), 1),
            "p95_ms": round(statistics.quantiles(took, n=20)[-1], 1),
        }
    return found


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("file", type=Path)
    parser.add_argument("--seed", type=int, default=expected.SITE[0])
    parser.add_argument("--scale", type=int, default=expected.SITE[1])
    parser.add_argument("--read-only", action="store_true", help="measure a file that exists")
    parser.add_argument("--build-here", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    asked = (args.file, args.seed, args.scale)
    if args.build_here:
        print(json.dumps(build_here(*asked)))
        return 0
    found: dict[str, object] = {
        "machine": f"{platform.system()} {platform.machine()}, SQLite {sqlite3.sqlite_version}",
        "seed": args.seed,
        "scale": args.scale,
    }
    if not args.read_only:
        # Of its own, so the peak is the build's and not the reads'.
        command = [sys.executable, __file__, *map(str, asked[:1]), "--build-here"]
        command += ["--seed", str(args.seed), "--scale", str(args.scale)]
        ran = subprocess.run(command, stdout=subprocess.PIPE, text=True, check=True)
        found["build"] = json.loads(ran.stdout)
    size = args.file.stat().st_size / 1e6
    found |= {
        "size_mb": round(size, 1),
        "within_limit": size <= LIMIT_MB,
        "tables_mb": table_sizes(*asked),
        "rows": rows_of(*asked),
        "reads": read_times(*asked),
    }
    print(json.dumps(found, indent=2))
    return 0 if size <= LIMIT_MB else 1


if __name__ == "__main__":
    sys.exit(main())
