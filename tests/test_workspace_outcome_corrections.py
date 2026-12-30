"""A recorded outcome put right, with the reason, and what each reader of outcomes then says.

The first record and every correction stay; the last one counts from its own day on. Neither
an answer nor a refusal says whether the account is in an experiment, or in which arm.
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from churnsense.workspace import action_schemas as m3
from churnsense.workspace import outcome_schemas as m4
from churnsense.workspace import workflow, workflow_store
from churnsense.workspace import workflow_schemas as wf
from churnsense.workspace.workflow import WorkflowError, WorkflowService
from churnsense.workspace.workflow_store import Store
from tests.test_workspace_experiment_range import found, rows
from tests.workflow_v4 import version_4_file

TODAY = workflow.SCENARIO_TODAY
WINDOW = workflow.SCENARIO_OUTCOME_WINDOW
QUERY = m4.RetentionMetricsQuery(window_start=WINDOW[0], window_end=WINDOW[1], as_of=TODAY)
FACTS = ("outcome_id", "account_id", "window_start", "window_end", "currency", "starting_mrr")


@pytest.fixture
def path(tmp_path) -> Path:
    return tmp_path / "wf" / "workflow.sqlite3"


@pytest.fixture
def service(path) -> WorkflowService:
    made = WorkflowService(Store(path))
    made.ensure_scenario()
    return made


def fix(status: str = "churned", mrr: str | None = None, seen: int = 0, **more: object):
    return m4.CorrectOutcomeRequest.model_validate(
        {
            "request_id": uuid.uuid4(),
            "corrections_seen": seen,
            "status": status,
            "ending_mrr": mrr or ("100" if status == "retained" else "0"),
            "reason": "The invoice shows otherwise.",
            **more,
        }
    )


def pilot_arms(service: WorkflowService) -> dict[str, str]:
    """Account ID to arm, in the scenario's one experiment."""
    pilot = service.experiments().experiments[0].definition
    return {a.account_id: a.arm for a in service.assignments(pilot.experiment_id, 1, 1, 100).rows}


def october(service: WorkflowService) -> list[wf.OutcomeRow]:
    out: list[wf.OutcomeRow] = []
    for page in range(1, 6):
        out += service.outcomes(
            wf.OutcomeFilters(window_start=WINDOW[0], window_end=WINDOW[1]), page, 100
        ).rows
    return list({o.outcome_id: o for o in out}.values())


def one(service: WorkflowService, status: str = "retained", arm: str | None = "treatment"):
    """An October outcome of that status, of an account in that arm or in no experiment."""
    arms = pilot_arms(service)
    return next(o for o in october(service) if o.status == status and arms.get(o.account_id) == arm)


def listed(service: WorkflowService, outcome_id: uuid.UUID, account: str):
    page = service.outcomes(wf.OutcomeFilters(account_id=account), 1, 100)
    now = next(o for o in page.rows if o.outcome_id == outcome_id)
    first = next((o for o in page.first_records if o.outcome_id == outcome_id), None)
    return now, first, [c for c in page.corrections if c.outcome_id == outcome_id]


def linked(service: WorkflowService) -> wf.LinkRow:
    """A completed task linked to an outcome of its account: the scenario starts with none."""
    done = service.tasks(m3.TaskListQuery(status=("completed",), page_size=100)).rows
    task_id, outcome_id = next(
        (task.task_id, c.outcome.outcome_id)
        for task in done
        for c in service.link_candidates(task.task_id).candidates
    )
    service.link(m4.LinkTaskOutcomeRequest(task_id=task_id, outcome_id=outcome_id))
    return service.associations().associations[0]


def refused(service: WorkflowService, outcome_id: uuid.UUID, request) -> tuple[int, str]:
    with pytest.raises(WorkflowError) as error:
        service.correct_outcome(outcome_id, request)
    return error.value.status, error.value.code


def test_retained_then_churned_then_retained_and_every_reader_follows(service, path):
    outcome = one(service)
    pilot = service.experiments().experiments[0].definition.experiment_id
    stored = rows(path)

    def said() -> tuple:
        logo = service.metrics(QUERY).logo_retention
        arm = service.analyze(pilot, 1, TODAY).treatment
        usd = {r.currency: r for r in service.metrics(QUERY).revenue}[outcome.currency]
        return logo.numerator, logo.denominator, arm.retained, arm.churned, usd.nrr.numerator

    kept, known, stayed, left, mrr = said()
    answer = service.correct_outcome(outcome.outcome_id, fix("churned", reason=" Left. "))
    assert (answer.status, answer.ending_mrr) == ("churned", Decimal(0))
    assert said() == (kept - 1, known, stayed - 1, left + 1, mrr - outcome.ending_mrr)
    back = service.correct_outcome(outcome.outcome_id, fix("retained", "77.70", seen=1))
    assert said() == (kept, known, stayed, left, mrr - outcome.ending_mrr + Decimal("77.70"))

    now, first, corrections = listed(service, outcome.outcome_id, outcome.account_id)
    assert now == back and first == m4.AccountOutcome(
        **outcome.model_dump(exclude={"account_name"})
    )
    assert [getattr(now, f) for f in FACTS] == [getattr(outcome, f) for f in FACTS]
    assert [(c.sequence, c.status, c.ending_mrr, c.reason) for c in corrections] == [
        (1, "churned", Decimal(0), "Left."),
        (2, "retained", Decimal("77.70"), "The invoice shows otherwise."),
    ]
    assert {c.provenance.recorded.by for c in corrections} == {workflow.PRINCIPAL.member_id}
    assert {c.provenance.source_system for c in corrections} == {"manual_import"}
    after = rows(path)
    assert len(after.pop("outcome_corrections")) == 2
    assert {
        t: r for t, r in stored.items() if t not in ("outcome_corrections", "workspace_meta")
    } == {t: r for t, r in after.items() if t != "workspace_meta"}


def test_a_link_says_what_its_outcome_was_corrected_to(service):
    link = linked(service)
    turned = "churned" if link.outcome_status == "retained" else "retained"
    service.correct_outcome(link.outcome_id, fix(turned))
    assert service.associations().associations[0].outcome_status == turned
    assert service.link_candidates(link.task_id).linked[0].outcome_status == turned


def test_an_earlier_day_stays_as_it_was(service):
    outcome = one(service)
    pilot = service.experiments().experiments[0].definition.experiment_id
    then = service.metrics(QUERY), service.analyze(pilot, 1, TODAY)
    later = service.advance_clock(wf.AdvanceClockRequest(days=3)).today
    service.correct_outcome(outcome.outcome_id, fix())
    assert (service.metrics(QUERY), service.analyze(pilot, 1, TODAY)) == then
    now = service.metrics(QUERY.model_copy(update={"as_of": later}))
    assert now.logo_retention.numerator == then[0].logo_retention.numerator - 1
    assert service.analyze(pilot, 1, later).treatment.churned == then[1].treatment.churned + 1
    _, _, (correction,) = listed(service, outcome.outcome_id, outcome.account_id)
    assert correction.observed_on == correction.provenance.recorded.at.date() == later


def test_the_same_request_is_written_once_and_with_other_content_is_refused(service, path):
    outcome, request = one(service), fix("retained", "12.50")
    first = service.correct_outcome(outcome.outcome_id, request)
    written = rows(path)
    assert service.correct_outcome(outcome.outcome_id, request) == first
    for change in (
        {"ending_mrr": Decimal(13)},
        {"status": "churned", "ending_mrr": Decimal(0)},
        {"reason": "Another one."},
        {"corrections_seen": 1},
    ):
        other = request.model_copy(update=change)
        assert refused(service, outcome.outcome_id, other) == (409, "request_id_reused"), change
    elsewhere = one(service, "churned")
    assert refused(service, elsewhere.outcome_id, request) == (409, "request_id_reused")
    assert rows(path) == written
    # Asked again after a later correction it still writes nothing, and says what counts now.
    last = service.correct_outcome(outcome.outcome_id, fix("churned", seen=1))
    assert service.correct_outcome(outcome.outcome_id, request) == last
    assert len(rows(path)["outcome_corrections"]) == 2


def test_whoever_did_not_see_the_last_correction_is_refused(service):
    outcome = one(service)
    service.correct_outcome(outcome.outcome_id, fix("churned"))
    other = fix("retained", "5")
    assert refused(service, outcome.outcome_id, other) == (409, "outcome_changed")
    assert refused(service, outcome.outcome_id, fix("retained", seen=2))[1] == "outcome_changed"
    assert listed(service, outcome.outcome_id, outcome.account_id)[0].status == "churned"
    again = other.model_copy(update={"corrections_seen": 1})
    assert service.correct_outcome(outcome.outcome_id, again).ending_mrr == 5


def test_a_correction_that_changes_nothing_is_refused_and_an_amount_alone_is_corrected(service):
    outcome = one(service)
    same = fix("retained", str(outcome.ending_mrr))
    assert refused(service, outcome.outcome_id, same) == (422, "nothing_to_correct")
    assert service.correct_outcome(outcome.outcome_id, fix("retained", "9")).ending_mrr == 9
    assert refused(service, uuid.uuid4(), fix()) == (404, "not_found")


@pytest.mark.parametrize(
    "wrong",
    [
        {"reason": None},
        {"reason": "  "},
        {"reason": "x" * (m3.REASON_MAX_LENGTH + 1)},
        {"status": "unknown", "ending_mrr": None},
        {"status": "churned", "ending_mrr": "1"},
        {"status": "retained", "ending_mrr": "0"},
        {"corrections_seen": True},
        *({field: "x"} for field in ("account_id", "window_end", "currency", "starting_mrr")),
        {"provenance": {}},
    ],
)
def test_a_request_needs_a_reason_and_names_nothing_that_is_the_records_own(wrong):
    with pytest.raises(ValidationError):
        fix(**wrong)
    body = fix().model_dump(mode="json")
    del body["reason"]
    with pytest.raises(ValidationError):
        m4.CorrectOutcomeRequest.model_validate(body)


def test_no_answer_and_no_refusal_says_whether_the_account_is_in_an_experiment(service):
    """The same shape, the same codes and sentences, in either arm and in none."""
    seen = []
    for arm in ("control", "treatment", None):
        outcome = one(service, arm=arm)
        with pytest.raises(WorkflowError) as same:
            service.correct_outcome(
                outcome.outcome_id, fix("retained", str(outcome.ending_mrr), reason="Again.")
            )
        answer = service.correct_outcome(outcome.outcome_id, fix()).model_dump(mode="json")
        with pytest.raises(WorkflowError) as late:
            service.correct_outcome(outcome.outcome_id, fix("retained"))
        assert not any(
            word in json.dumps(answer) for word in ("control", "treatment", "experiment", "arm")
        )
        errors = [(e.value.status, e.value.code, e.value.message) for e in (same, late)]
        seen.append((sorted(answer), errors))
    assert seen[0] == seen[1] == seen[2]


def test_an_outcome_recorded_as_unknown_can_be_corrected_too(service):
    outcome = one(service, "unknown", None)
    assert service.correct_outcome(outcome.outcome_id, fix("retained", "8")).status == "retained"
    counts = service.metrics(QUERY).coverage.counts
    assert (counts.unknown, counts.observed) == (19, 406)


def test_one_found_out_from_its_experiment_is_corrected_after_it(service):
    """The experiment asks for no reason; the correction that follows names the first one."""
    pilot = service.experiments().experiments[0].definition.experiment_id
    outcome = one(service, "unknown")
    service.record_not_known(pilot, 1, found(outcome.account_id, "churned"))
    assert refused(service, outcome.outcome_id, fix("retained"))[1] == "outcome_changed"
    service.correct_outcome(outcome.outcome_id, fix("retained", seen=1))
    _, first, corrections = listed(service, outcome.outcome_id, outcome.account_id)
    assert first is not None and first.status == "unknown"
    assert [(c.status, c.reason is None) for c in corrections] == [
        ("churned", True),
        ("retained", False),
    ]


def test_a_correction_written_before_reasons_opens_and_can_be_corrected(path):
    """A file of the version before: its corrections are JSON without the field."""
    service = WorkflowService(Store(version_4_file(path)))
    outcome = one(service)
    old = m4.OutcomeCorrection(
        correction_id=uuid.uuid4(),
        outcome_id=outcome.outcome_id,
        sequence=1,
        status="churned",
        ending_mrr=Decimal(0),
        observed_on=TODAY,
        provenance=m4.OutcomeProvenance(
            source_system="manual_import",
            recorded=m3.Stamp(by=workflow.PRINCIPAL.member_id, at=workflow.SCENARIO_RECORDED),
        ),
    )
    text = json.dumps({k: v for k, v in old.model_dump(mode="json").items() if k != "reason"})
    with service.store.connection() as connection:
        connection.execute(
            "INSERT INTO outcome_corrections VALUES (?, ?, 1, 'manual_import', ?, ?)",
            (
                str(old.correction_id),
                str(outcome.outcome_id),
                workflow._iso(workflow.SCENARIO_RECORDED),
                text,
            ),
        )
        connection.commit()
    again = WorkflowService(Store(path))
    assert again.store.schema_version() == workflow_store.SCHEMA_VERSION == 5
    now, _, (correction,) = listed(again, outcome.outcome_id, outcome.account_id)
    assert (now.status, correction.reason) == ("churned", None)
    again.correct_outcome(outcome.outcome_id, fix("retained", seen=1))
    assert [c.reason is None for c in listed(again, outcome.outcome_id, outcome.account_id)[2]] == [
        True,
        False,
    ]


def test_a_name_is_read_from_the_data_and_kept_in_no_record(service, path, monkeypatch):
    outcome = one(service)
    link = linked(service)
    name = workflow._name_of(outcome.account_id)
    assert name and outcome.account_name == name
    assert link.account_name == workflow._name_of(link.account_id)
    service.correct_outcome(outcome.outcome_id, fix())
    with sqlite3.connect(path) as connection:
        for table in ("outcomes", "outcome_corrections", "task_outcome_links"):
            texts = [r[0] for r in connection.execute(f"SELECT record FROM {table}")]
            assert texts and not any("account_name" in text for text in texts), table
    # An account the data does not have (any more) has no name, and is still listed.
    monkeypatch.setattr(workflow.synthetic, "find", lambda _id: None)
    assert service.outcomes(wf.OutcomeFilters(), 1, 5).rows[0].account_name is None
    assert service.associations().associations[0].account_name is None
