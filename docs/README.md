# ChurnSense AI documentation

An index of the project's main documents, grouped by what a reader wants to do. It is not
a complete list of every file: some are left out on purpose, such as the two release
reports, `reports/final_evaluation.md` and `reports/held_out_release.md` (the historical
`final_evaluation.md` holds figures the current disclosure policy no longer publishes; the
release ledger is linked below instead, and [SECURITY.md](../SECURITY.md) explains why), the
data files tracked under `reports/`, and reports that `make` writes locally.

ChurnSense has two separate parts, and the documents keep them apart:

- **V1** is a machine-learning churn model on the public IBM Telco dataset: calibrated
  probabilities, a threshold chosen on validation, SHAP explanations, and simulated
  campaign economics.
- **V2** is a rules-based retention workbench, a local preview on synthetic SaaS accounts.
  It computes no probability and stores nothing.

Dated documents say when they were written. Where one records the state of a past moment
(an audit, a deployment check), it says so at its top.

## Start here

| Document | Read it to |
|---|---|
| [Project README](../README.md) | See what the project is, V1 and V2 side by side, screenshots, and the quickstart |
| [Project walkthrough](PROJECT_WALKTHROUGH.md) | Follow the reasoning behind each V1 decision, including the ones reversed |
| [V2 Preview runtime](V2_PREVIEW_RUNTIME.md) | Start, build, check and stop the V2 Preview on your machine |

## Architecture

| Document | Read it to |
|---|---|
| [README: Architecture](../README.md#architecture) | See how V1 and V2 sit in one API without sharing data |
| [V2 Preview workspace](V2_PREVIEW_WORKSPACE.md) | See how the V2 pages are switched on, and why the browser computes nothing |
| [Repository layout](../README.md#repository-layout) | Find where each part of the code lives |

## V1 — Machine Learning

| Document | Read it to |
|---|---|
| [Model card](MODEL_CARD.md) | Read the served model's data, metrics, limits and evaluation history |
| [README: The ML pipeline](../README.md#the-ml-pipeline) | See the split, model selection, calibration and threshold in short |
| [EDA report](../reports/eda_report.md) | See the exploratory analysis of the dataset |
| [EDA notebook](../notebooks/01_eda_walkthrough.ipynb) | Walk through the same analysis step by step |

## V2 — Retention Workbench

| Document | Read it to |
|---|---|
| [Retention Workbench (M2)](V2_RETENTION_WORKBENCH.md) | Learn the synthetic dataset, the six rules, the money rules and the three read endpoints |
| [Preview workspace (M5)](V2_PREVIEW_WORKSPACE.md) | See the Portfolio, Accounts, Account, Actions and Measure pages and what each shows |
| [Preview runtime (M6)](V2_PREVIEW_RUNTIME.md) | Run the preview locally, from the dev server or a build |
| [Action Center (M3)](V2_RETENTION_ACTION_CENTER.md) | Propose, approve and track retention tasks in the local workflow (local SQLite, one fictional reviewer) |
| [Impact & Experiments (M4)](V2_RETENTION_IMPACT_EXPERIMENTS.md) | Record outcomes, read retention per currency and describe experiments by assigned arm, locally and descriptively |
| [SaaS history (V2.5)](V2_SAAS_HISTORY.md) | Learn the generated 104-week history: its seven tables, what may be known on a date, and the one file it is kept in |
| [Proof of the forecast (V2.5)](V2_FORECAST_PROOF.md) | See the rules a forecast of leaving must pass before it is shown, fixed before the test, and what came out |
| [The generated history on the V2 pages (V2.5)](V2_SITE_DATA.md) | See which accounts V2 shows and how that is switched, how the cohort figures are defined, where the forecast is made and what it answers, and what a workspace keeps |
| [Room in a workspace (V2.5)](V2_WORKSPACE_ROOM.md) | See how many calls and how large a message fit into one visitor's workspace, as measured |

## Data Hub

| Document | Read it to |
|---|---|
| [Data Hub import preview (M1)](V2_DATA_HUB_PREVIEW.md) | Learn the `account_snapshot.v0` contract, column mapping, personal columns, validation codes and limits |
| [Preview workspace: the Data Hub flow](V2_PREVIEW_WORKSPACE.md#the-data-hub-flow) | Follow the page from file to preview |

## Testing and Evaluation

| Document | Read it to |
|---|---|
| [README: Evaluation](../README.md#evaluation) | See the three kinds of V1 evidence, and the dated post-merge suite results |
| [ML evaluation harness (M-ML1)](ML_EVALUATION_HARNESS.md) | Learn how a model change is judged by repeated cross-validation |
| [Repeated cross-validation summary](../reports/cv_evaluation.md) | Read the harness's latest summary |
| [Test fixtures](../tests/fixtures/README.md) | See why the suite runs on synthetic data and never on the real dataset |

## Security and Deployment

| Document | Read it to |
|---|---|
| [Security policy](../SECURITY.md) | Report a vulnerability, and read how the held-out release is governed |
| [Deployment guide](DEPLOYMENT.md) | Deploy the public V1 demo; its status section holds a browser observation of 2026-12-05 and the fuller, historical check of 2026-11-21 |
| [Release ledger](../governance/held_out_release.json) | See the record of the one published test release |

## Frontend and Design History

| Document | Read it to |
|---|---|
| [Front-end plan](frontend/PLAN.md) | Read the decisions, phases and the "Design v4" redesign of the front end |
| [Design artboards](design/README.md) | See the first dashboard design the front end was built from |
| [Design master prompt](design/MASTER_PROMPT.md) | Read the brief the first front end was implemented from |
| [V80 gap audit](frontend/V80_GAPS.md) | Read the design-to-application audit of 2026-11-29, a historical snapshot from before pull request #50 |

## Interview Preparation

| Document | Read it to |
|---|---|
| [Interview preparation](INTERVIEW_PREPARATION.md) | Rehearse likely questions: Q1 to Q23 on the V1 model, Q24 to Q29 on the V2 workbench |
