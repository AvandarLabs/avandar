# Finding locations from addresses

A dataset with address columns can get latitude and longitude columns, so
its rows can go on a map. This doc covers the data model, the batch lookup
workflow and service ledger, the shared matching rules, the query engine
helpers, the monthly allowance, and the single-address search route.

## Words

| Users see | The code says |
| --- | --- |
| Find locations from addresses | geocoding |
| location settings | `datasets__geocoding_bindings`, `DatasetGeocodingBinding` |
| found location | `datasets__geocoded_addresses`, `GeocodedAddress` |
| lookups | one request to the lookup service |
| not located yet | an address key with no found-location row |

User copy never says geocode, binding, job, or provider.

## Current state

The database tables, settings and manual location RPCs, batch lookup start
RPC (`rpc_background_jobs__start_geocode_dataset`), service submission
ledger (`geocoding_submissions`), claim-scoped reservation, dispatch,
receipt, and provider result upsert RPCs, shared precision and chain
resolution helpers (`getGeocodePrecisionFromResultTypeAndLevel` and
`makeGeocodeOutcomeFromChainAndResults`), registered `geocode_dataset` job
handler with its lookup service calls, additive `geocode/search` edge route
extensions, shared modules, models, clients, QETL load-time location
filling, stored-column readers, and browser address-chain collection are
implemented:

- When a workspace dataset with valid location settings loads into DuckDB,
  QETL imports its deduplicated found locations data-only into a private
  `ava_geo_<datasetId>` lookup table and left-joins it onto the bare dataset
  view and `ava_rows_<datasetId>`, leaving `ava_raw_<datasetId>` unjoined.
- Every stored-data reader excludes the three bound location output columns by
  exact column ID (`getStoredDatasetColumns`) or validates physical headers
  directly (`readStoredHeaders`, `readPostgresCsvHeader`,
  `getPostgresDatasetRelation`):
  - QETL dataset projection, replacement loading, and Parquet loading
    (`loadColumnReplacements`, `getParquetColumnNamesFromNeeded`,
    `loadRelationBytes`, `loadParquetIntoDuckDb`);
  - the Postgres connector dataset rows route
    (`supabase/functions/connectors/postgres/createPostgresConnector/getPostgresDatasetRelation.ts`)
    and client CSV reader (`readRelationCsv` / `readPostgresCsvHeader`);
  - background upload type reconciliation (`runBackgroundParquetTranscoding` /
    `getReconcilableColumnsByOriginalName`);
  - dashboard snapshot publishing (`preparePublishSnapshot` /
    `getLocatedDatasetIds`, which queries located datasets through
    `WorkspaceQuerySession.runQuery` instead of copying raw Parquet);
  - app-level dictionary flows (`getDictionaryTargetColumns`,
    `useApplyDictionariesData`, `useDatasetProfiles`, `usePreviewRows`,
    `useUnmatchedValues`, `useUnlabeledValueCount`, reading `ava_raw_<id>`).
- `WorkspaceQuerySession.collectAddressChains` and
  `IQueryMediator.collectAddressChains` collect authorized distinct addresses,
  full dataset totals, and lookup chains directly from a dataset's registered
  Parquet file.

The app also shows the progress of a queued or running batch lookup and lets
the user cancel it (see
[`docs/architecture/job-server-architecture.md`](./job-server-architecture.md#progress-in-the-app)).

The Data Sources dataset actions menu saves location settings, collects
address chains and starts a batch lookup (see
[The Find locations flow](#the-find-locations-flow)).

The dataset page shows a located dataset's match counts and settings, and
offers to locate addresses it has no answer for (see
[Status on the dataset page](#status-on-the-dataset-page)).

Not yet wired: manual placement review and a map layer entry point.
Deployment orchestration lives outside this layer.

`rpc_datasets__save_geocoding_binding` and
`rpc_background_jobs__start_geocode_dataset` are granted to
`authenticated`. Direct Data API calls are reachable only by signed-in
editors acting on datasets they can already see and edit, and a dataset
admin can remove any created settings, location columns, and found locations
by deleting one of the three location columns (triggering the cascade and
cleanup trigger). See "App-level filtering and unchanged database-side
dictionary limitations" below for the remaining SQL-level dictionary caveat.

## Tables

| Table | One row per | Written by | Read by |
| --- | --- | --- | --- |
| `datasets__geocoding_bindings` | dataset | `rpc_datasets__save_geocoding_binding` | dataset viewers (RLS through `util__auth_user_may_select_dataset`) |
| `datasets__geocoded_addresses` | distinct address key of a dataset | the server (service role via `datasets__geocoded_addresses__upsert_provider_results`) and the two manual location RPCs | dataset viewers (RLS through `util__auth_user_may_select_dataset`) |
| `workspaces__geocoding_usage` | workspace and UTC day | the server (service role on durable acceptance) | workspace members |
| `geocoding_submissions` | batch lookup submission | the server (service role) | service role only (RLS on, no policies, no `authenticated` or `anon` grant) |

Both `datasets__geocoding_bindings` and `datasets__geocoded_addresses`
enforce SELECT RLS with `public.util__auth_user_may_select_dataset(dataset_id)`,
which includes viewer access checks while blocking unshared workspace-wide
editors from reading another owner's unrestricted dataset (see
`docs/architecture/permissions-architecture.md` §4.1).

The settings and the found locations cascade with their dataset. The
desktop app mirrors `datasets__geocoding_bindings` and
`datasets__geocoded_addresses` to desktop SQLite using deterministic
`id`-ordered keyset snapshot pages. Both tables are refreshed atomically
on each authenticated bootstrap: both tables are fetched under the
current token first, then both tables and the local owner marker are
replaced in a single transaction so an empty result clears prior rows
and a failed same-account fetch preserves offline rows. During
bootstrap, the location mirror refresh is still attempted after an
unrelated non-location loader failure, rethrowing that non-location
failure afterward if the location refresh succeeds. During authenticated
session commit, mandatory session preparation gates keychain persistence
and session publication: for a non-blank user ID, preparation clears
both mirror tables and the owner marker when the stored owner differs or
is missing, and any preparation failure aborts commit before persistence
and publication. A blank user ID fails preparation before the clear hook
runs, leaving the local mirror intact with no tokens persisted and no
session published. Distinct from that auth preparation gate, bootstrap
itself clears both mirror tables and the owner marker before proceeding
whenever its effective account changes or cannot be identified, and
sign-out clears both mirror tables and the owner marker. Revocation
cannot be learned while offline and takes effect at the next
authenticated bootstrap, including one triggered by a successful
`auth.refreshIfNeeded` token exchange. `workspaces__geocoding_usage`
remains online only.

### Location settings

`address_column_ids` lists one to six address columns, most specific
first. The order is part of the address key. `address_column_ids` does
not block deleting an address input column from `dataset_columns`. At
load time, `getDatasetLocationColumns`
(`src/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns.ts`)
resolves all three distinct output column IDs and every ordered
`address_column_ids` entry strictly by column ID within the binding's
`datasetId` and `workspaceId`, returning `undefined` rather than
shortening a broken binding or guessing by column spelling. When a
binding is broken (an address input or output column is missing or
drifted, or the column catalog is unavailable), `loadDatasetLocations`
marks the dataset `state: "broken"`, logs a PII-free warning
(`{ datasetId, state: "broken" }`), keeps the known binding so
`loadColumnReplacements` still excludes the bound output column IDs,
requests `"all"` physical headers when a bound output was named, checks
physical headers through `ParquetLoadContext`, and loads the dataset
unjoined without failing the query. Separately, if catalog settings are
valid (`state: "ready"`) but a required stored address column is absent
from the registered Parquet file, `loadParquetIntoDuckDb` detects the
physical drift via `readStoredHeaders` and `hasMissingRequiredHeaders`,
drops any tracked `ava_geo_<datasetId>` lookup, logs
`{ tableName, status: "missing-inputs" }`, loads unjoined views, and
records `loadState: "missing-inputs"` in `LocationProjectionKey` so
later recovery rebuilds the joined views. `country_code` is
ISO 3166-1 alpha-2 and `language` is ISO 639-1, both lowercase.
`consented_by` and `consented_at` record who first agreed to send the
dataset's addresses to the lookup service. `consented_by` has no foreign
key: it is a record of who agreed, and must not block deleting that
user.

The settings own three `dataset_columns` rows, added after the dataset's
last column on the first save:

| Column | Type | Name |
| --- | --- | --- |
| latitude | `DOUBLE` | `latitude`, or `location_latitude` when `latitude` or `longitude` is taken |
| longitude | `DOUBLE` | `longitude`, or `location_longitude` in the same case |
| location match | `VARCHAR` | `location_match` |

A name is taken when any column's `name` or `original_name` matches it,
ignoring case. A taken name gets the first free suffix from `_2` up.

Each of `latitude_column_id`, `longitude_column_id`, and `match_column_id`
references `dataset_columns (id, dataset_id)` through a composite
`(col_id, dataset_id)` foreign key with `ON UPDATE NO ACTION ON DELETE CASCADE`,
so all three columns belong to the same dataset. Deleting any of the three
columns deletes the settings through that foreign key cascade. The
`tr__datasets__geocoding_bindings__delete_location_columns` after-delete
trigger on `datasets__geocoding_bindings` then deletes both the other two
location columns and the dataset's found locations
(`datasets__geocoded_addresses`, scoped to `old.dataset_id`) when
settings are removed.

`tr__dataset_columns__guard_location_columns` (`BEFORE UPDATE OR DELETE`
on `dataset_columns`) protects the three bound location columns:
signed-in callers must be able to see and edit the dataset to update a
bound location column, and see and administer the dataset to delete one
directly. This blocks unshared workspace-wide editors and hidden
`data_sources` admins from mutating or cascading away another owner's
bound location columns and settings. Changing `id`, `dataset_id`, or
`workspace_id` on a bound location column is refused (`23514`, hint
`location_column_identity_immutable`). Dataset-level deletion cascades
continue to work cleanly.

`location_match` holds `placed by hand` for a manual row, `not found` for
a `not_found` row, and otherwise the precision. A row with no found
location shows an empty cell.

### Found locations

One row per distinct `address_key` of a dataset. `address_key` and
`address_text` must contain non-whitespace characters (rejecting empty
and whitespace-only values including tabs and newlines). `address_key` is
capped at 2,000 UTF-8 bytes (`MAX_ADDRESS_KEY_BYTES` in
`shared/utils/geocoding/geocoding.constants.ts`), enforced by both table
CHECK constraints and `rpc_datasets__set_manual_location` (raising
`location_invalid`). `status` is `found` or `not_found`. A found row has
coordinates in range. A `not_found` row has no coordinates, precision,
matched level, or confidence. A `manual` row is always found and has no
precision, matched level, or confidence. `matched_level` is 0 to 2 and
`confidence` is 0 to 1.

## The Find locations flow

`openFindLocationsModal({ datasetId, initialStep?, onRunStarted? })` in
`src/views/DataManagerApp/FindLocationsModal/openFindLocationsModal.tsx`
opens a four-page modal. The dataset actions menu in Data Sources and the
[Locations section](#status-on-the-dataset-page) of a dataset's page open it,
for people who can edit the dataset. Both are disabled while offline. The menu
entry is also disabled for a virtual dataset, which has no Locations section.
The desktop app has neither entry, and the opener does nothing there.
`initialStep: "confirm"` opens on the second page when the saved settings name
only columns the dataset still has.

| Page | What happens | Addresses that leave the browser |
| --- | --- | --- |
| Address | Ordered address columns, country, and language. Up to three examples are read in the browser with `collectAddressChains`. | None |
| Check and agree | Counts, the lookups left this month, and up to five sample texts. "Agree and preview" checks the saved settings are still the ones the page showed, saves the new ones, reloads the dataset, and checks its address columns are still there. | None. Only the settings are sent. |
| Preview | The first lookup text of the first five addresses goes to `geocode/search`, each distinct text once per agreement. Results are rated with `makeGeocodeOutcomeFromChainAndResults` and matches are pinned on a small `MapCanvas`. | At most five texts, not counted against the allowance. A text over 200 characters is not sent. |
| Start | `rpc_background_jobs__start_geocode_dataset`, then `jobs/wake`. The modal closes. | The run's addresses |

- **Services.** The pages save, search, and start runs through one
  `FindLocationsServices` object built by `createFindLocationsServices`, so
  tests can pass fakes. Its calls belong to the session and dataset access the
  modal was opened with. When either ends, the person has to agree again.
  Saved settings are read with `CatalogReads.getGeocodingBindingQuery`, and
  the column choices exclude the three location columns.
- **Settings saved elsewhere.** A save over other address columns or another
  country deletes the found locations. So each press of "Agree and preview"
  first reads the saved settings from the server with `readSavedSettings`,
  which uses no cache: the cached query can answer with its last copy after a
  failed read. When the columns, their order, the country, or the language
  differ from what the page showed, nothing is saved. The page refreshes, warns
  if agreeing now would delete locations, and waits for a new press. Nothing is
  saved either when the read fails or the person leaves the page meanwhile. A
  save that lands between this read and the page's own save is still replaced,
  because `rpc_datasets__save_geocoding_binding` does not compare versions.
- **Ended agreements.** An agreement ends for good when a read shows settings
  newer than its own save, when a read shows none after that save was seen, or
  when a start is refused because the settings changed or are gone. A settings
  read that worked counts even when the columns could not be read. A failed one
  ends nothing. The preview searches stop, the Start page cannot send a run, and
  only a new agreement continues, even if the same settings return.
- **Lookups.** A run needs one lookup per distinct first-level text. When the
  workspace has fewer left, the browser sends only what they cover, starting
  with the addresses shared by the most rows. One run sends at most
  `MAX_CHAINS_PER_JOB` addresses.
- **Refusals.** The Start page first checks the agreed columns still exist.
  `GeocodeStartRefusedError` means nothing started, and its `kind` (a start
  hint, or `session_refreshed`) picks the message. Any other error may have
  started a run, so the running jobs must be read again before another press.
- **Wake failure.** When `jobs/wake` answers 503, the browser cancels the run
  and reads the job to confirm it. A run whose cancellation is not confirmed,
  and one whose wake failed any other way, counts as started.
- **Consent.** The settings save records who first agreed. A run whose
  acceptance the browser confirmed also writes one `find_locations` entry to
  the browser consent log, which the workspace privacy log shows as "Finding
  locations". A run the server accepted but whose reply was lost has no entry,
  and neither does one whose entry could not be written.
- **Refresh.** Saving the settings refreshes the dataset's views. The dataset
  page remembers a run started from its menu or its Locations section in
  `StartedLocationsRunStore`, and its header renders one
  `FindLocationsRunWatcher`, which calls `invalidateLocatedDatasetQueries` when
  the run ends. The store keeps the newest run of each dataset until the page
  shows its locations or the tab closes. A run belongs to the session and
  dataset access of the window at the time the person agreed to it. After
  "Start over" those are not the ones the window was first opened with, so the
  window reports them as a `LocationsRunOwner` with the run's ID. The page
  follows the run only while that owner is live, so signing in again or losing
  the dataset ends the watch. A connection lost before the window reports the
  run also keeps the page from following it. One lost later does not, and
  neither does leaving the page.
- **After a reload.** The browser saves query results and restores them, and
  rows saved during a run have blank locations. `expireRestoredRows` marks the
  restored rows, summaries and map rows as out of date, so the next view that
  shows them online reads them again. Offline they are shown as saved.
- **Privacy.** Queries whose results hold addresses set
  `meta: { persist: false }`, and the preview and the start keep them in
  component state. No log line carries an address.

## RPCs

| RPC | Who | What |
| --- | --- | --- |
| `rpc_datasets__save_geocoding_binding(p_dataset_id, p_address_column_ids, p_country_code, p_language)` | dataset editors | Creates or updates the settings and returns them. The first save adds the three columns. A save that changes the address columns (order included) or the country deletes the found locations; changing only the language keeps them. |
| `rpc_datasets__set_manual_location(p_dataset_id, p_address_key, p_address_text, p_latitude, p_longitude, p_matched_label)` | dataset editors | Places one address by hand, replacing any lookup result for its key. Rejects blank or whitespace-only keys or addresses and `address_key` values over 2,000 UTF-8 bytes (`location_invalid`), trims leading and trailing whitespace from `p_matched_label`, and stores whitespace-only labels as `null`. |
| `rpc_datasets__clear_manual_location(p_dataset_id, p_address_key)` | dataset editors | Deletes a hand-placed location. A lookup result is never deleted. |
| `rpc_workspaces__get_geocoding_allowance(p_workspace_id)` | workspace members | Returns `monthly_allowance`, `used_this_month`, and `remaining` (never below zero). |
| `rpc_background_jobs__start_geocode_dataset(p_dataset_id, p_chains, p_expected_binding)` | dataset editors | Validates the previewed chains and expected settings snapshot under lock, checks active runs, unresolved dispatches, and monthly allowance, and atomically inserts a queued `geocode_dataset` job and its private payload, returning the new `background_jobs.id`. |

`datasets__geocoding_bindings__authorize_editor(p_dataset_id)` is the
shared edit check: it checks dataset visibility
(`util__auth_user_may_select_dataset`) and dataset editor access
(`util__auth_user_can_access_resource('dataset', p_dataset_id, 'editor')`)
through the private helper
`datasets__geocoding_bindings__caller_can_edit_dataset`, locks the
`public.datasets` row (`FOR NO KEY UPDATE`), and re-checks visibility
and editor access after acquiring the lock, returning the workspace id.
The dataset row lock serializes dataset-scoped mutations, though it does
not serialize concurrent changes to `resource_shares`,
`workspace_memberships`, or app roles. Any refusal raises a uniform
`42501` error with hint `dataset_editor_required` so hidden datasets are
indistinguishable from missing ones. It is not callable by any API role.

`rpc_datasets__set_manual_location` acquires `FOR KEY SHARE` on the
dataset's `datasets__geocoding_bindings` row (after locking
`public.datasets`) to hold the settings row against concurrent cascade
deletion through location column removal, ensuring either `no_binding`
or insert-then-cleanup without leaving orphan manual rows.

Known limitation: found locations are not tied to a settings version, so
although `datasets__geocoding_bindings__authorize_editor` serializes
settings saves and manual writes on the dataset row lock and a settings
change that alters address columns or country deletes existing found
locations, a client holding stale settings can still commit a manual
location keyed under prior settings after a concurrent settings change.

### Starting a batch lookup run

`rpc_background_jobs__start_geocode_dataset(p_dataset_id, p_chains, p_expected_binding)`
is the only authenticated entry point for queuing a `geocode_dataset` job.
It has no default parameters or two-argument overload.

`p_expected_binding` must be a JSON object with exact keys representing the
saved settings snapshot used to build `p_chains`:

- `id`: binding UUID;
- `updatedAt`: ISO-8601 timestamp with explicit timezone offset, compared
  as a full-precision PostgreSQL `timestamptz` instant;
- `datasetId`: dataset UUID;
- `workspaceId`: workspace UUID;
- `addressColumnIds`: ordered array of 1 to 6 distinct input column UUIDs;
- `countryCode`: lowercase two-letter ISO 3166-1 alpha-2 code;
- `language`: lowercase two-letter ISO 639-1 code.

`p_chains` must be a non-empty array of at most 10,000 distinct lookup
chains (`MAX_CHAINS_PER_JOB`). Every chain has exact keys `addressKey`,
`addressText`, and `levels`: both strings must contain non-whitespace
characters, `addressKey` is capped at 2,000 UTF-8 bytes (`octet_length`),
`addressText` and each level `text` at 2,500 bytes, keys must be unique
across the array, and `levels` must hold 1 to 3 entries with distinct
non-blank `text` and strictly increasing integer `level` values in `0..2`.
Keys and texts are stored verbatim without trimming, recasing, or
truncation.

To prevent concurrent revocation or settings drift races, the RPC acquires
locks in a fixed order:

1. Pre-lock visibility and edit check via
   `datasets__geocoding_bindings__caller_can_edit_dataset(p_dataset_id)`
   before disclosing dataset, chain, or binding state.
2. Workspace `FOR SHARE`, then dataset `FOR NO KEY UPDATE` via
   `datasets__geocoding_bindings__authorize_editor(p_dataset_id)`.
3. Caller permission rows `FOR SHARE` in stable `id` order:
   `workspace_memberships`, `role_group_app_roles` (for `settings` and
   `data_sources`), `user_groups`, `user_group_memberships`, and dataset
   `resource_shares`, followed by a fresh visibility and edit recheck.
4. `background_jobs__lock_geocode_binding` locks
   `datasets__geocoding_bindings FOR SHARE` and all named input
   `dataset_columns FOR SHARE` in deterministic `id` order (comparing
   `addressColumnIds` in its semantic order and never locking output
   location columns behind a pending cascade delete).
5. `subscriptions FOR SHARE` (if present) and the global geocoding
   accounting advisory lock `pg_advisory_xact_lock(840, 5)`, sampling
   `clock_timestamp() AT TIME ZONE 'UTC'` after waiting.
6. Final visibility and edit recheck immediately before inserting the
   `background_jobs` row (`progress_total = jsonb_array_length(p_chains)`)
   and its private `background_jobs__payloads` row atomically.

Existing found-location rows (including manual locations and confirmed
misses) are excluded when counting distinct first-level texts against
remaining monthly allowance, while the full original chain list stays in
the payload for stable ordinals and progress totals.

Refusals follow strict precedence so unauthorized callers never learn
whether a dataset exists or what its settings or quota look like:

| Order | SQLSTATE | Hint | Trigger |
| --- | --- | --- | --- |
| 1 | `42501` | `dataset_editor_required` | Missing dataset, or caller cannot both see and edit it. |
| 2 | `22023` | `chains_invalid` or `too_many_addresses` | Missing/empty/non-array `p_chains`, more than 10,000 chains, duplicate keys, `addressKey` over 2,000 UTF-8 bytes, or malformed chain/level entries. |
| 3 | `23514` | `no_binding` | Dataset has no saved location settings. |
| 4 | `23514` | `geocoding_settings_changed` | Missing, malformed, or mismatched `p_expected_binding`, changed binding identity, or missing/moved input columns. |
| 5 | `23514` | `already_running` | Another `queued` or `running` `geocode_dataset` job exists for this dataset. |
| 6 | `23514` | `geocoding_reconciliation_required` | An unresolved `dispatching` or `ambiguous` submission remains for this dataset, including from a prior terminal job. |
| 7 | `23514` | `allowance_exceeded` | Distinct missing first-lookup texts exceed remaining monthly room after subtracting current UTC month usage and outstanding workspace holds. Includes JSON detail `{"remaining": N}` with non-negative `N`. |

### Error hints

Each refusal raises a stable `hint` that the client maps to translated
copy.

| Hint | SQLSTATE | Raised when |
| --- | --- | --- |
| `dataset_editor_required` | 42501 | The caller cannot see and edit the dataset, or the dataset does not exist. |
| `data_sources_editor_required` | 42501 | A Postgres table dataset's first save, when the caller cannot edit its data source. |
| `dataset_source_unsupported` | 0A000 | The dataset is a virtual (SQL) dataset. |
| `geocoding_settings_invalid` | 22023 | Zero or more than six columns, a repeated column, or a malformed country or language code. |
| `column_not_in_dataset` | 22023 | An address column is not a column of the dataset, or is a location column. |
| `location_column_identity_immutable` | 23514 | A bound location column's `id`, `dataset_id`, or `workspace_id` is changed while bound. |
| `no_binding` | P0002 / 23514 | A manual location on a dataset without settings (`P0002`), or starting a batch lookup without settings (`23514`). |
| `location_invalid` | 22023 | A blank or whitespace-only key or address, an `address_key` exceeding 2,000 UTF-8 bytes, coordinates out of range, or an invalid provider result chunk. |
| `workspace_member_required` | 42501 | The allowance of a workspace the caller is not a member of. |
| `chains_invalid` | 22023 | Invalid, empty, duplicate-key, oversized-key, or malformed chains passed to `rpc_background_jobs__start_geocode_dataset`. |
| `too_many_addresses` | 22023 | More than 10,000 chains passed to `rpc_background_jobs__start_geocode_dataset`. |
| `geocoding_settings_changed` | 23514 | Stale or invalid settings snapshot or missing/moved input columns at batch start. |
| `already_running` | 23514 | Another `geocode_dataset` job is already queued or running for the dataset. |
| `geocoding_reconciliation_required` | 23514 | An unresolved `dispatching` or `ambiguous` batch submission blocks starting a new run on the dataset. |
| `allowance_exceeded` | 23514 | Distinct missing first-lookup texts exceed remaining monthly allowance (includes detail `{"remaining": N}`). |

## Service submission ledger and worker RPCs

`public.geocoding_submissions` is the service-role ledger that tracks batch
holds, single-dispatch authorizations, provider receipts, and read retries.
Rows hold only immutable opaque identifiers (`submission_id`, `job_id`,
`dataset_id`, `workspace_id`, `sequence_no`), fallback `level` (`0..2`),
ordered distinct zero-based text dictionary ordinals (`text_refs`, 1 to
1,000 entries), `lookup_count`, `first_count`, `status` (`reserved`,
`dispatching`, `ambiguous`, `accepted`, `refused`, `released`), timestamps
(`reserved_at`, `authorized_at`, `accepted_at`, `deadline_at`), immutable
billing date (`usage_date`), opaque `provider_batch_id`, and `retry_used`.
Address text, address keys, labels, and coordinates are never stored in
this table.

The ledger has no foreign keys to `background_jobs`,
`background_jobs__payloads`, `background_jobs__claims`, `datasets`, or
`workspaces`, so accepted receipts and unresolved dispatch holds survive
payload cleanup, claim rotation, job cancellation, and dataset or workspace
deletion. A partial unique index enforces at most one active pre-acceptance
intent (`reserved`, `dispatching`, `ambiguous`) per job, and another
enforces unique `provider_batch_id` values when present. When a job's
private payload is deleted, the after-delete trigger
`tr__background_jobs__payloads__release_reserved_submissions` releases only
provably undispatched `reserved` rows to `released` while leaving
`dispatching`, `ambiguous`, and `accepted` rows protected.

### Service-only RPCs

Every claim-scoped service RPC begins by calling the private helper
`background_jobs__lock_geocode_run(p_job_id, p_claim_id)`, which acquires
workspace, dataset, binding, and input column locks strictly before locking
`background_jobs`, `background_jobs__claims`, and `background_jobs__payloads`
`FOR UPDATE`. Live ownership is verified before binding freshness so a
superseded or cancelled worker always receives `{"kind": "lost"}` rather
than `{"kind": "stale"}`. All seven functions below are `service_role`
only:

| Function | Arguments | Purpose and return |
| --- | --- | --- |
| `geocoding_submissions__inspect` | `(p_job_id, p_claim_id)` | Returns `{"kind": "ok", "covered": [...], "submissions": [...], "lookupCount": N}` for this job only, or `lost` / `stale`. Used on startup/resume and before every provider poll. |
| `geocoding_submissions__reserve` | `(p_job_id, p_claim_id, p_level, p_text_refs, p_daily_ceiling)` | Validates requested dictionary ordinals against the locked payload, reuses a still-valid matching `reserved` row idempotently, trims up to 1,000 eligible texts to available monthly and daily rooms, and returns `{"kind": "reserved", "submissionId", "textRefs"}`, or `refresh`, `allowance_reached`, `daily_capacity_reached`, `geocoding_reconciliation_required`, `lost`, or `stale`. |
| `geocoding_submissions__authorize` | `(p_job_id, p_claim_id, p_submission_id, p_daily_ceiling)` | Revalidates coverage, `first_count`, non-overlap with accepted refs, and both quota rooms excluding this hold. On success, atomically transitions `reserved` to `dispatching` once and stamps `authorized_at` and `deadline_at = authorized_at + interval '30 minutes'`, returning `{"kind": "dispatch", "submissionId", "textRefs"}`. Invalidated reservations are marked `released` with `refresh`. An already `dispatching` or `ambiguous` row never returns `dispatch` again (`geocoding_reconciliation_required`). |
| `geocoding_submissions__settle` | `(p_job_id, p_claim_id, p_submission_id, p_verdict, p_batch_id)` | Live claim-fenced settlement (`accepted`, `refused`, or `ambiguous`) delegating to `geocoding_submissions__settle_locked`. Returns `accepted` (with `batchId`, `deadlineAt`, `lookupCount`), `refused`, `geocoding_reconciliation_required`, `lost`, or `stale`. |
| `geocoding_submissions__claim_read_retry` | `(p_job_id, p_claim_id, p_submission_id)` | Atomically flips `retry_used` from `false` to `true` once for an `accepted` submission while `clock_timestamp() < deadline_at`, without ever extending `deadline_at`. Returns `retry`, `exhausted`, `lost`, or `stale`. |
| `geocoding_submissions__reconcile` | `(p_submission_id, p_verdict, p_batch_id)` | Independent receipt reconciliation with no job or claim prefix. Locks only `workspaces` (if present), `subscriptions` (if present), and the global accounting advisory lock before calling `geocoding_submissions__settle_locked`. Never locks datasets, bindings, or queue tables. |
| `datasets__geocoded_addresses__upsert_provider_results` | `(p_job_id, p_claim_id, p_results)` | Validates 1 to 1,000 unique resolved addresses against the locked payload chains and value bounds (`22023` / `location_invalid` on any invalid entry), locks matching target rows in ascending `address_key` order, and upserts with `ON CONFLICT (dataset_id, address_key) DO UPDATE ... WHERE public.datasets__geocoded_addresses.source = 'provider'`. Manual locations are never overwritten. Returns `{"kind": "ok", "written": N}` (actual rows inserted or updated), `lost`, or `stale`. |

### Quota accounting, rollover, and dispatch safety

- **First lookups vs. pure fallbacks:** The payload text dictionary
  flattens `chains` in `(chain_idx, level_pos)` order without trimming or
  recasing. Any text at `level_pos = 0` of a still-uncovered chain counts
  as a first lookup, including sparse chains whose first level is 1 or 2.
  If a text is shared by one uncovered chain's first lookup and another
  chain's fallback, it consumes one first slot. `reserve` prioritizes
  first-lookup texts ahead of pure fallbacks: first texts require both
  workspace monthly room and global daily room, while pure fallbacks
  require only global daily room. Every unresolved hold (`reserved`,
  `dispatching`, `ambiguous`), including fallback holds, reduces available
  workspace monthly and global daily room until resolved.
- **UTC rollover and vanished workspaces:** Quota calculations acquire
  `pg_advisory_xact_lock(840, 5)` and sample
  `clock_timestamp() AT TIME ZONE 'UTC'` after waiting, using explicit
  half-open UTC month bounds. Unresolved holds carry across UTC day and
  month boundaries until resolved; a late acceptance charges the immutable
  UTC `usage_date` of first durable acceptance. When a workspace is
  deleted, its `workspaces__geocoding_usage` rows cascade away, so
  `geocoding_submissions__quota_room` reads active workspace daily usage
  and `accepted` `geocoding_submissions` rows for vanished workspaces in
  one statement so deleting a workspace never reopens global daily
  capacity.
- **Single dispatch and post-abort reconciliation:** Only the winner of
  `reserved` to `dispatching` may send one HTTP POST. The original
  30-minute `deadline_at` governs all polling across worker resumes and
  the single durable read retry (`claim_read_retry`). Any post-dispatch
  ambiguity (network drop, timeout, malformed response, or abort after
  authorization) fails closed as `dispatching` or `ambiguous` with zero
  automatic POST replay. Before sending an authorized POST, the worker arms
  an independent receipt observer (`submitAuthorizedBatch` backed by
  `reconcileGeocodeSubmission`) that durably reconciles every acquired
  verified acceptance or certified refusal or non-dispatch once (both on
  live receipt and within the 5-second post-abort cleanup grace window,
  even after job cancellation, stale settings, or payload deletion).
  Claim-fenced `geocoding_submissions__settle` remains the live handler's
  ownership and stale-settings fence as well as a fallback if the observer
  call fails transiently. Unreconciled
  `dispatching` and `ambiguous` holds remain protected: they block fresh
  dataset runs (`geocoding_reconciliation_required`) and continue
  consuming workspace monthly and global daily capacity until reconciled
  with verified proof.

## Clients

`GeocodedAddressClient.getAllByDatasetId` reads all found locations for
a dataset using count-free, strictly ascending `id`-ordered keyset pages
(default page size `500`, max `1,000`) on both Supabase and desktop
SQLite. A composite `(dataset_id, id)` index supports this read in both
databases. The client omits inherited CRUD diagnostic methods and logs
only dataset IDs and counts (never address text, keys, labels, or
coordinates). Web transport failures use fixed messages with vetted
error codes and manual location RPC hints, omitting raw error payloads.

Desktop save (`DatasetGeocodingBindingClient.save`) and manual location
mutations (`GeocodedAddressClient.setManualLocation`,
`GeocodedAddressClient.clearManualLocation`) are currently unsupported
on desktop until platform RPC routing lands, because client RPC calls
target Supabase REST directly without desktop IPC authentication or
local mirror write-through.

`DatasetGeocodingBindingClient` reads through the shared RDB client
factory, `createRdbCrudClient`, which picks its backend on every CRUD
call: Supabase REST on web, the local SQLite mirror on desktop. A call
made while the desktop page is still loading waits for the platform
marker and the IPC bridge, and rejects if they do not appear within 30
seconds. It never falls back to REST. `waitForPlatform` recognizes a
loading desktop page by `window.__electrobunWebviewId`, which Electrobun
sets before any page script runs. Custom queries and mutations that use
the Supabase client directly still reach REST on both platforms.

`GeocodedAddressClient` is not built by `createRdbCrudClient`, but
`GeocodedAddressClient.getAllByDatasetId`
(`src/clients/datasets/GeocodedAddressClient/GeocodedAddressClient.ts`,
`readAllFoundLocations.ts`) awaits `waitForPlatform()` before reading
the first page and pins that single backend (`desktop` SQLite IPC or
`web` Supabase REST) for the entire keyset pagination loop. Before
committing each page, `readAllFoundLocations` validates page size
(`<= pageSize`), canonical UUIDs, matching `datasetId`, non-blank
`addressKey` within `MAX_ADDRESS_KEY_BYTES`, non-blank `addressText`,
legal `status`/`source`/coordinate/score fields, strictly ascending `id`
order with consistent boundary rows, and global `addressKey` uniqueness.
On web, `awaitSanitizedFoundLocationWebCall` classifies positively
identified transient transport loss
(`FoundLocationTransientTransportError` with reason `"offline"`,
`"network"`, or `"timeout"`) only on the initial page
(`lastId === undefined`); mid-pagination failures, server/auth errors,
and aborts are never eligible for fallback and throw fixed messages
retaining only vetted SQLSTATE/PostgREST codes and manual-location RPC
hints.

QETL and React location readers share both clients through
`CatalogReads` (`CatalogReads.getGeocodingBindingQuery`,
`getFoundLocationsQuery`, `readGeocodingBinding`, `readFoundLocations`)
with `LocationReadScope` and `LocationSnapshots`
(`src/clients/qetl/QueryMediator/CatalogReads/`): location queries set
`meta: { persist: false }`, verify platform readiness, live session,
membership, and per-dataset relation access on every read, withhold
unverified observer data synchronously, and allow warm-snapshot fallback
only on web for non-invalidated queries under an unchanged scope when an
initial request hits a positively identified transient transport error.

## Monthly allowance

`util__geocoding_monthly_allowance(p_workspace_id)` gives 500 lookups a
month on the free plan, 5000 on basic, and 25000 on premium. A missing
subscription, or one that is neither active nor trialing, gets the free
allowance. The numbers are duplicated in `maxGeocodingLookupsPerMonth` in
`shared/config/FeaturePlansConfig.ts`; pgTAP and vitest pin both.
`workspaces__geocoding_usage__used_this_month` sums the current UTC
month's rows.

## Address keys

The browser query engine builds the DuckDB SQL for an address key
(`LocationJoinSql.buildRowAddressKeySql` in
`src/clients/DuckDbClient/LocationJoinSql/LocationJoinSql.ts`, which
quotes every stored column name and delegates to `buildAddressKeySql` in
`src/clients/qetl/QueryMediator/datasetLocations/buildAddressKeySql/buildAddressKeySql.ts`),
so `AddressChainSql.buildDistinctAddresses` and the load step that joins
found locations back to rows execute the exact same expression. For each
address column, most specific first: cast to text, turn every run of
ASCII whitespace into one space, trim space separators (ASCII and
non-ASCII) from both ends. Drop empty parts, join the rest with `", "`
(the address text), and lowercase it (the key). A row whose parts are all
empty or only whitespace has no key (`NULL`). Both
paths evaluate the SQL over the stored Parquet column names before any
rename, cast, or conversion, so editing a column never changes a key.

`buildNonBlankAddressValueSql`
(`src/clients/qetl/QueryMediator/datasetLocations/buildNonBlankAddressValueSql/buildNonBlankAddressValueSql.ts`)
makes that blank check. It counts every character that JavaScript's `\s`
matches, including the byte order mark (U+FEFF), which is the same test
found locations must pass when they are read. The check reads the parts
joined without separators, so the joining commas never count as content.
The trim leaves a byte order mark in place, but any number of columns
holding only that mark still gives no key. The check never edits a text it
keeps. Non-ASCII whitespace inside a column value, and a byte order mark
next to other characters, stay in the key, so it still matches the location
stored for it.

## Lookup chains and address collection

### Entry points and types

Callers collect authorized lookup chains through:

- `WorkspaceQuerySession.collectAddressChains`
  (`src/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession.ts`):
  awaits `waitForPlatform()`, verifies workspace membership
  (`assertWorkspaceMembership`), checks `LocationReadScope` session
  entry (`verifyWorkspaceSessionEntry`), authorizes dataset access
  (`assertWorkspaceRelations`), and delegates to the workspace's cached
  `IQueryMediator`.
- `IQueryMediator.collectAddressChains`
  (`src/clients/qetl/QueryMediator/QueryMediator.ts`, implemented in
  `src/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains.ts`).
- `DuckDbClient.readDistinctAddresses`
  (`src/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses.ts`),
  which runs `AddressChainSql.buildDistinctAddresses` and
  `AddressChainSql.buildRowCount` directly over `read_parquet(...)` under
  the dataset's `DatasetDuckDbLease` with `TRUSTED_INTERNAL_SQL` and
  `SANITIZE_RAW_QUERY_ERRORS`.

`readDistinctAddresses` prefixes the key, text and every part with `~` in its
outermost projection and removes one prefix per value after Arrow decoding,
because decoding drops a U+FEFF that starts a value. The SQL keys and the join
do not carry the prefix.

Key exported types (`src/clients/qetl/QueryMediator/QueryMediator.types.ts`,
`src/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses.ts`,
`shared/utils/geocoding/geocoding.types.ts`):

- `CollectAddressChainsOptions`: `{ datasetId, addressColumnOriginalNames, countryName, onlyMissing, limit? }`.
- `CollectAddressChainsResult`: `{ chains, rowCountByAddressKey, rowCount, distinctAddressCount, missingAddressCount }`.
- `DistinctAddresses`: `{ addresses: DistinctAddressRow[], rowCount }` where `DistinctAddressRow` extends `AddressPartsRow` (`{ addressKey, addressText, parts }`) with `rowCount`.
- `GeocodeChain`: `{ addressKey, addressText, levels: GeocodeChainLevel[] }` (`GeocodeChainLevel = { level, text }`).

### Chain construction and fallback rules

`createGeocodeChainFromParts`
(`src/clients/qetl/QueryMediator/datasetLocations/createGeocodeChainFromParts/createGeocodeChainFromParts.ts`)
turns one distinct address into up to `MAX_CHAIN_LEVELS` (3) texts to
look up. Level N leaves out the first N address columns and ends with
the trimmed country name (a blank country name adds nothing). A level
with no address part is dropped, and when two levels have the same text
only the higher (less specific) level is kept so a blank street starts
at its district or area. The shared constants in
`shared/utils/geocoding/geocoding.constants.ts` set the limits:
`MAX_ADDRESS_COLUMNS` (6), `MAX_ADDRESS_KEY_BYTES` (2,000),
`MAX_GEOCODE_TEXT_BYTES` (2,500) for an address text or level text,
`MAX_CHAIN_LEVELS` (3), `MIN_ADDRESS_LEVEL_CONFIDENCE` (0.4) as the
lowest confidence a full-address (level 0) match needs, and
`MAX_CHAINS_PER_JOB` (10,000) as the most addresses one run sends.
Collection does not enforce the two byte limits. The batch lookup start RPC
refuses a chain that exceeds either one.

Fallback rules differ strictly by path:

- **Workspace query loads** degrade ordinary location-catalog failures
  per dataset (`unread-settings`, `broken`, `unread-rows`, and physical
  `missing-inputs` at load time) so queries continue serving stored
  columns unjoined without failing. Scope revocations, membership or
  relation denials, and fatal server auth codes (`42501`, `PGRST301`,
  `PGRST302`, `PGRST303`) abort immediately without degrading.
- **Warm snapshot fallback** in `CatalogReads` is web-only, restricted
  to non-invalidated queries under an unchanged scope with a matching
  prior `LocationSnapshotProof`, and triggers only on positively
  identified transient transport loss on the initial request
  (`offline`, `network`, or `timeout`), preserving the original
  `fetchedAt`. Mid-pagination failures, validation errors, auth/server
  errors, aborts, and desktop reads never fall back.
- **`collectAddressChains`** fails closed with zero stale-catalog
  fallback (`allowStaleFallback: false`): it refuses public sessions,
  `stored` sessions, unverified mediators, mismatched principals,
  `virtual` datasets, invalid option counts/limits, non-physical
  selected columns (including bound location outputs or dictionary
  keep-original copies, rejected before taking any DuckDB lease),
  missing physical Parquet headers (`readStoredHeaders`), and mid-flight
  settings or scope changes (`"Location settings changed while
  collecting addresses"`). When the selected stored columns do not match
  the active saved binding in exact order, found locations are treated
  as empty (`[]`) rather than matching keys from a different column set
  or order.

### Missing versus attempted addresses

In `buildCollectAddressChainsResult`
(`src/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/buildCollectAddressChainsResult.ts`),
every row in `datasets__geocoded_addresses` counts as **attempted**,
whether its `status` is `found` (provider or manual) or `not_found`. A
distinct non-blank address is **missing** ("not located yet") only when
its `addressKey` does not appear in that attempted set. Passing
`onlyMissing: true` filters out both `found` and `not_found` keys so
confirmed `not_found` addresses are not re-sent; passing
`onlyMissing: false` keeps every distinct non-blank address. Rows whose
address columns are all blank have `address_key IS NULL` and are never
included in distinct addresses, missing addresses, or chains.

### Full totals before limits

`buildCollectAddressChainsResult` computes all three totals across the
entire dataset before applying `onlyMissing` filtering or `limit`
slicing:

- `rowCount`: exact physical row count of the registered Parquet file
  (`AddressChainSql.buildRowCount`), including rows with blank
  addresses;
- `distinctAddressCount`: total distinct non-blank `address_key` values
  across the dataset;
- `missingAddressCount`: total distinct non-blank `address_key` values
  absent from `attemptedKeys`.

`limit` slices only the returned `chains` array and
`rowCountByAddressKey` map in deterministic ascending `addressKey` order
(with each key's representative `addressText` and positional `parts`
selected deterministically by `row_number() OVER (PARTITION BY
__ava_address_key ORDER BY __ava_address_text ASC, __ava_part_0 ASC,
...)`). Callers checking monthly allowance or chunking up to
`MAX_CHAINS_PER_JOB` always receive full dataset totals regardless of
`limit`.

## Shared matching rules

The batch worker matches lookup results with two pure resolution helpers
in `shared/utils/geocoding/`. They have no side effects, so a preview can
apply the same matching rules:

- `getGeocodePrecisionFromResultTypeAndLevel({ resultType, level })`
  (`shared/utils/geocoding/getGeocodePrecisionFromResultTypeAndLevel/getGeocodePrecisionFromResultTypeAndLevel.ts`)
  maps provider `resultType` strings through a closed map: `building` and
  `amenity` to `address`, `street` to `street`, `suburb`, `district`,
  `postcode`, `city`, and `county` to `district`, and `state` and
  `country` to `region`. Absent or unknown values fall back to `street`
  at level 0 and `district` at levels 1 to 2.
- `makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText })`
  (`shared/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults.ts`)
  walks `chain.levels` in order against a `ReadonlyMap<string, GeocodeLookupResult>`,
  returning `{ kind: "needsLookup", text }` for the first unanswered level
  without skipping ahead, or `{ kind: "resolved", address }` once a level
  matches or all levels are exhausted (`status: "not_found"` with cleared
  match fields). Matches require `isFound: true` and finite WGS84
  coordinates (`latitude` in `[-90, 90]`, `longitude` in `[-180, 180]`).
  Confidence is normalized to finite values in `[0, 1]` (out-of-range or
  non-finite scores become `undefined`). Level 0 requires normalized
  confidence `>= 0.4` (`MIN_ADDRESS_LEVEL_CONFIDENCE`); area levels (1
  and 2) accept the top valid match regardless of confidence (including
  zero or absent).

## Load behavior, stored readers, and limitations

See [`docs/architecture/qetl-architecture.md`](./qetl-architecture.md)
for full QETL pipeline, lease, cache-tier, and invariant details. Key
guarantees and current limitations for location columns:

- **File order via numbered rows.** `createJoinedParquetViews` builds
  both the bare dataset view (`<datasetId>`) and `ava_rows_<datasetId>`
  (over `read_parquet(<datasetId>, file_row_number = true)`) left-joined
  one-to-one (`SELECT DISTINCT ON (address_key)`) with the private
  `ava_geo_<datasetId>` lookup table. Every row keeps its physical
  `file_row_number` order alongside its filled location columns (used by
  concept views and `first` pickers), while `ava_raw_<datasetId>`
  remains unjoined and exposes stored columns only.
- **Fixed output types.** Joined location columns always carry fixed
  DuckDB types from `ava_geo_<datasetId>` (`DOUBLE` for latitude and
  longitude, `VARCHAR` for location match) and never run through
  `loadColumnReplacements` casts or dictionary conversions. Renaming a
  bound location column changes only its output alias in the joined
  views.
- **App-level filtering and unchanged database-side dictionary
  limitations.** App-level dictionary UI and raw-read hooks filter out
  bound location output columns by exact column ID
  (`getDictionaryTargetColumns` / `getStoredDatasetColumns`) and gate
  `ava_raw_<id>` reads (`useApplyDictionariesData`, `useDatasetProfiles`,
  `usePreviewRows`, `useUnmatchedValues`, `useUnlabeledValueCount`) on
  verified location settings and active `LocationReadScope`. All three
  database-side dictionary RPCs remain unchanged and do not reject bound
  location output column IDs in SQL:
  `rpc_dataset_columns__apply_dictionaries`
  (`supabase/schemas/51.rpc_dataset_columns__apply_dictionaries.sql`) and
  `rpc_dataset_columns__apply_dictionaries_as_linked_dataset`
  (`supabase/schemas/52.rpc_dataset_columns__apply_dictionaries_as_linked_dataset.sql`)
  validate bindings through `dataset_columns__dictionary_bindings__check`,
  whereas `rpc_dataset_columns__reapply_dictionary`
  (`supabase/schemas/50.rpc_dataset_columns__reapply_dictionary.sql`)
  updates existing pinned convert bindings and calls
  `dataset_columns__dictionary_bindings__set_types`. A direct database
  API call bypassing the UI can still write a dictionary binding onto a
  bound location column, though `loadColumnReplacements` ignores bound
  outputs on load and `ava_raw_<id>` omits them.
- **Full distinct-set memory cost.** `DuckDbClient.readDistinctAddresses`
  materializes every distinct non-blank address in JS memory in one
  query, and `GeocodedAddressClient.getAllByDatasetId`,
  `CatalogReads.readFoundLocations`, and `LocationLookup.buildCsvText`
  load a dataset's complete found-location set into JS memory and stage
  it into `ava_geo_<datasetId>`. Because `collectAddressChains` computes
  full totals before applying `limit`, peak browser memory scales with
  the full distinct address and found-location counts.
- **Virtual dataset freshness.** Virtual datasets cannot save location
  settings (`dataset_source_unsupported`) or run `collectAddressChains`,
  but a virtual dataset's SQL can select filled location columns from a
  located base dataset. Its rows are stored with the location settings
  and matches they were read from, and reused only while those are
  verified unchanged, so a change to either runs the SQL again even over
  an uploaded file that never goes stale. An edit made in another session
  is seen once this session's location answers go stale or are
  invalidated. `VirtualDatasetWrapper` also inherits a TTL from
  underlying live sources (`QueryableRelationColumns.getEarliestStaleAt`
  into `maxAgeMs`), so a virtual dataset over Google Sheets or Postgres
  re-materializes when that source's TTL expires. See "Location sources
  of virtual rows" in [QETL architecture](./qetl-architecture.md).
- **Owner-scoped offline limits.** On desktop, the SQLite mirror of
  `datasets__geocoding_bindings` and `datasets__geocoded_addresses` is
  scoped to one local owner marker (refreshed atomically on
  authenticated bootstrap, cleared on owner change, missing owner, or
  sign-out; offline revocation is not learned until the next
  authenticated bootstrap, and desktop save/manual mutations remain
  unsupported). On web, location settings and found locations never
  persist to IndexedDB (`AvandarQueryClientProvider` excludes
  `meta.persist === false`, `DatasetGeocodingBindingClient`, and
  `GeocodedAddressClient`); warm in-memory web fallback serves only the
  active tab's exact authenticated scope on transient transport loss and
  clears on page reload, sign-out, account switch, or revocation,
  degrading located views to unjoined stored columns until online again.
  `workspaces__geocoding_usage` remains online only.
- **Compatible edge and web versions.** Located Postgres datasets rely
  on the edge connector (`getPostgresDatasetRelation`) excluding bound
  location output column IDs and dictionary copies from remote Postgres
  queries, paired with the web CSV reader (`readRelationCsv` /
  `readPostgresCsvHeader`) typing Postgres CSV strictly from the
  returned header rather than browser `dataset_columns`. Deploying an
  older edge function against a located Postgres dataset fails when
  Postgres rejects nonexistent location columns; deploying an older web
  client against a newer edge function fails with a CSV column-count
  mismatch. Compatible edge and web versions must therefore ship
  together (deployment coordination and downstream UI work remain out of
  scope here).

## Single-address search route (`geocode/search`)

`POST /geocode/search` (`supabase/functions/geocode/GeocodeRoutes/GeocodeRoutes.ts`
and `createGeoapifyGeocoder`) serves interactive single-address search and
preview lookups outside batch usage accounting:

- **Hard country filter and worldwide default:** Accepts an optional
  lowercase `countryCode` matching `^[a-z]{2}$`, sent to Geoapify as
  `filter=countrycode:<code>`. When omitted, no country filter is sent
  and search remains worldwide (`bias=countrycode:none` by default, or
  `bias=rect:<west>,<south>,<east>,<north>` when a valid WGS84 `biasBox`
  is supplied).
- **Language allowlist:** Retains the existing optional `lang` allowlist
  (`en`, `es`, `pt`, `fr`, `sw`, `ar`, `zh`).
- **Base URL override:** Reads optional `GEOAPIFY_BASE_URL` (default
  `https://api.geoapify.com`), validated as an HTTP(S) URL without
  credentials, query string, or hash; invalid configuration fails with
  `503`.
- **Winning-candidate raw `resultType`:** Each returned `GeocodeCandidate`
  optionally includes the winning candidate's own validated raw
  `resultType` matching `^[A-Za-z0-9_-]{1,64}$`. Unusable values are
  omitted. `resultType` is never derived from display `precision` and
  never merged from losing duplicate candidates.

## Open live-provider verification gate

All batch provider, worker, and edge tests run offline against injected
fakes. No live Geoapify batch calls have been authorized or executed yet,
so the following remain **unverified** against the live provider:

- live Geoapify batch turnaround timings and poll counts for 100 and
  1,000 normal-priority public addresses;
- live wire semantics for echoed `query.text` correlation, exact
  missing-result and no-match wire representation, provider-side batch
  idempotency, and authoritative acceptance reconciliation by submission
  identity;
- pre-rollout operator visibility into stuck `dispatching` and `ambiguous`
  holds and an operator reconciliation procedure grounded in the live
  provider verification results, both required before production rollout.

Because provider idempotency and authoritative reconciliation by
submission identity are unverified, automatic POST replay remains
disallowed. Until live wire semantics are verified,
`parseGeoapifyBatchReadBody` fails closed (`read_failed`) on unverified
negative or no-match wire shapes (such as empty `results` lists or flat
`not_found` items) and on error-bearing read items or candidates. Receipt
reconciliation (`geocoding_submissions__settle` or
`geocoding_submissions__reconcile`) requires verified proof: either a
verified provider acceptance `batchId` (a bounded opaque printable ASCII
token of 1 to 256 characters with no whitespace, path, query, fragment, or
URI scheme) or a certified refusal verdict proving the provider rejected
the submission. Any submission left in `dispatching` or `ambiguous`
without verified proof stays protected as an active hold: it blocks fresh
batch lookup runs on that dataset (`geocoding_reconciliation_required`)
and continues consuming workspace monthly allowance and global daily
capacity until reconciled.

## Status on the dataset page

A dataset with location settings shows a **Locations** section on its
Metadata tab, between Columns and the data preview. `DatasetMetadataTabPanel`
leaves it out for a virtual dataset.

| Piece | Location | What it does |
| --- | --- | --- |
| `DatasetLocationsSection` | `src/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/` | The entry. Starts over for another person, workspace or dataset. Takes an optional `reviewAction`, shown beside "Change settings". |
| `CurrentDatasetLocations` | same folder | Picks what to draw from the state below. |
| `useDatasetLocationsData` | same folder | Reads the settings, found locations, columns and members, and returns the state. |
| `useStatusWithoutSettings` | same folder | Decides between `hidden`, `loading` and `unavailable` while the settings are not known. |
| `useFindLocationsLauncher` | same folder | Opens Find locations at `"setup"` or `"confirm"` for someone who can edit, and registers the run that starts. |
| `DatasetLocationsSectionBody` | same folder | Draws the `ready` state from props. |
| `IncompleteDatasetLocations` | same folder | Draws the `loading`, `unavailable` and `repair` states. |
| `createDatasetLocationsSummary` | same folder | Counts found-location rows by `LocationLookup.toLocationMatch`, the function that fills `location_match`, and resolves the column names, the country, and who set it up. |
| `useDatasetGeocodingBinding` | `src/hooks/datasets/` | Reads the settings through `CatalogReads.getGeocodingBindingQuery`, the cache entry the query engine reads. |
| `useMissingLocationCount` | `src/hooks/datasets/` | Runs the collecting read with `onlyMissing: true` on this device and keeps only the count. |
| `MissingLocationsPrompt` | `src/components/locations/` | "37 addresses are not located yet" and "Find 37 new locations". |

`useDatasetLocationsData` returns one of these states:

| State | When | What the section shows |
| --- | --- | --- |
| `hidden` | The dataset was never set up, the person may not read it, the settings are still being read, or they could not be read offline and this page showed none before | Nothing |
| `loading` | It was set up, and the columns or found locations are being read. Or the settings are read again after `unavailable`. | A loader |
| `unavailable` | The columns or found locations could not be read, or wait for a connection. Or the settings could not be read online, or offline after this page showed them. | "The locations of this dataset could not be read" and "Try again". Never zero counts. |
| `repair` | Address columns are gone, and the found locations are not known | The missing-column warning and "Change settings" |
| `ready` | Everything is known | Total addresses, counts by match quality (the `location_match` words), address columns, country, "Set up", and the review action |

On top of `ready`:

| Condition | What changes |
| --- | --- |
| Addresses with no answer yet | The prompt. Its button opens the flow at "Check and agree". Left out while the page follows a run it started, until that run's locations are shown. |
| An address column is gone | The warning with the number of missing columns, and no prompt. The column's name cannot be shown: its catalog row is gone and the settings keep only IDs. A list of columns that may be outdated is read again before any column is called gone. |
| Offline | Counts and settings stay. "Change settings" and "Find" stay visible but disabled, with "Finding locations needs an internet connection." |
| Cannot edit, or the desktop app | Counts, settings, the new-address count and the review action. No "Change settings" or "Find". |
| Members could not be read, or this session has not read them yet | "Set up" shows the date without a name. A list read in an earlier session never names anyone. |

- **Access.** Results are shown only while the cache vouches that they were
  read for this dataset, workspace and settings. Losing access hides the
  section at once, with its review action. Nothing read before the loss is
  shown again: a new session reads everything itself.
- **Freshness.** The section and the query engine share cache entries, so
  `invalidateLocatedDatasetQueries` refreshes both when a run ends. The
  new-address count is keyed under `DatasetQueryClient`, so
  `invalidateDatasetRowQueries` recounts it after the dataset's rows are
  refreshed. Reading an unchanged answer again, such as when another view opens
  or once the columns expire, leaves the section and the review action in
  place. Invalidating the settings, a reconnect or a failed read withdraws them
  until the answer is verified again. So does any new read of the columns while
  an address column is gone. So does an edit in the columns table, until the
  columns are read again. When other settings come back, the found locations
  are read again once for them.
- **Identical answers.** Reading the same found locations again under the same
  settings updates the fetch time without ending a publication that is already
  reading them. Changed answers and explicit invalidations still end it.
- **Counts.** They come from stored rows, one per distinct address, so an
  address that a refresh removed still counts until it is cleaned up. When a
  read changes the found locations, the new-address count is made again once.
  When it fails, the section says "The addresses could not be counted" in place
  of the prompt and offers "Try again".
