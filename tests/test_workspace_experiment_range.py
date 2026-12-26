"""What an experiment can say while some outcomes are not known, and how they become known.

Three things: the range of each arm (never a single rate, never a guess), a correction that
counts wherever an outcome is read, and the list of accounts without a known outcome, which
must not tell anybody the arm of one. And before a declaration: how small a difference a
design can show. The figures checked here are the demo scenario's own pilot, on its date.
"""

from __future__ import annotations

import contextlib
import json
import sqlite3
import uuid
from datetime import date, timedelta
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from churnsense.workspace import experiment_analysis as analysis
from churnsense.workspace import experiment_planning as planning
from churnsense.workspace import experiment_schemas as ex
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import public_sessions, workflow, workflow_store
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.workflow import WorkflowError, WorkflowService
from churnsense.workspace.workflow_store import Store
from tests.workflow_v2 import version_2_file
from tests.workflow_v3 import version_3_file
from tests.workflow_v4 import version_4_file

TODAY = workflow.SCENARIO_TODAY
WINDOW = workflow.SCENARIO_OUTCOME_WINDOW
#: In the scenario the two never recorded are control accounts, the three unknown treatment.
MISSING = ("DEMO-ACC-000011", "DEMO-ACC-000090")
UNKNOWN = ("DEMO-ACC-000012", "DEMO-ACC-000070", "DEMO-ACC-000092")


@pytest.fixture
def path(tmp_path) -> Path:
    return tmp_path / "wf" / "workflow.sqlite3"


@pytest.fixture
def service(path) -> WorkflowService:
    made = WorkflowService(Store(path))
    made.ensure_scenario()
    return made


def pilot(service: WorkflowService) -> uuid.UUID:
    return service.experiments().experiments[0].definition.experiment_id


def _declare_again(service: WorkflowService) -> wf.ExperimentDetail:
    """The pilot's next version, which enrolls today."""
    base = service.experiments().experiments[0].definition
    design = base.model_dump(exclude={"experiment_id", "version", "created"})
    today = {"enrollment_start": TODAY, "enrollment_end": TODAY, "base_version": 1}
    request = ex.ReviseExperimentRequest.model_validate({**design, **today})
    return service.create_experiment(request, base.experiment_id)


def found(
    account: str, status: str = "retained", mrr: str | None = None
) -> wf.RecordNotKnownRequest:
    return wf.RecordNotKnownRequest(
        request_id=uuid.uuid4(),
        account_id=account,
        status=status,
        ending_mrr=mrr or ("100" if status == "retained" else "0"),
    )


def ends(arm: ex.ArmSummary) -> tuple[str, str] | None:
    r = arm.retention_range
    return None if r is None else (str(r.lowest_percent), str(r.highest_percent))


def rows(path: Path) -> dict[str, list[tuple]]:
    with contextlib.closing(sqlite3.connect(path)) as connection:
        tables = [
            r[0] for r in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")
        ]
        return {
            t: connection.execute(f"SELECT * FROM {t} ORDER BY rowid").fetchall() for t in tables
        }


# --- the range of an arm ------------------------------------------------------------------------


def test_the_pilot_shows_a_range_for_each_arm_and_they_do_not_meet(service):
    a = service.analyze(pilot(service), 1, TODAY)
    c, tr = a.control, a.treatment
    assert (c.matured, c.retained, c.churned, c.unknown + c.missing) == (38, 28, 8, 2)
    assert (tr.matured, tr.retained, tr.churned, tr.unknown + tr.missing) == (42, 37, 2, 3)
    assert ends(c) == ("73.6", "78.9") and ends(tr) == ("88.0", "95.2")
    assert a.ranges_overlap is False
    assert (c.itt_retention_rate.percent, tr.itt_retention_rate.percent) == (None, None)
    assert a.itt_retention_rate_difference.treatment_minus_control_pp is None


def test_each_recorded_outcome_narrows_its_own_arm_until_one_rate_is_left(service):
    pilot_id = pilot(service)
    seen = []
    for account in (*MISSING, *UNKNOWN):
        service.record_not_known(pilot_id, 1, found(account, "churned"))
        a = service.analyze(pilot_id, 1, TODAY)
        seen.append((ends(a.control), ends(a.treatment), a.ranges_overlap))
    treatment = ("88.0", "95.2")
    assert seen == [
        (("73.6", "76.3"), treatment, False),
        (None, treatment, False),  # one rate against a range is still compared
        (None, ("88.0", "92.8"), False),
        (None, ("88.0", "90.4"), False),
        (None, None, None),
    ]
    rates = a.control.itt_retention_rate.percent, a.treatment.itt_retention_rate.percent
    assert rates == (Decimal("73.6"), Decimal("88.0"))
    assert a.itt_retention_rate_difference.treatment_minus_control_pp is not None


def _arm(retained: int, churned: int, not_known: int) -> SimpleNamespace:
    return SimpleNamespace(
        matured=retained + churned + not_known,
        retained=retained,
        churned=churned,
        unknown=not_known,
        missing=0,
    )


@pytest.mark.parametrize(
    ("control", "treatment", "meet"),
    [
        # Both cut to 50.0%, and the exact shares do not meet: 1001/2001 is above 1/2.
        ((1, 1, 0), (1001, 999, 1), False),
        ((1, 1, 0), (1000, 1000, 1), True),  # 1000/2001 to 1001/2001 has 1/2 inside
        ((1, 1, 2), (3, 1, 0), True),  # 1/4 to 3/4 against 3/4: one value in common
        ((1, 1, 1), (5, 0, 0), False),
        ((5, 0, 1), (1, 3, 1), False),  # the other way round
        ((3, 1, 0), (1, 3, 0), None),  # every outcome known: no range to compare
        ((0, 0, 0), (1, 1, 1), None),  # nobody has matured
    ],
)
def test_ranges_are_compared_by_their_exact_shares(control, treatment, meet):
    assert analysis._overlap(_arm(*control), _arm(*treatment)) is meet
    assert analysis._overlap(_arm(*treatment), _arm(*control)) is meet


def test_an_account_whose_window_has_not_ended_is_in_no_range(service):
    a = service.analyze(pilot(service), 1, TODAY - timedelta(days=1))
    assert (a.control.immature, a.treatment.immature) == (38, 42)
    assert (ends(a.control), ends(a.treatment), a.ranges_overlap) == (None, None, None)


def test_a_range_is_over_the_due_accounts_when_others_of_the_arm_still_wait(service):
    design = service.experiment(pilot(service)).versions[0].definition
    due = ["retained"] * 6 + ["churned"] * 2 + ["unknown", "missing"]
    summary = analysis._summary(design, "control", [*due, *["immature"] * 10])
    assert (summary.assigned, summary.matured) == (20, 10)
    assert ends(summary) == ends(analysis._summary(design, "control", due))
    assert summary.retention_range == ex.RetentionRange(
        lowest_percent=Decimal("60.0"), highest_percent=Decimal("80.0")
    )


def test_a_range_cannot_stand_beside_a_single_rate(service):
    body = service.analyze(pilot(service), 1, TODAY).control.model_dump()
    with pytest.raises(ValidationError, match="exactly when"):
        ex.ArmSummary.model_validate({**body, "retention_range": None})
    with pytest.raises(ValidationError, match="lowest to its highest"):
        ex.RetentionRange(lowest_percent=Decimal("60"), highest_percent=Decimal("59.9"))


# --- the list does not tell the arm ---------------------------------------------------------------


def test_the_list_holds_both_kinds_alike_and_nothing_that_tells_the_arm(service):
    page = json.loads(service.not_known(pilot(service), 1, 1, 100).model_dump_json())
    assert set(page) == {"total", "page", "page_size", "pages", "rows"} and page["total"] == 5
    ids = [r["account_id"] for r in page["rows"]]
    assert ids == sorted((*MISSING, *UNKNOWN))  # by account ID: neither kind comes first
    keys = {
        "account_id",
        "account_name",
        "window_start",
        "window_end",
        "currency",
        "starting_mrr",
    }
    for row in page["rows"]:
        assert set(row) == keys and None not in row.values()
        assert (row["window_start"], row["window_end"]) == tuple(d.isoformat() for d in WINDOW)
    text = json.dumps(page).lower()
    for word in ("control", "treatment", '"arm', "unknown", "missing", "outcome", "status"):
        assert word not in text, word


def test_pages_of_the_list_count_only_the_whole(service):
    first, last = (service.not_known(pilot(service), 1, n, 3) for n in (1, 2))
    assert (first.total, last.total, first.pages) == (5, 5, 2)
    assert len(first.rows) + len(last.rows) == 5


def test_both_kinds_are_answered_alike(service):
    answers = [
        service.record_not_known(pilot(service), 1, found(a, "churned")).model_dump()
        for a in (MISSING[0], UNKNOWN[0])
    ]
    assert [set(a) for a in answers] == [
        {"account_id", "status", "ending_mrr", "currency", "remaining"}
    ] * 2
    assert [a["remaining"] for a in answers] == [4, 3]


def _refusal(service, version, request) -> tuple:
    with pytest.raises(WorkflowError) as refused:
        service.record_not_known(pilot(service), version, request)
    e = refused.value
    return e.status, e.code, e.detail, tuple(e.problems)


def test_a_refusal_does_not_tell_the_two_kinds_apart(service, path, monkeypatch):
    pilot_id = pilot(service)
    before = rows(path)
    monkeypatch.setattr(workflow, "_contradicts_snapshots", lambda _: "the snapshot differs")
    both = {_refusal(service, 1, found(a)) for a in (MISSING[0], UNKNOWN[0])}
    assert both == {
        (
            422,
            "contradicts_snapshot",
            "An outcome contradicts the demo account's own snapshots.",
            ("the snapshot differs",),
        )
    }
    assert rows(path) == before
    monkeypatch.undo()
    # The assignment's own baseline is checked for both as well.
    monkeypatch.setattr(analysis, "baseline_mismatch", lambda *_: ("baseline_mismatch", "no"))
    assert len({_refusal(service, 1, found(a)) for a in (MISSING[0], UNKNOWN[0])}) == 1
    assert rows(path) == before
    monkeypatch.undo()
    for account in (MISSING[0], UNKNOWN[0]):
        service.record_not_known(pilot_id, 1, found(account))
    again = {_refusal(service, 1, found(a, "churned")) for a in (MISSING[0], UNKNOWN[0])}
    assert {(status, code) for status, code, *_ in again} == {(409, "outcome_known")}
    assert len(again) == 1


def test_only_a_due_account_of_the_newest_version_can_be_completed(service):
    pilot_id = pilot(service)
    enrolled = {a.account_id for a in service.assignments(pilot_id, 1, 1, 100).rows}
    outsider = next(
        o.account_id
        for o in service.outcomes(wf.OutcomeFilters(), 1, 100).rows
        if o.account_id not in enrolled
    )
    assert _refusal(service, 1, found(outsider))[:2] == (422, "not_enrolled")
    _declare_again(service)
    assert _refusal(service, 1, found(MISSING[0]))[:2] == (422, "version_read_only")
    with pytest.raises(WorkflowError) as refused:
        service.not_known(pilot_id, 1, 1, 25)
    assert refused.value.code == "version_read_only"
    newest = service.eligible_accounts(pilot_id, 2, 1, 1).rows[0].account_id
    service.enroll(pilot_id, 2, wf.EnrollAccountsRequest(account_ids=(newest,)))
    assert service.not_known(pilot_id, 2, 1, 25).total == 0
    assert _refusal(service, 2, found(newest))[:2] == (422, "window_not_ended")


@pytest.mark.parametrize(
    ("status", "mrr"), [("retained", "0"), ("churned", "5"), ("unknown", "5"), ("retained", "")]
)
def test_a_retained_account_needs_an_amount_and_a_churned_one_has_none(status, mrr):
    with pytest.raises(ValidationError):
        wf.RecordNotKnownRequest(
            request_id=uuid.uuid4(), account_id=MISSING[0], status=status, ending_mrr=mrr
        )


# --- a correction counts wherever an outcome is read ---------------------------------------------


def _said(service, account: str) -> dict[str, object]:
    """What each place that reads outcomes says about one account of the pilot."""
    pilot_id = pilot(service)
    listed = service.outcomes(
        wf.OutcomeFilters(account_id=account, window_start=WINDOW[0], window_end=WINDOW[1]), 1, 10
    )
    joined = {
        link.account_id: link.outcome_id for link in service.experiment_outcomes(pilot_id, 1).links
    }
    return {
        "list": [(o.status, o.ending_mrr) for o in listed.rows],
        "experiment": [o.outcome_id for o in listed.rows] == [joined.get(account)],
    }


@pytest.mark.parametrize("account", [MISSING[0], UNKNOWN[0]])
@pytest.mark.parametrize(("status", "mrr"), [("retained", "77.70"), ("churned", "0")])
def test_every_reader_says_the_same_after_an_outcome_is_found_out(service, account, status, mrr):
    pilot_id = pilot(service)
    query = m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)
    kept, a = service.metrics(query), service.analyze(pilot_id, 1, TODAY)
    window = service.outcome_windows().windows[0]
    service.record_not_known(pilot_id, 1, found(account, status, mrr))

    value = (status, Decimal(mrr))
    assert _said(service, account) == {"list": [value], "experiment": True}
    now, b = service.metrics(query), service.analyze(pilot_id, 1, TODAY)
    known = b.control.retained + b.treatment.retained, b.control.churned + b.treatment.churned
    assert known == (
        a.control.retained + a.treatment.retained + (status == "retained"),
        a.control.churned + a.treatment.churned + (status == "churned"),
    )
    assert now.logo_retention.denominator == kept.logo_retention.denominator + 1
    assert now.logo_retention.numerator == kept.logo_retention.numerator + (status == "retained")
    was_unknown = account in UNKNOWN
    assert now.coverage.counts.unknown == kept.coverage.counts.unknown - was_unknown
    assert now.coverage.counts.observed == kept.coverage.counts.observed + 1
    assert service.coverage(query) == now.coverage
    usd, was = (next(r for r in m.revenue if r.currency == "USD") for m in (now, kept))
    assert usd.nrr.numerator - was.nrr.numerator == Decimal(mrr)

    # Its source moves with it: in the filter of the list, and in the counts of its window.
    manual = service.outcomes(wf.OutcomeFilters(source_system="manual_import"), 1, 10)
    assert [o.account_id for o in manual.rows] == [account] and manual.total == 1
    made_up = service.outcomes(
        wf.OutcomeFilters(source_system="synthetic_demo", account_id=account), 1, 10
    )
    assert WINDOW not in {(o.window_start, o.window_end) for o in made_up.rows}
    after = service.outcome_windows().windows[0]
    assert (after.manual_import, after.synthetic_demo) == (
        window.manual_import + 1,
        window.synthetic_demo - was_unknown,
    )
    assert after.records == window.records + (not was_unknown)


def test_the_first_record_stays_and_is_read_beside_the_correction(service, path):
    account = UNKNOWN[0]
    before = rows(path)
    service.record_not_known(pilot(service), 1, found(account, "retained", "9.99"))
    after = rows(path)
    assert after["outcomes"] == before["outcomes"]  # not one first record is written again
    assert (len(before["outcome_corrections"]), len(after["outcome_corrections"])) == (0, 1)
    page = service.outcomes(
        wf.OutcomeFilters(account_id=account, window_start=WINDOW[0], window_end=WINDOW[1]), 1, 10
    )
    (now,), (first,) = page.rows, page.first_records
    assert (now.outcome_id, now.status, now.ending_mrr) == (
        first.outcome_id,
        "retained",
        Decimal("9.99"),
    )
    assert (first.status, first.ending_mrr) == ("unknown", None)
    assert (first.provenance.source_system, now.provenance.source_system) == (
        "synthetic_demo",
        "manual_import",
    )
    assert now.provenance.recorded.by == workflow.PRINCIPAL.member_id
    assert (now.currency, now.starting_mrr, now.key) == (
        first.currency,
        first.starting_mrr,
        first.key,
    )
    # Nothing else on the page is said to be corrected.
    assert service.outcomes(wf.OutcomeFilters(), 1, 100).first_records in ((), (first,))


def test_an_account_never_recorded_gets_its_first_record(service, path):
    before = rows(path)
    request = found(MISSING[0], "churned")
    service.record_not_known(pilot(service), 1, request)
    after = rows(path)
    assert after["outcomes"][:-1] == before["outcomes"] and not after["outcome_corrections"]
    page = service.outcomes(wf.OutcomeFilters(account_id=MISSING[0], window_end=WINDOW[1]), 1, 10)
    assert (page.rows[0].outcome_id, page.first_records) == (request.request_id, ())


def test_a_correction_written_later_does_not_change_an_earlier_day(service):
    pilot_id = pilot(service)
    query = m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)

    def that_day() -> tuple:
        return (
            service.analyze(pilot_id, 1, TODAY).model_dump_json(),
            service.metrics(query).model_dump_json(),
            service.coverage(query).model_dump_json(),
        )

    before = that_day()
    later = service.advance_clock(wf.AdvanceClockRequest(days=3)).today
    service.record_not_known(pilot_id, 1, found(UNKNOWN[0], "churned"))
    assert that_day() == before
    # A first record written later is no correction: that day names it as not yet observed, as
    # it always did, and no rate of that day moves.
    kept = service.metrics(query)
    service.record_not_known(pilot_id, 1, found(MISSING[0], "churned"))
    after = service.metrics(query)
    assert that_day()[0] == before[0]
    assert after.logo_retention == kept.logo_retention
    assert [(r.currency, r.grr, r.nrr) for r in after.revenue] == [
        (r.currency, r.grr, r.nrr) for r in kept.revenue
    ]
    assert after.coverage.counts.coverage == kept.coverage.counts.coverage
    assert after.coverage.counts.not_yet_observed == kept.coverage.counts.not_yet_observed + 1
    a = service.analyze(pilot_id, 1, later)
    assert (ends(a.control), ends(a.treatment)) == (("73.6", "76.3"), ("88.0", "92.8"))
    yesterday = service.analyze(pilot_id, 1, later - timedelta(days=1))
    assert (ends(yesterday.control), ends(yesterday.treatment)) == (
        ("73.6", "78.9"),
        ("88.0", "95.2"),
    )


def test_a_task_is_linked_to_the_outcome_as_it_counts_now(service, path):
    """An unknown outcome cannot be linked; found out, it can, and the link says what was found."""
    from churnsense.workspace import action_schemas as m3

    done = service.tasks(m3.TaskListQuery(status=("completed",), page_size=100)).rows
    task_id, outcome = next(
        (task.task_id, c.outcome)
        for task in done
        for c in service.link_candidates(task.task_id).candidates
    )
    service.link(m4.LinkTaskOutcomeRequest(task_id=task_id, outcome_id=outcome.outcome_id))
    assert service.associations().associations[0].outcome_status == outcome.status
    fix = m4.OutcomeCorrection(
        correction_id=uuid.uuid4(),
        outcome_id=outcome.outcome_id,
        sequence=1,
        status="churned" if outcome.status == "retained" else "retained",
        ending_mrr=Decimal(0) if outcome.status == "retained" else Decimal(5),
        observed_on=TODAY,
        provenance=m4.OutcomeProvenance(
            source_system="manual_import",
            recorded=m3.Stamp(by=workflow.PRINCIPAL.member_id, at=workflow.SCENARIO_RECORDED),
        ),
    )
    stored = rows(path)["task_outcome_links"]
    service._write(lambda connection: service._insert_correction(connection, fix))
    assert service.associations().associations[0].outcome_status == fix.status
    offered = service.link_candidates(task_id)
    assert [link.outcome_status for link in offered.linked] == [fix.status]
    assert rows(path)["task_outcome_links"] == stored


def test_the_last_correction_counts(service):
    from churnsense.workspace import action_schemas as m3

    outcome = service.outcomes(wf.OutcomeFilters(account_id=UNKNOWN[0]), 1, 10).rows[0]

    def fix(sequence: int, status: str, mrr: int) -> m4.OutcomeCorrection:
        return m4.OutcomeCorrection(
            correction_id=uuid.uuid4(),
            outcome_id=outcome.outcome_id,
            sequence=sequence,
            status=status,
            ending_mrr=Decimal(mrr),
            observed_on=TODAY,
            provenance=m4.OutcomeProvenance(
                source_system="manual_import",
                recorded=m3.Stamp(by=workflow.PRINCIPAL.member_id, at=workflow.SCENARIO_RECORDED),
            ),
        )

    def write(connection) -> None:
        for one in (fix(1, "churned", 0), fix(2, "retained", 12)):
            service._insert_correction(connection, one)

    service._write(write)
    page = service.outcomes(wf.OutcomeFilters(account_id=UNKNOWN[0]), 1, 10)
    assert [(o.status, o.ending_mrr) for o in page.rows if o.outcome_id == outcome.outcome_id] == [
        ("retained", Decimal(12))
    ]
    assert page.total == len(page.rows)  # two corrections do not make two rows


# --- an answer that was lost ------------------------------------------------------------------------


@pytest.mark.parametrize("account", [MISSING[0], UNKNOWN[0]])
def test_a_request_sent_again_writes_once_and_with_other_content_is_refused(service, path, account):
    pilot_id = pilot(service)
    request = found(account, "retained", "12.50")
    first = service.record_not_known(pilot_id, 1, request)
    written = rows(path)
    assert service.record_not_known(pilot_id, 1, request) == first
    same = request.model_copy(update={"ending_mrr": Decimal("12.5")})
    assert service.record_not_known(pilot_id, 1, same).remaining == first.remaining
    for change in (
        {"ending_mrr": Decimal(13)},
        {"status": "churned", "ending_mrr": Decimal(0)},
        {"account_id": UNKNOWN[1]},
    ):
        changed = request.model_copy(update=change)
        assert _refusal(service, 1, changed)[:2] == (409, "request_id_reused")
    assert rows(path) == written


# --- the file ----------------------------------------------------------------------------------------


@pytest.mark.parametrize("make", [version_2_file, version_3_file, version_4_file])
def test_an_older_file_opens_as_version_5_with_every_old_row_as_it_was(path, make):
    make(path)
    before = rows(path)
    store = Store(path)
    assert store.schema_version() == workflow_store.SCHEMA_VERSION == 5
    after = rows(path)
    assert after.pop("outcome_corrections") == []
    for table, old in before.items():
        assert [row[: len(old[0])] for row in after[table]] == old, table


def test_a_version_4_file_can_be_completed(path):
    service = WorkflowService(Store(version_4_file(path)))
    assert not service.ensure_scenario()
    assert service.not_known(pilot(service), 1, 1, 25).total == 5
    service.record_not_known(pilot(service), 1, found(UNKNOWN[0], "retained", "250"))
    a = service.analyze(pilot(service), 1, TODAY)
    assert a.treatment.unknown == 2 and service.not_known(pilot(service), 1, 1, 25).total == 4


def test_a_correction_is_append_only_and_of_an_outcome_that_exists(service, path):
    service.record_not_known(pilot(service), 1, found(UNKNOWN[0]))
    with service.store.connection() as connection:
        for sql in (
            "UPDATE outcome_corrections SET record = '{}'",
            "DELETE FROM outcome_corrections",
        ):
            with pytest.raises(sqlite3.IntegrityError, match="append-only"):
                connection.execute(sql)
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
            connection.execute(
                "INSERT INTO outcome_corrections VALUES ('a', 'none', 1, 'crm', '2026', '{}')"
            )


def test_corrections_are_counted_backed_up_and_restored(service, path):
    service.record_not_known(pilot(service), 1, found(UNKNOWN[0], "retained", "250"))
    held = workflow_store.holdings(path)
    assert held.corrections == 1 and "with 1 correction(s)" in held.describe()
    copy, _ = workflow_store.backup(path)
    everything = rows(path)
    service.reset_scenario()
    assert workflow_store.holdings(path).corrections == 0
    workflow_store.restore(copy, path)
    assert rows(path) == everything
    again = WorkflowService(Store(path))
    assert _said(again, UNKNOWN[0])["list"] == [("retained", Decimal(250))]


def test_a_completed_pilot_leaves_a_public_workspace_most_of_its_pages(tmp_path):
    limit = public_sessions.Limits().max_pages
    path = tmp_path / "wf" / "public.sqlite3"
    service = WorkflowService(Store(path, profile=workflow_store.public_profile(limit)))
    service.ensure_scenario()
    for account in (*MISSING, *UNKNOWN):
        service.record_not_known(pilot(service), 1, found(account))
    with contextlib.closing(sqlite3.connect(path)) as connection:
        used = connection.execute("PRAGMA page_count").fetchone()[0]
    assert used < limit / 2, (used, limit)


# --- before a declaration ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("leaving", "accounts", "control", "points"),
    [
        (Fraction(174, 1000), 2150, 25, "5.2"),  # 5.11 rounded up: about 5, never less
        (Fraction(1, 10), 400, 50, "6.9"),
        (Fraction(1, 2), 100, 50, "26.1"),
    ],
)
def test_the_smallest_difference_follows_the_two_share_formula(leaving, accounts, control, points):
    found_ = planning.smallest_points(leaving, accounts, control)
    assert found_ == Decimal(points)
    p, d = float(leaving), float(found_) / 100
    nc, nt = accounts * control / 100, accounts * (100 - control) / 100

    def needed(d: float) -> float:
        q = max(0.0, p - d)
        return 2.8016 * (p * (1 - p) / nc + q * (1 - q) / nt) ** 0.5

    assert needed(d) <= d and needed(d - 0.001) > d - 0.001  # the first tenth that is enough


@pytest.mark.parametrize(
    ("leaving", "accounts", "control"),
    [
        (Fraction(0), 1000, 50),
        (Fraction(1, 10), 0, 50),
        (Fraction(1, 10), 1, 50),
        (Fraction(1, 10), 10, 50),  # one in ten leaves, and only 37 points would show
        (Fraction(1, 100), 20, 50),
    ],
)
def test_nothing_is_said_when_nothing_can_be(leaving, accounts, control):
    assert planning.smallest_points(leaving, accounts, control) is None


def test_no_difference_is_named_that_is_larger_than_the_share_itself():
    """With 141 accounts even "nobody left" would not show in a share of one in ten; from
    142 on it does, and the figure named is no larger than the share, but for its rounding."""
    named = [planning.smallest_points(Fraction(1, 10), n, 50) for n in range(2, 400)]
    first = next(k for k, points in enumerate(named) if points is not None)
    assert first + 2 == 142 and named[first] == Decimal("10.0")
    assert all(points is not None and points <= 10 for points in named[first:])


def test_the_plan_counts_the_accounts_that_can_really_be_enrolled(service):
    pilot_id = pilot(service)
    query = wf.PlanQuery(enrollment_start=TODAY, outcome_window_days=30, control_percent=50)
    plan = service.smallest_difference(query)
    assert (plan.power_percent, plan.level_percent) == (80, 5)
    assert (plan.expected.churned, plan.expected.observed) == (40, 405)
    assert plan.expected.percent == Decimal("9.8")
    assert (plan.expected.window_start, plan.expected.window_end) == WINDOW
    assert plan.smallest_points == planning.smallest_points(Fraction(40, 405), plan.accounts, 50)
    # An experiment of that design, declared: the same accounts are offered for it.
    made = _declare_again(service)
    assert service.eligible_accounts(pilot_id, len(made.versions), 1, 1).total == plan.accounts


def test_the_expected_share_is_measures_own_and_moves_with_a_correction(service):
    query = wf.PlanQuery(enrollment_start=TODAY, outcome_window_days=30, control_percent=50)
    kept = service.metrics(
        m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)
    ).logo_retention
    expected = service.smallest_difference(query).expected
    assert expected.churned == kept.denominator - kept.numerator
    service.record_not_known(pilot(service), 1, found(UNKNOWN[0], "churned"))
    after = service.smallest_difference(query).expected
    assert (after.churned, after.observed) == (expected.churned + 1, expected.observed + 1)


@pytest.mark.parametrize("days", [7, 29, 31, 366])
def test_without_a_window_of_that_length_there_is_no_figure(service, days):
    plan = service.smallest_difference(
        wf.PlanQuery(enrollment_start=TODAY, outcome_window_days=days, control_percent=50)
    )
    assert (plan.expected, plan.smallest_points) == (None, None)


def test_stale_evidence_leaves_nobody_to_enroll_and_no_figure(service):
    late = TODAY + timedelta(days=workflow.MAX_EVIDENCE_AGE_DAYS + 1)
    plan = service.smallest_difference(
        wf.PlanQuery(enrollment_start=late, outcome_window_days=30, control_percent=50)
    )
    assert (plan.accounts, plan.smallest_points) == (0, None)
    assert date.fromisoformat(plan.query.enrollment_start.isoformat()) == late
