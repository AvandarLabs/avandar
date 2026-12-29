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
resolution helpers (`getGeocodePrecisionFromResultTypeAndLevel` and `makeGeocodeOutcomeFromChainAndResults`),
registered `geocode_dataset` job handler, additive `geocode/search` edge
route extensions, models, and clients all exist.

No screen calls the settings save RPC or the batch lookup start RPC yet,
and nothing fills the three location columns when a dataset loads. Until
the load step fills them, a dataset with location settings has three
`dataset_columns` rows that its stored file does not have. These readers
treat every catalog column as a column of the stored data, so they must
skip the three location columns before the save is reachable from a
screen:

- the dataset load step that projects a stored file's columns into DuckDB;
- the server route that reads rows of a Postgres table dataset;
- the dictionary apply RPCs, which convert a column's stored values.

`rpc_datasets__save_geocoding_binding` and
`rpc_background_jobs__start_geocode_dataset` are granted to
`authenticated` now, before those readers skip the three location columns.
Direct Data API calls during this temporary window are reachable only by
signed-in editors acting on datasets they can already see and edit, and a
dataset admin can remove any created settings, location columns, and found
locations by deleting one of the three location columns (triggering the
cascade and cleanup trigger).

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
not block deleting an address input column from `dataset_columns`;
readers that collect addresses or join found locations when a dataset
loads must treat missing `address_column_ids` as a broken binding and
report the condition without failing the dataset load. `country_code` is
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
keys must be unique across the array, and `levels` must hold 1 to 3
entries with distinct non-blank `text` and strictly increasing integer
`level` values in `0..2`. Keys and texts are stored verbatim without
trimming, recasing, or truncation.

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

`GeocodedAddressClient` is not built by that factory. It evaluates
`isDesktop()` per read without waiting, so a read made before the
platform marker appears uses REST.

## Monthly allowance

`util__geocoding_monthly_allowance(p_workspace_id)` gives 500 lookups a
month on the free plan, 5000 on basic, and 25000 on premium. A missing
subscription, or one that is neither active nor trialing, gets the free
allowance. The numbers are duplicated in `maxGeocodingLookupsPerMonth` in
`shared/config/FeaturePlansConfig.ts`; pgTAP and vitest pin both.
`workspaces__geocoding_usage__used_this_month` sums the current UTC
month's rows.

## Address keys

The browser query engine builds the DuckDB SQL for an address key, so the read
that collects distinct addresses and the load step that joins found
locations back to rows agree. For each address column, most specific
first: cast to text, turn every run of ASCII whitespace into one space,
trim both ends. Drop blank parts, join the rest with `", "` (the address
text), and lowercase it (the key). A row whose address columns are all
blank has no key. Build the SQL over the stored column names, before any
rename, so editing a column never changes a key.

## Lookup chains and shared matching rules

`createGeocodeChainFromParts` turns one distinct address into up to three
texts to look up. Level N leaves out the first N address columns and ends
with the country's name. A level with no address part is dropped, and
when two levels have the same text only the higher level is kept. The
shared constants in `shared/utils/geocoding/geocoding.constants.ts` set
the limits the server applies.
`MIN_ADDRESS_LEVEL_CONFIDENCE` (0.4) is the lowest confidence a
full-address (level 0) match needs, and `MAX_CHAINS_PER_JOB` (10,000) is
the most addresses one run sends.

Batch workers and future previews share two pure resolution helpers in
`shared/utils/geocoding/`:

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
