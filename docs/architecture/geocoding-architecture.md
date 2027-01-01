# Finding locations from addresses

A dataset with address columns can get latitude and longitude columns, so
its rows can go on a map. This doc covers the data model, the
query engine helpers, and the monthly allowance.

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

The database tables and RPCs, shared modules, models, clients, QETL load-time
location filling, stored-column readers, and browser address-chain collection
are implemented:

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

Out of scope and not yet wired: no UI screen calls
`rpc_datasets__save_geocoding_binding` yet, no server geocoding job runner or
external lookup provider integration exists yet, and deployment orchestration
and downstream UI work (settings screens, lookup progress, manual placement
review, and map layers) live outside this layer.

`rpc_datasets__save_geocoding_binding` is granted to `authenticated`. Direct
Data API calls are reachable only by signed-in editors acting on datasets they
can already see and edit, and a dataset admin can remove any created settings,
location columns, and found locations by deleting one of the three location
columns (triggering the cascade and cleanup trigger). See "App-level filtering
and database-side dictionary limitations" below for the remaining SQL-level
dictionary caveat.

## Tables

| Table | One row per | Written by | Read by |
| --- | --- | --- | --- |
| `datasets__geocoding_bindings` | dataset | `rpc_datasets__save_geocoding_binding` | dataset viewers (RLS through `util__auth_user_may_select_dataset`) |
| `datasets__geocoded_addresses` | distinct address key of a dataset | the server (service role) and the two manual location RPCs | dataset viewers (RLS through `util__auth_user_may_select_dataset`) |
| `workspaces__geocoding_usage` | workspace and UTC day | the server (service role) | workspace members |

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

## RPCs

| RPC | Who | What |
| --- | --- | --- |
| `rpc_datasets__save_geocoding_binding(p_dataset_id, p_address_column_ids, p_country_code, p_language)` | dataset editors | Creates or updates the settings and returns them. The first save adds the three columns. A save that changes the address columns (order included) or the country deletes the found locations; changing only the language keeps them. |
| `rpc_datasets__set_manual_location(p_dataset_id, p_address_key, p_address_text, p_latitude, p_longitude, p_matched_label)` | dataset editors | Places one address by hand, replacing any lookup result for its key. Rejects blank or whitespace-only keys or addresses and `address_key` values over 2,000 UTF-8 bytes (`location_invalid`), trims leading and trailing whitespace from `p_matched_label`, and stores whitespace-only labels as `null`. |
| `rpc_datasets__clear_manual_location(p_dataset_id, p_address_key)` | dataset editors | Deletes a hand-placed location. A lookup result is never deleted. |
| `rpc_workspaces__get_geocoding_allowance(p_workspace_id)` | workspace members | Returns `monthly_allowance`, `used_this_month`, and `remaining` (never below zero). |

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
| `no_binding` | P0002 | A manual location on a dataset without settings. |
| `location_invalid` | 22023 | A blank or whitespace-only key or address, an `address_key` exceeding 2,000 UTF-8 bytes, or coordinates out of range. |
| `workspace_member_required` | 42501 | The allowance of a workspace the caller is not a member of. |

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
`MAX_CHAIN_LEVELS` (3), `MIN_ADDRESS_LEVEL_CONFIDENCE` (0.4) as the
lowest confidence a full-address (level 0) match needs, and
`MAX_CHAINS_PER_JOB` (10,000) as the most addresses one run sends.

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
- **Virtual dataset TTL.** Virtual datasets cannot save location
  settings (`dataset_source_unsupported`) or run `collectAddressChains`,
  but a virtual dataset's SQL can select filled location columns from a
  located base dataset. `VirtualDatasetWrapper` inherits TTL only from
  underlying live sources (`QueryableRelationColumns.getEarliestStaleAt`
  into `maxAgeMs`), so a virtual dataset over a live located source
  (Google Sheets, Postgres) re-materializes when that source's TTL
  expires. A virtual dataset over a non-live located source (such as an
  uploaded file with `staleAt: undefined`) does not automatically
  invalidate its cached Parquet materialization when underlying found
  locations or location settings change until its cache entry is evicted
  or its defining SQL changes.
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

## Maps: points that share a location

Many rows of a located dataset can land on one spot: every row whose address
only matched a district or a street gets that place's center. A point layer
fans such points out so each one can be seen and clicked.

- **The choice.** `MapLayer.spreadsStackedPoints`, added in map config
  version 10. Unset means the default: on when the layer's dataset has
  location settings (a `datasets__geocoding_bindings` row), off otherwise.
  An explicit `true` or `false`, set from the layer inspector's Style
  section ("Spread points that share a location"), always wins.
  `MapLayer.getSpreadsStackedPoints` resolves it, and
  `MapLayer.canSpreadStackedPoints` says which layers can use it: point
  bindings drawn as circles, proportional symbols, or clusters, and never
  aggregate-only layers.
- **Only verified settings count.** The default is on only while an
  authorized read of the dataset's settings in the map's workspace is
  verified. Settings that are missing, loading, failed, revoked, or read
  under an earlier sign-in infer nothing. Both
  `useLocatedDatasets` and, outside React,
  `getLocatedDatasetsFromLayers` read through `CatalogReads`, the guarded
  cache the query engine shares, where a dataset with no settings is `null`.
  Publishing stops with an error when a dataset's settings cannot be read,
  because `getLocatedDatasetsFromLayers` rejects.
- **Where the default is applied.** `withLocatedDatasetDefaults`
  (`src/views/GisApp/layers/locatedDatasets/`) builds a render-only copy of
  the config. The GIS editor and the live viewer get it through
  `useRenderedMapConfigs`, and publishing through `MapQueryInputsLoader`.
  The saved map never holds the resolved default.
- **Legends.** A legend derived from the drawn copy belongs to the saved
  layer. `useMapLayerRendering` fingerprints each one for that layer with
  `PersistedLayerLegends.getLegendUpdatesForMapConfig`, so the editor saves
  the legend and nothing else from the copy.
- **Publishing and public viewers.** A published snapshot is compiled from
  that copy, so its layers carry the resolved choice. Public viewers draw
  from the snapshot and never read location settings. Both default and
  limited publishes check that the location sources they read are still
  current before any upload, and stop if they are not.
- **What moves.** Only drawn positions. `spreadStackedPoints` places the
  points that share one exact longitude and latitude, whatever their
  altitude, on an Archimedean spiral around it, one slot per row in row
  order, laid out in pixels at zoom 14 so the fan reads at city zoom. Points
  without a finite longitude and latitude are left alone. It runs inside
  `makeLayerSpecFromMapLayer`, after the sensitivity policy: a jittered
  layer fans out around its displaced point, and aggregate-only layers and
  DuckDB-aggregated cells are never spread.
- **Clustered layers.** They cluster true positions, so every count is
  honest. Points at one position share a cluster up to `CLUSTER_MAX_ZOOM`
  (14). Past it, the lone-point layer (`-unclustered`, `maxzoom` 15) gives
  way to a fanned-out copy drawn from its own source (`-spread`,
  `minzoom` 15).
- **What never moves.** Stored coordinates, feature properties (popups and
  the feature inspector read them), bounds, the features a published
  snapshot carries, and exported feature tables, which are read from SQL.
- **`location_match`.** The same render-only copy adds the dataset's
  `location_match` column to a located point layer's query and to a popup
  that lists its fields, so a reader can tell a district's center from an
  address. A popup its author left without fields stays empty, and a layer
  that groups its rows does not get the column.
  The editor's feature drawer and cluster table read the same copy, so an
  author sees the fields a published popup will show.
  The feature list and its CSV download also read that copy, so they include
  `location_match` unless the popup is explicitly empty.
- **Clicks.** Each fanned-out point is hit-testable and opens its own
  popup. Without fan-out, clicking points that share a spot still opens only
  the top one.
