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

The database, the shared modules, the models, and the clients exist. No
screen calls the save RPC yet, and nothing fills the three location
columns when a dataset loads. Until the load step fills them, a dataset
with location settings has three `dataset_columns` rows that its stored
file does not have. These readers treat every catalog column as a column
of the stored data, so they must skip the three location columns before
the save is reachable from a screen:

- the dataset load step that projects a stored file's columns into DuckDB;
- the server route that reads rows of a Postgres table dataset;
- the dictionary apply RPCs, which convert a column's stored values.

`rpc_datasets__save_geocoding_binding` is granted to `authenticated` now,
before those readers skip the three location columns. Direct Data API
calls during this temporary window are reachable only by signed-in
editors acting on datasets they can already see and edit, and a dataset
admin can remove any created settings, location columns, and found
locations by deleting one of the three location columns (triggering the
cascade and cleanup trigger).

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

## Lookup chains

`createGeocodeChainFromParts` turns one distinct address into up to three
texts to look up. Level N leaves out the first N address columns and ends
with the country's name. A level with no address part is dropped, and
when two levels have the same text only the higher level is kept. The
shared constants in `shared/utils/geocoding/geocoding.constants.ts` set
the limits the server applies.
`MIN_ADDRESS_LEVEL_CONFIDENCE` (0.4) is the lowest confidence a
full-address (level 0) match needs, and `MAX_CHAINS_PER_JOB` (10,000) is
the most addresses one run sends.
