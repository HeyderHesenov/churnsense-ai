# V2 Data Hub: import preview (M1)

Two checks live here. The first, of one CSV of account snapshots, is most of this page. The second
checks up to seven files together and says what they can support:
[Seven files together](#seven-files-together).

The first piece of ChurnSense V2, the retention platform for B2B SaaS companies.
It takes a CSV of customer-account snapshots, maps its columns to the canonical
contract, checks every row, and reports what the file would import.

**It is a preview only.** Nothing is stored: no database, no file, no cache, no
import history, no saved mapping, and there is no endpoint that commits anything.
The upload lives in memory for one request and is gone when the response is sent.
**Use synthetic or test data only.** The preview has no authentication, no tenants
and no persistence, so it is not a place for real customer records.

The code lives in `src/churnsense/workspace/`, apart from V1's telecom domain: it
does not import V1's contract, book, model or evaluation code, and V1 does not
depend on it.

## Switching it on (local only)

The route is **off by default**. It is served only when both hold:

- the environment variable `CHURNSENSE_V2_DATA_HUB_PREVIEW` is exactly `1`;
- the configuration's `deployment.mode` is `local` (as in `configs/config.yaml`).

```bash
CHURNSENSE_V2_DATA_HUB_PREVIEW=1 .venv/bin/uvicorn churnsense.api.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

`make api` runs the same server, so `CHURNSENSE_V2_DATA_HUB_PREVIEW=1 make api`
works too. No configuration file changes. When the preview is on, the log says
so at startup and `/docs` lists `POST /api/v2/imports/preview`.

**A public demo never serves it.** With `deployment.mode: public_demo`
(`configs/deploy.yaml`), the route is not added to the application even when the
variable is set. It is not routed, not in the OpenAPI schema and not in `/docs`.
The service logs an error and starts as usual. The route also checks the mode
again on every request. Any value other than `1` (`true`, `yes`, `0`) leaves the
preview off.

**The public synthetic V2 gate is separate.** Only where that gate is open
(`deployment.v2: public_synthetic` with `mode: public_demo` and
`customer_records: synthetic`, `src/churnsense/workspace/public_gate.py`;
`configs/deploy.yaml` leaves it shut) does `churnsense.workspace.public_api` serve
the same route, behind the gate on every request instead of the local check. It is
the same validation-only check: the file is read in memory and answered, never
stored, imported, written or handed to the Workbench, and it needs no session and
makes no workspace. It takes the same upload limit, `batch` budget and batch slots.
It cannot tell whether a file holds real customer data: synthetic or test files only.

Where it is served, every V1 layer still stands in front of it:

- loopback peers only (`LoopbackOnly`);
- the allowed hosts and origins (`TrustedHosts`);
- the upload body limit (`BodySizeLimit`), which applies to this path only on
  the application the route is installed on: `install` registers it on that
  application's own state (`middleware.add_local_paths`), never in a module-wide
  list, so another application in the same process is untouched. Everywhere else
  the path gets the 64 KiB limit.
- the per-client `batch` budget (`RateLimit`);
- one of the service's two batch slots: past them, 429 at once.

The CSP and the security headers are the service's own. `deploy/Caddyfile` and
`configs/deploy.yaml` are not changed.

## Trying it

```bash
cat > /tmp/synthetic_accounts.csv <<'CSV'
Account External ID,As Of Date,Status,MRR,Currency,account_name,renewal_date,contact_email
SYN-0001,2026-10-31,active,1250.50,USD,Synthetic Co 1,2027-01-31,someone@synthetic.example
SYN-0002,2026-10-31,Past_Due,99.00,EUR,Synthetic Co 2,2026-11-15,
SYN-0003,2026-10-31,canceled,0,USD,Synthetic Co 3,,
SYN-0001,2026-10-31,active,10,USD,Synthetic Co 1,,
CSV

curl -s http://127.0.0.1:8000/api/v2/imports/preview \
  -F "file=@/tmp/synthetic_accounts.csv;type=text/csv" | python3 -m json.tool
```

Expected outcome:

- the headers are matched by normalised name;
- `contact_email` is dropped by name, and none of its values are returned;
- `Past_Due` is read as `past_due`, and a note says so;
- row 4 is rejected because `canceled_at` is missing for a cancelled account;
- rows 2 and 5 are both rejected as the same account on the same date.

To send an explicit mapping (and a status translation):

```bash
curl -s http://127.0.0.1:8000/api/v2/imports/preview \
  -F "file=@/tmp/synthetic_accounts.csv;type=text/csv" \
  -F 'mapping={"Account External ID":"account_external_id","As Of Date":"as_of_date","Status":"status","MRR":"mrr","Currency":"currency"}' \
  -F 'status_mapping={"unpaid":"past_due"}' | python3 -m json.tool
```

## The contract: `account_snapshot.v0`

**One row is one customer account at one point in time.** The key is
`account_external_id` + `as_of_date`. An account may appear on several dates,
never twice on the same date.

### One row per account, not per subscription

An account with several subscriptions is one row. The aggregation happens before
upload (a future integration may do it; nothing here does):

- `mrr` is the **sum of the monthly recurring revenue of every active paid
  subscription** on `as_of_date`:
  - each subscription is normalised to a month first (an annual amount ÷ 12, a
    quarterly one ÷ 3);
  - past-due subscriptions count while they have not ended;
  - trials, paused and cancelled subscriptions do not count.
- Every subscription in a row is in the one reporting `currency`. Conversion
  happens upstream. Different currencies are never added, here or in any total.
- There is no account-level billing interval: subscriptions may bill on
  different intervals, and `mrr` is already monthly.
- A repeated account and date is an error. Rows are never merged.

### Status, aggregated over the account's subscriptions

| `status` | Meaning | `mrr` |
|---|---|---|
| `active` | at least one active paid subscription, none past due | above 0 |
| `past_due` | at least one active paid subscription has an overdue payment | above 0 |
| `paused` | no active paid subscription remains; a paid relationship is paused | 0 |
| `trialing` | no active paid subscription remains; the account is in a trial | 0 |
| `canceled` | the account had a paid relationship; its last active paid subscription has ended | 0 |

Trial non-conversion is not logo churn. Cancelling one of several paid
subscriptions while another stays active is contraction: the account stays
`active` with a lower `mrr`.

### Fields

Dates are ISO calendar dates, `YYYY-MM-DD`, between 1900-01-01 and 2199-12-31.
No other form is read, and a missing date is never filled in with the upload
date. Counts are whole numbers from 0 to 999,999,999.

| Field | Required | Type and rule |
|---|---|---|
| `account_external_id` | yes | text, 1–128 characters, trimmed, case-sensitive; not an email address or phone number |
| `as_of_date` | yes | date the snapshot describes |
| `status` | yes | one of the five statuses above |
| `mrr` | yes | plain decimal, at most 12 digits before the point and 4 after, no sign, symbol, separator or exponent; exact (`Decimal`), returned as a JSON string |
| `currency` | yes | three uppercase letters (`USD`) |
| `account_name` | no | text, up to 200 characters; not an email address or phone number |
| `customer_since` | no | date of the earliest known paid relationship; not after `as_of_date` |
| `renewal_date` | no | earliest upcoming renewal among active paid subscriptions; not before `as_of_date` |
| `canceled_at` | when canceled | date the last active paid subscription ended. Required when `status` is `canceled`, not allowed otherwise. Not after `as_of_date`, not before `customer_since`. |
| `cancellation_reason` | no | one of `too_expensive`, `budget_cut`, `missing_features`, `product_issues`, `support_experience`, `switched_to_competitor`, `low_adoption`, `business_closed`, `acquired_or_merged`, `payment_failure`, `other` |
| `segment` | no | text, up to 64 characters |
| `company_size_band` | no | one of `1-10`, `11-50`, `51-200`, `201-500`, `501-1000`, `1001-5000`, `5001+` |
| `industry` | no | text, up to 64 characters |
| `active_users` | no | count of distinct active users in the usage period (an aggregate, never a list) |
| `seats_purchased` | no | count of seats paid for on `as_of_date` |
| `sessions_30d` | no | count of sessions in the 30 days ending on `as_of_date` |
| `key_actions_30d` | no | count of key product actions (as the business defines them) in those 30 days |
| `last_activity_at` | no | date any user of the account was last active; not after `as_of_date` |
| `usage_period_start`, `usage_period_end` | no, but both or neither | the period `active_users` covers; start not after end, end not after `as_of_date` |

Text fields must not contain control characters. Surrounding spaces are trimmed
from every value; nothing else in a value is changed.

**Currency is checked for its form only.** No ISO 4217 registry exists in the
repository, so a well-formed code that is not a real currency (`XYZ`) passes.
The response says so in its notes.

## Column mapping

Without a `mapping`, every column is matched against the field names, two ways
only:

- **exact**: the column's name, trimmed, is the field name;
- **normalised**: the name as lowercase words joined by `_` is the field name.
  `Account External ID`, `accountExternalId` and `ACCOUNT-EXTERNAL-ID` all read
  `account_external_id`; a count and its unit stay together, so `Sessions 30D`
  and `sessions30D` read `sessions_30d`.

No fuzzy matching, synonyms or model is used. A field that two columns match is
**ambiguous** and is not chosen. Every unambiguous match is applied, and the
response lists it under `mapping.applied` with `source: suggested`. When a
required field is missing or ambiguous, the status is `mapping_required`: no row
is validated, and `mapping.suggestions` and `mapping.unresolved` say what to map.

With a `mapping` (a JSON object `{"source column": "field"}`), that mapping is
**complete and the only one used**. A column it does not name is ignored, even
if its name matches a field. It is refused as a whole (422) when it:

- names a column the file lacks, or a name the file repeats;
- names a shortened column name that more than one column shares. (A column
  name too long to show whole is shown cut short, ending in `…`; a mapping may
  name the column by that shortened name, as the page sends back what it
  showed.)
- names a personal column;
- names an unknown field, or one field twice (including the same key twice);
- leaves a required field out.

A `status_mapping` (a JSON object `{"source value": "status"}`, at most 100
entries) translates source status values exactly, case included. It cannot
retranslate a canonical status. Canonical statuses written in another case
(`Active`, `PAST_DUE`) are read as the canonical value, and the notes count
them.

### Personal columns

A column whose name says it holds a direct personal identifier is dropped before
mapping and can never be mapped. That covers names containing `email` or `phone`,
and words such as `mail`, `mobile`, `cell`, `tel`, `fax`, `address`, `street`,
`postcode`, `birth` or `dob`, and pairs such as `first name`, `last name`,
`contact name` or `postal code`. Only its name is returned
(`columns.dropped_personal`); its values are not read.

`account_external_id` and `account_name` values that are or contain an email
address, or that are a whole phone number (`+` and 7–15 digits, or the
`(555) 123-4567` form), are rejected. A column whose *name* looks like an email
address or phone number (a file without a header row) is shown as `[column N]`.

These checks narrow what reaches the service. They are not a guarantee: a column
can hide personal data under any name, and a phone number written as bare
digits looks the same as a numeric ID. That is why only synthetic or test data is
uploaded here.

## Validation

- **The whole file is refused (422, the service's `ErrorResponse`)** when:
  - it is empty, or has a header and no data rows;
  - it is not UTF-8 (UTF-16 "Unicode text" is named as such), contains NUL
    bytes, or is separated by semicolons, tabs or pipes (each named);
  - its quoting is malformed;
  - it has more columns than `api.max_upload_columns` (1,000) or more data rows
    than `api.max_batch_rows` (10,000);
  - the file is over `api.max_upload_bytes` (5 MiB);
  - the form or a mapping cannot be read.

  Every refusal lists its reasons.
- **Otherwise every row is checked and the response is a preview (200).** A row
  with any problem is rejected; the others are accepted. Every problem has `row`,
  `field`, `code` and `message`.
- **Rows are numbered as a spreadsheet shows them.** The header is row 1 and the
  first data row is row 2. A blank line is a row too; a line break inside a quoted
  value is not.
- **Blank rows** (or rows whose fields are all blank) are skipped and listed as
  warnings.
- **A row wider or narrower than the header** is rejected by itself
  (`row_width_mismatch`).
- **Every row of a repeated account and date is rejected**, each naming the
  others (`duplicate_account_snapshot`). None is kept silently.
- **An `account_name` shared by different accounts** is a warning, never a
  rejection.
- **Fields that do not apply to the status are warnings and kept as given:** a
  `renewal_date` on an account without an active paid subscription, or a
  `cancellation_reason` on one that is not cancelled.
- **Rules between fields** apply only to values that were read. A field that
  fails its own check is not checked against another.
- **A byte-order mark** is dropped only where a line starts with one (a file
  joined from several exports has them); one inside a value is the value's own.
- **Invisible characters** in a text value are `invalid_characters`, as control
  characters are: C1 controls, zero-width spaces and joiners, direction marks and
  overrides, and a byte-order mark inside a value. They would make two different
  IDs look alike.
- **No message repeats a value from the file**, and no value is logged. The log
  records counts only.

Codes:

- **errors:** `required`, `invalid_date`, `invalid_status`, `invalid_decimal`,
  `negative_value`, `invalid_currency`, `invalid_integer`, `invalid_choice`,
  `too_long`, `invalid_characters`, `personal_identifier_value`,
  `required_for_canceled`, `forbidden_for_status`, `mrr_inconsistent_with_status`,
  `renewal_before_snapshot`, `after_snapshot`, `canceled_before_customer_since`,
  `usage_period_incomplete`, `usage_period_order`, `row_width_mismatch`,
  `duplicate_account_snapshot`;
- **warnings:** `blank_row`, `duplicate_account_name`,
  `renewal_without_paid_subscription`, `reason_without_cancellation`.

## The response

`ImportPreviewResponse` holds:

- `status` (`valid`, `partially_valid`, `invalid`, `mapping_required`);
- `committed: false`;
- `contract_version`;
- the `mapping` report;
- the `ignored` and `dropped_personal` columns;
- a `summary`: rows processed, accepted, rejected, warnings, blank rows, and
  `mrr_totals`;
- `preview`: the first 20 accepted snapshots, normalised;
- up to 200 `problems` and up to 200 `warning_details`, each list with
  `*_truncated` and `*_omitted`;
- `notes` that state every assumption.

`mrr_totals` sums accepted `mrr` **per snapshot date and currency**, exactly
(a sum that would round raises instead). Adding one account's snapshots on
different dates would count the account twice, and adding currencies would add
unlike amounts, so no total spans either.

## Seven files together

`POST /api/v2/imports/files` takes the files a SaaS company would export from its own systems and
checks each of them and how they fit. It is as stateless as the check above: the files are read in
memory, answered and discarded, with the same guards, the same upload limit, the same `batch` budget
and the same batch slots. Whoever changes a mapping or a choice sends the files again. The code is in
`src/churnsense/workspace/data_files/`; the one-file check, its address and its answer are unchanged.

### The files

Each file goes in the form field of its name. `accounts` and `subscriptions` are required; the other
five are not, and what needs them is then **not checked, which is not zero**.

| File | Required fields | Read when they are there |
|---|---|---|
| `accounts` | `account_id` | `account_name`, `signup_at`, `customer_since`, `segment`, `industry`, `country`, `currency`, `acquisition_channel`, `billing_interval`, `payment_method` |
| `subscriptions` | `account_id`, `mrr`, `currency`, `started_at`, `ended_at` (its cells may be empty) | `subscription_id`, `product`, `plan`, `seats`, `change_type`, `end_reason`, `cancellation_reason` |
| `usage_weekly` | `account_id`, `week_start` | `active_users`, `sessions`, `key_actions`, `api_calls`, `features_used` |
| `invoices` | `account_id`, `issued_at`, `amount` | `invoice_id`, `due_at`, `paid_at`, `currency`, `status`, `payment_attempts` |
| `support_tickets` | `account_id`, `opened_at` | `ticket_id`, `first_response_at`, `resolved_at`, `category`, `priority`, `csat_score` |
| `account_events` | `account_id`, `event_date` | `event_id`, `event_type` |
| `nps_surveys` | `account_id`, `sent_at` | `survey_id`, `responded_at`, `nps_score` |

The form may also hold `mapping.<file>` (as `mapping` above, for that file), `status_mapping.invoices`,
`date_order` (`day_first` or `month_first`) and `negative_amounts` (`refund` or `set_aside`). Each
field may be sent once. Columns are matched, and personal columns dropped, by the rules above, in all
seven files. A file that cannot be read is told as such among the others; a request that is not this
form, or lacks a required file, is refused (422), and files over 5 MiB together are a 413.

### The twelve checks

Exact repeats of a row are removed first, and no other check counts them. Personal columns are never
read, so two rows that differ only there are equal.

| Check | What is done |
|---|---|
| `date_format`: a date that is not `YYYY-MM-DD` | **your choice** of the order of day and month |
| `negative_amount`: an invoice below zero | **your choice**: a refund, or set aside |
| `duplicate_row` | removed |
| `orphan_account`: the account is not in `accounts.csv` | set aside |
| `resolved_before_opened` | the ticket is kept without its time |
| `impossible_value`: more active users than the account ever had seats | set aside |
| `currency_mismatch`: an invoice in another currency than the account's | set aside |
| `country_spelling`: one country written in several ways | read as it is mostly written |
| `negative_count`: sessions below zero | set aside |
| `missing_segment` | kept, "unknown" |
| `score_out_of_range`: NPS not from 0 to 10 | set aside |
| `ended_before_started` | set aside |

Two different rows with one key (`account_id`, `subscription_id`, `account_id` + `week_start`, …) are
both set aside under the file itself, since which of them is right cannot be known.

**Nothing is decided for you.** The answer gives the evidence (how many dates only the day can lead,
how many only the month can, how many are two different days). Until you choose, the rows that wait are
in no figure, and every figure a choice would change names that choice in `waits_for`.

### What the data supports

| Analysis | Rule |
|---|---|
| Cohorts | `ready` from 52 weeks of history with at most 5% of subscription rows unusable; `with_care` from 13 weeks |
| Reasons for leaving | never more than `with_care`, since a stated reason can be wrong: from 30 cancellations of which at most half have no reason |
| Effect of customer calls | only from a pilot that drew accounts at random (`pilot_only`): 30 accounts in each half, by the events `pilot_assigned_calls` and `pilot_assigned_no_calls`. Calls staff choose to make prove nothing |

`waiting` means that a file it needs is not here. A `canceled` row of the product `core` is a customer
leaving; the end of an add-on is not. With no product of that name every `canceled` row is, and a note
says so. **Customers** are the accounts with an accepted row above 0 that holds on the data's last
day, an add-on included. That day is the latest one, among dates written `YYYY-MM-DD`, on which
something had happened.

**One wrong date does not make a history.** An invoice of 1970 or of 2062 would turn two months of data
into sixty years. So the history is the stretch of days that holds the rows
(`workspace/data_files/period.py`): days are put together until a silence of more than 28 days, and
what lies beyond it counts only if it is more than a few rows (over 5% of all the rows, or over two
rows and 5% of its own file's). Beyond a year without any row it has to hold a quarter as many rows as
the largest stretch. The first day, the last day, the weeks, the verdict on cohorts, the paying accounts,
their MRR and the coverage are all of that stretch. What is left out is named in `result.stray_dates`, by
file and column, and row by row in the file's warnings (`stray_date`); the rows themselves are used.
Dates that may honestly lie elsewhere (a customer's start, the end of a term, a due date) move no
figure, and are named only when they are further off than `contracts.MAY_LIE` allows. Two limits: dates in
another form than `YYYY-MM-DD` are not looked at, and a wrong date less than 28 days from the rest
still counts.

**Links.** For each file, the share of its rows whose account is in `accounts.csv`. Below half the file
is `not_linked`, and the answer names the column that was read and, if there is one, the column that
does hold the IDs. **Coverage.** Of the accounts paying at each week's end, the share with a row of use
in that week. A week below 80% of the median week is a *tracking gap*: use is unknown there, not zero.
Weeks with fewer than 20 customers have no share.

### The seven example files

`GET /api/v2/imports/example?date_order=…&negative_amounts=…` is the same answer for seven example
files: the demo data with faults put in on purpose. They are 79 MB, more than a request may hold, so
the nine answers (three states of each choice) are worked out by the same code when the site's file is
built (`saas_site/example.py`), which takes about 20 seconds of that build. The files are made again
from the site's own tables, must have the expected hashes, and are then dropped. The generator's list
of what it broke is never read, and is in no file, image or answer: a test makes the list again and
compares it, row by row, with what the checks found by themselves.

`GET /api/v2/imports/example/files` is a ZIP of the seven files with about 300 of those accounts, small
enough to send back. Every check finds something in it. Both addresses exist only where the generated
history is shown.

### The page

`/v2/data-hub` opens on the seven files only in a front end built with release 2 of V2.5 open; any
other build keeps the page of one file as it was. The code is in `frontend/src/v2/pages/dataFiles/`.

- **Four parts**, the one shown in the address (`?tab=checks`, `supports`, `tables`): the files, the
  check result, what the files support, and how the tables link. The files are not in the address and
  not in the browser's storage: they go with the page, or with "Discard the files".
- **A file finds its place by its name**, whatever its case. A name that is none of the seven, two
  files of one name, a file that is no CSV and files over 5 MB together are told before anything is
  sent. In a file's own row any name will do.
- **The example and the reader's own files are never mixed.** Adding a file closes the example, and the
  page says so. The button for the example stands only where the server shows the generated history.
- **A figure that waits for a choice says so beside it**, and a check whose file is not here says what
  it needs instead of a zero. Without both required files there is no result, and the page names what is
  missing.
- **Each file by itself** has what the one-file check shows: its counts, its columns and the form to map
  them, what was set aside by field, the listed problems and warnings, its sums by currency, its first
  accepted rows and the server's notes.
- **Every change sends the files again.** A check still on its way is abandoned first, also when the page
  is left, and an answer that comes late is never shown.
- The check of one file of account snapshots is the page's own part, at `?check=snapshot`.

### Its limits

5 MiB and 150,000 data rows for the files together, 1,000 columns in each. Nothing of a file is in a
message, and the log holds counts alone.

The row limit was chosen by measuring. Five megabytes of ordinary rows are about 95,000, but very
short ones can be several times as many. Measured on 2027-01-01 in a container with the limits of
`deploy/compose.yaml` (one processor, 1,536 MB), on an arm64 Mac; the deployed host was not measured.
Nine sets of files up to the limits, each made to be slow in another way, were sent one by one:

| | Slowest answer | Most memory | Other pages meanwhile: median, longest |
|---|---:|---:|---:|
| No check | | 261 MB | 5 ms, 34 ms |
| One check at a time | 1.0 s | 457 MB | 59 ms, 388 ms |
| Two at once, the most the service takes | 1.8 s | 532 MB | 104 ms, 717 ms |

No answer was refused, and none was larger than 93 KB.

## Limits and what is not here

The limits are V1's own: 5 MiB per file, 10,000 data rows, 1,000 columns, one
file per request, two uploads scored at once in the process, and the per-client
`batch` budget. Starlette would spool an upload over 1 MB to a temporary file,
so the form is parsed by a parser whose spool never reaches the disk before the
body limit. Tests check this with an audit hook on every file the process opens.

Not in M1: authentication, organisations, persistence of any kind, import
commit or history, saved mappings, native integrations, risk scoring and UI
pages. The V1 telecom model is never applied to these snapshots. M5 adds a
local, opt-in preview page over this route ([V2_PREVIEW_WORKSPACE.md](V2_PREVIEW_WORKSPACE.md)).

M2 adds the Retention Workbench's reads behind the same switch
([V2_RETENTION_WORKBENCH.md](V2_RETENTION_WORKBENCH.md)). They read their own
synthetic dataset: nothing uploaded here reaches them, because nothing uploaded
here is kept.
