# Security policy

## Supported versions

ChurnSense is a portfolio project with no tagged releases. Only the latest
commit on `main` is maintained: fixes land there and are not backported.

## Reporting a vulnerability

Please **do not** open a public issue, discussion or pull request for a
security problem.

Report it privately through GitHub instead: on the repository's **Security**
tab choose **Report a vulnerability**, or go straight to
<https://github.com/HeyderHesenov/churnsense-ai/security/advisories/new>.
The report is visible only to you and the maintainer.

A useful report says which part is affected (API, dashboard, training or
scoring pipeline, CI workflows), the commit you tested, the steps to
reproduce, and what an attacker gains.

## What to expect

The project has a single maintainer working on it in their own time, so there
is no guaranteed response or fix time. Reports are read and triaged on a
best-effort basis. A confirmed vulnerability is fixed on `main` and, where it
warrants one, disclosed in a GitHub security advisory that credits the
reporter unless they ask not to be named.

Please keep the details private until a fix is available or we have agreed
that none is coming.

## Dependency audits

CI audits the dependencies on every pull request and every push to `main`.
The checks look at different things, and GitHub enforces only some of them:

| Check | What it looks at | It fails on | Required by the `Protect main` ruleset |
|---|---|---|---|
| `dependency audit` | `pip-audit` over the environment the test jobs resolve, and over both hashed Python locks exactly as pinned | any known advisory | yes |
| `dependency review` | what the pull request changes in the dependency graph (`actions/dependency-review-action` v5, default settings) | a dependency the change adds or upgrades to a version with a known advisory of any severity, in the runtime scope | yes |
| `frontend (node 22)`, step `npm audit --omit=dev` | the front end's production dependency tree in `frontend/package-lock.json`, dev dependencies left out; it reads the lock and does not scan the built `frontend/dist` itself | an advisory of any severity | no |
| `frontend (node 22)`, step `npm audit --audit-level=high` | the whole front-end lock, dev toolchain included: linters, test runners, the type generator | a high or critical advisory | no |

- `dependency audit` is the Python audit only; the npm audits are not part of
  it. It is a required check, so **any known Python vulnerability blocks
  merging** - `pip-audit` reports no severities, so there is no "low enough to
  ignore" tier.
- `dependency review` compares the dependency graphs of the two commits. It
  does not look at advisories already in a lock, and with its default settings
  it fails only on the runtime scope: the dependency graph files the front
  end's dev dependencies under the development scope, and both Python locks
  under runtime. A dev-only advisory already in `frontend/package-lock.json`,
  such as the one listed below, never reaches it.
- `frontend (node 22)` is not a required check: the ruleset does not list it,
  so a failing npm audit does not by itself stop a merge in GitHub. Neither are
  `e2e (chromium)` and `e2e, late answers (chromium)`.

Dependabot alerts and security updates cover the same locks between pull
requests.

**What GitHub enforces on `main`.** The `Protect main` ruleset is active and
has no bypass list. It requires a pull request, and these six status checks to
pass on a branch that is up to date with `main`: `test (py3.12)`,
`test (py3.13)`, `test (lock, py3.12)`, `dependency audit`, `dependency review`
and `held-out-release-governance`. Its code scanning rule blocks a merge when
CodeQL reports a new alert of `error` severity, or a security alert of high
severity or above. It requires verified signatures, and refuses force-pushes and
deletion of `main`. It requires no approval.

**The project's own merge rule.** Beyond the ruleset, the maintainer merges a
pull request only when every job of its workflows has passed,
`frontend (node 22)` and both e2e jobs included. That is an operating rule:
GitHub does not enforce it for those three jobs.

When a fix exists, the dependency is upgraded (`make lock
LOCK_ARGS="--upgrade-package <name>"`). When none does, the advisory is assessed
and either the dependency is removed or the advisory is accepted explicitly:
its ID goes on both `pip-audit` steps in `.github/workflows/ci.yml` as
`--ignore-vuln <ID>`, and a row is added below. An entry without a reason and a
review date is not accepted.

| Advisory | Package | Why it does not affect this project | Owner | Review by |
|---|---|---|---|---|
| [CVE-2026-137940](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) (GHSA-rr9w-vmjp-9cg9, moderate) | `pillow` 13.0.0 in both locks; affected ≤ 13.0.0, the newest release, so there is no fixed one yet. Required by `matplotlib` 3.11.2 and `streamlit` 1.66.1. | The crash needs `ImageMath`'s integer divide or modulo by `-1` on a mode-`I` image. Nothing here calls `ImageMath`: a search of the repository's tracked files and of every file of the installed packages of both locks finds the name in pillow's own files only (`watchdog`, not installed on the macOS machine searched, was not read; it does not require pillow). The project's own code does not import pillow, and the API and the dashboard take CSV uploads only, never an image. First assessed 2026-12-24. | maintainer | When a pillow release with the fix is out: upgrade to it and remove this row and both `--ignore-vuln` entries. At the latest 2027-02-01 |

The front end's two npm audit tiers, in the table above, are kept apart on
purpose (`frontend` job in `.github/workflows/ci.yml`). A moderate or low
advisory in a dev-only package is assessed and, when it does not reach this
project, listed here; one that ships, or reaches high, is fixed instead. A
listed advisory stays open: it is accepted for now, not closed.

| Advisory | Package (dev only) | Why it does not affect this project | Owner | Review by |
|---|---|---|---|---|
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) (moderate) | `minimatch` 10.2.6 in the lock; affected ≥ 7.0.0, < 11.0.1, fixed in 11.0.1. Required by eslint 10.12.0 (`^10.2.5`), by typescript-eslint 8.71.2 (`^10.2.2` through `@typescript-eslint/typescript-estree`) and by `eslint-plugin-jsx-a11y-x` 0.2.0 (`^10.2.5`). The type generator's `@redocly/openapi-core` uses minimatch 5.1.9, outside the affected range, which `npm audit` does not flag. Since 2026-12-05 eslint's `@eslint/config-array` is 0.23.7, which requires `^11.0.5` and resolves to its own minimatch 11.0.10, outside the range | The amplification needs `optimizationLevel` ≥ 2. minimatch defaults to 1, and no caller in the installed tree sets it. The patterns are not external input: eslint's come from `files` and `ignores` in `eslint.config.js` and the configs it extends; `eslint-plugin-jsx-a11y-x` matches the JSX element names in `frontend/src` against its default component names (`label`, `input`, `meter`, `output`, `progress`, `select`, `textarea`), since `configs.strict` adds none; typescript-eslint's `allowDefaultProject` is not set. Dev toolchain only: nothing of it is in `frontend/dist`, and `npm audit --omit=dev` finds nothing. Upstream fixes exist for two of the three: eslint 10.15.0 (released 2026-11-13, minimatch `^11.0.5`) and typescript-eslint 8.73.0 (released 2026-11-16, `^11.0.1`); this lock is not upgraded to them yet. `eslint-plugin-jsx-a11y-x` 0.2.1 (released 2026-12-02) no longer depends on minimatch (it uses picomatch); this lock still has 0.2.0. `npm audit fix --force` would downgrade it to 0.1.1, and an override to 11 changes `**` matching. First assessed 2026-11-01 (`docs/frontend/PLAN.md`, Phase 3.5); reviewed 2026-11-21 and 2026-12-05. | maintainer | After 2026-11-23, when both fixed releases are past the 7-day Dependabot cooldown (`.github/dependabot.yml`): upgrade eslint and typescript-eslint in a separate dependency pull request, with `eslint-plugin-jsx-a11y-x` 0.2.1 once it is past the cooldown (after 2026-12-09); that upgrade removes minimatch 10 from the lock. Overdue since 2026-11-23. At the latest 2027-02-01 |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) (moderate) | `minimatch` 10.2.6 in the lock, through the same three packages as the row above: eslint 10.12.0, typescript-eslint 8.71.2 (`@typescript-eslint/typescript-estree`) and `eslint-plugin-jsx-a11y-x` 0.2.0. Affected ≥ 7.4.0, ≤ 11.0.7, fixed in 11.0.8. `@eslint/config-array` 0.23.7 has minimatch 11.0.10, and `@redocly/openapi-core` has 5.1.9, both outside the range | The flaw is in `minimatch.escape()`: its output can match more or less than the literal text it escapes (a leading `!` or `#`, an escaped backslash inside a brace group). Nothing that uses this copy calls `escape()`. eslint builds `Minimatch` objects from the `files` and `ignores` patterns of `eslint.config.js` and the configs it extends; typescript-estree calls `minimatch(filePath, pattern)` only for `allowDefaultProject`, which is not set; `eslint-plugin-jsx-a11y-x` matches JSX element names against its default component names. None of these patterns is external input. Prettier 3.9.10 bundles its own minimatch, outside the dependency graph `npm audit` reads, and calls `escape()` once, on the folder of an `.editorconfig` it reads: a path in this checkout, never user text. Dev toolchain only: nothing of it is in `frontend/dist`, and `npm audit --omit=dev` finds nothing. The upgrades in the row above remove it: eslint 10.16.0 and typescript-eslint 8.74.0 require `^11.0.5` and `^11.0.1` (resolving to 11.0.10), and `eslint-plugin-jsx-a11y-x` 0.2.1 drops minimatch. First assessed 2026-12-05. | maintainer | With the row above: in the same dependency pull request, after 2026-12-09. At the latest 2027-02-01 |

Accepted advisories are reviewed by their date, and removed once no package in
the lock requires an affected version.

`pip-audit` reads the locks, not the container image. The runtime image's base
(`python:3.12.16-slim`) ships pip 25.0.1, which has known advisories. The image needs
pip only to install the runtime lock, so the same `RUN` that installs it removes pip
afterwards: the package, its commands and the wheel `ensurepip` bundles. The bundle
check refuses an image whose Python still has any of them. pip's bytes stay in the
base image's own layer, which a later layer cannot change. The 2026-11-15 scans (Trivy
and Grype) of the baseline image built from `f21ef13` and of the validation image with
the `zlib1g` pin found no pip in either final filesystem. Grype's scan of every layer,
run on the baseline image only, did not report it either, for a reason not established;
that is not taken as evidence that the base layer is free of it. No claim is made that
every layer is free of known vulnerabilities.
CVE-2025-8869 does not apply on Python 3.12, which implements PEP 706. Details:
`docs/DEPLOYMENT.md`, section 8, "pip in the base image" and "Image scans".

### Runtime image: what the scans left

The table is what the 2026-11-15 scans of the validation image still report. That image
is `churnsense-ai:f21ef138fbde-dirty`: commit `f21ef13` with the `zlib1g` pin, a local
build that is dirty and not a release (`docs/DEPLOYMENT.md`, section 8, "Image scans").

- The baseline image built from `f21ef13` has the same findings, with the same
  severities and states, plus the three `zlib1g` ones below.
- In package-CVE pairs, the validation image has 47 High findings in Trivy (11 distinct
  CVEs) and 59 in Grype (17 distinct CVEs). Neither scanner reports a Critical one.
- An image built from the committed change has not been scanned yet.

**The status words are each scanner's own, and they do not mean the same thing.**

- Grype records a fix state, such as `fixed`, `not-fixed` or `wont-fix`. Trivy records
  a status, such as `fixed`, `affected` or `fix_deferred`.
- Neither is a Debian security advisory status. Whether Debian issued a DSA, or
  marked a CVE `no-dsa`, was not checked for these entries.
- The table quotes the labels as the scanners gave them.
- The two scanners also rank some CVEs differently (Grype and Trivy columns). Both
  rankings are shown; neither is taken as the right one.

| Debian packages | High CVEs (Grype) | Grype | Trivy |
|---|---|---|---|
| util-linux (`bsdutils`, `libblkid1`, `liblastlog2-2`, `libmount1`, `libsmartcols1`, `libuuid1`, `login`, `mount`, `util-linux`) | CVE-2026-76642, CVE-2026-78408, CVE-2026-78409, CVE-2026-78410 | High, `wont-fix` | High, `affected` |
| ncurses (`libncursesw6`, `libtinfo6`, `ncurses-base`, `ncurses-bin`) | CVE-2025-69720 | High, `wont-fix` | High, `affected` |
| `perl-base` | CVE-2026-9538 | High, `wont-fix` | High, `fix_deferred` |
| `perl-base` | CVE-2026-82560 | High, `wont-fix` | Medium, `affected` |
| glibc (`libc6`, `libc-bin`) | CVE-2026-19499, CVE-2026-5435, CVE-2026-84243 | High, `wont-fix` | Medium, `affected` |
| gcc-14 (`gcc-14-base`, `libgcc-s1`, `libstdc++6`) | CVE-2026-95619, CVE-2026-102010 | High, `wont-fix` | Medium, `affected` |
| sqlite3 (`libsqlite3-0`) | CVE-2026-119373, CVE-2026-119374, CVE-2026-119379 | High, `wont-fix` | High, `affected` |
| `libacl1` | CVE-2026-54369 | High, `wont-fix` | High, `affected` |
| `libacl1` | CVE-2026-54370 | High, `wont-fix` | Medium, `affected` |
| systemd (`libsystemd0`, `libudev1`) | CVE-2026-16742 (Medium in Grype) | Medium, `wont-fix` | High, `affected` |

**What is known of them.**

- Grype's database carries the known-exploited (KEV) list; none of the image's matches
  is on it.
- Each CVE in this table has an EPSS score below 1 % (EPSS data of 2026-11-14). That
  does not hold for every finding of the scan: some lower-severity ones score higher.

**What lowers the risk.**

- The service runs as a non-root user (uid 10001), with `no-new-privileges` and
  every capability dropped.
- Its root filesystem is read-only, nothing is mounted, and it sits only on an
  internal network behind the proxy.
- It does not call the tools some of these findings sit in (`mount`, `nsenter`,
  `infocmp`, perl).
- For the library findings (glibc, libstdc++, sqlite3, libacl1, systemd), no call
  path from the service was established either way.

These measures lower the risk; they do not remove the vulnerabilities, which stay in
the image.

**When they are reviewed:** at the next base-image or security update, and before the
next release.

**The Python interpreter (Grype only, 8 matches).** These matches are unchanged in the
validation image's scan: 6 Medium, 1 Low and 1 Negligible (the disputed one). Grype
matches CPython 3.12.16 to:

- CVE-2025-12781, CVE-2025-15366, CVE-2025-15367, CVE-2026-3446, CVE-2026-6019,
  CVE-2026-116566 and CVE-2026-103995;
- CVE-2026-3479, which its project disputes.

How the match was made, and what it means:

- The match is on the interpreter's version, through NVD CPE ranges that state no
  bound for the 3.12 branch.
- Whether any of them applies to 3.12.16 is not established. They are neither
  confirmed nor dismissed, and stay under review.
- The runtime Python is not changed for them.

**zlib1g.** The baseline lists CVE-2026-85091, CVE-2026-27171 and CVE-2026-76844
against `zlib1g` `1:1.3.dfsg+really1.3.1-1+b1`, fixed in
`1:1.3.dfsg+really1.3.1-1+deb13u1`. The `Dockerfile` now pins that version
(`docs/DEPLOYMENT.md`, section 3).

- The validation image holds `1:1.3.dfsg+really1.3.1-1+deb13u1`, and neither Trivy nor
  Grype reports any of the three for it. That is a scan-verified fix for that image.
- An image built from the committed change still has to be built and scanned.
- It does not touch the other findings above, which remain.
- CVE-2026-76844's published description concerns webpack-dev-middleware, not zlib,
  although both scanners map it to `zlib1g`. That mismatch was not investigated further.

## Secrets

GitHub secret scanning and push protection are enabled for the repository, so
a recognised credential is blocked at push time and alerted on if it lands.
The project needs no credentials: `.env.example` lists the only two
environment variables it reads, neither of them secret. If a credential is
ever committed, treat it as exposed: revoke it first, then clean the history.

## Scope

In scope: the code in this repository — the FastAPI service
(`src/churnsense/api`), the Streamlit dashboard (`app/`), the data, training
and scoring pipeline, and the GitHub Actions workflows.

The API, the front end it serves (`frontend/`) and the dashboard are **local
by design**: they have no authentication and bind to `127.0.0.1`, and the API
answers loopback peers only. That is documented in the
[README](README.md#security) and is not a vulnerability in itself. The one
deployment the repository supports, a public portfolio demo behind Caddy
([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)), adds exactly
one peer: the proxy address listed in `api.trusted_proxies`, whose forwarded
client address and scheme are the only ones believed. It is still
unauthenticated, so it must never hold real customer data. It holds no dataset
either: it is configured as `deployment: {mode: public_demo, customer_records:
synthetic}`, lists generated demo customers only, and shows the sample dataset
solely as published aggregates in which no group with fewer than 20 churners or
fewer than 20 stayers has an outcome shown. The dataset is not in its image, not mounted into its container and not read
by that code path; a missing or untrusted demo file is answered with 503, never
with other data. Every request body is
limited by path: 5 MiB on the three upload paths, 64 KiB everywhere else. A way around one of
the mitigations described there (the body-size limit, upload validation,
export neutralisation, the Host and Origin checks, the trusted-proxy rule, the
per-client limits on explanations and batch uploads and the process-wide
batch limit, the front end's Content-Security-Policy) is in scope. So is any way
to make the public demo return a row of the dataset, name one of its customers,
or give the outcome of a group with fewer than 20 churners or 20 stayers - including a
count solved for exactly by combining the demo's published figures with one another, with
the current documents in this repository, or with the immutable release reports and the
dataset's public per-level totals ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), section 20).

Known and **not** resolved, recorded in the same section:

- the immutable release reports (`reports/final_evaluation.md`,
  `reports/held_out_release.md`) state the validation sweep at 0.10 to 0.80, and two of
  their own intervals hold fewer than 20 stayers; the current suppression keeps the demo
  from cutting them finer, but does not and cannot cover what those reports state;
- every earlier commit still holds the full validation sweep, the old segment table, the
  design artboards' measured arrays and the one- and two-year contract counts, from which a
  figure the demo now withholds (Two year's validation churners) can be worked out; the
  history was not rewritten.

Bounds are not covered either: published counts still limit hidden ones from above and
below. A report showing such a bound is welcome, but it is a known limit of minimum-cohort
suppression, not a defect in it.

Out of scope: a vulnerable third-party dependency with no demonstrated effect
on this project (report it upstream; Dependabot tracks advisories here), and
loading a model artifact you replaced yourself — the artifact path comes from
local config and unpickling a file is equivalent to executing it.

## The held-out release

The test partition's customers are listed with their flags and scores, so every figure
published about them is an equation over known people. Its rules are in
`src/churnsense/evaluation/disclosure.py`: one two-by-two table and the rates it gives, only
if all four cells hold at least 20 customers. No segment, reliability bin, calibration
error, Brier score, ROC-AUC, PR-AUC, second cut or simulated money, whatever its value.

Two tables on the same customers subtract to what the customers between them did, so the
project publishes **one release** of the partition. Five different things stand behind that,
and they do not reach equally far:

| Level | What it does | What it cannot do |
|---|---|---|
| **One working tree**, enforced by code (`src/churnsense/evaluation/release.py`) | The ledger and a `flock` on its folder allow one release in that checkout | See any other clone, worktree or fork. `flock` is local to one filesystem and one ledger, not a global lock |
| **The official environment**, an operating rule | Names the one place the project's release is made | Nothing checks it in code: it holds because the one operator follows it |
| **A pull-request check**, best-effort (`held-out-release-governance`) | Catches an accidental or ordinary invalid change to the ledger on its way to `main`, a second release among them | Stop a pull request written to get past it, which can edit its own workflow or checker. It has been one of the ruleset's required status checks since 2026-11-09, and that does not change this |
| **Maintainer review**, an operating rule | A person inspects every change to the governance files | Nothing enforces it: the ruleset requires no approval |
| **An independent calculation**, not preventable | | The dataset is public and the split reproducible, so anyone can compute what they like. That is not this project's release |

### In one working tree

`governance/held_out_release.json` holds the state, the fingerprints and the released figures
in one file, replaced in one step. It holds no customer ID, label, score or withheld figure.

- The state moves only forward: `open`, `reserved`, `published`.
- `make evaluate CONFIRM=yes` first checks the environment and the artifact, then takes an
  exclusive lock, checks the fingerprints, and only then scores. Repeating the same evaluation
  scores nothing. A different one is refused, naming the fields that differ. A missing or
  damaged ledger refuses too; it never means "go ahead".
- There is no reset, force flag or environment variable. No variable can redirect the ledger or
  the command's paths, which come from the default configuration by name, though logging may still
  read `CHURNSENSE_CONFIG` for its own settings.

**What counts as the same evaluation.** The fingerprints cover:

- the dataset, the split, the artifact and its threshold;
- the preprocessing and model configuration and the feature schema;
- the evaluation's source: `evaluation/{disclosure,metrics,release,report}.py`;
- the data path's source: `data/{download,loader,schema,split}.py`, `features/preprocess.py`
  (`download.py` computes the dataset's hash and the artifact's byte check);
- the model's source: `models/{calibration_clamp,predict,registry}.py`, and `models/train.py`, whose
  `load_artifact` checks the artifact's bytes against the hash the identity records;
- the runtime: the Python version, platform and machine, scikit-learn, NumPy, pandas, SciPy and
  joblib, and the digest of `requirements.txt`.

Source files are hashed by their bytes. Editing any of them, or moving the lock, makes a later
run a different evaluation: it is refused, even one that would only read a release back.
Readers are not affected.

Not hashed, on purpose: `config.py`, because the values it parses that can move a figure (features,
split, seed, row count, training settings, the dataset's hash) are fingerprinted themselves; the
validation sweep and the money formatting (`evaluation/threshold.py`, `viz.py`), which only the
report's validation table uses; and the modules off the scoring path, such as the API and the
dashboard. `tests/test_release.py` checks that the scoring path's steps and the two hash helpers sit in
fingerprinted files. It checks a list kept by hand, not every call they make, so a change to what
the evaluation calls needs this list read again. The ledger's own path comes from where the package
is, not from the configuration.

**What a failure does depends on when it happens.**

- **Before the reservation.** A Python outside the supported minor versions, a numerical package
  other than the locked one, an artifact trained under another scikit-learn, or a dataset or split
  that is not the artifact's stops the run. So does a failed rehearsal: on the validation partition
  the model scores, the metrics and the threshold's confusion matrix are worked out and dropped, and
  the description, summary, report, ledger and metadata are serialized for one withheld evaluation and
  one invented table, into a temporary directory. The ledger is not touched, and no validation figure
  is logged or printed.
- **After it, and transient.** A killed process, a full disk or running out of memory leaves the
  ledger `reserved`, which every reader shows as withheld. Run the same command again, under the
  exact same identity, and it finishes.
- **After it, and deterministic.** A failure that repeats stays `reserved` on every retry, and fixing
  it changes a fingerprint, which makes it another evaluation, and that is refused. So such a failure
  can permanently consume the release. The rehearsal looks for these first. It reduces this risk and
  does not remove it: it cannot see an unexpected failure specific to the test rows or a system-level
  failure, and neither can anything else before those rows are read.
- **After publication.** The release is final and is never scored again. If the report cannot be
  produced, the ledger is left as it is, only the class of the error is logged and the exit status
  is non-zero. The same command renders `reports/held_out_release.md` from the ledger without
  scoring the test partition again (it reruns the rehearsal and the validation sweep the report
  shows), for as long as every fingerprint is unchanged. After a change to one, it refuses rather
  than render under another identity, and the report stays unwritten until the exact bytes are back.

Whichever it is, a failure is not an answer: nothing is published, no report or figure is written,
only the class of the error is logged, and printed output comes only after publication. Only a table
under the 20-customer rule is recorded as a withheld release, and that is final.

**What the rehearsal is kept from, and what it is not.** It receives an object holding only the
validation rows and labels, so it scores nothing else and computes nothing from anything else. That
boundary is narrower than the process: `make_splits` loads the whole file and stratifies on every
label, the test partition's included, as it does in `make dev`, so the test rows are held in the
process's memory before the rehearsal starts. No test row or label reaches the model or a metric
until after the reservation.

### The official release

The project's release is made only on the maintainer's **MacBook Air M3, in the canonical
checkout at `~/Desktop/Customer Retention Intelligence Platform`**. Every clone and worktree has its
own ledger, on that machine too, so what makes this one the project's is an operating rule, and the
last line of the table above says why no more than that is claimed.

1. The release-governance code is on protected `main`, merged after the maintainer's review, and
   the checks the ruleset does require are green.
2. `held-out-release-governance` has run green and is among the ruleset's required status checks.
   **Done**: added on 2026-11-09, see the manual step below.
3. The checkout is on `main`, clean and up to date, with the committed `open` ledger. This is for
   the first run only: a retry follows "After a reservation", below, and updates nothing.
4. The operator runs `make evaluate CONFIRM=yes` once.
5. **Right after a release, commit the ledger** and `reports/held_out_release.md` on a new branch
   made from that `main`, so it holds those two files and nothing else, and merge them through a pull
   request. Only once the ledger reads `published`: before that, see "After a reservation". Other
   clones do not see it until then.

Other clones, forks and worktrees are not sources of the project's release, whatever their ledger
says: their figures are not this project's. All of this is an operating policy, followed by the one
operator. Canonical evaluation is not something the code can impose, and nothing technical can stop
another clone calculating what it likes on this public dataset.

### What a ledger may hold

`src/churnsense/evaluation/release.py`, for every reader of the release, and the pull-request check
each hold this schema, and refuse anything else whatever its digest says. A reader that refuses
shows the generic withheld state.

| State | Fields |
|---|---|
| `open` | `identity`, `evaluated_at` and `released` are all null |
| `reserved` | `identity` (ten SHA-256 fingerprints and the threshold), `evaluated_at` (a UTC date and time); `released` is null |
| `published` | as `reserved`, with `released` either null, when the rule withheld the table, or exactly: `threshold`, `n`, `positives`, `tn`, `fp`, `fn`, `tp`, `accuracy`, `precision`, `recall`, `f1` |

A published table needs all four cells as whole numbers of at least 20, `n` as their sum,
`positives` as `tp + fn`, the threshold of its identity, and rates that are what its counts give. The
format is exactly 1. A `reserved` or `published` ledger has policy exactly 2. The one intended
difference between the readers: the pull-request check lets an `open` ledger stand at most one
version ahead, only with `POLICY` moved in the script and in `evaluation/disclosure.py` in the same
change, because the script that judges that change is the old one. The runtime reader knows one
policy and withholds until that code has landed. That comparison catches a mistake, not a change
written to get past it. No field outside the list is allowed, so no test Brier, ROC-AUC, PR-AUC,
calibration error, segment, reliability bin or figure, tuning output or money. The file must be the
very bytes the writer lays out, and the writer checks its own output the same way.

A valid shape is not a true value. Neither reader can tell that a fingerprint is a real one, that a
date is the real date, or that the counts are what scoring produced, so digits in those fields could
carry anything a person chose to put there, and that is outside what this project's readers can
check. It takes write access to the ledger, which `disclosure.py` already puts out of scope, since
the command itself derives the fingerprints from files and configuration and the date from the
clock, none of it from scoring. Consumers get only the date and the table, so digits in a fingerprint
would stay in the file, while a chosen date or count would be shown; and all of it, in a file
committed to a public repository, is public. This limit is not closed: reading the ledger change
remains the maintainer's job.

### In a pull request

`held-out-release-governance` is a best-effort consistency check. It runs
`scripts/check_release_ledger.py` on every pull request and merge-queue group for `main`. It needs
no data and runs no evaluation. It compares the ledger on `main` as it is when the check runs with
what merging the change would leave:

| On `main` | What the change may leave |
|---|---|
| no ledger | `open` |
| `open` | itself, `reserved`, `published`; `open` again only under the next policy, with its code in the same change |
| `reserved` | itself, or `published` for the same identity and date |
| `published` | itself, byte for byte |

So a deleted ledger, a second identity, an invalid publication and an old `open` file brought back
by a conflict resolution all fail the check. A conflict with `main` fails outright. An earlier green
run proves nothing once `main` has moved: the ruleset's "up to date" rule, already on, makes such a
branch run again.

**Its limits.** It is not a trusted boundary. It catches accidents and ordinary mistakes, not a
change written to get past it:

- On a pull request GitHub takes the workflow file from the pull request, so a change can edit or
  remove the check.
- The script is read from `main`, but a change that only weakens it touches no ledger and passes.
  Once merged, the next change is judged by the weaker copy
  (`test_known_limit_a_merged_change_can_weaken_the_check_for_the_next_one`). With no script on
  `main`, the workflow falls back to the pull request's own copy: for the change that first adds it,
  and for every change after one that deleted it.
- The `Protect main` ruleset lists it among its required status checks, so a failed or missing run
  stops a merge. Requiring it does not make it tamper-resistant, for the reasons above: a pull
  request can still edit the workflow, or weaken the script for the change after it.
- A ruleset administrator could change the ruleset; it has no bypass list today.

This limit is accepted on purpose. `pull_request_target` stays prohibited, and so does any other
privileged route to a pull request's code (`workflow_run`, `issue_comment`, `repository_dispatch`).
If a trusted automated gate is needed later, that is a separate architecture decision: a trusted
GitHub App, or another design authorized on its own.

**Manual step.** Done on 2026-11-09: the context `held-out-release-governance` was added to the
required status checks of the `Protect main` ruleset. That makes an ordinary mistake harder to
merge. It does not change anything in "Its limits".

### Maintainer review

Whatever the check says, the maintainer inspects every pull request that changes any of these
before merging it:

- `.github/workflows/**`
- `scripts/check_release_ledger.py`
- `governance/**`
- `src/churnsense/evaluation/release.py`
- `src/churnsense/evaluation/disclosure.py`
- anything else that touches a reservation or the ledger's schema

Nothing enforces this. The ruleset requires no approval, so it holds because the maintainer does it.

### A reservation has no way back

- **The exact same identity** may retry: run the same command, which rehearses again first. That
  finishes only if the failure does not repeat.
- **A different identity** is refused, with no exception. Changed code is a different identity.
- **`published`** is final, including a release the rule withheld.

There is no recovery path from `reserved` to `open`: no command, flag, variable or record. Undoing a
reservation is only safe with an independent approval that can be verified, and none exists: the
ruleset requires no approval, and a file saying a review took place proves nothing. So
`governance/release_recoveries.json` has no meaning, and the check refuses it in any change.

A reservation whose evaluation can never run again, because the defect is in the scoring code or the
artifact, or the lock has moved, therefore stays `reserved`. Readers withhold, and the project has no
release to show until the maintainer takes a new and separate decision. That is the accepted price
of not pretending to have an approval.

A future recovery protocol would need, as prerequisites, a ruleset with at least one required
approval from someone other than the author, and a check that the pull request cannot edit. That
protocol is not active today, and neither prerequisite is met.

### After a reservation

From the moment the ledger reads `reserved` until it reads `published`, the canonical checkout has
to stay exactly as it was. A retry is allowed only under the exact same identity, and the fingerprints
cover the source, the lock, the Python and the artifact byte for byte. Most of these can be undone by
restoring those exact bytes. A fix to a real defect cannot, since the old bytes still hold the defect.

In that checkout, until then:

- Do not run `make train`, `make dev`, `make all` (which runs `make dev` first) or `make clean`, or
  otherwise change the model artifact or its sidecar.
- Do not change the configuration.
- Do not update a dependency lock or a package, or merge a Dependabot or other dependency change.
- Do not update Python, not even to a patch version.
- Do not change the scoring implementation or edit any fingerprinted file, comments included.
- Run no Git command that writes: no new branch, no commit, no switch, rebase, merge or pull, and no
  `git restore`, `git checkout --`, `git stash` or `git reset`. Each can move the fingerprinted files
  or silently put the committed `open` ledger back. Do not pull `main` to retry. `git status` and
  `git diff` only read and are fine.

These hold because the operator follows them. Preflight will not notice: it reads the Python's minor
version and the numerical packages, so a patch update or a changed lock passes it, and only the
identity then refuses.

**What to do after a failed run.** The log line says what the ledger holds. A process killed from
outside (a `SIGKILL`, the system running out of memory) logs nothing: read the `state` field of
`governance/held_out_release.json`, which only reads. If the line says the ledger cannot be read, or
the file cannot be read, treat it as step 3.

1. `nothing was reserved or published`: the ledger is still `open`. Fix the cause; that is an ordinary
   change, and the release has not begun.
2. `the ledger stays reserved`: leave the checkout exactly as it is. If the cause was outside the
   fingerprints (the process was killed, the disk was full, the machine ran out of memory), remove that
   cause outside the checkout and run `make evaluate CONFIRM=yes` again: the same command, under the
   same identity, which rehearses again first.
3. If that retry fails the same way, or the only fix is a change to a fingerprinted file, the
   artifact, the lock or the Python: stop. Do not edit, retrain or update anything to make a run pass.
   No command, branch, pull request or record takes the ledger back to `open`, by design (see "A
   reservation has no way back"); what happens next is a separate decision by the maintainer.

A reservation is an uncommitted local file until the release is published, and it is committed only
then (step 5 of "The official release"). Until then a rollback in that checkout would silently bring
back the committed `open` ledger, and no code can see that: this is the accepted price of making no Git
change mid-release, and the rule above is all that guards it. Anyone with write access can replace the
file at any time; the boundary is operational, not cryptographic.

### What this does not protect against

- *The dataset.* It is public and the split is reproducible: this limits what the
  project says, and keeps nothing from someone who fetches them.
- *Local write access.* Anyone who can write to a checkout can restore or delete its ledger, or
  evaluate in a clone that has not received it. The consistency check may notice in a later pull
  request; it cannot stop it happening.
- *What was already published.* `reports/final_evaluation.md` and this repository's Git
  history hold earlier figures, segments and calibration included, and a commit does not
  remove them. That exposure is open, and the earlier tables stay comparable with the release.

This is a limit on disclosure from the application. It is not differential privacy,
anonymity or cryptographic secrecy.
