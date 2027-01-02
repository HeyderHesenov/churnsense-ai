# Deploying the ChurnSense AI portfolio demo

This is the one deployment the repository supports: a **public, unauthenticated
portfolio demo** of the FastAPI service and the React front end it serves, on one
host. It lists **generated demo customers** and shows the public IBM Telco sample
only as **published aggregates**: that dataset is not in the image, not mounted, and
not on the host at all (§6). What V2 shows is generated too. It is not a SaaS product. It has no accounts, no tenants,
no persistent workspaces and no database, and it must never hold real customer data.

| | Portfolio demo (this document) | A future production SaaS (not built) |
|---|---|---|
| Users | Anonymous visitors | Authenticated users in organisations |
| Data | Generated demo customers; the sample dataset as aggregates only; uploads scored and discarded | Customer-owned data, stored and isolated per tenant |
| Topology | One host: Caddy + one app container, one worker | Load balancer, replicas, shared state, job queue |
| Persistence | None (Caddy's certificates only) | Database, object storage, audit log, backups |


## Deployment status

> **Two observations, from two dates.** The newest is the browser observation of
> **2026-12-05** just below. Everything from "Snapshot of 2026-11-21" up to "Still open" is
> the earlier and fuller check of **2026-11-21**, kept as history: it is not the current
> state. After that check, three pull requests were merged into `main`: the front-end
> redesign (#44, 2026-11-21), the V2 Preview (#47, 2026-11-26) and the portfolio front door
> (#50, merged on **2026-12-05** as `ed1ac0475f3e7164930fd7428c9a251fc441e42b`). **Which
> commit production runs, and whether its build includes pull request #50, has not been
> independently established**: no host or image check has been made since 2026-11-21. Read
> the image labels on the host (§11, and as below) before stating either. The V2 Preview
> remains local only ([V2_PREVIEW_RUNTIME.md](V2_PREVIEW_RUNTIME.md)): no deployed file sets
> either of its switches, and the default build holds no V2 code.

> **The public V2 demo: activated in the repository, not yet deployed.** Since the
> production integration pull request (PR-D, 2026-12-15) the image carries the public V2
> demo's front end beside the default one, `deploy/compose.yaml` gives the app the
> dedicated session workspace tmpfs, and Caddy admits the Data Hub check's upload
> (§5, §7, §9). Since the activation change (2026-12-17) `configs/deploy.yaml` states
> `deployment.v2: public_synthetic`: an image built from it serves the public V2 build,
> and its home is the V2 workspace - `/` opens `/v2`, and the other dashboard pages stay
> at their addresses, secondary. A host that runs an older image serves V1 alone until it
> is activated as §19 says; nothing in this note describes the host.

### Latest observation: 2026-12-05, from a browser

Read-only, in a desktop browser (Chromium, 1440 × 1000) outside the host, without signing in;
no form was sent and nothing was changed.

- `https://churnsense.brimbyway.com/` answered **HTTP 200**, the final URL stayed on that
  domain, and the page title is **ChurnSense AI**.
- The site shows the **redesigned V1 interface**, as observed: the grouped sidebar and tabbed
  pages of design v4 (`docs/frontend/PLAN.md`), which the 2026-11-21 check below did not find.
- Its navigation lists eight V1 routes: `/`, `/explorer`, `/patterns`, `/performance`,
  `/explainability`, `/customer`, `/simulator` and `/batch`. Four were opened (`/`,
  `/performance`, `/explainability`, `/simulator`), and each rendered its content with no
  console error and no failed request; the other four were listed, not opened.
- Every customer shown is a generated `DEMO-` record, under a "Synthetic demo customers"
  banner.
- No link to the V2 Preview and no language selector was visible.
- **Not established:** the deployed commit SHA, the image, and whether the build contains
  pull request #50. This observation reads the pages only. It is not a host check, and none
  of the host facts below (image, labels, memory, TLS, headers) was read again.

Screenshots from this observation, one per opened page:
[overview](assets/screenshots/v1-overview-desktop.png),
[performance](assets/screenshots/v1-performance-desktop.png),
[explainability](assets/screenshots/v1-explainability-desktop.png),
[simulator](assets/screenshots/v1-simulator-desktop.png).

**Snapshot of 2026-11-21: the demo was live** at `https://churnsense.brimbyway.com`: one
VPS, Caddy in front of one app container, the architecture of §1 started as in §9. Checked
read-only from outside on 2026-11-21:

- **DNS:** an `A` record points the name at the host. There is no `AAAA` record (§4).
- **TLS:** a Let's Encrypt certificate for `churnsense.brimbyway.com`, valid from
  2026-11-17 to 2027-02-15, which Caddy renews (§10). HTTP answers 308 to HTTPS. HTTP/2
  is served and HTTP/3 advertised.
- **`GET /health`:** 200, `{"status": "ok", "model_loaded": true}`.
- **`GET /ready`:** 200, `{"status": "ready", "model": true, "dataset": true,
  "frontend": true}`. (`dataset` names the customer book, here the generated one; §11.)
- **Headers on the page:** `Strict-Transport-Security: max-age=31536000`, the CSP of
  §20, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, COOP and CORP `same-origin`, and the permissions policy.
- **Front end:** the live page loads a build from before the front-end redesign (its
  main script holds none of the redesign's sidebar labels).

**On the host**, read read-only by the maintainer on 2026-11-21:

- **Host:** `vps01.brimbyway.com`, Ubuntu 24.04.5 LTS, x86-64 (amd64), 2 CPUs — the size
  §2 estimates.
- **Memory (`free -b`), one snapshot at rest, not under load:** total 4,294,967,296 bytes
  (4 GiB), used 398,015,488 (about 380 MiB), free 1,198,354,432, buffers and cache
  2,699,142,144, available 3,896,951,808 (about 3.6 GiB). No swap.
- **App container `churnsense-app-1`:** up 3 days, **healthy** (its Docker health check,
  §11). Image `churnsense-ai:d64455abaff2`, ID
  `sha256:b837f9dc8146bb5ef0e698aeea566b33d3e3829fa755eb82b284128297fbb79a`. Labels:
  revision `d64455abaff237efe3223c6dcb52d8ce2775750f` (the merge of pull request #42),
  `io.churnsense.source.dirty=false`, evidence
  `1e231a8b6e978bd838a6c62405fade6fa13f306c2858b474b59f3f7a165711c2` (§8). At that moment
  0.15 % CPU and 245.1 MiB of its 1.5 GiB limit (15.96 %).
- **Caddy container `churnsense-caddy-1`:** up 3 days, **running**. It has no Docker
  health check (`deploy/compose.yaml` defines one for the app only), so Docker reports no
  health for it. Image `caddy:2.11.9@sha256:0c2243efcf437ab7f7a978f1027fcf0d4f9be8a75df27b1b3fbc5dbe0ffa8cf0`,
  the digest compose pins. At that moment 0.00 % CPU and 13.21 MiB of its 256 MiB limit
  (5.16 %).

So on 2026-11-21 production ran the image built from `d64455a`, from before the front-end
redesign. The redesign was not merged at that check; it was merged afterwards as pull
request #44. By 2026-12-05 the redesigned interface was live (above), so the production front
end was updated after this check; which commit was deployed is not recorded here.

### Still open

1. **The host's memory use under load is not measured** (§16); only the snapshot at
   rest above. The only measurement under load is of local Docker on 2026-11-10, for the
   earlier layout: the app peaked at 762,073,088 bytes under
   its 1,610,612,736-byte limit, with no OOM, while it still built its book from a mounted
   dataset. The service now holds a smaller, generated book and no dataset, so that
   figure is expected to overstate what is deployed, but that expectation is not
   measured. **Neither the current image nor the VPS's real RAM use is measured** under
   the load of §16; the snapshot above is the host and its containers at rest.

### The next release: the front-end redesign (plan of 2026-11-21)

*A historical plan, written on 2026-11-21; not an active deployment procedure.* The status
it states (the redesign on its branch, not merged, not deployed) was true when it was
written. The redesign was merged afterwards as pull request #44, and #47 and #50 followed
(see the note at the top of this section). The redesigned interface was live by 2026-12-05,
but which of these merges the production build contains is not established. The steps
below are kept as a record of that plan, with their original tags and dates: they are not
instructions for a release today. A future release has to be planned from the state of
`main` and of the host as read at that time (§7, §8, §14, §19).

As written on 2026-11-21: the redesign (design v4, `docs/frontend/PLAN.md`) is on the branch
`feature/frontend-redesign`: six local commits and the final QA's uncommitted checks and
documents. It is not merged and not deployed (it was merged later, as pull request #44). To
release it:

1. Before the pull request, check the front end's dependencies again in `frontend/`:
   `npm audit --omit=dev` (0 on 2026-11-21) and `npm audit --audit-level=high` (passing
   on 2026-11-21), and whether the minimatch advisory accepted in SECURITY.md still
   stands or now has a fix the linters accept. Nothing about it was changed.
2. Commit the final QA, push the branch, open one pull request, wait for every check
   (CI, dependency review, the held-out governance check), and merge it the guarded way.
3. Update the host as §19: the bundle check (§7), a new image tagged with the merge
   commit (§8), `CHURNSENSE_IMAGE=churnsense-ai:<new-tag> docker compose up -d`, then
   `/ready`, the headers and the pages.
4. Keep the tag that runs now, `churnsense-ai:d64455abaff2`, on the host for a roll back
   (§14).
5. Repeat §16 on the host.

### Before it went live

- **2026-11-12, local only:** the then current image (`churnsense-ai:d6687995d4b3-dirty`,
  a local validation build with the uncommitted E8 change) was built and started with
  Compose. The app reported healthy, served generated customers only and answered 404 for
  a dataset ID. No file in it hashed to the pinned dataset, and it had no `data/` folder,
  no `shap_global.json`, no volume and no dataset path that existed. Caddy redirected HTTP
  to HTTPS but could not get a certificate for the placeholder domain, which Let's Encrypt
  refuses. Idle, the app used about 197 MiB (peak 211 MiB after startup and a few reads);
  the load phases of §16 were not run on that image.
- **2026-11-15:** the domain `churnsense.brimbyway.com` was set in `configs/deploy.yaml`
  and `deploy/Caddyfile` (pull request #42), before its DNS pointed at a host.

**Closed, 2026-11-11: the API no longer serves the dataset's rows.** It used to return
all 7,043 customers of the IBM sample (a listing, a lookup by ID, a CSV export, and
attributions that carried their values), against the project's own policy that the
dataset is not redistributed. The public demo now lists generated customers only, and
the dataset is not in its reach: see §6 and "What the demo serves instead of the
dataset" in §20. Since 2026-11-12 the validation sweep is published only at cuts that
cannot be differenced into fewer than 20 churners or stayers (E8, §20), and the two reports
that held the full sweep are no longer tracked; earlier commits still hold them (§20). Since
2026-11-13 those cuts are also read together with the thresholds the immutable release
reports state the sweep at, training breakdowns keep the same 20/20 rule, and one- and
two-year contracts' training churn is withheld (§20). The release reports and earlier
commits still state figures the demo no longer publishes; that is not resolved (§20).

## 1. Architecture

```
internet ──HTTPS 443 / HTTP 80──▶ caddy ──(proxy network: internal, 172.30.10.0/29)──▶ app:8000
                                  172.30.10.2                                           172.30.10.3
```

- **Caddy** (`deploy/Caddyfile`) is the only service with published ports. It
  terminates TLS, redirects HTTP to HTTPS, and reverse-proxies to the app.
- **app** (`Dockerfile`) is one uvicorn process with one worker. It serves `/api/*`,
  the scoring endpoints, and the built front end on the same origin, so the front end's
  relative `/api` calls, its Content-Security-Policy and the same-origin checks work
  unchanged.
- **Two front-end builds in the image, one served.** The image holds the default build
  (`npm run build`, at `frontend/dist`: the dashboard alone) and the public V2 demo's
  build (`npm run build:public-v2`, at `frontend/public-v2`). Which one the service
  serves is decided once, when it starts, by the public V2 gate
  (`churnsense.workspace.public_gate`, read from `configs/deploy.yaml` alone):

  | Gate | Served build | V2 pages and `/api/v2` |
  |---|---|---|
  | Shut: `deployment.v2` absent or `"off"` | `frontend/dist` | Not routed: 404 |
  | Open: `deployment.v2: public_synthetic` (as committed) | `frontend/public-v2` | Routed, each request checked again by `public_gate.require` |

  The chosen build is used for every page (the V1 pages too), `/assets/*`, the icon, the
  not-found shell and `/ready` (`src/churnsense/api/spa.py`). Nothing falls back: if the
  chosen build is missing, `/ready` is 503 and the pages say the front end is not built;
  the other build is never served in its place. The local V2 Preview's switches choose
  nothing here, and its build (`build/v2-preview`) is never in the image.
- **The `proxy` network is `internal`.** Only the two services join it, it has no route
  in or out, and Caddy has a fixed address on it. That address is the only entry in
  `api.trusted_proxies` (`configs/deploy.yaml`).

**Trusted-proxy rule** (`src/churnsense/proxies.py`, `LoopbackOnly` in
`src/churnsense/api/middleware.py`):

- The app answers loopback peers (its own health check) and the configured proxy
  address. Every other peer gets 403 `loopback_only`, as it does locally.
- Only from the trusted proxy does it believe `X-Forwarded-For` and `X-Forwarded-Proto`.
  - The client is the rightmost address the proxy did not itself add, so a visitor
    cannot choose their own address.
  - The scheme becomes `https` only if the proxy says so.
  - A value from the proxy it cannot read is a 400 `invalid_forwarded_header`, never a
    guess.
- uvicorn runs with `--no-proxy-headers`, so nothing else rewrites the peer first.
- Everything after this check sees the visitor:
  - the Host and Origin checks (`TrustedHosts`)
  - the per-client budgets (`RateLimit`)
  - HSTS (`SecurityHeaders`)

**Caddy's side** (Caddy documentation, `reverse_proxy` → Defaults):

- Caddy ignores `X-Forwarded-*` values sent by clients unless they come from its own
  `trusted_proxies`, which is not set here.
- It sets `X-Forwarded-For` to the client's address and `X-Forwarded-Proto` to the
  scheme it received.
- It passes `Host` through unchanged to an HTTP upstream.
- The Caddyfile also drops `X-Forwarded-Host` and `Forwarded`, which the app never
  reads.

## 2. Host prerequisites

- **Host:** one Linux VPS (x86-64 or arm64; the runtime lock covers both) with a public
  IPv4 address (see §4 for IPv6).
- **Size:** an estimate, **not a measurement of a VPS**: 2 vCPU and 4 GB RAM is a
  conservative start (the app container is limited to 1.5 GB, Caddy to 256 MB, the OS
  needs the rest), with ~10 GB SSD. The local measurement (§16) fits the app's limit
  with room to spare; repeat it on the host before relying on the size.
- **Software:** Docker Engine with the Compose v2 plugin. No language runtimes are
  needed on the host.
- **Access:** SSH by key only. Keep automatic security updates on.

## 3. Build versions and pinned images

| Stage | Version | Source |
|---|---|---|
| Front end build | Node 22.23.4 | `frontend/.nvmrc`, `package.json` engines `^22.12.0`, `npm ci` from `package-lock.json` |
| Runtime | Python 3.12.16 | the runtime base image. The model was trained on 3.12.13 (its metadata records it): the same minor version, with the same locked scikit-learn |
| Python packages | `requirements.txt`, installed with `--require-hashes` | the runtime lock (no dev or notebook tools) |

Every external image is pinned by version **and** by the digest of its multi-platform
index, so a rebuild or a `docker compose pull` cannot bring in a different image
silently. `scripts/verify_deploy_bundle.py` refuses any `FROM` or `image:` without a
`@sha256:` digest.

| Image | Version tag | Index digest | Platforms checked | Verified |
|---|---|---|---|---|
| `node` (front end build) | `22.23.4-slim` | `sha256:5ec23b7c622b00547753bc6ffd78085dd868a68aeb41c8e0a1418f033e13d96d` | linux/amd64, linux/arm64/v8 (also arm/v7, ppc64le) | 2026-11-10 |
| `python` (runtime) | `3.12.16-slim` | `sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b` | linux/amd64, linux/arm64/v8 (and six more) | 2026-11-15 |
| `caddy` (proxy) | `2.11.9` | `sha256:0c2243efcf437ab7f7a978f1027fcf0d4f9be8a75df27b1b3fbc5dbe0ffa8cf0` | linux/amd64, linux/arm64/v8 (and five more) | 2026-11-10 |

How the digests were obtained:

- From Docker Hub's registry API (`registry-1.docker.io`), with an anonymous pull token
  from `auth.docker.io`, and read only.
- Each `Docker-Content-Digest` header equals the SHA-256 of the index manifest that was
  returned.
- Each index lists linux/amd64 and linux/arm64. `node:22-slim` currently resolves to
  the same index as `22.23.4-slim`, and `python:3.12-slim` to the same index as
  `3.12.16-slim`.
- `caddy:2` and `caddy:2.11` resolve to a different index for the same v2.11.9 build
  (it also lists riscv64). The versioned tag is pinned.

To update an image: resolve the new tag's index digest the same way, check both
platforms, change the reference and this table together, and rebuild.

**One Debian package above the base image.** The runtime base keeps the digest above.
Its `zlib1g` (`1:1.3.dfsg+really1.3.1-1+b1`) had three findings in the 2026-11-15
baseline scans that list `1:1.3.dfsg+really1.3.1-1+deb13u1` as the fixed version (§8,
"Image scans"), so the build takes exactly that version:

- **Where:** at the start of the `RUN` that installs the runtime lock, before pip, so
  no layer is added and the pip removal is not split.
- **How:** `apt-get update`, then one `apt-get install` of `zlib1g` at that version
  with `--only-upgrade` (nothing new is installed), `--no-remove` (apt may remove
  nothing) and `--no-install-recommends`. There is no `apt-get upgrade`: no other
  package changes.
- **Checked:** `dpkg-query` then reads the installed version, and the build stops
  unless it is exactly `1:1.3.dfsg+really1.3.1-1+deb13u1`. A version Debian no longer
  offers stops the build too; there is no fallback to another one.
- **Cleaned:** `apt-get clean` and the removal of `/var/lib/apt/lists/*` run in the
  same `RUN`, so neither the package lists nor the downloaded `.deb` stay in the image.
- The build therefore needs Debian's archive at that point. `tests/test_deploy.py`
  holds the version, the flags, the order and the clean-up.

A local validation image built with the pin was scanned on 2026-11-15: neither scanner
reports the three findings for it any more (§8, "Image scans"). An image built from the
committed change has not been built or scanned yet.

## 4. DNS

- Point an `A` record for your domain at the host's IPv4 address.
- Caddy needs the name to resolve to the host before it can obtain a certificate.
- **No `AAAA` record yet.** The compose `edge` network has no IPv6. With Docker's
  default userland proxy, IPv6 visitors would reach Caddy from the network gateway, so
  every IPv6 visitor would share one address and one rate budget. Add IPv6 only after
  enabling it on that network and checking that Caddy sees real client addresses.

## 5. Configuration

Two files hold the domain. Change both together; the bundle check (§7) refuses a
mismatch and refuses the example domain.

| File | What to set |
|---|---|
| `configs/deploy.yaml` | `api.allowed_hosts: [<your-domain>, 127.0.0.1]` (keep `127.0.0.1`: the container's own health check uses it). Never `"*"`. |
| `deploy/Caddyfile` | the site address `<your-domain> {` |

**`api.trusted_proxies`:**

- It is `[172.30.10.2]`, Caddy's fixed address in `deploy/compose.yaml`.
- Change it only together with the compose file.
- Entries must be single addresses or ranges no broader than /24 (IPv4) or /120 (IPv6).
  A wildcard, `0.0.0.0/0`, `::/0`, loopback and any broader range are refused when the
  config loads.

**Other settings:**

- `configs/deploy.yaml` must otherwise equal `configs/config.yaml` (apart from the
  deployment policy below). A test and the bundle check enforce this, so limits, risk
  bands and business assumptions cannot drift.
- **Environment variables:** `CHURNSENSE_CONFIG=configs/deploy.yaml` (already set in
  the image and in compose) and `CHURNSENSE_LOG_LEVEL` (default `INFO`).
- **Secrets:** there are none. The service calls no external API.
- **Compose:** needs `CHURNSENSE_IMAGE` (the image tag to run, from §8). Nothing else:
  no dataset path is given, because the telecom dataset is not deployed (§6).

**The deployment policy** is its own section of the configuration, and the only thing
that decides whose customers are listed:

```yaml
deployment:
  mode: public_demo            # local | public_demo
  customer_records: synthetic  # dataset | synthetic
  v2: public_synthetic         # absent or "off": the public V2 gate shut
  # v2_accounts: saas_history  # absent or generated: the 500 accounts; not set as committed
  # v2_forecast: shown         # only beside saas_history; absent or "off": no forecast
```

- `configs/deploy.yaml` states exactly the first three lines: the public V2 gate is open, and
  the service's home is the V2 workspace (`/` opens `/v2`). The bundle check (§7) accepts
  exactly these profiles and refuses
  every other value, key or combination, and a missing section:
  - `{mode: public_demo, customer_records: synthetic}`, or the same with `v2: "off"`
    (quoted: YAML reads a bare `off` as `false`, which is refused);
  - the same with `v2: public_synthetic`: the public V2 demo. It passes only because
    everything it needs is checked whichever profile is stated: both front-end builds
    in the image, the workspace tmpfs in compose and the Data Hub upload path in Caddy;
  - that one with `v2_accounts: generated`, which says the same, or with
    `v2_accounts: saas_history`: V2 shows the generated SaaS history
    ([V2_SITE_DATA.md](V2_SITE_DATA.md)). The image must then hold its file, and its public
    V2 build must open release 2 of V2.5; with any other profile, neither. So opening it is
    one change of two files: this setting, and the switch
    `VITE_CHURNSENSE_V25_RELEASES=1,2` on the Dockerfile's `npm run build:public-v2`;
  - that last one with `v2_forecast: shown`, which shows the forecast
    ([V2_SITE_DATA.md](V2_SITE_DATA.md#the-forecast)), or with `v2_forecast: "off"`, which says
    the same as leaving it out. The public V2 build must then open release 4, and only then.
- The gate was opened by its own reviewed change (2026-12-17), after the packaging change
  (PR-D); putting it on a host is a deployment (§19). Only this file opens it: no
  environment variable does, and the local preview's switches neither open it nor are
  opened by it.
- `public_demo` with `customer_records: dataset` does not load at all
  (`ConfigError`): the combination that would list the dataset's rows to anonymous
  visitors cannot be configured.
- It is read from nothing else. The proxies and the host names (above) are network
  settings; they do not select the data.
- `configs/config.yaml` states `local` and `dataset`: on a developer's machine, on
  loopback, the service builds its book from the dataset as before.

## 6. Model packaging, and which data is deployed

The image holds exactly these runtime files (`.dockerignore` is an allowlist):

- `artifacts/model.joblib` and `model_meta.json`
- `artifacts/public_evidence.json` and `demo_explanations.json` (below)
- `governance/held_out_release.json`
- `reports/association_ranking.csv` and `reports/model_comparison.csv`
- only with `v2_accounts: saas_history` (§5; not as committed): `site_data/accounts.sqlite3`,
  the generated SaaS history as V2 shows it, with the answers of its forecast. The build makes
  it (§8), and there alone trains the forecast's model: neither that model nor the stored proof it
  is checked against (`reports/saas_forecast/`) is in the image. It holds 15,989 made-up
  accounts and no row of the telecom dataset, of the generator's hidden truth or of its
  damaged tables.

**The model** is not in git. Build from the checkout that holds the approved artifact;
never retrain for a deployment. It is served from inside the image, so a rollback
brings the matching code and model back together.

**The telecom dataset (IBM Telco) is not in the image, not in the build context, not
mounted into the container, and not on the host.** Below, "the dataset" is always that one.

*Why.* The IBM Telco sample is Apache-2.0 licensed, and this project's policy is not to
redistribute it (`docs/MODEL_CARD.md`). A public, unauthenticated API that lists its
rows redistributes it, whatever the image holds. Keeping the file in the container and
trusting every route never to hand a row out would rest the policy on the absence of
bugs. So the file is not there: a route cannot return what the process does not have.

*What the service lists instead.* 2,000 **generated demo customers**
(`src/churnsense/demo/customers.py`): a pure function of a size and a seed that opens
no file and takes no frame, so no value in it was sampled, copied or perturbed from a
dataset. Their IDs are `DEMO-` and six digits. They have no outcome and no protected
attribute. The served model scores them through the same path as `POST /predict`.
Every customer listing, lookup, export, example and explanation is of these, and each
is labelled synthetic (the partition is `synthetic`, the outcome `withheld`, the status
`active`).

*What it shows of the dataset.* Aggregates only, read from
`artifacts/public_evidence.json`: observed churn overall and per risk band, the
breakdowns of the training partition, the validation sweep's totals per threshold, the
validation metrics, calibration bins and segments, and the validation sample's feature
ranking. Every group of fewer than 20 customers has no rate in it, and a table hides
the further groups that would give one away (`src/churnsense/suppression.py`). It is a
closed format (`src/churnsense/evidence.py`): every key is named, every count and rate
is checked when the service reads it, and it is bound to the model, the dataset pin,
the split and the threshold. A file that breaks a rule, or belongs to another model, is
refused.

*How the two files are made.* Once, by the maintainer, on a machine that has the
dataset:

```sh
make demo-data
```

It reads what the service reads at every local start (training and validation
outcomes; the test partition's are withheld by `churnsense.book`), fits nothing, runs no
final evaluation, and writes two new files beside the model. It refuses a dataset the
model was not trained on, and a generated customer that happens to have a dataset
customer's exact inputs. Every figure that splits validation customers by score is
written at one set of cuts only, chosen so that at least 20 churners **and** 20 stayers
lie between any two (`churnsense.score_disclosure`): the sweep, the calibration bins and
the operating point. The validation segments at the threshold and the observed churn
per risk band keep the same rule, with complementary suppression, and no validation
histogram is written. Where no such cuts exist, no sweep is written and the pages say
why. The service's reader checks all of it again at start. `demo_explanations.json` holds attributions of 300 generated
customers against a background of 100 generated customers: nothing of the dataset is in
it. `artifacts/shap_global.json` (`make explain`'s cache) holds 300 **validation rows**
and is therefore **not** in the image; the bundle check refuses it anywhere.

*What readiness does.*

- A generator that fails, a published file that is missing, malformed, or bound to
  another model, or attributions that are not of the customers being listed, leave the
  book unbuilt. `/ready` then answers 503 with `"dataset": false`, every data route
  answers 503 `demo_data_unavailable`, the container stays `unhealthy`, and Caddy does
  not start.
- **Nothing falls back to other data.** The dataset's loader is not on this path.
- **A dataset file beside a public demo keeps it down.** In `public_demo` mode the
  service refuses to build its book if the configured dataset file exists: a file that
  should not be there is a misconfiguration, not something to ignore.

**What the image is not:**

- **Not a public file server.** The front end route serves only the served build's
  `assets` files (`frontend/dist/assets` while the V2 gate is shut, `frontend/public-v2/assets`
  where it is open), by a strict name pattern. The model is never reachable as a file
  over HTTP.
- **Not for a public registry.** Whoever can pull the image has the bundled model (a
  pickle). The image holds no dataset row, so that is the only reason left.

## 7. Bundle integrity check

Run this before every build, in the checkout. It refuses the example domain until you
set yours:

```sh
.venv/bin/python scripts/verify_deploy_bundle.py
```

It checks the following without loading the model:

- **Release:** the ledger passes the service's own strict reader
  (`churnsense.evaluation.release`: exact keys, formats and its digest) and is
  `published`.
- **Model:** `model.joblib` hashes to the `model_sha256` its metadata records, and it
  is the model the release names, at the same threshold.
- **Dataset pin:** the SHA-256 pinned in `configs/config.yaml` is the one the release
  names. No dataset file is checked: none is deployed.
- **Published evidence:** it has exactly the format's top-level keys; it is bound to
  that model, that dataset pin, the split and the threshold; and no customer column is
  a key anywhere in it. The check does not read the figures themselves: the service's
  strict reader does that at start (§6), and it needs the model stack this check never
  loads.
- **Demo attributions:** computed for that model; exactly the builder's keys and no
  other; they name the generated book by its hash, and every row in them is one of that
  book's customers, whole (the check generates the book itself to compare).
- **The telecom dataset by no other name:** in the image, no file hashes to the pinned dataset,
  whatever it is called and wherever it sits.
- **The accounts V2 shows:** in the image, the configuration and the public V2 build agree
  (§5). With the generated history, `site_data/accounts.sqlite3` is there, was made by this
  source for the site's seed and scale, and its rows hash to what the file says of them;
  with the 500 accounts there is no such file, and never another in that folder.
- **Lock:** it pins the scikit-learn version that trained the model.
- **Images:** every external image is `name:version@sha256:<digest>`.
- **Configuration and wiring:**
  - `configs/deploy.yaml` is valid, states `deployment: {mode: public_demo,
    customer_records: synthetic}`, and otherwise differs from the development config
    only in its two `api` keys.
  - The compose network gives Caddy the trusted address.
  - The app publishes no port and **mounts nothing of the host**: any volume, another
    container's volumes, a config, a secret, a device or an environment file on the app
    is refused, and so is any mention of `CHURNSENSE_DATASET`.
  - The app's tmpfs mounts are exactly `/tmp` and `/run/churnsense-v2`. The workspace
    mount states exactly `size` (at least the workspaces' worst case, §9), `uid=10001`,
    `gid=10001`, `mode=0700`, `nosuid`, `nodev` and `noexec`, and nothing else; a
    tmpfs over `/run`, a volume in its place or a missing size is refused.
  - Nothing unchecked is merged in: the app may not `extends` another file's service,
    `compose.yaml` may not `include` another file, and no override file
    (`compose.override.yaml` and its three other spellings) may sit beside it, since
    `docker compose up` would merge one unasked.
  - The Caddyfile site equals the allowed host.
  - Caddy's body limits: `@upload` and `@other` name exactly the same five paths (V1's
    three batch paths, `/api/v2/imports/preview` and `/api/v2/imports/files`); `request_body @upload` is `6MB`,
    `request_body @other` is `64KiB`, there is no other `request_body`, and
    `read_body` is `30s`. A test holds the five paths equal to the app's own upload
    paths (`BATCH_PATHS` and what the open public gate registers).
  - `.dockerignore` re-includes exactly the expected paths, and excludes again, after
    them, every front-end build or install made on the host: `build`,
    `frontend/node_modules`, `frontend/dist` and `frontend/public-v2`. The image builds
    both front ends itself.
  - The domain is not a documentation domain.

It only reads. When every check passes it prints one fixed line to stdout,
`deployment bundle ready`, and nothing else: no hash prefix and no file contents are
written to stdout. When bundle validation finds problems it prints nothing to stdout;
each problem is written to stderr as a diagnostic `PROBLEM:` line, and the exit status
is 1. Wrong command-line usage is a different case: the argument parser reports it and
the exit status is 2. Its release reader imports pandas and numpy, never scikit-learn,
joblib or the model.

The image build runs it again with `--in-image` on the copied files. That run also
requires both front-end builds, each whole (`index.html` and its scripts) and each its
own profile's: `frontend/dist` makes no V2 request; `frontend/public-v2` makes the public
demo's session request and holds none of the local V2 Preview's words. A build holds
only its `index.html`, `favicon.svg` and `assets/<name>` files of the types the service
serves (no source map, no nested folder, no other file). And it refuses:

- the example domain;
- any file under `data/`, the dataset's own file name anywhere, and
  `shap_global.json` anywhere (it holds validation rows);
- `.egg-info`, `.env*`, `.git`, `audit-reports/`, tests, the held-out report, other
  reports, and keys;
- any other front-end folder or file: the local V2 Preview's build, the front end's
  sources, `node_modules`, a `package.json`;
- a package installer in the image's own Python, the interpreter the check runs on:
  pip importable, pip's distribution metadata, the `pip` package or a `pip-*.dist-info`
  or `pip-*.egg-info` in any site directory or `sys.path` entry, a `pip`, `pip3` or
  `pip3.12` command in any `PATH` directory (a dangling link counts), or a pip wheel in
  `ensurepip/_bundled`. There is no option to waive this one. The run in the checkout
  does not check the interpreter: a development environment has pip.

For a local test build only, waive the domain check with
`--build-arg ALLOW_EXAMPLE_DOMAIN=1`, or with `--allow-example-domain` on the command
line. Never use it for an image you deploy.

## 8. Build the image

An image tag must never claim a commit the build context does not match. Get the build
command from the provenance helper. It only reads git and prints; it never runs Docker.

Run the helper, and the command it prints, **from the repository root**. The command
always ends with the build context `.` — exactly once, as its last argument — and `.`
is whatever directory the command is run in: from `deploy/` it would be the wrong
context. The helper prints the directory to run it in on stderr.

```sh
.venv/bin/python scripts/image_provenance.py                        # prints: docker build --tag … .
.venv/bin/python scripts/image_provenance.py --build-arg ALLOW_EXAMPLE_DOMAIN=1   # local test build only
```

The tag depends on the build context (every path `.dockerignore` re-includes, plus
`Dockerfile` and `.dockerignore`):

| Build context | Tag | Labels |
|---|---|---|
| No change, staged or not, and no untracked file | `churnsense-ai:<12-char commit>` | `io.churnsense.source.dirty=false` |
| Anything else | `churnsense-ai:<12-char commit>-dirty` | `io.churnsense.source.dirty=true` |

- Files outside the build context (an untracked `audit-reports/`, say) neither enter the
  image nor make it dirty.
- The labels `org.opencontainers.image.revision` (the full commit) and
  `io.churnsense.source.dirty` are set from the same values.
- Built without the helper, the image says `unknown` for both, never "clean".
- To check a built image:
  `docker inspect --format '{{json .Config.Labels}}' churnsense-ai:<tag>`.
- Deploy only clean tags. A `-dirty` image is for local validation.
- The model artifact is ignored by git, so git cannot vouch for it. The bundle check's
  hash does (§7).
- The published evidence (`artifacts/public_evidence.json`) is ignored by git too. The
  helper passes its sha256 as `EVIDENCE_SHA256`, the image labels it
  `io.churnsense.evidence.sha256`, and the build refuses a missing hash or one that is
  not the copied file. The label is where to read which evidence an image serves.

**Front end stage:** `npm ci` (install scripts are disabled by `frontend/.npmrc`), then
`npm run build` and `npm run build:public-v2`.

**Accounts stage:** where the configuration names the generated history, it makes the one
file V2 reads of it, and stops the build unless the generated tables have the hashes this
source expects. Only that file leaves the stage; with other accounts, nothing does.

**Runtime stage** (its first step is a stage of its own, which the accounts stage shares):

- Installs the hash-locked runtime packages, runs `pip check`, and then removes pip in
  the same `RUN`: the package, its commands and the wheel `ensurepip` bundles. The
  image's final filesystem holds no pip, and the bundle check refuses one that does
  (below, "pip in the base image").
- Copies the source and the approved files (never the dataset, never
  `shap_global.json`) and runs the bundle check, with the evidence's hash.
- Runs `python -m churnsense.demo.migrate --check` on the copied evidence (below): no
  image exists unless the file passes.
- Compiles the source, and drops to the non-root user `churnsense` (uid 10001, in its own
  group `churnsense`, gid 10001: the owner the workspace tmpfs states, §9). No `data/`
  folder is created: there is nothing to mount.

To get the image to the host, either build it there from the same checkout, or
`docker save … | ssh host docker load`. Do not push it to a public registry.

### pip in the base image

**What the base image holds.** `python:3.12.16-slim` installs pip 25.0.1, the version
CPython 3.12's `ensurepip` bundles, in four places: the `pip` package with its
`pip-25.0.1.dist-info` in `site-packages`, the commands `pip3` and `pip3.12`, a `pip`
link to `pip3` (in a layer of its own), and the wheel
`ensurepip/_bundled/pip-25.0.1-py3-none-any.whl`. This was read from the published
layers of both linux/amd64 and linux/arm64 through the registry API on 2026-11-15.
Moving to a later 3.12 image does not change it: the 3.12 branch still bundles 25.0.1.

**What is known against pip 25.0.1** (OSV, 2026-11-15; each also has a PYSEC alias):

| Advisory | Fixed in | Here |
|---|---|---|
| CVE-2025-8869 (GHSA-4xh5-x5gv-qwph): tar symlinks not checked | 25.3 | Does not apply on Python 3.12. The flaw is in pip's own fallback for extracting tar files, which pip uses only when the `tarfile` module lacks PEP 706 extraction filters; Python 3.12 has them |
| CVE-2026-1703 (GHSA-6vgw-5pg2-w6jp): path traversal | 26.0 | pip is removed from the final filesystem |
| CVE-2026-3219 (GHSA-58qw-9mgm-455v): a tar and ZIP file read as ZIP | 26.1 | pip is removed from the final filesystem |
| CVE-2026-6357 (GHSA-jp4c-xjxw-mgf9): functionality from an untrusted control sphere | 26.1 | pip is removed from the final filesystem |
| CVE-2026-8643 (GHSA-wf93-45jw-7689): entry point names escape the scripts directory | 26.1.2 | pip is removed from the final filesystem |
| CVE-2026-13346 (GHSA-qwm4-qh6w-59xr): doubly encoded package URLs | 26.2.0 | pip is removed from the final filesystem |

**What the build does.** pip runs once, to install the hash-locked runtime packages and
to run `pip check`. Every package file is checked against its hash before pip unpacks
it. In the same `RUN`, `python -m pip uninstall -y pip` removes the package, its
metadata and the commands it installed; `rm -f` then removes any `pip`, `pip3` or
`pip3.12` command or link still in `/usr/local/bin`, and the wheel `ensurepip`
bundles. The bundle check, run later in the build by the image's own Python, refuses
the image if any of these is left (§7). Nothing the service runs uses pip. In a
running container, `pip`, `python -m pip` and `python -m ensurepip` no longer work,
and neither does a virtual environment created with pip.

**What stays: pip's bytes in the base layer.** An image is a stack of read-only
layers. A later layer cannot take a file out of an earlier one; it can only mark it as
deleted. The base image's layer therefore still carries pip 25.0.1, and anyone who
unpacks the image's layers one by one can read it. What a scanner reports depends on
what it reads:

- **A scan of the final filesystem** (the container as it runs; Trivy's and Grype's
  default for an image) should find no pip at all.
- **A scan of every layer** (for example `grype --scope all-layers`) can still report
  pip 25.0.1 and the advisories above, from the base layer.

This project does not claim that every layer of the image is free of known
vulnerabilities. That would take an all-layers scan with a clean result that can be
trusted, which pip's base layer rules out for now. The one all-layers scan run so far
did not report pip at all, for a reason not established ("Image scans", below).
Removing the base layer's copy would take a base image built without pip.

### Image scans

**What was scanned.** Two images, both on 2026-11-15 and both linux/arm64:

- **Baseline:** `churnsense-ai:f21ef138fbde`, built from commit `f21ef13` (config
  `sha256:c72be29f…`), before the `zlib1g` pin (§3).
- **Validation:** `churnsense-ai:f21ef138fbde-dirty` (index `sha256:d1ede13e…`, config
  `sha256:37d35ede…`): commit `f21ef13` plus the uncommitted pin, so it is labelled
  `io.churnsense.source.dirty=true`, and built with `ALLOW_EXAMPLE_DOMAIN=1`. It is a local
  validation build, not a release image and not one to deploy (§8: deploy only clean
  tags). An image built from the committed change has not been built or scanned yet.

The counts are package-CVE pairs, not distinct CVEs: one CVE in four packages is four.

| Image | Scanner and scope | Critical | High | Medium | Low | Negligible | Unknown | Total | Distinct High CVEs |
|---|---|---|---|---|---|---|---|---|---|
| Baseline | Trivy 0.76.2, final filesystem | 0 | 49 | 90 | 65 | — | 5 | 209 | 13 |
| Baseline | Grype 0.121.3, squashed (final filesystem) | 0 | 61 | 68 | 17 | 50 | 16 | 212 | 19 |
| Baseline | Grype 0.121.3, all layers | 0 | 61 | 68 | 17 | 50 | 16 | 212 | 19 |
| Validation | Trivy 0.76.2, final filesystem | 0 | 47 | 89 | 65 | — | 5 | 206 | 11 |
| Validation | Grype 0.121.3, squashed (final filesystem) | 0 | 59 | 67 | 17 | 50 | 16 | 209 | 17 |

- **Databases:** trivy-db v2 updated 2026-11-15T07:02:44Z; Grype v6.1.10 built
  2026-11-15T06:19:39Z. Neither was refreshed between the baseline and validation scans.
- **Not run:** an all-layers scan of the validation image.
- **Severities:** the two scanners rank some CVEs differently, each from its own
  sources. Both rankings are quoted as given. The findings that remain, and how they are
  handled, are in `SECURITY.md` ("Dependency audits").

**Smoke of the validation image.** The service ran from the validation image with
`docker run` and `--network none`, so this was not the Compose deployment: Caddy, TLS and
the public network were not part of it.

- The container: non-root (`churnsense`), read-only root filesystem, every capability
  dropped, `no-new-privileges`, no mounts and no published port. It became healthy.
- The smoke checks: 45 of 45 real assertions passed, none failed or was skipped. Its
  eight information entries are not counted as tests.
- `/health` reported the model loaded; `/ready` reported the model, the generated
  customers and the front end ready.
- The listing held 2000 generated customers, and the three real IBM customer IDs it
  asks for answered 404.
- One prediction returned `0.8029793735676088` (risk band Critical, threshold 0.36), the
  same as on the baseline image.
- One explanation added up to its prediction within `1.11e-15`. The global explanation
  is computed on generated customers (`synthetic`).

**pip.**

- Neither scanner found pip in the final filesystem of either image. The build's
  bundle check (§7) says the same, and so does a check run inside each built image: no
  `pip` module, no metadata, no command and no wheel bundled with `ensurepip`.
- Grype's all-layers scan (`--scope all-layers`), run on the baseline image only, did
  not report pip 25.0.1 either. It returned exactly the squashed result. Why is not
  established.
- That is not evidence that the base layer is free of pip. The layer reading above shows
  it is there.

**zlib1g.** The baseline scans list three findings against `zlib1g`
`1:1.3.dfsg+really1.3.1-1+b1`, with `1:1.3.dfsg+really1.3.1-1+deb13u1` as the fixed
version: CVE-2026-85091, CVE-2026-27171 and CVE-2026-76844. They are the reason for the
pin in §3.

- The validation image holds `1:1.3.dfsg+really1.3.1-1+deb13u1`, as `dpkg-query` in the
  image and Trivy's package list show. Neither scanner reports any of the three for it.
- Nothing else changed between the two scans. No finding was added and none changed
  severity. In Trivy's package list and in `dpkg-query`'s, `zlib1g` is the only package
  whose version differs.
- CVE-2026-76844's published description concerns webpack-dev-middleware, not zlib.
  Both scanners still map it to `zlib1g` through Debian's data. This was not
  investigated further.
- This removes those three findings only. The other OS findings remain (`SECURITY.md`).

### The published evidence: from the builder to a running container

The file every public page reads its figures from (evidence format 4) goes through these
checks, in order. Each one refuses rather than passes along.

1. **Written.** Only `make demo-data` (the builder) or `python -m churnsense.demo.migrate`
   (the data-free migration) writes it. Both run the strict reader, the joint disclosure
   guard over every training table (`churnsense.joint_disclosure`) and the disclosure
   audit (`evidence.audited`), and write nothing when any of them refuses.
2. **Baked.** Git ignores the file. `.dockerignore` re-includes it and the `Dockerfile`
   copies it into the image.
3. **Checked before the image exists**, in the build step that also runs the bundle check:
   - **The bundle check** (`scripts/verify_deploy_bundle.py --in-image`) checks:
     - the top-level keys, and `format` 4;
     - the identity: model hash, dataset hash, split and threshold, against
       `model_meta.json`;
     - the dataset pin;
     - that no customer column appears;
     - that the file's sha256 equals `EVIDENCE_SHA256`.
   - **`python -m churnsense.demo.migrate --check`** gives the copied file to the
     migration's own validation and requires it unchanged: the strict reader, the joint
     guard's fixpoint and the audit, with the release reports' and the dataset's public
     figures. It reads no dataset and writes nothing.

   Either one failing stops the build, so no image is made from a file the pipeline
   would not publish.
4. **Labelled.** The image carries `io.churnsense.evidence.sha256`: the sha256 of exactly
   the bytes that passed.
5. **Not replaceable while running.**
   - The file lives in an image layer owned by root, and the service runs as uid 10001.
   - The container is `read_only: true`; its only writable places are its two tmpfs
     mounts, `/tmp` and the public V2 workspaces' `/run/churnsense-v2` (§9).
   - The compose file mounts nothing; the bundle check refuses volumes, configs, secrets,
     `env_file`, `extends` and override files (`check_nothing_mounted`).
   - Changing the file means building a new image, which runs step 3 again.
6. **Read again at start.** The service's strict reader (`evidence.parse`) checks:
   - `format` 4;
   - the full identity: model, dataset, split, threshold, minimum cell and risk bands;
   - the hidden reasons;
   - that the tables agree with one another.

   On any failure the service answers 503 `demo_data_unavailable`, `/ready` fails, the
   container is unhealthy and Caddy does not start. It does not re-run the joint guard on
   every start (2-15 s); step 3 already did, on the same bytes.

What this does not do: the label is not a signature. Whoever can build an image can label
it as they like. The chain guarantees that every image built from this repository holds a
file the publication pipeline accepts, named by its hash. It does not protect against
someone who controls the build itself.

### What the independent disclosure check covers, and what it does not

The joint guard is checked in the tests against a referee written separately from it,
`tests/joint_oracle.py`.

What the referee models, as an outsider:
- one unknown per published count;
- each two-way table's cells adding up to its margins, and each one-way table to the
  partition;
- the same customers counted twice as one count;
- a group inside another as a bounded difference.

  In the tests, the "same" and "inside" relations come from the true population, not from
  the published sizes.
- `0 <= churned <= customers`.

It reads ranges over every whole-number completion with mixed integer programs.

Its exact coverage:
- **Determined sums of up to `size` distinct hidden groups.**
  - Size 3 in the four review cases (the 403/92 - 313/75 subtraction, its reverse, a
    margin rebuilt from a shown row, five stayers), at 20 churners and 20 stayers.
  - Size 2 in the twenty random populations and the overlapping-tables case, at 8.
  - Size 1 in the controls.
- **Determined differences** of nested groups.
- **Not covered:**
  - **A determined sum of more than three hidden groups is not checked by the referee.**
    Only the joint guard's own search covers those, so they are not independently
    verified.
  - The lifecycle's median tenures are not modelled by the referee. Their bound is
    tested on the guard directly.
  - The referee never runs on the published file in CI. It was run once, by hand, on the
    migrated real file: relations read off the published sizes, single groups and
    differences, 0 violations. That run is evidence, not a recurring check.

## 9. Start

```sh
cd deploy
CHURNSENSE_IMAGE=churnsense-ai:<tag> docker compose up -d
docker compose ps        # app: healthy; caddy: running
```

How the two containers start:

- **Caddy** waits for the app's health check to pass (`depends_on: service_healthy`).
- **The app:**
  - mounts nothing of the host (§6);
  - runs with a read-only root filesystem and a 384 MB memory-backed `/tmp`, which
    holds uploads over 1 MB while they arrive and the numba and matplotlib caches;
  - has a second, dedicated tmpfs at `/run/churnsense-v2` for the public V2 demo's
    session workspaces (one folder and one SQLite file per anonymous session,
    `src/churnsense/workspace/public_storage.py`): memory only, `size=128m`, owned by
    the image's user (`uid=10001`, `gid=10001`), `mode=0700`, `nosuid`, `nodev`,
    `noexec`. The service checks it through `/proc/self/mountinfo` before using it and
    has no fallback: not `/tmp`, not the disk, not a host path. With the gate open (as
    committed) `/ready` answers 503 unless it passes that check and takes a write; while
    the gate is shut nothing is written to it.
    - **Why 128m.** At most 32 workspaces exist at once, each database at most 384 pages
      of 4,096 bytes (1.5 MiB): 48 MiB. A rollback journal holds at most a header and each
      original page with 8 bytes beside it, and only the 4 database slots write at once:
      about 6 MiB. With a page per folder, the worst case is about 54 MiB
      (`WORKSPACE_WORST_BYTES` in the bundle check, which refuses a smaller mount);
      128 MiB holds it 2.3 times over. A tmpfs takes memory only for what it holds, and
      it counts against the container's 1.5 GB limit while it does.
  - has no capabilities, `no-new-privileges`, and `init: true`;
  - is limited to 1 CPU and 1.5 GB RAM; measured locally in the earlier layout, its
    peak was about 47% of that limit (§16).

## 10. TLS

- Caddy obtains and renews the certificate automatically for the site address, using
  the `caddy_data` volume.
- Ports 80 and 443 (TCP) must be reachable; open UDP 443 as well for HTTP/3.
- Firewall: allow inbound 22 (from your address only, if possible), 80, 443/tcp and
  443/udp. Deny everything else.
- **HSTS:** the app sends `Strict-Transport-Security: max-age=31536000` on HTTPS
  responses (from the trusted `X-Forwarded-Proto`). Make sure HTTPS works before
  sharing the URL, since browsers will remember it.

## 11. Health and readiness

| Endpoint | Meaning | Status codes |
|---|---|---|
| `GET /health` | Liveness: the process answers. Says whether a model is loaded. | Always 200 (`ok` or `degraded`) |
| `GET /ready` (also `/api/ready`) | Readiness: the model is loaded, the customer book is built, the served front end is built (§1: the public V2 build where the gate is open, the default one otherwise), and, where the gate is open, the workspace tmpfs passes its check. | 200 `ready`, else 503 `not_ready` with which part is missing |

**How readiness works:**

- The book is built once, at startup, so the first visitor does not wait for it.
- `/ready` only reads what is in memory. It never loads, reads or scores anything, and
  it names no path or reason; the log says why.
- **Healthy container, wrong data:** a model, demo data or front end that is missing
  or fails its check leaves the container `unhealthy`, but still running, so the log
  explains it. (`/ready` still calls the book `dataset`: the field name is kept.)
- **Probes:** the container health check calls `/ready` on `127.0.0.1` from inside the
  container. From outside, probe `https://<your-domain>/ready`.
- **No automatic recovery from a failed startup build.** If the book fails to build at
  startup, readiness stays 503 and Caddy never starts, because it waits for a healthy
  app. Everything the book is built from is inside the image, so the cause is a broken
  image: fix the bundle (§7) and redeploy. A restart alone changes nothing.
- **The readiness read takes no lock**, so a health check never waits on a rebuild.

## 12. Logs

```sh
docker compose logs -f app      # startup, refusals (sampled), errors; never upload contents
docker compose logs -f caddy
```

- Logs are rotated by Docker (`json-file`, 3 × 10 MB per service).
- There is no access log. uvicorn runs with `--no-access-log`, because the request
  scope carries the visitor's address after the trusted-proxy rule, and Caddy's own
  access log is off. Both would record visitors' IP addresses, which is personal data;
  turn one on only deliberately, with a retention period.
- The app logs refusals in samples (the 1st, 10th, 100th…), never upload contents.

## 13. Restart

```sh
docker compose restart app      # the model and book load again (no state is lost)
```

## 14. Roll back

Every image is tagged with its commit. To roll back:

```sh
CHURNSENSE_IMAGE=churnsense-ai:<previous-tag> docker compose up -d app
```

- The model and ledger are inside the image, so a rollback can never pair code with a
  model it was not built with.
- The published evidence is inside the image too, bound to that model: a rollback
  brings the matching aggregates back with it.
- Keep the last two or three tags on the host (`docker image ls churnsense-ai`).
- **Back from the public V2 demo to V1.** An image built before the gate opened states it
  shut, so it serves the dashboard alone; the activation's compose and Caddyfile serve it
  unchanged (§19), but the activation's own rollback restores the previous ones as well.
  The V2 image stays on the host, so activating it again is the same step with its tag.
  Each visitor's V2 workspace lives in the app's tmpfs and ends with the container, by
  design: a rollback keeps no session.

## 15. Backups

There is no application data to back up: uploads are scored in memory and discarded.

Keep these:

- The Caddy volumes (`caddy_data`, for certificates and the ACME account), or let Caddy
  issue certificates again.
- An offline copy of the approved model artifact, the two demo files and - on the
  maintainer's machine only, never on the host - the dataset (with their SHA-256
  hashes), and of the image tags you deploy.

## 16. Resource monitoring and the memory measurement

**Status: LOCAL DOCKER MEASUREMENT DONE (2026-11-10), FOR THE EARLIER LAYOUT. THE
CURRENT IMAGE AND THE VPS ARE NOT MEASURED.** The demo now runs on the VPS (see
"Deployment status"); its memory there has still not been measured. The figures below were taken while the app
built its book from a mounted dataset (7,043 customers). It now holds 2,000 generated
customers and reads its aggregates from a file, so they are expected to overstate the
current image's use, but that expectation is not measured. Repeat the procedure before
relying on them.
The app container's memory was measured in local Docker, and the figures are below. The
real RAM use of a VPS — the host, Caddy and the app together, on the deployment's own
machine — has not been measured: repeat the procedure there. Startup time was not
recorded.

**Local measurement, 2026-11-10.**

- **Image:** `churnsense-ai:c8495555f955-dirty` — commit `c8495555f955` with the
  uncommitted deployment work, a local validation build (§8), not a deployable tag.
- **Container limit:** `memory_max` = 1,610,612,736 bytes (1,536 MiB), the
  `deploy/compose.yaml` limit; 1 CPU.
- **Conditions:** local Docker, one machine; Compose with the dataset mounted; the
  helper run inside the app container against `127.0.0.1:8000`, so every request came
  from one client and bypassed Caddy; synthetic customers only. The helper's own
  process runs in the same cgroup, so the payloads it builds are in the figures.

| Run | Phase | Answers | `memory_peak` (bytes) | MiB | `oom` / `oom_kill` |
|---|---|---|---|---|---|
| First full run (`--phases all`) | `idle` | ready | 560,562,176 | 535 | 0 / 0 |
| | `typical` | 5 × 200, 5 × 503 `explanations_busy` | 675,258,368 | 644 | 0 / 0 |
| | `one-client-max` | 2 × 200, 1 × 429, 9 with no status recorded (see below) | 762,073,088 | 727 | 0 / 0 |
| Isolated re-run (`--phases one-client-max`) | `one-client-max` | 2 × 200, 3 × 429 `batch_busy`, 7 × 429 `rate_limited`; `transport_errors` = `{}` | 439,963,648 (`memory_peak_before` 222,130,176) | 420 (212) | 0 / 0 |

- **Highest peak seen:** 762,073,088 bytes, 47% of the limit. No OOM and no OOM kill in
  any run.
- **Every `memory_peak` is cumulative** since the container's cgroup was created (see
  "Reading `memory_peak`" below): the 762,073,088 is the maximum of the whole first
  run, startup included, not the last phase's own peak.
- **The typical phase behaved as designed:** both batches and three explanations were
  answered 200, and the other five explanations 503 `explanations_busy`.
- **The nine results without a status are explained.** The first run used an earlier
  helper that recorded any failed send as `0`. Re-run alone with the current helper,
  all twelve uploads were answered over HTTP: the seven the `batch` budget refused got
  429 `rate_limited`. For three of those seven the upload was cut off while still
  being sent (`send_interrupted`: `ConnectionResetError`) — the service answers a
  spent budget before it reads the body, then closes — and the 429 was still read.
  They were refusals by design, never failures to reach the service. The first run
  split differently (one `batch_busy`, nine refused early) because the typical phase
  had just spent part of the same budget.

**Procedure** (local first, then on the host):

1. Build an image (§8) and start Compose (§9).
2. Wait for `docker compose ps` to show `healthy`, and record how long it took.
3. Run the load **inside** the app container, so its own cgroup is measured:

   ```sh
   cd deploy
   docker compose exec -T app python - --phases all < ../scripts/measure_capacity.py
   docker stats --no-stream churnsense-app-1 churnsense-caddy-1
   ```

   The helper sends synthetic customers only (built from the contract's example
   records). It never reads the dataset file, never trains or evaluates, and never runs
   Docker. Its phases are:

   - `idle`: memory once ready.
   - `typical`: two 10,000-row batches (every batch slot) and eight explanations
     (more than the explanation slots), at once.
   - `one-client-max`: as many ~5 MiB uploads as one client may have in flight (12).
     The per-client budgets apply, so this is what one visitor can cause.
   - `readers`, not part of `all`: eight readers at once for 40 seconds, on the accounts page,
     one account with its 52 weeks, the summary and the cohorts. It needs an image that shows
     the generated history. `answer_times` gives, for each kind of answer, the median, the 95th
     percentile and the longest, in milliseconds.

**Evidence to record.** Each phase prints one JSON line:

- `http`: the HTTP answers, counted by status and the service's `error` code
  (`"429 rate_limited": 7`). A 429 or a 503 is an answer — the service turning a
  request away as designed — and is never counted as a failure to connect.
- `transport_errors`: the requests that got **no** HTTP answer, counted by the stage
  that failed (`connect`, `send`, `response`) and the exception class
  (`"send ConnectionResetError": 2`).
- `requests`: every request by its id (`typical-explain-03`,
  `one-client-max-batch-07`) with its own outcome — status, `error` and `retry_after`,
  or `stage`, `exception`, `errno` and `reason`. A request whose upload was cut short
  but which was still answered is an HTTP outcome carrying `send_interrupted`.
- `memory_current`, `memory_peak_before`, `memory_peak`, `memory_max` (the container
  limit) and the `oom` / `oom_kill` counters.

Expect:

- `oom` and `oom_kill` at 0;
- `transport_errors` empty in every phase. If it is not, the measurement is not
  finished: read the failing ids in `requests` and explain them first;
- `typical`: at least 5 responses with 200 (2 batch slots + 3 explanation slots), and
  the other explanations — up to 5 of the eight — 503 `explanations_busy`. That is
  the intended behaviour, not a fault: eight explanations at once are more than the
  slots, and one past them is turned away, never queued;
- `one-client-max`: at most 2 responses with 200 (the batch slots), and 429
  `batch_busy` / `rate_limited` / `too_many_in_flight` for the rest. How the 429s
  divide depends on how much of the client's `batch` budget is left: wait at least
  30 seconds after any earlier batch request for a full budget.

**Reading `memory_peak`.** It is the kernel's `memory.peak`: the highest the
container's cgroup has reached **since the cgroup was created**. It is cumulative —
startup, the model load, building the book and every earlier phase are in it — so the
value printed with a phase is not that phase's own peak. `memory_peak_before` is the
same counter read as the phase began; the phase raised the mark only if the two
differ. To attribute a peak to one phase, restart the app container, wait for
`healthy`, and run that phase alone (`--phases typical`).

**Turning it into a size:**

- **Container limit.** The app needs at least the `memory_peak` printed after the
  last phase of a full run (the highest it reached at any point, startup included),
  plus the worst case of uploads arriving from many clients at once.
  That worst case is a calculation, not something one machine can produce:
  - each upload over 1 MB is spooled to the 384 MB tmpfs, so up to 384 MB in total;
  - each JSON body is at most 64 KiB, and at most 64 requests are in flight.
- **VPS RAM.** Add Caddy's peak and about 0.5–1 GB for the OS, then round up to the
  next VPS size.
- If the app's limit is too low, raise `deploy.resources.limits.memory` in
  `deploy/compose.yaml`.

**Monitoring afterwards.** `docker stats`, and an external uptime monitor on `/ready`,
are enough for this demo.

## 17. Common failures

| Symptom | Likely cause | What to do |
|---|---|---|
| App `unhealthy`; `/ready` says `model: false` | Artifact missing, or its hash disagrees with its metadata | Rebuild from the approved checkout; run §7 |
| `/ready` says `dataset: false`; data routes answer 503 `demo_data_unavailable` | A demo file is missing, malformed or built for another model; or a dataset file is present beside a public demo | Read the app's log line `demo data unavailable`; rebuild the two files with `make demo-data` on the maintainer's machine, run §7, rebuild the image; remove any dataset file from the container |
| The bundle check refuses a volume on the app | Something was mounted into the app container | Remove it: the app mounts nothing (§6) |
| Every request 403 `loopback_only` | Caddy's address is not `api.trusted_proxies`, or the network changed | Check `deploy/compose.yaml` against `configs/deploy.yaml`; run §7 |
| 400 `invalid_host` | Domain differs between Caddyfile and `api.allowed_hosts` | Set both; rebuild |
| Explanations or batch uploads 403 `cross_origin` | The app is not seeing `X-Forwarded-Proto: https` | Caddy must be the peer, and HTTPS must work |
| 400 `invalid_forwarded_header` | A proxy in front of Caddy, or a misconfiguration, sends unreadable headers | Remove the extra proxy, or configure it explicitly |
| 413 with a 64 KB limit | A non-upload request with a large body | Expected; only the upload paths take files: V1's three, and the V2 Data Hub's two checks where the gate is open |
| App `unhealthy` with the V2 gate open; `/ready` 503 | The public V2 build is missing from the image, or `/run/churnsense-v2` is not the dedicated tmpfs (missing, not uid 10001, not 0700, without `nosuid`/`nodev`/`noexec`) | Run §7 in the checkout and rebuild; never mount another folder there. The default build is never served instead |
| 429 `rate_limited` | The client spent an endpoint's budget (§20) | Expected; wait for `Retry-After` |
| 429 `too_many_in_flight` | One client has 12 requests open at once | Expected; wait for `Retry-After` |
| Batch upload 429 `batch_busy` | Two batches already being scored (`BATCH_SLOTS`) | Expected under load; the page asks the visitor to retry |
| Occasional 502 on POST | Keep-alive mismatch: Caddy kept a connection uvicorn closed | Keep Caddy's `keepalive` (60s) below uvicorn's `--timeout-keep-alive` (75) |
| No certificate | DNS not pointing at the host, or port 80/443 closed | Fix DNS or the firewall; `docker compose logs caddy` |

## 18. Shut down safely

```sh
docker compose down             # SIGTERM; uvicorn finishes requests within 20 s
```

`docker compose down -v` also deletes Caddy's certificates. Avoid it unless you mean
to.

## 19. Update the application

1. Merge the change, then build from the updated checkout.
2. Run §7.
3. Build a new tag.
4. `CHURNSENSE_IMAGE=churnsense-ai:<new-tag> docker compose up -d`.
5. Check `/ready` and the pages.

### Activating the public V2 demo on a host that runs V1

A host that runs an image from before the activation change has the older
`deploy/compose.yaml` (no `/run/churnsense-v2` tmpfs) and `deploy/Caddyfile` (three upload
paths). The new image needs both: without the tmpfs `/ready` answers 503 and the app is
never healthy; without the fourth and the fifth upload path Caddy holds the Data Hub's checks, of one file and
of several, to 64 KiB.
In this order, from `deploy/`:

1. **Back up** both files (`cp -p`), and keep the previous image tag.
2. **Caddyfile first, in place.** It is bind-mounted as a single file, and a bind mount
   holds the file it was given, not its name: a file renamed over it (`mv`, or an editor
   that saves by renaming) leaves the running container reading the old one. Write the new
   content into the same file (`cat Caddyfile.new > Caddyfile`; the inode does not change),
   then `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter
   caddyfile`. Caddy is not recreated; a reload that fails leaves its running
   configuration as it was. The fourth path is harmless to V1: an image with the gate shut
   answers it 404 and holds it to 64 KiB itself.
3. **Then compose and the app:** put the new `compose.yaml` in place and recreate the app
   alone: `CHURNSENSE_IMAGE=churnsense-ai:<new-tag> docker compose up -d --no-deps
   --force-recreate --wait app`. Caddy's configuration hash is the same in both files, so
   it is left running.
4. **Check:** `/ready` 200; `/` opens `/v2`; the V2 pages and `/api/v2/portfolio/summary`
   answer 200; `POST /api/v2/session` sets `__Host-churnsense-v2` (`Secure`, `HttpOnly`,
   `SameSite=Strict`, `Path=/`); a Data Hub check over 64 KiB passes Caddy; the dashboard's
   API still answers.
5. **Roll back** (§14) by putting the two backed-up files back the same way (the
   Caddyfile in place, then a reload) and recreating the app with the previous tag.

A new model or dataset is a new release under SECURITY.md's process. It is never a
deployment step.

## 20. Security limits of this demo

**What it does not have:**

- **No authentication.** Every endpoint is public, including the batch upload and
  `/docs`.
- **No tenant isolation and no persistence.** Uploads are not stored, but they do pass
  through the server.
- **Never upload real or personally identifiable customer data.** The batch page says
  so.

**What the demo serves instead of the dataset** (§6 has the mechanism):

| A visitor asks for | What answers |
|---|---|
| A customer listing, one customer, a CSV export, the examples | Generated demo customers only (`DEMO-` IDs), each `synthetic` / `withheld` / `active` |
| An explanation of a customer, or of a typed record | Attributions against a background of 100 generated customers; the response says `background: synthetic` |
| The explainability page's sample | 300 generated customers' attributions; no validation row |
| Observed rates, breakdowns, performance | The dataset's published aggregates. A training group shows its churn only with at least 20 churners and 20 stayers (a group of fewer than 20 customers never), and never for one- or two-year contracts; the groups that would give a hidden one back are hidden with it |
| The validation sweep, its curve, the calibration bins, the operating point, the model's validation record at 0.5 | The sweep at five cuts (0.00, 0.30, 0.36, 0.50, 0.53). Each interval between two holds at least 20 churners and 20 stayers, and so does every piece those intervals are cut into by the thresholds the release reports state the sweep at (0.10 to 0.80, read at the worst counts their rounded precision and recall allow); no cut sits on the edge of a report interval that is already smaller. The current documents state validation figures at 0.30, 0.36 and 0.50 only, so the demo's peak and recommendation are the model card's (0.30, $26,579; 0.36, $26,547). Under other assumptions the peak is read among the same cuts. If no such cuts existed, no sweep and no figure at a threshold would be shown, and the pages would say why |
| Validation segments at 0.36, observed churn per risk band | Shown only where each side of the cut (each band) holds none or at least 20 churners and 20 stayers, and where the hidden ones together do too: Contract and SeniorCitizen are hidden whole |
| A dataset customer by ID | 404, as for any ID the book does not hold |
| A label check on an uploaded file | Nothing: no label is compared or returned, because the demo cannot tell a held-out customer apart, and so no answer depends on who was uploaded |

**Closed in the API, 2026-11-12: differencing the validation sweep (E8).** The sweep
used to be published at every 0.01; of its 100 steps, 16 held exactly one churner, and
the difference of two neighbouring retained values was that customer's monthly charge.
Now every count an outsider can solve for *exactly* from the public answers - any
difference of cuts, a total less the shown groups, a band less a validation interval,
any union of those - holds none or at least 20 churners and 20 stayers.
`make demo-data` checks this itself before it writes the file
(`churnsense.disclosure_audit`) and writes nothing otherwise.

**Read together with what other sources state, 2026-11-13.** E8 judged the API's answers
alone. An outsider also holds:

- the two immutable release reports (`reports/final_evaluation.md`,
  `reports/held_out_release.md`), which state the validation sweep at 0.10, 0.20, ..., 0.80
  (flagged customers exactly, precision and recall to two decimals, money to the cent), and
  the *test* partition's churners per Contract and InternetService segment;
- the IBM sample's own totals per level, which are public.

Against those, the eleven cuts of 2026-11-12 cut 10 groups of fewer than 20 churners or
stayers (for example, 0.39 against the reports' 0.40 leaves 14 customers), and two more
paths gave a hidden validation figure back: the Two year segment's churners as *dataset
total - test (report) - training (published breakdown)*, and the same training count from
Contract's Cramér's V, published to seventeen digits, which with the shown rows has exactly
one solution. What changed:

| Source an outsider combines | What the demo does now |
|---|---|
| The reports' sweep thresholds | Cuts kept only where every piece, read with those thresholds at the worst counts the reports' rounding allows, keeps 20/20 (`score_disclosure.legacy_holds`): five cuts remain |
| The test report's churners per segment, the dataset's totals | One- and two-year contracts' training churn hidden in every breakdown that holds them (`insights.CROSS_PARTITION`); only Month-to-month and the two longer contracts together follow, both well above 20 |
| Association strengths | Served and tracked to two decimals (`reports.STRENGTH_DECIMALS`); Contract's then fits dozens of counts |
| Training breakdowns | The validation rule applies: a shown group has at least 20 churners and 20 stayers, and the groups that would give a hidden one back - from any of the tables together, a one-way margin included - are hidden too (`churnsense.joint_disclosure`, format 4 below) |

On the real file (format 3, migrated from the previous one without the dataset:
`python -m churnsense.demo.migrate`), with the reports' figures read at their exact
counts, 4,130 counts can be solved for and none that the reports alone do not already give
breaks the rule. The reports alone give two: their own intervals 0.70 to 0.80 and 0.80 up
hold 11 and 12 stayers. Those predate the rule and stay published; no cut of the demo
touches them. The tests hold the same checks, with controls that find each old path.

What this is not: it is minimum-cohort suppression, a rule about what the application
publishes. It is not differential privacy, not anonymisation, and not complete
protection. Counts still bound one another (a hidden segment's flagged customers bound its
flagged churners from above; the reports' rounded rows bound the counts between them), and
the IBM sample is itself public: with it, the split seed in this repository and
`/api/predict`, anyone can recompute every validation score and outcome. The rule keeps the
demo from *publishing* finer groups; it protects nothing the dataset already gives away
(see also `SECURITY.md`).

**Every training table at once, 2026-11-13 (evidence format 4).** Until then each table
was guarded on its own, and they add to each other: on a synthetic book a column margin
(403 customers, 92 churners) less a row margin whose row holds a single group (313, 75)
gave a hidden cell (90, 17). `churnsense.joint_disclosure` now reads the one-way tables,
every two-way table, the partition's totals and the lifecycle's median tenures as one
system of whole-number counts: the same customers named twice are one count (the
add-ons' "No internet service" is InternetService "No"), a group inside another makes
their difference a protected group of its own, and a sum of hidden counts that every
completion gives the same value must hold 20 churners and 20 stayers (one- and two-year
contracts' groups: never determined at all). What would give one away is hidden in every
table that shows it - a cell first, a margin only where no cell will do - until nothing
does; where no hiding can, nothing is published (`DemoDataError`). A hidden group's reason
now says only what its size or the rule already states: `too_few`, `cross_partition` or
`withheld` (which of "few churners or stayers" and "would give one back" it was bounded
the count). The real file was migrated without the dataset: 23 more two-way groups are
hidden, no one-way level is, and the guard run again on it changes nothing. The reader
refuses a file whose tables disagree (a two-way table's margins not its dimensions' own,
cells not adding up, two orientations or the same customers shown differently).

**The repository's own reports, 2026-11-12.** `reports/threshold_sweep.csv` (the full
validation sweep at every 0.01, with counts and money) and `reports/model_comparison.md`
(validation figures at 0.88, 0.50, 0.36, 0.30, 0.23 and 0.22, and a segment table with
groups of a few customers) are no longer tracked: `make train` still writes them, locally,
and `.gitignore` keeps them out. On 2026-11-13 the rest of the tree followed: the design
artboards (`docs/design/`), which embedded the same sweep and the overview's segment counts,
now show invented figures from `scripts/design_mock_data.py` and say so on their face; the
EDA report, its notebook and the README withhold one- and two-year contracts' training churn;
the development log no longer quotes hidden cells.

**What is still published and cannot be withdrawn.** None of the following is resolved:

- **The validation sweep in the immutable release reports.** `reports/final_evaluation.md` and
  `reports/held_out_release.md` are part of the published release record and are never
  edited. Their validation sweep at 0.10 to 0.80 holds two intervals below the rule (above:
  0.70 to 0.80 and 0.80 up, with 11 and 12 stayers), their exact retained values give the
  monthly charges summed over those intervals, and they name `reports/model_comparison.md`
  as where the validation figures came from.
- **A test-partition segment in the 2026-10-09 report.** A separate residual, not one of
  the sweep's intervals: `reports/final_evaluation.md:74` ("Performance by segment at
  threshold 0.36") states the *test* partition's Contract "Two year" customers directly -
  336 customers, 9 churners, and no customer of the segment flagged. A group of fewer than
  20 churners, published as it stands rather than solved for from other figures. It has been
  on `main` since commit `7515d62` (2026-10-09): this branch did not create it, and it cannot
  withdraw it - the report is immutable, and the line stays in every commit since. The demo
  reads these test counts as known to every outsider (`legacy_disclosures.TEST_SEGMENTS`),
  which is why one- and two-year contracts' training churn is hidden: that keeps them from
  completing a subtraction on validation. It protects the other partitions; it does not undo
  this disclosure.
- **Every earlier commit.** Deleting or editing a file removes it from the tree from that
  commit on. Every earlier commit still holds the full sweep, the old segment table, the
  design artboards' arrays, the README's and the EDA report's one- and two-year contract
  counts and the full-precision association ranking - on GitHub, in every clone and fork,
  and in any cache. With the README of an earlier commit, the Two year validation count
  this demo withholds can still be worked out (for example from `afdd8257`). Only rewriting
  the history and purging GitHub's caches would remove them; that was decided against, so
  their exposure is permanent for what was already published. None of these files was ever
  in the image.

**What protects it:**

| Concern | Control |
|---|---|
| Who may connect | Only loopback and the configured proxy (`LoopbackOnly`), whose forwarded headers are read from the trusted end |
| Host and Origin | Allowed host only; same-origin state changes; cross-site `/api` reads refused |
| Request size | By path, in the app and in Caddy: the upload paths take 5 MiB (Caddy: 6 MB), every other path 64 KiB, whatever the content type; 10,000 rows; 1,000 columns. The upload paths are V1's three batch paths and the public V2 Data Hub's two validation-only checks (`POST /api/v2/imports/preview`, one file; `POST /api/v2/imports/files`, up to seven files that share the 5 MiB and may have 150,000 rows together: read in memory, answered and discarded, nothing stored or imported), which the app treats as uploads only where the V2 gate is open; shut, it answers 404 and holds the body to 64 KiB |
| Load | Per-visitor budgets (below); at most 12 requests in flight per visitor; at most 2 batches and 3 explanations at once in the process; uvicorn `--limit-concurrency 64` |
| Slow clients | Caddy allows 10 s for headers and 30 s for a whole body; the in-flight cap keeps one visitor to 12 of the 64 server slots |
| Browser | Strict CSP, `nosniff`, `no-store`, `frame-ancestors 'none'`, HSTS over HTTPS |
| Errors | Generic, no internals or paths |
| Container | Non-root, read-only, no capabilities, internal network with no route out |

**Budgets**, per visitor (an IPv6 visitor counts as its /64). A burst, then one
request per interval. A HEAD request spends the budget of its GET, and is then answered
405: every route is registered for GET only, so a HEAD never runs one.

| Budget | Endpoints | Burst | Then one every |
|---|---|---|---|
| explain | `POST /api/explain` | 10 | 2 s |
| batch | `POST /api/batch/score`, `/api/predict/batch`, `/predict/batch` | 5 | 6 s |
| predict | `POST /predict`, `/api/predict` | 20 | 0.5 s |
| query | `GET /api/customers`, `/api/segments`, `/api/threshold/sweep` | 30 | 0.5 s |
| export | `GET /api/customers/export` | 3 | 10 s |

These are not budgeted:

- the memoised reads: overview, performance, examples, one customer, the global
  explanation. The sidebar's Serving card reads `/api/health`, `/api/model-info` and
  `/api/performance` once per page load and keeps them in the app's in-memory query
  cache for the visit, so every load of the app costs those three unbudgeted reads;
- `/health`, `/ready`, the pages and the static assets. These are also outside the
  in-flight cap.

**An aborted request still costs the server.** A budget is spent when a request
arrives, and an explanation, once it holds one of the three explainer places
(`EXPLAIN_SLOTS`), is computed to the end: the handler runs in a worker thread and does
not watch for the visitor going away. A browser that aborts the request (the retention
queue does, for a page the reader has moved on from) frees its own connection and never
reads the answer, but gets no budget back, and the place stays taken until the
computation ends; a fourth explanation meanwhile is refused at once with 503. The queue
therefore asks for a page only once it has been shown for 300 ms (`docs/frontend/PLAN.md`,
"Retention queue explanations").

**Rate limits are per visitor address and held in memory.** They reset on restart, and
a visitor with many addresses can spend many budgets. The process-wide batch and
explanation limits bound the total either way.

**What the batch slot does not cover.** It covers reading, validating and scoring an
upload. Turning a 10,000-row result into JSON happens after the slot is released, so a
few more large responses than `BATCH_SLOTS` can be in memory at once.

**The busy message is generic.** A turned-away batch shows the batch page's existing
429 message ("Too many files in a short time"), even when other visitors caused it.
A dedicated "service busy" message is a front-end follow-up.

**Not for production.** A multi-user product needs:

- authentication and per-tenant isolation;
- stored data with an audit trail;
- a shared rate-limit store, background jobs for batches, and replicas;
- monitoring with alerting.

None of these exist here.
