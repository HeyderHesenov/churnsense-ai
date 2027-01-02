"""The site's file as the pages read it: rows and ready answers, and nothing worked out."""

from __future__ import annotations

import io
import json
import sqlite3
import threading
import zipfile
import zlib
from collections.abc import Iterator
from datetime import date
from functools import cached_property
from pathlib import Path
from typing import Any, Final, Literal

from fastapi import Response

from churnsense.saas_site import forecast_schemas as forecast_out
from churnsense.saas_site import identity
from churnsense.saas_site.example import state
from churnsense.workspace import risk, workbench
from churnsense.workspace import workbench_schemas as out
from churnsense.workspace.accounts import OWN_OUTCOMES, SAAS_HISTORY, Account, Name
from churnsense.workspace.outcome_schemas import AccountOutcome
from churnsense.workspace.snapshot import Snapshot

Answer = Literal["summary", "retention", "lifetime", "revenue", "forecast", "evidence"]
_PREFIX: Final = "SYN-"


def _number(account_id: str) -> int | None:
    """The number in an ID of the set, or None: only the one spelling the set uses is its ID."""
    digits = account_id.removeprefix(_PREFIX)
    if account_id == digits or not digits.isascii() or not digits.isdigit() or len(digits) > 9:
        return None
    return int(digits) if f"{int(digits):05}" == digits else None


def _snapshot(record: out.SnapshotRecord) -> Snapshot:
    return Snapshot(**record.model_dump(exclude={"weekly"}))


def _assessment(account_id: str, status: str, a: out.Assessment) -> risk.Assessment:
    return risk.Assessment(
        account_id=account_id,
        as_of_date=a.as_of_date,
        status=status,
        assessed=a.eligibility == "assessed",
        level=a.level,
        not_assessed_reason=a.not_assessed_reason,
        indicators=tuple(
            risk.Indicator(
                code=i.code,
                severity=i.severity,
                title=i.title,
                explanation=i.explanation,
                observed=i.observed,
                unit=i.unit,
                rule=i.rule,
                observed_on=i.observed_on,
                compared_with=i.compared_with,
                evidence=tuple(risk.Evidence(e.field, e.as_of_date, e.value) for e in i.evidence),
            )
            for i in a.indicators
        ),
        skipped=tuple(risk.SkippedRule(r.rule, r.reason) for r in a.rules_not_applied),
        trend_baseline=a.trend_compared_with,
        method_version=a.method_version,
    )


class SiteBook:
    """Read-only, and safe from any thread: each keeps a connection of its own."""

    name: Name = SAAS_HISTORY
    unknown = "This account is not in the demo data."

    def __init__(self, path: Path = identity.SITE_FILE) -> None:
        self.contents_sha256 = identity.check(path)
        self._path = path
        self._local = threading.local()
        said = dict(self._rows("SELECT name, value FROM meta"))
        self._dataset = identity.dataset_info(
            int(said["accounts"]), int(said["seed"]), int(said["scale"])
        )
        self._average = forecast_out.Average.model_validate_json(said["forecast_average"])
        self.as_of: date = self._dataset.as_of_date
        self.mark = f"{self._dataset.generator_version}/{said['seed']}/{said['scale']}"
        # Kept, because every page of Measure counts them all: about 10,000 small records.
        self._outcomes = tuple(
            AccountOutcome.model_validate_json(record)
            for (record,) in self._rows("SELECT record FROM outcomes ORDER BY account_id")
        )
        self._paying = tuple(
            f"{_PREFIX}{number:05}"
            for (number,) in self._rows("SELECT number FROM accounts WHERE mrr > 0 ORDER BY number")
        )

    def _rows(self, sql: str, values: tuple[Any, ...] = ()) -> list[Any]:
        con: sqlite3.Connection | None = getattr(self._local, "con", None)
        if con is None:
            con = self._local.con = identity.connect(self._path)
        return con.execute(sql, values).fetchall()

    def dataset(self) -> out.DatasetInfo:
        return self._dataset

    # --- one account ---------------------------------------------------------------------------

    def _body(self, table: Literal["details", "years"], account_id: str) -> bytes | None:
        number = _number(account_id)
        if number is None:
            return None
        rows = self._rows(f"SELECT body FROM {table} WHERE number = ?", (number,))
        return zlib.decompress(rows[0][0]) if rows else None

    def _whole(self, body: bytes, **rest: object) -> Response:
        """A stored answer with the parts every account's shares: the data set and the notes."""
        shared = {"dataset": self._dataset.model_dump(mode="json"), **rest}
        head = json.dumps(shared, ensure_ascii=False, separators=(",", ":")).encode()
        return Response(head[:-1] + b"," + body[1:], media_type="application/json")

    def detail(self, account_id: str) -> Response | None:
        body = self._body("details", account_id)
        return None if body is None else self._whole(body, notes=identity.DETAIL_NOTES)

    def year(self, account_id: str) -> Response | None:
        body = self._body("years", account_id)
        if body is None:
            return None
        return self._whole(
            body,
            seasons=[s.model_dump(mode="json") for s in identity.year_seasons(self.as_of)],
            definitions=identity.YEAR_DEFINITIONS,
            notes=[workbench.NOTE_SYNTHETIC, identity.NOTE_HISTORY],
        )

    @staticmethod
    def _account(body: bytes) -> Account:
        held = json.loads(zlib.decompress(body))
        history = [out.HistoryEntry.model_validate(h) for h in held["history"]]
        account_id = held["account_id"]
        return Account(
            account_id,
            tuple(_snapshot(h.snapshot) for h in history),
            lambda: tuple(
                _assessment(account_id, h.snapshot.status, h.assessment) for h in history
            ),
        )

    def find(self, account_id: str) -> Account | None:
        number = _number(account_id)
        rows = (
            []
            if number is None
            else self._rows("SELECT body FROM details WHERE number = ?", (number,))
        )
        return self._account(rows[0][0]) if rows else None

    def all(self) -> Iterator[Account]:
        """Every account, one after another: for tests and measurements, never for a request."""
        for (body,) in self._rows("SELECT body FROM details ORDER BY number"):
            yield self._account(body)

    # --- for the workflow ----------------------------------------------------------------------

    def paying(self) -> tuple[str, ...]:
        return self._paying

    def outcomes(self) -> tuple[AccountOutcome, ...]:
        return self._outcomes

    def scenario_book(self) -> Iterator[Account]:
        """Enough of the first accounts for every choice the scenario makes (``build``)."""
        for (body,) in self._rows(
            "SELECT body FROM details WHERE number IN (SELECT number FROM scenario_accounts) "
            "ORDER BY number"
        ):
            yield self._account(body)

    def prepare(self, connection: sqlite3.Connection) -> None:
        uri = f"{self._path.resolve().as_uri()}?mode=ro&immutable=1"
        connection.execute("ATTACH DATABASE ? AS site", (uri,))
        connection.execute(
            f"CREATE TEMP VIEW known_outcomes AS {OWN_OUTCOMES} UNION ALL "
            "SELECT outcome_id, account_id, window_start, window_end, source_system, "
            "recorded_at, record, 0 FROM site.outcomes AS d WHERE NOT EXISTS "
            "(SELECT 1 FROM main.outcomes AS o WHERE o.outcome_id = d.outcome_id)"
        )

    # --- ready answers -------------------------------------------------------------------------

    def answer(self, name: Answer) -> Response:
        body = self._rows("SELECT body FROM answers WHERE name = ?", (name,))[0][0]
        return Response(body, media_type="application/json")

    def summary(self) -> Response:
        return self.answer("summary")

    # --- the seven example files ---------------------------------------------------------------

    def files_example(self, date_order: str | None, negative_amounts: str | None) -> Response:
        body = self._rows(
            "SELECT body FROM example_answers WHERE state = ?",
            (state(date_order, negative_amounts),),
        )[0][0]
        return Response(zlib.decompress(body), media_type="application/json")

    @cached_property
    def _files_to_try(self) -> bytes:
        packed = io.BytesIO()
        with zipfile.ZipFile(packed, "w", zipfile.ZIP_DEFLATED) as zipped:
            for name, body in self._rows("SELECT name, body FROM example_files ORDER BY name"):
                entry = zipfile.ZipInfo(f"{name}.csv", (self.as_of.year, 1, 1, 0, 0, 0))
                zipped.writestr(entry, zlib.decompress(body), zipfile.ZIP_DEFLATED)
        return packed.getvalue()

    def files_to_try(self) -> Response:
        return Response(
            self._files_to_try,
            media_type="application/zip",
            headers={"Content-Disposition": 'attachment; filename="churnsense-example-files.zip"'},
        )

    # --- the list ------------------------------------------------------------------------------

    @staticmethod
    def _where(f: workbench.Filters) -> tuple[str, list[Any]]:
        parts: list[str] = []
        values: list[Any] = []
        for column, wanted in (("level", f.level), ("status", f.status)):
            if wanted:
                parts.append(f"{column} IN ({', '.join('?' * len(wanted))})")
                values += wanted
        if f.currency is not None:
            parts.append("currency = ?")
            values.append(f.currency)
        if f.segment is not None:
            parts.append("segment = ?")
            values.append(f.segment.casefold())
        if f.renewal_within_days is not None:
            parts.append("days_to_renewal <= ?")
            values.append(f.renewal_within_days)
        if f.q is not None:
            parts.append("instr(search, ?) > 0")
            values.append(f.q.casefold())
        return (f" WHERE {' AND '.join(parts)}" if parts else ""), values

    def page(
        self, filters: workbench.Filters, sort: out.SortKey, page: int, page_size: int
    ) -> out.AccountPage:
        workbench.check_page(filters, sort, page_size)
        where, values = self._where(filters)
        held = {
            (rank, group): n
            for rank, group, n in self._rows(
                f"SELECT level_rank, call_group, COUNT(*) FROM accounts{where} GROUP BY 1, 2",
                tuple(values),
            )
        }
        total = sum(held.values())
        pages = max(1, -(-total // page_size))
        page = min(max(1, page), pages)
        found = self._rows(
            f"SELECT number, call_group FROM accounts{where} "
            f"ORDER BY {identity.ORDERS[sort]}, number LIMIT ? OFFSET ?",
            (*values, page_size, (page - 1) * page_size),
        )
        marks = ", ".join("?" * len(found))
        bodies = dict(
            self._rows(
                f"SELECT number, body FROM rows WHERE number IN ({marks})",
                tuple(n for n, _ in found),
            )
        )
        rows = [out.AccountRow.model_validate_json(bodies[n]) for n, _ in found]
        answer = workbench.page_answer(
            self._dataset, filters, sort, page, page_size, total, rows, list(identity.LIST_NOTES)
        )
        if sort != "call_order":
            return answer
        rank = workbench.LEVEL_RANK
        return workbench.with_groups(
            answer,
            [group or None for _, group in found],
            {
                (level, group): held.get((rank[level], group or 0), 0)
                for level, group in workbench.CALL_HEADINGS
            },
        )

    # --- the forecast --------------------------------------------------------------------------

    def account_forecast(self, account_id: str) -> forecast_out.AccountForecastAnswer | None:
        number = _number(account_id)
        rows = (
            []
            if number is None
            else self._rows("SELECT body FROM forecasts WHERE number = ?", (number,))
        )
        if not rows:
            return None
        return forecast_out.AccountForecastAnswer(
            dataset=self._dataset,
            forecast=forecast_out.AccountForecast.model_validate_json(rows[0][0]),
            **self._said_once(),
        )

    def _said_once(self) -> dict[str, Any]:
        return {
            "average": self._average,
            "smallest_percent": forecast_out.SMALLEST_PERCENT,
            "definitions": forecast_out.DEFINITIONS,
            "notes": [forecast_out.NOTE_SYNTHETIC, forecast_out.NOTE_TWO_OPINIONS],
        }

    def forecast_page(
        self,
        filters: workbench.Filters,
        order: forecast_out.ForecastOrder,
        view: forecast_out.View | None,
        tiers: tuple[forecast_out.Tier, ...],
        page: int,
        page_size: int,
    ) -> forecast_out.ForecastPage:
        # The same refusals as the list's own orders.
        workbench.check_page(
            filters, "mrr_desc" if order == "expected_loss" else "priority", page_size
        )
        where, values = self._where(filters)
        parts = [where.removeprefix(" WHERE ")] if where else []
        if tiers:
            parts.append(f"tier IN ({', '.join('?' * len(tiers))})")
            values += [forecast_out.TIERS.index(tier) for tier in tiers]
        under = f" WHERE {' AND '.join(parts)}" if parts else ""
        counted = self._rows(
            "SELECT "
            + ", ".join(f"COALESCE(SUM({name}), 0)" for name in forecast_out.VIEWS)
            + f" FROM forecasts{under}",
            tuple(values),
        )[0]
        if view is not None:
            # One of the fixed names of the views, which are columns.
            parts.append(f"{forecast_out.VIEWS[forecast_out.VIEWS.index(view)]} = 1")
        where = f" WHERE {' AND '.join(parts)}" if parts else ""
        held = dict(
            self._rows(f"SELECT standing, COUNT(*) FROM forecasts{where} GROUP BY 1", tuple(values))
        )
        total = sum(held.values())
        pages = max(1, -(-total // page_size))
        page = min(max(1, page), pages)
        found = [
            n
            for (n,) in self._rows(
                f"SELECT number FROM forecasts{where} "
                f"ORDER BY {identity.FORECAST_ORDERS[order]}, number LIMIT ? OFFSET ?",
                (*values, page_size, (page - 1) * page_size),
            )
        ]
        bodies = {
            n: (account, forecast, early)
            for n, account, forecast, early in self._rows(
                "SELECT number, r.body, f.body, early_warning FROM forecasts AS f "
                f"JOIN rows AS r USING (number) WHERE number IN ({', '.join('?' * len(found))})",
                tuple(found),
            )
        }
        return forecast_out.ForecastPage(
            dataset=self._dataset,
            total=total,
            page=page,
            page_size=page_size,
            pages=pages,
            order=order,
            view=view,
            tier=list(tiers),
            filters=workbench.applied(filters),
            headings=[
                forecast_out.StandingCount(standing=standing, accounts=held.get(n, 0))
                for n, standing in enumerate(forecast_out.STANDINGS)
            ],
            views=[
                forecast_out.ViewCount(view=name, accounts=n)
                for name, n in zip(forecast_out.VIEWS, counted, strict=True)
            ],
            rows=[
                forecast_out.ForecastRow(
                    account=out.AccountRow.model_validate_json(account),
                    forecast=forecast_out.AccountForecast.model_validate_json(forecast),
                    early_warning=bool(early),
                )
                for account, forecast, early in (bodies[n] for n in found)
            ],
            **self._said_once(),
        )
