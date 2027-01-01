# ChurnSense AI - reproducible entry points.
# Every target runs through .venv so results do not depend on an activated shell.

# Interpreter used to CREATE the venv. Override when the default python3 is
# too old: `make setup PYTHON=python3.12`. The project needs >= 3.12 because
# the locked environment pins shap 0.54, scipy 1.18 and contourpy 1.4, which
# all dropped 3.11 — see docs/PROJECT_WALKTHROUGH.md.
PYTHON ?= python3
MIN_PYTHON := 3.12

# Every target that needs .venv reaches it through VENV: without one, make stops with this
# line before it runs anything of that target. A new git worktree has none of its own.
VENV = $(if $(shell test -x .venv/bin/python && echo yes),.venv,$(error No .venv in this folder: run make setup first (make worktree gives a new worktree its own)))
PY = $(VENV)/bin/python
UV = $(VENV)/bin/uv
RUNTIME := .venv-runtime

# Ports for `make app` and `make api`. Override when another server already
# holds one: `make api API_PORT=8001`. The Host allowlist ignores the port.
APP_PORT ?= 8501
API_PORT ?= 8000

# Ports for the local V2 Preview: not the ones above, so it starts beside them.
V2_API_PORT ?= 8010
V2_WEB_PORT ?= 5180

.DEFAULT_GOAL := help
.PHONY: help setup worktree needs-venv setup-runtime check-python lock sbom data eda train explain demo-data saas-history saas-history-measure saas-site saas-forecast-report saas-forecast-check dev cv-evaluate evaluate all test lint format audit app api frontend-install frontend frontend-test v2-preview v2-preview-api v2-preview-reset v2-preview-backup v2-preview-restore v2-preview-build v2-preview-serve e2e clean

help:  ## Show the available targets
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) \
	 | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

# Every file installed is checked against a sha256 in the lock, the build
# backend included: the editable install is built without isolation, from the
# setuptools and wheel the dev lock pins, rather than from an unhashed download.
setup: check-python  ## Create .venv from the hashed dev lock (requirements-dev.txt: runtime + dev and notebook tools)
	$(PYTHON) -m venv .venv
	.venv/bin/python -m pip install --require-hashes -r requirements-dev.txt
	.venv/bin/python -m pip install -e . --no-deps --no-build-isolation
	@echo "Done. Next: make data"

# A worktree shares the repository and nothing that is installed. This one is ready to work in:
# a branch of its own, .venv from the lock and the front end's packages from theirs.
WORKTREE_DIR = $(or $(DIR),$(CURDIR)-$(subst /,-,$(BRANCH)))
FROM ?= origin/main

worktree: check-python  ## Add a git worktree with its own .venv and node_modules (BRANCH=<new branch> [DIR=<folder>] [FROM=origin/main])
	@test -n "$(BRANCH)" || { echo "Name the new branch: make worktree BRANCH=feature/name [DIR=<folder>]"; exit 1; }
	git fetch --quiet origin
	git worktree add --no-track -b "$(BRANCH)" "$(WORKTREE_DIR)" "$(FROM)"
	$(MAKE) -C "$(WORKTREE_DIR)" setup frontend-install
	@echo "Ready: $(WORKTREE_DIR)"

needs-venv:
	@: $(VENV)

# What the pipeline, the API and the dashboard need and nothing else; the
# environment `make sbom` describes. Recreated each time so nothing stale stays.
setup-runtime: check-python  ## Create .venv-runtime from the hashed runtime lock alone (requirements.txt)
	$(PYTHON) -m venv --clear $(RUNTIME)
	$(RUNTIME)/bin/python -m pip install --require-hashes -r requirements.txt
	$(RUNTIME)/bin/python -m pip check

check-python:  ## Verify $(PYTHON) is new enough and the platform is one the lock covers
	@$(PYTHON) -c 'import sys; raise SystemExit(0 if sys.version_info[:2] >= (3, 12) else 1)' \
	  2>/dev/null || { \
	    echo ""; \
	    echo "  '$(PYTHON)' is $$($(PYTHON) -V 2>&1 | cut -d" " -f2), but this project needs >= $(MIN_PYTHON)."; \
	    echo ""; \
	    echo "  Pick a newer interpreter:"; \
	    echo "      make setup PYTHON=python3.12"; \
	    echo ""; \
	    printf "  Found on PATH:"; \
	    for v in 3.12 3.13; do command -v python$$v >/dev/null && printf " python%s" $$v; done; \
	    echo ""; echo ""; \
	    exit 1; \
	  }
	@$(PYTHON) -c 'import platform, sys; raise SystemExit(0 if sys.platform == "linux" or (sys.platform == "darwin" and platform.machine() == "arm64") else 1)' \
	  || { \
	    echo ""; \
	    echo "  The lock covers Linux and macOS on Apple silicon only: see [tool.uv] in pyproject.toml."; \
	    echo ""; \
	    exit 1; \
	  }

# Resolves requirements*.in for every platform in pyproject's [tool.uv]
# environments, pinned and hashed. Existing pins are kept; move one with
# `make lock LOCK_ARGS="--upgrade-package pandas"`. The runtime lock goes first
# because requirements-dev.in is constrained by it.
LOCK = $(UV) pip compile --quiet --universal --generate-hashes --python-version $(MIN_PYTHON)

lock:  ## Resolve requirements*.in into the hashed locks requirements.txt and requirements-dev.txt
	$(LOCK) $(LOCK_ARGS) requirements.in -o requirements.txt
	$(LOCK) $(LOCK_ARGS) requirements-dev.in -o requirements-dev.txt
	@echo "locked: requirements.txt ($$(grep -c '^[a-z0-9]' requirements.txt)), requirements-dev.txt ($$(grep -c '^[a-z0-9]' requirements-dev.txt))"

# CycloneDX JSON of the runtime environment, reproducible (no timestamp or
# random serial) and schema-validated as it is written. CI keeps one per run.
sbom: needs-venv setup-runtime  ## Write sbom.cdx.json, a CycloneDX SBOM of the runtime lock
	$(PY) -m cyclonedx_py environment --pyproject pyproject.toml --mc-type application \
	  --output-reproducible --output-format JSON --output-file sbom.cdx.json $(RUNTIME)/bin/python

data:  ## Download and verify the raw dataset
	$(PY) -m churnsense.data.download

eda:  ## EDA on the training partition: reports/eda_report.md and figures
	$(PY) -m churnsense.eda

train:  ## Select (CV), calibrate and set the threshold (validation); write artifacts/ and reports
	$(PY) -m churnsense.models.train

explain:  ## Compute and cache global SHAP values and their figure
	$(PY) -m churnsense.explainability.shap_explain

# What the public demo serves from, written beside the model: the dataset's
# training and validation aggregates (small groups hidden) and attributions of
# generated customers. Reads what the service reads at every start; fits
# nothing and never reads the test partition's outcomes.
demo-data:  ## Publish the dataset's aggregates and the demo attributions for the public demo
	$(PY) -m churnsense.demo.build

# The generated SaaS history of V2.5 (docs/V2_SAAS_HISTORY.md): about 16,000 accounts in one
# read-only file, for whoever wants the tables: the site reads its own file, made below. Each
# takes a minute or two and about 1 GB of memory.
SAAS_HISTORY = build/saas_history/history.sqlite3

saas-history:  ## Generate the synthetic SaaS history into one file, refused unless its hashes match
	$(PY) -m churnsense.saas_history.store build $(SAAS_HISTORY)

# What the site shows of that history, in one read-only file (deployment.v2_accounts:
# saas_history). The image makes its own; this one is for this machine.
saas-site:  ## Build the file the site reads the generated history from
	$(PY) -m churnsense.saas_site.build site_data/accounts.sqlite3

saas-history-measure:  ## Build that file and measure its size, build time, memory and reads
	$(PY) scripts/measure_saas_history.py $(SAAS_HISTORY)

# The proof of the V2.5 forecast (docs/V2_FORECAST_PROOF.md). The test seeds were opened once;
# `check` runs one again in memory and compares, about a minute and 1 GB of memory for a seed.
saas-forecast-report:  ## Write reports/saas_forecast/proof.md from the stored result of each seed
	$(PY) -m churnsense.saas_forecast.proof report

saas-forecast-check:  ## Run one seed of the proof again and compare it with its stored result (SEED=2001)
	$(PY) -m churnsense.saas_forecast.proof check $(or $(SEED),2001)

# The routine loop. Nothing in it reads the test partition, so it can be run
# as often as development needs.
dev: data eda train explain  ## Full development pipeline; never reads the test partition

# Repeated 5-fold x 10 cross-validation of the whole training procedure on train +
# validation only; no held-out row is selected, scored or summarised, and it writes no artifact, only
# reports/cv_evaluation.{json,md}. Several minutes. CV_ARGS=--compare no-calibration
# adds a paired comparison on the same folds.
cv-evaluate:  ## Repeated CV of the training procedure on train + validation (writes reports/cv_evaluation.*)
	$(PY) -m churnsense.evaluation.crossval $(CV_ARGS)

# The only target that scores the held-out test partition. It refuses unless
# asked explicitly: make evaluate CONFIRM=yes. A working tree gets one release, and the
# project's official one is made only under the procedure in SECURITY.md.
evaluate:  ## FINAL evaluation on the test partition (needs CONFIRM=yes)
	$(PY) -m churnsense.evaluation.report $(if $(filter yes,$(CONFIRM)),--confirm-test-read)

all: dev evaluate  ## dev, then the final evaluation (needs CONFIRM=yes)

test:  ## Run the test suite
	$(PY) -m pytest

lint:  ## Lint with ruff
	$(PY) -m ruff check src app tests scripts
	$(PY) -m ruff format --check src app tests scripts

format:  ## Auto-format and auto-fix with ruff
	$(PY) -m ruff format src app tests scripts
	$(PY) -m ruff check --fix src app tests scripts

audit:  ## Check installed dependencies for known vulnerabilities
	@# --skip-editable: churnsense itself is installed editable and is not on
	@# PyPI, which --strict would report as an un-auditable dependency.
	$(PY) -m pip_audit --skip-editable

# Both servers bind to loopback: neither has authentication, and Streamlit
# otherwise listens on every interface, i.e. to anyone on the same network.
app:  ## Launch the Streamlit dashboard
	$(VENV)/bin/streamlit run app/streamlit_app.py --server.address 127.0.0.1 --server.port $(APP_PORT)

# --no-proxy-headers: the API's loopback check reads the connection's own peer,
# never an address a forwarding header claims.
api:  ## Launch the FastAPI service
	$(VENV)/bin/uvicorn churnsense.api.main:app --host 127.0.0.1 --port $(API_PORT) --reload --no-proxy-headers

# The front end. npm ci installs exactly frontend/package-lock.json (it never
# rewrites it) and leaves node_modules/.package-lock.json behind, so the file
# target below reinstalls only when the lock is newer than the installed tree.
FRONTEND_DEPS := frontend/node_modules/.package-lock.json

$(FRONTEND_DEPS): frontend/package-lock.json
	cd frontend && npm ci

frontend-install:  ## Install the front end from its lock (npm ci), even when it looks current
	cd frontend && npm ci

frontend: $(FRONTEND_DEPS)  ## Build the front end into frontend/dist, which the API serves
	cd frontend && npm run build

frontend-test: $(FRONTEND_DEPS)  ## Type-check, lint, format-check and unit-test the front end
	cd frontend && npm run typecheck && npm run lint && npm run format:check && npm test

# The local V2 Preview (docs/V2_PREVIEW_RUNTIME.md): bound to 127.0.0.1, checked
# before it says it is ready, stopped by Ctrl+C. None of these installs anything:
# what is missing is reported with the command that installs it.
V2_PREVIEW = $(PY) scripts/v2_preview.py
V2_PORTS = --api-port $(V2_API_PORT) --web-port $(V2_WEB_PORT)

v2-preview:  ## Start the local V2 Preview: the API and the Vite dev server (Ctrl+C stops both)
	@$(V2_PREVIEW) dev $(V2_PORTS)

v2-preview-api:  ## Start only the local V2 Preview's API, for v2-preview-serve
	@$(V2_PREVIEW) api $(V2_PORTS)

# Drops the workflow's tasks, outcomes and experiments and writes the demo scenario
# again. The file is the preview's own (CHURNSENSE_V2_WORKFLOW_DB, else .local/v2-workflow);
# without CONFIRM=<that file's exact path, as printed> it only reads what the file holds,
# changing nothing. Never run by another target.
v2-preview-reset:  ## Reset the local V2 workflow file to its demo scenario (CONFIRM=<its path>)
	@$(PY) scripts/v2_workflow_reset.py $(if $(CONFIRM),--confirm "$$CONFIRM",)

# A whole, checked, owner-only copy of the same file, in backups/ beside it (also the export).
v2-preview-backup:  ## Keep a copy of the local V2 workflow file, beside it in backups/
	@$(PY) scripts/v2_workflow_backup.py

# Without COPY it lists the kept copies; without CONFIRM=<the file's path> it changes nothing.
# Confirmed, it keeps a copy of the file as it is, then puts COPY back.
v2-preview-restore:  ## Put a kept copy back (COPY=<the copy> CONFIRM=<the file's path>)
	@$(PY) scripts/v2_workflow_backup.py $(if $(COPY),--restore "$$COPY",--list) $(if $(CONFIRM),--confirm "$$CONFIRM",)

# Into build/v2-preview, never frontend/dist; frontend/vite.config.ts refuses any other pairing.
v2-preview-build:  ## Build the front end with the V2 Preview on, into build/v2-preview
	@$(V2_PREVIEW) check
	cd frontend && npm run build:v2-preview

v2-preview-serve:  ## Serve build/v2-preview locally; needs v2-preview-api running beside it
	@$(V2_PREVIEW) serve $(V2_PORTS)

# The built app against scripts/e2e_server.py: a synthetic book, model and SHAP
# cache in a temporary folder; nothing under data/, artifacts/ or reports/ is
# read or written. Chromium is installed once with
# `cd frontend && npx --no-install playwright install chromium`.
e2e: needs-venv frontend v2-preview-build  ## Browser tests of the built app against a synthetic book and model
	cd frontend && npx --no-install playwright test

clean:  ## Remove generated artifacts, reports and caches (raw data is kept)
	rm -rf artifacts/* reports/figures/* .pytest_cache .ruff_cache
	rm -f reports/*.md reports/*.json reports/*.csv sbom.cdx.json
	find . -name __pycache__ -type d -prune -exec rm -rf {} +
	@mkdir -p artifacts reports/figures && touch artifacts/.gitkeep reports/figures/.gitkeep
	@echo "Cleaned. data/raw was left untouched."
