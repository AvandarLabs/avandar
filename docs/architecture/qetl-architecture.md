# QETL architecture

This is the reference for Avandar's in-browser query engine (QETL): what each
part does, which rules must hold, and how to extend it. It is written for
engineers and agents changing code under `src/clients/qetl/`,
`src/clients/DuckDbClient/`, `src/lib/sql/`, `shared/models/relations/`, or a
connector. When the code and this file disagree, fix one of them in the same
change. Facts are as of 2026-12-29; section 13 lists the gaps known on that
date.

## 1. What QETL is

QETL ("Query, Extract, Transform, Load") answers SQL inside the browser without
an upfront ETL step. When a query first names a relation, the engine fetches
that relation's rows from its source, converts them to Parquet, keeps a copy in
IndexedDB, and loads it into an in-browser DuckDB-WASM database where the
query runs. It is named after Baldacci et al.'s on-demand ETL paradigm, which
fetches facts from non-owned providers only when an OLAP query needs them and
reuses what was already loaded ([Baldacci et al., 2017](https://doi.org/10.1016/j.datak.2017.09.002)).

What QETL does today: for each relation a SQL statement names,
it makes sure that relation is a DuckDB table or view holding at least the
columns the statement needs (including joined found-location columns when a
workspace dataset has valid location settings and covered physical address
inputs), then runs the statement unchanged. It does not decompose queries, push
work down to sources, or plan by OLAP shape.

Every caller reaches it through one of two entry points:

- `runStructuredQueryWithMetadata`
  ([source](../../src/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata.ts)),
  used by the Data Explorer, chat-generated SQL, dashboard blocks, and GIS
  layers. It picks the session from an `auth` discriminant.
- `WorkspaceQuerySession` called directly (`runQuery` for dataset previews and
  summaries, case-type sync, GIS, dictionary raw reads, and dashboard snapshot
  publishing; `collectAddressChains` for authorized distinct-address collection
  and full totals over a dataset's registered Parquet file).

Two chat helpers (`useDiscoveryResolver`, `tryExecuteOfflineSql`) call
`DuckDbClient.runRawQuery` directly and so bypass QETL's authorization and
loading entirely; they only see tables already resident in the tab.

## 2. Vocabulary

| Term | Meaning in code |
| --- | --- |
| relation | Anything SQL can name that QETL can make resident: a dataset or an ontology concept |
| `RelationRef` | `{ kind, id }` naming a relation; `kind` is `dataset` or `concept` ([RelationRef.types.ts](../../shared/models/relations/RelationRef/RelationRef.types.ts)) |
| table name | A dataset's DuckDB name is its bare UUID; a concept's is `concept_<uuid>` (`RelationRef.toTableName` and `fromTableName`) |
| source type | `datasets.source_type`: `csv_file`, `xlsx_file`, `pdf_file`, `open_data`, `virtual`, `google_sheets`, `postgres_table`. Not part of `RelationRef` |
| session | `WorkspaceQuerySession` or `PublicQuerySession`; builds one mediator per principal with a policy object |
| mediator | The module built by `QueryMediatorFactory`; exposes `runQuery` (`queryRunner.ts`) and `collectAddressChains` (`datasetLocations/collectAddressChains/collectAddressChains.ts`) |
| principal key | `w:<workspaceId>:<userId>` or `p:<bucket>:<dashboardId>:<percent-encoded revision>`; scopes the storage tier |
| wrapper | A `SourceWrapper`: adapts one kind of source to "give me this relation as Parquet" ([SourceWrapper.types.ts](../../shared/models/relations/SourceWrapper/SourceWrapper.types.ts)) |
| capability | A `RelationCapabilities` record a wrapper declares (pushdown, freshness signal, row ceilings, quota). Declarative only today |
| registry | `RelationRegistry`: one wrapper per relation kind, built per fetch |
| acquire | `SourceWrapper.acquire`: fetch a relation's rows from its source |
| queryable tier | The DuckDB catalog itself: a dataset is cached if its table or view exists |
| sidecar | The module-level state in `QueryableRelationColumns.ts` recording each DuckDB relation's loaded columns, `staleAt`, `projectionKey` (including composed `LocationProjectionKey` values), optional `locationTicket`, and forced-reload markers (`reloadRequiredDatasetIds`) |
| storage tier | IndexedDB behind `RelationCachePort`: `DexieRelationCache` (workspace) or `LocalPublicDatasetRelationCache` (public) |
| `growFrom` | On a storage miss, the narrower live entry for the same relation, whose columns are added to the next acquisition |
| lease | `DatasetDuckDbLease`: an unforgeable token proving the holder runs inside a coordinated operation for a set of names. No expiry |
| lease name | A dataset id or a concept spine table name that an operation must hold a lock for (never `ava_geo_<id>`) |
| owner | The published snapshot (`bucket`, `dashboardId`, `snapshotRevision`) recorded as owning a bare DuckDB table |
| invalid table | A table a mutation, drop, failed load, or scope revocation has touched; nobody may read it until a complete reload |
| poisoning | Marking a table invalid before a mutating statement runs |
| spine | `concept_<id>__individuals`: a one-column `VARCHAR` table of a concept's `external_id` values |
| `ava_rows_<id>` | A second view over a dataset's Parquet file that adds `file_row_number`; for a located dataset with covered inputs, left-joined one-to-one with `ava_geo_<id>` so physical file order carries the three filled location columns |
| `ava_raw_<id>` | A third view over a dataset's Parquet file with its renames and casts over stored columns only, and neither dictionary conversions nor joined location columns: the values as stored, which profiling and the apply flow read |
| `ava_geo_<id>` | Private DuckDB base table (`getLocationLookupTableName`) with fixed schema `(address_key VARCHAR, latitude DOUBLE, longitude DOUBLE, location_match VARCHAR)` holding a dataset's deduplicated found locations during load. Deliberately unknown to `RelationRef.fromTableName` and `DuckDbSqlAnalyzer` so user and public SQL can never inspect, read, or mutate it |
| `LocationReadScope` / `LocationReadScopeTicket` | Process-wide session, workspace, and dataset epoch tracker (`LocationReadScope.ts`) that issues immutable per-dataset tickets `(userId, workspaceId, datasetId, sessionGeneration, datasetEpoch, platform)` and synchronously revokes caches, mediators, and DuckDB views on auth or access changes |
| `LocationProjectionKey` | Composed projection key (`ava-location-projection:...`) combining the base replacement key, scope tuple, binding revision, PII-free found-location stamp (the digest of `LocationLookup.buildStamp`), and load state (`joined`, `unjoined`, `missing-inputs`, `unread-settings`, `broken`, `unread-rows`). Confirmed `unbound` datasets keep their plain base key unchanged |
| trusted internal SQL | SQL the DuckDB client or QETL builds itself (loaders, CSV sniffing, projection, concept views, `ava_geo_` lookup statements), marked with the `TRUSTED_INTERNAL_SQL` symbol so `runRawQuery` accepts it when the analyzer's only objection is a source it cannot inspect (`uninspectable-source`); ignored in public read mode |
| `SANITIZE_RAW_QUERY_ERRORS` | Internal symbol on `RawQueryOptions` (`duckDbClientOperations.ts`) that redacts DuckDB logs and replaces caught execution errors with a fixed generic message during sensitive operations (CSV lookup import, stored-header checks when requested, distinct-address reads) |
| `PRESERVE_LOCATION_LOOKUP_FOR_RELOAD` | Internal symbol on `dropTableViewAndFile` keeping a tracked `ava_geo_<id>` table across the opening drop of a joined Parquet reload so `replaceLocationLookup` replaces it on the active load connection |

### 2.1 Client, wrapper, and adapter: three words, two separate layers

Every connector-backed source type (see
[`connector-nomenclature.md`](../nomenclature/connector-nomenclature.md) for which source
types count as connector-backed and which do not) is built from two
independent pieces, and they must not be confused:

- **A protocol client**: a plain, QETL-ignorant module that only knows how to
  talk to one external service - HTTP calls, auth, pagination, its own error
  shapes. `CkanClient`, a future `SocrataClient`, and the Postgres driver
  inside `supabase/functions/external-datasets/connectors/postgres/` are this
  layer. None of it knows what a `RelationRef`, a `RelationCapabilities`
  record, Parquet, or DuckDB is, and all of it is reusable outside QETL
  entirely - a client could be unit-tested or called from a script with no
  QETL import anywhere.
- **A wrapper**: the `SourceWrapper` implementation that adapts a client's
  native response into what QETL needs - `describe`, `acquire`, and
  optionally `pushDown`/`readFreshness` - governed by the `RelationCapabilities`
  record it declares. `PostgresTableWrapper` and `GoogleSheetsWrapper` are
  each one connector's wrapper; `DatasetParquetWrapper` is a composite one,
  internally dispatching to `CkanClient` today for `open_data` datasets and
  to `SocrataClient` once that connector exists, alongside its unrelated
  `csv_file`/`xlsx_file`/`pdf_file` branches (section 2's vocabulary table,
  "source type").

**"Wrapper" is the name to use, in code and in prose - not "adapter," even
though both describe the same role.** The type is `SourceWrapper`, every
implementation is named `*Wrapper` (`PostgresTableWrapper`, never
`PostgresTableAdapter`), and section 9's design pattern table already uses
"Adapter" to name the *Gang-of-Four pattern* a wrapper happens to implement,
not as a second name for the thing itself. One name per concept keeps
"adapter" from becoming a synonym nothing in the codebase answers to.

## 3. Architecture: one query from caller to DuckDB

```mermaid
%%{init: {'flowchart': {'rankSpacing': 30}}}%%
flowchart TD
  A["Callers: Data Explorer<br/>and chat SQL, dashboard<br/>blocks, GIS layers,<br/>dataset summaries,<br/>case-type sync, publishing"]
  B["runStructuredQueryWithMetadata,#nbsp;or<br/>WorkspaceQuerySession.runQuery#nbsp;directly"]
  C["WorkspaceQuerySession<br/>membership check,<br/>workspace allowlist,<br/>DexieRelationCache,<br/>principal w:workspace:user"]
  D["PublicQuerySession<br/>snapshot allowlist,<br/>ownership check,<br/>LocalPublicDatasetRelationCache,<br/>principal p:..."]
  E["Mediator: queryRunner.ts<br/>same pipeline<br/>for both sessions"]
  F["DuckDbSqlAnalyzer<br/>names the relations;<br/>the session's policy<br/>authorizes them"]
  G["Queryable tier: DuckDB<br/>catalog plus sidecar"]
  H["Storage tier:<br/>RelationCachePort<br/>for this principal"]
  I["RelationRegistry and<br/>SourceWrapper.acquire"]
  J["DuckDbClient.loadParquet,<br/>then runRawQuery on the<br/>caller's SQL,<br/>under one lease"]
  A --> B
  B --> C
  B --> D
  C --> E
  D --> E
  E --> F
  F --> G
  G -->|"miss"| H
  H -->|"miss"| I
  G -->|"hit"| J
  H -->|"hit: load stored bytes"| J
  I -->|"acquired bytes,<br/>raw stored at once,<br/>virtual after step 14"| J
```

_Apart from the workspace session's per-call membership check, sessions differ
only in the policy object they hand the mediator; everything from the analyzer
down is shared code._

Related diagrams in this file: the probe order (section 6), table ownership
states (section 7), and connector touch points (section 10).

## 4. The fourteen steps of the per-query pipeline

All steps are called from
[`queryRunner.ts`](../../src/clients/qetl/QueryMediator/queryRunner.ts) and
[`queryRunnerRelationLoading.ts`](../../src/clients/qetl/QueryMediator/queryRunnerRelationLoading.ts);
the links point at the file that implements a step when it lives elsewhere.
Steps 1 to 3 run before any lock; steps 4 to 14 run inside one coordinated
operation, with workspace `catalog` steps wrapped in `runWithLeasedScopeGuard`
([queryScopeGuards.ts](../../src/clients/qetl/QueryMediator/queryScopeGuards.ts)).

1. **`getQueryDependencies`** (session policy). Workspace:
   `assertWorkspaceRelations` refuses any dataset outside the workspace; the
   runner immediately verifies `workspaceAuthorization` (`userId`,
   `workspaceId`, `sessionGeneration`, `workspaceEpoch`) and captures an
   immutable `LocationReadScopeTicket` per direct dataset dependency. Public:
   intersects the SQL's references with the snapshot's dataset list.
2. **`planConceptRelations`** (workspace session only). Reads attributes,
   mappings, dataset columns, and individuals for each `concept_<uuid>` the SQL
   names (only the named records when the caller passes
   `conceptSpineRestrictions`); returns `[]` with no read when there is none
   ([getConceptRelationPlansFromSql.ts](../../src/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql.ts)).
   A session without this hook refuses a non-empty `conceptSpineRestrictions`
   (`queryRunner.ts`). Direct dependency tickets and workspace authorization
   are re-checked once concept planning returns.
3. **`_getExpandedQueryDependencies`**. Adds each concept's contributing
   datasets, sorted and de-duplicated (`expandRelationRefs`). Expanded-only
   datasets are verified through `assertQueryDependencies`
   (`assertWorkspaceRelations`) before their `LocationReadScopeTicket`s are
   captured.
4. **`runCoordinatedDatasetDuckDbOperation`**. Re-checks every dependency
   ticket, then takes the lease on `getDuckDbLeaseDatasetIds` (workspace: every
   workspace dataset; public: every snapshot dataset) plus each planned spine
   name. A caller that already holds a lease only proves coverage
   ([DatasetDuckDbCoordinator.ts](../../src/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator.ts)).
5. **`prepareDuckDbDatasets`** (session policy). Asserts current query scope,
   then drops any table a snapshot owns or that is invalid (workspace) or
   asserts every table is owned by this snapshot (public).
6. **`_readQueryCatalog`** (`queryRunnerRelationLoading.ts`). Runs ahead of
   needed-header mapping so column metadata and location state are read once
   per query. In a `catalog` session naming at least one dataset, reads
   `dataset_columns` (`CatalogReads.readDatasetColumns`) and virtual
   definitions (`getVirtualRelationDefinitions`) in parallel, resolves
   authorized per-dataset location settings, validated column IDs, join specs,
   and stamps (`loadDatasetLocations`), and computes stored-column renames,
   casts, dictionary conversions, and base projection keys
   (`loadColumnReplacements`, reusing those columns and excluding bound
   location outputs by exact column ID via `getStoredDatasetColumns`). A failed
   columns read is logged and leaves those datasets with no replacements and no
   base key (`UNREAD_PROJECTION_KEY` when loaded); ordinary location-catalog
   failures degrade per dataset (`unread-settings`, `broken`, `unread-rows`),
   whereas scope revocations, membership/relation denials, and fatal server
   auth codes (`42501`, `PGRST301`, `PGRST302`, `PGRST303`) abort the batch. A
   confirmed `unbound` dataset skips `readFoundLocations` entirely. A `stored`
   session, or a query naming no dataset, returns `EMPTY_QUERY_CATALOG` and
   reads nothing.
7. **`_getNeededParquetColumnsForQuery`** (`queryRunnerRelationLoading.ts`).
   Infers needed columns (`getNeededColumnsFromQuery`), merges caller overrides
   (`neededColumnsByDatasetId`), and for `catalog` sessions maps view names to
   physical Parquet headers (`getParquetColumnNamesFromNeeded`) using step 6's
   columns and location metadata: requested bound location output columns
   expand to their ordered stored `addressColumnOriginalNames` without
   reinterpreting stored names as aliases; a finite set covering every physical
   stored column (excluding bound location outputs and keep-original dictionary
   copies) collapses to `"all"`; `unread-settings` or a `broken` binding with a
   requested output forces `"all"`.
8. **`probeRelationCache`**. Builds per-dataset probe keys with
   `LocationProjectionKey.fromCatalogForProbe` (leaving confirmed `unbound`
   datasets on their plain base key and composing `ava-location-projection:...`
   keys for all other location states), then returns datasets DuckDB cannot
   serve: absent, marked invalid, marked `isReloadRequired` (unless owned by an
   active valid public snapshot), stale, carrying an obsolete `locationTicket`,
   built with another projection key than step 6 read (or omitting a key
   against a location-scoped view), or holding a sidecar column set that does
   not cover step 7's need
   ([getRelationSources.ts](../../src/clients/qetl/QueryMediator/getRelationSources.ts)).
   In a `catalog` session, a usable virtual view is also compared with the
   location sources recorded for its rows (see "Location sources of virtual
   rows" below). Other datasets skip that check.
9. **`probeStorageRelationCache`**. Probes the session's port under step 6's
   virtual definitions for the rest, checks a virtual hit's saved location
   sources before reading its payload, and returns `growFrom` for misses. An
   obsolete virtual entry is neither served nor grown
   ([storageRelationCacheOps.ts](../../src/clients/qetl/QueryMediator/relationLoading/storageRelationCacheOps.ts)).
10. **`getRelationSources`**. Reads `datasets` rows and per-type source rows
    for uncached ids. Skipped when nothing is uncached.
11. **`fetchRelationBytes`** (`RelationLoading.ts`). Builds a registry
    (`createRegistryForFetch.ts`), then for each source in order calls
    `acquire` with the needed set plus `growFrom`, and, when that set is a
    finite column list, projects the result with `projectParquetBlob`. A raw
    relation is stored before the next source is read, while the query's scope
    is still current (see "Attempts" below). Sequential on purpose. For
    `"source-schema"` CSV sources (Postgres tables), `readRelationCsv` parses
    and validates the returned CSV header via `readPostgresCsvHeader` and loads
    every returned column as `VARCHAR` in header order without reading browser
    `dataset_columns`.
12. **`loadRelationBytes`**
    ([loadRelationBytes.ts](../../src/clients/qetl/QueryMediator/relationLoading/loadRelationBytes.ts)).
    Checks active scope, then loads every relation with `Promise.allSettled`.
    It stores nothing: new virtual rows wait on the query's `QueryAttempt`.
    For each relation, it computes `getCoveredLocationJoin`
    (`relationLocationProjection.ts`), attaching `locationJoin` only when
    `relation.columns` covers every ordered `addressColumnOriginalNames`,
    filters step 6's replacements to the loaded columns, and installs
    `ParquetLoadContext` (`checkStoredHeaders: true` plus
    `requiredLocationInputColumns` for joined loads, or `checkStoredHeaders:
    true` for `unread-settings` and `broken` states) around
    `DuckDbClient.loadParquet`. Inside DuckDB, `loadParquetIntoDuckDb`
    validates physical headers with `readStoredHeaders` when requested, narrows
    replacements to actual physical headers (`narrowColumnReplacementsToHeaders`),
    imports found locations data-only into `ava_geo_<id>` and builds joined
    bare and `ava_rows_<id>` views alongside an untouched `ava_raw_<id>` view
    (or falls back to unjoined views with `locationLoadStatus:
    "missing-inputs"` and drops any tracked `ava_geo_<id>` if a required stored
    input is physically absent). After re-checking scope, `recordLoadedRelation`
    updates `LocationReadScope` joined tracking and records the sidecar with
    the composed `LocationProjectionKey` and optional `locationTicket` (leaving
    confirmed `unbound` datasets with their plain base key and no ticket). If
    scope becomes obsolete or any sibling load fails with uncommitted views,
    `retireObsoleteDatasetsUnderLease` marks them reload-required/invalid and
    drops obsolete or uncommitted views under the held lease before throwing.
    It reads no catalog itself.
13. **`loadConceptRelations`**. Runs under `runWithLeasedScopeGuard`; builds
    each concept's spine, then its view.
14. **`DuckDbClient.runRawQuery`**. Runs under `runWithLeasedScopeGuard` with
    `createScopeLinkedQuerySignal` (aborting immediately on scope revocation or
    caller cancellation), re-analyzes the caller's SQL (blocking any user or
    public reference to `ava_geo_`), proves the lease covers it, asserts
    workspace validity or snapshot ownership, poisons mutated tables, and
    executes; `returnType: "parquet"` exports through a temporary view and
    `COPY`.

A virtual dataset is acquired at step 11 by running its defining SQL through the
same `runQuery` with the outer lease (`runParquetQuery` in
`createRegistryForFetch.ts`). The nested query repeats steps 1 to 14 without
taking locks, and without the outer statement's `conceptSpineRestrictions`,
because its parquet bytes are cached without them. A virtual dataset reading a
located base dataset queries the base dataset's joined view and materializes
its location columns into the virtual Parquet bytes.

**Attempts.** Each run of a query, nested or not, works in a `QueryAttempt`
([QueryAttempt.ts](../../src/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt.ts)):
the virtual rows it produced, the virtual views it loaded, the columns it reads
from views loaded before it, the location state it found per dataset, and the
tickets and snapshot proofs of its nested reads. The scope guards of steps 8 to
14 check those nested reads too, whether or not the caller passed
`requireCompleteLocationSources`. Two reads of one dataset that found different
settings or matches make the attempt obsolete.

- Raw bytes hold no locations and do not depend on the attempt, so they are not
  part of it. Each raw relation is stored as soon as its bytes arrive, by
  itself, and stays stored when the query then fails, is aborted, or is retried.
  The write checks the query's scope before, inside, and at the end of its
  transaction, so nothing is stored after an access removal, a sign-out, an
  account change, or a retired ticket.
- A nested query that loads a dataset again also covers the columns the queries
  around it read from its view (`QueryAttempt.getColumnsToKeep`).
- A nested query that succeeds hands its attempt to the query it ran for. It
  stores nothing and reports nothing itself.
- The outermost query commits after its final SQL
  ([settleQueryAttempt.ts](../../src/clients/qetl/QueryMediator/QueryAttempt/settleQueryAttempt.ts)).
  It writes the pending virtual rows to the storage tier and then calls
  `onLocationSourcesRead` once with a check covering every read. The rows of
  every virtual dataset go in one transaction, and the whole attempt is checked
  before it, at its start and end, and after it. A failed check inside rolls all
  of them back, so every prior entry stays. Rows already committed stay when
  only the check after the transaction fails, since they were current when
  stored and name their sources. Any other storage failure is logged and
  ignored.
- That check does not cover a published saved query itself, because the publish
  runs its SQL directly. So `publishDashboard` notes the session, the access to
  every workspace, and the access to every dataset before it reads anything,
  the dashboard included (`capturePublishAccess`). It names the dashboard's own
  workspace once the dashboard is read. Right before the first upload,
  `uploadPreparedSnapshots` checks that none of it has changed for the datasets
  the publish uses (`PublishAccess.isAccessCurrent`). Those are the charted
  datasets, every dataset the published maps read, and every dataset a snapshot
  query loads, such as the ones behind a charted saved query and the saved
  queries nested under it (`PublishAccess.recordDatasetUsed`, which receives
  them through `onRelationFetched`). A change to a dataset the publish does not
  use stops nothing. `publishDashboard` repeats the check right before the map
  uploads, also for a dashboard with no charts, and right before the commit. It
  applies with and without publish limits. The check is about access only: a
  location edited after the first upload stops nothing, since the uploaded rows
  were current when they were checked.
- An attempt that turns out obsolete, or loses its scope, drops its virtual
  views under the held lease and discards its pending rows. An obsolete attempt
  is retried once with a new one. Any other failure, including a cancellation,
  also discards the pending rows and drops only the views that hold them, so the
  next run builds those rows again and can store them.

**Location sources of virtual rows.** With each virtual dataset's rows, both
tiers record every dataset they were read from, through nested virtual datasets
and concept contributors: `unbound`, or `ready` with the settings revision, the
digest of the `LocationLookup.buildStamp`, and whether the join applied
(`VirtualLocationSource` in
[RelationCachePort.types.ts](../../shared/models/relations/RelationCachePort/RelationCachePort.types.ts)).
No address, proof, or session value is recorded, and the digest keeps each
source short however many addresses were found. Before an ordinary read reuses
the rows,
[virtualLocationSources.ts](../../src/clients/qetl/QueryMediator/relationLoading/virtualLocationSources.ts)
compares that list with the current catalog. It needs only the recorded ids, so
neither the nested SQL nor its concepts are planned. Sources the query does not
name are authorized and ticketed first. One that is no longer available to the
person, such as a deleted dataset, is a miss: the copy is never served, and the
current SQL runs and is authorized on what it names now, so it is refused only
if it still names that dataset. Any other authorization failure fails the
query. A changed, unverifiable, or missing source is a miss. Rows
read while a source was unverifiable serve only the query that read them and are
never stored. A guarded read (`assertQueryRelations` or
`requireCompleteLocationSources`) skips both tiers for virtual datasets and
always runs their nested SQL.

**Authorized address chain collection.** Alongside `runQuery`,
`WorkspaceQuerySession.collectAddressChains` and
`IQueryMediator.collectAddressChains`
([collectAddressChains.ts](../../src/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains.ts))
collect distinct stored addresses, full totals, and lookup chains for one
non-virtual workspace dataset under a single coordinated DuckDB lease. See
[`geocoding-architecture.md`](./geocoding-architecture.md) for the exact
options, validation, totals, and fallback rules.

**Progress.** A caller may pass `onRelationFetched` to `runQuery`. It is
called at least once for each dataset the query loads, as soon as its
relation is in hand: after step 8 for one the queryable tier serves, after
step 9 for a storage tier hit, and after each source's bytes arrive in step
11. A virtual dataset's nested query receives the same callback, so its
sources report too, and a dataset is reported again by a nested query that
reads the same dataset. A caller that counts progress counts each dataset it
asked about once, and ignores the rest. A listener that throws is logged and
ignored, so it cannot fail the query. A crosswalk's combined preview uses it
to say how many of its datasets are read, and a publish uses it to learn which
datasets its snapshots read.

## 5. Components, their paths, and their dependencies

| Unit | Path | Responsibility | Depends on |
| --- | --- | --- | --- |
| Entry point | [`src/clients/queries/runStructuredQuery/`](../../src/clients/queries/runStructuredQuery) | Route raw or compiled SQL to a session by `auth` | sessions, `selectSqlToExecute` (in `src/views/`) |
| Workspace session | [`src/clients/qetl/WorkspaceQuerySession/`](../../src/clients/qetl/WorkspaceQuerySession) | Membership check per call; `verifyWorkspaceSessionEntry`; workspace policy; generation/epoch-evicted mediator cache (`createWorkspaceQetlClientCache`) for `runQuery` and `collectAddressChains` | authorization, `LocationReadScope`, analyzer, `DexieRelationCache`, CRUD clients |
| Public session | [`src/clients/qetl/PublicQuerySession/`](../../src/clients/qetl/PublicQuerySession) | Snapshot policy; one mediator per dashboard, visibility, revision | analyzer, `LocalPublicDatasetRelationCache`, `PublicDatasetParquetStorageClient` |
| Authorization | [`src/clients/qetl/assertWorkspaceMembership/`](../../src/clients/qetl/assertWorkspaceMembership), [`assertWorkspaceRelations/`](../../src/clients/qetl/assertWorkspaceRelations) | Principal check and per-relation check, both fail closed and epoch-guarded against `LocationReadScope` | `waitForPlatform`, `AuthClient`, `WorkspaceClient`, `DatasetClient`, `LocationReadScope` |
| Mediator | [`src/clients/qetl/QueryMediator/`](../../src/clients/qetl/QueryMediator) | The pipeline of section 4 (`queryRunner.ts`, `queryRunnerRelationLoading.ts`, `queryScopeGuards.ts`, `relationLoading/`) | everything below |
| Catalog reads & scope | `QueryMediator/CatalogReads/` (`CatalogReads.ts`, `LocationReadScope/`, `LocationSnapshots/`, `readDatasetColumns.ts`) | Verified session/dataset authorization, non-persisted TanStack location snapshots, synchronous cache/DuckDB revocation, safe errors, and transient web fallback | `DatasetGeocodingBindingClient`, `GeocodedAddressClient`, `DatasetColumnClient`, `DatasetDuckDbCoordinator`, `AvaQueryClient` |
| Dataset locations | `QueryMediator/datasetLocations/` (`loadDatasetLocations/`, `getDatasetLocationColumns/`, `LocationLookup/`, `LocationProjectionKey/`, `collectAddressChains/`, `buildAddressKeySql/`, `createGeocodeChainFromParts/`) | Location catalog loading, ID-strict column resolution, RFC-4180 CSV lookup/stamp formatting, composed projection keys, and authorized address-chain collection | `CatalogReads`, `LocationJoinSql`, `DuckDbClient`, `getStoredDatasetColumns` |
| Stored column helpers | [`src/lib/datasetLocations/`](../../src/lib/datasetLocations) (`getStoredDatasetColumns/`, `LocationReadScopeGuard/`) | ID-strict bound location output exclusion and scope-linked abort guards for raw-value readers | `LocationReadScope` |
| Column inference | `QueryMediator/getNeededColumnsFromQuery/`, `getParquetColumnNamesFromNeeded/`, `QueryableRelationColumns/` | Infer and map needed columns (expanding bound location outputs to ordered stored inputs); queryable-tier sidecar | analyzer tokens, `getStoredDatasetColumns`, `LocationProjectionKey` |
| Concepts | `QueryMediator/conceptRelation/` | Plan, spine, view | ontology CRUD clients, `DuckDbClient` |
| Registry | [`src/clients/qetl/RelationRegistry/`](../../src/clients/qetl/RelationRegistry) | One wrapper per kind; registration checks | wrapper types |
| Wrappers | [`src/clients/qetl/wrappers/`](../../src/clients/qetl/wrappers) | `createDefaultRegistry` (dataset dispatcher on `sourceType`), Parquet, virtual, Sheets, and Postgres wrappers | connector clients, CRUD clients, `readRelationCsv` |
| Postgres edge proxy | [`supabase/functions/connectors/`](../../supabase/functions/connectors) (`ConnectorRoutes/`, `postgres/createPostgresConnector/getPostgresDatasetRelation.ts`) | Dataset-authorized Postgres row export projecting only physical source columns (excluding bound location outputs and dictionary copies) | Supabase admin/user clients, Postgres driver |
| Cache adapters | [`src/clients/qetl/RelationCache/`](../../src/clients/qetl/RelationCache) | Workspace and public `RelationCachePort` implementations | `AvaDexie`, relation key helpers |
| Relation models | [`shared/models/relations/`](../../shared/models/relations) | `RelationRef`, capabilities, schema, wrapper types, cache key and port | none in `src/` (Deno-reachable) |
| SQL analyzer | [`src/lib/sql/DuckDbSqlAnalyzer/`](../../src/lib/sql/DuckDbSqlAnalyzer) | Fail-closed read, mutating, or unsafe verdict with relations involved; rejects every user/public reference to `ava_geo_` | `RelationRef`, `duckDbSqlText` |
| DuckDB client | [`src/clients/DuckDbClient/`](../../src/clients/DuckDbClient) | Facade over connection, load, query, export units; coordinator; `LocationJoinSql`, `locationLookupLifecycle`, `createJoinedParquetViews`, `ParquetLoadContext`, `readStoredHeaders`, `AddressChainSql`, `readDistinctAddresses` | analyzer, `@duckdb/duckdb-wasm` |
| Google Drive | [`src/clients/google/GoogleDriveClient/`](../../src/clients/google/GoogleDriveClient) | Tab CSV export, file version, debounced freshness | `fetch` |
| Open data (shared) | [`shared/connectors/open-data/`](../../shared/connectors/open-data) | CKAN and Socrata clients, the Open Data Catalog's own storage client, resource selection, size-capped HTTP | runtime-neutral |
| Open data proxy | [`supabase/functions/open-data/`](../../supabase/functions/open-data) | Relays one catalogued CKAN resource | `shared/open-data` |
| Open data fetch | [`src/lib/openData/`](../../src/lib/openData) | Browser call to the proxy | Supabase session |
| Storage clients | [`src/clients/storage/`](../../src/clients/storage) | Workspace Parquet, catalog Parquet URL, snapshot generations | Supabase Storage |

The mediator imports the Supabase CRUD clients (`DatasetClient`,
`DatasetColumnClient`, per-type source clients) directly rather than receiving
them through the session policy, and the analyzer imports name helpers from
`src/clients/DuckDbClient/duckDbSqlText.ts` while `duckDbRawQuery` imports the
analyzer. Keep both facts in mind when moving these units.

## 6. Cache tiers, the storage key, and the two ports

```mermaid
flowchart TD
  A["probeRelationCache: is the<br/>table or view in the<br/>DuckDB catalog?"]
  B["Does the sidecar hold<br/>an entry for it?"]
  C["Does the recorded set<br/>cover the needed set?"]
  HIT1["Served by DuckDB"]
  D["probeStorageRelationCache:<br/>does an entry serve it?<br/>same principal, table,<br/>definition token;<br/>not past staleAt; columns<br/>cover the need"]
  E["Is the payload<br/>row readable?"]
  HIT2["Served by IndexedDB,<br/>loaded at step 12"]
  F["Miss, with growFrom if<br/>a narrower live entry exists"]
  G["Treated as uncached,<br/>no growFrom"]
  H["Acquire through<br/>the registry"]
  A -->|"no"| D
  A -->|"yes"| B
  B -->|"no entry, dataset needs<br/>no replacements: counts as all"| HIT1
  B -->|"no entry, dataset<br/>needs replacements"| D
  B -->|"entry"| C
  C -->|"yes"| HIT1
  C -->|"no"| D
  D -->|"yes"| E
  D -->|"no"| F
  E -->|"yes"| HIT2
  E -->|"no"| G
  F --> H
  G --> H
```

_The cheaper tier is always asked first, and only a dataset both tiers decline
reaches a wrapper._

**Queryable tier.** Presence in `information_schema.tables` plus the sidecar
(`QueryableRelationColumns`). It has no principal; it is protected by
authorization (step 1), the lease check (step 14), `LocationReadScope`
revocation checks, and ownership (section 7). A tab reload empties it. The
sidecar records the loaded column set, `staleAt`, `projectionKey`, an optional
`locationTicket`, and a `reloadRequiredDatasetIds` set.

- **Projection keys and exact no-settings path.** For confirmed `unbound`
  datasets, `LocationProjectionKey.fromDatasetSnapshot` returns the plain base
  `getProjectionKey` output (over renames, casts, and dictionary conversions)
  and records no `locationTicket`, preserving the exact unjoined load path
  without reading found locations or adding header-check overhead. For any
  non-`unbound` location state (`ready`, `unread-settings`, `broken`,
  `unread-rows`), `LocationProjectionKey` composes
  `ava-location-projection:` plus `[baseProjectionKey, scopeTuple,
  bindingRevision, stamp, loadState]`, where `stamp` (the SHA-256
  digest of `LocationLookup.buildStamp`) captures binding revision, ordered stored input names, current output aliases,
  row count, max `updatedAt`, and sorted `[id, updatedAt, status, source,
  precision]` tuples without PII.
- **Projection invalidation and recovery.** Any change to settings, column
  aliases, found-location rows (including same-count manual edits), scope
  generations/epochs, or recovery from `unread-settings`, `broken`,
  `unread-rows`, or physical `missing-inputs` changes the composed key or marks
  `reloadRequired`. `LocationSnapshots` also observes TanStack `QueryCache`
  events (`ensureLocationSnapshotCacheObserver`) so invalidating or removing
  binding, found-location, or column queries marks `reloadRequired`. On the next
  workspace query, `probeRelationCache` treats the view as a miss, the storage
  tier (IndexedDB) serves the unchanged Parquet bytes, and step 12 rebuilds the
  views and `ava_geo_<id>` lookup without re-acquiring from the source or
  calling any geocoding provider. A table the sidecar never recorded (such as
  one an upload's transcode loaded) holds the dataset as stored and is current
  only while the key asks for no renames, casts, conversions, or location join.
  Omitting a projection key skips comparison for plain views but forces a miss
  against location-scoped views unless an active valid public snapshot owns the
  table (recording a public snapshot owner via
  `DatasetDuckDbCoordinator.setPublicSnapshotDatasetOwner` clears
  `reloadRequiredDatasetIds` for that dataset). A `stored` session passes no
  keys and never reads the catalog.
- **Refresh without mutation or provider calls.** When a dataset's source rows
  are refreshed or replaced (for example `[known, removed] -> [known, new] ->
  [removed, new]`), step 12 loads the new Parquet bytes and left-joins them
  against the existing found-location rows (`ava_geo_<id>`): known keys stay
  located, removed keys simply stop matching without deleting rows from
  `datasets__geocoded_addresses`, and new keys show `NULL` location cells (`not
  located yet`). Load and refresh never mutate found-location tables and never
  call an external geocoding provider.

**Location catalog tier: verified session authorization, eviction, safe errors,
and complete fallback.** Location settings and found locations sit in TanStack
`QueryCache` behind [`CatalogReads`](../../src/clients/qetl/QueryMediator/CatalogReads/CatalogReads.ts),
[`LocationReadScope`](../../src/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.ts),
and [`LocationSnapshots`](../../src/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.ts),
never in the persisted IndexedDB query cache:

- **Verified session authorization.** `useAuth` (`src/hooks/auth/useAuth.ts`)
  awaits `waitForPlatform()`, records the runtime platform, forwards every
  Supabase auth transition synchronously to `LocationReadScope.onAuthChange`
  ahead of UI/offline early returns, and wires window `online` events to
  `LocationReadScope.onReconnect()`. `WorkspaceQuerySession` verifies session
  entry via `assertWorkspaceMembership` and
  `LocationReadScope.verifyWorkspaceSessionEntry` before reusing or creating a
  generation/epoch-keyed mediator in `createWorkspaceQetlClientCache`, which
  injects immutable `workspaceAuthorization` (`userId`, `workspaceId`,
  `sessionGeneration`, `workspaceEpoch`). Every leased query step runs under
  `runWithLeasedScopeGuard`, and final SQL execution links cancellation to
  scope revocations via `createScopeLinkedQuerySignal`. Dataset-only React and
  catalog query builders (`CatalogReads.getGeocodingBindingQuery`,
  `getFoundLocationsQuery`) set `staleTime: Number.NEGATIVE_INFINITY`,
  `meta: { persist: false }`, and `structuralSharing: false`, verifying
  platform readiness, dataset workspace ownership, membership, and per-dataset
  relation access inside `queryFn` (`authorizeDatasetOnlyLocationRead`) before
  reusing a time-fresh verified proof or fetching; observer reads pass through
  `LocationSnapshots.selectVerifiedSnapshot` to withhold unverified data
  synchronously.
- **Eviction.** `AvandarQueryClientProvider` excludes `meta.persist === false`
  and root keys `"DatasetGeocodingBindingClient"` and `"GeocodedAddressClient"`
  from IndexedDB persistence (`shouldDehydrateQuery`). On sign-out, account
  switch, missing identity, a new login by the same user (a different session
  ID), or workspace/dataset denial, `LocationReadScope` advances the relevant generation or epoch,
  synchronously cancels, resets observer state (`data: undefined`,
  `isInvalidated: true`), clears scope proofs, and removes unobserved location
  queries (`cancelResetAndRemoveLocationQueries`), invalidates auth and column
  prefixes (`WorkspaceClient`, `DatasetClient`, `DatasetColumnClient`,
  `ConceptClient`), clears affected `WorkspaceQuerySession` mediators, marks
  non-public DuckDB projections `reloadRequired` and tables invalid, and queues
  lease-first generation-guarded DuckDB drops (`locationPhysicalInvalidation.ts`).
  After a new login by the same user, mounted location observers refetch under
  the new generation, settings before found rows. An auth event that repeats
  the current session keeps the generation, loaded views, and running queries,
  and refetches only mounted location observers that an earlier failure left
  empty. A browser reconnect or a desktop token refresh also keeps the
  generation: it invalidates location, auth, and column queries, emits a
  `catalog` event, and refetches mounted location observers. Security
  revocations never restart observers automatically.
  `LocationSnapshots` also evicts unverified entries before fetch, drops stale
  found queries on binding revision changes or unbound transitions, and
  discards stale data on unsafe failures. `AvaQueryClient` never auto-retries
  `LocationReadScopeError` or any read the server answered with 401 or 403.
- **Refused reads.** When the server answers a location reader with HTTP 401,
  `LocationReadScope.runRefusableRead` revokes the session scope, and with HTTP
  403 it revokes every dataset the read named. Every server read on these paths
  goes through it:
  - **Authorizing.** The workspace list (`assertWorkspaceMembership`) and the
    dataset list (`assertWorkspaceRelations`) behind `runQuery`,
    `collectAddressChains`, and mounted queries, the dataset by ID behind a
    mounted query, and the dataset and concept lists read to lease DuckDB
    tables (`createWorkspaceQetlClientCache`).
  - **Locations.** Settings, found locations, and dataset columns
    (`readDatasetColumns`, which then never answers from cache).
  - **Loading.** Dataset rows, source records, and schemas
    (`getRelationSources`, the source wrappers), virtual dataset SQL,
    dictionary conversions (`loadColumnReplacements`), stored Parquet, the
    request for an open data copy, and the Postgres and Google Sheets routes. A
    refused read is never answered from a cached row or from this device's copy
    of the file.
  - **Concepts.** Every list and record a concept plan reads.
  - **Publishing and importing.** The dashboard, its publish settings, the
    lists that a public publish with maps, a limited publish, and its preview
    are planned from, the rows, columns, settings, and files that are copied,
    and the dataset, columns, and settings that
    `runBackgroundParquetTranscoding` reads.

  Three kinds of answer end nothing: Google refusing its own grant
  (`GoogleDriveError`, also when the sheet is read by a layer of a map being
  published), a public file URL, and a dashboard or publish settings row
  answered with 403, which is about no dataset. A publish reads the inputs of
  its maps for the whole workspace (`MapQueryInputsLoader`), so a 403 for them
  stops the publish and ends access to every dataset of the workspace that
  access was granted to, with and without publish limits. A query that reads
  settings or found locations fails with the sanitized refusal, also when it
  waited on another reader's request, and a mounted query that was refused ends
  in an error.
- **Reads that name no dataset.** A list is refused for the datasets it was
  read for: the ones the statement names, or the one whose addresses are
  collected. A statement that names a concept can reach any dataset, so a 403
  ends access to every dataset of the workspace that access was granted to
  (`getRefusableDatasetIdsFromSql`), and so does a 403 for the lists that a
  public publish with maps, or a limited publish, is planned from.
- **Keeping the status.** A refusal is recognized by its HTTP status, so a read
  built by hand goes through `awaitSupabaseReadResponse`, as the CRUD clients
  do. `.throwOnError()` drops the status: a refusal without a code would end
  nothing and be retried. Storage names the real status in `statusCode`, which
  `DatasetParquetStorageClient` reads.
- **Which access a refusal ends.** Access that changed after the read began is
  left alone, and each part is judged by its own changes
  (`refusedReadRevocation.ts`). A 401 looks only at the session, so it ends the
  session even when a dataset the read named was revoked meanwhile. A 403 looks
  at the session and at each named dataset separately: after a refused read of
  datasets A and X, a pending refused read of B and X still ends access to B.
  The order the answers arrive in does not matter. Nothing ends once the
  session itself changed, for example after an account switch.
  `assertWorkspaceRelations` follows the same rule: a named dataset that is
  missing from the workspace's list is denied even if another named dataset
  changed while the list was read. What a read returns is stricter: a change to
  any dataset it named withholds all of it.
- **Outdated refusals.** The Supabase client refreshes an expired token before
  it sends a request, so a 401 is normally final at once. A refusal is not
  final when it answers a request sent before the same session's token was
  refreshed (401 only), or a shared dataset, workspace, column, source record,
  or dictionary request sent before access was revoked (`outdatedRefusals.ts`). Ending the session outdates
  such a request for every reader. Ending access to a dataset outdates it only
  for a 403 and only for that dataset, including the workspace list and dataset
  list requests, which name no dataset. After an outdated refusal the reader
  asks once more, and a second refusal is always final.
- **Safe errors.** `SANITIZE_RAW_QUERY_ERRORS` redacts DuckDB logs and replaces
  caught errors with a generic message during lookup CSV import, optional
  stored-header reads, and distinct-address collection.
  `LocationSnapshots.normalizeError` maps catalog errors to fixed messages
  (`"Failed to read location settings"`, `"Failed to read found locations"`, or
  `"Found location rows contain duplicate address keys"`) without raw causes,
  preserving only scope/authorization denial instances and vetted SQLSTATE or
  PostgREST codes (`SAFE_LOCATION_ERROR_CODES`). `loadDatasetLocations` aborts
  the full query batch on scope errors, membership/relation denials, or fatal
  server auth codes (`42501`, `PGRST301`, `PGRST302`, `PGRST303`) while
  degrading ordinary errors per dataset with logs carrying only `{ datasetId,
  state }`.
- **Complete fallback.** `CatalogReads` (`catalogReadsExecutors.ts`) reuses a
  prior verified warm snapshot on error only when all of the following hold:
  `ticket.platform === "web"`, the query is not invalidated, scope and epochs
  are still current, a matching `LocationSnapshotProof` exists (including
  matching `bindingRevision` for found rows), and the error is a positively
  identified transient web transport failure
  (`FoundLocationTransientTransportError` on the initial found-location page
  only, or `getTransientWebTransportReasonFromError` returning `"offline"`,
  `"network"`, or `"timeout"` for settings). Fallback preserves the original
  transport `fetchedAt` without extending freshness TTL. Auth errors, HTTP
  statuses, PostgREST errors, aborts, mid-pagination failures, validation
  errors, desktop failures, and invalidated queries never fall back: they
  discard stale data and throw. Ordinary dataset-column reads
  (`readDatasetColumns.ts`) default to `allowStaleFallback: true` (guarded by
  `sessionGeneration`), while `collectAddressChains` passes
  `allowStaleFallback: false`.

**Cold Postgres header authority and stored-column readers.** Bound location
output columns exist in `dataset_columns` but not in stored source files or
remote Postgres tables, so every stored reader excludes them by exact column ID
(never by name spelling, preserving real stored columns named `latitude`,
`longitude`, or `location_match`) or trusts physical headers directly:

- **Cold Postgres header authority.** On the edge, `getPostgresDatasetRelation`
  ([source](../../supabase/functions/connectors/postgres/createPostgresConnector/getPostgresDatasetRelation.ts))
  reads `datasets__postgres_table`, `datasets__geocoding_bindings`, and
  `dataset_columns` (in `column_idx` order) with the service role after
  `assertMaySelectDataset` authorizes the caller, excluding bound location
  output column IDs and nonphysical dictionary copies (`dictionary_binding_id
  != null`) so remote Postgres queries project only physical source columns
  (failing closed with fixed `ConnectorError("unknown", ...)` messages returned
  as `{ error: { code, message } }` by `ConnectorRoutes`). On the client,
  `readRelationCsv`
  ([readRelationCsv.ts](../../src/clients/qetl/QueryMediator/relationLoading/readRelationCsv/readRelationCsv.ts))
  calls `readPostgresCsvHeader` (Papa Parse with `header: false`, `preview: 1`,
  `fastMode: false`) to extract and validate the returned CSV's first logical
  record (throwing `"Postgres CSV response has an invalid header"` on missing,
  empty, malformed, or case-insensitively duplicate names) and loads every
  returned column as `VARCHAR` in exact header order without reading browser
  `dataset_columns`. Even during a cold cache or `unread-settings` outage,
  physical columns load intact and `loadParquetIntoDuckDb` narrows catalog
  replacements to the Parquet's real headers via `readStoredHeaders`.
- **Stored-column readers across the app:**
  - `getStoredDatasetColumns` (`src/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns.ts`): shared exact-ID filter removing `{ latitudeColumnId, longitudeColumnId, matchColumnId }`.
  - QETL load path: `loadColumnReplacements` (`src/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements.ts`), `getParquetColumnNamesFromNeeded` (`getParquetColumnNamesFromNeeded.ts`), and `loadParquetIntoDuckDb` + `narrowColumnReplacementsToHeaders` (`duckDbParquetLoad.ts`, `parquetViewHelpers.ts`).
  - Background upload reconciliation: `runBackgroundParquetTranscoding` / `getReconcilableColumnsByOriginalName` (`src/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding.ts`) reads location settings alongside columns, excludes bound outputs and keep-original dictionary copies before reconciling `detectedDataType`, and skips reconciliation if catalog or location settings cannot be verified.
  - Dashboard snapshot publishing: `preparePublishSnapshot` and `getLocatedDatasetIds` (`src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots.ts`, `getLocatedDatasetIds.ts`) read saved location settings fresh and route located datasets through `WorkspaceQuerySession.runQuery` (`returnType: "parquet"`) even for `all_columns` slices, so published snapshots materialize filled location columns instead of copying raw Parquet.
  - Dictionary apply flow and raw-values (`ava_raw_`) readers: `getDictionaryTargetColumns` (`src/views/DataManagerApp/ApplyDictionariesView/getDictionaryTargetColumns/getDictionaryTargetColumns.ts`) filters out bound location outputs and keep-original copies and returns `undefined` until both columns and verified `CatalogReads.getGeocodingBindingQuery` resolve; `useApplyDictionariesData`, `useDatasetProfiles` (`profileDatasetColumns` with `readsRawValues: true`), `usePreviewRows`, `useUnmatchedValues`, and `useUnlabeledValueCount` (`src/components/dataDictionaries/CodeListPopover/useUnlabeledValueCount.ts`, gated on verified binding and `getStoredDatasetColumns` with `meta: { persist: false }`) bind their read keys and `AbortSignal`s to `LocationReadScope` via `useLocationScopedReadKey`, `useTaggedRead`, and `LocationReadScopeGuard` (`src/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard.ts`).

**Max age for live sources.** A wrapper whose rows can change without a
re-import (Google Sheets, Postgres tables) returns `maxAgeMs` from `acquire`
(`GlobalAppConfig.timing.liveRelationMaxAgeMs`, 5 minutes). Relation loading
turns it into a `staleAt` time that both tiers record, and from that time on
neither serves the rows, so the next query acquires them again. While the
browser is offline nothing is judged stale (`getRelationFreshnessNow`): stale
rows beat no rows. Each source's "Refresh" action evicts both tiers at once.
A virtual dataset (a linked dataset, for example) has no max age of its own:
it returns the earliest stale-at time among the datasets its SQL read, so a
linked dataset over a Google Sheet is materialized again when the Sheet's
rows are. A source's Refresh also evicts the linked datasets that read it. It
evicts and drops under one lease (`clearCachedDatasetRows`), so a query that was
already running cannot store the old rows again.

**Storage key** ([RelationCacheKey.ts](../../shared/models/relations/RelationCacheKey/RelationCacheKey.ts)):

| Part | Value | Compared at lookup |
| --- | --- | --- |
| principal | `w:...` or `p:...` | exact |
| table name | `RelationRef.toTableName(ref)` | exact |
| version token | `v0`, or `v1.` plus a truncated SHA-256 of `sourceVersion` | no, recorded only |
| definition token | `d0`, or `d1.` plus a truncated SHA-256 of kind and text | exact |
| columns | sorted, de-duplicated names, or `"all"` | coverage (`coversColumns`) |

A virtual dataset is probed and stored under the definition `virtual_sql`
with its defining SQL, read from the same cached virtual record acquisition
reads, so an edited definition is a miss. Every other dataset has no
definition. The entry also holds the location sources of its rows, which are
compared separately from the key. Entry and payload carry one token per write,
so a payload replaced since the probe is not read with the older entry's sources.

The identity key is `principal|tableName|versionToken|definitionToken`. The
reuse predicate is `serves`. Column names compare case-sensitively.

**Ports.**

| | `DexieRelationCache` | `LocalPublicDatasetRelationCache` |
| --- | --- | --- |
| Tables | `RelationCacheEntry` (metadata), `RelationCachePayload` (blob) | `LocalPublicDataset` |
| Principals accepted | any, by key equality | public form only; parses and rejects `w:` |
| Columns | stored and compared; `growFrom` supported | ignored; every row served as `"all"` |
| `touch` | stamps `lastQueriedAt` | no-op |
| Eviction order | oldest `lastQueriedAt` | oldest `downloadedAt` |

Both ports evict only when IndexedDB raises `QuotaExceededError`: they evict
enough for the incoming payload, retry once, then throw
`RelationCacheWriteFailedError`. The legacy `LocalDataset` table (imported Parquet
for offline use) has its own unrelated eviction.

### Whole-relation caching with column slices, not row slices

The design rules out slicing a relation by *rows* (Baldacci-style dices,
predicate fragments, data cubes) and keeps slicing by *columns* on purpose. A
cached entry therefore holds every row of a relation, possibly only some of its
columns. The relation-cache design states both halves: row-level
fragments and predicate containment are out of
scope ("this spec adds no reuse tier above exact identity plus set
containment"), and the column reuse rule is "hit when `cachedColumns ⊇
neededColumns`", because "set containment on strings is linear and exact,
unlike predicate containment".

| | Row slicing (Baldacci dice / cube) | Column slicing (what is built) |
|---|---|---|
| A cached entry is | rows matching a predicate, possibly pre-aggregated | every row, a subset of the columns |
| "Can the cache answer this query?" | predicate containment, which is hard in general and risks wrong answers | string set containment (`cached ⊇ needed`), exact and cheap |
| Getting it wrong | silently wrong or missing rows | a SQL "unknown column" error, which is loud |
| Decision | rejected | kept, with monotone growth: a partial miss fetches the union of columns and replaces the narrower entry |

So "whole relation" in the registry design means "acquire every row", as
opposed to pushing the query down to the source and caching its result. That is
why the column projection design's own background says "every query pays for
whole-relation Parquet". Dropping unneeded columns does not break that model,
because rows stay intact (a projection must never use `DISTINCT`, so duplicate
rows are not collapsed), and only one entry per relation and principal is ever
live, so two partial projections never have to be joined back together.

**Known deviation.** The relation-cache design required raw SQL to need
`"all"` columns, because the analyzer cannot tell which relation a bare column
belongs to; projection could then only fail wide. The built
`getNeededColumnsFromQuery` instead reads columns from SQL tokens, and fails
wide wherever that reading could pin a name to the wrong dataset. A statement
that names two or more datasets needs `"all"` from each of them as soon as it
uses a name not qualified by a dataset id. Only a relation's own table name
(a dataset id or `concept_<id>` in `FROM` or `JOIN`), a concept view's
qualified columns and an `ORDER BY` reference to a select-list alias are
exempt. A
statement with a `NATURAL` join needs `"all"` from every dataset it names. The
guesses that remain are single-dataset ones, listed in section 13.

## 7. DuckDB coordination rules

Every DuckDB load, drop, and raw or structured query in the app goes through
[`DatasetDuckDbCoordinator`](../../src/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator.ts),
QETL or not. Catalog introspection (`getTableNames`, `getViewNames`) queries
`information_schema` directly.

- **Leases.** `loadParquet`, `loadCsv`, `loadXlsx`, `dropTableViewAndFile`,
  `readDistinctAddresses`, `collectAddressChains`, `runRawQuery`, and
  `runStructuredQuery` either take a fresh lease or check that a provided one
  covers every name they touch, and throw
  `DuckDB operation received an insufficient dataset lease` otherwise. Private
  `ava_geo_<id>` lookup tables are never leased under `ava_geo_<id>`: every
  lookup creation, CSV import, joined view creation, and revocation cleanup
  (`replaceLocationLookup`, `dropTrackedLocationLookup`,
  `cleanupTrackedLocationLookups`) runs strictly under the dataset's own
  `<datasetId>` lease. Revocation cleanup in
  `locationPhysicalInvalidation.ts` is lease-first and generation-guarded: it
  acquires the dataset lease first, then re-checks active public snapshot
  ownership and reload generation/epoch inside the lease before dropping.
- **Two lock layers.** A promise queue per name inside the tab, then one Web
  Lock per name (`avandar:dataset-duckdb:<name>`) across tabs, requested in
  sorted order. Without the Web Locks API only the in-tab queue applies.
- **No re-locking.** A caller that holds a lease never requests locks again;
  Web Locks are not reentrant.
- **Ownership and validity.**

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Absent
  Absent --> WorkspaceValid: loadParquet completes
  Absent --> PublicOwned: snapshot preload<br/>sets the owner
  WorkspaceValid --> PublicOwned: preload drops, reloads,<br/>sets the owner
  PublicOwned --> WorkspaceValid: workspace session<br/>drops and reloads it
```

Where:

- **WorkspaceValid** - no owner recorded and not in the invalid set.
- **PublicOwned** - `loadedSnapshotOwnerByDatasetId` holds a bucket, dashboard
  and revision.

_A table leaves Absent through a load, and a table changes owner between the
workspace and a public snapshot only by being dropped and reloaded._

```mermaid
%%{init: {'state': {'rankSpacing': 90}}}%%
stateDiagram-v2
  WorkspaceValid --> Invalid: a mutating raw<br/>query targets it
  PublicOwned --> Invalid: a mutating raw<br/>query targets it
  WorkspaceValid --> Invalid: dropTableViewAndFile<br/>runs its DROP
  PublicOwned --> Invalid: dropTableViewAndFile<br/>runs its DROP
  Invalid --> WorkspaceValid: a complete loadParquet
  Invalid --> PublicOwned: preload clears the mark,<br/>reloads, sets the owner
```

Where:

- **WorkspaceValid** - no owner recorded and not in the invalid set.
- **PublicOwned** - `loadedSnapshotOwnerByDatasetId` holds a bucket, dashboard
  and revision.
- **Invalid** - in `invalidDatasetTableIds`; a failed drop and a failed public
  preload load also land here.

_A workspace read is allowed only in WorkspaceValid, a public read only in
PublicOwned with the exact expected owner, and Invalid is readable by nobody._

- **Loading, private location lookups, and views.** `loadParquetIntoDuckDb`
  ([duckDbParquetLoad.ts](../../src/clients/DuckDbClient/duckDbParquetLoad.ts))
  drops the prior view and file (passing
  `[PRESERVE_LOCATION_LOOKUP_FOR_RELOAD]: true` when `locationJoin` is set so a
  joined reload replaces `ava_geo_<id>` on its active connection), registers
  the blob as a `BROWSER_FILEREADER` file handle (byte-range reads, no copy
  into the WASM heap; `registerParquetFile` rejects any blob whose type is not
  `application/vnd.apache.parquet`), and optionally reads physical headers with
  `readStoredHeaders` (`DESCRIBE SELECT * FROM read_parquet(...)`) when
  `locationJoin` is provided or `ParquetLoadContext` sets
  `checkStoredHeaders: true`. Replacements are narrowed to real physical
  headers (`narrowColumnReplacementsToHeaders`) before `readKeptEnumValuesForParquet`
  scans ordered ENUM kept values.
  - **Unjoined loads and physical fallback.** When no `locationJoin` is
    attached, or when `hasMissingRequiredHeaders` finds that any required
    stored address input column is absent from the registered Parquet file,
    `loadParquetIntoDuckDb` drops any tracked `ava_geo_<id>` lookup
    (`dropTrackedLocationLookup`, dropping `ava_rows_<id>` first), creates
    plain `<id>`, `ava_rows_<id>`, and `ava_raw_<id>` views, and returns
    `locationLoadStatus: "missing-inputs"` on physical drift.
  - **Joined loads and `ava_geo_<id>` lifetime.** When `locationJoin` is
    attached and physical inputs are present, `createJoinedParquetViews`
    ([createJoinedParquetViews.ts](../../src/clients/DuckDbClient/createJoinedParquetViews.ts))
    calls `replaceLocationLookup`
    ([locationLookupLifecycle.ts](../../src/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle.ts)):
    it drops any prior `ava_geo_<id>`, records the dataset in
    `trackedLocationLookupDatasetIds` (`markLocationLookupTracked`) before
    `CREATE TABLE` so partial failures retain cleanup responsibility, creates
    `CREATE TABLE "ava_geo_<id>" (address_key VARCHAR, latitude DOUBLE,
    longitude DOUBLE, location_match VARCHAR)`, and when `lookupRowCount > 0`
    imports found locations data-only from a uniquely named staged RFC-4180 CSV
    file (`${lookupTableName}__staging_${uuid()}`, dropped in `finally`) via
    `read_csv` with explicit column types, `auto_detect=false`, `nullstr=''`,
    `encoding='utf-8'` (omitting `new_line`, which hangs DuckDB-WASM),
    `SELECT DISTINCT ON (address_key)` for one-to-one cardinality,
    `[TRUSTED_INTERNAL_SQL]: true`, and `[SANITIZE_RAW_QUERY_ERRORS]: true`.
    `LocationJoinSql.buildJoinedSelect`
    ([LocationJoinSql.ts](../../src/clients/DuckDbClient/LocationJoinSql/LocationJoinSql.ts))
    then builds both the bare `<id>` view and `ava_rows_<id>` (over
    `read_parquet(..., file_row_number = true)`): it evaluates the quoted
    stored-column address key (`LocationJoinSql.buildRowAddressKeySql`) inside
    the inner subquery before renames, casts, or conversions using a
    non-colliding helper column (`__ava_address_key` or suffixed), excludes
    only that helper column in the outer `SELECT`, and left-joins one row per
    key (`SELECT DISTINCT ON (address_key)`) under the three configured output
    aliases. `createRawValuesParquetView` creates `ava_raw_<id>` separately
    without any location join or conversions. On load failure,
    `dropPartialParquetViews` cleans up partial views and marks the dataset
    invalid. Explicit removal or revocation cleanup (`dropTableViewAndFile` /
    `cleanupTrackedLocationLookups`) drops `ava_rows_<id>` before `ava_geo_<id>`
    and clears tracking only after both succeed.

## 8. Invariants and where each is enforced

Do not break these without changing the reason they exist.

| Invariant | Why | Enforced in |
| --- | --- | --- |
| Lock names are de-duplicated and sorted before Web Locks are requested | One global acquisition order prevents cross-tab deadlock (Havender's resource ordering) | `_runCoordinatedDatasetDuckDbOperation` in `DatasetDuckDbCoordinator.ts` |
| A held lease is never re-locked | Web Locks are not reentrant; a nested virtual-dataset query would deadlock itself | same function, `options.lease` branch |
| SQL the analyzer cannot fully account for is refused | Authorization uses the analyzer's reference list; a partial list would pass vacuously | `DuckDbSqlAnalyzer.ts`, `_getRawQueryExecutionPlan` in `duckDbRawQuery.ts` |
| `TRUSTED_INTERNAL_SQL` is set only on SQL the DuckDB client or QETL builds itself, and is ignored in public read mode | It is the only way past the analyzer's `uninspectable-source` refusal | `duckDbRawQuery.ts`, `duckDbClientOperations.ts` |
| Authorization (steps 1 and 2) runs before either cache probe | The DuckDB tier has no principal; a probe ahead of authorization could serve an unauthorized relation | `queryRunner.ts` step order; `probeStorageRelationCache` docstring |
| Storage entries are keyed by principal, and the public port rejects workspace principals | A public viewer and a workspace member must never share bytes | `RelationCacheKey.ts`, `LocalPublicDatasetRelationCache.ts` |
| Principal builders reject non-UUID ids and percent-encode the revision | Prevents two principals joining to one string through `:` | `makePrincipalKeyFrom*` in `RelationCacheKey.ts` |
| Mutated tables are marked invalid before the statement runs, and the mark is lifted only on the way to a complete reload (`loadParquet`, or the snapshot preload's clear, drop, reload, and `setPublicSnapshotDatasetOwner`) | A failed partial mutation must not leave a table that looks valid | `_prepareRawQueryDatasetTables` in `duckDbRawQuery.ts`, `_getParquetLoadResult` in `duckDbParquetLoad.ts`, `DatasetDuckDbCoordinator.ts`, `LocalPublicDatasetRawDataClient.ts` |
| Workspace reads reject public-owned and invalid tables; public reads require the expected owner | A public and a workspace view of one dataset id share one catalog | `assertWorkspaceDatasetTables`, `assertPublicSnapshotDatasetOwners` |
| Acquisitions in one query run sequentially | A virtual dataset's nested query loads tables the next acquisition may read | `fetchRelationBytes` in `relationLoading.ts` |
| Datasets load before concept views, spines before views | DuckDB binds a view's sources at `CREATE VIEW` time | `_runLeasedQuery`, `loadConceptRelations` |
| Column renames apply only to columns the loaded file holds | `SELECT * EXCLUDE (...)` fails on a projected-away column | `_isColumnInLoadedRelation` in `relationLoading.ts` |
| A dataset's table name is its bare UUID; every other kind has a prefix, tried longest first | Stored dashboard SQL, virtual dataset SQL, and `?sql=` URLs must keep resolving | `RelationRefModule.ts` |
| `RelationRef.fromTableName` must not resolve internal names (`concept_<id>__individuals`, `ava_rows_`, `ava_raw_`, `ava_geo_`, `ava_proj_`, `ava_staging_individuals_`) | A resolved name would be authorized and loaded as a relation; the analyzer maps `ava_rows_<id>` and `ava_raw_<id>` to a read of dataset `<id>`, treats `ava_staging_individuals_` as reading nothing, and deliberately keeps `ava_geo_` uninspectable so user and public SQL (including `DESCRIBE`, `SHOW`, `EXPLAIN`, `ONLY`, `LATERAL`, CTE shadowing, and mutations) can never inspect, read, or mutate private lookup tables | `RelationRefModule.ts`, `duckDbSqlText.ts`, `duckDbSqlIdentifiers.ts`, `duckDbSqlSources.ts`, `duckDbSqlStatements.ts`, `loadConceptSpine.ts` |
| Private `ava_geo_<id>` tables are never leased under `ava_geo_<id>` | All lookup creation, replacement, and revocation cleanup run under the dataset's own `<datasetId>` lease so lock ordering stays uniform across tabs | `locationLookupLifecycle.ts`, `locationPhysicalInvalidation.ts` |
| Found locations enter DuckDB data-only via staged RFC-4180 CSV with one-to-one key deduplication and sanitized errors | User addresses, keys, labels, and coordinates must never be interpolated into SQL, multiply rows on join, or leak in logs/errors | `LocationLookup.ts`, `LocationJoinSql.ts`, `locationLookupLifecycle.ts`, `readAllFoundLocations.ts`, `duckDbRawQuery.ts` |
| Stored address keys are evaluated over quoted `originalName`s before view projection | Renaming, retyping, or converting a column must never change its `address_key`, and load-time joins must match `readDistinctAddresses` identically | `LocationJoinSql.ts`, `AddressChainSql.ts`, `getDatasetLocationColumns.ts` |
| Bound location output columns are excluded by exact column ID, never by name spelling | A real physical column named `latitude`, `longitude`, or `location_match` must stay readable while renamed or suffixed location outputs are excluded from stored replacements, remote Postgres `SELECT`s, reconciliation, and dictionary targets | `getStoredDatasetColumns.ts`, `loadColumnReplacements.ts`, `getParquetColumnNamesFromNeeded.ts`, `getPostgresDatasetRelation.ts`, `runBackgroundParquetTranscoding.ts`, `getDictionaryTargetColumns.ts` |
| Location catalog snapshots never persist to IndexedDB and require verified live scope on every read and mid-flight step | Prevents cross-user leakage across account switches, sign-out, or revocations while retiring obsolete/uncommitted DuckDB views under the held lease | `AvandarQueryClientProvider.tsx`, `LocationReadScope.ts`, `LocationSnapshots.ts`, `CatalogReads.ts`, `queryScopeGuards.ts`, `locationPhysicalInvalidation.ts` |
| Confirmed `unbound` datasets keep their exact no-settings path and plain base projection key | Datasets without location settings must pay zero found-location reads, zero `ava_geo_` overhead, and zero header-inspection churn | `loadDatasetLocations.ts`, `LocationProjectionKey.ts`, `relationLocationProjection.ts` |
| Postgres `"source-schema"` CSV acquisition types columns from the returned CSV header, not browser `dataset_columns` | Cold caches and `unread-settings` outages must not fail on missing output columns or misalign CSV column counts | `getPostgresDatasetRelation.ts`, `readRelationCsv.ts`, `duckDbParquetLoad.ts` |
| A virtual dataset's rows are reused only while every location source behind them is verified unchanged, and rows with an unverified source are never stored | Found locations change without any change to the SQL or to an uploaded file | `virtualLocationSources.ts`, `createCurrentLocationSourceReader.ts`, `probeRelationCache`, `probeStorageRelationCache` |
| New virtual rows are stored only by an outermost query that succeeded and is still current, together or not at all | An obsolete, rejected, or aborted run must not replace good rows | `settleQueryAttempt.ts`, `writeStoredRelationBytes`, `DexieRelationCache.ts` (`assertCurrent` inside the transaction) |
| New raw bytes are stored as they arrive, while the query's scope is current, and a nested load keeps the columns the queries around it read | A failed, aborted, or retried run must not lose bytes it read or leave a view without a column a running query needs | `queryRunnerRelationAcquisition.ts`, `QueryAttempt.getColumnsToKeep` |
| A Refresh evicts stored rows and drops views under one lease | A query running during it would store the old rows again | `clearCachedDatasetRows.ts` |
| One wrapper per relation kind; declared pushdown or acquirability must have a method | Resolution must not depend on registration order; wiring errors surface when the registry is built, which is once per `fetchRelationBytes` call rather than at startup | `createRelationRegistry` |
| A spine's key column is `VARCHAR`, loaded through CSV, and empty ids are refused | Keys compare as text; user text must not enter SQL | `loadConceptSpine.ts` |

## 9. Design patterns in use, with a caveat for each

| Pattern | Where | Caveat |
| --- | --- | --- |
| Mediator-wrapper (Wiederhold) | `QueryMediatorFactory` plus `SourceWrapper` | The mediator never decomposes or plans; it only makes named relations resident |
| Adapter | each `SourceWrapper` | Default options reach for client singletons |
| Registry | `RelationRegistry` | Rebuilt per fetch; only the `dataset` kind is ever resolved |
| Runtime strategy selection | `_createDatasetWrapper` in `createDefaultRegistry.ts` | Documented as a "composite"; it dispatches on `sourceType`, it does not form a tree |
| Strategy (policy injection) | `QetlRunnerOptions` from each session | CRUD reads inside the pipeline are not injectable |
| Ports and adapters | `RelationCachePort` with Dexie, public, and in-memory test adapters | The port carries Dexie-shaped fields (`identityKey`, `touch`) |
| Cache-aside | steps 8, 9, 12 | No invalidation on source change |
| Facade | `DuckDbClient` over `duckDb*` units | The operation bundle is rebuilt per call so test doubles apply |
| Capability token | `DatasetDuckDbLease` | Called a lease, but has no expiry |
| Fail-safe defaults (Saltzer and Schroeder) | analyzer, `assertWorkspaceRelations` | The public session drops out-of-snapshot references at step 1 and relies on the step 14 lease check |

`SourceWrapper.describe`, `readFreshness`, `pushDown`, and the capability record
have no production caller beyond the registry's registration checks; treat them
as the vocabulary for a planner that does not exist yet.

## 10. Adding a new connector

Model a new connector as a new dataset **source type** (a `datasets` row plus a
`datasets__<type>` table), not as a new relation kind: the pipeline is typed
`Dataset.Id[]` end to end, and a new source type inherits column metadata,
sharing, the `datasets` RLS, and every dataset consumer (its own per-type table
and that table's RLS are row 2). Ordered checklist, using a
hypothetical `postgres_table` reached through a server-side proxy:

The hypothetical below is no longer hypothetical: the real Postgres connector
is designed in
[`docs/archive/2026-10-13-qetl-postgres-connector-design/2026-10-13-qetl-postgres-connector-design.md`](../archive/2026-10-13-qetl-postgres-connector-design/2026-10-13-qetl-postgres-connector-design.md),
with this checklist's rows filled in under the real file names (that spec's
section 6/7). Two things it needed that this checklist does not cover, because
every existing source type has at most a per-dataset or per-user credential:

### 10.1 Reusable connections: a new sibling entity above datasets

A source type whose credential is reusable across more than one dataset (a
Postgres server holding many tables, unlike one Google Sheets OAuth grant
which Google itself already models as a reusable entity) needs a new entity
one layer above `datasets`, not a new field on it: a generic `*_connections`
table carrying the common shape (workspace, type, label, timestamps) plus one
`*_connections__<type>` satellite per connection type, mirroring the existing
`datasets` / `datasets__<type>` split exactly. The per-type dataset table
gains a foreign key to the connection (`on delete restrict`, not `cascade`:
deleting a connection out from under a live dataset must be an explicit,
informed action, never an implicit side effect of deleting the connection).
Gate the connection tables by **app role**
(`util__auth_user_meets_min_app_role`), not by the per-resource sharing every
`datasets__<type>` table uses - a connection is infrastructure configuration
a workspace editor manages, not a document one teammate shares with another.
See the Postgres spec's section 5.1 for the worked example
(`connections` / `connections__postgres`).

### 10.2 A credential storage tier stronger than a plain column

Every source type so far either has no stored secret (`csv_file`, `virtual`)
or stores one in a plain column gated only by RLS (`tokens__google`). A
reusable connection's credential is higher-value (one password unlocks every
table on a server, not one user's own OAuth grant) and needs a storage tier
where there is no RLS policy on the secret itself to get wrong: Supabase
Vault (`pgsodium`-backed `vault.create_secret`/`vault.decrypted_secrets`,
grantable only to `service_role`). See the Postgres spec's section 5.2 for
the full design, including the SSRF and identifier-quoting requirements that
come with proxying a connection to an arbitrary user-supplied host.

| # | File | Change | Caught by |
| --- | --- | --- | --- |
| 1 | `supabase/schemas/10.datasets.sql` | add the value to `datasets__source_type` | inherent |
| 2 | new `supabase/schemas/20.datasets__postgres_table.sql` | per-type table, RLS, grants | inherent |
| 3 | new `supabase/schemas/70.rpc_datasets__add_postgres_table_dataset.sql` | RPC calling `rpc_datasets__add_dataset` | inherent |
| 4 | `supabase/migrations/` | `pnpm db:new-migration` (after `ava supabase switch` on a branch) | generated |
| 5 | `shared/types/database.types.ts` | `pnpm db:gen-types`; widens the source-type union | generated |
| 6 | `apps/desktop/migrations/<stem>.gen.sql` | `pnpm desktop:sqlite:gen-migrations` | generated |
| 7 | `apps/desktop/sync/syncable-tables.ts` | add the table to `ACTIVE_TABLES` | the row 6 generator refuses to run until done |
| 8 | new `shared/models/datasets/PostgresTableDataset/` | model, parsers, namespace | inherent |
| 9 | `shared/models/datasets/DatasetSource/DatasetSource.types.ts` | registry entry | compiler |
| 10 | `shared/models/datasets/DatasetSource/DatasetSourceModule.ts` | `SourceTypes`, exhaustive match | compiler |
| 11 | `shared/models/datasets/DatasetSource/requiresOriginalFileRetention/requiresOriginalFileRetention.ts` | retention policy | compiler |
| 12 | new `src/clients/datasets/source-datasets/PostgresTableDatasetClient.ts` | CRUD client | inherent |
| 13 | `src/clients/datasets/SourceDatasetClient.ts` | registry entry | compiler |
| 14 | `src/clients/datasets/DatasetClient/createDatasetQueries.ts` | `getSourceDataset` arm | compiler |
| 15 | `src/clients/datasets/DatasetClient/createDatasetMutations.ts`, `DatasetClient.types.ts`, `DatasetClient.ts` | insert mutation and its registration | inherent |
| 16 | new server proxy - the real Postgres connector registers a connector implementation into a shared `supabase/functions/connectors/` edge function rather than creating a single-purpose one; see the Postgres spec section 5.4 for why | keeps credentials server-side | inherent |
| 17 | new browser client, for example `src/lib/postgresTable/` | calls the proxy, returns bytes | inherent |
| 18 | new `src/clients/qetl/wrappers/PostgresTableWrapper/` | `SourceWrapper` with `capabilities` and `acquire`, plus tests | inherent |
| 19 | `src/clients/qetl/QueryMediator/QueryMediator.types.ts` | `RelationSource` arm | compiler (through row 20) |
| 20 | `src/clients/qetl/QueryMediator/getRelationSources.ts` | reader function and `Record` entry | compiler |
| 21 | `src/clients/qetl/wrappers/createDefaultRegistry.ts` | options field, delegate, `match` arm, construction | compiler |
| 22 | `src/clients/qetl/wrappers/DatasetParquetWrapper/DatasetParquetWrapper.ts` | add the type to the refusing arm | compiler |
| 23 | `src/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch.ts` | registry option if the wrapper needs its source row; a wrapper that acquires CSV reads it through the shared `RelationCsvReader`, passing its `columnTypes` (`source-schema`, typed as `VARCHAR` from the returned CSV header via `readPostgresCsvHeader`, or `inferred`, `SourceWrapper.types.ts`) | compiler (`columnTypes` is required) and the contract test (row 37) |
| 24 | `src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots.ts` | an arm in `_getSnapshotDatasetBlob`: copy a stored parquet when no columns are replaced, converted, or filled (`getLocatedDatasetIds`), or read the rows through the workspace query (any source that keeps no parquet in Storage or has replacements/conversions/location settings) | compiler (exhaustive `match`), `DashboardClient.publishSnapshotSources.test.ts` (`Record` over every source type), and `DashboardClient.publishLocatedSnapshots.test.ts` |
| 25 | `src/views/DataManagerApp/DataImportView/` | connector card or tab and its view | inherent |
| 26 | `DatasetImportForm.types.ts`, `DatasetParseControls.tsx`, `useImportedColumns.ts` | metadata union and controls | inherent |
| 27 | `useSaveDataset.ts`, `makeDatasetImportedPayloadFromSaveResult.ts` | save branch, upload gating | inherent |
| 28 to 33 | `SourceBadge.tsx`, `DatasetSourceIcon.tsx`, `QueryDataSourceSelect.tsx`, `SavedDatasetsView.tsx`, `DatasetNavbar.tsx`, `DatasetMetaView.tsx` | label, icon, group title | compiler |
| 34 | `ResyncDatasetCard.tsx` | an arm only if the type is restored from a local file | inherent, situational |
| 35 | `src/i18n/locales/*/messages.po` | `pnpm i18n:extract` | generated |
| 36 | `getRelationSources.test.ts`, an e2e import spec | pin the reader and the flow | inherent |
| 37 | `src/clients/qetl/wrappers/datasetSourceTypeContract.test.ts` | the source type's contract entry: whether it is live, and for a live source its `columnTypes` and a wrapper built from fakes | compiler (`Record` over every source type), then the shared checks in section 10.3 |
| 38 | `src/views/DataManagerApp/DatasetMetaView/getDatasetRefreshFromSourceType/` | the manual refresh a live source offers, and its menu item in `DatasetActionsMenu.tsx` | compiler (exhaustive `match`) and `getDatasetRefreshFromSourceType.test.ts`, whose expectations are a `Record` over every source type |
| 39 | the edge connector's `previewRelation` | report each column's `dataType`, read from the source's own schema (`ConnectorPreviewColumn`, `Connector.ts`) | compiler (`dataType` is required) |
| 40 | a server route keyed by dataset, for example `connectors`' `/:connectorType/datasets/:datasetId/rows` | check `util__auth_user_may_select_dataset` with the caller's client, then read with the service role through the credential the dataset was imported with, so anyone who can see the dataset can read it | the contract test, and route tests modelled on `ConnectorRoutes/ConnectorRoutes.test.ts` |
| 41 | `tests/e2e/helpers/liveConnectors/LiveConnectorE2eRegistry.ts` | a live source type's `LiveConnectorE2e` adapter | compiler (`Record` over `DatasetRefresh`, row 38), then `live-connector-datasets.spec.ts` |

Not needed: `Dataset/DatasetParsers.ts` (derives from `SourceTypes`), chat schema
code, `assertWorkspaceRelations`, and both cache ports, which are source-type
agnostic.

```mermaid
flowchart TD
  U["Rows 1 and 5: new enum<br/>value, then pnpm<br/>db:gen-types widens the<br/>datasets__source_type#nbsp;union"]
  G["Compiler reports until<br/>handled: rows 9 to 11,<br/>13, 14, 19 to 24,<br/>28 to 33, 37 to 39<br/>and 41"]
  T["Contract tests check every<br/>source type the same way:<br/>publishing, staleness,<br/>refresh, column types and<br/>credential reuse"]
  E["The live connector e2e<br/>spec runs the same UI<br/>flows for every live<br/>source in its registry"]
  U -->|"exhaustive Record or<br/>match on the union"| G
  G --> T
  T --> E
```

_After regenerating types, the compiler lists every guarded site, and the
contract tests then hold the new source type to the same behaviour as every
other. The live connector e2e spec (section 10.3) is the part no compiler
catches, so its registry is keyed by every source type too._

### 10.3 Required tests

Every connector shipped so far broke in the same places: its dataset failed
to publish, its rows never refreshed, its columns were all text, and only the
person who imported it could read it. None of those was caught, because each
connector's tests stopped at import. A new source type must add all of the
following.

**Automatic, once its entries exist (rows 24, 37 and 41):**

- **Publishing:** `DashboardClient.publishSnapshotSources.test.ts` publishes
  a whole-dataset slice of every source type and checks where its rows come
  from.
- **Staleness:** `datasetSourceTypeContract.test.ts` checks that a live
  source's acquired rows carry `GlobalAppConfig.timing.liveRelationMaxAgeMs`.
- **Refresh:** `getDatasetRefreshFromSourceType.test.ts` checks which manual
  refresh every source type offers.
- **Column types:** the contract test also checks that its wrapper passes the
  `columnTypes` its contract declares to the CSV reader. A `source-schema`
  source must also store `detectedDataType: "VARCHAR"` and the type its
  schema declared, as `savePostgresTableDataset` does, so relation loading
  casts it; `getColumnReplacementsFromColumns.executed.test.ts` shows that
  cast landing in a real DuckDB.
- **Credential reuse:** the contract test also checks that a live source reads its
  rows through a server route keyed by the dataset, with only the caller's
  session, never a third-party token in the browser.
- **The UI flows, end to end:** `tests/e2e/live-connector-datasets.spec.ts`
  runs the same six checks for every live source in
  `LiveConnectorE2eRegistry`, each through the UI: a whole-number and a date
  column arrive as numbers and dates, both in the stored types and in DuckDB;
  a refresh shows an edited source row, in the data preview and in the
  summary; a member other than the importer reads its rows through the
  dataset's own route; a dashboard widget renders its rows; and a dashboard
  published with a whole-dataset slice, and with a queried one, shows a
  member the published rows after the source changes, without reading the
  source. The registry is keyed by `DatasetRefresh`, the manual refresh
  `getDatasetRefreshFromSourceType` offers (row 38), so a new source type
  that offers one fails to compile until it has an adapter.

**Written for the connector:**

- Route tests for its dataset-keyed route: a caller who may not see the
  dataset gets a 403 before anything is read with the service role, and an
  allowed caller reads through the stored credential.
- Its `LiveConnectorE2e` adapter, next to
  `tests/e2e/helpers/liveConnectors/postgresTableLiveConnectorE2e.ts`: seed
  its account or connection, stub its boundary at the browser (its own
  dataset-keyed route, plus any third-party endpoint the browser calls
  during import), and drive its import form to a saved dataset. Serve
  `LiveSourceTable`'s rows, and keep serving whatever `setSourceRows` last
  set. The six checks above then run for it with no new spec.
- An import spec for anything particular to its import form, such as
  `postgres-connector-import.spec.ts`'s schema-grouped picker. Tag a spec
  `@third-party` only when it reaches a real external service
  (`docs/rules/e2e-testing.md`).

## 11. Adding a new relation kind

Only do this if the new thing cannot be a dataset row. The edge of the system
absorbs it: `RelationRef.types.ts`, `TABLE_NAME_PREFIX_BY_KIND` and
`toTableName` in `RelationRefModule.ts`, and `_PROBE_REF_BY_KIND` in
`RelationRegistry.ts` (all compiler-checked). Everything after that assumes
datasets and needs new branches: `IQueryMediator.getQueryDependencies`,
`_getExpandedQueryDependencies` (drops non-dataset refs),
`probeRelationCache`, `probeStorageRelationCache`, `_toDatasetCacheKey`,
`_readStorageCacheHit`, `getRelationSources`, `fetchRelationBytes`,
`loadRelationBytes`, `assertWorkspaceRelations`,
`LocalPublicDatasetRelationCache`, the analyzer's `UUID_REGEX` (ids must be
version 1 to 5 UUIDs), the ownership maps in `DatasetDuckDbCoordinator`, the
`QueryDataSource` union with `makeRelationRefFromQueryDataSource`, and the chat
helpers `SqlTableAlias` and `matchOfflineDatasetTable`.

## 12. Testing: commands and what each suite pins

**Executed tests** run real SQL in Node DuckDB (`@duckdb/node-api`) through
[`withDuckDb`](../../tests/integration/queries/executedDuckDb.ts), which guarantees the
instance is closed. They match `**/*.executed.test.ts` and run under
`vitest.executed.config.ts` (Node environment, not jsdom):

```bash
pnpm test:executed
```

Everything else runs under the default jsdom project:

```bash
pnpm vitest run src/clients/qetl src/clients/DuckDbClient src/clients/__tests__ src/clients/datasets/GeocodedAddressClient src/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding.test.ts src/clients/dashboards/DashboardClient src/lib/sql src/lib/datasetLocations src/lib/dataDictionaries src/clients/google/GoogleDriveClient src/clients/storage src/clients/queries src/views/DataManagerApp/ApplyDictionariesView src/components/dataDictionaries/CodeListPopover src/hooks/auth/useAuth.test.tsx shared/models/relations shared/connectors/open-data supabase/functions/open-data supabase/functions/connectors
```

| Behaviour | Pinned by |
| --- | --- |
| Storage probe precedes dataset reads; cached Sheets are not re-acquired | `QueryMediator/__tests__/relationCacheOrdering.test.ts` |
| Subset hits, wider misses, `growFrom`, `CREATE TABLE AS` overrides | `QueryMediator/__tests__/relationCacheProjection.test.ts` |
| Source-row reads per source type | `QueryMediator/__tests__/getRelationSources.test.ts` |
| Lease reuse for nested virtual queries | `QueryMediator/QueryMediator.coordination.test.ts` |
| Concepts load after their datasets | `QueryMediator/__tests__/QueryMediator.concepts.test.ts` |
| Column inference shapes and needed-header mapping (including bound location outputs) | `getNeededColumnsFromQuery.test.ts`, `getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded.test.ts` |
| Membership before every query; public-owned tables dropped first; `collectAddressChains` session entry | `WorkspaceQuerySession/WorkspaceQuerySession.membership.test.ts`, `WorkspaceQuerySession.coordination.test.ts`, `WorkspaceQuerySession/__tests__/WorkspaceQuerySession.collectAddressChains.test.ts` |
| Snapshot allowlist, client cache, revision races | `PublicQuerySession/__tests__/*.test.ts` |
| Probe, supersede, evict, quota retry, principal refusal | `DexieRelationCache.test.ts`, `LocalPublicDatasetRelationCache.test.ts` |
| Lock order, nesting, release on throw, no-locks fallback | `DatasetDuckDbCoordinator.test.ts` |
| Leases across loads, poisoning, public versus workspace reads | `DuckDbClient/__tests__/*.test.ts` |
| Analyzer verdicts and private `ava_geo_` lookup boundary | `DuckDbSqlAnalyzer/__tests__/DuckDbSqlAnalyzer.reads.test.ts`, `DuckDbSqlAnalyzer.mutationsAndViews.test.ts`, `DuckDbSqlAnalyzer.privateLookupBoundary.test.ts`, `DuckDbSqlAnalyzer.privateLookupBoundary.modifiersAndIntrospection.test.ts`, `DuckDbClient/__tests__/DuckDbClient.privateLookupBoundary.test.ts`, `DuckDbClient.privateLookupBoundary.modifiersAndIntrospection.test.ts`, `shared/models/relations/RelationRef/RelationRef.test.ts` |
| Location lookup lifecycle, CSV staging, physical header checks, and `ParquetLoadContext` | `DuckDbClient/locationLookupLifecycle/locationLookupLifecycle.test.ts`, `DuckDbClient/ParquetLoadContext/ParquetLoadContext.test.ts`, `DuckDbClient/readStoredHeaders/readStoredHeaders.test.ts`, `DuckDbClient/readDistinctAddresses/readDistinctAddresses.test.ts`, `DuckDbClient/__tests__/DuckDbClient.locationLookupLoad.test.ts`, `DuckDbClient.locationLookupTransitions.test.ts`, `DuckDbClient.locationHeaderCoverage.test.ts` |
| Executed Node DuckDB location joins, projections, CSV round-trip, key parity, refresh, virtual TTL, and Postgres fallback | `src/clients/DuckDbClient/LocationJoinSql/__tests__/LocationJoinSql.lookupAndJoin.executed.test.ts`, `LocationJoinSql.projections.executed.test.ts`, `LocationJoinSql.csvRoundTrip.executed.test.ts`, `src/clients/DuckDbClient/AddressChainSql/AddressChainSql.executed.test.ts`, `src/clients/__tests__/locationJoinKeys.integration.executed.test.ts`, `src/clients/__tests__/locationRefresh.integration.executed.test.ts`, `src/clients/__tests__/postgresLocationFallback.integration.executed.test.ts` |
| Platform readiness, keyset page validation, row constraints, and transient transport classification | `GeocodedAddressClient/__tests__/GeocodedAddressClient.platformReadiness.test.ts`, `GeocodedAddressClient.pageValidation.test.ts`, `GeocodedAddressClient.rowConstraints.test.ts`, `GeocodedAddressClient.transientTransport.test.ts` |
| Location catalog snapshots, scope revocation, physical cleanup, auth transitions, and fallback | `CatalogReads/__tests__/CatalogReads.test.ts`, `CatalogReads.readDatasetColumns.test.ts`, `CatalogReads/LocationSnapshots/LocationSnapshots.test.ts`, `CatalogReads/LocationReadScope/__tests__/LocationReadScope.authAndScope.test.ts`, `LocationReadScope.physicalInvalidation.test.ts`, `LocationReadScope.cleanupEdgeCases.test.ts`, `CatalogReads/__tests__/locationScope.integration.test.ts`, `locationScope.revocationIsolation.integration.test.ts`, `src/clients/__tests__/locationCatalog*.integration.test.ts`, `src/hooks/auth/useAuth.test.tsx` |
| Located views on load, physical coverage, projection reload, late account revocation, and unbound fallback | `datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns.test.ts`, `datasetLocations/LocationLookup/LocationLookup.test.ts`, `datasetLocations/LocationProjectionKey/LocationProjectionKey.test.ts`, `datasetLocations/loadDatasetLocations/__tests__/*.test.ts`, `QueryMediator/__tests__/locationColumnsOnLoad.*.test.ts`, `locationProjectionReload.integration.test.ts`, `locationUnboundColumnsFallback.integration.test.ts`, `locationLateAccountChange.*.test.ts`, `QueryMediator/__tests__/probeRelationCache.test.ts`, `src/lib/dataDictionaries/loadColumnReplacements/__tests__/loadColumnReplacements.locations.test.ts` |
| Saved query reuse, obsolete attempts, and commit order | `relationLoading/virtualLocationSources.test.ts`, `QueryAttempt/QueryAttempt.test.ts`, `QueryMediator/__tests__/probeRelationCache.virtualSources.test.ts`, `QueryMediator.virtualConceptCache.sources.test.ts`, `locationSnapshotConsumption.savedQueries.integration.test.ts`, `DexieRelationCache.sources.test.ts`, `src/clients/__tests__/locationRefreshVirtualSources.integration.executed.test.ts`, `locationRefreshRawRows.integration.executed.test.ts`, `dashboardLocatedPublicationSourceChange.integration.executed.test.ts` |
| A publish that stops when access to a dataset its maps read, or to a source of a charted saved query, ends | `src/clients/__tests__/dashboardLocatedPublicationMapAccess.integration.executed.test.ts`, `dashboardLocatedPublicationChartAccess.integration.executed.test.ts` |
| A Refresh that starts while a query reads the dataset | `src/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows.test.ts`, `__tests__/clearCachedDatasetRows.integration.executed.test.ts` |
| Authorized address-chain collection, leasing, totals, selection, and TOCTOU guards | `datasetLocations/collectAddressChains/__tests__/collectAddressChains.leasing.test.ts`, `collectAddressChains.lifecycle.test.ts`, `collectAddressChains.policy.test.ts`, `collectAddressChains.selection.test.ts`, `collectAddressChains.toctouAndErrors.test.ts`, `collectAddressChains.totals.test.ts`, `QueryMediator/__tests__/QueryMediator.collectAddressChains.test.ts` |
| Cold Postgres CSV header typing and edge physical column projection | `QueryMediator/relationLoading/readRelationCsv/readRelationCsv.test.ts`, `supabase/functions/connectors/postgres/createPostgresConnector/__tests__/datasetRelation.test.ts`, `datasetRelationErrors.test.ts`, `supabase/functions/connectors/ConnectorRoutes/ConnectorRoutes.test.ts` |
| Stored-column readers: upload reconciliation, located dashboard snapshots, dictionary target filtering, and scope-guarded `ava_raw_` reads | `src/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns.test.ts`, `src/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard.test.ts`, `src/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding.test.ts`, `src/clients/dashboards/DashboardClient/__tests__/DashboardClient.getLocatedDatasetIds.test.ts`, `DashboardClient.publishLocatedSnapshots.test.ts`, `src/views/DataManagerApp/ApplyDictionariesView/getDictionaryTargetColumns/getDictionaryTargetColumns.test.ts`, `ApplyDictionariesView/__tests__/applyDictionariesRawReads.integration.test.tsx`, `ApplyDictionariesView/useApplyDictionariesData.test.tsx`, `useDatasetProfiles.test.ts`, `usePreviewRows.test.ts`, `useUnmatchedValues.test.ts`, `src/components/dataDictionaries/CodeListPopover/__tests__/unlabeledValueCountGating.integration.test.tsx`, `unlabeledValueCountScope.integration.test.tsx` |
| Concept view grain and value pickers in real DuckDB | `src/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql.executed.test.ts`, `src/clients/qetl/QueryMediator/conceptRelation/buildAttributeValueSql/buildAttributeValueSql.executed.test.ts`, `src/clients/qetl/QueryMediator/conceptRelation/__tests__/conceptAttributeColumns.integration.executed.test.ts` |
| Sheets CSV read through a real DuckDB reader | `acquireGoogleSheetRelation.executed.test.ts` |
| CKAN resource selection and refusals | `shared/connectors/open-data/*.test.ts`, `statusFromOpenDataFailure.test.ts` |

Mediator tests use `createInMemoryRelationCache` instead of Dexie.
`projectParquetBlob.executed.test.ts` restates the projection SQL by hand and
does not call `projectParquetBlob`. No e2e test views a public dashboard while
signed out.

## 13. Known limitations and open gaps (as of 2026-12-29)

Status labels: **verified** means reproduced by running code; **by reading**
means traced through the source but not run.

| Gap | Status | Where |
| --- | --- | --- |
| No version token: `sourceVersion` is always `undefined` in the storage key, the acquired `sourceVersion` is dropped, and `readFreshness` has no caller. Live sources (Sheets, Postgres) are re-acquired once their max age passes, and a virtual dataset is keyed by its SQL and goes stale with its dependencies, but a CKAN republish is never seen, and a virtual dataset's SQL is read from the persisted query cache, so another session's edit is seen once that cache entry is refetched | by reading | `relationLoading/RelationLoading.ts`, `getVirtualRelationDefinitions.ts` |
| No pushdown and no capability-driven planning | by reading | `QueryMediator.ts` TODO |
| Eviction only on `QuotaExceededError`; no byte budget | by reading | both cache adapters |
| Every workspace query locks every workspace dataset, so top-level queries in one workspace serialize across tabs | by reading | `WorkspaceQuerySession.ts`, `queryRunner.ts` |
| Public sessions cannot plan or build concepts, so `concept_<uuid>` fails as a missing table unless a workspace query in the same tab left that view behind (step 14's public checks cover dataset relations only); they depend on the out-of-band preload in `useEnsurePublishedDashboardDatasets` and cannot acquire | by reading | `PublicQuerySession.ts`, `duckDbRawQuery.ts` |
| A nested virtual-dataset query that names a concept its outer query did not plan is refused for an insufficient lease | documented in code | `_getLeaseNames` in `queryRunner.ts` |
| In a single-dataset statement, column inference collects a table alias written without `AS` and a typed literal's keyword (`TIMESTAMP`, `DATE`, `INTERVAL`) as column names. The load keeps only requested names that are real columns of the Parquet file, matched without regard to case, so such a name no longer fails the query. When it equals a real column's name (`DATE` over a `date` column), that column is loaded too: wider than needed, but correct | by reading | `getNeededColumnsFromQuery.ts`, `projectParquetBlob.ts` |
| A statement that names two or more datasets and uses any name not qualified by a dataset id (a bare column, a table alias, a CTE name, a struct field chain, a dataset id used as a whole row), or any statement with a `NATURAL` join, loads every column of every dataset it names. Correct, but wider than needed | verified | `getNeededColumnsFromQuery.ts` |
| The analyzer refuses `EXTRACT(part FROM column)` as `uninspectable-source` | verified | `duckDbSqlSources.ts` |
| A CKAN resource in Parquet format is wrapped in an untyped Blob and fails `registerParquetFile` when the query needs all columns; the bad entry is cached first. Latent: in-repo registrations are CSV and XLSX | by reading | `DatasetParquetWrapper.ts` |
| The sidecar is never cleared; a stale narrow entry can make a public query reload a snapshot table and then fail the ownership check | by reading | `QueryableRelationColumns.ts` |
| Snapshot publishing of an `all_columns` slice fails over API-backed open data without a ready `LocalDataset` row (no `.parquet` canonical URL exists) when the dataset has no replacements, conversions, or location settings. Google Sheets, Postgres tables, and any uploaded or open-data dataset with renamed, cast, converted, or located columns (`getLocatedDatasetIds`) route through `WorkspaceQuerySession.runQuery` (`returnType: "parquet"`) so published snapshots materialize their query-facing columns | verified | `dashboardPublishSnapshots.ts`, `getLocatedDatasetIds.ts`, `LocalPublicDatasetRawDataClient.ts` |
| `extractReferencedRelations`, `buildCsvFromDatastoreRecords`, `RelationRegistry.resolveAll` and `wrappers` have no production caller | by reading | as named |
| Concept attributes mapped from two datasets read only the first mapping | by reading | `makeConceptAttributeColumnsFromMetadata.ts` |
| On a bare `dropTableViewAndFile` without reload, `dropTrackedLocationLookup` drops `ava_rows_<id>` before `ava_geo_<id>` for joined datasets, while `ava_raw_<id>` (and `ava_rows_<id>` on unjoined datasets) outlives its dataset until reload | verified | `duckDbTableIntrospection.ts`, `locationLookupLifecycle.ts`, `duckDbParquetLoad.ts` |
| Full distinct-set and found-location memory cost: `readDistinctAddresses`, `readAllFoundLocations`, and `LocationLookup.buildCsvText` hold every distinct non-blank address and found location in browser JS memory, and `collectAddressChains` applies `limit` only after computing full totals | verified | `readDistinctAddresses.ts`, `readAllFoundLocations.ts`, `LocationLookup.ts`, `buildCollectAddressChainsResult.ts` |
| A virtual dataset's rows are reused only after every location source behind them is verified, and stored only by a query that is still current when it finishes (see "Attempts" in section 4). What remains: an edit made elsewhere is seen once the location answers go stale or are invalidated; those answers never persist, so after a cold start offline no virtual copy can be verified. An ordinary read rebuilds an unverifiable copy, or one stored without sources, from raw bytes, and offline that rebuild has no locations. A saved query that names a concept cannot be rebuilt by an ordinary read until the concept lease limitation above is fixed, so it is refused. If the raw bytes are missing offline, the query fails | verified | `virtualLocationSources.ts`, `settleQueryAttempt.ts`, `locationRefreshVirtualSources.integration.executed.test.ts` |
| Database-side dictionary apply RPCs (`rpc_dataset_columns__apply_dictionaries`, `rpc_dataset_columns__apply_dictionaries_as_linked_dataset`, `rpc_dataset_columns__reapply_dictionary`) do not reject bound location output columns in SQL; filtering is enforced at the app layer (`getDictionaryTargetColumns` / `getStoredDatasetColumns`) while `loadColumnReplacements` ignores bound outputs on load | by reading | `supabase/schemas/51.rpc_dataset_columns__apply_dictionaries.sql`, `getDictionaryTargetColumns.ts` |
| Located Postgres datasets require compatible edge (`getPostgresDatasetRelation` omitting bound output IDs and dictionary copies) and web (`readPostgresCsvHeader` typing Postgres CSV from the returned header) versions; mixed deployments fail on remote column selection or CSV column-count mismatch | verified | `getPostgresDatasetRelation.ts`, `readRelationCsv.ts`, `postgresLocationFallback.integration.executed.test.ts` |
| Web location catalog snapshots are memory-only (`meta: { persist: false }`), so reloading or revoking scope while offline clears them and degrades located datasets to unjoined stored columns until online again | verified | `AvandarQueryClientProvider.tsx`, `catalogReadsExecutors.ts` |
| `LocationReadScope` revocation drops run asynchronously once active DuckDB leases yield; while a drop is pending or if a drop fails, the table remains marked invalid and `reloadRequired` until a subsequent reload or drop succeeds | verified | `locationPhysicalInvalidation.ts`, `locationLookupLifecycle.ts` |
| Planned and absent: the 14-day offline authorization window, sorted materialization by entity key, publish-time concept materialization | by reading | design specs below |

## 14. Related documents

- [Finding locations from addresses](./geocoding-architecture.md) for the
  location data model, RPCs, `GeocodedAddressClient`, `collectAddressChains`,
  and location-specific limitations.

- Design specs, which describe intent rather than the code as built:
  [Postgres connector](../archive/2026-10-13-qetl-postgres-connector-design/2026-10-13-qetl-postgres-connector-design.md)
  (also the worked example behind section 10.1/10.2 above).
  Older QETL specs (relation registry, relation cache, concept relations,
  Google Sheets, open data APIs, column projection, and the decisions log)
  have been pruned from the archive.
- [Adding a new dataset source type](../adding-new-data-source-types.md) covers the
  non-QETL layers but is stale: it names eleven paths that no longer exist
  (including `src/clients/qetl/QetlClient.ts`,
  `src/clients/qetl/WorkspaceQetlClient.ts`,
  `src/clients/dashboards/DashboardClient.ts`, and `seed/SeedConfig.ts`),
  describes QETL as "Dice extractors", and omits rows 6, 7, 11, 16 to 23, 29,
  31 and 35 of section 10. Prefer section 10 for anything it covers.
- [Chat SQL table aliases](../chat-sql-table-aliases.md) for how chat names
  relations in prompts.
- Patterns referenced: G. Wiederhold, "Mediators in the architecture of future
  information systems," *Computer*, 1992,
  https://doi.org/10.1109/2.121508; J. W. Havender, "Avoiding deadlock in
  multitasking systems," *IBM Systems Journal*, 1968,
  https://doi.org/10.1147/sj.72.0074; J. H. Saltzer and M. D. Schroeder, "The
  protection of information in computer systems," *Proc. IEEE*, 1975,
  https://doi.org/10.1109/PROC.1975.9939.
