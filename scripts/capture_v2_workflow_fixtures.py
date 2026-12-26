"""Capture the workflow API's answers for the front end's component tests.

    .venv/bin/python scripts/capture_v2_workflow_fixtures.py > frontend/src/v2/test/workflow.fixtures.json
    (cd frontend && npx prettier --write src/v2/test/workflow.fixtures.json)

The responses come from the real service (``churnsense.api.main`` with both V2
preview switches on) over a fresh temporary SQLite file holding the
deterministic demo scenario, so the tests' data is the API's own shape and
content, never a hand-written copy. The temporary file is removed afterwards;
the preview's own file is never opened. Running it twice prints the same bytes.
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any


def capture(folder: Path) -> dict[str, Any]:
    os.environ.update(
        {
            "CHURNSENSE_V2_DATA_HUB_PREVIEW": "1",
            "CHURNSENSE_V2_WORKFLOW_PREVIEW": "1",
            "CHURNSENSE_V2_WORKFLOW_DB": str(folder / "workflow.sqlite3"),
        }
    )
    from fastapi.testclient import TestClient

    from churnsense.api.main import app

    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 50000))
    root = "/api/v2/workflow"

    def get(path: str, **params: Any) -> Any:
        answer = client.get(f"{root}{path}", params=params)
        if answer.status_code != 200:
            raise SystemExit(f"GET {path}: {answer.status_code} {answer.text}")
        return answer.json()

    status = get("/status")
    tasks = get("/tasks")
    by_status = {t["status"]: t for t in reversed(tasks["rows"])}
    completed, proposed = by_status["completed"], by_status["proposed"]
    with_tasks = {t["account_id"] for t in tasks["rows"]}
    playbooks = None
    for number in range(1, 501):
        account = f"DEMO-ACC-{number:06d}"
        if account in with_tasks:
            continue
        found = get(f"/accounts/{account}/playbooks")
        if len(found["applicable"]) == 1 and not found["tasks"]:
            playbooks = found
            break
    if playbooks is None:
        raise SystemExit("no account with one applicable playbook and no task")
    windows = get("/outcome-windows")
    window = windows["windows"][0]
    today = status["clock"]["today"]
    measured = {"window_start": window["window_start"], "window_end": window["window_end"]}
    trials = get("/experiments")
    pilot = trials["experiments"][0]["definition"]
    version = f"/experiments/{pilot['experiment_id']}/versions/{pilot['version']}"
    trial_detail = get(f"/experiments/{pilot['experiment_id']}")
    analysis = get(f"{version}/analysis", as_of=today)
    not_known = get(f"{version}/accounts-without-outcome", page_size=6)
    # The pilot's enrollment ended in October, so it offers no account; the eligible list is
    # that of a revision enrolling today, as the page shows it for an open version.
    design = {k: v for k, v in pilot.items() if k not in {"experiment_id", "version", "created"}}
    revised = client.post(
        f"{root}/experiments/{pilot['experiment_id']}/versions",
        json={
            **design,
            "enrollment_start": today,
            "enrollment_end": today,
            "outcome_window_days": 14,
            "base_version": pilot["version"],
        },
    )
    if revised.status_code != 201:
        raise SystemExit(f"POST versions: {revised.status_code} {revised.text}")
    open_version = f"/experiments/{pilot['experiment_id']}/versions/{pilot['version'] + 1}"
    return {
        "status": status,
        "counts": get("/tasks/counts"),
        "tasks": tasks,
        "week": get("/events", calls_only=True),
        "completedDetail": get(f"/tasks/{completed['task_id']}"),
        "proposedDetail": get(f"/tasks/{proposed['task_id']}"),
        "proposedEvents": get(f"/tasks/{proposed['task_id']}/events"),
        "completedEvents": get(f"/tasks/{completed['task_id']}/events"),
        "candidates": get(f"/tasks/{completed['task_id']}/outcome-candidates"),
        "accountPlaybooks": playbooks,
        "windows": windows,
        "measures": get("/retention-metrics", **measured, as_of=today),
        "trials": trials,
        "trialDetail": trial_detail,
        "eligible": get(f"{open_version}/eligible-accounts", page_size=3),
        "analysis": analysis,
        "facts": get("/outcomes", page_size=3),
        "links": get("/task-outcome-links"),
        "notKnown": not_known,
        "smallest": get(
            "/smallest-difference",
            enrollment_start=today,
            outcome_window_days=pilot["outcome_window_days"],
            control_percent=50,
        ),
    }


def main() -> int:
    with tempfile.TemporaryDirectory(prefix="churnsense-fixtures-") as folder:
        path = Path(folder) / "private"
        path.mkdir(mode=0o700)
        found = capture(path)
    json.dump(found, sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
