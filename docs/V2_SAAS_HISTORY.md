# The synthetic SaaS history (V2.5, `saas_history.v2`)

A generated history of a B2B SaaS company: who signed up, what they pay, how they use the
product, what they ask support, and who left. **Every row is generated. No real company or
person is in it, and the relations between the tables were written by us, not observed.** A
result on this data shows that a method works on data of this shape; it proves nothing about a
real customer.

It covers 104 weeks, 2024-10-28 to 2026-10-25. The V2 pages can show it, by a setting that is off
in the deployed demo: [the generated history on the V2 pages](V2_SITE_DATA.md).

| Data set | Command | Accounts | For |
|---|---|---|---|
| Site | `--seed 777 --scale 4` | 15,989 | the data the V2.5 pages show with release 2 |
| Small | `--seed 20261222 --scale 1` | 4,015 | tests: CI generates it again on every run |

## Making it

```sh
make saas-history            # the site's data, in build/saas_history/history.sqlite3
make saas-history-measure    # the same, with its size, time, memory and reading times
```

The generator is `src/churnsense/saas_history/generate.py`. The same seed, scale and library
versions give the same tables byte for byte, on Linux and on macOS (arm64). The SHA-256 of each
table of the two data sets is in `expected.py`; a table that does not match is refused, and
nothing is built from it. So the order of the random draws in the generator is part of the data.

`python -m churnsense.saas_history.generate OUT_DIR --seed 20261222` writes the tables as CSV,
in three layers:

- `clean/`: the seven tables below. The only layer anything may serve or learn from.
- `raw/`: the same tables with logged defects put in, for exercising an import.
- `truth/`: the hidden states and the true causes, for checking the generator itself.

`truth/` and `raw/` never enter an image, an answer of the API or a model. `store.py` never
writes them, `scripts/verify_deploy_bundle.py` refuses an image that holds one, and
`tests/test_saas_history.py` fails if other code names them.

## The seven tables

Joined by `account_id`. Money is exact to the cent and in the account's own currency (USD, GBP
or EUR); amounts in different currencies are never added.

| Table | One row is | Main columns |
|---|---|---|
| `accounts` | an account | `signup_at`, `customer_since` (empty if a trial never became a customer), `segment`, `billing_interval` |
| `subscriptions` | one version of a subscription | `product`, `plan`, `seats`, `mrr`, `started_at`, `ended_at`, `change_type`, `end_reason`, `cancellation_reason` |
| `invoices` | an invoice, paid in advance | `issued_at`, `due_at`, `paid_at`, `amount`, `status`, `payment_attempts` |
| `usage_weekly` | one week of one account | `active_users`, `sessions`, `key_actions`, `api_calls`, `features_used` |
| `support_tickets` | a request to support | `opened_at`, `first_response_at`, `resolved_at`, `category`, `priority`, `csat_score` |
| `nps_surveys` | a survey sent | `sent_at`, `responded_at`, `nps_score` |
| `account_events` | an event | `primary_contact_changed`, `success_call`, `price_increase_notice`, `pilot_assigned_calls`, `pilot_assigned_no_calls` |

- **A customer left** when a row with `product = core` has `end_reason = canceled`, on its
  `ended_at`. One who comes back has a new row with `change_type = reactivated`, so an account
  can leave twice.
- `plan = Trial` is no paid subscription. `trial_expired` and a `removed` add-on are not churn.
- `cancellation_reason` is what the customer said. In about half of the voluntary departures it
  is not the true cause.
- Customers who left before 2024-10-28 and did not come back are not in the data. An analysis of
  how long customers stay must allow for that (left truncation).
- The effect of calls can be measured only by comparing the two `pilot_assigned_*` groups.

## What may be known on a date

Anything worked out for a date `t` uses only what had happened by `t`:

- `invoices.status` and `payment_attempts` are the state at the end of the data. Use
  `issued_at`, `due_at` and `paid_at`.
- `ended_at`, `end_reason`, `cancellation_reason`, `resolved_at` and `csat_score` are unknown
  until their own date.
- A usage row is known when its week is over, not on its `week_start`.

## The one file

`store.py` keeps the seven tables in one read-only SQLite file, each stored in the order of its
accounts so that one account is one short read. The build generates the tables, compares their
hashes, writes the file beside its final name, reads every row back, compares the hashes again
and only then puts it in place. The file names its generator (by hash), version, seed and scale;
a reader refuses one made from another, and the build stops with an error.

Measured on 2026-12-31 for the site's data (1,498,173 rows), with `make saas-history-measure`:

| | Mac (arm64) | Container (linux/amd64, emulated on the same Mac) | Limit |
|---|---:|---:|---:|
| Size of the file | 48.1 MB | 48.1 MB | 150 MB |
| Generating the tables | 36.0 s | 78.1 s | |
| Writing the file and checking it | 7.9 s | 14.8 s | |
| Peak memory of the build | 958 MB | 839 MB | |
| Reading one account's 52 weeks (p95) | 0.2 ms | 0.5 ms | 300 ms |
| Reading a page of 25 accounts (p95) | 6.0 ms | 13.2 ms | 300 ms |
| Reading the whole summary (p95) | 12.7 ms | 37.3 ms | 300 ms |

`usage_weekly` takes 20.2 MB of the file and `support_tickets` 17.3 MB. Both machines gave the
expected hashes. A read opens the file, checks whose it is and runs its query on the plain tables;
nothing is worked out in advance. The memory of the build is the generator's, and it is over before
anything is served.

The limits are those V2.5 sets for the service. The reads were measured with one reader; the limit
is for eight at once, and the service itself may use 1,000 MB. Both can be measured only once the
service reads the file.

## Limits

- The relations were written by us, and the rates were chosen to be plausible, not fitted to any
  company's data.
- There are no paused subscriptions, no moves from monthly to annual billing, no notice given in
  the middle of a contract, no individual users and no texts.
