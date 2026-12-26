# ChurnSense AI — Customer Retention Intelligence Platform

[![CI](https://github.com/HeyderHesenov/churnsense-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/HeyderHesenov/churnsense-ai/actions/workflows/ci.yml)
![Python 3.12 | 3.13](https://img.shields.io/badge/python-3.12%20%7C%203.13-3776AB)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688)
![React + TypeScript](https://img.shields.io/badge/front%20end-React%20%2B%20TypeScript-3178C6)
![scikit-learn + SHAP](https://img.shields.io/badge/ML-scikit--learn%20%2B%20SHAP-F7931E)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**A portfolio project in two separate parts: a calibrated machine-learning churn model with
SHAP explanations (V1), and a local, rules-based retention workbench prototype on synthetic
SaaS accounts (V2).**

**V1: machine-learning churn prediction** on the public IBM Telco dataset

- Calibrated churn probabilities from one served model, through one inference path.
- Threshold economics: a cut-off chosen on validation, and a simulator whose monetary
  figures are simulations under assumptions the analyst sets.
- SHAP explanations of the served model, per customer and overall.
- FastAPI service, React front end, a local Streamlit dashboard and batch CSV scoring.

**V2: rules-based retention workbench**, a local preview on synthetic data

- Portfolio overview, a prioritised account list and an account-level review, over 500
  generated SaaS accounts.
- Transparent rules, not a model: **no churn probability is computed**; each signal shows the
  observed value and the rule that raised it.
- Stateless CSV validation and preview in the Data Hub: a file is checked and discarded,
  never imported or stored.
- Runs on your own machine only. No authentication, no managed database, no persistent
  customer-data storage; not a production or multi-tenant SaaS, and never for real customer
  data.
- The later workflow steps run locally too, behind their own switch: the Action Center
  proposes and tracks human-approved retention tasks, and Impact & Experiments records
  outcomes and describes experiments by assigned arm, in a local SQLite file with one
  fictional reviewer. Their synthetic outcomes are illustrative only, and no result is
  presented as causal ([Action Center](docs/V2_RETENTION_ACTION_CENTER.md),
  [Impact & Experiments](docs/V2_RETENTION_IMPACT_EXPERIMENTS.md)).

[V1 and V2 compared](#v1-and-v2-are-different-things) · [Screenshots](#screenshots) ·
[Quickstart](#quickstart) · [Documentation index](docs/README.md)

## Screenshots

Two products, pictured separately: **V1** is the machine-learning churn model, captured from
the production website; **V2** is the rules-based retention workbench, captured from a local
preview.

### V1: production website

Captured on **2026-12-05** in a desktop browser from the publicly accessible production
website, [`https://churnsense.brimbyway.com/`](https://churnsense.brimbyway.com/). They show
the deployed V1 application as it was served that day. Every customer record in them is a
synthetic demo record, generated for the demo and labelled so on every page: none is real
customer data. Which commit that build comes from has not been established
([deployment status](docs/DEPLOYMENT.md#deployment-status)).

**Executive overview:** where risk sits in the book, the operating point chosen on
validation, and the simulated campaign at that cut.

![V1 production: Executive overview with risk bands, the operating point and a simulated campaign, synthetic demo customers](docs/assets/screenshots/v1-overview-desktop.png)

**Model performance:** where each figure comes from, and how well the served model ranks
churners and how well its probabilities hold up, on validation.

![V1 production: Model performance, the source of each figure and the validation metrics](docs/assets/screenshots/v1-performance-desktop.png)

**Explainability:** SHAP attributions of the served model for every attribute, and how one
attribute's contribution varies with its value.

![V1 production: Explainability, SHAP attributions of the served model](docs/assets/screenshots/v1-explainability-desktop.png)

**Retention simulator:** the cut-off under the analyst's own assumptions; every amount is a
simulation, not a measured result.

![V1 production: Retention simulator, simulated net benefit across cut-offs](docs/assets/screenshots/v1-simulator-desktop.png)

### V2: local preview

The desktop screenshots were captured on **2026-12-08** from the **local V2 Preview**
(`make v2-preview`), running the code merged to `main` by PR #57 with the corrected sidebar
wording. The three 375 px phone screenshots linked at the end are kept from an earlier
capture of the same local preview and workflow state on **2026-12-06**, before the merge; on
a phone the sidebar is closed, so its wording does not appear in them. None of these are
production screenshots, because V2 is not deployed to production. Every account shown is a
synthetic demo account from the deterministic generator, and its level comes from written
rules, not a model: V2 computes no churn probability. The workflow pages show the local
demo scenario on its **simulated date of 31 October 2026**, not today's date, after three
steps taken through the pages themselves: one completed task linked to a later outcome, the
demo experiment revised as version 2, and accounts enrolled in it. Their outcomes are
synthetic and illustrative only. (Date fields show the capturing machine's regional format.)

**Portfolio:** accounts by rule level and recurring revenue per currency, never summed
across currencies.

![V2 local preview: Portfolio, accounts by rule level and MRR by currency, synthetic demo data](docs/assets/screenshots/v2-final/portfolio-desktop.png)

**Account detail:** why one account is at its level, with the observed values, the rule, its
retention tasks and the snapshot history.

![V2 local preview: Account detail, rule-based signals, retention tasks and snapshot history of a synthetic account](docs/assets/screenshots/v2-final/account-detail-desktop.png)

**Action Center:** retention tasks proposed from an account's signals, approved by a person
and tracked through their lifecycle, each with its audit history; one fictional reviewer,
nothing sent to a customer.

![V2 local preview: Action Center, retention tasks by status on the simulated date 31 October 2026, synthetic demo data](docs/assets/screenshots/v2-final/actions-desktop.png)

**Outcomes & Experiments (Measure):** retention by window and per currency, and an experiment
described by assigned arm (intention to treat), with no statistical test and no causal claim.

![V2 local preview: Measure, retention per currency and a descriptive experiment on synthetic outcomes, simulated date 31 October 2026](docs/assets/screenshots/v2-final/measure-desktop.png)

**Data Hub:** a small synthetic CSV mapped, checked and previewed; nothing was imported or
stored, and the workbench and workflow never see it.

![V2 local preview: Data Hub, column mapping and validation result of a synthetic CSV](docs/assets/screenshots/v2-final/data-hub-checked-desktop.png)

More, each opening on its own: [Accounts](docs/assets/screenshots/v2-final/accounts-desktop.png),
[an empty Data Hub](docs/assets/screenshots/v2-final/data-hub-desktop.png), and at 375 px
(captured on 2026-12-06) [Actions](docs/assets/screenshots/v2-final/actions-mobile.png),
[Measure](docs/assets/screenshots/v2-final/measure-mobile.png) and
[an account](docs/assets/screenshots/v2-final/account-detail-mobile.png) (tall full-page
images).

## About this project

- **V1 demo URL:** [churnsense.brimbyway.com](https://churnsense.brimbyway.com), for the V1
  API and React front end, serving generated demo customers only (see [Security](#security)).
  V2 is not part of it. The latest observation, from a browser on **2026-12-05**, found it
  answering with the redesigned V1 interface (the V1 screenshots above). Which commit its
  production build comes from, and whether that build includes PR #50 (merged 2026-12-05),
  has not been established: it should not be assumed to run the latest `main`
  ([deployment status](docs/DEPLOYMENT.md#deployment-status)).
- **Intended users:** a retention analyst and their manager, prioritising an outreach queue.
  It is decision support: a person reviews every flag, and nothing acts on its own.
- **Why this repository exists:** a portfolio project showing an end-to-end, tested ML system.
  It is not a commercial service and not production-ready for any SaaS company.

> **What this is not.** Not a causal model: it cannot say why a customer leaves or prove that
> any retention action works. Every monetary figure is a **simulation** under stated
> assumptions, because the dataset contains no record of any retention campaign.

## Features

| Area | What you get |
|---|---|
| ML pipeline | pinned data, leakage-safe preprocessing, four-model comparison, one-standard-error selection, isotonic calibration, a validation-chosen threshold, SHAP explanations of the served model (`make dev`) |
| Interfaces | React + TypeScript front end, Streamlit dashboard, FastAPI with typed schemas, batch CSV scoring |
| Evaluation | repeated cross-validation of the whole training procedure (`make cv-evaluate`), and one governed release of the test partition |
| Engineering | hashed dependency locks, CI on Python 3.12 and 3.13, browser and accessibility tests, a hardened Docker + Caddy deployment |
| V2 preview | a SaaS-oriented prototype on synthetic data (local only): a stateless CSV import check, a rules-based account workbench, an Action Center for human-approved retention tasks with an audit trail, and Outcomes & Experiments (retention per currency, experiments described by assigned arm), kept in a local SQLite file |

## V1 and V2 are different things

| | **V1: telecom churn prediction** | **V2: SaaS retention prototype** |
|---|---|---|
| Data | IBM Telco Customer Churn, a public dataset of 7,043 customers | synthetic accounts from a deterministic generator (500 by default) |
| Method | **machine learning**: calibrated logistic regression | **rules, not a model**: every assessment is `method: "rules"`; nothing is trained |
| Output | churn probability, risk band, flag at threshold 0.36 | rule-based signals with the observed value and the rule in words; no probability field |
| Explanations | SHAP attributions of the served model | the rule each signal came from |
| Data Hub | n/a | CSV import *preview*: maps and checks columns, stores nothing, and does **not** populate the workbench |
| Workflow | n/a | Action Center tasks (proposed, approved by a person, tracked, audited) and Outcomes & Experiments (descriptive, never causal), in a local SQLite file with one fictional reviewer and a simulated date |
| Where it runs | locally, and in the public demo | locally only, behind three opt-in switches (the workflow needs the third); not in the public demo |

V2's rule thresholds are initial heuristics, not learned from or validated against real churn
outcomes, and no SaaS model has been trained. Details: [Data Hub](docs/V2_DATA_HUB_PREVIEW.md),
[Workbench](docs/V2_RETENTION_WORKBENCH.md), [Action Center](docs/V2_RETENTION_ACTION_CENTER.md),
[Impact & Experiments](docs/V2_RETENTION_IMPACT_EXPERIMENTS.md),
[Preview pages](docs/V2_PREVIEW_WORKSPACE.md), [Preview runtime](docs/V2_PREVIEW_RUNTIME.md).

## Architecture

One trained artifact and one prediction path: `models/predict.py` is the only code that turns
features into a probability, so the API, the dashboard and batch scoring cannot disagree.

```mermaid
flowchart LR
  subgraph V1["V1 · ML churn prediction (public telecom dataset)"]
    RAW[("Telco CSV, SHA-256 pinned")]
    TRAIN["Training pipeline<br/>validate · split · preprocess<br/>compare models · 1-SE selection<br/>calibrate · choose threshold"]
    ART[("Model artifact<br/>model.joblib + model_meta.json")]
    PRED["models/predict.py<br/>the single inference path"]
    SHAP["SHAP explainer<br/>of the served model"]
    BATCH["Batch CSV scoring"]
    DASH["Streamlit dashboard<br/>(local only)"]
  end
  subgraph API["FastAPI (one app)"]
    R1["V1 routes<br/>/predict · /predict/batch · /api/*"]
    R2["V2 routes /api/v2/*<br/>API gate: CHURNSENSE_V2_DATA_HUB_PREVIEW=1<br/>and deployment.mode = local"]
    R3["Workflow routes /api/v2/workflow/*<br/>workflow gate: CHURNSENSE_V2_WORKFLOW_PREVIEW=1<br/>only with the API gate"]
  end
  subgraph V2["V2 · rules-based prototype (synthetic, local preview)"]
    HUB["Data Hub preview<br/>CSV in, validated, stores nothing"]
    GEN[("Synthetic accounts<br/>deterministic generator")]
    RULES["Workbench rules<br/>no model, no probability"]
    WF["Local workflow<br/>Action Center: tasks · approval · audit trail<br/>Outcomes & Experiments: descriptive, not causal<br/>one fictional reviewer · simulated date"]
    DB[("Local SQLite file<br/>.local/v2-workflow/workflow.sqlite3<br/>backup · restore · reset with make")]
  end
  FE["React front end: V1 pages"]
  FE2["React V2 Preview pages<br/>Data Hub · Portfolio · Accounts · Account<br/>Actions · Measure<br/>build flag: VITE_CHURNSENSE_V2_PREVIEW=1"]
  RAW --> TRAIN --> ART
  ART --> PRED
  ART --> SHAP
  PRED --> BATCH
  PRED --> DASH
  PRED --> R1
  SHAP --> R1
  BATCH --> R1
  GEN --> RULES
  HUB -. does not feed .-> RULES
  HUB --> R2
  RULES --> R2
  RULES -->|evidence copied into a task| WF
  WF -->|kept in| DB
  WF --> R3
  R1 --> FE
  R2 --> FE2
  R3 --> FE2
```

V1 predictions and V2 assessments never mix: V2 reads neither the telecom dataset nor the
model, and V1 reads nothing V2 produces.

V2 has three switches, and none switches on another. The **API gate** is read when the API
starts: `src/churnsense/api/main.py` calls the workspace installer, which adds the `/api/v2/*`
routes only when `CHURNSENSE_V2_DATA_HUB_PREVIEW=1` and `deployment.mode` is `local`;
otherwise it adds nothing, and the routes also refuse any non-local mode on every request.
The **workflow gate**, `CHURNSENSE_V2_WORKFLOW_PREVIEW=1`, also read at start-up and honoured
only together with the API gate, adds the Action Center and Outcomes & Experiments routes
under `/api/v2/workflow`; their state is one local SQLite file (`.local/v2-workflow/`, which
Git ignores, or the file `CHURNSENSE_V2_WORKFLOW_DB` names). Without it the Data Hub and
Workbench pages work and Actions and Measure say that the workflow is not available. The
**front-end gate** is the Vite build flag `VITE_CHURNSENSE_V2_PREVIEW=1`: without it the V2
pages are not in the build at all. `make v2-preview` sets all three for its own processes
only ([runtime guide](docs/V2_PREVIEW_RUNTIME.md)).

## Quickstart

Requires **Python 3.12+** on **Linux or macOS on Apple silicon** (the platforms the hashed
lock covers) and **Node 22** for the front end.

```bash
make setup      # .venv from the hashed dev lock (make setup PYTHON=python3.12 to choose one)
make dev        # download + verify the data → EDA → train → SHAP; never reads the test partition
make frontend   # build the React app (npm ci from the lock on the first run)
make api        # API and built front end → http://localhost:8000/  (OpenAPI docs at /docs)
make app        # optional: the Streamlit dashboard → http://localhost:8501
```

V2 preview, which needs no dataset and no model ([runtime guide](docs/V2_PREVIEW_RUNTIME.md)):

```bash
make frontend-install && make v2-preview   # → http://127.0.0.1:5180/v2, Ctrl+C stops it
```

Another branch beside this one: `make worktree BRANCH=feature/name` adds a git worktree and installs its
own `.venv` and `node_modules`. Without a `.venv`, every target that needs one says so and stops.

Checks: `make test`, `make lint`, `make frontend-test`, `make e2e`, `make audit` (`make help`).

## The ML pipeline

**Data.** [IBM Telco Customer Churn](https://github.com/IBM/telco-customer-churn-on-icp4d)
(Apache-2.0): 7,043 customers, 26.54 % churn, downloaded by `make data` (never committed) and
SHA-256-checked on every read. The 11 blank `TotalCharges` rows all have `tenure == 0`: 0.00.

**Split and preprocessing.** Stratified 60/20/20 (4,225 / 1,409 / 1,409), seed 42. The model is
chosen by 5-fold CV on **train**; calibration and the threshold on **validation**. `train_all()`
cannot receive the test partition. Preprocessing is a `Pipeline` step, refitted inside every
fold, and one input contract rejects unknown categories and impossible combinations.

**Model selection.** A dummy baseline, logistic regression, random forest and histogram
gradient boosting, ranked by cross-validated PR-AUC:

| Model | CV PR-AUC | CV std | CV SE | Within 1 SE | Val PR-AUC | Val ROC-AUC | Selected |
|---|---|---|---|---|---|---|---|
| Random Forest | **0.6714** | 0.0152 | 0.0068 | yes | 0.6365 | 0.8380 | |
| Hist Gradient Boosting | 0.6705 | 0.0148 | 0.0066 | yes | 0.6416 | 0.8369 | |
| Logistic Regression | 0.6663 | 0.0244 | 0.0109 | yes | 0.6444 | 0.8373 | **yes** |
| Baseline (prior) | 0.2653 | 0.0005 | 0.0002 | | 0.2654 | 0.5000 | |

The three real models are within sampling noise of each other, so the **one-standard-error
rule** decides: the leader scores 0.6714, one standard error is 0.0152 / √5 = **0.0068**, the
cutoff is **0.6646**, and the simplest model above it, logistic regression, is chosen.

**Calibration.** Isotonic, fitted by 5-fold CV on train, and kept because the validation ECE
fell from 0.1441 to 0.0274. Probabilities are clamped away from exactly 0 and 1.

**Threshold as a business decision.** Net benefit is the retained value of flagged churners
times an assumed offer success rate, minus one offer per flagged customer: offer cost $50,
success 30 %, horizon 12 months, margin 65 % (`configs/config.yaml`). The highest threshold
within one offer's cost of the best wins: a smaller gap is below what the simulation resolves.

**Measured sweep on validation:**

| Threshold | Flagged | Precision | Recall | Simulated net benefit |
|---|---|---|---|---|
| 0.30 | 511 | 0.548 | 0.749 | $26,579 |
| **0.36** | **448** | **0.580** | **0.695** | **$26,547** |
| 0.50 | 296 | 0.672 | 0.532 | $23,924 |

**One inference path, explained.** The threshold is stored in `model_meta.json` beside the
model's SHA-256, and every consumer calls the same `Predictor`. A SHAP permutation explainer
calls the artifact's own `predict_proba`, so contributions plus the base value equal the served
probability (a test checks the sum), with a fixed seed and background. The largest global
contributions are tenure, monthly charges and internet service: they describe the model's
output, not why customers leave.

More: [model card](docs/MODEL_CARD.md), [project walkthrough](docs/PROJECT_WALKTHROUGH.md),
[EDA report](reports/eda_report.md), [EDA notebook](notebooks/01_eda_walkthrough.ipynb).

## Evaluation

Three kinds of evidence, never pooled: **validation** (above), **repeated CV**, **one test release**.

### Repeated cross-validation (M-ML1)

`make cv-evaluate` reruns the whole training procedure, selection, calibration and threshold
included, inside every outer fold: 5 folds × 10 repeats over the 5,634 training and validation
customers. Those rows also shaped the shipped model, so these are cross-validation estimates,
not independent ones ([harness](docs/ML_EVALUATION_HARNESS.md); summary in `reports/cv_evaluation.md`).

| Metric, production procedure | Mean | 95 % interval |
|---|---|---|
| PR-AUC (average precision) | 0.6515 | 0.6299 to 0.6731 |
| ROC-AUC | 0.8434 | 0.8318 to 0.8550 |
| Brier score | 0.1362 | 0.1315 to 0.1410 |
| ECE (10 bins) | 0.0285 | 0.0206 to 0.0364 |
| Precision at the fold's chosen threshold | 0.5565 | 0.5222 to 0.5907 |
| Recall at the fold's chosen threshold | 0.7288 | 0.6798 to 0.7778 |

### Published test release

Only `make evaluate CONFIRM=yes` reads the test partition. In one working tree the first run
freezes a release, and that checkout evaluates nothing else afterwards. The project publishes
one release as an operating policy: one operator on one machine, with the maintainer reading
every governance change. A best-effort consistency check, `held-out-release-governance`, looks
at ledger changes in pull requests; it is one of the `main` ruleset's required status checks,
but a pull request can edit the workflow and the checker it runs, so that does not make it
tamper-resistant. Another clone can still calculate what it likes on this public dataset; that
is not this project's release ([SECURITY.md](SECURITY.md), "The held-out release").

The ledger, `governance/held_out_release.json`, records the release as `published` on
2026-11-09 for the artifact `02b2466d…47a9`. The figures were first measured by a run on
2026-10-09 that predates the current disclosure policy. Its report remains in the repository
and in Git history with figures this policy no longer publishes; this README does not link to
it, and that exposure is an open governance issue, not a resolved one. The partition is a
re-used holdout: it was scored for two model versions and re-read by reproducibility runs,
with no choice made on it ([evaluation history](docs/MODEL_CARD.md#evaluation-history)).

| Metric | Test |
|---|---|
| Precision | **0.5525** |
| Recall | **0.7032** |
| F1 | 0.6188 |
| Accuracy | 0.7700 |

|  | Predicted stay | Predicted churn |
|---|---|---|
| **Actually stayed** | 822 | 213 |
| **Actually churned** | 111 | **263** |

The test partition's customers: 1,409, of whom 374 churned, at threshold 0.36. No segment,
bin, calibration error, Brier score, ROC-AUC, PR-AUC or second cut is published for them
(`churnsense.evaluation.disclosure` explains why). Predicting "nobody churns" would score
73.5 % accuracy, which is why precision and recall lead.

### What the tests cover

`make test` runs on seeded synthetic fixtures and needs no dataset, no trained model and no
network. It checks leakage, the evaluation protocol, the selection rule, that the API, library
and batch scoring agree, the input contract, SHAP additivity, and that this README's figures
match the tracked reports. CI runs the suite on every push (badge above).

**Post-merge verification, 2026-12-05**, run locally on `main` at `ed1ac04` after pull
request #50 was merged, in a working tree without the dataset or a trained model. Each suite
is reported on its own; the counts are not added together.

| Suite | Result |
|---|---|
| Backend, pytest (`make test`) | 5,971 passed, 14 skipped |
| Front end, Vitest (`make frontend-test`) | 1,993 passed |
| Browser, Playwright projects `v2-preview` and `v2-built` | 28 passed |
| GitHub CI on pull request #50 | 12 of 12 checks passed |

The Playwright line covers the two V2 Preview projects only; the other browser projects were
not run again after the merge. CI ran on the pull request's head commit, `1570f79`, whose tree
the merge commit keeps unchanged.

*History:* an earlier full backend run on 2026-11-28 (Python 3.12.13, branch
`feature/portfolio-front-door` from `3d3fae6`) gave 5,952 passed and 28 skipped. Those
figures are superseded by the table above.

## Limitations and responsible use

- **One public telecom dataset, one snapshot.** It demonstrates churn classification on the
  data available: **not a validated, prospective churn predictor** for any SaaS company or
  another operator, with no drift monitoring or retraining.
- **Association, not causation.** A high risk does not mean an offer would keep the customer.
- **Simulated economics.** The retention simulator multiplies assumptions: change the offer
  success rate and every monetary figure moves. Nothing here is a measured saving.
- **One global threshold.** At 0.36 no two-year-contract customer and no customer without
  internet is flagged on validation: no flag means *not scanned*, not *no risk*.
- **Group differences are measured, not certified away:** recall and flag rate by gender and
  seniority are in the [model card](docs/MODEL_CARD.md), as a descriptive check only.
- **V2 is a prototype** (synthetic data, rules, nothing stored), and **the demo is not a
  multi-tenant SaaS service**: no accounts, no authentication, never real customer data.

## Security

Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

- **Local by design.** With no authentication, the API and dashboard bind to `127.0.0.1` and
  answer only the hosts in `api.allowed_hosts`; the API also refuses a cross-site `Origin`, and
  its `/docs` pages get their own CSP for the Swagger CDN. Before exposing either beyond
  localhost: add the host name, put authentication, TLS and rate limiting in front, and set
  `client.showErrorDetails = "none"` in `.streamlit/config.toml`.
- **The public demo** is the one supported exception: the API and React front end, not the
  dashboard, behind Caddy with TLS ([deployment guide](docs/DEPLOYMENT.md)). Every customer it
  shows is generated and labelled synthetic; the dataset appears only as aggregates with small
  groups suppressed. Its fuller check of 2026-11-21 (in the deployment guide) found a
  front-end build from before the redesign; a browser observation on 2026-12-05 found the
  redesigned V1 interface. Which commit production runs, and whether it includes PR #50, has
  not been established, and the host itself has not been checked again.
- **Hardening.** Bounded bodies, validated uploads, formula-safe exports, a strict CSP, hashed
  locks (`--require-hashes`), `pip-audit` in CI, SHA-pinned actions, signed commits on `main`.

## Repository layout

```
src/churnsense/   V1 pipeline (data, features, models, evaluation, explainability), FastAPI (api),
                  V2 prototype (workspace); models/predict.py is the only inference path
app/              Streamlit dashboard
frontend/         React + TypeScript (Vite): V1 pages, the V2 Preview, unit and browser tests
tests/            pytest suite with seeded synthetic fixtures
configs/ docs/    settings; model card, walkthrough, evaluation harness, deployment, V2 guides
reports/ governance/ deploy/   tracked reports, the release ledger, demo Docker + Caddy files
```

## License

MIT for the code ([LICENSE](LICENSE)). Dataset: Apache-2.0, © IBM, not redistributed.
