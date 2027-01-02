"""The deployment files and the bundle check that guards them.

Every bundle here is synthetic: a model file of random bytes, a made-up
dataset, a ledger written for them. Nothing real is hashed, loaded or read,
except the committed deployment files themselves (configs, compose, Caddyfile,
Dockerfile, .dockerignore), which hold no data.
"""

from __future__ import annotations

import ast
import functools
import hashlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import sysconfig
from pathlib import Path

import pytest
import yaml
from scripts import verify_deploy_bundle as bundle

from churnsense.config import load_config
from churnsense.demo import customers as demo
from tests.ledger_payloads import (
    IDENTITY,
    THRESHOLD,
    open_body,
    published_body,
    reserved_body,
    seal,
)

REPO = Path(__file__).resolve().parents[1]
SKLEARN = "1.9.1"


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _write(root: Path, name: str, data: bytes | str) -> Path:
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        path.write_text(data, encoding="utf-8")
    else:
        path.write_bytes(data)
    return path


def _with_dataset_pin(text: str, digest: str) -> str:
    pinned = yaml.safe_load(text)["dataset"]["sha256"]
    assert text.count(pinned) == 1
    return text.replace(pinned, digest)


#: A synthetic dataset's bytes: only its hash is ever in a bundle, as the pin.
PINNED_DATASET = b"customerID,tenure\nDEMO-0001,1\n"
SPLIT_DIGEST = "5" * 64


def _demo_data(root: Path, model_sha: str, data_sha: str, **evidence) -> None:
    """The published evidence and the demo attributions, bound to a model and a dataset."""
    identity = {
        "model_sha256": model_sha,
        "data_sha256": data_sha,
        "split_digest": SPLIT_DIGEST,
        "threshold": THRESHOLD,
    }
    body = (
        dict.fromkeys(bundle.EVIDENCE_KEYS)
        | {"format": bundle.EVIDENCE_FORMAT, "identity": identity}
        | evidence
    )
    _write(root, bundle.EVIDENCE, json.dumps(body))
    _write(root, bundle.DEMO_EXPLANATIONS, json.dumps(_attributions(model_sha)))


@functools.cache
def _generated() -> tuple[str, tuple[str, ...], tuple[dict, ...]]:
    """The served demo book: its hash, its feature names and three of its customers."""
    book = demo.demo_customers()
    features = tuple(column for column in book.columns if column != "customerID")
    rows = json.loads(book.loc[:, list(features)].head(3).to_json(orient="records"))
    return demo.records_sha256(book), features, tuple(rows)


def _attributions(model_sha: str, **changes) -> dict:
    """The part of the demo attributions the check reads: of the generated book, by default."""
    records, features, rows = _generated()
    stated = {
        "model_sha256": model_sha,
        "partition": "synthetic",
        "records_sha256": records,
        "features": list(features),
        "x": [dict(row) for row in rows],
    }
    return dict.fromkeys(bundle.DEMO_EXPLANATION_KEYS) | stated | changes


def _ledger(**identity) -> str:
    """A published ledger the strict reader accepts, naming ``identity`` over the defaults."""
    return seal(published_body(identity={**IDENTITY, **identity}))


#: The real description of the interpreter running the check. Every test below sees a
#: synthetic interpreter instead (``_clean_interpreter``), because the one running the
#: tests is a development environment with pip in it, as it must be.
RUNNING_INTERPRETER = bundle.running_interpreter

#: What an image's Python may still hold of pip, and the problem each leaves.
PIP_RESIDUE = {
    "importable": "can still be imported",
    "metadata": "pip 25.0.1 is installed",
    "package": "the pip package is in the image",
    "egg_info": "pip's metadata is in the image",
    "stray_dist_info": "pip's metadata is in the image",
    "pip": "a pip command is on PATH",
    "pip3": "a pip command is on PATH",
    "pip3.12": "a pip command is on PATH",
    "dangling_pip": "a pip command is on PATH",
    "ensurepip_wheel": "ensurepip still bundles a pip wheel",
}


def _interpreter(root: Path, *residue: str) -> bundle.Interpreter:
    """A synthetic interpreter under ``root``: empty, except for the named pip ``residue``."""
    site, other_site, stdlib = root / "site-packages", root / "platlib", root / "lib"
    commands, more_commands = root / "bin", root / "sbin"
    for folder in (site, other_site, commands, more_commands, stdlib / "ensurepip" / "_bundled"):
        folder.mkdir(parents=True, exist_ok=True)
    unknown = set(residue) - set(PIP_RESIDUE)
    assert not unknown, unknown
    if "metadata" in residue:
        _write(
            site,
            "pip-25.0.1.dist-info/METADATA",
            "Metadata-Version: 2.1\nName: pip\nVersion: 25.0.1\n",
        )
    if "package" in residue:
        _write(site, "pip/__init__.py", "")
    if "stray_dist_info" in residue:  # in a site directory, off sys.path: no metadata lookup
        _write(other_site, "pip-25.0.1.dist-info/RECORD", "")
    if "egg_info" in residue:
        _write(site, "pip-25.0.1.egg-info/PKG-INFO", "Name: pip\nVersion: 25.0.1\n")
    for name in ("pip", "pip3", "pip3.12"):
        if name in residue:
            _write(commands, name, "#!/bin/sh\n")
    if "dangling_pip" in residue:
        (more_commands / "pip").symlink_to(more_commands / "pip3-gone")
    if "ensurepip_wheel" in residue:
        _write(stdlib, "ensurepip/_bundled/pip-25.0.1-py3-none-any.whl", b"PK")
    importable = "importable" in residue
    return bundle.Interpreter(
        search_path=(str(site),),
        site_dirs=(str(site), str(other_site)),
        command_dirs=(str(commands), "", str(more_commands)),
        stdlib=str(stdlib),
        version=(3, 12),
        find_spec=lambda name: object() if importable and name == "pip" else None,
    )


@pytest.fixture(autouse=True)
def _clean_interpreter(monkeypatch, tmp_path_factory) -> bundle.Interpreter:
    """The image's Python as the build leaves it: no pip. The check itself still runs."""
    clean = _interpreter(tmp_path_factory.mktemp("python"))
    monkeypatch.setattr(bundle, "running_interpreter", lambda: clean)
    return clean


def _with_interpreter(monkeypatch, interpreter: bundle.Interpreter) -> None:
    monkeypatch.setattr(bundle, "running_interpreter", lambda: interpreter)


@pytest.fixture
def image(tmp_path) -> Path:
    """A complete, consistent synthetic image root. No dataset: a public demo holds none."""
    root = tmp_path / "app"
    model = os.urandom(512)
    model_sha, data_sha = _sha(model), _sha(PINNED_DATASET)
    _write(root, bundle.MODEL, model)
    _write(
        root,
        bundle.META,
        json.dumps(
            {
                "model_sha256": model_sha,
                "data_sha256": data_sha,
                "split_digest": SPLIT_DIGEST,
                "threshold": THRESHOLD,
                "sklearn_version": SKLEARN,
            }
        ),
    )
    _demo_data(root, model_sha, data_sha)
    _write(root, bundle.LEDGER, _ledger(model_sha256=model_sha, dataset_sha256=data_sha))
    _write(root, bundle.CONFIG, _with_dataset_pin((REPO / bundle.CONFIG).read_text(), data_sha))
    _write(
        root,
        bundle.DEPLOY_CONFIG,
        _with_dataset_pin((REPO / bundle.DEPLOY_CONFIG).read_text(), data_sha),
    )
    _write(
        root,
        bundle.LOCK,
        f"scikit-learn=={SKLEARN} ; sys_platform == 'linux' \\\n    --hash=sha256:00\n",
    )
    for report in bundle.REPORTS:
        _write(root, report, "a,b\n1,2\n")
    for module in bundle.MODULES:
        _write(root, module, "")
    _write(root, "frontend/dist/index.html", "<!doctype html>")
    _write(root, "frontend/dist/assets/index-abc123.js", "")
    _write(root, "frontend/public-v2/index.html", "<!doctype html>")
    _write(root, "frontend/public-v2/assets/index-def456.js", 'fetch("/api/v2/session")')
    _write(root, "scripts/verify_deploy_bundle.py", "")
    return root


def _identity(root: Path) -> dict:
    return json.loads((root / bundle.LEDGER).read_text())["identity"]


def _evidence_hash(root: Path) -> str:
    path = root / bundle.EVIDENCE
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else ""


def _problems(root: Path, **kwargs) -> list[str]:
    kwargs.setdefault("allow_example_domain", True)
    kwargs.setdefault("evidence_sha256", _evidence_hash(root))
    return list(bundle.verify(root, in_image=True, **kwargs)[0])


def test_the_image_check_requires_the_hash_of_the_evidence_it_bakes_in(image):
    """The build names the evidence by its sha256 (the image's label), and refuses one it
    is not told, or one that is not the file copied in."""
    assert any("no EVIDENCE_SHA256" in p for p in _problems(image, evidence_sha256=""))
    assert any("no EVIDENCE_SHA256" in p for p in _problems(image, evidence_sha256=None))
    assert any("not the file" in p for p in _problems(image, evidence_sha256="0" * 64))
    assert any("not a sha256" in p for p in _problems(image, evidence_sha256="abc"))
    assert _problems(image) == []
    validated = _evidence_hash(image)
    (image / bundle.EVIDENCE).write_text((image / bundle.EVIDENCE).read_text() + " ")
    assert any("not the file" in p for p in _problems(image, evidence_sha256=validated))


def test_the_dockerfile_validates_the_evidence_before_the_image_exists():
    """The baked evidence passes the verifier with its hash and the publication pipeline's
    own check - reader, joint guard, audit - before the runtime user exists, and the image
    is labelled with that hash."""
    dockerfile = (REPO / "Dockerfile").read_text()
    verify_at = dockerfile.index("RUN python scripts/verify_deploy_bundle.py --in-image")
    check_at = dockerfile.index("&& python -m churnsense.demo.migrate --check")
    user_at = dockerfile.index("useradd --system")
    assert verify_at < check_at < user_at
    assert "ARG EVIDENCE_SHA256=\n" in dockerfile
    assert '--evidence-sha256 "${EVIDENCE_SHA256}"' in dockerfile
    assert 'io.churnsense.evidence.sha256="${EVIDENCE_SHA256}"' in dockerfile
    assert dockerfile.index("COPY artifacts/public_evidence.json") < verify_at


def test_the_image_check_refuses_the_example_domain_unless_waived(image):
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    config = yaml.safe_load(text)
    assert config["api"]["allowed_hosts"] == [
        "churnsense.brimbyway.com",
        "127.0.0.1",
    ]
    _write(
        image, bundle.DEPLOY_CONFIG, text.replace("churnsense.brimbyway.com", "demo.example.com")
    )
    assert any("documentation domain" in p for p in _problems(image, allow_example_domain=False))
    assert _problems(image, allow_example_domain=True) == []


def test_a_complete_bundle_passes(image):
    assert _problems(image) == []


@pytest.mark.parametrize(
    "name",
    [bundle.MODEL, bundle.LEDGER, bundle.DEPLOY_CONFIG, bundle.EVIDENCE, bundle.DEMO_EXPLANATIONS],
)
def test_a_missing_asset_is_named(image, name):
    (image / name).unlink()
    assert f"missing: {name}" in _problems(image)


def test_a_replaced_model_is_refused(image):
    _write(image, bundle.MODEL, os.urandom(512))
    assert any("does not hash to the model_sha256" in p for p in _problems(image))


def test_a_model_the_release_does_not_name_is_refused(image):
    model = os.urandom(256)
    _write(image, bundle.MODEL, model)
    meta = json.loads((image / bundle.META).read_text())
    _write(image, bundle.META, json.dumps({**meta, "model_sha256": _sha(model)}))
    _demo_data(image, _sha(model), meta["data_sha256"])
    assert _problems(image) == ["the model is not the one the published release names"]


def test_a_threshold_the_release_does_not_name_is_refused(image):
    meta = json.loads((image / bundle.META).read_text())
    _write(image, bundle.META, json.dumps({**meta, "threshold": 0.5}))
    assert "the model's threshold is not the published release's" in _problems(image)


@pytest.mark.parametrize("body", [open_body, reserved_body])
def test_an_unpublished_ledger_approves_nothing(image, body):
    _write(image, bundle.LEDGER, seal(body()))
    assert any("not a published release" in p for p in _problems(image))


def _sealed(mutate) -> str:
    """A published ledger changed by ``mutate`` and sealed again, so only the schema can refuse it."""
    body = published_body(identity={**IDENTITY})
    mutate(body)
    return seal(body)


@pytest.mark.parametrize(
    "text",
    [
        "not json",
        "{}",
        "[]",
        _sealed(lambda b: b.pop("policy")),
        _sealed(lambda b: b.update(extra="field")),
        _sealed(lambda b: b.update(state="released")),
        _sealed(lambda b: b.update(format="1")),
        _sealed(lambda b: b["identity"].update(model_sha256="not-a-digest")),
        _sealed(lambda b: b["identity"].pop("dataset_sha256")),
        _sealed(lambda b: b["identity"].update(threshold="0.36")),
        _sealed(lambda b: b.update(evaluated_at="yesterday")),
    ],
)
def test_a_ledger_the_strict_reader_refuses_is_refused(image, text):
    _write(image, bundle.LEDGER, text)
    problems = _problems(image)
    assert any("strict reader" in p or "not a published release" in p for p in problems), problems


def test_a_ledger_whose_digest_does_not_match_is_refused(image):
    text = (image / bundle.LEDGER).read_text()
    body = json.loads(text)
    body["evaluated_at"] = "2026-11-08T00:00:00+00:00"  # changed after sealing
    _write(image, bundle.LEDGER, json.dumps(body, indent=2, sort_keys=True) + "\n")
    assert any("strict reader" in p for p in _problems(image))


def test_the_dataset_pin_must_be_the_releases(image):
    _write(image, bundle.LEDGER, _ledger(model_sha256=_identity(image)["model_sha256"]))
    assert any("not the one the published release names" in p for p in _problems(image))


def test_the_check_takes_no_dataset_file(image, capsys):
    """No dataset is deployed, so there is none to hand the check: the option is gone."""
    with pytest.raises(SystemExit) as refused:
        bundle.main(["--in-image", "--root", str(image), "--dataset", "/srv/x.csv"])
    assert refused.value.code == 2
    capsys.readouterr()


def _meta(image: Path) -> dict:
    return json.loads((image / bundle.META).read_text())


def test_demo_attributions_for_another_model_are_refused(image):
    _write(
        image,
        bundle.DEMO_EXPLANATIONS,
        json.dumps(
            {"model_sha256": "0" * 64, "partition": "synthetic", "records_sha256": "a" * 64}
        ),
    )
    assert any("was not computed for this model" in p for p in _problems(image))


@pytest.mark.parametrize(
    "body",
    [
        {"partition": "validation", "records_sha256": "a" * 64},
        {"partition": "synthetic"},
        {"partition": "synthetic", "records_sha256": "not a hash"},
    ],
)
def test_attributions_that_are_not_of_generated_customers_are_refused(image, body):
    """``make explain``'s cache under the demo file's name is still validation rows."""
    _write(
        image,
        bundle.DEMO_EXPLANATIONS,
        json.dumps({"model_sha256": _meta(image)["model_sha256"]} | body),
    )
    assert _problems(image) == [f"{bundle.DEMO_EXPLANATIONS} is not of generated demo customers"]


def _demo_problems(image: Path, **changes) -> list[str]:
    body = _attributions(_meta(image)["model_sha256"], **changes)
    _write(image, bundle.DEMO_EXPLANATIONS, json.dumps(body))
    return _problems(image)


def _in_month(tenure: int) -> dict:
    """A generated customer with this tenure, as the attributions would hold them."""
    book = demo.demo_customers()
    features = list(_generated()[1])
    held = book.loc[book["tenure"] == tenure, features].head(1)
    assert len(held) == 1
    return json.loads(held.to_json(orient="records"))[0]


def test_attributions_of_another_generated_book_are_refused(image):
    """A well-formed hash is not enough: it must be the hash of the book the service lists."""
    other = demo.records_sha256(demo.demo_customers(seed=demo.SEED + 1))
    assert _demo_problems(image, records_sha256=other) == [
        f"{bundle.DEMO_EXPLANATIONS} does not explain the demo customers the service generates"
    ]


def _one_changed(feature: str, value: object) -> list[dict]:
    rows = [dict(row) for row in _generated()[2]]
    assert rows[1][feature] != value
    rows[1][feature] = value
    return rows


@pytest.mark.parametrize(
    ("feature", "value"),
    [("tenure", 73.0), ("MonthlyCharges", 0.01), ("Contract", "Three year")],
)
def test_a_row_that_is_no_generated_customers_is_refused(image, feature, value):
    """Whatever the file says of itself: validation rows under a correct header are refused."""
    assert _demo_problems(image, x=_one_changed(feature, value)) == [
        f"{bundle.DEMO_EXPLANATIONS} draws a row that is no generated customer's"
    ]


def test_a_row_may_hold_nothing_beside_its_features(image):
    """An extra field is where a record would ride along."""
    rows = [dict(row) | {"note": "kept"} for row in _generated()[2]]
    assert _demo_problems(image, x=rows) == [
        f"{bundle.DEMO_EXPLANATIONS} draws a row that is no generated customer's"
    ]


@pytest.mark.parametrize(
    "changes",
    [
        {"x": []},
        {"x": "rows"},
        {"x": [["0", "Yes"]]},
        {"x": [{}]},
        {"features": []},
        {"features": "tenure"},
        {"features": [["tenure"]]},
        {"features": ["tenure", "tenure"], "x": [{"tenure": 1.0}]},
        {"features": ["not a column"], "x": [{"not a column": 1.0}]},
        # One real value of a generated customer is not that customer's record.
        {"features": ["tenure"], "x": [{"tenure": _generated()[2][0]["tenure"]}]},
        # A customer in their first month: JSON's true must not pass for the number 1.
        {"x": [_in_month(1) | {"tenure": True}]},
        {"x": [dict(_generated()[2][0]) | {"tenure": None}]},
        {"x": [dict(_generated()[2][0]) | {"Partner": ["Yes"]}]},
    ],
)
def test_attributions_whose_rows_cannot_be_read_are_refused(image, changes):
    assert _demo_problems(image, **changes) == [
        f"{bundle.DEMO_EXPLANATIONS} draws a row that is no generated customer's"
    ]


def test_rows_are_matched_whole_never_feature_by_feature(image):
    """Two customers' values mixed into one row are nobody's record."""
    first, second = (dict(row) for row in _generated()[2][:2])
    assert first["MonthlyCharges"] != second["MonthlyCharges"]
    mixed = first | {"MonthlyCharges": second["MonthlyCharges"]}
    assert _demo_problems(image, x=[mixed]) == [
        f"{bundle.DEMO_EXPLANATIONS} draws a row that is no generated customer's"
    ]


@pytest.mark.parametrize("extra", ["meta", "customers", "x_validation"])
def test_attributions_may_hold_nothing_beside_their_named_keys(image, extra):
    """Whatever sits under another key is in the image, checked by nobody."""
    assert _demo_problems(image, **{extra: [{"tenure": 1}]}) == [
        f"{bundle.DEMO_EXPLANATIONS} is not the demo attributions' closed format"
    ]


def test_attributions_must_hold_every_named_key(image):
    body = _attributions(_meta(image)["model_sha256"])
    del body["values"]
    _write(image, bundle.DEMO_EXPLANATIONS, json.dumps(body))
    assert _problems(image) == [
        f"{bundle.DEMO_EXPLANATIONS} is not the demo attributions' closed format"
    ]


def test_a_whole_number_is_the_number_however_json_spells_it(image):
    """36 and 36.0 are one tenure: the builder writes floats, the generator draws integers."""
    row = _in_month(1)
    assert _demo_problems(image, x=[row | {"tenure": 1}]) == []
    assert _demo_problems(image, x=[row | {"tenure": 1.0}]) == []


def test_any_generated_customer_may_be_explained(image):
    """Not just the first rows: the sample is drawn from the whole book."""
    book = demo.demo_customers()
    features = list(_generated()[1])
    rows = json.loads(book.loc[:, features].sample(40, random_state=0).to_json(orient="records"))
    assert _demo_problems(image, x=rows) == []


@pytest.mark.parametrize("bound", ["model_sha256", "data_sha256", "split_digest", "threshold"])
def test_evidence_of_another_model_dataset_split_or_threshold_is_refused(image, bound):
    meta = _meta(image)
    evidence = json.loads((image / bundle.EVIDENCE).read_text())
    evidence["identity"][bound] = 0.123 if bound == "threshold" else "9" * 64
    _write(image, bundle.EVIDENCE, json.dumps(evidence))
    assert _problems(image) == [
        f"{bundle.EVIDENCE} was not computed for this model, its dataset and its split"
    ]
    assert meta[bound] != evidence["identity"][bound]


def test_evidence_of_a_dataset_other_than_the_pinned_one_is_refused(image):
    """Bound to the model's metadata and to the pin: both must name one dataset."""
    meta = _meta(image) | {"data_sha256": "7" * 64}
    _write(image, bundle.META, json.dumps(meta))
    _demo_data(image, meta["model_sha256"], meta["data_sha256"])
    assert f"{bundle.EVIDENCE} is not of the dataset pinned in {bundle.CONFIG}" in _problems(image)


_NOT_CLOSED = f"{bundle.EVIDENCE} is not the published evidence's closed format"
_NOT_BOUND = f"{bundle.EVIDENCE} was not computed for this model, its dataset and its split"


@pytest.mark.parametrize(
    ("change", "problem"),
    [
        (lambda body: body.update(customers=[{"tenure": 1}]), _NOT_CLOSED),
        (lambda body: body.update(note="kept"), _NOT_CLOSED),
        (lambda body: body.pop("sweep_basis"), _NOT_CLOSED),
        # The first format held the validation sweep at every 0.01 and a histogram of
        # validation customers: it must not ride into an image, served or not.
        (lambda body: body.update(format=1, histogram_observed=[]), _NOT_CLOSED),
        (lambda body: body.update(format=1), _NOT_CLOSED),
        (lambda body: body.update(format=True), _NOT_CLOSED),
        (lambda body: body.update(format=2.0), _NOT_CLOSED),
        (lambda body: body.update(identity=None), _NOT_BOUND),
        (lambda body: body.update(identity=[]), _NOT_BOUND),
    ],
)
def test_evidence_outside_the_closed_format_is_refused(image, change, problem):
    body = json.loads((image / bundle.EVIDENCE).read_text())
    change(body)
    _write(image, bundle.EVIDENCE, json.dumps(body))
    assert _problems(image) == [problem]


@pytest.mark.parametrize(
    "smuggled",
    [
        {"observed": {"customerID": "1234-ABCDE"}},
        {"breakdowns": [{"cells": [{"row": "x", "tenure": 3, "MonthlyCharges": 29.85}]}]},
        {"importance": {"ranking": [[{"Churn": 1}]]}},
    ],
)
def test_evidence_that_holds_a_customer_column_is_refused(image, smuggled):
    """A record tucked inside a permitted key is still a record: no column may be a key."""
    meta = _meta(image)
    _demo_data(image, meta["model_sha256"], meta["data_sha256"], **smuggled)
    assert _problems(image) == [
        f"{bundle.EVIDENCE} holds a customer record: it may hold aggregates only"
    ]


def test_the_checks_own_lists_are_the_services():
    """The check re-declares two lists so it need not import the data stack: held equal here."""
    from churnsense import evidence
    from churnsense.data import schema

    assert set(evidence._TOP_LEVEL) == bundle.EVIDENCE_KEYS
    assert evidence.FORMAT == bundle.EVIDENCE_FORMAT
    assert set(schema.RAW_COLUMNS) == bundle.RECORD_COLUMNS
    assert Path(bundle.EVIDENCE).name == evidence.EVIDENCE_FILE
    assert Path(bundle.DEMO_EXPLANATIONS).name == evidence.DEMO_EXPLANATIONS_FILE


def test_a_lock_that_does_not_pin_the_training_sklearn_is_refused(image):
    _write(image, bundle.LOCK, "scikit-learn==1.8.0 \\\n")
    assert any("does not pin scikit-learn" in p for p in _problems(image))


@pytest.mark.parametrize(
    "name",
    [
        ".env",
        "configs/.env.production",
        ".git/HEAD",
        "audit-reports/SECURITY_AUDIT.md",
        "src/churnsense/saas_history/truth/any.csv",
        "src/churnsense/saas_history/raw/accounts.csv",
        "src/churnsense/saas_history/accounts_truth.csv",
        "src/churnsense/saas_history/churn_truth.csv",
        "src/churnsense/saas_history/hidden_states.csv",
        "src/churnsense/saas_history/raw_defects.csv",
        "tests/test_x.py",
        "reports/held_out_release.md",
        "reports/final_evaluation.md",
        "data/interim/x.csv",
        "data/raw/Telco-Customer-Churn.csv",
        "data/raw/.gitkeep",
        "reports/Telco-Customer-Churn.csv",
        "frontend/dist/assets/Telco-Customer-Churn.csv",
        "artifacts/shap_global.json",
        "src/churnsense/shap_global.json",
        "frontend/dist/shap_global.json",
        "src/churnsense.egg-info/PKG-INFO",
        "artifacts/model.pkl",
        "src/churnsense/__pycache__/x.pyc",
        "frontend/node_modules/x/index.js",
        "frontend/src/main.tsx",
        "frontend/public-v2/node_modules/x/index.js",
        "frontend/public-v2/src/main.tsx",
        "frontend/v2-preview/index.html",
        "frontend/v2-preview/assets/index-abc123.js",
        "frontend/build/public-v2/index.html",
        "frontend/index.html",
        "frontend/package.json",
        "frontend/dist/assets/index-abc123.js.map",
        "frontend/public-v2/assets/index-def456.js.map",
        "frontend/public-v2/assets/nested/x.js",
        "frontend/public-v2/robots.txt",
        "frontend/dist/assets/.hidden.js",
        "frontend/public-v2/openapi.v2.json",
        "notebooks/x.ipynb",
        "server.pem",
        "configs/tls.key",
    ],
)
def test_a_file_the_image_must_not_hold_is_named(image, name):
    _write(image, name, "x")
    problems = _problems(image)
    assert len(problems) == 1 and name in problems[0]


@pytest.mark.parametrize(
    "name",
    ["src/churnsense/notes.txt", "frontend/dist/assets/data.js", "reports/extra/book.csv"],
)
def test_the_pinned_dataset_under_any_name_is_refused(image, name):
    """By content, not by name: the file the configuration pins is in no image."""
    _write(image, name, PINNED_DATASET)
    assert f"forbidden in the image: {name} is the pinned dataset" in _problems(image)


def test_an_image_without_the_built_front_end_is_refused(image):
    shutil.rmtree(image / "frontend")
    assert any("built front end" in p for p in _problems(image))


# --- the two front-end builds in the image -------------------------------------------------


@pytest.mark.parametrize("bundle", bundle.FRONTEND_BUNDLES)
@pytest.mark.parametrize("part", ["", "index.html", "assets"])
def test_each_build_is_required_whole(image, bundle, part):
    target = image / "frontend" / bundle / part
    if target.is_dir():
        shutil.rmtree(target)
    else:
        target.unlink()
    assert _problems(image) == [
        f"missing: the built front end frontend/{bundle} (its index.html and assets)"
    ]


def test_a_build_without_a_script_is_refused(image):
    (image / "frontend/public-v2/assets/index-def456.js").unlink()
    _write(image, "frontend/public-v2/assets/index-def456.css", "")
    assert "missing: the built front end frontend/public-v2 (its index.html and assets)" in (
        _problems(image)
    )


def test_a_linked_shell_is_refused(image):
    shell = image / "frontend/public-v2/index.html"
    shell.unlink()
    shell.symlink_to(image / "frontend/dist/index.html")
    assert "missing: the built front end frontend/public-v2 (its index.html and assets)" in (
        _problems(image)
    )


def test_a_default_build_with_v2_code_is_refused(image):
    _write(image, "frontend/dist/assets/chunk-1.js", 'fetch("/api/v2/workflow/status")')
    assert _problems(image) == ["frontend/dist makes V2 requests: it is not the default build"]


def test_the_public_build_in_the_default_place_is_refused(image):
    """The two builds swapped: the default folder makes the session request, the public none."""
    dist, public = image / "frontend/dist", image / "frontend/public-v2"
    dist.rename(image / "frontend/swap")
    public.rename(dist)
    (image / "frontend/swap").rename(public)
    assert sorted(_problems(image)) == [
        "frontend/dist makes V2 requests: it is not the default build",
        "frontend/public-v2 is not the public V2 build: it has no session",
    ]


@pytest.mark.parametrize("marker", bundle.LOCAL_PREVIEW_MARKERS)
def test_the_local_preview_build_in_the_public_place_is_refused(image, marker):
    _write(image, "frontend/public-v2/assets/About-1.js", f"const about = {marker!r};")
    assert _problems(image) == [
        "frontend/public-v2 holds the local V2 Preview's words: it is not the public V2 build"
    ]


def test_every_file_a_build_holds_passes_as_a_served_file(image):
    for name in ("favicon.svg", "assets/geist-1.woff2", "assets/geist-1.woff", "assets/a-1.css"):
        for folder in bundle.FRONTEND_BUNDLES:
            _write(image, f"frontend/{folder}/{name}", "x")
    _write(image, "frontend/public-v2/assets/logo-1.png", "x")
    _write(image, "frontend/dist/assets/icon-1.svg", "x")
    assert _problems(image) == []


def test_the_build_rules_are_the_services():
    from churnsense.api import spa

    assert bundle.BUNDLE_ASSET.pattern == spa._ASSET_NAME.pattern
    assert set(spa.MEDIA_TYPES) == bundle.BUNDLE_ASSET_SUFFIXES
    assert spa.FRONTEND_DIST.relative_to(REPO).as_posix() == f"frontend/{bundle.DEFAULT_BUNDLE}"
    assert spa.PUBLIC_V2_DIST.relative_to(REPO).as_posix() == f"frontend/{bundle.PUBLIC_V2_BUNDLE}"


def test_the_profile_markers_are_the_build_tests():
    from tests import test_public_v2_frontend_build as builds

    assert set(bundle.V2_REQUESTS) <= {f"{m}" for m in (*builds.V2_REQUESTS, *builds.PUBLIC_ONLY)}
    assert all(marker.startswith("/v2/") for marker in bundle.V2_REQUESTS)
    assert set(bundle.PUBLIC_V2_MARKERS) <= set(builds.PUBLIC_ONLY)
    assert set(bundle.LOCAL_PREVIEW_MARKERS) <= set(builds.LOCAL_ONLY)


def test_a_deploy_config_that_drifts_from_the_development_one_is_refused(image):
    text = (
        (image / bundle.DEPLOY_CONFIG)
        .read_text()
        .replace("gross_margin: 0.65", "gross_margin: 0.9")
    )
    _write(image, bundle.DEPLOY_CONFIG, text)
    assert any("differs from" in p for p in _problems(image))


@pytest.mark.parametrize(
    ("old", "new", "expected"),
    [
        (
            "allowed_hosts: [churnsense.brimbyway.com, 127.0.0.1]",
            'allowed_hosts: ["*"]',
            "allows every host",
        ),
        (
            "allowed_hosts: [churnsense.brimbyway.com, 127.0.0.1]",
            "allowed_hosts: [127.0.0.1]",
            "no public host",
        ),
        ("trusted_proxies: [172.30.10.2]", "trusted_proxies: []", "trusts no proxy"),
        (
            "trusted_proxies: [172.30.10.2]",
            "trusted_proxies: [0.0.0.0/0]",
            "api section is invalid",
        ),
    ],
)
def test_an_unsafe_deploy_api_section_is_refused(image, old, new, expected):
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    assert old in text
    _write(image, bundle.DEPLOY_CONFIG, text.replace(old, new))
    assert any(expected in p for p in _problems(image))


def test_the_command_fails_loudly_and_prints_no_contents(image, capsys):
    _write(image, bundle.MODEL, b"secret-looking bytes " + os.urandom(64))
    assert bundle.main(["--in-image", "--allow-example-domain", "--root", str(image)]) == 1
    out = capsys.readouterr()
    assert "PROBLEM" in out.err and "NOT ready" in out.err
    assert "secret-looking" not in out.out + out.err
    meta_sha = json.loads((image / bundle.META).read_text())["model_sha256"]
    assert meta_sha not in out.out + out.err, "no recorded hash is printed"
    assert out.out == "", "a failing run prints nothing to stdout"


def test_the_command_passes_a_complete_bundle(image, capsys):
    assert (
        bundle.main(
            [
                "--in-image",
                "--allow-example-domain",
                "--root",
                str(image),
                "--evidence-sha256",
                _evidence_hash(image),
            ]
        )
        == 0
    )
    out = capsys.readouterr()
    assert out.out == "deployment bundle ready\n" == bundle.PASSED + "\n"
    assert out.err == ""


# --- no package installer in the image's Python ---------------------------------------------


@pytest.mark.parametrize("residue", sorted(PIP_RESIDUE))
def test_the_image_check_refuses_any_pip_residue(image, tmp_path, monkeypatch, residue):
    """Each thing pip can leave behind - importable, metadata, files, a command (even a
    dangling link), ensurepip's wheel - fails the image on its own."""
    _with_interpreter(monkeypatch, _interpreter(tmp_path / "python", residue))
    problems = _problems(image)
    assert problems and all("pip" in problem for problem in problems), problems
    assert any(PIP_RESIDUE[residue] in problem for problem in problems), problems


def test_the_image_check_passes_an_interpreter_without_pip(image, tmp_path, monkeypatch):
    _with_interpreter(monkeypatch, _interpreter(tmp_path / "python"))
    problems, notes = bundle.verify(
        image, in_image=True, allow_example_domain=True, evidence_sha256=_evidence_hash(image)
    )
    assert list(problems) == []
    assert "no package installer in the image" in notes


def test_the_image_check_names_every_residue_at_once(image, tmp_path, monkeypatch):
    _with_interpreter(monkeypatch, _interpreter(tmp_path / "python", *PIP_RESIDUE))
    problems = _problems(image)
    for expected in PIP_RESIDUE.values():
        assert any(expected in problem for problem in problems), expected


def test_the_command_refuses_an_image_with_pip(image, tmp_path, monkeypatch, capsys):
    _with_interpreter(monkeypatch, _interpreter(tmp_path / "python", "importable", "metadata"))
    argv = ["--in-image", "--allow-example-domain", "--root", str(image)]
    argv += ["--evidence-sha256", _evidence_hash(image)]
    assert bundle.main(argv) == 1
    out = capsys.readouterr()
    assert out.out == ""
    assert "PROBLEM: pip can still be imported in the image" in out.err
    assert "NOT ready" in out.err


def test_the_checkout_run_does_not_judge_the_interpreter(image, tmp_path, monkeypatch):
    """Before the build, the check runs in a development environment, which has pip."""
    _with_interpreter(monkeypatch, _interpreter(tmp_path / "python", *PIP_RESIDUE))
    problems, _notes = bundle.verify(_repo_bundle(tmp_path, image), in_image=False)
    assert not [p for p in problems if "pip" in p], problems


def test_the_running_interpreter_is_the_one_the_check_reads():
    """The real description mirrors this process; and in it - a development environment
    that has pip - the check finds pip (the check's positive control)."""
    real = RUNNING_INTERPRETER()
    paths = sysconfig.get_paths()
    assert real.search_path == tuple(sys.path)
    assert real.site_dirs == (paths["purelib"], paths["platlib"])
    assert real.command_dirs == tuple(os.environ.get("PATH", "").split(os.pathsep))
    assert real.stdlib == paths["stdlib"]
    assert real.version == sys.version_info[:2]
    assert real.find_spec is importlib.util.find_spec
    problems, notes = bundle.Problems(), []
    bundle.check_no_installer(real, problems, notes)
    has_pip = importlib.util.find_spec("pip") is not None
    assert ("pip can still be imported in the image" in problems) == has_pip
    assert ("no package installer in the image" in notes) == (not problems), (problems, notes)


def _instructions(dockerfile: str) -> list[str]:
    """The Dockerfile's instructions, each on one line, comments dropped."""
    lines = [line for line in dockerfile.splitlines() if not line.lstrip().startswith("#")]
    return [" ".join(i.split()) for i in "\n".join(lines).replace("\\\n", " ").splitlines() if i]


def test_the_runtime_layer_installs_checks_and_removes_pip_in_one_run():
    """pip installs the hash-locked lock and checks it, then leaves in the same RUN - a later
    layer could only hide its files, never take them out of the one that has them."""
    runs = [i for i in _instructions((REPO / "Dockerfile").read_text()) if i.startswith("RUN ")]
    installs = [i for i, run in enumerate(runs) if "pip install" in run]
    assert len(installs) == 1, installs
    run = runs[installs[0]]
    steps = [
        # The RUN opens with the zlib1g pin; the test below holds that part, and that it
        # comes before this install.
        "&& pip install --require-hashes -r requirements.txt",
        "&& pip check",
        "&& python -m pip uninstall -y pip",
        "&& rm -f /usr/local/bin/pip /usr/local/bin/pip3 /usr/local/bin/pip3.12",
        "&& rm -f /usr/local/lib/python3.12/ensurepip/_bundled/pip-*.whl",
    ]
    at = [run.find(step) for step in steps]
    assert -1 not in at, dict(zip(steps, at, strict=True))
    assert at == sorted(at), "install, check, then remove - in this order"
    assert "requirements-dev" not in run
    others = runs[: installs[0]] + runs[installs[0] + 1 :]
    assert not [r for r in others if "pip uninstall" in r], "the removal is not its own layer"
    later = runs[installs[0] + 1 :]
    assert not [r for r in later if re.search(r"(^|[\s&;|])(pip3?|python -m pip)\s", r[4:])]


#: The one Debian package taken above the base image, and the exact version it goes to.
ZLIB1G = "1:1.3.dfsg+really1.3.1-1+deb13u1"


def test_the_runtime_layer_pins_zlib1g_and_upgrades_nothing_else():
    """zlib1g goes to exactly one version, checked by dpkg, in the RUN that installs the lock
    and before it; apt may upgrade nothing else and remove nothing, and its lists and cache
    leave in the same layer."""
    instructions = _instructions((REPO / "Dockerfile").read_text())
    runs = [i for i in instructions if i.startswith("RUN ")]
    with_apt = [i for i, run in enumerate(runs) if "apt-get" in run]
    installs = [i for i, run in enumerate(runs) if "pip install" in run]
    assert with_apt == installs and len(installs) == 1, (with_apt, installs)
    run = runs[installs[0]]
    steps = [
        "RUN apt-get update",
        "&& DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends"
        f" --only-upgrade --no-remove zlib1g={ZLIB1G}",
        "&& dpkg-query -W zlib1g",
        "&& test \"$(dpkg-query -W -f='${Version}' zlib1g)\" = " + f'"{ZLIB1G}"',
        "&& apt-get clean",
        "&& rm -rf /var/lib/apt/lists/*",
        "&& pip install --require-hashes -r requirements.txt",
        "&& pip check",
    ]
    at = [run.find(step) for step in steps]
    assert -1 not in at, dict(zip(steps, at, strict=True))
    assert at == sorted(at), "update, pin, check the version, clean - then the lock"
    assert run.startswith(steps[0] + " &&")
    # One exact version of one package: no wildcard, no "latest", nothing else named.
    install = run[at[1] : at[2]].split("apt-get install", 1)[1]
    assert re.findall(r"(\S+)=(\S+)", install) == [("zlib1g", ZLIB1G)], install
    assert not re.search(r"[*?]|latest", install.split("zlib1g=", 1)[1])
    # apt-get only updates its lists, installs that one version and cleans: never
    # upgrade, dist-upgrade or full-upgrade, and no other front end to apt.
    whole = " ".join(instructions)
    commands = re.findall(r"\bapt-get\s+(?:-\S+\s+)*([a-z][\w-]*)", whole)
    assert commands == ["update", "install", "clean"], commands
    assert not re.search(r"\baptitude\b|(^|[\s&;|])apt\s", whole)


def _repo_bundle(tmp_path: Path, image: Path) -> Path:
    """The synthetic bundle laid out as a checkout: the committed deployment files beside it."""
    root = tmp_path / "checkout"
    shutil.copytree(image, root)
    for name in ("Dockerfile", ".dockerignore", "deploy/compose.yaml", "deploy/Caddyfile"):
        _write(root, name, (REPO / name).read_text())
    return root


@pytest.mark.parametrize("mode", ["image", "checkout"])
def test_a_passing_run_prints_one_fixed_line_and_nothing_it_found(image, tmp_path, capsys, mode):
    """What the checks found - hash prefixes, hosts, proxy addresses - never reaches the output."""
    if mode == "image":
        root, argv = image, ["--in-image", "--evidence-sha256", _evidence_hash(image)]
    else:
        root, argv = _repo_bundle(tmp_path, image), []
    argv += ["--allow-example-domain", "--root", str(root)]
    problems, notes = bundle.verify(
        root,
        in_image=mode == "image",
        allow_example_domain=True,
        evidence_sha256=_evidence_hash(root) if mode == "image" else None,
    )
    assert list(problems) == []
    assert len(notes) >= 5, "the checks still record what they found, for a caller"
    assert bundle.main(argv) == 0
    out = capsys.readouterr()
    assert out.out == bundle.PASSED + "\n" and out.err == ""
    deploy = yaml.safe_load((root / bundle.DEPLOY_CONFIG).read_text())
    meta = json.loads((root / bundle.META).read_text())
    found = [
        *notes,
        meta["model_sha256"][:12],
        _sha(PINNED_DATASET)[:12],
        *deploy["api"]["allowed_hosts"],
        *deploy["api"]["trusted_proxies"],
        "172.30.10.3",
    ]
    for item in found:
        assert str(item) not in out.out, item


def test_the_output_is_fixed_text_never_a_note():
    """No print in the command takes its text from the notes."""
    tree = ast.parse((REPO / "scripts" / "verify_deploy_bundle.py").read_text())
    main = next(
        node for node in ast.walk(tree) if isinstance(node, ast.FunctionDef) and node.name == "main"
    )
    prints = [
        node
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "print"
    ]
    assert prints and all(call in list(ast.walk(main)) for call in prints)
    for call in prints:
        names = {node.id for node in ast.walk(call) if isinstance(node, ast.Name)}
        assert not names & {"note", "notes"}, ast.unparse(call)
    assert bundle.PASSED == "deployment bundle ready"


def test_the_check_never_loads_a_model_or_the_data_stack(image, _clean_interpreter):
    """Run it in a fresh process, as the build does: the release reader brings pandas and
    numpy, but the model stack - joblib (unpickling) and scikit-learn - must stay unimported.
    This process has pip, so the check is shown the synthetic image Python without it."""
    clean = _clean_interpreter
    probe = (
        "import importlib.util, sys\n"
        "spec = importlib.util.spec_from_file_location(\n"
        f"    'verify_deploy_bundle', {str(REPO / 'scripts' / 'verify_deploy_bundle.py')!r})\n"
        "check = importlib.util.module_from_spec(spec)\n"
        "sys.modules[spec.name] = check\n"
        "spec.loader.exec_module(check)\n"
        "clean = check.Interpreter(\n"
        f"    search_path={clean.search_path!r}, site_dirs={clean.site_dirs!r},\n"
        f"    command_dirs={clean.command_dirs!r}, stdlib={clean.stdlib!r},\n"
        f"    version={clean.version!r}, find_spec=lambda name: None)\n"
        "check.running_interpreter = lambda: clean\n"
        f"code = check.main(['--in-image', '--allow-example-domain', '--root', {str(image)!r},"
        f" '--evidence-sha256', {_evidence_hash(image)!r}])\n"
        "assert code == 0, code\n"
        "loaded = {'joblib', 'sklearn'} & set(sys.modules)\n"
        "assert not loaded, loaded\n"
    )
    env = {**os.environ, "PYTHONPATH": str(REPO / "src")}
    result = subprocess.run([sys.executable, "-c", probe], capture_output=True, text=True, env=env)
    assert result.returncode == 0, result.stderr


def test_the_script_run_as_the_build_runs_it_judges_its_own_interpreter(image):
    """``python scripts/verify_deploy_bundle.py --in-image ...`` in a fresh process, as the
    Dockerfile runs it: the ``__main__`` entry point, with nothing patched. The answer depends
    on that interpreter alone, and the image itself is complete, so pip is the only problem
    there can be: refused when pip is there, passed when it is not.

    What that interpreter holds is read first, unpatched, in a process started the same way:
    the same executable and environment, and the script's own directory first on
    ``sys.path``, which is what ``python <script>`` puts there. Not this process: started as
    the ``pytest`` command, its ``sys.path`` begins with that command's directory instead
    (in a virtual environment, the one that holds ``pip``), which the build never has."""
    script = REPO / "scripts" / "verify_deploy_bundle.py"
    env = {**os.environ, "PYTHONPATH": str(REPO / "src")}
    probe = (
        "import json, sys\n"
        f"sys.path[0] = {str(script.parent)!r}\n"
        "import verify_deploy_bundle as bundle\n"
        "problems = bundle.Problems()\n"
        "bundle.check_no_installer(bundle.running_interpreter(), problems, [])\n"
        "print(json.dumps({'first': sys.path[0], 'problems': list(problems)}))\n"
    )
    read = subprocess.run(
        [sys.executable, "-c", probe], capture_output=True, text=True, env=env, check=True
    )
    probed = json.loads(read.stdout)
    assert probed["first"] == str(script.parent), probed["first"]
    expected = probed["problems"]
    argv = ["--in-image", "--allow-example-domain", "--root", str(image)]
    argv += ["--evidence-sha256", _evidence_hash(image)]
    result = subprocess.run(
        [sys.executable, str(script), *argv], capture_output=True, text=True, env=env
    )
    if expected:
        assert result.returncode == 1, (result.returncode, result.stderr)
        assert result.stdout == ""
        lines = result.stderr.splitlines()
        assert lines[-1] == f"deployment bundle NOT ready: {len(expected)} problem(s)", lines
        assert sorted(lines[:-1]) == sorted(f"PROBLEM: {problem}" for problem in expected), lines
    else:
        assert result.returncode == 0, result.stderr
        assert result.stdout == bundle.PASSED + "\n"
        assert result.stderr == ""


# --- the committed deployment files ---------------------------------------------------------


def test_the_deploy_config_differs_from_the_development_one_in_its_stated_keys_only():
    config = yaml.safe_load((REPO / bundle.CONFIG).read_text())
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    assert bundle._without_deploy_keys(config) == bundle._without_deploy_keys(deploy)
    assert config["api"].get("trusted_proxies") is None, "the local default trusts no proxy"
    assert config["deployment"] == {"mode": "local", "customer_records": "dataset"}
    assert deploy["deployment"] == bundle.PUBLIC_V2_DEPLOYMENT


def test_the_deploy_config_loads_and_answers_only_its_host_and_proxy():
    cfg = load_config(REPO / bundle.DEPLOY_CONFIG)
    assert cfg.api.allowed_hosts == ("churnsense.brimbyway.com", "127.0.0.1")
    assert cfg.api.trusted_proxies == ("172.30.10.2/32",)
    assert "localhost" not in cfg.api.allowed_hosts


def test_the_deploy_config_is_a_public_demo_of_synthetic_records():
    cfg = load_config(REPO / bundle.DEPLOY_CONFIG)
    assert cfg.deployment.public and cfg.deployment.synthetic


#: The deployment section configs/deploy.yaml states, whole: the public V2 demo.
DEPLOYED_SECTION = (
    "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: public_synthetic\n"
)


@pytest.mark.parametrize(
    "section",
    [
        None,
        "deployment:\n  mode: local\n  customer_records: synthetic\n",
        "deployment:\n  mode: local\n  customer_records: dataset\n",
        "deployment:\n  mode: public_demo\n  customer_records: dataset\n",
        "deployment:\n  mode: public_demo\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  extra: 1\n",
        # The V2 setting: its two values as text, and nothing else.
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: off\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: false\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: on\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: local\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: ''\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: null\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: Public_Synthetic\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: [public_synthetic]\n",
        "deployment:\n  mode: local\n  customer_records: synthetic\n  v2: public_synthetic\n",
        "deployment:\n  mode: public_demo\n  customer_records: dataset\n  v2: public_synthetic\n",
        "deployment:\n  mode: public_demo\n  v2: public_synthetic\n",
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n"
        "  v2: public_synthetic\n  extra: 1\n",
        "deployment:\n  v2: public_synthetic\n",
        "deployment: public_demo\n",
    ],
)
def test_a_deploy_config_that_could_list_dataset_customers_is_refused(image, section):
    """Whatever is not exactly a public demo of synthetic records does not pass."""
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    stated = DEPLOYED_SECTION
    assert text.count(stated) == 1
    _write(image, bundle.DEPLOY_CONFIG, text.replace(stated, section or ""))
    assert any("must set deployment to mode public_demo" in p for p in _problems(image))


@pytest.mark.parametrize(
    "section",
    [
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n",
        'deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: "off"\n',
        "deployment:\n  mode: public_demo\n  customer_records: synthetic\n  v2: public_synthetic\n",
    ],
)
def test_the_two_supported_profiles_pass_the_image_check(image, section):
    """The public demo with V2 absent or off, and the public V2 demo: with both builds."""
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    stated = DEPLOYED_SECTION
    _write(image, bundle.DEPLOY_CONFIG, text.replace(stated, section))
    assert _problems(image) == []
    assert load_config(image / bundle.DEPLOY_CONFIG) is not None


@pytest.mark.parametrize(
    "remove",
    ["frontend/public-v2/index.html", "frontend/public-v2/assets/index-def456.js"],
)
def test_the_public_v2_profile_needs_the_public_build(image, remove):
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    stated = DEPLOYED_SECTION
    assert text.count(stated) == 1  # the committed section opens the gate as it is
    (image / remove).unlink()
    assert any("frontend/public-v2" in p for p in _problems(image))


def test_the_committed_deploy_config_opens_the_public_v2_gate_and_nothing_else():
    from churnsense.workspace import public_gate

    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    assert deploy["deployment"] == bundle.PUBLIC_V2_DEPLOYMENT
    cfg = load_config(REPO / bundle.DEPLOY_CONFIG)
    assert cfg.deployment.v2 == "public_synthetic"
    assert cfg.deployment.public and cfg.deployment.synthetic
    assert public_gate.enabled(cfg)
    # The same section with v2 off is still a supported bundle: what a rollback serves.
    assert {**bundle.PUBLIC_V2_DEPLOYMENT, "v2": "off"} in bundle.SUPPORTED_DEPLOYMENTS


def test_the_policy_is_not_read_from_the_proxies_or_the_hosts(image):
    """A bundle that trusts a proxy and names a public host is still refused without the policy."""
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    stated = DEPLOYED_SECTION
    _write(image, bundle.DEPLOY_CONFIG, text.replace(stated, ""))
    deploy = yaml.safe_load((image / bundle.DEPLOY_CONFIG).read_text())
    assert deploy["api"]["trusted_proxies"] and deploy["api"]["allowed_hosts"]
    assert any("public_demo" in p for p in _problems(image))


def test_the_committed_wiring_and_dockerignore_agree(capsys):
    problems: bundle.Problems = bundle.Problems()
    notes: list[str] = []
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    bundle.check_wiring(REPO, deploy, problems, notes)
    bundle.check_dockerignore(REPO, problems)
    assert list(problems) == []


def test_the_committed_domain_is_real_and_the_example_one_is_refused():
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    problems = bundle.Problems()
    bundle.check_domain(deploy, problems)
    assert list(problems) == []
    example = {
        **deploy,
        "api": {**deploy["api"], "allowed_hosts": ["demo.example.com", "127.0.0.1"]},
    }
    problems = bundle.Problems()
    bundle.check_domain(example, problems)
    assert list(problems) == [
        "demo.example.com is a documentation domain: set the real one in "
        "configs/deploy.yaml and deploy/Caddyfile"
    ]


@pytest.mark.parametrize(
    "host", ["example.com", "x.example.org", "demo.test", "a.invalid", "b.example"]
)
def test_documentation_domains_are_recognised(host):
    assert bundle.EXAMPLE_HOST.search(host)


@pytest.mark.parametrize(
    "host", ["churn.heyder.dev", "examples.com", "my-example.com", "testing.io"]
)
def test_real_domains_are_not_mistaken_for_examples(host):
    assert not bundle.EXAMPLE_HOST.search(host)


def test_a_published_app_port_or_a_mismatched_proxy_is_refused(tmp_path):
    for name in ("deploy/compose.yaml", "deploy/Caddyfile"):
        _write(tmp_path, name, (REPO / name).read_text())
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    compose = yaml.safe_load((tmp_path / "deploy/compose.yaml").read_text())
    compose["services"]["app"]["ports"] = ["8000:8000"]
    compose["services"]["caddy"]["networks"]["proxy"]["ipv4_address"] = "172.30.10.4"
    _write(tmp_path, "deploy/compose.yaml", yaml.safe_dump(compose))
    problems = bundle.Problems()
    bundle.check_wiring(tmp_path, deploy, problems, [])
    assert any("publishes the app's port" in p for p in problems)
    assert any("not the trusted proxy" in p for p in problems)


def test_a_caddy_site_other_than_the_allowed_host_is_refused(tmp_path):
    for name in ("deploy/compose.yaml", "deploy/Caddyfile"):
        _write(tmp_path, name, (REPO / name).read_text())
    original = (tmp_path / "deploy/Caddyfile").read_text()
    assert "churnsense.brimbyway.com {" in original
    caddyfile = original.replace("churnsense.brimbyway.com {", "other.example.com {")
    _write(tmp_path, "deploy/Caddyfile", caddyfile)
    problems = bundle.Problems()
    bundle.check_wiring(
        tmp_path, yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text()), problems, []
    )
    assert any("deploy/Caddyfile serves" in p for p in problems)


def test_the_caddyfile_site_addresses_are_read_past_the_global_block():
    text = "{\n\tservers {\n\t\ttimeouts {\n\t\t\tidle 2m\n\t\t}\n\t}\n}\n\na.dev, b.dev {\n\tfoo {\n\t}\n}\n"
    assert bundle.caddy_sites(text) == ["a.dev", "b.dev"]


def test_a_dockerignore_that_lets_more_in_is_refused(tmp_path):
    text = (REPO / ".dockerignore").read_text() + "\n!audit-reports/\n"
    _write(tmp_path, ".dockerignore", text)
    problems = bundle.Problems()
    bundle.check_dockerignore(tmp_path, problems)
    assert len(problems) == 1 and "audit-reports/" in problems[0]


def test_the_image_runs_one_worker_without_uvicorns_proxy_handling():
    dockerfile = (REPO / "Dockerfile").read_text()
    cmd = dockerfile[dockerfile.index("\nCMD ") :]
    assert '"--no-proxy-headers"' in cmd
    assert '"--workers", "1"' in cmd
    assert '"--no-access-log"' in cmd, "the access log would record every visitor's address"
    assert "ARG ALLOW_EXAMPLE_DOMAIN=\n" in dockerfile, "the waiver is off unless a build asks"
    assert "--reload" not in dockerfile
    assert "--forwarded-allow-ips" not in dockerfile
    assert "\nUSER churnsense\n" in dockerfile
    assert "/ready" in dockerfile[dockerfile.index("HEALTHCHECK") :]
    assert "requirements-dev" not in dockerfile
    assert "pip install --require-hashes -r requirements.txt" in dockerfile
    assert "verify_deploy_bundle.py --in-image" in dockerfile


def test_the_image_copies_exactly_what_dockerignore_lets_in():
    """Every COPY source from the build context is re-included, and nothing re-included is unused."""
    dockerfile = (REPO / "Dockerfile").read_text().replace("\\\n", " ")
    sources: set[str] = set()
    for line in dockerfile.splitlines():
        words = line.split()
        if words[:1] == ["COPY"] and not any(w.startswith("--from") for w in words):
            sources.update(words[1:-1])
    covered = {
        s
        for s in sources
        if any(s == i or s.startswith(i) for i in bundle.DOCKER_CONTEXT if i.endswith("/"))
        or s in bundle.DOCKER_CONTEXT
    }
    assert covered == sources
    used = {i for i in bundle.DOCKER_CONTEXT if any(s == i or s.startswith(i) for s in sources)}
    assert used == set(bundle.DOCKER_CONTEXT)


def test_compose_keeps_the_app_private_and_bounded():
    compose = yaml.safe_load((REPO / "deploy/compose.yaml").read_text())
    app, caddy = compose["services"]["app"], compose["services"]["caddy"]
    assert "ports" not in app
    assert set(app["networks"]) == {"proxy"}
    assert compose["networks"]["proxy"]["internal"] is True
    assert app["environment"]["CHURNSENSE_CONFIG"] == "configs/deploy.yaml"
    assert app["read_only"] is True and app["cap_drop"] == ["ALL"]
    assert "/ready" in " ".join(app["healthcheck"]["test"])
    assert caddy["depends_on"]["app"]["condition"] == "service_healthy"
    assert sorted(caddy["ports"]) == ["443:443", "443:443/udp", "80:80"]
    for service in (app, caddy):
        assert service["logging"]["options"]["max-size"]
        assert service["deploy"]["resources"]["limits"]["memory"]
    assert set(compose["volumes"]) == {"caddy_data", "caddy_config"}, "no application data volume"


def _wiring(
    tmp_path, *, deploy_edit=None, compose_edit=None, caddy_extra="", caddy_edit=None
) -> list[str]:
    for name in ("deploy/compose.yaml", "deploy/Caddyfile"):
        _write(tmp_path, name, (REPO / name).read_text())
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    if deploy_edit:
        deploy_edit(deploy)
    if compose_edit:
        compose = yaml.safe_load((tmp_path / "deploy/compose.yaml").read_text())
        compose_edit(compose)
        _write(tmp_path, "deploy/compose.yaml", yaml.safe_dump(compose))
    if caddy_edit:
        _write(
            tmp_path, "deploy/Caddyfile", caddy_edit((tmp_path / "deploy/Caddyfile").read_text())
        )
    if caddy_extra:
        text = (tmp_path / "deploy/Caddyfile").read_text()
        _write(
            tmp_path,
            "deploy/Caddyfile",
            text.replace("\tservers {", f"\tservers {{\n\t\t{caddy_extra}", 1),
        )
    problems = bundle.Problems()
    bundle.check_wiring(tmp_path, deploy, problems, [])
    return list(problems)


def test_the_network_gateway_cannot_be_a_trusted_proxy(tmp_path):
    def add_gateway(deploy):
        deploy["api"]["trusted_proxies"] = ["172.30.10.2", "172.30.10.1"]

    assert any("gateway" in p for p in _wiring(tmp_path, deploy_edit=add_gateway))


def test_an_ipv6_trusted_proxy_is_refused_on_the_ipv4_proxy_network(tmp_path):
    def add_v6(deploy):
        deploy["api"]["trusted_proxies"] = ["172.30.10.2", "fd00:30::2"]

    assert any(
        "outside the internal proxy network" in p for p in _wiring(tmp_path, deploy_edit=add_v6)
    )


def test_caddy_must_not_trust_forwarded_headers_from_clients(tmp_path):
    problems = _wiring(tmp_path, caddy_extra="trusted_proxies static private_ranges")
    assert any("trusted_proxies" in p for p in problems)


def test_only_the_app_and_caddy_may_join_the_proxy_network(tmp_path):
    def add_service(compose):
        compose["services"]["other"] = {"image": "x", "networks": {"proxy": {}}}

    assert any("only the app and Caddy" in p for p in _wiring(tmp_path, compose_edit=add_service))


def test_the_committed_wiring_passes_the_stricter_checks(tmp_path):
    assert _wiring(tmp_path) == []


# --- P1-1: every external image pinned by version and digest -------------------------------

PINNED = "@sha256:" + "a" * 64


def _image_problems(tmp_path, dockerfile: str, caddy_image: str) -> list[str]:
    _write(tmp_path, "Dockerfile", dockerfile)
    compose = yaml.safe_load((REPO / "deploy/compose.yaml").read_text())
    compose["services"]["caddy"]["image"] = caddy_image
    _write(tmp_path, "deploy/compose.yaml", yaml.safe_dump(compose))
    problems = bundle.Problems()
    bundle.check_images(tmp_path, problems, [])
    return list(problems)


def test_the_committed_images_are_all_pinned_by_digest():
    problems, notes = bundle.Problems(), []
    bundle.check_images(REPO, problems, notes)
    assert list(problems) == []
    dockerfile = (REPO / "Dockerfile").read_text()
    assert bundle._from_images(dockerfile) == [
        "node:22.23.4-slim@sha256:5ec23b7c622b00547753bc6ffd78085dd868a68aeb41c8e0a1418f033e13d96d",
        "python:3.12.16-slim@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b",
    ]
    compose = yaml.safe_load((REPO / "deploy/compose.yaml").read_text())
    assert compose["services"]["caddy"]["image"] == (
        "caddy:2.11.9@sha256:0c2243efcf437ab7f7a978f1027fcf0d4f9be8a75df27b1b3fbc5dbe0ffa8cf0"
    )


@pytest.mark.parametrize(
    "base",
    [
        "python:3.12.13-slim",
        "python@sha256:" + "a" * 64,
        "python:3.12.13-slim@sha256:" + "a" * 63,
        "python:3.12.13-slim@sha256:" + "A" * 64,
        "python:3.12.13-slim@sha512:" + "a" * 64,
        "python:latest",
    ],
)
def test_a_base_image_without_a_valid_digest_is_refused(tmp_path, base):
    dockerfile = (
        f"FROM node:22{PINNED} AS frontend\nFROM {base} AS runtime\nCOPY --from=frontend /a /b\n"
    )
    problems = _image_problems(tmp_path, dockerfile, f"caddy:2.11.9{PINNED}")
    assert len(problems) == 1 and base in problems[0]


@pytest.mark.parametrize("caddy", ["caddy:2", "caddy", "caddy:latest", "caddy@sha256:" + "a" * 64])
def test_a_floating_caddy_is_refused(tmp_path, caddy):
    dockerfile = f"FROM python:3.12.13-slim{PINNED}\n"
    problems = _image_problems(tmp_path, dockerfile, caddy)
    assert len(problems) == 1 and "compose service caddy" in problems[0]


def test_a_stage_reference_is_not_an_external_image():
    text = f"FROM --platform=linux/amd64 node:22{PINNED} AS build\nFROM build AS again\n"
    assert bundle._from_images(text) == [f"node:22{PINNED}"]


# --- no dataset in the image, its context, or in reach of the container --------------------


def test_no_dataset_and_no_dataset_row_enters_the_build_context_or_the_image():
    rules = [line.strip() for line in (REPO / ".dockerignore").read_text().splitlines()]
    included = [rule for rule in rules if rule.startswith("!")]
    assert not any("data" in rule.split("/")[0] or "Telco" in rule for rule in included)
    assert not any("shap_global" in rule for rule in included)
    dockerfile = (REPO / "Dockerfile").read_text()
    copies = [line for line in dockerfile.splitlines() if line.startswith(("COPY", "ADD"))]
    assert not any("data/" in line or "Telco" in line for line in copies)
    assert not any("shap_global" in line for line in copies)
    for held in (*bundle.DOCKER_CONTEXT, *bundle.ASSETS):
        assert "shap_global" not in held and not held.startswith("data")
    assert "data" not in bundle.IMAGE_TOP_LEVEL


def test_the_image_makes_no_place_for_a_dataset():
    """No ``data/raw`` mount point is created: there is nothing to mount there."""
    dockerfile = (REPO / "Dockerfile").read_text()
    assert "mkdir" not in dockerfile and "VOLUME" not in dockerfile


def test_the_app_mounts_nothing_and_names_no_dataset():
    text = (REPO / "deploy/compose.yaml").read_text()
    app = yaml.safe_load(text)["services"]["app"]
    for key in ("volumes", "volumes_from", "configs", "secrets", "devices", "env_file"):
        assert key not in app, key
    assert set(app["environment"]) == {"CHURNSENSE_CONFIG", "CHURNSENSE_LOG_LEVEL"}
    assert "CHURNSENSE_DATASET" not in text and "Telco" not in text
    assert app["read_only"] is True
    assert app["tmpfs"] == [
        "/tmp:size=384m,mode=1777",
        "/run/churnsense-v2:size=128m,uid=10001,gid=10001,mode=0700,nosuid,nodev,noexec",
    ]


DATASET_MOUNT = {
    "type": "bind",
    "source": "/srv/churnsense/Telco-Customer-Churn.csv",
    "target": "/app/data/raw/Telco-Customer-Churn.csv",
    "read_only": True,
    "bind": {"create_host_path": False},
}


@pytest.mark.parametrize(
    ("key", "value"),
    [
        # the earlier layout's own mount: one file, read-only
        ("volumes", [DATASET_MOUNT]),
        ("volumes", ["/srv:/srv:ro"]),
        ("volumes", ["caddy_data:/data"]),
        ("volumes", [{"type": "volume", "source": "caddy_data", "target": "/app/data"}]),
        ("volumes_from", ["caddy"]),
        ("configs", ["dataset"]),
        ("secrets", ["dataset"]),
        ("devices", ["/dev/sda:/dev/sda"]),
        # a host file read into the environment
        ("env_file", ["/srv/churnsense/.env"]),
        # another file's service, with whatever it mounts
        ("extends", {"file": "other.yaml", "service": "app"}),
    ],
)
def test_anything_the_app_would_mount_is_refused(tmp_path, key, value):
    def edit(compose):
        compose["services"]["app"][key] = value

    problems = _wiring(tmp_path, compose_edit=edit)
    assert any(f"must not declare {key}" in p for p in problems), problems


def test_a_compose_file_that_includes_another_is_refused(tmp_path):
    """What an included file declares is read by Compose and by no check."""

    def edit(compose):
        compose["include"] = ["extra.yaml"]

    assert _wiring(tmp_path, compose_edit=edit) == [
        "deploy/compose.yaml must not include another file: nothing in it would be checked"
    ]


@pytest.mark.parametrize(
    "name",
    [
        "compose.override.yaml",
        "compose.override.yml",
        "docker-compose.override.yaml",
        "docker-compose.override.yml",
    ],
)
def test_an_override_file_beside_the_compose_file_is_refused(tmp_path, name):
    """``docker compose up`` merges it without being asked: a mount there is a mount."""
    _write(tmp_path, f"deploy/{name}", "services:\n  app:\n    volumes: ['/srv:/srv:ro']\n")
    assert _wiring(tmp_path) == [
        f"deploy/{name} would be merged into compose.yaml unchecked: remove it"
    ]


def test_the_committed_deploy_folder_holds_no_override():
    assert not [p.name for p in (REPO / "deploy").iterdir() if "override" in p.name]


def test_a_compose_file_that_names_the_dataset_variable_is_refused(tmp_path):
    def edit(compose):
        compose["services"]["app"]["environment"]["DATASET"] = "${CHURNSENSE_DATASET}"

    assert any("CHURNSENSE_DATASET" in p for p in _wiring(tmp_path, compose_edit=edit))


def test_without_its_dataset_the_service_is_not_ready(monkeypatch, tmp_path, dashboard_predictor):
    """The real loader against a missing file and a file that is not the pinned one: never ready."""
    from dataclasses import replace

    from fastapi.testclient import TestClient

    from churnsense.api import main as api_main
    from churnsense.api import spa, state
    from churnsense.book import load_book

    dist = tmp_path / "dist"
    _write(dist, "index.html", "<!doctype html>")
    monkeypatch.setattr(spa, "FRONTEND_DIST", dist)
    raw = tmp_path / "raw"
    raw.mkdir()

    def loader_for(file_bytes: bytes | None):
        def load(model):
            cfg = replace(
                model.config,
                paths=replace(model.config.paths, raw_dir=raw),
            )
            if file_bytes is not None:
                _write(raw, cfg.dataset.filename, file_bytes)
            return load_book(replace(model, config=cfg))

        return load

    for file_bytes in (None, b"customerID,tenure\nDEMO-0001,1\n"):
        monkeypatch.setattr(state, "BOOK_LOADER", loader_for(file_bytes))
        monkeypatch.setattr(state, "ARTIFACTS_DIR", dashboard_predictor.source)
        state.reset()
        with TestClient(api_main.app, base_url="http://localhost", client=("127.0.0.1", 1)) as c:
            ready = c.get("/ready")
        state.reset()
        assert ready.status_code == 503
        assert ready.json()["dataset"] is False and ready.json()["model"] is True


# --- P2-3: no egg-info, and a tag that never claims a clean commit it is not ---------------


def test_the_build_context_and_the_image_leave_egg_info_out():
    assert "**/*.egg-info" in (REPO / ".dockerignore").read_text().splitlines()


def test_the_image_says_unknown_provenance_unless_told():
    dockerfile = (REPO / "Dockerfile").read_text()
    assert "ARG SOURCE_REVISION=unknown\n" in dockerfile
    assert "ARG SOURCE_DIRTY=unknown\n" in dockerfile
    assert 'org.opencontainers.image.revision="${SOURCE_REVISION}"' in dockerfile
    assert 'io.churnsense.source.dirty="${SOURCE_DIRTY}"' in dockerfile


HEAD = "c8495555f9553c72dbaf9a8eae693e1e3ba3d148"


def test_the_build_command_names_the_evidence_it_bakes_in(tmp_path, monkeypatch):
    """Git ignores the evidence, so the revision cannot name it: the command passes the
    file's sha256, which the image labels and the build checks against the copy."""
    from scripts import image_provenance as prov

    evidence = tmp_path / "public_evidence.json"
    evidence.write_text('{"format": 4}')
    digest = hashlib.sha256(evidence.read_bytes()).hexdigest()
    assert prov.evidence_hash(evidence) == digest
    assert prov.evidence_hash(tmp_path / "missing.json") == ""
    command = prov.provenance(HEAD, "", digest).build_command()
    assert f"EVIDENCE_SHA256={digest}" in command
    assert command[-1] == "."
    monkeypatch.setattr(prov, "ROOT", tmp_path)
    monkeypatch.setattr(prov, "EVIDENCE", Path("public_evidence.json"))
    monkeypatch.setattr(prov, "_git", lambda *args: HEAD if args[0] == "rev-parse" else "")
    monkeypatch.setattr(prov, "context_paths", lambda _text: [])
    (tmp_path / ".dockerignore").write_text("*\n")
    assert prov.current().evidence_sha256 == digest


def test_a_clean_tree_is_tagged_with_its_commit():
    from scripts import image_provenance as prov

    found = prov.provenance(HEAD + "\n", "")
    assert (found.tag, found.dirty) == ("churnsense-ai:c8495555f955", False)
    assert "SOURCE_DIRTY=false" in found.build_command()
    assert f"SOURCE_REVISION={HEAD}" in found.build_command()


@pytest.mark.parametrize(
    "porcelain",
    [
        " M src/churnsense/api/main.py\n",
        "M  Dockerfile\n",
        "?? src/churnsense/new.py\n",
        " D configs/deploy.yaml\n",
    ],
)
def test_any_change_in_the_context_makes_the_build_dirty(porcelain):
    from scripts import image_provenance as prov

    found = prov.provenance(HEAD, porcelain)
    assert found.dirty and found.tag == "churnsense-ai:c8495555f955-dirty"
    assert "SOURCE_DIRTY=true" in found.build_command()


def test_a_head_that_is_not_a_commit_id_is_refused():
    from scripts import image_provenance as prov

    with pytest.raises(ValueError):
        prov.provenance("main", "")


def test_only_the_build_context_counts_toward_dirty():
    from scripts import image_provenance as prov

    paths = prov.context_paths((REPO / ".dockerignore").read_text())
    assert "Dockerfile" in paths and ".dockerignore" in paths and "src" in paths
    assert not any(p.startswith(("audit-reports", "data", "docs", "tests/test")) for p in paths)
    assert {p.rstrip("/") for p in bundle.DOCKER_CONTEXT} | {"Dockerfile", ".dockerignore"} == set(
        paths
    )


def test_the_provenance_script_only_reads_git_and_never_runs_docker():
    source = (REPO / "scripts" / "image_provenance.py").read_text()
    assert '"rev-parse"' in source and '"status"' in source
    for verb in (
        'subprocess.run(["docker"',
        "os.system",
        '"commit"',
        '"add"',
        '"stash"',
        '"checkout"',
    ):
        assert verb not in source


def test_the_docs_no_longer_tag_an_image_with_a_bare_commit():
    docs = (REPO / "docs" / "DEPLOYMENT.md").read_text()
    assert "docker build -t churnsense-ai:$(git rev-parse" not in docs
    assert "scripts/image_provenance.py" in docs


# --- keep-alive and the edge limits --------------------------------------------------------


def _seconds(text: str) -> int:
    return int(text.rstrip("s"))


def test_uvicorn_keeps_idle_connections_longer_than_caddy():
    dockerfile = (REPO / "Dockerfile").read_text()
    uvicorn = int(dockerfile.split('"--timeout-keep-alive", "')[1].split('"')[0])
    caddyfile = (REPO / "deploy/Caddyfile").read_text()
    caddy = _seconds(caddyfile.split("keepalive ")[1].split()[0])
    assert caddy < uvicorn, "Caddy must close an idle upstream connection before uvicorn does"


def _public_upload_paths() -> frozenset[str]:
    """What the public V2 API registers as an upload on an application whose gate is open."""
    from dataclasses import replace

    from fastapi import FastAPI

    from churnsense.api import middleware
    from churnsense.config import Deployment
    from churnsense.workspace import public_api

    cfg = load_config(REPO / bundle.DEPLOY_CONFIG)
    opened = replace(
        cfg,
        deployment=Deployment(
            mode="public_demo", customer_records="synthetic", v2="public_synthetic"
        ),
    )
    app = FastAPI()
    assert public_api.install(app, opened) is True
    return middleware.local_upload_paths(app)


def test_caddy_limits_bodies_by_path_as_the_app_does():
    """Caddy's upload paths are exactly the app's: V1's batch paths and what the open public
    gate registers - so neither can change without the other."""
    from churnsense.api.middleware import BATCH_PATHS

    caddyfile = (REPO / "deploy/Caddyfile").read_text()
    upload = caddyfile.split("@upload path ")[1].split("\n")[0].split()
    other = caddyfile.split("@other not path ")[1].split("\n")[0].split()
    public = _public_upload_paths()
    assert public == {"/api/v2/imports/preview", "/api/v2/imports/files"}
    assert set(upload) == set(other) == set(BATCH_PATHS) | public == bundle.UPLOAD_PATHS
    assert len(upload) == len(set(upload)) and len(other) == len(set(other))
    assert "request_body @upload {\n\t\tmax_size 6MB" in caddyfile
    assert "request_body @other {\n\t\tmax_size 64KiB" in caddyfile
    assert "read_body 30s" in caddyfile


def test_caddys_upload_limit_admits_the_apps_upload_envelope_and_no_more_than_needed():
    from churnsense.api import middleware

    cfg = load_config(REPO / bundle.DEPLOY_CONFIG)
    envelope = cfg.api.max_upload_bytes + middleware.MULTIPART_OVERHEAD_BYTES
    assert cfg.api.max_upload_bytes == 5 * 1024 * 1024, "the app's upload limit is unchanged"
    assert envelope <= 6_000_000 < 2 * cfg.api.max_upload_bytes  # Caddy's 6MB is decimal
    assert middleware.SMALL_BODY_BYTES == 64 * 1024


def test_no_other_v2_path_takes_an_upload_body():
    """The open gate's every other V2 operation keeps the small limit, in the app and in Caddy."""
    from churnsense.api import middleware

    public = _public_upload_paths()
    limit = middleware.BodySizeLimit(lambda *_: None)
    for path in ("/api/v2/session", "/api/v2/workflow/actions", "/api/v2/accounts", "/api/v2"):
        assert path not in bundle.UPLOAD_PATHS
        assert path not in public
        assert limit.limit_for(path, None) == middleware.SMALL_BODY_BYTES


def test_with_the_gate_shut_the_app_registers_no_v2_upload():
    """Caddy admits up to 6 MB on the check's path either way; the app, gate shut, answers it
    404 and holds its body to the small limit."""
    from churnsense.api import main, middleware

    assert main.PUBLIC_V2_API is False
    assert middleware.local_upload_paths(main.app) == frozenset()
    limit = middleware.BodySizeLimit(lambda *_: None)
    for path in ("/api/v2/imports/preview", "/api/v2/imports/files"):
        assert limit.limit_for(path, main.app) == middleware.SMALL_BODY_BYTES


def test_the_v2_uploads_are_the_validation_only_checks():
    """The paths Caddy admits a file on are the Data Hub's checks, which keep nothing they read
    (tests/test_public_v2_stateless.py: no write, no workspace, no session)."""
    from churnsense.workspace import api as data_hub_api
    from churnsense.workspace.data_files import api as data_files_api

    paths = bundle.UPLOAD_PATHS - {"/api/batch/score", "/api/predict/batch", "/predict/batch"}
    assert paths == {data_hub_api.PREVIEW_PATH, data_files_api.FILES_PATH}
    workspace = REPO / "src/churnsense/workspace"
    one = (workspace / "api.py").read_text()
    assert "validation-only" in one.splitlines()[0]
    several = [path.read_text() for path in sorted((workspace / "data_files").glob("*.py"))]
    assert len(several) > 4
    for source in (one, *several):
        for forbidden in ("workflow_store", "sqlite3", ".write_bytes(", ".write_text(", "open("):
            assert forbidden not in source, forbidden


@pytest.mark.parametrize(
    ("edit", "expected"),
    [
        (
            lambda t: t.replace(" /api/v2/imports/files\n\t@other", "\n\t@other", 1),
            "@upload and @other must both name exactly",
        ),
        (
            lambda t: t.replace(
                "/api/v2/imports/preview /api/v2/imports/files\n\trequest",
                "/api/v2/imports/preview\n\trequest",
            ),
            "@upload and @other must both name exactly",
        ),
        (
            lambda t: t.replace(
                "/api/v2/imports/files\n", "/api/v2/imports/files /api/v2/session\n"
            ),
            "@upload and @other must both name exactly",
        ),
        (lambda t: t.replace("max_size 6MB", "max_size 10MB"), "request_body @upload 6MB"),
        (lambda t: t.replace("max_size 64KiB", "max_size 1MB"), "request_body @other 64KiB"),
        (
            lambda t: t.replace(
                "\tencode zstd", "\trequest_body {\n\t\tmax_size 6MB\n\t}\n\tencode zstd"
            ),
            "request_body @upload 6MB",
        ),
        (lambda t: t.replace("read_body 30s", "read_body 5m"), "read_body 30s"),
        (
            lambda t: t.replace("\t@other not path", "\t@upload path /x\n\t@other not path"),
            "@upload and @other once each",
        ),
    ],
)
def test_a_caddyfile_with_other_body_limits_is_refused(tmp_path, edit, expected):
    problems = _wiring(tmp_path, caddy_edit=edit)
    assert any(expected in p for p in problems), problems


# --- the public V2 workspaces' tmpfs --------------------------------------------------------

WORKSPACE_TMPFS = "/run/churnsense-v2:size=128m,uid=10001,gid=10001,mode=0700,nosuid,nodev,noexec"


def _tmpfs(tmp_path, entries) -> list[str]:
    def edit(compose):
        compose["services"]["app"]["tmpfs"] = entries

    return _wiring(tmp_path, compose_edit=edit)


def test_the_committed_workspace_tmpfs_passes_and_holds_the_worst_case():
    compose = yaml.safe_load((REPO / "deploy/compose.yaml").read_text())
    problems, notes = bundle.Problems(), []
    bundle.check_tmpfs(compose["services"]["app"], problems, notes)
    assert list(problems) == []
    assert bundle._tmpfs_bytes("128m") >= 2 * bundle.WORKSPACE_WORST_BYTES
    # 32 x 384 x 4,096 bytes and four journals: about 54 MiB, as compose.yaml and the docs say.
    assert 53 << 20 < bundle.WORKSPACE_WORST_BYTES < 55 << 20


def test_the_workspace_bounds_are_the_services():
    from churnsense.workspace import public_storage, workflow_store
    from churnsense.workspace.public_sessions import Limits

    limits = Limits()
    assert (
        limits.max_sessions,
        limits.max_pages,
        limits.db_slots,
    ) == (bundle.MAX_SESSIONS, bundle.MAX_PAGES, bundle.DB_SLOTS)
    assert bundle.PAGE_SIZE == workflow_store.PUBLIC_PAGE_SIZE
    assert str(public_storage.ROOT) == bundle.WORKSPACE_ROOT
    assert {"rw"} | bundle.WORKSPACE_FLAGS == public_storage.REQUIRED_OPTIONS
    dockerfile = (REPO / "Dockerfile").read_text()
    assert f"useradd --system --uid {bundle.APP_UID} " in dockerfile
    # The workspaces' gid is the user's own group, made with that number: not the next free
    # system gid useradd would otherwise give it.
    assert f"groupadd --system --gid {bundle.APP_UID} churnsense" in dockerfile
    assert f"--uid {bundle.APP_UID} --gid {bundle.APP_UID} " in dockerfile
    assert dockerfile.index("groupadd --system") < dockerfile.index("useradd --system")
    assert "\nUSER churnsense\n" in dockerfile


@pytest.mark.parametrize(
    ("entries", "expected"),
    [
        (["/tmp:size=384m,mode=1777"], "must be exactly /tmp and /run/churnsense-v2"),
        ([WORKSPACE_TMPFS], "must be exactly /tmp and /run/churnsense-v2"),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("/run/churnsense-v2", "/run")],
            "must be exactly /tmp and /run/churnsense-v2",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS, "/run:size=1m"],
            "must be exactly /tmp and /run/churnsense-v2",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS, WORKSPACE_TMPFS],
            "mounts two tmpfs at /run/churnsense-v2",
        ),
        ("/tmp:size=384m,mode=1777", "must be a list"),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("size=128m", "size=32m")],
            "smaller than the public workspaces can fill",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("size=128m,", "")],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("size=128m", "size=128MB")],
            "must state its size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("size=128m", "size=0")],
            "must state its size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("mode=0700", "mode=0755")],
            "must have mode=0700",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("mode=0700", "mode=1777")],
            "must have mode=0700",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("uid=10001", "uid=0")],
            "must have uid=10001",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("gid=10001", "gid=0")],
            "must have gid=10001",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("gid=10001,", "")],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("noexec", "exec")],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("nosuid,", "")],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS.replace("nodev,", "")],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS + ",suid"],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS + ",nr_inodes=0"],
            "must state exactly size",
        ),
        (
            ["/tmp:size=384m,mode=1777", WORKSPACE_TMPFS + ",mode=0777"],
            "states an option twice",
        ),
        (["/tmp:size=384m,mode=1777", "/run/churnsense-v2"], "must state exactly size"),
    ],
)
def test_a_workspace_tmpfs_that_is_not_exactly_the_stated_one_is_refused(
    tmp_path, entries, expected
):
    problems = _tmpfs(tmp_path, entries)
    assert any(expected in p for p in problems), problems


def test_the_workspaces_as_a_volume_are_refused(tmp_path):
    """Not a Docker volume, not a host path: only a tmpfs entry is a workspace mount."""

    def edit(compose):
        app = compose["services"]["app"]
        app["tmpfs"] = ["/tmp:size=384m,mode=1777"]
        app["volumes"] = [
            {"type": "tmpfs", "target": "/run/churnsense-v2", "tmpfs": {"size": 134217728}}
        ]

    problems = _wiring(tmp_path, compose_edit=edit)
    assert any("must not declare volumes" in p for p in problems)
    assert any("must be exactly /tmp and /run/churnsense-v2" in p for p in problems)


# --- the image builds and copies both front ends -------------------------------------------


def _stage(dockerfile: str, name: str) -> list[str]:
    """The instructions of one build stage, continuation lines joined."""
    lines = dockerfile.replace("\\\n", " ").splitlines()
    start = next(
        n for n, line in enumerate(lines) if line.startswith("FROM ") and f" AS {name}" in line
    )
    stage = []
    for line in lines[start + 1 :]:
        if line.startswith("FROM "):
            break
        if line.strip() and not line.lstrip().startswith("#"):
            stage.append(line.strip())
    return stage


def test_the_front_end_stage_makes_the_default_and_the_public_build_only():
    stage = _stage((REPO / "Dockerfile").read_text(), "frontend")
    runs = [line for line in stage if line.startswith("RUN ")]
    assert runs == [
        "RUN npm ci --no-audit --no-fund",
        "RUN npm run build",
        "RUN npm run build:public-v2",
    ]
    text = (REPO / "Dockerfile").read_text()
    assert "v2-preview" not in text and "VITE_CHURNSENSE" not in text


def test_the_image_copies_each_build_from_where_vite_writes_it():
    """The public build's folder is Vite's ``PUBLIC_V2_OUT`` resolved from the stage's
    working directory, as Node resolves it: never a guess."""
    import posixpath

    dockerfile = (REPO / "Dockerfile").read_text()
    (workdir,) = [
        line.split()[1] for line in _stage(dockerfile, "frontend") if line.startswith("WORKDIR ")
    ]
    vite = (REPO / "frontend/vite.config.ts").read_text()
    (relative,) = re.findall(
        r"const PUBLIC_V2_OUT = resolve\(import\.meta\.dirname, '([^']+)'\)", vite
    )
    out = posixpath.normpath(posixpath.join(workdir, relative))
    assert out == "/build/build/public-v2"
    package = json.loads((REPO / "frontend/package.json").read_text())
    assert package["scripts"]["build:public-v2"].endswith(f"--outDir {relative}")
    copies = sorted(
        line.split()[1:]
        for line in dockerfile.splitlines()
        if line.startswith("COPY --from=frontend ")
    )
    assert copies == [
        ["--from=frontend", "/build/build/public-v2", "frontend/public-v2"],
        ["--from=frontend", f"{workdir}/dist", "frontend/dist"],
    ]


def test_the_dockerignore_keeps_host_builds_out_after_letting_the_front_end_in():
    rules = [
        line.strip()
        for line in (REPO / ".dockerignore").read_text().splitlines()
        if line.strip() and not line.startswith("#")
    ]
    after = rules[rules.index("!frontend/") + 1 :]
    for excluded in ("build", "frontend/dist", "frontend/public-v2", "frontend/node_modules"):
        assert excluded in after, excluded
    assert set(bundle.DOCKER_EXCLUDED) <= set(after)


@pytest.mark.parametrize(
    "excluded", ["build", "frontend/dist", "frontend/public-v2", "frontend/node_modules"]
)
def test_a_dockerignore_that_lets_a_host_build_in_is_refused(tmp_path, excluded):
    rules = (REPO / ".dockerignore").read_text().splitlines()
    _write(tmp_path, ".dockerignore", "\n".join(r for r in rules if r.strip() != excluded) + "\n")
    problems = bundle.Problems()
    bundle.check_dockerignore(tmp_path, problems)
    assert list(problems) == [
        f".dockerignore must exclude {excluded} after its re-includes: a build made on the "
        "host must never enter the image"
    ]


def test_an_exclusion_before_the_re_includes_does_not_count(tmp_path):
    rules = (REPO / ".dockerignore").read_text().splitlines()
    kept = [r for r in rules if r.strip() != "frontend/public-v2"]
    kept.insert(kept.index("*") + 1, "frontend/public-v2")
    _write(tmp_path, ".dockerignore", "\n".join(kept) + "\n")
    problems = bundle.Problems()
    bundle.check_dockerignore(tmp_path, problems)
    assert len(problems) == 1 and "frontend/public-v2" in problems[0]


# --- P2-2: the measurement helper's synthetic load ------------------------------------------


def test_the_measurement_load_is_synthetic_and_passes_the_upload_contract(cfg):
    from scripts import measure_capacity as measure

    from churnsense.data import schema
    from churnsense.models.predict import validate_upload

    rows = measure.synthetic_rows(200)
    assert all(str(r["customerID"]).startswith("LOAD-") for r in rows)
    columns = [
        c for c in schema.RAW_COLUMNS if c not in cfg.features.drop_columns and c != schema.TARGET
    ]
    frame = validate_upload(measure.csv_payload(rows), cfg, columns=columns)
    assert len(frame) == 200


def test_the_largest_measurement_upload_stays_under_the_limit(cfg):
    from scripts import measure_capacity as measure

    rows = measure.synthetic_rows(cfg.api.max_batch_rows)
    payload = measure.csv_payload(rows, target_bytes=cfg.api.max_upload_bytes - 4096)
    assert cfg.api.max_upload_bytes - 64 * 1024 < len(payload) <= cfg.api.max_upload_bytes


def test_the_measurement_helper_never_reads_the_dataset_or_trains():
    source = (REPO / "scripts" / "measure_capacity.py").read_text()
    for forbidden in (
        "Telco",
        "load_clean",
        "read_raw",
        "load_book",
        "train",
        "evaluate",
        "joblib",
    ):
        assert forbidden not in source.replace("trains, evaluates", "")


# --- the accounts V2 shows: the front end, the configuration and the file agree ------------------


HISTORY_SECTION = DEPLOYED_SECTION + "  v2_accounts: saas_history\n"
OPEN_PAGE = '<!doctype html><meta name="churnsense:releases" content="1,2">'


def _shows_history(image: Path) -> None:
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    assert text.count(DEPLOYED_SECTION) == 1
    _write(image, bundle.DEPLOY_CONFIG, text.replace(DEPLOYED_SECTION, HISTORY_SECTION))


def _with_site_file(monkeypatch, image: Path, *, right: bool = True) -> None:
    """A file at its place, and the history's own check answering as it would of that file."""
    from churnsense.saas_site import identity

    def check(path: Path) -> str:
        if not path.is_file():
            raise identity.SiteMismatch(
                f"{path.name} does not exist: make it with `make saas-site`"
            )
        if not right:
            raise identity.SiteMismatch(f"{path.name} was built from another seed")
        return "a" * 64

    monkeypatch.setattr(identity, "check", check)
    _write(image, bundle.SITE_DATA, b"rows")


def test_the_place_of_the_file_is_the_one_the_server_reads():
    from churnsense.saas_site import identity

    assert identity.SITE_FILE.relative_to(REPO).as_posix() == bundle.SITE_DATA
    # The folder the Dockerfile copies out of the stage that made it.
    assert f"/out/{bundle.SITE_DATA}" in (REPO / "Dockerfile").read_text()


def test_an_image_with_the_history_everywhere_is_complete(image, monkeypatch):
    _shows_history(image)
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE)
    _with_site_file(monkeypatch, image)
    assert _problems(image) == []


def test_the_front_end_and_the_server_must_show_the_same_accounts(image, monkeypatch):
    """Weekly averages under the words of 30 days, or the other way round, never leave a build."""
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE)
    assert [p for p in _problems(image) if "built with release 2" in p]
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE.replace("1,2", "1"))
    assert _problems(image) == []
    _shows_history(image)
    _with_site_file(monkeypatch, image)
    assert [p for p in _problems(image) if "built without release 2" in p]


def test_the_front_end_and_the_server_must_both_show_the_forecast(image, monkeypatch):
    _shows_history(image)
    _with_site_file(monkeypatch, image)
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE.replace("1,2", "1,2,3,4"))
    assert [p for p in _problems(image) if "built with release 4" in p]
    text = (image / bundle.DEPLOY_CONFIG).read_text()
    shown = text.replace(HISTORY_SECTION, HISTORY_SECTION + "  v2_forecast: shown\n")
    _write(image, bundle.DEPLOY_CONFIG, shown)
    assert _problems(image) == []
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE)
    assert [p for p in _problems(image) if "built without release 4" in p]


def test_the_history_needs_its_own_file_and_other_accounts_need_none(image, monkeypatch):
    _with_site_file(monkeypatch, image)
    assert [p for p in _problems(image) if "shows other accounts" in p]
    _shows_history(image)
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE)
    (image / bundle.SITE_DATA).unlink()
    assert [p for p in _problems(image) if "does not exist" in p]
    _with_site_file(monkeypatch, image, right=False)
    assert [p for p in _problems(image) if "another seed" in p]
    _with_site_file(monkeypatch, image)
    _write(image, f"{bundle.SITE_FOLDER}/history.sqlite3", b"the tables")
    assert [p for p in _problems(image) if "history.sqlite3" in p]


def test_a_real_check_refuses_a_file_that_is_not_the_sites(image):
    _shows_history(image)
    _write(image, "frontend/public-v2/index.html", OPEN_PAGE)
    _write(image, bundle.SITE_DATA, b"not a database")
    assert [p for p in _problems(image) if "not a readable site file" in p]


def test_the_file_is_made_in_a_stage_of_its_own_and_only_it_is_copied():
    dockerfile = (REPO / "Dockerfile").read_text()
    made = _stage(dockerfile, "accounts")
    assert [line for line in made if line.startswith("RUN ")] == [
        f"RUN python -m churnsense.saas_site.build --if-shown /out/{bundle.SITE_DATA}"
    ]
    # It learns the forecast, so it reads the stored proof; the image that runs gets neither.
    assert "COPY reports/saas_forecast/ reports/saas_forecast/" in made
    runtime = _stage(dockerfile, "runtime")
    assert not [line for line in runtime if "saas_forecast" in line]
    assert [line for line in runtime if "--from=accounts" in line] == [
        "COPY --from=accounts /out/ ./"
    ]
    copied = next(n for n, line in enumerate(runtime) if "--from=accounts" in line)
    checked = next(
        n for n, line in enumerate(runtime) if "verify_deploy_bundle.py --in-image" in line
    )
    assert copied < checked


def test_the_deployed_site_shows_the_500_accounts_until_a_change_opens_the_others():
    deploy = yaml.safe_load((REPO / bundle.DEPLOY_CONFIG).read_text())
    assert "v2_accounts" not in deploy["deployment"]
    assert "v2_forecast" not in deploy["deployment"]
