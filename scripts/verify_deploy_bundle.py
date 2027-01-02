"""Check a ChurnSense deployment bundle: the right files, the approved hashes, nothing else.

Two modes (docs/DEPLOYMENT.md):

``python scripts/verify_deploy_bundle.py``
    In the checkout, before ``docker build``. Checks the approved assets, the
    deploy configuration, the proxy wiring of ``deploy/compose.yaml`` and
    ``deploy/Caddyfile`` against it, that the app mounts nothing of the host and
    has exactly its two tmpfs mounts (``/tmp`` and the public V2 workspaces'
    ``/run/churnsense-v2``, owned, closed and sized as stated), Caddy's upload
    paths and body limits, the ``.dockerignore`` allowlist and its exclusions,
    that every base image is pinned by digest, and that the site address is a
    real domain.

``python scripts/verify_deploy_bundle.py --in-image --root /app``
    Inside the image build, on what was copied. Checks the assets, the
    configuration, both built front ends (``frontend/dist``, the default build,
    and ``frontend/public-v2``, the public V2 demo's: each complete, each its own
    profile's, and nothing in either but what the service serves), the source
    modules, and that the image holds nothing it must not (a ``.env``, a ``.git``,
    ``audit-reports/``, tests, the held-out report, another front-end folder...).
    It also checks the Python interpreter it
    runs on, the image's own: no package installer is left in it - pip is not
    importable, has no metadata, no package or ``dist-info`` in a site
    directory, no command on ``PATH`` and no wheel bundled with ``ensurepip``.

Both refuse a documentation domain (``demo.example.com``) in the deploy config;
``--allow-example-domain`` waives that one check, for a local test build only
(the Dockerfile passes it only when built with ``--build-arg ALLOW_EXAMPLE_DOMAIN=1``).

**These deployment profiles, and no other.** The deploy configuration's
``deployment`` section must be exactly one of:

* ``{mode: public_demo, customer_records: synthetic}``, or the same with
  ``v2: "off"`` - the public demo as deployed, the V2 gate shut;
* ``{mode: public_demo, customer_records: synthetic, v2: public_synthetic}`` - the
  public V2 demo, its gate open, showing the 500 generated accounts; the same with
  ``v2_accounts: generated`` says so;
* the last one with ``v2_accounts: saas_history`` - V2 shows the generated history of
  about 16,000 accounts instead.

Any other key or value is refused. Both front ends, the workspaces' tmpfs and Caddy's
upload path are required with every profile, so the public V2 one passes only where
everything it needs has passed too. One thing depends on the profile: with
``saas_history`` the image must hold ``site_data/accounts.sqlite3``, as this source makes
it and with what was written into it, and a public V2 build that opens release 2; with any
other, neither (``check_accounts``).

**No customer record of the dataset may be in reach of a public demo.** The
deploy configuration must state one of those profiles; the app container must
mount no volume at all;
neither the dataset (by name or by content) nor ``make explain``'s cache (which
holds validation rows) may be in the build context or the image; the published
evidence must be the current format, with its top-level keys and no customer
column anywhere in it (the first format held the validation sweep at every 0.01);
and the demo attributions must hold the builder's keys only, and rows of
generated customers only. The figures inside the evidence are not read here: the
service's strict reader does that at start, with the model stack this check
never loads.

What "approved" means, for each asset:

* The release ledger passes the service's own strict reader
  (``churnsense.evaluation.release``: schema, formats and digest) and is
  ``published``.
* ``model.joblib`` hashes to the ``model_sha256`` its metadata records, and
  that is the model the published release names, at the same threshold.
* The dataset SHA-256 pinned in ``configs/config.yaml`` is the one the release
  names.
* The published evidence is bound to that model, that dataset and its split;
  the demo attributions were computed for that model, name the generated book
  by its hash, and every row in them is one of that book's customers.
* The runtime lock pins the scikit-learn version the model was trained with.

Nothing is unpickled, loaded or scored: files are hashed, JSON/YAML metadata
read, and the demo book generated to compare rows with. Importing the release
reader and the generator brings pandas and numpy, never scikit-learn, joblib or
the model. On success it prints one fixed line and nothing about what
it read - no hash, host name or address; a failure names each problem on stderr,
never file contents. Exit status 0 when the bundle is complete and consistent,
1 when it is not, 2 on bad usage.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import importlib.util
import ipaddress
import json
import os
import re
import sys
import sysconfig
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]

#: All that is printed about a passing check: fixed text. What a check found
#: (hash prefixes, host names, proxy addresses) stays in ``verify()``'s notes,
#: for a caller to read; it is never written to the output.
PASSED = "deployment bundle ready"

MODEL = "artifacts/model.joblib"
META = "artifacts/model_meta.json"
#: The dataset's aggregates, published for a service that holds no dataset.
EVIDENCE = "artifacts/public_evidence.json"
#: Attributions of generated demo customers.
DEMO_EXPLANATIONS = "artifacts/demo_explanations.json"
LEDGER = "governance/held_out_release.json"
CONFIG = "configs/config.yaml"
DEPLOY_CONFIG = "configs/deploy.yaml"
LOCK = "requirements.txt"
#: The generated history as the site shows it, made by the image's own build
#: (``churnsense.saas_site.identity.SITE_FILE``): there when the configuration names those
#: accounts, and only then.
SITE_FOLDER = "site_data"
SITE_DATA = f"{SITE_FOLDER}/accounts.sqlite3"
REPORTS = ("reports/association_ranking.csv", "reports/model_comparison.csv")
#: The stored proof of the forecast: read by the stage that works the forecast out, never in the
#: image.
FORECAST_PROOF = "reports/saas_forecast/"

#: Every file the image holds for the service, besides its source and front end.
#: No dataset and no row of one: a public demo lists generated customers.
ASSETS = (MODEL, META, EVIDENCE, DEMO_EXPLANATIONS, LEDGER, CONFIG, DEPLOY_CONFIG, LOCK, *REPORTS)

#: Source modules the service cannot start without.
MODULES = (
    "src/churnsense/__init__.py",
    "src/churnsense/config.py",
    "src/churnsense/proxies.py",
    "src/churnsense/hosts.py",
    "src/churnsense/book.py",
    "src/churnsense/models/predict.py",
    "src/churnsense/models/train.py",
    "src/churnsense/evaluation/release.py",
    "src/churnsense/api/main.py",
    "src/churnsense/api/middleware.py",
    "src/churnsense/api/state.py",
    "src/churnsense/api/spa.py",
    "src/churnsense/api/dashboard.py",
)

#: The two front-end builds the image serves, by their folder under ``frontend/``:
#: the default build (``npm run build``) and the public V2 demo's
#: (``npm run build:public-v2``). ``churnsense.api.spa`` serves exactly one of them.
DEFAULT_BUNDLE = "dist"
PUBLIC_V2_BUNDLE = "public-v2"
FRONTEND_BUNDLES = (DEFAULT_BUNDLE, PUBLIC_V2_BUNDLE)
#: What a build may hold, and nothing else: its shell, its icon, and its hashed files by
#: the name pattern and types ``churnsense.api.spa`` serves (tests/test_deploy.py holds
#: these equal to the service's own).
BUNDLE_FILES = frozenset({"index.html", "favicon.svg"})
BUNDLE_ASSET = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}")
BUNDLE_ASSET_SUFFIXES = frozenset({".js", ".css", ".woff2", ".woff", ".svg", ".png"})
#: Requests only a V2 build makes: never in the default build.
V2_REQUESTS = ("/v2/session", "/v2/workflow", "/v2/imports/preview", "/v2/portfolio/summary")
#: The public demo's own request: its anonymous session. In the public V2 build.
PUBLIC_V2_MARKERS = ("/v2/session",)
#: Words true of the local V2 Preview only: never in the public V2 build
#: (tests/test_public_v2_frontend_build.py's LOCAL_ONLY holds each of them).
LOCAL_PREVIEW_MARKERS = (
    "Local preview",
    "runs only on this machine",
    "make v2-preview",
    "CHURNSENSE_V2_DATA_HUB_PREVIEW",
)

#: What .dockerignore lets back in after excluding everything: exactly this.
DOCKER_CONTEXT = frozenset(
    {
        "requirements.txt",
        "src/",
        "scripts/verify_deploy_bundle.py",
        CONFIG,
        DEPLOY_CONFIG,
        LEDGER,
        *REPORTS,
        FORECAST_PROOF,
        MODEL,
        META,
        EVIDENCE,
        DEMO_EXPLANATIONS,
        "frontend/",
        "tests/fixtures/demo_customers.csv",
    }
)

#: What .dockerignore must exclude again after letting ``frontend/`` back in: front-end
#: builds and installs made on the host (the image makes its own), and the repository's
#: build folder.
DOCKER_EXCLUDED = ("build", "frontend/node_modules", "frontend/dist", "frontend/public-v2")

#: Top-level entries an image may hold under its root, and only these.
IMAGE_TOP_LEVEL = frozenset(
    {
        "src",
        "configs",
        "governance",
        "reports",
        "artifacts",
        "frontend",
        "scripts",
        SITE_FOLDER,
        LOCK,
    }
)
#: File names that must never appear anywhere in an image: ``make explain``'s
#: cache holds rows of the dataset's validation partition, and the generator of the synthetic
#: SaaS history writes what it hides from every reader (``saas_history.generate``) under these.
FORBIDDEN_NAMES = frozenset(
    {
        "shap_global.json",
        "accounts_truth.csv",
        "churn_truth.csv",
        "hidden_states.csv",
        "raw_defects.csv",
    }
)
#: Path parts that must never appear anywhere in an image.
FORBIDDEN_PARTS = frozenset(
    {
        ".git",
        ".venv",
        "venv",
        "node_modules",
        "audit-reports",
        "notebooks",
        "tests",
        "docs",
        # The generator's folders of hidden truth and of damaged tables.
        "truth",
        "raw",
        ".pytest_cache",
        ".ruff_cache",
        ".vitest-cache",
        "__pycache__",
    }
)
FORBIDDEN_SUFFIXES = (".pem", ".key", ".p12", ".pfx")
#: Package build metadata of a local editable install: never needed at run time.
FORBIDDEN_PART_SUFFIXES = (".egg-info",)
#: The only files these folders may hold in an image.
EXACT_FOLDERS = {
    "artifacts": {MODEL, META, EVIDENCE, DEMO_EXPLANATIONS},
    "reports": set(REPORTS),
    "governance": {LEDGER},
    "configs": {CONFIG, DEPLOY_CONFIG},
    "scripts": {"scripts/verify_deploy_bundle.py"},
    SITE_FOLDER: {SITE_DATA},
}

#: The deploy config may differ from the development one in these ``api`` keys,
#: and in its ``deployment`` section, only.
DEPLOY_ONLY_KEYS = frozenset({"allowed_hosts", "trusted_proxies"})
#: The public demo as deployed: synthetic customers, the V2 gate shut.
PUBLIC_DEPLOYMENT = {"mode": "public_demo", "customer_records": "synthetic"}
#: The public V2 demo: the same policy, its gate open (``churnsense.workspace.public_gate``).
PUBLIC_V2_DEPLOYMENT = {**PUBLIC_DEPLOYMENT, "v2": "public_synthetic"}
#: The same, V2 showing the generated history of release 2 (``churnsense.saas_history``).
HISTORY_DEPLOYMENT = {**PUBLIC_V2_DEPLOYMENT, "v2_accounts": "saas_history"}
#: The same with the forecast of release 4 (``churnsense.workspace.forecast_api``).
FORECAST_DEPLOYMENT = {**HISTORY_DEPLOYMENT, "v2_forecast": "shown"}
#: Every deployment section a public bundle may state, exactly (``v2`` absent is ``off``).
SUPPORTED_DEPLOYMENTS = (
    PUBLIC_DEPLOYMENT,
    {**PUBLIC_DEPLOYMENT, "v2": "off"},
    PUBLIC_V2_DEPLOYMENT,
    {**PUBLIC_V2_DEPLOYMENT, "v2_accounts": "generated"},
    HISTORY_DEPLOYMENT,
    {**HISTORY_DEPLOYMENT, "v2_forecast": "off"},
    FORECAST_DEPLOYMENT,
)

#: The image's user (the Dockerfile's ``useradd --uid``): the one that owns the workspaces.
APP_UID = 10001
#: The public V2 workspaces' root (``churnsense.workspace.public_storage.ROOT``).
WORKSPACE_ROOT = "/run/churnsense-v2"
#: The upload spool and runtime caches: kept as they are, beside the workspaces.
SPOOL = "/tmp"
#: The public sessions' bounds, as ``churnsense.workspace.public_sessions.Limits`` and
#: ``workflow_store.PUBLIC_PAGE_SIZE`` state them (tests/test_deploy.py holds them equal).
MAX_SESSIONS = 32
MAX_PAGES = 384
PAGE_SIZE = 4096
DB_SLOTS = 4
#: The most the workspaces can hold at once. Every workspace counts until its folder is
#: removed (``Limits.max_sessions``), each database is at most ``MAX_PAGES`` pages, and a
#: rollback journal (``cache_spill`` off) holds at most one header sector and each original
#: page with its 8 bytes of number and checksum - one journal per database slot, since only
#: a call holding a slot writes. A page per folder covers the directories and the probe.
WORKSPACE_WORST_BYTES = (
    MAX_SESSIONS * MAX_PAGES * PAGE_SIZE
    + DB_SLOTS * (PAGE_SIZE + MAX_PAGES * (PAGE_SIZE + 8))
    + (MAX_SESSIONS + 1) * PAGE_SIZE
)
#: The options the workspaces' tmpfs states, exactly: a size, the image user's ownership,
#: 0700, and no set-uid file, device or program.
WORKSPACE_FLAGS = frozenset({"nosuid", "nodev", "noexec"})
WORKSPACE_VALUES = {"uid": str(APP_UID), "gid": str(APP_UID), "mode": "0700"}
_TMPFS_SIZE = re.compile(r"([1-9][0-9]*)([kmg]?)")

#: Caddy's exact upload paths: V1's batch scoring and the public V2 Data Hub's two
#: validation-only checks, of one file and of several (``churnsense.api.middleware.BATCH_PATHS`` and what
#: ``churnsense.workspace.public_api.install`` registers; tests/test_deploy.py holds them
#: equal). Each takes ``UPLOAD_BODY``; every other path ``SMALL_BODY``.
UPLOAD_PATHS = frozenset(
    {
        "/api/batch/score",
        "/api/predict/batch",
        "/predict/batch",
        "/api/v2/imports/preview",
        "/api/v2/imports/files",
    }
)
UPLOAD_BODY = "6MB"
SMALL_BODY = "64KiB"
#: How long Caddy waits for a whole body: bounds a slow upload.
READ_BODY = "30s"
#: The published evidence's format and top-level keys: a closed format
#: (``churnsense.evidence``; tests/test_deploy.py holds both equal). The first format held
#: the validation sweep at every 0.01, which differences into single customers; the second
#: cut it finer than the release reports' thresholds allow, and showed small training groups.
EVIDENCE_FORMAT = 4
EVIDENCE_KEYS = frozenset(
    {
        "format",
        "identity",
        "dataset_customers",
        "observed",
        "band_observed",
        "breakdowns",
        "lifecycle",
        "sweep_basis",
        "validation",
        "collinearity",
        "importance",
    }
)
#: What the evidence is bound to, as the model's metadata records it.
EVIDENCE_IDENTITY = ("model_sha256", "data_sha256", "split_digest", "threshold")
#: Every key of the demo attributions (``churnsense.demo.build`` writes exactly these;
#: a test holds the two equal). Anything under another key would ride into the image.
DEMO_EXPLANATION_KEYS = frozenset(
    {
        "model_key",
        "trained_at",
        "model_sha256",
        "n_explained",
        "n_background",
        "permutations",
        "seed",
        "partition",
        "caveat",
        "importance",
        "base_value",
        "features",
        "values",
        "x",
        "max_additivity_gap",
        "records_sha256",
    }
)
#: Compose merges these into ``compose.yaml`` on its own, when they sit beside it.
COMPOSE_OVERRIDES = (
    "compose.override.yaml",
    "compose.override.yml",
    "docker-compose.override.yaml",
    "docker-compose.override.yml",
)
#: The columns of a customer record (``churnsense.data.schema.RAW_COLUMNS``; held
#: equal by tests/test_deploy.py). None may be a key anywhere in the published
#: evidence: an aggregate is never keyed by a customer's column.
RECORD_COLUMNS = frozenset(
    {
        "customerID",
        "gender",
        "SeniorCitizen",
        "Partner",
        "Dependents",
        "tenure",
        "PhoneService",
        "MultipleLines",
        "InternetService",
        "OnlineSecurity",
        "OnlineBackup",
        "DeviceProtection",
        "TechSupport",
        "StreamingTV",
        "StreamingMovies",
        "Contract",
        "PaperlessBilling",
        "PaymentMethod",
        "MonthlyCharges",
        "TotalCharges",
        "Churn",
    }
)
_HEX64 = re.compile(r"[0-9a-f]{64}")
#: Host names reserved for documentation (RFC 2606): never a real deployment.
EXAMPLE_HOST = re.compile(r"(^|\.)(example(\.(com|net|org))?|test|invalid)$")
LOOPBACK_NAMES = frozenset({"localhost"})
#: An external image: name, a version tag, and the digest of what that tag meant.
PINNED_IMAGE = re.compile(
    r"[a-z0-9][a-z0-9._/-]*:[A-Za-z0-9][A-Za-z0-9._-]{0,127}@sha256:[0-9a-f]{64}"
)


class Problems(list[str]):
    def add(self, text: str) -> None:
        self.append(text)


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _short(digest: object) -> str:
    return f"{str(digest)[:12]}..."


def _json(path: Path) -> dict[str, Any] | None:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, ValueError):
        return None
    return value if isinstance(value, dict) else None


def _yaml(path: Path) -> dict[str, Any] | None:
    try:
        value = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, yaml.YAMLError):
        return None
    return value if isinstance(value, dict) else None


def _is_loopback(host: str) -> bool:
    if host in LOOPBACK_NAMES:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


# --- the approved assets -----------------------------------------------------------------


def read_release(root: Path, problems: Problems) -> Any | None:
    """The ledger as the service's own strict reader decodes it, or ``None`` with a problem.

    ``_decode`` is private, and used anyway: ``evaluation/release.py`` is one of
    the sources the published release fingerprints, so it cannot gain a public
    parser without changing the release itself. It is exactly what
    ``read_ledger()`` applies to the file's text, and it only reads.
    """
    sys.path.insert(0, str(ROOT / "src"))
    try:
        from churnsense.evaluation import release
        from churnsense.exceptions import ReleaseRefused
    except ImportError as exc:
        problems.add(f"the release reader could not be imported: {exc}")
        return None
    finally:
        sys.path.pop(0)
    try:
        text = (root / LEDGER).read_bytes().decode("utf-8")
    except (OSError, UnicodeDecodeError):
        problems.add(f"{LEDGER} cannot be read")
        return None
    try:
        ledger = release._decode(text)
    except ReleaseRefused as exc:
        problems.add(f"{LEDGER} is refused by the release's strict reader: {exc}")
        return None
    if ledger.state != release.PUBLISHED or not isinstance(ledger.identity, dict):
        problems.add(f"{LEDGER} is not a published release: there is no approved model")
        return None
    return ledger


def holds_a_record(value: Any) -> bool:
    """Whether a customer's column is a key anywhere in ``value``: an aggregate has none."""
    if isinstance(value, dict):
        return bool(RECORD_COLUMNS.intersection(value)) or any(map(holds_a_record, value.values()))
    return isinstance(value, list) and any(map(holds_a_record, value))


def check_demo_data(
    root: Path, meta: dict[str, Any], pinned: object, problems: Problems, notes: list[str]
) -> None:
    """The published evidence and the demo attributions: this model's, and no dataset row."""
    evidence = _json(root / EVIDENCE)
    if (
        evidence is None
        or set(evidence) != EVIDENCE_KEYS
        or type(evidence["format"]) is not int
        or evidence["format"] != EVIDENCE_FORMAT
    ):
        problems.add(f"{EVIDENCE} is not the published evidence's closed format")
    else:
        bound = evidence["identity"] if isinstance(evidence["identity"], dict) else {}
        if any(key not in bound or bound[key] != meta.get(key) for key in EVIDENCE_IDENTITY):
            problems.add(f"{EVIDENCE} was not computed for this model, its dataset and its split")
        elif bound["data_sha256"] != pinned:
            problems.add(f"{EVIDENCE} is not of the dataset pinned in {CONFIG}")
        else:
            notes.append("published evidence is bound to the model and the pinned dataset")
        if holds_a_record(evidence):
            problems.add(f"{EVIDENCE} holds a customer record: it may hold aggregates only")
    demo = _json(root / DEMO_EXPLANATIONS)
    if demo is None or demo.get("model_sha256") != meta.get("model_sha256"):
        problems.add(f"{DEMO_EXPLANATIONS} was not computed for this model")
    elif demo.get("partition") != "synthetic" or not _HEX64.fullmatch(
        str(demo.get("records_sha256"))
    ):
        problems.add(f"{DEMO_EXPLANATIONS} is not of generated demo customers")
    elif set(demo) != DEMO_EXPLANATION_KEYS:
        problems.add(f"{DEMO_EXPLANATIONS} is not the demo attributions' closed format")
    else:
        check_demo_rows(demo, problems, notes)


def _cell(value: object) -> str | float:
    """A cell as the file and the generator both spell it: text, or a number as a float."""
    if isinstance(value, str):
        return value
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError("a cell is text or a number")
    return float(value)


def check_demo_rows(demo: dict[str, Any], problems: Problems, notes: list[str]) -> None:
    """Every row the attributions would show is a generated customer's, whole.

    What the file says of itself is not trusted: validation rows under a correct
    header would otherwise be built into the image. The book is generated here by
    the service's own generator (a pure function: it opens no file), the file must
    name that book by hash, and each of its rows must be one of that book's
    customers over every feature - no fewer, and nothing beside them. The service
    makes the same check at start; this one is made before an image exists.
    """
    sys.path.insert(0, str(ROOT / "src"))
    try:
        from churnsense.demo.customers import COLUMNS, demo_customers, records_sha256
    except ImportError as exc:
        problems.add(f"the demo customer generator could not be imported: {exc}")
        return
    finally:
        sys.path.pop(0)
    book = demo_customers()
    if demo["records_sha256"] != records_sha256(book):
        problems.add(
            f"{DEMO_EXPLANATIONS} does not explain the demo customers the service generates"
        )
        return
    inputs = COLUMNS[1:]  # every generated column but the ID
    features, rows = demo.get("features"), demo.get("x")
    try:
        if not isinstance(features, list) or sorted(features) != sorted(inputs):
            raise TypeError("the features are not the generated inputs")
        if not isinstance(rows, list) or not rows:
            raise TypeError("no rows")
        listed = {
            tuple(map(_cell, row))
            for row in book.loc[:, features].itertuples(index=False, name=None)
        }
        for row in rows:
            if not isinstance(row, dict) or len(row) != len(features):
                raise TypeError("a row is its features and nothing else")
            if tuple(_cell(row[feature]) for feature in features) not in listed:
                raise LookupError("no generated customer has this row")
    except (TypeError, KeyError, LookupError):
        # One answer, and never the row: a failure names the file, not its contents.
        problems.add(f"{DEMO_EXPLANATIONS} draws a row that is no generated customer's")
        return
    notes.append("demo attributions draw generated customers only")


def check_assets(root: Path, problems: Problems, notes: list[str]) -> None:
    """Every asset present; the ledger strict and published; model, ledger, dataset
    pin, published evidence, demo attributions and lock all agree."""
    missing = [name for name in ASSETS if not (root / name).is_file()]
    for name in missing:
        problems.add(f"missing: {name}")
    if missing:
        return

    meta = _json(root / META)
    config = _yaml(root / CONFIG)
    if meta is None:
        problems.add(f"{META} is not a JSON object")
    if config is None:
        problems.add(f"{CONFIG} is not a YAML mapping")
    ledger = read_release(root, problems)
    if meta is None or config is None or ledger is None:
        return
    identity = ledger.identity

    model_sha = sha256_of(root / MODEL)
    recorded = meta.get("model_sha256")
    if model_sha != recorded:
        problems.add(f"{MODEL} does not hash to the model_sha256 its metadata records")
    else:
        notes.append(f"model {_short(model_sha)} matches its metadata")
    if identity.get("model_sha256") != recorded:
        problems.add("the model is not the one the published release names")
    elif recorded == model_sha:
        notes.append("model is the published release's")
    if identity.get("threshold") != meta.get("threshold"):
        problems.add("the model's threshold is not the published release's")

    pinned = (config.get("dataset") or {}).get("sha256")
    if identity.get("dataset_sha256") != pinned:
        problems.add(f"the dataset pinned in {CONFIG} is not the one the published release names")
    else:
        notes.append(f"dataset pin {_short(pinned)} is the release's")

    check_demo_data(root, meta, pinned, problems, notes)

    trained_with = meta.get("sklearn_version")
    lock = (root / LOCK).read_text(encoding="utf-8")
    if not re.search(rf"^scikit-learn=={re.escape(str(trained_with))}\b", lock, re.MULTILINE):
        problems.add(f"{LOCK} does not pin scikit-learn {trained_with}, which trained the model")


# --- the configuration ---------------------------------------------------------------------


def _without_deploy_keys(config: dict[str, Any]) -> dict[str, Any]:
    api = {k: v for k, v in (config.get("api") or {}).items() if k not in DEPLOY_ONLY_KEYS}
    rest = {k: v for k, v in config.items() if k != "deployment"}
    return {**rest, "api": api}


def _same(stated: object, profile: dict[str, str]) -> bool:
    """Whether ``stated`` is exactly ``profile``: the same keys, each the same text."""
    return (
        isinstance(stated, dict)
        and set(stated) == set(profile)
        and all(type(stated[key]) is str and stated[key] == profile[key] for key in profile)
    )


def public_hosts(deploy: dict[str, Any]) -> list[str]:
    hosts = (deploy.get("api") or {}).get("allowed_hosts") or []
    return [str(h).strip().lower() for h in hosts if not _is_loopback(str(h).strip().lower())]


def check_config(root: Path, problems: Problems, notes: list[str]) -> dict[str, Any] | None:
    """The deploy config: valid, a public demo of synthetic records, and otherwise only
    its two ``api`` keys apart from the development one; no wildcard."""
    config, deploy = _yaml(root / CONFIG), _yaml(root / DEPLOY_CONFIG)
    if config is None or deploy is None:
        problems.add(f"{CONFIG} and {DEPLOY_CONFIG} must both be YAML mappings")
        return None
    if _without_deploy_keys(config) != _without_deploy_keys(deploy):
        problems.add(
            f"{DEPLOY_CONFIG} differs from {CONFIG} outside deployment, api.allowed_hosts "
            "and api.trusted_proxies"
        )
    # Stated, never inferred: a deployment that cannot list a dataset's rows, with the V2
    # gate shut or opened by its one value - compared exactly, as text, so a YAML ``off``
    # (the boolean False), another value or another key is refused.
    stated = deploy.get("deployment")
    if not any(_same(stated, profile) for profile in SUPPORTED_DEPLOYMENTS):
        problems.add(
            f"{DEPLOY_CONFIG} must set deployment to mode public_demo with customer_records "
            "synthetic: a public demo lists generated customers only - with v2 absent, "
            '"off" or public_synthetic, v2_accounts (beside public_synthetic) absent, '
            "generated or saas_history, v2_forecast (beside saas_history) absent, "
            '"off" or shown, and nothing else'
        )
    elif stated.get("v2") == PUBLIC_V2_DEPLOYMENT["v2"]:
        notes.append("deployment profile: the public V2 demo, its gate open")
    # The service's own validation, from this script's checkout (in the image: /app/src).
    sys.path.insert(0, str(ROOT / "src"))
    try:
        from churnsense.config import ApiConfig, ConfigError
    except ImportError as exc:
        problems.add(f"the service's configuration code could not be imported: {exc}")
        return deploy
    finally:
        sys.path.pop(0)
    try:
        api = ApiConfig(**deploy["api"])
    except (ConfigError, TypeError, KeyError) as exc:
        problems.add(f"{DEPLOY_CONFIG} api section is invalid: {exc}")
        return deploy
    if "*" in api.allowed_hosts:
        problems.add(f"{DEPLOY_CONFIG} allows every host ('*')")
    if not public_hosts(deploy):
        problems.add(f"{DEPLOY_CONFIG} names no public host in api.allowed_hosts")
    if not api.trusted_proxies:
        problems.add(f"{DEPLOY_CONFIG} trusts no proxy: every request through Caddy would be 403")
    if not problems:
        notes.append(
            f"deploy config valid: hosts {list(api.allowed_hosts)}, proxies {list(api.trusted_proxies)}"
        )
    return deploy


def check_domain(deploy: dict[str, Any], problems: Problems) -> None:
    for host in public_hosts(deploy):
        if EXAMPLE_HOST.search(host):
            problems.add(
                f"{host} is a documentation domain: set the real one in {DEPLOY_CONFIG} "
                "and deploy/Caddyfile"
            )


# --- the deployment files in the checkout ---------------------------------------------------


def caddy_sites(text: str) -> list[str]:
    """The site addresses of a Caddyfile: each top-level block's label, but the global one."""
    sites, depth = [], 0
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if depth == 0 and line.endswith("{") and line != "{":
            sites.extend(a.strip().rstrip(",") for a in line[:-1].split() if a.strip(","))
        depth += line.count("{") - line.count("}")
    return sites


def check_wiring(root: Path, deploy: dict[str, Any], problems: Problems, notes: list[str]) -> None:
    """compose.yaml and the Caddyfile agree with the deploy config, and expose only Caddy."""
    compose = _yaml(root / "deploy" / "compose.yaml")
    if compose is None:
        problems.add("deploy/compose.yaml is missing or not a YAML mapping")
        return
    if compose.get("include"):
        problems.add(
            "deploy/compose.yaml must not include another file: nothing in it would be checked"
        )
    services = compose.get("services") or {}
    app, caddy = services.get("app") or {}, services.get("caddy") or {}
    if "ports" in app:
        problems.add("deploy/compose.yaml publishes the app's port: only Caddy may")
    if set(app.get("networks") or {}) != {"proxy"}:
        problems.add("the app must join the internal proxy network and nothing else")
    check_nothing_mounted(root, app, problems)
    check_tmpfs(app, problems, notes)
    members = {name for name, s in services.items() if "proxy" in ((s or {}).get("networks") or {})}
    if members != {"app", "caddy"}:
        problems.add(f"only the app and Caddy may join the proxy network, not {sorted(members)}")
    proxy_net = (compose.get("networks") or {}).get("proxy") or {}
    if proxy_net.get("internal") is not True:
        problems.add("the proxy network must be internal")
    try:
        subnet = ipaddress.ip_network(proxy_net["ipam"]["config"][0]["subnet"])
        caddy_ip = ipaddress.ip_address(caddy["networks"]["proxy"]["ipv4_address"])
        app_ip = ipaddress.ip_address(app["networks"]["proxy"]["ipv4_address"])
    except (KeyError, IndexError, TypeError, ValueError):
        problems.add(
            "deploy/compose.yaml must give the proxy network a subnet and both services fixed addresses"
        )
        return
    trusted = [
        ipaddress.ip_network(str(t), strict=False)
        for t in (deploy.get("api") or {}).get("trusted_proxies") or []
    ]
    if caddy_ip not in subnet or not any(caddy_ip in t for t in trusted):
        problems.add("Caddy's address on the proxy network is not the trusted proxy in deploy.yaml")
    if any(app_ip in t for t in trusted):
        problems.add("the app's own address must not be a trusted proxy")
    if any(t.version != subnet.version or not t.subnet_of(subnet) for t in trusted):
        problems.add("a trusted proxy range reaches outside the internal proxy network")
    # The network's gateway is the host: trusting it would let any host process forge headers.
    if any(next(subnet.hosts()) in t for t in trusted if t.version == subnet.version):
        problems.add("the proxy network's gateway (the host) must not be a trusted proxy")

    caddyfile = root / "deploy" / "Caddyfile"
    caddy_text = caddyfile.read_text(encoding="utf-8") if caddyfile.is_file() else ""
    sites = caddy_sites(caddy_text)
    if re.search(r"^\s*trusted_proxies\b", caddy_text, re.MULTILINE):
        problems.add("deploy/Caddyfile must not trust clients' forwarded headers (trusted_proxies)")
    if sorted(sites) != sorted(public_hosts(deploy)):
        problems.add(
            f"deploy/Caddyfile serves {sites} but {DEPLOY_CONFIG} allows {public_hosts(deploy)}"
        )
    check_body_limits(caddy_text, problems, notes)
    if not problems:
        notes.append(
            f"proxy wiring: Caddy {caddy_ip} trusted, app {app_ip} unexposed, site {sites}"
        )


def check_nothing_mounted(root: Path, app: dict[str, Any], problems: Problems) -> None:
    """The app reaches no host path: a public demo holds no dataset, so it mounts nothing.

    Its ``tmpfs`` is memory, not a host path, and stays. Anything that could
    bring a file in from the host - a volume of any kind, another container's
    volumes, a config, a secret, an environment file, or a service definition
    taken from another file - is refused, and so is any mention of the variable
    an earlier layout named the dataset file with. An override file beside
    ``compose.yaml`` is refused too: Compose merges it unasked, and it is not read here.
    """
    for key in ("volumes", "volumes_from", "configs", "secrets", "devices", "env_file", "extends"):
        if app.get(key):
            problems.add(
                f"the app must not declare {key}: a public demo holds no dataset and "
                "reaches no host path"
            )
    for name in COMPOSE_OVERRIDES:
        if (root / "deploy" / name).exists():
            problems.add(f"deploy/{name} would be merged into compose.yaml unchecked: remove it")
    compose = root / "deploy" / "compose.yaml"
    if compose.is_file() and "CHURNSENSE_DATASET" in compose.read_text(encoding="utf-8"):
        problems.add("deploy/compose.yaml names CHURNSENSE_DATASET: no dataset is mounted")


def _tmpfs_bytes(size: str) -> int | None:
    """A tmpfs ``size`` in bytes: a whole number with ``k``, ``m``, ``g`` or no unit."""
    match = _TMPFS_SIZE.fullmatch(size)
    if match is None:
        return None
    return int(match.group(1)) * {"": 1, "k": 1 << 10, "m": 1 << 20, "g": 1 << 30}[match.group(2)]


def check_tmpfs(app: dict[str, Any], problems: Problems, notes: list[str]) -> None:
    """The app's memory, and no other writable place: ``/tmp`` and the workspaces' tmpfs.

    Written as Compose's short form, ``<path>:<options>``, one list entry each. The
    workspaces' mount is exactly ``WORKSPACE_ROOT`` (``public_storage`` refuses any other
    place, and a tmpfs over a parent would hide it), states exactly a size of at least
    ``WORKSPACE_WORST_BYTES``, the image user's uid and gid, mode 0700, ``nosuid``,
    ``nodev`` and ``noexec`` - and nothing else, so no ``exec``, ``suid`` or ``dev``.
    """
    entries = app.get("tmpfs")
    if not isinstance(entries, list) or not all(isinstance(e, str) for e in entries):
        problems.add("the app's tmpfs must be a list of '<path>:<options>' entries")
        return
    mounts: dict[str, list[str]] = {}
    for entry in entries:
        target, _, options = entry.partition(":")
        if target in mounts:
            problems.add(f"the app mounts two tmpfs at {target}")
        mounts[target] = options.split(",") if options else []
    if set(mounts) != {SPOOL, WORKSPACE_ROOT}:
        problems.add(
            f"the app's tmpfs mounts must be exactly {SPOOL} and {WORKSPACE_ROOT}, "
            f"not {sorted(mounts)}"
        )
    options = mounts.get(WORKSPACE_ROOT)
    if options is None:
        return
    flags = {option for option in options if "=" not in option}
    values = dict(option.split("=", 1) for option in options if "=" in option)
    if len(values) + len(flags) != len(options):
        problems.add(f"the {WORKSPACE_ROOT} tmpfs states an option twice")
    if flags != WORKSPACE_FLAGS or set(values) != {"size", *WORKSPACE_VALUES}:
        problems.add(
            f"the {WORKSPACE_ROOT} tmpfs must state exactly size, uid, gid, mode, "
            "nosuid, nodev and noexec"
        )
    for key, expected in WORKSPACE_VALUES.items():
        if key in values and values[key] != expected:
            problems.add(f"the {WORKSPACE_ROOT} tmpfs must have {key}={expected}")
    size = _tmpfs_bytes(values.get("size", ""))
    if size is None:
        problems.add(f"the {WORKSPACE_ROOT} tmpfs must state its size (k, m or g)")
    elif size < WORKSPACE_WORST_BYTES:
        problems.add(
            f"the {WORKSPACE_ROOT} tmpfs is smaller than the public workspaces can fill "
            f"({WORKSPACE_WORST_BYTES} bytes)"
        )
    elif not problems:
        notes.append(f"workspace tmpfs: {size >> 20} MiB for at most {WORKSPACE_WORST_BYTES >> 20}")


def _matcher_paths(text: str, head: str) -> list[list[str]]:
    """The paths of every Caddyfile line that starts with ``head``, comments dropped."""
    found = []
    for raw in text.splitlines():
        words = raw.split("#", 1)[0].split()
        if words[: len(head.split())] == head.split():
            found.append(words[len(head.split()) :])
    return found


def check_body_limits(caddy: str, problems: Problems, notes: list[str]) -> None:
    """Caddy's body limits by path, as the app's: the upload paths ``UPLOAD_BODY``, every
    other path ``SMALL_BODY``; the two matchers name the same paths, exactly
    ``UPLOAD_PATHS``; and a whole body must arrive within ``READ_BODY``."""
    upload, other = _matcher_paths(caddy, "@upload path"), _matcher_paths(caddy, "@other not path")
    if len(upload) != 1 or len(other) != 1:
        problems.add("deploy/Caddyfile must define @upload and @other once each")
    elif set(upload[0]) != UPLOAD_PATHS or set(other[0]) != UPLOAD_PATHS:
        problems.add(
            f"deploy/Caddyfile's @upload and @other must both name exactly {sorted(UPLOAD_PATHS)}"
        )
    directives = re.findall(r"^\s*request_body\b", caddy, re.M)
    limits = re.findall(r"^\s*request_body\s+(\S+)\s*\{\s*max_size\s+(\S+)\s*\}", caddy, re.M)
    if len(directives) != 2 or sorted(limits) != sorted(
        [("@upload", UPLOAD_BODY), ("@other", SMALL_BODY)]
    ):
        problems.add(
            f"deploy/Caddyfile must limit bodies with exactly request_body @upload "
            f"{UPLOAD_BODY} and request_body @other {SMALL_BODY}"
        )
    if not re.search(rf"^\s*read_body\s+{READ_BODY}\s*$", caddy, re.M):
        problems.add(f"deploy/Caddyfile must allow a whole body read_body {READ_BODY}")
    if not problems:
        notes.append(f"Caddy body limits: {len(UPLOAD_PATHS)} upload paths")


def _from_images(dockerfile: str) -> list[str]:
    """The external images a Dockerfile builds from (stage names are not images)."""
    stages: set[str] = set()
    images: list[str] = []
    for line in dockerfile.replace("\\\n", " ").splitlines():
        words = line.split()
        if not words or words[0].upper() != "FROM":
            continue
        args = [w for w in words[1:] if not w.startswith("--")]
        if not args:
            continue
        if args[0].lower() not in stages:
            images.append(args[0])
        if len(args) >= 3 and args[1].upper() == "AS":
            stages.add(args[2].lower())
    return images


def check_images(root: Path, problems: Problems, notes: list[str]) -> None:
    """Every external image - each FROM, and Caddy in compose - is pinned by version and digest."""
    dockerfile = root / "Dockerfile"
    images = (
        [("Dockerfile", ref) for ref in _from_images(dockerfile.read_text(encoding="utf-8"))]
        if dockerfile.is_file()
        else []
    )
    if not images:
        problems.add("Dockerfile names no base image")
    compose = _yaml(root / "deploy" / "compose.yaml") or {}
    for name, service in (compose.get("services") or {}).items():
        ref = str((service or {}).get("image", ""))
        if ref.startswith("${"):
            continue  # the app's own image, chosen by the operator by tag
        images.append((f"compose service {name}", ref))
    for where, ref in images:
        if not PINNED_IMAGE.fullmatch(ref):
            problems.add(f"{where}: {ref!r} is not pinned as name:version@sha256:<64 hex>")
    if not problems:
        notes.append(f"{len(images)} external images pinned by digest")


def check_dockerignore(root: Path, problems: Problems) -> None:
    """.dockerignore excludes everything, then re-includes exactly ``DOCKER_CONTEXT``."""
    path = root / ".dockerignore"
    if not path.is_file():
        problems.add(".dockerignore is missing")
        return
    rules = [
        line.strip()
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    if not rules or rules[0] != "*":
        problems.add(".dockerignore must start by excluding everything ('*')")
    included = {rule[1:] for rule in rules if rule.startswith("!")}
    if included != DOCKER_CONTEXT:
        extra, absent = sorted(included - DOCKER_CONTEXT), sorted(DOCKER_CONTEXT - included)
        problems.add(
            f".dockerignore re-includes {extra or 'nothing extra'}, lacks {absent or 'nothing'}"
        )
    # A later rule wins: each exclusion must come after every rule that lets it back in
    # (``!frontend/`` lets ``frontend/dist`` in), and after the ``*`` it refines.
    for excluded in DOCKER_EXCLUDED:
        reopened = [
            n
            for n, rule in enumerate(rules)
            if rule.startswith("!")
            and (
                excluded == rule[1:].rstrip("/") or excluded.startswith(rule[1:].rstrip("/") + "/")
            )
        ]
        after = max(reopened, default=0)
        if not any(rule == excluded and n > after for n, rule in enumerate(rules)):
            problems.add(
                f".dockerignore must exclude {excluded} after its re-includes: a build made "
                "on the host must never enter the image"
            )


# --- the image ---------------------------------------------------------------------------


def _files(root: Path) -> Iterator[Path]:
    for path in sorted(root.rglob("*")):
        if path.is_file() or path.is_symlink():
            yield path.relative_to(root)


def _hashes_to(path: Path, digest: str) -> bool:
    """Whether ``path`` is a readable file with this SHA-256 (a dangling link is not)."""
    try:
        return path.is_file() and sha256_of(path) == digest
    except OSError:
        return False


def check_image(root: Path, problems: Problems, notes: list[str]) -> None:
    """The source and front end are there, and nothing else is."""
    for module in MODULES:
        if not (root / module).is_file():
            problems.add(f"missing: {module}")
    check_bundles(root, problems, notes)
    # The dataset's own file name, wherever a copy of it might be put - and its
    # own bytes, whatever a copy of it might be called.
    dataset = (_yaml(root / CONFIG) or {}).get("dataset") or {}
    dataset_name, pinned = dataset.get("filename"), dataset.get("sha256")
    count = 0
    for rel in _files(root):
        count += 1
        parts, name = rel.parts, rel.as_posix()
        if parts[0] not in IMAGE_TOP_LEVEL:
            problems.add(f"unexpected in the image: {name}")
        elif _HEX64.fullmatch(str(pinned)) and _hashes_to(root / rel, pinned):
            problems.add(f"forbidden in the image: {name} is the pinned dataset")
        elif (
            FORBIDDEN_PARTS.intersection(parts)
            or rel.name in FORBIDDEN_NAMES
            or rel.name == dataset_name
            or any(part.endswith(FORBIDDEN_PART_SUFFIXES) for part in parts)
            or rel.name.startswith(".env")
            or rel.name.endswith(FORBIDDEN_SUFFIXES)
        ):
            problems.add(f"forbidden in the image: {name}")
        elif parts[0] in EXACT_FOLDERS and name not in EXACT_FOLDERS[parts[0]]:
            problems.add(f"not needed at runtime, so not allowed in the image: {name}")
        elif parts[0] == "frontend" and not _bundle_file(parts[1:]):
            problems.add(
                f"only the two built front ends belong in the image, and only what the "
                f"service serves of them: {name}"
            )
    notes.append(f"image layout: {count} files checked")


def _bundle_file(parts: tuple[str, ...]) -> bool:
    """Whether ``frontend/<parts>`` is a file of a build the service serves, by its place."""
    if len(parts) < 2 or parts[0] not in FRONTEND_BUNDLES:
        return False
    inside = parts[1:]
    if len(inside) == 1:
        return inside[0] in BUNDLE_FILES
    return (
        len(inside) == 2
        and inside[0] == "assets"
        and BUNDLE_ASSET.fullmatch(inside[1]) is not None
        and Path(inside[1]).suffix in BUNDLE_ASSET_SUFFIXES
    )


def _code(bundle: Path) -> list[str]:
    """The text of every script of a build."""
    folder = bundle / "assets"
    if not folder.is_dir():
        return []
    texts = []
    for chunk in sorted(folder.glob("*.js")):
        try:
            texts.append(chunk.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            texts.append("")
    return texts


def check_bundles(root: Path, problems: Problems, notes: list[str]) -> None:
    """Both builds are there, whole, and each is its own profile's.

    The default build makes no V2 request; the public V2 build makes the public demo's
    session request and holds no word that is true of the local V2 Preview only - so the
    local Preview's build, or the default build, copied into the public folder is refused,
    and so is either build in the other's place. What else each may hold is checked with
    the image's layout (``_bundle_file``).
    """
    for name in FRONTEND_BUNDLES:
        bundle = root / "frontend" / name
        if (
            not (bundle / "index.html").is_file()
            or (bundle / "index.html").is_symlink()
            or not _code(bundle)
        ):
            problems.add(
                f"missing: the built front end frontend/{name} (its index.html and assets)"
            )
    default, public = (_code(root / "frontend" / name) for name in FRONTEND_BUNDLES)
    if default and any(marker in text for text in default for marker in V2_REQUESTS):
        problems.add(f"frontend/{DEFAULT_BUNDLE} makes V2 requests: it is not the default build")
    if public and not all(any(marker in text for text in public) for marker in PUBLIC_V2_MARKERS):
        problems.add(f"frontend/{PUBLIC_V2_BUNDLE} is not the public V2 build: it has no session")
    if public and any(marker in text for text in public for marker in LOCAL_PREVIEW_MARKERS):
        problems.add(
            f"frontend/{PUBLIC_V2_BUNDLE} holds the local V2 Preview's words: it is not the "
            "public V2 build"
        )
    if not problems:
        notes.append("front ends: the default build and the public V2 build, each its own")


#: The page's own line that names the V2.5 releases its build opens (``vite.config.ts``).
_RELEASES = re.compile(r'<meta name="churnsense:releases" content="([^"]*)"')
#: The release whose pages speak of the generated history.
HISTORY_RELEASE = "2"
#: The release whose pages show the forecast.
FORECAST_RELEASE = "4"


def check_accounts(
    root: Path, deploy: dict[str, Any], problems: Problems, notes: list[str]
) -> None:
    """The accounts the server shows are those the front end speaks of, and their file is whole.

    The server names them (``deployment.v2_accounts``) and the front end was built for them
    (release 2), in two places: a deployment that changed one alone would show weekly averages
    under the words of 30 days, or the other way round. So it is with the forecast
    (``deployment.v2_forecast``, release 4).
    """
    stated = deploy.get("deployment")
    named_accounts = stated.get("v2_accounts") if isinstance(stated, dict) else None
    shown = named_accounts == HISTORY_DEPLOYMENT["v2_accounts"]
    forecast = _same(stated, FORECAST_DEPLOYMENT)
    page = root / "frontend" / PUBLIC_V2_BUNDLE / "index.html"
    if page.is_file():
        named = _RELEASES.search(page.read_text(encoding="utf-8", errors="replace"))
        opened = named[1].split(",") if named is not None else []
        built = HISTORY_RELEASE in opened
        if built is not shown:
            problems.add(
                f"frontend/{PUBLIC_V2_BUNDLE} was built {'with' if built else 'without'} release "
                f"{HISTORY_RELEASE}, but {DEPLOY_CONFIG} "
                f"{'names' if shown else 'does not name'} its accounts (deployment.v2_accounts: "
                "saas_history): open both, or neither"
            )
        if (FORECAST_RELEASE in opened) is not forecast:
            problems.add(
                f"frontend/{PUBLIC_V2_BUNDLE} was built {'without' if forecast else 'with'} "
                f"release {FORECAST_RELEASE}, but {DEPLOY_CONFIG} "
                f"{'shows' if forecast else 'does not show'} the forecast "
                "(deployment.v2_forecast: shown): open both, or neither"
            )
    path = root / SITE_DATA
    if not shown:
        if path.exists() or path.is_symlink():
            problems.add(f"{SITE_DATA} is in the image, but {DEPLOY_CONFIG} shows other accounts")
        return
    if path.is_symlink():
        problems.add(f"{SITE_DATA} must be a file, not a link")
        return
    sys.path.insert(0, str(ROOT / "src"))
    try:
        from churnsense.saas_site import identity
    except ImportError as exc:
        problems.add(f"the generated history's own check could not be imported: {exc}")
        return
    finally:
        sys.path.pop(0)
    try:
        holds = identity.check(path)
    except identity.SiteMismatch as exc:
        problems.add(f"{SITE_DATA}: {exc}")
        return
    notes.append(f"generated history: {holds[:12]}")


# --- the interpreter: no package installer -------------------------------------------------

#: The installer the image needs for its build only: it installs the hash-locked lock
#: and checks it, and leaves in the same layer (the Dockerfile, docs/DEPLOYMENT.md §8).
INSTALLER = "pip"


@dataclass(frozen=True)
class Interpreter:
    """Where a Python interpreter finds packages and commands."""

    #: ``sys.path``: every place an import can come from.
    search_path: tuple[str, ...]
    #: The site directories packages are installed into (``purelib``, ``platlib``).
    site_dirs: tuple[str, ...]
    #: The directories on ``PATH``.
    command_dirs: tuple[str, ...]
    #: The standard library, where ``ensurepip`` keeps the wheels it bundles.
    stdlib: str
    #: ``(major, minor)``: the version suffix of the installer's own command.
    version: tuple[int, int]
    find_spec: Callable[[str], object]


def running_interpreter() -> Interpreter:
    """The interpreter running this check: in the build, the image's own Python."""
    paths = sysconfig.get_paths()
    return Interpreter(
        search_path=tuple(sys.path),
        site_dirs=(paths["purelib"], paths["platlib"]),
        command_dirs=tuple(os.environ.get("PATH", "").split(os.pathsep)),
        stdlib=paths["stdlib"],
        version=(sys.version_info.major, sys.version_info.minor),
        find_spec=importlib.util.find_spec,
    )


def check_no_installer(interpreter: Interpreter, problems: Problems, notes: list[str]) -> None:
    """Nothing of the installer is left: no import, no metadata, no files, no command."""
    found = len(problems)
    if interpreter.find_spec(INSTALLER) is not None:
        problems.add(f"{INSTALLER} can still be imported in the image")
    search = [entry for entry in interpreter.search_path if entry]
    for dist in importlib.metadata.distributions(name=INSTALLER, path=search):
        problems.add(
            f"{INSTALLER} {dist.version} is installed (distribution metadata"
            f" under {dist.locate_file('')})"
        )
    for folder in dict.fromkeys(entry for entry in (*interpreter.site_dirs, *search) if entry):
        base = Path(folder)
        if os.path.lexists(base / INSTALLER):
            problems.add(f"the {INSTALLER} package is in the image: {base / INSTALLER}")
        if base.is_dir():
            for pattern in (f"{INSTALLER}-*.dist-info", f"{INSTALLER}-*.egg-info"):
                for left in sorted(base.glob(pattern)):
                    problems.add(f"{INSTALLER}'s metadata is in the image: {left}")
    major, minor = interpreter.version
    commands = (INSTALLER, f"{INSTALLER}{major}", f"{INSTALLER}{major}.{minor}")
    for folder in dict.fromkeys(entry for entry in interpreter.command_dirs if entry):
        for name in commands:
            if os.path.lexists(Path(folder) / name):  # a dangling link counts too
                problems.add(f"a {INSTALLER} command is on PATH: {Path(folder) / name}")
    bundled = Path(interpreter.stdlib) / "ensurepip" / "_bundled"
    if bundled.is_dir():
        for wheel in sorted(bundled.glob(f"{INSTALLER}-*.whl")):
            problems.add(f"ensurepip still bundles a {INSTALLER} wheel: {wheel}")
    if len(problems) == found:
        notes.append("no package installer in the image")


# --- entry point ---------------------------------------------------------------------------


def check_evidence_hash(
    root: Path, expected: str | None, problems: Problems, notes: list[str], *, required: bool
) -> None:
    """The published evidence is exactly the file the build was told it bakes in.

    ``scripts/image_provenance.py`` passes the sha256 of ``artifacts/public_evidence.json``
    as ``EVIDENCE_SHA256``; the image labels it, so an image names the validated bytes it
    holds. In the image the hash is required: a build without it is refused.
    """
    if not expected:
        if required:
            problems.add(
                "the build passes no EVIDENCE_SHA256: build with scripts/image_provenance.py"
            )
        return
    path = root / EVIDENCE
    if not path.is_file():
        return  # check_assets names the missing file
    if not re.fullmatch(r"[0-9a-f]{64}", expected):
        problems.add("EVIDENCE_SHA256 is not a sha256")
        return
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        problems.add(f"{EVIDENCE} is not the file EVIDENCE_SHA256 names")
        return
    notes.append(f"evidence: {expected[:12]}")


def verify(
    root: Path,
    *,
    in_image: bool,
    allow_example_domain: bool = False,
    evidence_sha256: str | None = None,
) -> tuple[Problems, list[str]]:
    problems, notes = Problems(), []
    check_assets(root, problems, notes)
    check_evidence_hash(root, evidence_sha256, problems, notes, required=in_image)
    deploy = check_config(root, problems, notes)
    if deploy is not None and not allow_example_domain:
        check_domain(deploy, problems)
    if in_image:
        check_image(root, problems, notes)
        if deploy is not None:
            check_accounts(root, deploy, problems, notes)
        check_no_installer(running_interpreter(), problems, notes)
    else:
        check_images(root, problems, notes)
        check_dockerignore(root, problems)
        if deploy is not None:
            check_wiring(root, deploy, problems, notes)
    return problems, notes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument(
        "--root", type=Path, default=ROOT, help="bundle root (default: this checkout)"
    )
    parser.add_argument("--in-image", action="store_true", help="check an image's copied files")
    parser.add_argument(
        "--allow-example-domain",
        action="store_true",
        help="accept demo.example.com (a local test build only; never for a real deployment)",
    )
    parser.add_argument(
        "--evidence-sha256",
        default=None,
        help="the sha256 the build labels the published evidence with (required in the image)",
    )
    args = parser.parse_args(argv)
    if not args.root.is_dir():
        parser.error(f"no such directory: {args.root}")
    problems, _notes = verify(
        args.root.resolve(),
        in_image=args.in_image,
        allow_example_domain=args.allow_example_domain,
        evidence_sha256=args.evidence_sha256,
    )
    for problem in problems:
        print(f"PROBLEM: {problem}", file=sys.stderr)
    if problems:
        print(f"deployment bundle NOT ready: {len(problems)} problem(s)", file=sys.stderr)
        return 1
    print(PASSED)
    return 0


if __name__ == "__main__":
    sys.exit(main())
