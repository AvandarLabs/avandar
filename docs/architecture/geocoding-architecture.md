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
desktop app mirrors both to SQLite; usage stays online only.

### Location settings

`address_column_ids` lists one to six address columns, most specific
first. The order is part of the address key. `country_code` is ISO 3166-1
alpha-2 and `language` is ISO 639-1, both lowercase. `consented_by` and
`consented_at` record who first agreed to send the dataset's addresses to
the lookup service. `consented_by` has no foreign key: it is a record of
who agreed, and must not block deleting that user.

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
trigger on `datasets__geocoding_bindings` then deletes the other two
columns scoped to `old.dataset_id`. The dataset's found locations stay.

`location_match` holds `placed by hand` for a manual row, `not found` for
a `not_found` row, and otherwise the precision. A row with no found
location shows an empty cell.

### Found locations

One row per distinct `address_key` of a dataset. `status` is `found` or
`not_found`. A found row has coordinates in range. A `not_found` row has
no coordinates, precision, matched level, or confidence. A `manual` row is
always found and has no precision, matched level, or confidence.
`matched_level` is 0 to 2 and `confidence` is 0 to 1.

## RPCs

| RPC | Who | What |
| --- | --- | --- |
| `rpc_datasets__save_geocoding_binding(p_dataset_id, p_address_column_ids, p_country_code, p_language)` | dataset editors | Creates or updates the settings and returns them. The first save adds the three columns. A save that changes the address columns (order included) or the country deletes the found locations; changing only the language keeps them. |
| `rpc_datasets__set_manual_location(p_dataset_id, p_address_key, p_address_text, p_latitude, p_longitude, p_matched_label)` | dataset editors | Places one address by hand, replacing any lookup result for its key. A blank label is stored as null. |
| `rpc_datasets__clear_manual_location(p_dataset_id, p_address_key)` | dataset editors | Deletes a hand-placed location. A lookup result is never deleted. |
| `rpc_workspaces__get_geocoding_allowance(p_workspace_id)` | workspace members | Returns `monthly_allowance`, `used_this_month`, and `remaining` (never below zero). |

`datasets__geocoding_bindings__authorize_editor(p_dataset_id)` is the
shared edit check: it requires both dataset visibility
(`util__auth_user_may_select_dataset`) and dataset editor access
(`util__auth_user_can_access_resource('dataset', p_dataset_id, 'editor')`),
checked both before and after locking the `public.datasets` row
(`FOR NO KEY UPDATE`), and returns the workspace id. Any refusal raises a
uniform `42501` error with hint `dataset_editor_required` so hidden
datasets are indistinguishable from missing ones. It is not callable by
any API role.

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
| `no_binding` | P0002 | A manual location on a dataset without settings. |
| `location_invalid` | 22023 | A blank key or address, or coordinates out of range. |
| `workspace_member_required` | 42501 | The allowance of a workspace the caller is not a member of. |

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
