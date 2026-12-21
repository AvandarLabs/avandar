# Dataset geocoding design: "Find locations from addresses"

- **Issue:** AVA-840, "Geocode a dataset's address columns into latitude and
  longitude".
- **Status:** Design approved on 2026-12-20. Not implemented.
- **Schema change:** Yes. New tables, enums, functions, and RLS policies,
  plus a new edge function (`jobs`), which adds a block to
  `supabase/config.toml`. The implementing branch must run
  `ava supabase switch` before it edits either.
- **New deployable:** `apps/job-server`, a wake-on-demand server on Fly.
- **Lands after:** AVA-878 (address search hardening). The preview and the
  hand-fix search in this design call the single-address route that issue
  changes.
- **Related:** AVA-882 (the Maps "Needs geometry" dead end, blocked by this
  work), AVA-923 (clicking stacked points opens only the top one), AVA-845
  (boundary library, the home for a future offline gazetteer), AVA-881
  (coordinate columns detected by English names only).

## 1. Problem

The most common spreadsheet a nonprofit brings has addresses, not
coordinates. Such a file cannot be mapped today: adding it as a map layer
ends at "No column in {dataset} was recognized as a coordinate by name",
with no next step.

A geocoder exists. The `geocode` edge function (Geoapify) serves Maps, Add a
place, Search an address: one address at a time, saved into a separate
places dataset. Nothing geocodes a column.

For a customer demo, a 93-row file was geocoded outside the product with a
script and uploaded again. What that run taught:

- Only 25 rows had a street address. The rest had a district only. A
  fallback from the full address to the district placed 92 of 93 rows: 23 at
  address precision, 69 at district precision, 1 not found.
- Rows that share a district share one point, so they stack on the map.
- Restricting the search to the country and sending the query language
  removed almost every wrong match.
- A bare street address took 5 to 9 seconds. With district, city, and
  country appended it took 1 to 2 seconds.
- The 93 rows needed about 30 lookups, because rows share addresses and
  districts.

## 2. Outcome

A person who can edit a dataset can:

1. Choose **Find locations from addresses** from the dataset in Data
   Sources, or from a map layer that has no coordinates.
2. Pick the columns that make up the address, most specific first, plus a
   country and a language.
3. See exactly what will be sent to the outside service, and agree.
4. Preview the result on five sample rows: matched address, match quality,
   and a pin on a small map.
5. Run it. Progress is visible anywhere in the app, and the run continues
   after the tab or the laptop is closed.
6. Find three new columns on the same dataset: `latitude`, `longitude`, and
   `location_match`.
7. Review the rows that were not found or were only placed at area level,
   and fix them by searching again or placing a pin.
8. After the source's rows change, see how many addresses are new and find
   them with one click.

The work is complete only when:

- No address leaves the browser before the person agrees, and none is ever
  sent without a click.
- A located dataset needs no change to its stored file, for any source
  type, and counts as one dataset against the plan.
- A person who cannot read a dataset cannot read its addresses or found
  locations through any new table or route.
- A run survives a closed tab, a server restart, and a deploy, without
  paying twice for the same lookup.
- A dataset that was located keeps its coordinates with no network.
- No log line and no error message contains an address.

## 3. Decisions

Each "Needs scoping" item of AVA-840 has a decision. Pablo made them on
2026-12-20. The reasons are his where quoted, and otherwise the reason the
recommended option carried.

| ID | Question | Decision | Reason |
| --- | --- | --- | --- |
| A1 | Where the result lives | Three columns on the same dataset, filled when the dataset loads. The stored file is never changed. | It works for uploads, Google Sheets, and databases alike, survives a refresh, and follows how dictionary conversions already work. No second dataset counts against the plan. |
| A2 | Refresh | Addresses already found fill in by themselves. New addresses show as not located, with a count and a button. Nothing is sent without a click. | Consent stays honest: no address leaves the workspace with no one watching. |
| A3 | Where it runs | A new standalone job server on Fly, built with TypeScript and Fastify, that wakes when needed and has no request timeout. It uses Geoapify's batch jobs. Not the pipeline server. | "I like the control, logging, and ability to close/reopen tab and not lose the job." The pipeline server "is exclusively to execute our ETL pipelines and is tightly coupled to our open data catalog". The new server is "our server that we use for any long user jobs that are not good fits for edge functions". |
| A4 | Limits | A monthly allowance of new lookups per workspace, by plan. Addresses already found do not count. | Each new lookup costs money. Reuse costs nothing. |
| A5 | Privacy | Consent only. Every run shows what will be sent and needs a click. Full addresses may be sent. | "Users are sometimes disaster relief nonprofits so precise geocoding is crucial and often the addresses are exact homes." "Sending data to external systems is okay as long as we are never doing it automatically and the user is consenting to it." |
| A6 | Offline | No offline gazetteer in the first version. The action is disabled offline with the reason. An offline area-level gazetteer is follow-up work tied to AVA-845. | A network geocoder cannot run offline. A gazetteer needs per-country place data, which the boundary library needs too. |
| A7 | Plugin | The provider is not a plugin contribution. It stays a server-side adapter behind an interface. The feature is part of the host. | Plugins run in the browser. A provider needs a secret key that must stay on the server, and no server-side contribution point exists. |
| A8 | Stacked points | Stored coordinates are the true match (the district's center). The map fans out points that share one spot, at draw time only. | Data and exports stay honest. |
| A9 | Allowance numbers | Free 500, Basic 5,000, Premium 25,000 new lookups per workspace per month. | Free covers a first spreadsheet. Premium's whole allowance costs about $5 at the provider. |
| Provider | Keep Geoapify | Decided in AVA-878. No second provider in this version. | The provider interface keeps the choice reversible. |

A5 supersedes, for this feature, the earlier Maps rule that address search
is "for public places only"
(`docs/archive/workflow-b-map-features-design.md`, section 4.5). The address
search field's help text still carries the old rule. Changing it belongs to
AVA-878.

### Design choices made within those decisions

- **Found locations are stored per dataset, not per workspace.** A
  workspace-wide table would let someone who can read one dataset read the
  addresses of a restricted one. Reuse within a dataset, which is what a
  refresh needs, is unaffected.
- **Usage is counted in its own table**, by day. Counting saved lookups
  would hand lookups back whenever a dataset is deleted, and the daily
  rows also give the global daily total.
- **Hand fixes need a connection**, because they save to the database.
  Offline is read-only.
- **Match quality values are fixed English words.** The screens of the flow
  are translated. The data column is not, so a filter or a dashboard built
  on it behaves the same for every user.
- **The job server holds its own secrets**, one Fly app per environment. It
  does not receive service keys in request headers the way the pipeline
  server does. Only an edge function can wake it.

## 4. Scope

### 4.1 Included

- The data model for lookup settings, found locations, usage, and
  background jobs.
- Filling the three columns when a dataset loads, for every source type.
- `apps/job-server` and its deployment to Fly.
- The Geoapify batch lookup job with the address-then-area fallback.
- The flow: set up, agree, preview, run with progress.
- Status and the new-address prompt on the dataset page.
- Review and hand fixes.
- A map layer option that fans out points sharing one spot.
- Entry points in Data Sources and in the map layer inspector (AVA-882).

### 4.2 Deferred

- An offline gazetteer (A6).
- A second provider, and per-country provider routing.
- Automatic lookups on refresh (ruled out by A2 and A5).
- Reuse of found locations across datasets.
- Translating the values of `location_match`.
- Reverse geocoding, and geocoding into a places dataset.
- A chat tool that starts a lookup. The agent may read the three columns
  like any others.
- Billing for lookups beyond a plan's allowance.

## 5. Vocabulary

User-facing copy follows the user's model of the task. Internal names never
appear in the UI.

| The user sees | Internal name |
| --- | --- |
| Find locations from addresses | geocoding |
| Location, found location | geocoded address |
| Not located yet | no `datasets__geocoded_addresses` row for the address |
| Match quality: address, street, district, region, not found, placed by hand | `location_match`, derived from precision, status, and source |
| Lookups (as in "500 lookups a month") | provider requests counted in `workspaces__geocoding_usage` |
| Nothing. Progress simply shows. | background job, job server |
| An outside service (Geoapify) | provider |

## 6. Architecture

```mermaid
flowchart TD
  B["Browser<br/>flow, DuckDB, polling"]
  DB["Postgres<br/>settings, found locations,<br/>usage, jobs"]
  E["Edge functions<br/>geocode/search, jobs/wake"]
  J["apps/job-server on Fly<br/>wakes on request,<br/>exits when idle"]
  G["Geoapify<br/>single search and batch"]
  B -->|"1. save settings, start run (RPC)"| DB
  B -->|"2. wake"| E
  E -->|"3. wake, shared secret"| J
  J -->|"4. claim job, save results,<br/>count usage"| DB
  J -->|"5. batch submit and poll"| G
  B -->|"6. poll job row, read results"| DB
  B -->|"preview and hand-fix search"| E
  E --> G
```

_The browser never calls the provider or the job server. The job server
never serves a browser._

Units, each with one purpose:

| Unit | Does | Depends on |
| --- | --- | --- |
| Address helpers in the browser query engine | Build DuckDB SQL for address keys and prepare the ordered lookup texts for each address | Shared types and limits |
| Matching rules in `shared/utils/geocoding/` | Define lookup types and limits, rate precision and decide whether to try a wider area. The preview and job server use the same rules | Plain TypeScript |
| Found-locations model and clients | Reads and writes settings and found locations through RLS and RPCs | Supabase |
| Location join (query engine) | Adds the three columns to a dataset's DuckDB view | key builder, found-locations client |
| Background job tables and functions | Queue, claim, heartbeat, finish | Postgres |
| `apps/job-server` | Claims jobs and runs the handler for each job type | job functions |
| Geocode job handler | Turns a list of addresses into found locations | provider adapter, job functions |
| Provider adapter (job server) | Submits and polls Geoapify batches | `fetch` |
| `jobs/wake` edge route | Wakes the job server for a signed-in user | job server URL and secret |
| Job progress hook | Polls a job row and feeds the progress panel | job client |
| Find locations flow | The four steps | everything above |

## 7. Data model

All names below are proposals the implementation plan pins. Every table
has RLS on, follows `docs/rules/sql.md`, and declares its grants.

Dataset reads follow `util__auth_user_may_select_dataset(dataset_id)`.
Dataset editors must pass that visibility check and the editor role check.
A workspace-wide editor role alone can cover another member's unshared
dataset even when the dataset itself is hidden. Apply both checks before
changing settings, placing or clearing a location, starting a run, or
cancelling another person's run. While they belong to the job's workspace,
creators can read their own job's progress and cancel it even after losing
dataset access. Leaving the workspace ends both permissions. This exception
never grants access to addresses.

### 7.1 `datasets__geocoding_bindings`

One row per located dataset: how its addresses are read.

| Column | Meaning |
| --- | --- |
| `dataset_id` (unique), `workspace_id` | The dataset, kept in its workspace by a composite foreign key. Deleted with the dataset. |
| `address_column_ids uuid[]` | The address columns, most specific first. One to six. |
| `country_code` | ISO 3166-1 alpha-2, lowercase. Required. |
| `language` | ISO 639-1. The language queries and labels use. |
| `latitude_column_id`, `longitude_column_id`, `match_column_id` | The three catalog rows this binding owns. |
| `consented_by`, `consented_at` | Who first agreed to send this dataset's addresses, stamped from `auth.uid()`. |

Select: anyone who can read the dataset. Written only by
`rpc_datasets__save_geocoding_binding`, which requires dataset editor, adds
the three `dataset_columns` rows when the binding is new, and deletes the
dataset's found locations when the columns or the country change (the keys
no longer mean the same addresses). The flow warns before that happens.

### 7.2 `datasets__geocoded_addresses`

One row per distinct address text of one dataset.

| Column | Meaning |
| --- | --- |
| `dataset_id`, `workspace_id` | Owner. Deleted with the dataset. |
| `address_key` | The normalized text of the row's address columns (section 8). Unique per dataset. |
| `address_text` | The same address as written, for the review list. |
| `status` | `found` or `not_found`. |
| `latitude`, `longitude` | Null when not found. |
| `precision` | `address`, `street`, `district`, or `region`. |
| `matched_level` | Which fallback level produced the match: 0 is the full address. |
| `matched_label`, `confidence` | What the provider matched and how sure it was. |
| `source` | `provider` or `manual`. |

Select: anyone who can read the dataset
(`util__auth_user_may_select_dataset(dataset_id)`).
Provider rows are written by the job server with the service role. Manual
rows are written by `rpc_datasets__set_manual_location` and removed by
`rpc_datasets__clear_manual_location`, both requiring dataset editor. The
job server never overwrites a manual row.

### 7.3 Catalog columns

Three `dataset_columns` rows: `latitude` (`DOUBLE`), `longitude`
(`DOUBLE`), and `location_match` (`VARCHAR`). Those names are in the map's
high-confidence coordinate list, so a layer binds them without help. When
a name is taken, the RPC uses `location_latitude` and
`location_longitude`, which the map's two-part name rule also recognizes.

The binding's three column ids are what mark these rows as filled on load.
`dataset_columns` gains no new column. The rows do not exist in the stored
file, so every reader that assumes a catalog row maps to a stored column
must skip them (section 9.3).

### 7.4 `workspaces__geocoding_usage`

One row per workspace per day (UTC): `lookup_count`. A workspace's use
this month is the sum of the month's days. The total across all workspaces
for one day is what the global daily ceiling reads (section 16). Members
can read their workspace's rows. Only the service role writes, through
`workspaces__geocoding_usage__add`.

`util__geocoding_monthly_allowance(workspace_id)` returns 500, 5,000, or
25,000 from the subscription's `feature_plan_type`. It follows
`util__workspace_max_shareable_dashboards`
(`supabase/schemas/18.entitlements.dashboards.sql`): a missing
subscription, or one that is neither active nor trialing, gets the free
allowance. The three numbers are constants in the function, mirrored in
`shared/config/FeaturePlansConfig.ts` for display, and pinned by a
database test so the two cannot drift. No column is added to
`subscriptions`, so the billing webhook does not change.

### 7.5 `background_jobs` and `background_jobs__payloads`

A general queue for long user jobs. Geocoding is its first job type.

| Column of `background_jobs` | Meaning |
| --- | --- |
| `workspace_id`, `created_by` | Owner. `created_by` and `created_at` record who started each run and when, which is the per-run consent record. |
| `job_type` | `geocode_dataset` today. |
| `dataset_id` | The resource the job works on, when it has one. Deleted with it. |
| `status` | `queued`, `running`, `succeeded`, `failed`, `cancelled`. |
| `progress_current`, `progress_total` | What the progress bar shows. |
| `result jsonb` | A summary with counts only, never addresses. |
| `error_code` | A stable code the client maps to translated copy. |
| `attempt_count`, `heartbeat_at`, `started_at`, `finished_at` | Liveness and recovery. |

Current workspace members can read jobs they created or jobs for datasets
they can read. A per-type RPC creates jobs and the job server updates them.
Users cannot write directly to the table.

`background_jobs__payloads` holds each job's input and its saved working
state (`payload jsonb`, `state jsonb`). Service role only. The address list
never reaches a browser through this table. The row is deleted when the job
finishes.

Functions the job server calls, all service role only:
`background_jobs__claim_next`, `background_jobs__heartbeat`,
`background_jobs__save_state`, `background_jobs__finish`, and
`background_jobs__release`. Each claim returns a fresh UUID to the job
server. The server must supply it when reporting progress, saving state,
finishing or releasing the job. Each write checks the current claim and
running status atomically. A stale heartbeat returns false. Other stale
writes leave the job and its payload untouched. Keep the claim ID out of
user-readable metadata, handler inputs and logs.

A current workspace member can call `rpc_background_jobs__cancel` if
they created the job or can see and edit its dataset.

### 7.6 Desktop

`datasets__geocoding_bindings` and `datasets__geocoded_addresses` join
`ACTIVE_TABLES` in `apps/desktop/sync/syncable-tables.ts`, so a located
dataset keeps its coordinates offline. `background_jobs`,
`background_jobs__payloads`, and `workspaces__geocoding_usage` are
excluded: server-of-truth state with no offline use.

## 8. Address keys and the fallback chain

**Key.** A row's key is its address columns joined most specific first:
each value cast to text and trimmed, empty values dropped, the rest joined
with `", "`, runs of whitespace collapsed, and the result lowercased. A row
whose address columns are all empty has no key and is never looked up.

Keys are built from values as stored in the dataset's file, under the
stored column names, before any rename, type change, or dictionary
conversion. Editing a column's name or type therefore never changes a key.

The query engine uses one DuckDB expression builder to collect distinct
addresses for a run and to join results back to rows on load. This keeps
both keys identical. The job server stores the key it receives.

The collecting read is a query engine operation, not user SQL. It loads
the address columns, then reads the loaded file directly as trusted
internal SQL, the way the load step already reads a conversion's kept
values. It returns each distinct key with its address text and level
texts, and it can exclude keys that already have a found location, which
is how the "not located yet" count and a follow-up run are computed.

**Chain.** The browser query engine builds up to three lookup texts per
distinct address. When the user starts the run, the browser queues the
texts and key together for the job server.

| Level | Text | Example with four columns |
| --- | --- | --- |
| 0 | All columns, plus the country's name | street address, district, province, region, country |
| 1 | Without the most specific column | district, province, region, country |
| 2 | Without the two most specific | province, region, country |

Levels whose text is identical collapse, so a row with no street address
starts at the district. The country's name comes from the browser's
`Intl.DisplayNames` in the chosen language. Appending it is what made
lookups fast in the demo run. The country code is also sent as a hard
filter.

**Resolution.** The job takes the first level that matches. A level that
includes the row's most specific value must reach a confidence of 0.4, the
value that worked in the demo run. A level that is already an area accepts
the provider's top result. When no level matches, the address is saved as
`not_found`.

**Precision** comes from the provider's result type:

| Provider result type | `precision` |
| --- | --- |
| building, amenity | `address` |
| street | `street` |
| suburb, district, postcode, city, county | `district` |
| state, country | `region` |
| unknown | `street` at level 0, otherwise `district` |

**`location_match`** is what the dataset shows: `placed by hand` for a
manual row, `not found` for a `not_found` row, otherwise the precision. A
row with no found-location row shows an empty cell.

## 9. Filling the columns on load

The query engine already rewrites a dataset as it loads. `loadParquet`
creates the dataset's DuckDB view as a projection over its stored file,
with renames, casts, and dictionary conversions read from the catalog
before the query (`docs/architecture/qetl-architecture.md`, steps 7 and
12). A dictionary's keep-original copy is already a catalog column the
stored file does not hold. The location join extends that same path.

### 9.1 What changes

1. **Catalog read (step 7).** Beside `loadColumnReplacements`, the engine
   reads each named dataset's geocoding binding and its found locations.
   It follows the same rule as conversions: a failed read falls back to
   the cached rows, and with nothing cached the dataset loads without the
   three columns and the query still runs.
2. **Lookup table.** The found locations load into a DuckDB table named
   `ava_geo_<dataset id>`. The rows are loaded as data, never written into
   SQL text, because addresses are user text.
3. **View (step 12).** The dataset's view becomes its current projection
   left-joined to `ava_geo_<dataset id>` on the address key, adding the
   three columns. The key is computed from the file's stored columns
   inside that same select. The `ava_rows_` view gets the same join. The
   `ava_raw_` view does not: it shows values as stored.
4. **Projection key.** The key that names a view's projection gains a
   stamp of the binding and of the found locations (their count and latest
   change). A finished run or a hand fix changes the stamp, so the next
   query rebuilds the view from the same stored bytes, as a relabeled code
   list does today.
5. **Needed columns.** A query that needs any of the three columns needs
   every address column from the stored file. The mapping from needed
   names to stored headers expands accordingly. A view loaded without the
   address columns carries no location columns, and the existing coverage
   check then reloads it wider.

### 9.2 Invariants this adds

- `ava_geo_` is an internal name. `RelationRef.fromTableName` must not
  resolve it, and the SQL analyzer is not taught it, so a query a person
  writes that names it is refused. Only the loader's own trusted
  statements read it.
- The lookup table is dropped and recreated on every load that joins,
  under the dataset's lease. A dataset with no location settings issues
  no `ava_geo_` statement at all.
- The join never multiplies rows: `address_key` is unique per dataset.

### 9.3 Readers that must learn the three columns are not stored

The implementation plan lists each one. Known today:

- `getParquetColumnNamesFromNeeded`, which maps catalog names to stored
  headers and treats "every declared header" as "all".
- `getColumnReplacementsFromColumns`, which builds renames and casts from
  catalog rows.
- `_reconcileColumns` in the upload transcode, which matches catalog rows
  to file columns by name.
- Dashboard publishing. A whole-dataset slice of an uploaded file copies
  the stored file, which holds no location columns. Publishing a located
  dataset must read through the workspace query instead, as it does for
  sources that keep no stored file.
- The dictionary apply flow and column profiling, which read `ava_raw_`
  and must not offer the three columns for conversion.

### 9.4 Refresh

A refresh replaces the dataset's stored rows and rebuilds its view with
the same join. Rows whose address is already known get their location at
once. Rows with a new or changed address have no match, so their three
cells are empty until someone runs the lookup for them (section 13.3).
Nothing is sent by a refresh.

Found locations for addresses that no longer appear in the dataset are
kept. They cost nothing, and an address that comes back is found again
without a lookup.

### 9.5 Virtual datasets

A virtual dataset over a located dataset sees the three columns, because it
reads the source's view. A virtual dataset cannot itself be located in this
version: its "address columns" are query outputs, not stored columns. The
action is not offered for it, with the reason.

## 10. The job server

`apps/job-server` is a small Fastify server on Node, written in
TypeScript, with Zod-typed routes and structured logs. It follows the
earlier server decisions (Node, not Bun, and plain Fastify rather than the
edge functions' route DSL). It imports nothing from the pipeline server.

**Routes.** `GET /healthz`, and `POST /wake`, which requires the shared
secret, starts the work loop if it is idle, and answers at once.

**Work loop.** Claim the next job, run its handler, repeat. A claim takes
the oldest `queued` job, or a `running` job whose heartbeat is older than
two minutes and that has been attempted fewer than three times. The claim
locks the row and skips locked ones. A stalled worker may resume after a
replacement has claimed the job. Only the current claim can update the
queue or saved state. The loop runs one job at a time per server and
sends a heartbeat every 15 seconds. A false response tells the worker to
stop because the job ended or another worker now owns it.

**Unresponsive handlers.** A handler has 35 minutes from the start of
its run or its last successful progress report or state save to signal
activity again. Automatic heartbeats never extend this deadline. An
active job has no total runtime limit. Inactivity counts as a failed
attempt under the existing three-attempt policy. Cancellation, loss of
the claim and shutdown signal the handler to stop immediately. In all
four cases the loop stops automatic heartbeats, allows a short, bounded
time for cleanup and ignores late callbacks from the abandoned run.

**Waking and sleeping.** The Fly service sets `auto_stop_machines = "off"`
and `auto_start_machines = true`, with no minimum running machines. The
proxy never stops the machine, so a job with no open connection is not cut
off. The server stops itself: after five minutes with nothing to claim it
exits with code 0, and the proxy starts it again on the next request. This
is the pattern Fly documents for apps that shut down when idle.

**Recovery.** On start, and on every wake, the loop claims whatever is
waiting, so a job interrupted by a crash or a deploy resumes when the
server next wakes. On `SIGTERM` the server stops claiming, saves the
running job's working state, and releases it to `queued` without counting
an attempt while it still owns the claim. The server serializes saves.
If a save's outcome is uncertain, it can retry the latest intended state
under that same claim within the cleanup deadline. If nobody is watching,
a stalled job waits until someone opens
the dataset: the progress hook wakes the server when it sees a heartbeat
older than a minute.

**Handlers.** A registry maps `job_type` to a handler. A handler receives
the job, its payload and saved state, and functions to report progress,
save state, and check for cancellation. Adding a job type is adding a
handler and its start RPC.

**Secrets.** `SUPABASE_URL`, `SB_SECRET_KEY`, `GEOAPIFY_API_KEY`, and
`AVA_JOB_SERVER_SECRET`, set per Fly app. One app per environment.

**Logging.** Job id, type, status, counts, timings, and provider status
codes. Never an address, a key, or a payload.

## 11. The `geocode_dataset` job

**Payload.** `datasetId`, `countryCode`, `language`, and the chains: for
each distinct address, its `addressKey`, `addressText`, and level texts.
At most 10,000 chains per job. A larger dataset is located in several runs.

**Rounds.** For each level in turn:

1. Collect the level's texts that are still needed, without duplicates.
2. Stop if the workspace's allowance or the global daily ceiling cannot
   cover them (section 16).
3. Submit them to Geoapify's batch endpoint in groups of up to 1,000, with
   `filter=countrycode:<code>` and `lang`. Save each batch's id in the
   job's state before polling.
4. Poll each batch, starting at 5 seconds and backing off to 60, until it
   answers or 30 minutes pass. Report progress before each poll even when
   the counts are unchanged. Stop on cancellation or loss of the claim.
5. Resolve chains (section 8), upsert found locations, add the lookups to
   the usage counter, and report progress.

Only chains that level 0 did not resolve go on to level 1, so a fallback
costs one lookup per distinct area, not per row.

**Resume.** A resumed job reads its saved batch ids and polls them rather
than submitting again, so an interrupted run is not paid for twice.

**Priority.** Batches run at normal priority. Geoapify gives a lower price
only to low-priority batches, and publishes no processing times. The first
implementation task measures a 100-address and a 1,000-address batch and
records the result in the architecture doc. If small batches prove slow, a
follow-up may send small runs through the single-address route instead.

**Provider adapter.** The job server gets its own adapter with two
operations, submit a batch and read a batch. The single-address edge route
passes the raw result type to the preview. The preview and the job server
use the same resolver in `shared/utils/geocoding/` to judge confidence
and precision. The preview tries only the first text and can indicate
when the run will try a wider area. A second provider would implement
the same two batch operations.

## 12. Edge function routes

- **`jobs/wake` (new function).** `POST`, signed-in users only. It
  forwards a wake to the job server with the shared secret and answers
  204. It answers 503 when `AVA_JOB_SERVER_URL` is not configured, which
  the flow shows as "Finding locations is not set up on this server", and
  502 when the server could not be reached.
- **`geocode/search` (existing).** Returns the optional raw
  `resultType` for each candidate. Gains optional `countryCode` and
  `lang`, sent to the provider as a hard country filter and a language.
  AVA-878 reserved hard filters for this work. The preview and the
  hand-fix search use it.

Starting a run is not an edge route. The browser calls
`rpc_background_jobs__start_geocode_dataset(p_dataset_id, p_chains)`,
which checks dataset editor, the binding, and the allowance, then inserts
the job and its payload in one transaction. Every refusal raises with a
stable hint the client maps to copy.

## 13. The interface

Read `docs/design/app-view-layout.md` and the Named Rules in `DESIGN.md`
before building any of this, and load the `impeccable` skill: the flow and
the Locations section are new surfaces. All copy goes through Lingui.

### 13.1 The flow

A modal with four steps, opened from either entry point.

1. **Choose the address.** An ordered column picker (most specific first),
   a country select, and a language select that starts at the app's
   language. Below, three example addresses built from the first rows,
   computed in the browser. Address-like columns are preselected by name
   (address, dirección, calle, street, city, ciudad, distrito, district,
   province, provincia, region, región, departamento, state, postal, zip).
2. **Check and agree.** States that the addresses will be sent to
   Geoapify, an outside service. Shows how many rows, how many distinct
   addresses, how many are already found, how many lookups the run needs,
   and how many the workspace has left this month. Shows five sample
   texts. The primary button is "Agree and preview". No request that
   carries an address is made before it is pressed.
3. **Preview.** Five sample addresses through `geocode/search`, each with
   its matched label, match quality, and a pin on a small map built on
   `MapCanvas`. "Back" returns to step 1.
4. **Run.** "Find locations" starts the run, closes the modal, and shows
   progress in the app-wide progress panel. When the run needs more
   lookups than the workspace has left, the button offers to find as many
   as the allowance covers, and the browser sends only that many
   addresses.

### 13.2 Entry points

- **Data Sources.** "Find locations from addresses" in
  `DatasetActionsMenu`, for people who can edit the dataset. Disabled
  offline through `OfflineGated`, with the reason. Disabled for a virtual
  dataset, with the reason.
- **Maps.** The no-coordinates state of `CoordinateBindingStatus` offers
  the same flow for the layer's dataset (AVA-882). When the run finishes,
  the layer binds the new columns.

### 13.3 Status on the dataset page

A located dataset shows a **Locations** section: counts by match quality,
the address columns and country it reads, who set it up, and actions to
change the settings or review. When the dataset holds addresses with no
found location, it shows "37 addresses are not located yet" with "Find 37
new locations", which opens the flow at step 2. The count comes from the
collecting read (section 8), so it follows a refresh. The same prompt
appears in the layer inspector.

### 13.4 Review and fix

From the Locations section: a list of addresses that were not found, or
were matched at a wider level than their most specific column, each with
its text, what it matched, and its match quality. For one address the
person can:

- **Search again** with edited text and pick a candidate.
- **Place on the map** by clicking a point.
- **Type coordinates.**

Each saves a manual row, shown as `placed by hand`, that later runs never
overwrite. "Remove this location" clears it. A fix applies to every row
that has that address.

### 13.5 Progress

`useBackgroundJob` polls the job row every two seconds while it is queued
or running, and mirrors it into `JobProgressStore`, so the existing
`JobProgressPanel` shows it on any page. On app load the hook reattaches
to the signed-in person's unfinished jobs, so progress reappears after the
tab is reopened. A run can be cancelled. Locations found before the
cancel are kept.

## 14. Maps

**Fanning out stacked points.** Point layers gain an option, "Spread
points that share a location". At draw time, points with identical
coordinates are arranged in a spiral around the true point, in an order
fixed by row, with a radius that grows with the size of the group. Stored
coordinates, popups, and exports keep the true values. It is on by default
for a layer whose dataset is located, and off otherwise.

It applies after the layer's sensitivity policy and only to drawn points:
an aggregate-only layer has none, and a jittered layer is jittered first.
The option is a new field on the layer model, so the map config version
advances and the parser migrates earlier maps.

**Binding.** `latitude` and `longitude` are high-confidence names, so a
new layer on a located dataset binds without help. The popup shows
`location_match`, so nobody reads a district's center as an address.

**Clicking a stack** is AVA-923. Fanning out makes it rarer. It does not
replace it.

## 15. Consent and privacy

- Nothing is sent before "Agree and preview", and every later run starts
  from a click on a screen that states what will be sent.
- The binding records who first agreed. Each job row records who started
  that run and when. The browser also writes an entry to the existing
  consent log, so the workspace's privacy log shows the send.
- Addresses are stored in Postgres only in `datasets__geocoded_addresses`
  (readable by whoever can read the dataset) and, for the length of a run,
  in `background_jobs__payloads` (service role only).
- No log and no error carries an address. Provider errors are mapped to
  codes before they are stored or shown.
- Geoapify's results are OpenStreetMap-based. The flow and the review
  screen show the existing OpenStreetMap and Geoapify attributions.
- Coordinates are precise locations. The app's sensitive-data detector
  (`detectPii`) already classes columns named `latitude` and `longitude`
  as precise location, so the existing prompts before data goes to the AI
  cover the new columns with no change.

## 16. Limits

- **Monthly allowance.** 500, 5,000, or 25,000 new lookups per workspace
  per calendar month. One lookup is one text sent to the provider.
  Addresses already found are never sent again.
- **Where it is checked.** The start RPC refuses a run whose first-level
  lookups exceed what the workspace has left, and reports how many are
  left. The job server checks again before each first-level batch and
  stops cleanly when the allowance runs out. Fallback levels are checked
  against the daily ceiling only, so they may run a workspace slightly
  over, by at most the number of distinct areas in the run.
- **Global daily ceiling.** The job server stops submitting when the day's
  total across all workspaces reaches `GEOCODING_DAILY_LOOKUP_CEILING`
  (default 2,400, which is 80% of the provider's free plan). The job ends
  with `daily_capacity_reached`, keeps what it found, and can be continued
  the next day. The remaining 20% keeps address search working.
- **Per run.** At most 10,000 distinct addresses.
- **Preview.** Five lookups through the single-address route, not counted.

## 17. Offline

| | Offline behavior |
| --- | --- |
| A located dataset | Keeps its three columns. The settings and found locations are synced tables on desktop and cached reads in the browser. |
| Finding locations | Disabled, with "Finding locations needs an internet connection". |
| Review and hand fixes | Disabled. They save to the database. |
| Map fan-out | Works. It is computed at draw time. |

An offline area-level gazetteer is follow-up work for AVA-845.

## 18. Errors and quality

| Situation | What happens |
| --- | --- |
| An address has no match at any level | Saved as `not_found`. Listed for review. |
| A match below 0.4 confidence at the address level | Not accepted. The next level is tried. |
| A batch fails or times out | The job retries it once, then fails with `provider_unavailable`. Found locations are kept. Running again continues from what is missing. |
| The allowance runs out mid-run | The job ends `succeeded` with a result that says it stopped early and how many remain. |
| The daily ceiling is reached | The job ends `failed` with `daily_capacity_reached`. |
| The job server is not configured | The wake answers 503. The flow says finding locations is not set up. |
| The server restarts mid-run | The job resumes from its saved batch ids at the next wake. |
| Three failed attempts | The job ends `failed` with `gave_up`. |
| The found locations cannot be read at load | The dataset loads without the three columns and the query still runs. The next successful read rebuilds the view. |
| The address columns are renamed | Nothing breaks. The join reads stored column names. |
| An address column is removed from the source | The binding is broken. The Locations section says how many address columns are missing and offers to change the settings. It cannot name them: the settings hold column ids, and a removed column's record is gone. |
| Rows share one spot | The map fans them out. `location_match` says why. |

## 19. Testing

Follow `docs/rules/testing.md` and `docs/rules/e2e-testing.md`. Every
slice is built test first.

- **Unit.** Chain building and collapse, the precision mapping, chain
  resolution and the confidence rule, allowance arithmetic, the Geoapify
  batch adapter against a fake `fetch` (accepted, pending then ready,
  timeout, error status, malformed body), the geocode handler against a
  fake adapter and an in-memory job store (resume polls saved batch ids,
  a manual row is never overwritten, the run stops when the allowance
  ends), the work loop and idle exit with fake timers, and the wake
  route's secret check.
- **Executed (real DuckDB).** The key expression gives the same key in the
  collecting query and in the join for mixed case, extra spaces, empty
  parts, and non-text columns. The view shows found, not found, manual,
  and unknown addresses correctly, never multiplies rows, and still joins
  after an address column is renamed or given another type.
- **Query engine.** A changed found-locations stamp rebuilds the view. A
  query needing `latitude` loads the address columns. A failed read still
  runs the query.
- **Database (pgTAP).** A workspace editor without visibility of another
  member's unshared dataset cannot read or change its settings or locations,
  start a run, or read or cancel another person's job. Test the owner,
  explicit shares, and the job creator separately. A creator who loses
  dataset access can still check progress and cancel until they leave the
  workspace. Test that a removed creator sees no job and cannot change its
  status or payload by cancelling. A viewer cannot save a binding or
  a manual location. The start RPC refuses without a binding and over the
  allowance, with its hints. Two concurrent claims never take one job.
  After a timeout or a release followed by another claim, verify that the
  old worker cannot update progress, save state, finish or release the new
  worker's job. The usage counter adds up within a month and starts again
  in the next.
- **Component.** No address-carrying request is made before "Agree and
  preview". The column order drives the example texts. The Locations
  section shows the new-address count. Each review action saves a manual
  location.
- **End to end, one spec, driven through the UI.** Upload a small CSV with
  address columns, open Find locations, agree, preview, run, watch
  progress finish, see the three columns in the preview, add the dataset
  as a map layer, and see points. The provider is stubbed at the boundary:
  the job server reads the provider's base URL from the environment, and
  the test points it at a local stub. The job server itself runs for real,
  started by Playwright beside the app, against the real database. The
  local edge runtime is shared by every worktree and cannot be pointed at
  a stub without a restart the others would feel, so the spec answers the
  two edge routes (`geocode/search` and `jobs/wake`) in the browser and
  forwards the wake to its own job server. The edge routes keep their own
  unit tests. The spec stays under the 45-second local limit by using a
  handful of rows.
- **Local only.** A `@third-party` spec that runs a few public addresses
  against the real provider, kept off CI like the other third-party specs.

## 20. Rollout

1. AVA-878 lands.
2. The data model and the job tables ship first. They change nothing a
   user sees.
3. The job server is deployed to staging, then production, and its edge
   secrets are set. Production configuration is set by hand from the
   runbook. Until then `jobs/wake` answers 503 and nothing else changes.
4. The query engine join ships. With no bindings it is inert.
5. The flow and its entry points ship last. No feature flag is needed,
   because nothing is reachable until this step.
6. Watch the daily ceiling. Move to the provider's paid plan when runs
   start ending with `daily_capacity_reached`.

Documentation written with the code, in the PR that implements each part:

- `docs/architecture/geocoding-architecture.md`: how located datasets work.
- `docs/architecture/job-server-architecture.md` and a Fly runbook beside
  the pipeline server's.
- `docs/architecture/qetl-architecture.md`: the join, the `ava_geo_` name,
  and the new invariants.
- `docs/design/gis/feature-home-inventory.md`: where the feature lives.

This spec moves to `docs/archive/` in the PR that ships the last slice.

## 21. Slices

Each slice is one PR. Estimates are Fibonacci points.

| # | Slice | Points | Needs | Can run beside |
| --- | --- | --- | --- | --- |
| 1 | Data model for found locations: tables, RLS, RPCs, models, clients, desktop sync, allowance | 5 | nothing | 3 |
| 2 | Fill the three columns when a dataset loads | 8 | 1 | 3, 4, 5, 6 |
| 3 | Background jobs and the job server core, with `jobs/wake` | 8 | nothing | 1, 2 |
| 4 | Deploy the job server to Fly, with its runbook | 3 | 3 | 2, 5, 6 |
| 5 | The Geoapify batch lookup job, usage, and the start RPC | 8 | 1, 3 | 2, 4, 6 |
| 6 | Job progress in the app | 3 | 3 | 2, 4, 5 |
| 7 | The Find locations flow and its Data Sources entry | 8 | 2, 5, 6, AVA-878 | 9 |
| 8 | Locations status and the new-address prompt | 3 | 7 | 9 |
| 9 | Fan out map points that share one spot | 5 | 2 | 3 to 8, 10, 11 |
| 10 | Review and fix locations | 5 | 7, 8, AVA-878 | 9, 11 |
| 11 | The Maps entry point (AVA-882, already filed) | 2 | 7, 8 | 9, 10 |

Total: 58 points. Slices 1 to 7 reach "upload, find locations, see the
map" at 43 points. Slice 9 reads a dataset's location settings through
the cached read slice 2 adds. Slices 10 and 11 reuse the settings hook
and the new-address prompt slice 8 adds.

## 22. Risks and follow-ups

- **The query engine join is the riskiest slice.** It touches the load
  path every query uses. It is inert without a binding, and it is built
  against executed tests before any UI depends on it.
- **Batch speed is unmeasured.** Section 11 makes measuring it the first
  task of slice 5.
- **A stalled job waits for a visitor.** Acceptable for the first
  version. A scheduled wake is a small follow-up if it proves annoying.
- **Changing the address columns discards found locations**, including
  hand fixes. The flow warns. Keeping fixes across a change of columns is
  not designed.
- **The free provider plan is shared by every workspace.** The daily
  ceiling protects it, at the cost of failing runs on a busy day.
- **A located dataset's rows are not promised in file order.** The join
  may reorder them. Anything that shows rows in file order already reads
  the row-numbered view and sorts by row number.
- **The three columns are kept out of dictionary conversions by the
  conversion screen only.** The database does not refuse one. Refusing it
  there is a small follow-up to the dictionary functions.
- **Unreadable settings with nothing cached.** The dataset then loads as
  if it had no location settings, and a query that names a location
  column fails on a missing column instead of drawing a wrong map. A
  located database table does not load at all in that case.
- **Counting addresses not located yet holds every distinct address in
  memory.** Fine at the 10,000-address run limit. A dataset with millions
  of distinct addresses needs paging later.
- **A lookup table can outlive its dataset** inside the in-browser
  database until the page reloads, the same gap the dataset's other
  internal views have today.
- **Follow-ups:** the offline gazetteer (AVA-845), reuse across datasets,
  a second provider, translated match values, and locating virtual
  datasets.
