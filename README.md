# ChurnSense AI — Customer Retention Intelligence Platform

[![CI](https://github.com/HeyderHesenov/churnsense-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/HeyderHesenov/churnsense-ai/actions/workflows/ci.yml)

ChurnSense AI estimates which customers are likely to churn, explains what moved each
estimate, and lets an analyst explore how a retention campaign's economics change with the
decision threshold, under assumptions they set.

- **Live demo:** [churnsense.brimbyway.com](https://churnsense.brimbyway.com): the V1 API
  and React front end, serving generated demo customers only (see [Security](#security)).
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
| V2 preview | a SaaS-oriented prototype: CSV import preview and a rules-based account workbench on synthetic data (local only) |

## V1 and V2 are different things

| | **V1: telecom churn prediction** | **V2: SaaS retention prototype** |
|---|---|---|
| Data | IBM Telco Customer Churn, a public dataset of 7,043 customers | synthetic accounts from a deterministic generator (500 by default) |
| Method | **machine learning**: calibrated logistic regression | **rules, not a model**: every assessment is `method: "rules"`; nothing is trained |
| Output | churn probability, risk band, flag at threshold 0.36 | rule-based signals with the observed value and the rule in words; no probability field |
| Explanations | SHAP attributions of the served model | the rule each signal came from |
| Data Hub | n/a | CSV import *preview*: maps and checks columns, stores nothing, and does **not** populate the workbench |
| Where it runs | locally, and in the public demo | locally only, behind two opt-in switches; not in the public demo |

V2's rule thresholds are initial heuristics, not learned from or validated against real churn
outcomes, and no SaaS model has been trained. Details: [Data Hub](docs/V2_DATA_HUB_PREVIEW.md),
[Workbench](docs/V2_RETENTION_WORKBENCH.md), [Preview pages](docs/V2_PREVIEW_WORKSPACE.md).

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
    R2["V2 routes /api/v2/*<br/>local mode + opt-in switch"]
  end
  subgraph V2["V2 · rules-based prototype (synthetic, local preview)"]
    HUB["Data Hub preview<br/>CSV in, validated, stores nothing"]
    GEN[("Synthetic accounts<br/>deterministic generator")]
    RULES["Workbench rules<br/>no model, no probability"]
  end
  FE["React front end: V1 pages"]
  FE2["React V2 Preview pages<br/>Data Hub · Portfolio · Accounts"]
  RAW --> TRAIN --> ART
  ART --> PRED
  ART --> SHAP
  PRED --> BATCH
  PRED --> DASH
  PRED --> R1
  SHAP --> R1
  BATCH --> R1
  GEN --> RULES
  HUB -.-|does not feed| RULES
  HUB --> R2
  RULES --> R2
  R1 --> FE
  R2 --> FE2
```

V1 predictions and V2 assessments never mix: V2 reads neither the telecom dataset nor the
model, and V1 reads nothing V2 produces.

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
match the tracked reports. **Last full run:** 2026-11-28, Python 3.12.13, branch
`feature/portfolio-front-door` (from `3d3fae6`), without dataset, model or built front end, as
in CI: **5,952 passed, 28 skipped, 0 failed**. CI runs the suite on every push (badge above).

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
  groups suppressed. Its last recorded check (2026-11-21, in the deployment guide) found it
  serving a front-end build from before the latest redesign.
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
