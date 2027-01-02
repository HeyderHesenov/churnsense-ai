"""A small, whole set of the seven files, for tests to break one thing at a time.

60 accounts pay for 60 weeks, everything is linked and nothing is wrong, so whatever a check
finds is what a test put in. Every value is made up.
"""

from __future__ import annotations

import csv
import io
import json
from datetime import date, timedelta
from typing import Any

Rows = dict[str, list[dict[str, Any]]]

ACCOUNTS = 60
WEEKS = 60
FIRST_WEEK = date(2025, 1, 6)
LAST_DAY = FIRST_WEEK + timedelta(days=7 * WEEKS - 1)


def name(i: int) -> str:
    return f"A-{i:03d}"


def whole() -> Rows:
    """Every file with every column of its contract."""
    start = FIRST_WEEK - timedelta(days=30)
    accounts = [
        {
            "account_id": name(i),
            "account_name": f"Company {i}",
            "signup_at": start,
            "customer_since": start,
            "segment": ("small", "large")[i % 2],
            "industry": "retail",
            "country": ("Germany", "France")[i % 2],
            "currency": ("EUR", "USD")[i % 2],
            "acquisition_channel": "referral",
            "billing_interval": "monthly",
            "payment_method": "card",
        }
        for i in range(ACCOUNTS)
    ]
    subscriptions = [
        {
            "subscription_id": f"S-{i:03d}",
            "account_id": name(i),
            "product": "core",
            "plan": "basic",
            "seats": 20,
            "mrr": f"{100 + i}.50",
            "currency": ("EUR", "USD")[i % 2],
            "started_at": start,
            "ended_at": "",
            "change_type": "new",
            "end_reason": "",
            "cancellation_reason": "",
        }
        for i in range(ACCOUNTS)
    ]
    usage = [
        {
            "account_id": name(i),
            "week_start": FIRST_WEEK + timedelta(days=7 * w),
            "active_users": 1 + (i + w) % 20,
            "sessions": 10 + w,
            "key_actions": 5,
            "api_calls": 0,
            "features_used": 3,
        }
        for w in range(WEEKS)
        for i in range(ACCOUNTS)
    ]
    invoices = [
        {
            "invoice_id": f"I-{i:03d}",
            "account_id": name(i),
            "issued_at": FIRST_WEEK,
            "due_at": FIRST_WEEK + timedelta(days=30),
            "paid_at": FIRST_WEEK + timedelta(days=3),
            "currency": ("EUR", "USD")[i % 2],
            "amount": f"{100 + i}.50",
            "status": "paid",
            "payment_attempts": 1,
        }
        for i in range(ACCOUNTS)
    ]
    tickets = [
        {
            "ticket_id": f"T-{i:03d}",
            "account_id": name(i),
            "opened_at": f"{FIRST_WEEK} 09:00",
            "first_response_at": f"{FIRST_WEEK} 10:00",
            "resolved_at": f"{FIRST_WEEK} 17:30",
            "category": "billing",
            "priority": "normal",
            "csat_score": 4,
        }
        for i in range(ACCOUNTS)
    ]
    events = [
        {
            "event_id": f"E-{i:03d}",
            "account_id": name(i),
            "event_date": FIRST_WEEK + timedelta(days=70),
            "event_type": ("pilot_assigned_calls", "pilot_assigned_no_calls")[i % 2],
        }
        for i in range(ACCOUNTS)
    ]
    surveys = [
        {
            "survey_id": f"N-{i:03d}",
            "account_id": name(i),
            "sent_at": FIRST_WEEK,
            "responded_at": FIRST_WEEK + timedelta(days=2),
            "nps_score": i % 11,
        }
        for i in range(ACCOUNTS)
    ]
    return {
        "accounts": accounts,
        "subscriptions": subscriptions,
        "usage_weekly": usage,
        "invoices": invoices,
        "support_tickets": tickets,
        "account_events": events,
        "nps_surveys": surveys,
    }


def body(rows: list[dict[str, Any]]) -> bytes:
    """One file as it would be uploaded: a header and the rows, every cell as text."""
    text = io.StringIO()
    writer = csv.DictWriter(text, list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return text.getvalue().encode()


def without(rows: Rows, file: str, column: str) -> Rows:
    return {**rows, file: [{k: v for k, v in r.items() if k != column} for r in rows[file]]}


def renamed(rows: Rows, file: str, names: dict[str, str]) -> Rows:
    return {**rows, file: [{names.get(k, k): v for k, v in r.items()} for r in rows[file]]}


def answers() -> dict[str, Any]:
    """The server's answers the page's own tests are given, for a few faults put in.

    Kept as ``frontend/src/v2/test/dataFiles.fixtures.json``; ``tests/test_data_files_words.py``
    holds that file to this. To write it again:
    ``.venv/bin/python -m tests.data_files_csv > frontend/src/v2/test/dataFiles.fixtures.json``
    """
    rows = whole()
    few = {name(i) for i in range(4)}
    rows = {file: [r for r in of if r["account_id"] in few] for file, of in rows.items()}
    rows["usage_weekly"] = rows["usage_weekly"][: 14 * len(few)]
    rows["subscriptions"][0]["started_at"] = "03/04/2024"
    rows["invoices"][0]["amount"] = "-12.00"
    rows["support_tickets"][0]["account_id"] = "Z-999"
    chosen = {"date_order": "day_first", "negative_amounts": "refund"}
    others = [
        {**r, "account_id": f"X-{r['account_id']}", "customer": r["account_id"]}
        for r in rows["nps_surveys"]
    ]
    required = {file: rows[file] for file in ("accounts", "subscriptions")}
    unmapped = renamed(required, "subscriptions", {"started_at": "begin day"})
    return {
        "waiting": _answer(rows),
        "chosen": _answer(rows, **chosen),
        "required": _answer(required),
        "unmapped": _answer(unmapped),
        "not_linked": _answer({**required, "nps_surveys": others}),
    }


def _answer(rows: Rows, **choices: str) -> Any:
    from churnsense.workspace.data_files.api import check_files

    sent = {file: body(of) for file, of in rows.items()}
    return check_files(sent, choices, max_columns=1000).model_dump(mode="json")


if __name__ == "__main__":
    print(json.dumps(answers(), ensure_ascii=False, indent=1))
