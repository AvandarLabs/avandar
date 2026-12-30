# QETL architecture

This is the reference for Avandar's in-browser query engine (QETL): what each
part does, which rules must hold, and how to extend it. It is written for
engineers and agents changing code under `src/clients/qetl/`,
`src/clients/DuckDbClient/`, `src/lib/sql/`, `shared/models/relations/`, or a
connector. When the code and this file disagree, fix one of them in the same
change. Facts are as of 2026-10-09 (`develop` at `af6e201ed`); section 13
lists the gaps known on that date.

## 1. What QETL is

QETL ("Query, Extract, Transform, Load") answers SQL inside the browser without
an upfront ETL step. When a query first names a relation, the engine fetches
that relation's rows from its source, converts them to Parquet, keeps a copy in
IndexedDB, and loads it into an in-browser DuckDB-WASM database where the
query runs. It is named after Baldacci et al.'s on-demand ETL paradigm, which
fetches facts from non-owned providers only when an OLAP query needs them and
reuses what was already loaded ([Baldacci et al., 2017](https://doi.org/10.1016/j.datak.2017.09.002)).

What QETL does today: for each relation a SQL statement names,
it makes sure that relation is a DuckDB table holding at least the columns the
statement needs, then runs the statement unchanged. It does not decompose
queries, push work down to sources, or plan by OLAP shape.

Every caller reaches it through one of two entry points:

- `runStructuredQueryWithMetadata`
  ([source](../../src/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata.ts)),
  used by the Data Explorer, chat-generated SQL, dashboard blocks, and GIS
  layers. It picks the session from an `auth` discriminant.
- `WorkspaceQuerySession.runQuery` called directly, used by dataset previews and
  summaries, case-type sync, GIS, and dashboard snapshot publishing.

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
| mediator | The module built by `QueryMediatorFactory`; its only method is `runQuery`, implemented in `queryRunner.ts` |
| principal key | `w:<workspaceId>:<userId>` or `p:<bucket>:<dashboardId>:<percent-encoded revision>`; scopes the storage tier |
| wrapper | A `SourceWrapper`: adapts one kind of source to "give me this relation as Parquet" ([SourceWrapper.types.ts](../../shared/models/relations/SourceWrapper/SourceWrapper.types.ts)) |
| capability | A `RelationCapabilities` record a wrapper declares (pushdown, freshness signal, row ceilings, quota). Declarative only today |
| registry | `RelationRegistry`: one wrapper per relation kind, built per fetch |
| acquire | `SourceWrapper.acquire`: fetch a relation's rows from its source |
| queryable tier | The DuckDB catalog itself: a dataset is cached if its table or view exists |
| sidecar | The module-level map in `QueryableRelationColumns.ts` recording which columns each DuckDB table was loaded with |
| storage tier | IndexedDB behind `RelationCachePort`: `DexieRelationCache` (workspace) or `LocalPublicDatasetRelationCache` (public) |
| `growFrom` | On a storage miss, the narrower live entry for the same relation, whose columns are added to the next acquisition |
| lease | `DatasetDuckDbLease`: an unforgeable token proving the holder runs inside a coordinated operation for a set of names. No expiry |
| lease name | A dataset id or a concept spine table name that an operation must hold a lock for |
| owner | The published snapshot (`bucket`, `dashboardId`, `snapshotRevision`) recorded as owning a bare DuckDB table |
| invalid table | A table a mutation or a drop has touched; nobody may read it until a complete reload |
| poisoning | Marking a table invalid before a mutating statement runs |
| spine | `concept_<id>__individuals`: a one-column `VARCHAR` table of a concept's `external_id` values |
| `ava_rows_<id>` | A second view over a dataset's Parquet file that adds `file_row_number` |
| `ava_raw_<id>` | A third view over a dataset's Parquet file with its renames and casts but none of its conversions: the values as stored, which profiling and the apply flow read |
| trusted internal SQL | SQL the DuckDB client or QETL builds itself (loaders, CSV sniffing, projection, concept views), marked with the `TRUSTED_INTERNAL_SQL` symbol so `runRawQuery` accepts it when the analyzer's only objection is a source it cannot inspect (`uninspectable-source`) |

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
  I -->|"write storage tier,<br/>then load"| J
```

_Apart from the workspace session's per-call membership check, sessions differ
only in the policy object they hand the mediator; everything from the analyzer
down is shared code._

Related diagrams in this file: the probe order (section 6), table ownership
states (section 7), and connector touch points (section 10).

## 4. The fourteen steps of the per-query pipeline

All steps are called from
[`queryRunner.ts`](../../src/clients/qetl/QueryMediator/queryRunner.ts); the links
point at the file that implements a step when it lives elsewhere. Steps 1 to 3
run before any lock; steps 4 to 14 run inside one coordinated operation.

1. **`getQueryDependencies`** (session policy). Workspace:
   `assertWorkspaceRelations` refuses any dataset outside the workspace. Public:
   intersects the SQL's references with the snapshot's dataset list.
2. **`planConceptRelations`** (workspace session only). Reads attributes,
   mappings, dataset columns, and individuals for each `concept_<uuid>` the SQL
   names (only the named records when the caller passes
   `conceptSpineRestrictions`); returns `[]` with no read when there is none
   ([getConceptRelationPlansFromSql.ts](../../src/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql.ts)).
   A session without this hook refuses a non-empty `conceptSpineRestrictions`
   (`queryRunner.ts`).
3. **`_getExpandedQueryDependencies`**. Adds each concept's contributing
   datasets, sorted and de-duplicated (`expandRelationRefs`).
4. **`runCoordinatedDatasetDuckDbOperation`**. Takes the lease on
   `getDuckDbLeaseDatasetIds` (workspace: every workspace dataset; public: every
   snapshot dataset) plus each planned spine name. A caller that already holds
   a lease only proves coverage
   ([DatasetDuckDbCoordinator.ts](../../src/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator.ts)).
5. **`prepareDuckDbDatasets`** (session policy). Workspace: drop any table that
   a snapshot owns or that is invalid. Public: assert every table is owned by
   this snapshot.
6. **`_getNeededParquetColumnsForQuery`**. Infers needed columns
   (`getNeededColumnsFromQuery`), applies caller overrides
   (`neededColumnsByDatasetId`), and maps names to Parquet headers
   (`getParquetColumnNamesFromNeeded`).
7. **`_readQueryCatalog`** (`queryRunner.ts`). In a `catalog` session that
   names a dataset, reads each dataset's replacements and projection key with
   `loadColumnReplacements`: every column, the convert bindings, and the live
   code lists they use. A failed columns read is logged and leaves those
   datasets with no replacements and no key, so the query still runs and a
   loaded view keeps being served; a view loaded then is recorded with the
   `UNREAD_PROJECTION_KEY` sentinel, so the first successful read rebuilds it.
   It also reads each virtual dataset's definition
   (`getVirtualRelationDefinitions`), which step 9 probes the storage tier
   under. A `stored` session, and a query that names no dataset, read nothing.
8. **`probeRelationCache`**. Datasets DuckDB cannot serve: absent, present
   with a sidecar set that does not cover the need, stale, or built with
   another projection key than step 7 read
   ([getRelationSources.ts](../../src/clients/qetl/QueryMediator/getRelationSources.ts)).
9. **`probeStorageRelationCache`**. Probes the session's port for the rest,
   reads hit payloads, and returns `growFrom` for misses
   ([RelationLoading.ts](../../src/clients/qetl/QueryMediator/relationLoading/RelationLoading.ts)).
10. **`getRelationSources`**. Reads `datasets` rows and per-type source rows
    for uncached ids. Skipped when nothing is uncached.
11. **`fetchRelationBytes`** (`RelationLoading.ts`). Builds a registry, then for
    each source in order calls `acquire` with the needed set plus `growFrom`,
    and, when that set is a finite column list, projects the result with
    `projectParquetBlob`. Sequential on purpose.
12. **`loadRelationBytes`** (`RelationLoading.ts`). Writes new bytes to the
    storage tier (failures are logged and ignored), then `loadParquet` for every
    relation with the replacements step 7 read (renames, casts, and dictionary
    conversions), narrowed to the loaded columns, and records the sidecar with
    the projection key. It reads no catalog itself.
13. **`loadConceptRelations`**. Builds each concept's spine, then its view.
14. **`DuckDbClient.runRawQuery`**. Re-analyzes the caller's SQL, proves the
    lease covers it, asserts workspace validity or snapshot ownership, poisons
    mutated tables, and executes; `returnType: "parquet"` exports through a
    temporary view and `COPY`.

A virtual dataset is acquired at step 11 by running its defining SQL through the
same `runQuery` with the outer lease (`runParquetQuery` in
`_createRegistryForFetch`). The nested query repeats steps 1 to 14 without
taking locks, and without the outer statement's `conceptSpineRestrictions`,
because its parquet bytes are cached without them.

**Progress.** A caller may pass `onRelationFetched` to `runQuery`. It is
called at least once for each dataset the query loads, as soon as its
relation is in hand: after step 8 for one the queryable tier serves, after
step 9 for a storage tier hit, and after each source's bytes arrive in step
11. A virtual dataset's nested query receives the same callback, so its
sources report too, and a dataset is reported again by a nested query that
reads the same dataset. A caller that counts progress counts each dataset it
asked about once, and ignores the rest. A listener that throws is logged and
ignored, so it cannot fail the query. A crosswalk's combined preview uses it
to say how many of its datasets are read.

## 5. Components, their paths, and their dependencies

| Unit | Path | Responsibility | Depends on |
| --- | --- | --- | --- |
| Entry point | [`src/clients/queries/runStructuredQuery/`](../../src/clients/queries/runStructuredQuery) | Route raw or compiled SQL to a session by `auth` | sessions, `selectSqlToExecute` (in `src/views/`) |
| Workspace session | [`src/clients/qetl/WorkspaceQuerySession/`](../../src/clients/qetl/WorkspaceQuerySession) | Membership check per call; workspace policy; one mediator per workspace and user | authorization, analyzer, `DexieRelationCache`, CRUD clients |
| Public session | [`src/clients/qetl/PublicQuerySession/`](../../src/clients/qetl/PublicQuerySession) | Snapshot policy; one mediator per dashboard, visibility, revision | analyzer, `LocalPublicDatasetRelationCache`, `PublicDatasetParquetStorageClient` |
| Authorization | [`src/clients/qetl/assertWorkspaceMembership/`](../../src/clients/qetl/assertWorkspaceMembership), [`assertWorkspaceRelations/`](../../src/clients/qetl/assertWorkspaceRelations) | Principal check and per-relation check, both fail closed | `AuthClient`, `WorkspaceClient`, `DatasetClient` |
| Mediator | [`src/clients/qetl/QueryMediator/`](../../src/clients/qetl/QueryMediator) | The pipeline of section 4 | everything below |
| Column inference | `QueryMediator/getNeededColumnsFromQuery/`, `getParquetColumnNamesFromNeeded/`, `QueryableRelationColumns/` | Infer and map needed columns; the sidecar | analyzer tokens |
| Concepts | `QueryMediator/conceptRelation/` | Plan, spine, view | ontology CRUD clients, `DuckDbClient` |
| Registry | [`src/clients/qetl/RelationRegistry/`](../../src/clients/qetl/RelationRegistry) | One wrapper per kind; registration checks | wrapper types |
| Wrappers | [`src/clients/qetl/wrappers/`](../../src/clients/qetl/wrappers) | `createDefaultRegistry` (dataset dispatcher on `sourceType`), Parquet, virtual, Sheets, and Postgres wrappers | connector clients, CRUD clients |
| Cache adapters | [`src/clients/qetl/RelationCache/`](../../src/clients/qetl/RelationCache) | Workspace and public `RelationCachePort` implementations | `AvaDexie`, relation key helpers |
| Relation models | [`shared/models/relations/`](../../shared/models/relations) | `RelationRef`, capabilities, schema, wrapper types, cache key and port | none in `src/` (Deno-reachable) |
| SQL analyzer | [`src/lib/sql/DuckDbSqlAnalyzer/`](../../src/lib/sql/DuckDbSqlAnalyzer) | Fail-closed read, mutating, or unsafe verdict with the relations involved | `RelationRef`, `duckDbSqlText` |
| DuckDB client | [`src/clients/DuckDbClient/`](../../src/clients/DuckDbClient) | Facade over connection, load, query, export units; coordinator | analyzer, `@duckdb/duckdb-wasm` |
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

**Queryable tier.** Presence in `information_schema.tables` plus the sidecar.
It has no principal; it is protected by authorization (step 1), the lease check
(step 14), and ownership (section 7). A tab reload empties it. The sidecar also
records the projection key each view was built with (`getProjectionKey` over
the dataset's renames, casts, and dictionary conversions, read by
`loadColumnReplacements`). A workspace query whose key differs treats the
table as a miss, so the storage tier serves the same bytes and the view is
rebuilt: a relabeled code list reaches the next query without a cache clear.
A table the sidecar never recorded, such as one an upload's transcode loaded,
holds the dataset as stored, so it is current only while the key asks for no
renames, casts, or conversions.
A `stored` session passes no keys and never reads the catalog.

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
rows are. A source's Refresh also evicts the linked datasets that read it.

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
definition.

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
  `runRawQuery`, and `runStructuredQuery` either take a fresh lease or check that
  a provided one covers every name they touch, and throw
  `DuckDB operation received an insufficient dataset lease` otherwise.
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

- **Loading.** `loadParquetIntoDuckDb` drops the table, registers the blob as a
  `BROWSER_FILEREADER` file handle (byte-range reads, no copy into the WASM
  heap), reads each ordered conversion's kept values from the file, and creates the dataset view plus its `ava_rows_<id>` and `ava_raw_<id>` views.
  `registerParquetFile` rejects a blob whose type is not
  `application/vnd.apache.parquet`.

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
| Acquisitions in one query run sequentially | A virtual dataset's nested query loads tables the next acquisition may read | `fetchRelationBytes` in `RelationLoading.ts` |
| Datasets load before concept views, spines before views | DuckDB binds a view's sources at `CREATE VIEW` time | `_runLeasedQuery`, `loadConceptRelations` |
| Column renames apply only to columns the loaded file holds | `SELECT * EXCLUDE (...)` fails on a projected-away column | `_isColumnInLoadedRelation` in `RelationLoading.ts` |
| A dataset's table name is its bare UUID; every other kind has a prefix, tried longest first | Stored dashboard SQL, virtual dataset SQL, and `?sql=` URLs must keep resolving | `RelationRefModule.ts` |
| `RelationRef.fromTableName` must not resolve internal names (`concept_<id>__individuals`, `ava_rows_`, `ava_raw_`, `ava_proj_`, `ava_staging_individuals_`) | A resolved name would be authorized and loaded as a relation; the analyzer instead maps `ava_rows_<id>` and `ava_raw_<id>` to a read of dataset `<id>` on purpose and treats staging tables as reading nothing | `RelationRefModule.ts`, `duckDbSqlText.ts`, `duckDbSqlSources.ts`, `loadConceptSpine.ts` |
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
| 23 | `src/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch.ts` | registry option if the wrapper needs its source row; a wrapper that acquires CSV reads it through the shared `RelationCsvReader`, passing its `columnTypes` (`source-schema` or `inferred`, `SourceWrapper.types.ts`) | compiler (`columnTypes` is required) and the contract test (row 37) |
| 24 | `src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots.ts` | an arm in `_getSnapshotDatasetBlob`: copy a stored parquet, or read the rows through the workspace query (any source that keeps no parquet in Storage) | compiler (exhaustive `match`) and `DashboardClient.publishSnapshotSources.test.ts`, whose expectations are a `Record` over every source type |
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
| 42 | `tests/e2e/helpers/datasetTypes/DatasetTypeRegistry.ts` | every source type has a saved dataset UI adapter | compiler (exhaustive Record over DatasetSource.SourceType), then `dataset-source-types.spec.ts` |

Not needed: `Dataset/DatasetParsers.ts` (derives from `SourceTypes`), chat schema
code, `assertWorkspaceRelations`, and both cache ports, which are source-type
agnostic.

```mermaid
flowchart TD
  U["Rows 1 and 5: new enum<br/>value, then pnpm<br/>db:gen-types widens the<br/>datasets__source_type#nbsp;union"]
  G["Compiler reports until<br/>handled: rows 9 to 11,<br/>13, 14, 19 to 24,<br/>28 to 33, 37 to 39,<br/>41 and 42"]
  T["Contract tests check every<br/>source type the same way:<br/>publishing, staleness,<br/>refresh, column types and<br/>credential reuse"]
  E["The live connector e2e<br/>spec runs the same UI<br/>flows for every live<br/>source in its registry"]
  U -->|"exhaustive Record or<br/>match on the union"| G
  G --> T
  T --> E
```

_After regenerating types, the compiler lists every guarded site, and the
contract tests then hold the new source type to the same behaviour as every
other. The dataset-source type registry is keyed by every source type, while the
live connector registry follows the refresh contract. Both drive saved UI
flows in section 10.3._

### 10.3 Required tests

Every connector shipped so far broke in the same places: its dataset failed
to publish, its rows never refreshed, its columns were all text, and only the
person who imported it could read it. None of those was caught, because each
connector's tests stopped at import. A new source type must add all of the
following.

**Automatic, once its entries exist (rows 24, 37, 41 and 42):**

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
  `LiveConnectorE2eRegistry`, each through the UI: whole number, decimal, date and timestamp
  columns show their full labels and figures, stored types and DuckDB values;
  a refresh shows an edited source row, in the data preview and in the
  summary; a member other than the importer reads its rows through the
  dataset's own route; a dashboard widget renders its rows; and a dashboard
  published with a whole-dataset slice, and with a queried one, shows a
  member the published rows after the source changes, without reading the
  source. The registry is keyed by `DatasetRefresh`, the manual refresh
  `getDatasetRefreshFromSourceType` offers (row 38), so a new source type
  that offers one fails to compile until it has an adapter.

**Saved type contract for every source:** `tests/e2e/dataset-source-types.spec.ts`
iterates the exhaustive registry in `DatasetTypeRegistry`. Each adapter imports a
controlled fixture through the actual source UI and checks the saved dataset
before cleanup. The four queryable types (BIGINT, DOUBLE, DATE, TIMESTAMP)
must have their full Data Summary labels and expected average or temporal
coverage, effective column metadata, and the exact saved DuckDB typeof and
representative values, including a non-midnight timestamp. Metadata, names
and counts alone are insufficient. Postgres keeps VARCHAR detected transport
types while its declared original and effective types drive query casts.
Live sources also run the live connector contract.

New and changed dataset source or import paths require this coverage even
when no E2E file is initially touched.

**Workbook preparation:** `DuckDbClient.sniffXlsx` turns one worksheet into
Parquet, for the import preview, the background load, a resumed import and a
resync alike. Three steps, in `src/clients/DuckDbClient/xlsxParse/`:

1. `readXlsxPackage` reads the sheet list, the date system and the number
   format of every cell style from the workbook's small metadata parts.
2. `scanXlsxSheet` reads the selected worksheet once and records what each
   cell holds: its stored type, and whether its number format makes it a date,
   a timestamp or a plain number. It never converts a value. DuckDB cannot
   supply this: its `read_xlsx` types a column from the first data row alone
   and does not report formats. The scan runs on the main thread in slices of
   about 10 ms.
3. `XlsxSql` builds one `COPY` that has `read_xlsx` return every cell as the
   text stored in the file, casts each column strictly to the type the scan
   chose, and writes ZSTD Parquet. A cell that does not fit fails the import
   instead of becoming null.

The preview is read back from that Parquet, so it cannot differ from what is
saved, and a conversion error appears before Save.

**The table** starts `rowsToSkip` rows below the first row that has cells,
including cells with only a style, and ends at the first row without a value.
Its columns span every header and data cell with a value.

**Column types:**

| The column's cells hold | Type |
| --- | --- |
| Any text, or true/false values mixed with anything else | `VARCHAR` |
| Only true/false values | `BOOLEAN` |
| Dates, and numbers without a format that are valid dates | `DATE` |
| The same, where any cell has a time of day | `TIMESTAMP` |
| Dates and numbers that have a number format or cannot be dates | `VARCHAR` |
| Only whole numbers JavaScript can hold exactly | `BIGINT` |
| Any other numbers | `DOUBLE` |

Dates follow the workbook's 1900 or 1904 system, and a stored ISO date keeps
its wall-clock time. Formula cells use their stored result. Text that looks
like a number stays text.

**Limits:** 200 MiB per file and 20 million cells per table, set by what a
browser tab can hold in memory. A larger workbook, an `.xls` file, a missing
tab and a damaged file are refused with an `XlsxImportError`, whose code
`getXlsxImportErrorCopy` turns into the message a person sees.

DuckDB fetches its `excel` extension from `extensions.duckdb.org` the first
time a workbook is read. A failed fetch is not remembered, so the next import
tries again.

The workbook, the scan's notes and the Parquet are registered with DuckDB
under names no other import uses, and dropped when the conversion ends,
fails or is cancelled. Loading then registers the Parquet under the dataset
lease and checks its columns and row count against the preview. Original
bytes and resolved parse settings allow the callable `resumeImport` mutation
to restart supported interrupted imports under the existing cache limits.
A durable source owner identifies each import attempt across tabs. Preview
validation, source installation, load, publication and drop share the dataset
lease. Validated source bytes and cache evictions commit in one transaction,
excluding replaced bytes from the budget. Cancellation rolls back a live
transaction while possible. A committed source proceeds through job
settlement, and a committed ready row survives caller-only cancellation.
Explicit drops cancel pending workbook attempts and discard the current
derived data under the lease.
Failed registrations are discarded under that lease even if the durable
owner can no longer be read. Stored row mutations check durable ownership.
Automatic startup resume is tracked separately. Resync checks the workbook's
column names against the saved dataset's, first as columns are named now and
then as SheetJS named them for older datasets (`__EMPTY` for a blank header,
`_1` for a repeat), refuses a workbook that matches neither, and awaits the
usable workbook projection. Physical column
types are cached locally with the Parquet so casts honor saved effective
types and dictionary copies even when detected-type metadata is stale.
Resync refreshes matching dataset and workspace catalog snapshots before
publication. Incomplete observer fetches restart outside the publication
critical path and merge their own generation without replacing newer edits.
Opening old Parquet preserves its stored schema. Sheets still downloads one
tab as CSV.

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
pnpm vitest run src/clients/qetl src/clients/DuckDbClient src/lib/sql src/clients/google/GoogleDriveClient src/clients/storage src/clients/queries shared/models/relations shared/open-data supabase/functions/open-data
```

| Behaviour | Pinned by |
| --- | --- |
| Storage probe precedes dataset reads; cached Sheets are not re-acquired | `QueryMediator/__tests__/relationCacheOrdering.test.ts` |
| Subset hits, wider misses, `growFrom`, `CREATE TABLE AS` overrides | `QueryMediator/__tests__/relationCacheProjection.test.ts` |
| Source-row reads per source type | `QueryMediator/__tests__/getRelationSources.test.ts` |
| Lease reuse for nested virtual queries | `QueryMediator/QueryMediator.coordination.test.ts` |
| Concepts load after their datasets | `QueryMediator/__tests__/QueryMediator.concepts.test.ts` |
| Column inference shapes | `getNeededColumnsFromQuery.test.ts` |
| Membership before every query; public-owned tables dropped first | `WorkspaceQuerySession.*.test.ts` |
| Snapshot allowlist, client cache, revision races | `PublicQuerySession/__tests__/*.test.ts` |
| Probe, supersede, evict, quota retry, principal refusal | `DexieRelationCache.test.ts`, `LocalPublicDatasetRelationCache.test.ts` |
| Lock order, nesting, release on throw, no-locks fallback | `DatasetDuckDbCoordinator.test.ts` |
| Leases across loads, poisoning, public versus workspace reads | `DuckDbClient/__tests__/*.test.ts` |
| Analyzer verdicts | `DuckDbSqlAnalyzer.test.ts` |
| Concept view grain and value pickers in real DuckDB | `src/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql.executed.test.ts`, `src/clients/qetl/QueryMediator/conceptRelation/buildAttributeValueSql/buildAttributeValueSql.executed.test.ts`, `src/clients/qetl/QueryMediator/conceptRelation/__tests__/conceptAttributeColumns.integration.executed.test.ts` |
| Sheets CSV read through a real DuckDB reader | `acquireGoogleSheetRelation.executed.test.ts` |
| CKAN resource selection and refusals | `shared/open-data/*.test.ts`, `statusFromOpenDataFailure.test.ts` |

Mediator tests use `createInMemoryRelationCache` instead of Dexie.
`projectParquetBlob.executed.test.ts` restates the projection SQL by hand and
does not call `projectParquetBlob`. No e2e test views a public dashboard while
signed out.

## 13. Known limitations and open gaps (as of 2026-11-30)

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
| Snapshot publishing of an `all_columns` slice fails over API-backed open data without a ready `LocalDataset` row (no `.parquet` canonical URL exists). Google Sheets and Postgres tables keep no parquet in Storage, so every slice of theirs is read through the workspace query instead. An uploaded file's `all_columns` slice copies the stored parquet, which keeps the original column names and detected types, so a column renamed or retyped after import does not match the widget SQL a published viewer runs | by reading | `dashboardPublishSnapshots.ts`, `LocalPublicDatasetRawDataClient.ts` |
| `extractReferencedRelations`, `buildCsvFromDatastoreRecords`, `RelationRegistry.resolveAll` and `wrappers` have no production caller | by reading | as named |
| Concept attributes mapped from two datasets read only the first mapping | by reading | `makeConceptAttributeColumnsFromMetadata.ts` |
| The `ava_rows_` and `ava_raw_` views outlive their dataset when the dataset is dropped and not reloaded | documented in code | `duckDbParquetLoad.ts` |
| Planned and absent: the 14-day offline authorization window, sorted materialization by entity key, publish-time concept materialization | by reading | design specs below |

## 14. Related documents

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
