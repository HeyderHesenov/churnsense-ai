# V2 Retention Impact and Experiments foundation (M4)

The fourth piece of ChurnSense V2. The V2 workflow is
**Data → Understand risk → Prioritize → Act → Measure**:

| Step | Milestone | State |
|---|---|---|
| Data | M1 Data Hub preview (`docs/V2_DATA_HUB_PREVIEW.md`) | Served locally, stateless |
| Understand risk, Prioritize | M2 Customer Intelligence and Retention Workbench (`docs/V2_RETENTION_WORKBENCH.md`) | Served locally, synthetic, stateless |
| Act | M3 Retention Action Center (`docs/V2_RETENTION_ACTION_CENTER.md`) | Operational locally, behind the workflow switch |
| Measure | **M4 Retention Impact and Experiments: this document** | **Operational locally**: served behind the workflow switch, stored in a local SQLite file, descriptive only |

## Why measure

A retention team needs to know what happened to the customers it started with.
How many stayed? How much of their recurring revenue stayed? What was observed
after the team acted? M2 shows which accounts show risk signals today, and M3
defines the tasks a team proposes for them. Neither records what happened next.
M4 adds that record, and defines how it is counted.

M4 keeps three things apart. They are separate in the schemas, the functions
and the wording:

1. **Observed business outcomes.** These are facts recorded from an
   authoritative source, such as a billing or customer-management system. For
   example: an account was retained or churned at the end of its window, with
   its starting and ending MRR.
2. **Descriptive intervention association.** A completed M3 task can be linked
   to a later observed outcome of the same account. The link records order in
   time, nothing more. It does not show that the task changed the outcome.
3. **Experiment comparison.** Observed outcomes can be summarised by the arms
   accounts were assigned to before the experiment started. In M4 that summary
   is descriptive only. It is not a causal estimate and not a significance
   test, and it never names a winning arm.

**M4 is operational locally, as a portfolio demo.** With the local workflow
preview switched on (`CHURNSENSE_V2_WORKFLOW_PREVIEW=1`, beside the V2 preview's
own switch, in a `local` deployment only), the API records outcomes, computes
retention per window and currency, stores experiments, enrolls accounts with a
server-side random assignment and describes them by assigned arm; the V2 front
end has a Measure page. It is not a production service: no sign-in, no
organization, no real customer, no integration. Nothing is ever sent to an
account, and no experiment delivers an intervention.

Outcomes have two sources in the preview, never mixed up:

- **`manual_import`**: a fact a person types on the Measure page (or posts to
  `POST /api/v2/workflow/outcomes`). The server records the source, the
  recorder (the local reviewer) and the time.
- **`synthetic_demo`**: illustrative outcomes the preview generates for its own
  synthetic accounts, so the measurement workflow has something to show. Every
  place that shows them carries the banner **"Synthetic demo outcomes —
  illustrative only, not real customer results."** They are drawn by
  `synthetic_outcomes.py` from the account identifier, the window, the starting
  MRR and the currency only - deterministically, from a SHA-256 of a fixed
  seed - and never from an M2 level, an indicator, a task or an experiment arm.
  A test reads the module's source to prove it. No synthetic outcome is
  evidence of anything.

No M2 status or risk signal is ever treated as an outcome.

The code is in `src/churnsense/workspace/`, in the same flat layout as M1 to M3:

| Module | What it does |
|---|---|
| `outcome_schemas.py` | The outcome record, its taxonomy and checks, metric result shapes, and the task-to-outcome association |
| `retention_metrics.py` | Pure logo retention, GRR, NRR and coverage |
| `experiment_schemas.py` | Experiment definition, assignment, outcome link and analysis result shapes |
| `experiment_planning.py` | Before a declaration: how small a difference a design can show |
| `experiment_analysis.py` | Pure assignment checks, outcome linking and the descriptive analysis |
| `workflow.py`, `workflow_store.py`, `workflow_api.py`, `workflow_schemas.py` | The local service, its SQLite file and its routes (shared with M3, `docs/V2_RETENTION_ACTION_CENTER.md`) |
| `synthetic_outcomes.py` | The illustrative `synthetic_demo` outcomes, independent of every risk signal and arm |

Tests are in `tests/test_workspace_retention_impact.py`,
`tests/test_workspace_experiments.py`, and for the local service
`tests/test_workspace_workflow*.py` and `frontend/e2e/v2-workflow.spec.ts`
(Journeys B and C). In the contract tests, every outcome, assignment and experiment
in them is test data, written by hand. None of it is a measured result.

## The outcome record

`AccountOutcome` is one account's outcome for one measurement window. A client
submits only the facts (`OutcomeSubmission`). The server adds the rest.

| Field | Meaning |
|---|---|
| `outcome_id` | UUID, issued by the server |
| `account_id` | The M1/M2 account identifier. It follows M3's rules (1–128 characters, trimmed, no control characters) and, as M1 refuses, may not be an email address or phone number |
| `window_start`, `window_end` | The measurement window. `window_end` is after `window_start` |
| `observed_on` | The day the source was read for the state at `window_end`. It is on or after `window_end` |
| `status` | `retained`, `churned` or `unknown` |
| `currency` | Three uppercase letters, as M1 accepts it. One record has one currency |
| `starting_mrr` | MRR on `window_start`. Zero means the account was not paying then |
| `ending_mrr` | MRR on `window_end`, or null. The field is required even when null |
| `source_reference` | Optional reference in the source system. Bounded, with no contact details |
| `provenance` | `source_system` (`billing_system`, `crm`, `manual_import`) and `recorded` (by whom, when). Set by the server |

### Outcome statuses

| Status | Meaning | Evidence required |
|---|---|---|
| `retained` | The source shows at least one active paid subscription at the end of the window | `ending_mrr` given and above zero |
| `churned` | The source shows no active paid subscription at the end of the window | `ending_mrr` given and exactly zero |
| `unknown` | The source could not establish the account's state | `ending_mrr` null |

An `unknown` outcome is never read as churned or retained, and its missing
ending MRR is never read as zero. A known ending MRR always decides the status.
So an `unknown` record with an amount is refused.

### A correction

What a person has found out since about a recorded outcome is a further record, an
`OutcomeCorrection`: the outcome it corrects, `retained` or `churned`, the ending MRR,
the day, and who recorded it, when and from where. The first record is never changed.

- **The last correction counts, wherever an outcome is read**: the experiment's
  analysis and outcome links, the retention measures and their coverage, the list of
  outcomes with its filters, the outcome windows, and a task's links and candidates.
  `OutcomePage.first_records` gives the first record of each corrected row beside it.
- **An earlier day stays as it was**: with `as_of`, a correction recorded after that
  day is not seen.
- **The account, window, currency and starting MRR are the outcome's own**: a
  correction cannot move them, and it passes the checks an outcome passes.
- **Any recorded outcome can be corrected**, whatever its source and however often:
  `POST /outcomes/{outcome_id}/corrections`, with a reason that is always asked for. An
  outcome recorded as unknown can also be completed from the experiment it is in, where no
  reason is asked: nothing said before is taken back. A correction never sets `unknown`.
  Synthetic records are no exception: a visitor of the demo has no others to try it on, and the
  first record stays below the correction with its source.
- **A correction says which ones its writer had seen** (`corrections_seen`). If another was
  recorded meanwhile the answer is `409 outcome_changed` and nothing is written, so the
  second of two tabs looks at the new state first. The same `request_id` again writes
  nothing and answers the outcome as it is.
- **Every correction stays readable**: `OutcomePage.corrections` lists those of the page's
  rows, oldest first, each with who, when and why. One recorded before a reason was asked for
  has none (`reason: null`).
- **No answer tells an arm**: the same request on the same kind of record is answered in the
  same way whether or not the account is in an experiment, and the arm is not in it.

`reason` is an optional field of the stored correction, so the schema version stays 5 and an
earlier file opens as it is. Code from before it refuses to read a correction that holds a
reason: `make v2-preview-backup` first keeps a copy that the older code can open.

### Other rules

- **Money** follows the Data Hub's form: digits, at most 12 before the point and
  4 after, with no sign, symbol, separator or exponent. It is held as `Decimal`
  and serialized as a JSON string (`"1250.50"`).
  - A JSON number is refused, so no amount passes through a binary float.
  - Negative amounts, `NaN` and infinities are refused.
- **Dates** are `YYYY-MM-DD` between 1900-01-01 and 2199-12-31. Nothing reads
  the machine's date.
- **Provenance.** A record cannot be recorded before the day it was observed.
  Timestamps must carry a time zone.
- **Duplicates.** There is one outcome per account and window: the key is
  `(account_id, window_start, window_end)`. `check_unique_outcomes` lists every
  repeated key and every repeated `outcome_id` by position. An
  `OutcomeImportRequest` of up to 1,000 records refuses a repeated key. The
  metrics and the analysis refuse duplicates before counting.

### What is never an outcome

Churn is never inferred from any of these:

- a trialing, paused or canceled snapshot;
- an M2 level or indicator;
- a synthetic account;
- a completed or dismissed M3 task.

The M4 modules do not import M2's rules, synthetic data or snapshots, and a test
holds them to that.

## Retention metrics

`retention_metrics(outcomes, window, as_of)` measures the records for one
measurement window, as of an explicit date. It is pure and deterministic: input
order does not change the result. Results are structured models, not display
strings.

### Inclusion

Every record given is accounted for in `coverage`:

| Group | Rule | Used in the rates? |
|---|---|---|
| `other_window` | The record's window is not the one measured | No |
| `not_in_starting_cohort` | `starting_mrr` is zero: not a paying customer on the window's first day, for example a customer acquired later | No |
| `immature` | Starting cohort, but the window ends after `as_of` | No |
| `not_yet_observed` | Starting cohort, the window has ended, but the outcome was observed after `as_of` | No |
| `unknown` | Matured, outcome unknown | No. It is counted, and its starting MRR is reported |
| `retained`, `churned` | Matured, outcome observed | Yes |

The counts always add up, and a test checks that:

- `eligible = immature + not_yet_observed + matured`;
- `matured = retained + churned + unknown`.

### Definitions

The definitions are also in `retention_metrics.DEFINITIONS`, which every result
carries.

| Metric | Numerator | Denominator | Notes |
|---|---|---|---|
| Logo retention rate | Retained accounts | Retained + churned accounts (matured starting cohort) | Unknown outcomes are in neither count. For all accounts of the window, and beside GRR and NRR for each currency |
| GRR | Sum of `min(starting_mrr, ending_mrr)` | Sum of `starting_mrr` | Per currency, over matured starting-cohort accounts with an observed outcome. Expansion is excluded, so GRR cannot exceed 100 |
| NRR | Sum of `ending_mrr` | Sum of `starting_mrr` (same accounts as GRR) | Per currency. Expansion and contraction count, so NRR may exceed 100 |
| Outcome coverage | Observed outcomes (retained + churned) | Matured accounts | Shows how much of the matured cohort has a known outcome |
| Revenue coverage | Starting MRR of observed accounts | Starting MRR of matured accounts | Per currency |

- A churned account (ending MRR exactly zero) stays in every denominator.
- New customers never enter the starting cohort: their record is for a later
  window, or their starting MRR is zero.
- A missing or unknown financial outcome is in no sum.

### Currencies

GRR, NRR and revenue coverage are computed separately for each currency, listed
by currency code. No amount is ever added to another currency's. Logo counts
are counts of accounts, so they are reported across currencies, as M2 does, and
for each currency too.

### Rounding and empty denominators

- Sums are exact: the Data Hub's `MONEY` context raises rather than round.
- A percentage is the exact ratio, cut toward zero to one decimal place, as M2
  shows its percentages. For example, 81.39% is shown as 81.3. The exact
  numerator and denominator are always reported beside it.
- With no denominator, the percentage is `null`, never 0%, and
  `unavailable_reason` says why. For example: the window ends after `as_of`, or
  no matured account has an observed outcome.

### Limitations

- The metrics see only the records they are given. Every account in the cohort
  needs a record to be visible: a future service records `unknown` for an
  account whose outcome it cannot establish, rather than leaving it out.
- The metrics describe what was observed. They do not say why accounts stayed
  or left.

## Linking a task to an outcome

`TaskOutcomeAssociation` links a completed M3 task (`RetentionTask`) to an
observed outcome of the **same** account. `check_association` refuses the link
with an `ActionRefused` code (M3's existing structured refusal) in these cases:

| Code | When |
|---|---|
| `account_mismatch` | The task and the outcome are different accounts'. A task cannot be silently attached to an unrelated account |
| `task_not_completed` | The task is not completed. Only completed tasks are linked |
| `outcome_not_observed` | The outcome is `unknown` |
| `task_after_window` | The task was completed after the window's last day |

The `relationship` is derived from the task's completion date (in UTC) and the
outcome's window:

- `task_completed_before_window`, or
- `task_completed_during_window`.

The association also records:

- `interpretation: "observed_temporal_association"`;
- the task's playbook version;
- the window;
- the observed status.

Its record has no field for impact, revenue saved, churn avoided, attribution
or effect, and a test checks the field names.

**Why association is not attribution.** A task completed before an account
renewed does not show that the task changed the renewal: the account might
have renewed anyway. Completing a task does not mean a customer was kept.
Comparing outcomes with and without an action needs a controlled comparison,
which is what experiments are for.

Not every outcome needs a task, and no link is created without the two records
behind it. The request (`LinkTaskOutcomeRequest`) names only the task and the
outcome. The server reads both, checks them, and derives the account and the
relationship.

## Experiments

### Definition

`ExperimentDefinition` is immutable and versioned. A changed design is a new
version. Its fields are:

- the experiment ID and version, both issued by the server;
- `name`, `objective` and `hypothesis`, which are bounded text with no contact
  details;
- `primary_metric`: only `logo_retention_rate`;
- `randomization_unit`: only `account`;
- exactly two `arms`: `control` first, then `treatment`. Each arm has a whole
  `allocation_percent` from 1 to 99, and the two add up to exactly 100. Each
  arm also has a description of what its accounts receive;
- `enrollment_start` and `enrollment_end`: at most 366 days, the end not
  before the start;
- `outcome_window_days`: from 7 to 366;
- `analysis_principle`: only `intention_to_treat`;
- `created`: who recorded it, and when. It is recorded no later than the
  enrollment start, so the hypothesis and arms are declared before any account
  is assigned.

Multi-arm, cluster, adaptive and bandit designs do not exist in M4.

### Eligibility, before assignment

The primary metric, `logo_retention_rate`, measures whether **existing paying
accounts** are still paying at the end of their window. An account is eligible
for this experiment only if its trusted M2 baseline snapshot
(`snapshot.Snapshot`, the canonical `account_snapshot.v0` record) shows all of
these:

- MRR **above zero**;
- a valid currency (three uppercase letters);
- an `as_of_date` no later than the assignment's UTC date.

M4 does not add a second account or revenue model. The amount is the
snapshot's `mrr`, held as M1's exact `Decimal`.

**Trusted, server-derived evidence.** Each `ExperimentAssignment` carries an
immutable `eligibility` record (`EligibilityEvidence`) with these fields:

- `account_id`;
- `snapshot_date`;
- `baseline_mrr`;
- `currency`.

The future enrollment service builds it from the account's authoritative
snapshot with `eligibility_evidence(snapshot)`. No request can state it:
`EnrollAccountRequest` names only the account, and `eligibility`,
`baseline_mrr` and `snapshot_date` are in `SERVER_DERIVED_FIELDS`. M4 sets no
maximum snapshot age; choosing an appropriate current snapshot is the
enrollment service's job.

An assignment is refused, with a named validation error, when:

- its evidence is missing, or any evidence field is missing;
- the baseline MRR is zero ("the baseline MRR must be above zero") or negative;
- the amount is a float, or not in M1's money form;
- the currency is invalid;
- the snapshot is dated after the assignment ("the baseline snapshot is dated
  after the assignment"), compared as UTC dates;
- the evidence belongs to another account.

**Why zero-MRR accounts cannot enter.** An account paying nothing at the
baseline is not an existing paying customer. If it started paying during the
window, its ending MRR would be positive and it would read as *retained*, which
would inflate logo retention with what is really new revenue. It is therefore
kept out before randomization, not removed afterwards.

**Why before assignment.** Eligibility must be decided before the arm is known.
Dropping accounts after assignment, on information that may differ by arm,
would break the comparability that randomization gives. Once an account is
validly assigned it stays in its arm for good: see the matured ITT population
below.

An assignment that reaches `check_assignments` or `analyze` without valid
evidence is refused as a protocol violation ("assignment N is not eligible:
..."), for example one built without the contract's checks. It is neither
silently excluded nor counted.

### Assignment

`ExperimentAssignment` records one account's arm in one experiment version. Its
fields are:

- the assignment ID;
- the experiment ID and version;
- the account;
- the arm;
- `assigned_at`, a timezone-aware timestamp;
- `assignment_method: "server_randomized"`;
- `eligibility`, the baseline evidence above.

No request chooses an arm or states a baseline. `EnrollAccountRequest` names
only the account; the future server assigns the arm and records the evidence.

M4 does not randomize, enroll or run anything. The record only represents an
assignment.

`check_assignments(definition, assignments)` lists every problem by position:

- another experiment;
- another version;
- an assignment date (UTC) outside the enrollment period;
- an account assigned twice in the version;
- a repeated assignment ID;
- evidence that does not admit the account.

### Outcome windows and links

An account's outcome window starts on its UTC assignment date and ends
`outcome_window_days` later. `link_outcome(definition, assignment, outcome)`
returns an `ExperimentOutcome`, which carries the assigned arm. It refuses:

- an outcome of another account (`account_mismatch`);
- an outcome of another window (`window_mismatch`);
- an outcome in another currency than the assignment's baseline
  (`currency_mismatch`);
- an outcome whose `starting_mrr` is not the assignment's `baseline_mrr`
  (`baseline_mismatch`). The amounts are compared as values, so `100.0` and
  `100.00` are the same;
- an assignment of another version.

The assignment's evidence is authoritative. A conflicting outcome is refused,
never corrected or normalised. An outcome therefore always describes the same
baseline cohort that was randomized.

The account outcome record is reused; there is no second outcome taxonomy.

### Descriptive analysis

`analyze(definition, assignments, outcomes, as_of)` is pure and deterministic.
It refuses:

- invalid or ineligible assignments;
- assignments dated after `as_of`;
- duplicate outcomes;
- an outcome of an assignment's window whose currency or starting MRR differs
  from the assignment's baseline. Every such outcome is listed.

It takes no task status and no exposure, so it cannot reassign an account.

#### The matured ITT population

Eligibility was settled before assignment. From here on, the analysis only
keeps every eligible, randomized account in place.

**Intention to treat:** every assignment is analysed in the arm it was assigned
to. None is moved, dropped or re-labelled because of any of these:

- a missing or unknown outcome;
- non-compliance or an intervention that was never delivered;
- a task's status.

An arm's **matured ITT population** is every account assigned to it whose
outcome window has ended by `as_of`. Accounts whose window has not ended
(`immature`) are not in it yet.

For each arm the analysis reports these counts:

| Count | Meaning |
|---|---|
| `assigned` | Accounts assigned to the arm |
| `immature` | The outcome window ends after `as_of`: not yet in the population |
| `matured` | The matured ITT population: `assigned − immature` |
| `retained`, `churned` | A recorded, observed outcome |
| `unknown` | The outcome was recorded as unknown |
| `missing` | The window has ended, but no outcome was recorded and observed by `as_of` |

The counts always add up: `matured = retained + churned + unknown + missing`.

#### The complete-data ITT retention rate (primary)

`itt_retention_rate` is retained / matured population × 100.

- **It is given only when the data is complete**, meaning every account in the
  matured population has a recorded `retained` or `churned` outcome.
- **If any outcome in the population is missing or unknown**, the rate is null.
  `unavailable` is `incomplete_outcome_data`, and the reason gives the missing
  and unknown counts.
- **If the population is empty**, `unavailable` is `no_matured_assignments`.
- **The population always counts every account**, even when the rate is null.

Missing and unknown outcomes are **never imputed**: they are not treated as
churned, and not treated as retained. Either guess would produce a rate, and
both would be inventions.

The primary comparison, `itt_retention_rate_difference` (`basis:
"intention_to_treat_complete_data"`), is the treatment's ITT rate minus the
control's, in percentage points.

- It comes from the exact rates, cut toward zero to one decimal place.
- It is null, with a reason naming each incomplete arm, unless **both** arms
  have a complete-data ITT rate.

#### The range of an incomplete arm

While an outcome of a matured account is missing or unknown, `retention_range` gives
what the arm's rate can still be:

- `lowest_percent` = retained / matured: every such account counted as churned;
- `highest_percent` = (retained + unknown + missing) / matured: all of them as retained.

Both are cut like every percentage. No value between them is named: there is no middle,
no best guess. With every outcome known there is one rate and no range.

`ranges_overlap` says whether the two arms' possible rates have a value in common. It is
compared with the exact shares, never with the cut percentages; an arm with every outcome
known has its one rate. If they do not overlap, the unknown outcomes cannot explain the
whole difference. Chance still can: a range is not a confidence interval.

#### The observed-outcome diagnostic

`observed_outcome_diagnostic` is a separate, **complete-case** figure. It
reports:

- `retained` (the numerator);
- `observed` (retained + churned, the denominator);
- `unknown` and `missing`;
- `observed_retention_rate` = retained / observed;
- `outcome_coverage` = observed / matured.

Its comparison, `observed_outcome_difference` (`basis:
"observed_outcomes_only"`), is reported alongside the primary comparison.

This diagnostic leaves out every account without an observed outcome.
**It is not an ITT result and is never the primary rate.** If accounts with
missing or unknown outcomes differ from the rest, as they often do, the
observed rate can differ from what the whole arm would show. With complete data
the two rates are equal. The contract refuses an analysis whose primary slot
holds the observed-outcome comparison.

#### Limitations

No monetary figure is reported. No revenue saved or recovered is derived from
either difference.

Each kind of incompleteness appears in `limitations`, as a code and a message,
with its count per arm:

- `immature_assignments`;
- `missing_outcomes`;
- `unknown_outcomes`;
- `incomplete_outcome_data`, for arms whose ITT rate is unavailable. It notes
  that the observed-outcome diagnostic is not the ITT estimate;
- `itt_comparison_unavailable`;
- `small_arm`, for an arm with fewer than 30 matured accounts (and more than
  none): there each account moves its rate by several points;
- `outcomes_not_used`, for records that match no assignment's account and
  window.

The analysis has no minimum sample size and no power calculation: the actual counts and
coverage are reported, and a small arm is named rather than hidden.

### Before a declaration: the smallest difference that can show

`GET /smallest-difference` answers for a design (`enrollment_start`,
`outcome_window_days`, `control_percent`) how small a difference it can probably show:
two shares, 80% power, a two-sided 5% level, rounded up to 0.1 of a point.

- **The accounts** are those that could be enrolled on that first day, counted by the
  rules of enrollment itself. An experiment that enrolls fewer shows less.
- **The share expected to leave** is churned / (retained + churned) of the last ended
  outcome window of the same length, all currencies counted alike, corrections included.
  Without such a window, or without a known outcome in it, no figure is given.

It is a statement about a size, not a test and not a result.

### Why the result cannot be read as causal

The analysis result has these fixed fields, which cannot take any other value:

- `analysis_type: "descriptive"`;
- `causal_interpretation: "not_established"`;
- `statistical_inference: "not_performed"`;
- a fixed `statement`, saying that the comparison does not establish a causal
  effect, that no statistical test was performed, and that no arm is selected
  as better.

The first limitation is always `descriptive_only`. The result has no field for
any of these:

- a p-value;
- a confidence interval;
- significance;
- a winner;
- a lift or an effect;
- revenue;
- a probability.

A test checks the field names of every experiment contract.

A higher rate in one arm, ITT or observed, is not evidence that the treatment worked.
Without a statistical analysis it may be chance. Missing or unknown outcomes
that differ between arms can also move the observed rates.

## The local API

Served only with both V2 switches on in a `local` deployment, under
`/api/v2/workflow`; otherwise absent from the OpenAPI schema and 404. The
service's layers (loopback, hosts, same-origin writes, body limit, rate limits)
stay in front.

| Operation | Request | Response |
|---|---|---|
| Record outcomes (manual import) | `POST /outcomes` with `OutcomeImportRequest` | `OutcomeImportResult` (201) |
| List outcomes | `GET /outcomes` | `OutcomePage` |
| Correct a recorded outcome | `POST /outcomes/{outcome_id}/corrections` with `CorrectOutcomeRequest` | `OutcomeRow` (201) |
| The windows with outcomes | `GET /outcome-windows` | `OutcomeWindows` |
| Retention for a window | `GET /retention-metrics` | `RetentionMetrics` |
| Outcome coverage | `GET /coverage` | `MeasurementCoverage` |
| Declare an experiment | `POST /experiments` with `CreateExperimentRequest` | `ExperimentDetail` (201) |
| A new version of a design | `POST /experiments/{experiment_id}/versions` | `ExperimentDetail` |
| List experiments, or one | `GET /experiments`, `GET /experiments/{experiment_id}` | `ExperimentOverview`, `ExperimentDetail` |
| Eligible accounts (from the M2 baseline) | `GET …/versions/{version}/eligible-accounts` | `EligiblePage` |
| Enroll accounts (arm chosen by the server) | `POST …/versions/{version}/assignments` | the assignments (201) |
| Assignments | `GET …/versions/{version}/assignments` | the assignments |
| Experiment outcome links | `GET …/versions/{version}/outcomes` | the links |
| Generate synthetic outcomes (no body) | `POST …/versions/{version}/synthetic-outcomes` | counts and the banner |
| Descriptive ITT analysis | `GET …/versions/{version}/analysis` | `ExperimentAnalysis` |
| Accounts without a known outcome | `GET …/versions/{version}/accounts-without-outcome` | `NotKnownPage` |
| Record what was found out about one | `POST …/versions/{version}/accounts-without-outcome` with `RecordNotKnownRequest` | `RecordedNotKnown` (201) |
| The smallest difference a design can show | `GET /smallest-difference` | `SmallestDifference` |
| A completed task's later outcomes | `GET /tasks/{task_id}/outcome-candidates` | `TaskLinkCandidates` |
| Link a completed task to an outcome | `POST /task-outcome-links` with `LinkTaskOutcomeRequest` | `TaskOutcomeAssociation` (201) |
| Links | `GET /task-outcome-links` | `AssociationList` |

The rules the service enforces on stored state:

- **Outcomes**: one record per account and window; the source, recorder and
  time are the server's; an unknown or not-yet-observed outcome is never
  counted as churned, retained or zero MRR. A manual import that contradicts the
  demo account's own snapshots is refused whole with `422
  contradicts_snapshot`: a currency the account never bills in, or, when a
  snapshot is dated on the window's first day, a starting MRR other than that
  snapshot's.
- **Accounts without a known outcome**: the accounts of the newest version whose window
  has ended, recorded as unknown or not recorded at all, in one list by account ID. The
  answer names neither the arm nor which of the two it is, and recording one takes the
  same request, gives the same answer and the same refusals for both: in an experiment
  that difference can tell the arm. The ending MRR is always the person's to state. The
  record is observed on the simulated date and its source is `manual_import`. A request
  sent again under its `request_id` writes once; with other content it is refused (`409
  request_id_reused`). A known outcome is not changed here (`409 outcome_known`), and an
  older version is read only (`422 version_read_only`).
- **Lists say how many there are**: the outcome windows (newest 100), the
  experiments and the task-outcome links (newest 200) each carry `total`, and
  the page says "N of M" when it shows fewer than there are.
- **Experiments**: a declared definition never changes (a changed design is a
  new version); enrollment only inside the declared enrollment period; only
  accounts eligible on the M2 baseline snapshot (an account with zero MRR is
  refused); an account already in that experiment version is refused (409,
  and none of the request is enrolled); only the newest version enrolls; the arm is drawn
  by the server with an injectable random generator (`random.SystemRandom` in
  the service, a seeded one in tests) and never accepted from a request. It is
  simple randomization: each account is drawn independently with the declared
  allocation, so the arms' sizes can differ from it (there is no blocking or
  stratification).
- **One design per name, one revision per version**: declaring a new experiment
  whose name matches an existing one (ignoring case and surrounding spaces) is
  refused with `409 experiment_exists`, so a double submit does not create two;
  a changed design is revised instead. A revision names the version it was based
  on (`base_version`, a JSON integer): if a newer version exists it is refused
  with `409 version_conflict`, and a design identical to the newest version's is
  refused with `422 unchanged_design`.
- **Why a version enrolls nobody**: the eligibility list of a superseded
  version, or of one outside its enrollment period on the simulated date, has no
  rows and says why in `closed` (`version_superseded`, `enrollment_not_started`
  or `enrollment_closed`), with the same rule as an enrollment request.
- **One experiment at a time per account**: an account is never in two
  assignments whose outcome windows overlap, across every experiment and
  version. Each window runs from the assignment date for its version's
  `outcome_window_days` (both ends included, as in the analysis). A request
  naming such an account is refused whole with `409 enrolled_elsewhere`,
  checked in the same `BEGIN IMMEDIATE` transaction as the enrollment, so two
  concurrent enrollments cannot both win; the answer names neither the other
  experiment nor its version. The eligibility list leaves those accounts out
  (`excluded.overlapping_assignment`). An assignment whose window has ended does
  not block a later one: an account is never banned for good. Assignments
  already recorded, and their analysis, are unchanged.
- **Fresh baselines only**: a baseline snapshot more than 30 days old on the
  simulated date is stale; enrolling on one is refused (`422
  stale_assessment`) and the eligibility list leaves it out
  (`excluded.stale_assessment`). Each eligible account carries its snapshot's
  date and age (`snapshot_age_days`).
- **The measurement date** (`as_of`) of retention metrics, coverage and the
  analysis may not be after the simulated date (`422 as_of_after_today`). An
  earlier date works as before; an account whose window has not ended by it is
  immature, never missing.
- **Versions on Measure**: the page lists every version of the shown
  experiment, each with its own immutable design, enrollment counts by arm and
  analysis. The newest is marked as the one that enrolls; an earlier one is
  read only. "Revise as version N" declares the changed design as the next
  version (`POST /experiments/{experiment_id}/versions`), leaving the earlier
  versions, their assignments, outcomes and links as they were.
- **The whole workspace's evidence**: `GET /status` carries `evidence`, the
  freshness of the synthetic snapshot on the simulated date. Once it is stale,
  Actions and Measure say so once under the workspace bar: nothing new can be
  proposed or enrolled, everything recorded stays readable, and since the date
  never moves back the only way to fresh evidence is the confirmed reset
  ([V2_PREVIEW_RUNTIME.md](V2_PREVIEW_RUNTIME.md)). Nothing rewrites the date or
  bypasses the limit.
- **Words on Measure**: the API keeps its codes and counts language-neutral. The
  page builds every analysis sentence (an arm's missing ITT rate, why a
  comparison is unavailable, each limitation by its `code`) from those codes and
  counts in English, Azerbaijani or Russian, and names the measurement date
  rather than `as_of`. Experiment names, objectives and a person's reasons are
  shown as written (`translate="no"`).
- **Analysis**: intention to treat over every assigned account whose window has
  matured. Missing and unknown outcomes are not imputed: if any arm has one, its
  ITT rate is unavailable (`incomplete_outcome_data`), its range is given, and the
  observed-outcome diagnostic is labelled as not the ITT estimate. No
  statistical test is run and no arm is called better.
- **Links**: only a completed task, only a later observed outcome of the same
  account, described as an order in time, not an effect.

Refusals use the service's `ErrorResponse` with a stable `error` code and
`problems`.

## Trust boundaries

M4 follows M3's boundaries. `outcome_schemas.SERVER_DERIVED_FIELDS` extends
M3's list with these fields:

- outcome and association IDs;
- provenance and recording metadata;
- experiment ID and version;
- assignment ID, arm, time and method;
- the eligibility evidence (`eligibility`, `baseline_mrr`, `snapshot_date`).

No M4 request has any of them, and every request refuses unknown fields. A test
sends each one to each request and expects a refusal. A request may *name* an
existing task or outcome by its ID (`REFERENCE_FIELDS`), but it never sets one.

The organization and the actor come from the authenticated session, never from
a request. Outcomes, tasks and assignments must belong to the caller's
organization. This check belongs to the future service, because no
organization or membership exists yet.

M4 adds no email address, phone number or personal name. Account identifiers,
source references and experiment text that contain contact details are refused.

## Implemented now, and deferred

**Implemented in M4, operational locally:**

- typed, immutable outcome contracts with their checks;
- logo retention, GRR, NRR and coverage per window and currency;
- task-to-outcome association checks and stored links;
- experiment definitions (immutable, versioned), eligibility from the M2
  baseline, server-side random assignment, refused duplicate and zero-MRR
  enrollments, experiment outcome links;
- the descriptive intention-to-treat analysis;
- outcome recording as `manual_import`, and synthetic demo outcomes kept apart
  under their banner;
- persistence in a local SQLite file and a simulated date to let windows mature;
- the Measure page (`/v2/measure`) in English, Azerbaijani and Russian;
- tests, browser journeys and this document.

**Still production-only.** None of these exist:

- real outcome sources: billing, CRM or other integrations;
- delivery of any intervention, notifications, campaigns;
- authenticated users, organizations, memberships and tenant isolation;
- statistical inference: tests, intervals and validated causal-effect
  estimation;
- a managed database or any deployment of it.

M4 does not run a real experiment. It does not show that any retention action
improves outcomes, and nothing on the Measure page says so.

M4 does not change:

- M1 or M2 behaviour, thresholds or synthetic data;
- V1: its model, scoring, thresholds, evaluation or API behaviour;
- the middleware, the public demo or any deployment file.
