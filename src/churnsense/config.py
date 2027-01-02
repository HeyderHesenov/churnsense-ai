"""Typed access to ``configs/config.yaml``.

Why dataclasses and not pydantic: this file is committed, trusted input. The
value of validation here is catching *our own* typos, which frozen dataclasses
already do via ``TypeError`` on construction. Pydantic is reserved for the API,
where the input is untrusted and the error messages are part of the contract.

Paths are resolved against the repository root, so every command works
regardless of the directory it is invoked from.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Any

import yaml

from churnsense.exceptions import ConfigError
from churnsense.hosts import allowed_host_entry
from churnsense.proxies import trusted_network

if TYPE_CHECKING:
    from numpy.typing import NDArray

#: Columns in the raw data contract, ``len(schema.RAW_COLUMNS)``. Written out
#: so the config layer does not import the data layer (and pandas with it);
#: tests/test_config.py asserts the two agree.
CONTRACT_WIDTH = 21

#: Loopback names only: what `make app` and `make api` bind to.
DEFAULT_ALLOWED_HOSTS: tuple[str, ...] = ("localhost", "127.0.0.1")

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_PATH = PROJECT_ROOT / "configs" / "config.yaml"


@dataclass(frozen=True, slots=True)
class Paths:
    raw_dir: Path
    interim_dir: Path
    processed_dir: Path
    artifacts_dir: Path
    reports_dir: Path
    figures_dir: Path

    @property
    def model_file(self) -> Path:
        return self.artifacts_dir / "model.joblib"

    @property
    def model_meta_file(self) -> Path:
        return self.artifacts_dir / "model_meta.json"

    @property
    def shap_cache_file(self) -> Path:
        return self.artifacts_dir / "shap_global.json"

    @property
    def public_evidence_file(self) -> Path:
        """The dataset's published aggregates; see ``churnsense.evidence``."""
        return self.artifacts_dir / "public_evidence.json"

    @property
    def demo_explanations_file(self) -> Path:
        """Attributions of generated demo customers; see ``churnsense.demo.build``."""
        return self.artifacts_dir / "demo_explanations.json"

    def ensure(self) -> None:
        """Create every output directory. Never touches the raw data directory."""
        for d in (
            self.interim_dir,
            self.processed_dir,
            self.artifacts_dir,
            self.reports_dir,
            self.figures_dir,
        ):
            d.mkdir(parents=True, exist_ok=True)


@dataclass(frozen=True, slots=True)
class Dataset:
    filename: str
    url: str
    expected_rows: int
    sha256: str | None = None


@dataclass(frozen=True, slots=True)
class Split:
    test_size: float
    validation_size: float
    stratify: bool = True

    def __post_init__(self) -> None:
        if not 0 < self.test_size < 1 or not 0 < self.validation_size < 1:
            raise ConfigError("split sizes must each be strictly between 0 and 1")
        if self.test_size + self.validation_size >= 0.9:
            raise ConfigError(
                f"test_size + validation_size = {self.test_size + self.validation_size:.2f} "
                "leaves too little training data"
            )

    @property
    def train_size(self) -> float:
        return 1.0 - self.test_size - self.validation_size


@dataclass(frozen=True, slots=True)
class Features:
    drop_columns: tuple[str, ...]
    include_total_charges: bool = True


@dataclass(frozen=True, slots=True)
class Training:
    cv_folds: int
    scoring: str
    n_jobs: int
    grids: dict[str, dict[str, list[Any]]] = field(default_factory=dict)
    calibration: dict[str, Any] = field(default_factory=dict)

    @property
    def calibration_enabled(self) -> bool:
        return bool(self.calibration.get("enabled", False))


@dataclass(frozen=True, slots=True)
class RiskBand:
    name: str
    min: float
    max: float


@dataclass(frozen=True, slots=True)
class Business:
    """Retention-economics assumptions. Not estimated from the dataset.

    The dataset records no campaign outcomes, so ``offer_success_rate`` in
    particular is a business input. Anything computed from these fields is a
    simulation and must be labelled as such wherever it is displayed.
    """

    currency: str
    retention_offer_cost: float
    offer_success_rate: float
    expected_horizon_months: int
    gross_margin: float

    def __post_init__(self) -> None:
        if not 0 <= self.offer_success_rate <= 1:
            raise ConfigError("offer_success_rate must be a probability in [0, 1]")
        if not 0 <= self.gross_margin <= 1:
            raise ConfigError("gross_margin must be a fraction in [0, 1]")
        if self.retention_offer_cost < 0 or self.expected_horizon_months <= 0:
            raise ConfigError("offer cost must be >= 0 and the horizon must be >= 1 month")

    def customer_value(self, monthly_charges: float | NDArray) -> float | NDArray:
        """Margin a retained customer is assumed to generate over the horizon.

        Element-wise on an array of monthly charges.
        """
        return monthly_charges * self.expected_horizon_months * self.gross_margin


@dataclass(frozen=True, slots=True)
class RateLimit:
    """A token bucket: up to ``burst`` requests at once, then one per ``per_seconds``."""

    burst: int
    per_seconds: float

    def __post_init__(self) -> None:
        if not isinstance(self.burst, int) or isinstance(self.burst, bool) or self.burst < 1:
            raise ConfigError("a rate limit's burst must be a whole number of at least 1")
        if isinstance(self.per_seconds, bool) or not (
            isinstance(self.per_seconds, int | float) and self.per_seconds > 0
        ):
            raise ConfigError("a rate limit's per_seconds must be a positive number")


#: The groups of expensive endpoints the API throttles, and their default budgets.
DEFAULT_RATE_LIMITS: tuple[tuple[str, RateLimit], ...] = (
    ("explain", RateLimit(burst=10, per_seconds=2.0)),
    ("batch", RateLimit(burst=5, per_seconds=6.0)),
    # A page's worth of filtering, sorting or slider moves at once, then two a second.
    ("query", RateLimit(burst=30, per_seconds=0.5)),
    ("predict", RateLimit(burst=20, per_seconds=0.5)),
    # A whole CSV of the book: a few, then one every ten seconds.
    ("export", RateLimit(burst=3, per_seconds=10.0)),
)


@dataclass(frozen=True, slots=True)
class ApiConfig:
    """What the API and the dashboard accept: upload limits and host names."""

    max_batch_rows: int
    max_upload_bytes: int
    # Defaulted so a config written before these settings existed still loads.
    max_upload_columns: int = 1000
    # Host headers the API and the dashboard answer to; see churnsense.hosts.
    allowed_hosts: tuple[str, ...] = DEFAULT_ALLOWED_HOSTS
    # Per-client budgets for the expensive endpoints; see churnsense.api.middleware.
    # YAML gives a mapping; a frozen config holds (name, RateLimit) pairs.
    rate_limits: tuple[tuple[str, RateLimit], ...] = DEFAULT_RATE_LIMITS
    # Reverse proxies whose forwarded headers are believed; see churnsense.proxies.
    # Empty: nobody's are, and only this machine is answered (the local default).
    trusted_proxies: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        # YAML gives a list; a frozen config holds a tuple. A bare string would
        # become a tuple of its letters, so it is refused rather than converted.
        if isinstance(self.allowed_hosts, str):
            raise ConfigError("allowed_hosts must be a list of host names")
        if not self.allowed_hosts or not all(isinstance(h, str) for h in self.allowed_hosts):
            raise ConfigError("allowed_hosts must list at least one host name (or '*')")
        # Normalised the way a Host header is, so an entry like localhost:8501
        # matches; one that never could (a URL, a wildcard) is refused here.
        try:
            names = tuple(dict.fromkeys(allowed_host_entry(h) for h in self.allowed_hosts))
        except ValueError as exc:
            raise ConfigError(f"allowed_hosts: {exc}") from exc
        object.__setattr__(self, "allowed_hosts", names)
        object.__setattr__(self, "rate_limits", _rate_limits(self.rate_limits))
        object.__setattr__(self, "trusted_proxies", _trusted_proxies(self.trusted_proxies))
        limits = (self.max_batch_rows, self.max_upload_bytes, self.max_upload_columns)
        if not all(isinstance(v, int) and not isinstance(v, bool) and v >= 1 for v in limits):
            raise ConfigError("api upload limits must each be a whole number of at least 1")
        # Below the raw contract's width the project's own template is refused.
        if self.max_upload_columns < CONTRACT_WIDTH:
            raise ConfigError(
                f"max_upload_columns must be at least {CONTRACT_WIDTH}, the width of the "
                "raw data contract"
            )


#: Where the service runs. ``public_demo`` is the deployed, unauthenticated demo.
DEPLOYMENT_MODES: tuple[str, ...] = ("local", "public_demo")
#: Whose rows a customer listing holds: the dataset's, or generated demo customers'.
CUSTOMER_RECORDS: tuple[str, ...] = ("dataset", "synthetic")
#: Whether the deployment serves the V2 workspace to the public: ``off``, or
#: ``public_synthetic`` - only in a public demo of generated customers.
V2_MODES: tuple[str, ...] = ("off", "public_synthetic")
#: The accounts the V2 workspace shows (``churnsense.workspace.accounts``).
V2_ACCOUNTS: tuple[str, ...] = ("generated", "saas_history")
#: Whether the V2 workspace answers about the forecast (``churnsense.workspace.forecast_api``).
V2_FORECAST: tuple[str, ...] = ("off", "shown")
#: The keys a ``deployment`` section may set.
DEPLOYMENT_KEYS: tuple[str, ...] = (
    "mode",
    "customer_records",
    "v2",
    "v2_accounts",
    "v2_forecast",
)


@dataclass(frozen=True, slots=True)
class Deployment:
    """Where the service runs, which customers it may list, and whether it serves V2.

    The data-source policy is its own setting, read from nothing else - not from
    the host names, not from the proxies. The one rule between the first two: a
    public demo lists generated customers only, so the combination that would
    put the dataset's rows in front of anonymous visitors does not load.

    ``v2`` is off unless stated, and ``public_synthetic`` loads only beside
    ``mode: public_demo`` and ``customer_records: synthetic``: the public V2
    workspace is never a local deployment's, and never one of the dataset's rows.
    The local V2 preview has switches of its own (``churnsense.workspace.api``),
    which this setting neither reads nor turns on.

    ``v2_accounts`` is which synthetic accounts V2 shows, there or in the local preview: the
    500 ``generated`` ones unless stated, or the ``saas_history``. A public deployment that
    does not serve V2 may not name the second, because nothing would show it.

    ``v2_forecast`` is off unless stated. ``shown`` adds the forecast's addresses, and only of
    the ``saas_history``: the generated accounts have no history to learn from.
    """

    mode: str = "local"
    customer_records: str = "dataset"
    v2: str = "off"
    v2_accounts: str = "generated"
    v2_forecast: str = "off"

    def __post_init__(self) -> None:
        # Compared as text only: YAML reads a bare ``yes`` as a boolean.
        if not isinstance(self.mode, str) or self.mode not in DEPLOYMENT_MODES:
            raise ConfigError(f"deployment.mode must be one of {list(DEPLOYMENT_MODES)}")
        if (
            not isinstance(self.customer_records, str)
            or self.customer_records not in CUSTOMER_RECORDS
        ):
            raise ConfigError(
                f"deployment.customer_records must be one of {list(CUSTOMER_RECORDS)}"
            )
        if self.mode == "public_demo" and self.customer_records != "synthetic":
            raise ConfigError(
                "a public demo lists synthetic customer records only: set "
                "deployment.customer_records to synthetic"
            )
        # Text only: YAML reads a bare off as the boolean False, so it is written "off".
        if not isinstance(self.v2, str) or self.v2 not in V2_MODES:
            raise ConfigError(
                f'deployment.v2 must be one of {list(V2_MODES)}, as text (quote "off")'
            )
        if self.v2 == "public_synthetic" and not (self.public and self.synthetic):
            raise ConfigError(
                "deployment.v2 public_synthetic is served only by a public demo of synthetic "
                "customer records: set deployment.mode to public_demo and "
                "deployment.customer_records to synthetic, or deployment.v2 to off"
            )
        if not isinstance(self.v2_accounts, str) or self.v2_accounts not in V2_ACCOUNTS:
            raise ConfigError(f"deployment.v2_accounts must be one of {list(V2_ACCOUNTS)}")
        if self.v2_accounts != "generated" and self.public and self.v2 == "off":
            raise ConfigError(
                "deployment.v2_accounts names accounts only V2 shows: set deployment.v2 to "
                "public_synthetic, or leave it out"
            )
        if not isinstance(self.v2_forecast, str) or self.v2_forecast not in V2_FORECAST:
            raise ConfigError(
                f'deployment.v2_forecast must be one of {list(V2_FORECAST)}, as text (quote "off")'
            )
        if self.v2_forecast == "shown" and self.v2_accounts != "saas_history":
            raise ConfigError(
                "deployment.v2_forecast shown is a forecast of the generated history: set "
                "deployment.v2_accounts to saas_history, or leave it out"
            )

    @property
    def synthetic(self) -> bool:
        """Whether the customers listed are generated, and the dataset is never opened."""
        return self.customer_records == "synthetic"

    @property
    def public(self) -> bool:
        return self.mode == "public_demo"


def _deployment(given: object) -> Deployment:
    """The configured deployment; a config written before the setting existed is local."""
    if given is None:
        return Deployment()
    if not isinstance(given, dict):
        raise ConfigError(f"deployment must map {', '.join(DEPLOYMENT_KEYS)} to their values")
    if unknown := sorted(set(given) - set(DEPLOYMENT_KEYS)):
        raise ConfigError(f"deployment may only set {', '.join(DEPLOYMENT_KEYS)}, not {unknown}")
    return Deployment(**given)


def _trusted_proxies(given: object) -> tuple[str, ...]:
    """Configured proxy addresses, normalised and checked; see ``churnsense.proxies``."""
    # A bare string would become a tuple of its characters, so it is refused.
    if isinstance(given, str) or not isinstance(given, tuple | list):
        raise ConfigError("trusted_proxies must be a list of IP addresses or ranges")
    try:
        return tuple(dict.fromkeys(trusted_network(entry) for entry in given))
    except ValueError as exc:
        raise ConfigError(f"trusted_proxies: {exc}") from exc


def _rate_limits(given: object) -> tuple[tuple[str, RateLimit], ...]:
    """Configured budgets laid over the defaults, as (name, RateLimit) pairs in default order."""
    if isinstance(given, dict):
        entries = list(given.items())
    elif isinstance(given, tuple | list):
        entries = list(given)
    else:
        raise ConfigError("rate_limits must map budget names to {burst, per_seconds}")
    budgets = dict(DEFAULT_RATE_LIMITS)
    for entry in entries:
        if not (isinstance(entry, tuple | list) and len(entry) == 2):
            raise ConfigError("rate_limits must map budget names to {burst, per_seconds}")
        name, rule = entry
        if name not in budgets:
            raise ConfigError(f"rate_limits may only set {sorted(budgets)}, not {name!r}")
        try:
            budgets[name] = rule if isinstance(rule, RateLimit) else RateLimit(**rule)
        except TypeError as exc:
            raise ConfigError(f"rate_limits.{name}: {exc}") from exc
    return tuple(budgets.items())


@dataclass(frozen=True, slots=True)
class Config:
    name: str
    random_seed: int
    paths: Paths
    dataset: Dataset
    split: Split
    features: Features
    training: Training
    risk_bands: tuple[RiskBand, ...]
    business: Business
    api: ApiConfig
    log_level: str
    log_format: str
    # Defaulted so a config written before the setting existed still loads, as local.
    deployment: Deployment = Deployment()

    @property
    def raw_data_file(self) -> Path:
        return self.paths.raw_dir / self.dataset.filename


def _build(raw: dict[str, Any], root: Path) -> Config:
    try:
        paths = Paths(**{k: root / v for k, v in raw["paths"].items()})
        return Config(
            name=raw["project"]["name"],
            random_seed=int(raw["project"]["random_seed"]),
            paths=paths,
            dataset=Dataset(**raw["dataset"]),
            split=Split(**raw["split"]),
            features=Features(
                drop_columns=tuple(raw["features"]["drop_columns"]),
                include_total_charges=raw["features"]["include_total_charges"],
            ),
            training=Training(**raw["training"]),
            risk_bands=tuple(RiskBand(**b) for b in raw["risk_bands"]),
            business=Business(**raw["business"]),
            api=ApiConfig(**raw["api"]),
            log_level=raw["logging"]["level"],
            log_format=raw["logging"]["format"],
            deployment=_deployment(raw.get("deployment")),
        )
    except ConfigError:
        raise
    except (KeyError, TypeError, ValueError) as exc:
        raise ConfigError(f"invalid configuration: {exc}") from exc


@lru_cache(maxsize=4)
def load_config(path: str | Path | None = None) -> Config:
    """Load and validate the configuration.

    Cached, so the many modules that need config do not re-read and re-validate
    the file. ``CHURNSENSE_CONFIG`` overrides the default location.
    """
    cfg_path = Path(path or os.getenv("CHURNSENSE_CONFIG") or DEFAULT_CONFIG_PATH)
    if not cfg_path.is_absolute():
        cfg_path = PROJECT_ROOT / cfg_path
    if not cfg_path.is_file():
        raise ConfigError(f"configuration file not found: {cfg_path}")

    try:
        raw = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as exc:
        # e.g. an unquoted * in a list, which YAML reads as an alias.
        raise ConfigError(f"configuration file could not be parsed: {cfg_path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ConfigError(f"configuration file is not a YAML mapping: {cfg_path}")
    return _build(raw, PROJECT_ROOT)
