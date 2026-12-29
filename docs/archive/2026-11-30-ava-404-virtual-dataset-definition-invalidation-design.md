# Virtual dataset definition invalidation design

Linear: AVA-404, rescoped. The persistent relation cache (Dexie storage tier)
is already keyed by a virtual dataset's SQL. This spec covers what remains:
the in-memory queryable tier (DuckDB tables in this tab) and the Data
Explorer save path that bypasses every refresh.

## Intent

Editing a virtual dataset's SQL and re-running a query that reads it returns
rows built from the new SQL, in the same tab, without a call to
`clearCachedDatasetRows` or any other relation cache clear.

## Background: four caches stand between an edit and a query

| Layer | Holds | Keyed by definition today |
| --- | --- | --- |
| Data query results (react-query, persisted) | A query's result rows, keyed by its SQL text | No (keyed by the query's own SQL) |
| Virtual dataset records (react-query, persisted) | `raw_sql`, read by QETL through `ensureQueryData` | Not applicable |
| Queryable tier (DuckDB tables, `QueryableRelationColumns` sidecar) | The materialized rows of each loaded dataset | **No** |
| Storage tier (Dexie relation cache) | Parquet payloads | Yes, since #331 |

The ticket's own target is the relation tiers. The two react-query layers
decide whether QETL runs at all and which SQL it believes is current, so the
save path has to keep them honest or the relation-tier fix is never reached.

## Problem

### The queryable tier ignores the definition

- `probeRelationCache` serves a loaded table when it is present, not stale,
  covers the needed columns, and has a current projection key. Nothing
  compares the SQL it was built from
  (`src/clients/qetl/QueryMediator/getRelationSources.ts:62-84`).
- The sidecar records only `columns`, `staleAt`, and `projectionKey`
  (`src/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns.ts:11-18`).
- `loadRelationBytes` already has each relation's definition in hand
  (`AcquiredRelationBytes.definition`, set at
  `src/clients/qetl/QueryMediator/relationLoading/RelationLoading.ts:335`
  for an acquire and `:167` for a storage hit) but does not record it
  (`RelationLoading.ts:470-478`).
- The runner already reads each virtual dataset's definition before probing
  the queryable tier, and passes it only to the storage probe
  (`src/clients/qetl/QueryMediator/queryRunner.ts:233-252`).
- The code says so itself: "a virtual dataset's loaded view is not keyed by
  its SQL" (`src/lib/crosswalks/clearCombinedDatasetCaches/clearCombinedDatasetCaches.ts:16`).

### Two write paths work around it, one does not

- Places writes (`src/clients/places/VirtualPlacesStore/VirtualPlacesStore.ts:118-123`)
  are followed by `refreshPlacesDatasetCaches`
  (`src/views/GisApp/places/refreshPlacesDatasetCaches/refreshPlacesDatasetCaches.ts:27-38`).
- Crosswalk combined-dataset saves are followed by `clearCombinedDatasetCaches`
  (`clearCombinedDatasetCaches.ts:32-47`).
- Both drop the DuckDB table and Dexie entries, **remove** (not invalidate)
  every `VirtualDatasetClient` query because QETL reads `raw_sql` with
  `ensureQueryData`, and invalidate data-query results.
- Data Explorer "Save: <name>" does none of this
  (`src/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerOpenDatasetMenuItems.tsx:16-24`).

### Data Explorer save: failure scenario (confirmed by code reading)

1. In one tab, a query reads virtual dataset `A` (a chart, the dataset page
   preview, or `SELECT * FROM "A"` in the Explorer). QETL caches A's
   `VirtualDatasetClient` record, loads table `A` into DuckDB, and writes a
   Dexie entry under `definitionToken(sqlV1)`.
2. The user opens `A` in the Explorer, edits the SQL, and clicks "Save: A".
   `VirtualDatasetClient.useUpdate` updates `raw_sql` and invalidates only
   `DatasetClient.QueryKeys.getAll()`. CRUD mutations invalidate nothing else
   by default (`packages/web/query-hooks/src/withQueryHooks/withQueryHooks.ts:53-57`,
   `packages/web/query-hooks/src/useMutation/useMutation.ts:97-103`).
3. The user re-runs a query that reads `A`. Three things serve old rows:
   - **Result cache.** If the query's SQL text was run before, `useDataQuery`
     returns its cached result without calling QETL: the key is the SQL text
     (`src/views/DataExplorerApp/useDataQuery/useDataQuery.ts:211-226`),
     `staleTime` is 6 minutes online and infinite offline
     (`src/config/AvaQueryClient.ts:24-26`), and the Explorer has no explicit
     refetch.
   - **Record cache.** If QETL does run, `getVirtualRelationDefinitions`
     (`.../getVirtualRelationDefinitions.ts:40-42`) and `_getVirtualExtractors`
     (`getRelationSources.ts:132-137`) read `raw_sql` through
     `ensureQueryData`, which returns cached data even when stale or
     invalidated (`packages/web/query-hooks/src/withQueryHooks/withQueryHooks.types.ts:229-238`).
     They see `sqlV1`.
   - **Queryable tier.** Table `A` is still loaded and passes every
     `probeRelationCache` check, so it is served without consulting the
     storage tier. Even with a fresh record, the storage tier's correct miss is
     never reached.

The hypothesis is confirmed on all three counts. The record cache is also
persisted to IndexedDB with a 24-hour `gcTime`
(`AvaQueryClient.ts:30`, `src/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider.tsx:40-62`),
so a reload does not cure it either: the storage tier is then probed under
the stale `sqlV1` token and hits.

## Candidate approaches

### A. Record the definition in the queryable tier (recommended)

- `QueryableRelationColumns.remember` takes an optional
  `definition: LogicalDefinition`, stored beside `projectionKey`.
- New `QueryableRelationColumns.isDefinitionCurrent({ datasetId, definition })`:
  - `definition` undefined (not a virtual dataset, a `stored` session, or a
    failed definition read): current. No comparison, like a caller that passes
    no projection keys.
  - No sidecar entry, or an entry recorded without a definition: not current.
    The table is rebuilt once, usually from the storage tier.
  - Otherwise current only when `kind` and `text` are equal. Plain string
    equality: no hashing, so it stays synchronous.
- `probeRelationCache` takes `definitionByDatasetId` and treats a mismatch as
  a miss. The runner passes `catalog.definitionByDatasetId`, which it already
  reads.
- `loadRelationBytes` records `relation.definition`.
- Result: any SQL edit that QETL can see self-invalidates both relation tiers.
  A miss in the queryable tier falls through to the storage tier, which
  already misses on the new token and re-acquires.

React-query freshness under A: A only works when QETL reads the new
`raw_sql` and QETL runs at all. The Data Explorer save's `onSuccess` therefore
removes `VirtualDatasetClient` queries and invalidates data-query results
(`invalidateDatasetRowQueries`). That is record and result cache upkeep for
the row the mutation just wrote, not a relation cache clear: no DuckDB drop,
no Dexie eviction. It goes in a small helper so it can be unit tested
without rendering the menu.

Trade-offs: small, local change in the QETL mediator. Covers every current
and future writer that keeps its record cache fresh. Does not cover
dependents (see Out of scope) or other tabs.

### B. Make the Data Explorer save call the existing clear helpers

- On success, call `clearCachedDatasetRows`, remove `VirtualDatasetClient`
  queries, and call `invalidateDatasetRowQueries`, as places and crosswalk
  saves do.
- React-query freshness: solved the same way the other paths solve it, by
  removal.

Trade-offs: smallest diff, and it also clears linked and combined copies of
`A`. But it is a manual clear: the next writer of `raw_sql` has to remember
it too, the queryable tier stays unkeyed, and it does not meet the ticket's
"without a manual cache clear". It also needs the signed-in user and
workspace in the menu to build the principal key.

### C. A, plus QETL reads definitions with `fetchQuery`

- As A, but `getVirtualRelationDefinitions` and `_getVirtualExtractors` switch
  from `withEnsureQueryData()` to `withFetchQuery()`. An **invalidated** or
  stale (older than 6 minutes online) record is refetched, so a save only has
  to invalidate, and an edit from another tab or a teammate is picked up
  within `staleTime`.

Trade-offs: the broadest freshness, but a network read per query whenever the
record is stale, and both helper comments ("Removed, not invalidated") would
then describe a requirement that no longer exists. It changes a read policy
the storage-tier work chose on purpose, so it deserves its own decision.

### Recommendation

A. It is the only option that makes the relation tiers self-invalidate, which
is the ticket's ask. The Explorer save gains record and result cache upkeep
(remove `VirtualDatasetClient` queries, invalidate data queries) because no
relation-tier fix can be observed without it. C is offered as a follow-up
(see Open questions).

**Existing manual clears stay.** `refreshPlacesDatasetCaches` and
`clearCombinedDatasetCaches` keep calling `clearCachedDatasetRows`: they also
clear linked and combined copies, and places relies on the map-open refresh
for teammate edits. Removing them is a refactor outside this ask. The one
edit to them is the comment in `clearCombinedDatasetCaches.ts:13-22`, whose
parenthetical "a virtual dataset's loaded view is not keyed by its SQL"
becomes false; comments must describe the code as it is.

## Behavior and acceptance criteria

1. In a workspace (`catalog`) session, a query that reads virtual dataset `A`
   after A's SQL changed, with the new SQL visible to QETL, reloads `A` instead
   of serving the DuckDB table built from the old SQL.
2. If the storage tier already holds rows under the new definition, they are
   served from there without an acquire; otherwise A's new SQL is run.
3. A query whose definition for `A` is unchanged keeps serving the loaded
   table: no extra `loadParquet`, no acquire.
4. A non-virtual dataset and every dataset in a `stored` session are probed
   exactly as before.
5. After "Save: A" in the Data Explorer, re-running a query that reads `A` in
   the same tab, including one whose SQL text ran before the save, returns
   rows from the new SQL.
6. No new code calls `clearCachedDatasetRows`, `DexieRelationCache.evict`, or
   `LocalDatasetClient.dropLocalDataset`.

## Error handling

- **Definition read fails.** `getVirtualRelationDefinitions` already logs and
  returns `{}`. The queryable tier then skips the comparison and serves the
  loaded table, as it does today. The storage tier probes with no definition
  and misses, as it does today. Accepted: failing closed in the queryable
  tier would force a reload of every loaded table whenever the record read
  fails, including offline.
- **Table loaded outside the recorder.** Rebuilt once when a definition is
  expected, then recorded. No reload loop, because the reload records the
  definition.
- **Explorer save upkeep fails.** The record has already been saved. The
  helper's invalidation is awaited inside a `try`, logged on failure, and never
  turns the success notification into an error, matching
  `_refreshAfterWrite` in `src/views/GisApp/places/usePlacesActions.ts`.
- **Divergent record snapshots.** `getVirtualRelationDefinitions` and
  `_getVirtualExtractors` read different query keys. If one is fresh and the
  other stale, the probe expects the new SQL while the acquire builds and
  records the old one, so every query reloads `A` until the stale key is
  refetched. This is the existing storage-tier behavior, made visible in the
  queryable tier. Removing every `VirtualDatasetClient` query on save keeps
  both keys in step for same-tab edits. Noted, not solved here.

## Test plan (red/green)

Each test is written first and seen to fail before its code changes.

| File | Test (named after its claim) |
| --- | --- |
| `src/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns.test.ts` | "judges a loaded view current only for the definition it was built from"; "never judges a view out of date when no definition is expected"; "judges a view recorded without a definition out of date once one is expected" |
| `src/clients/qetl/QueryMediator/__tests__/probeRelationCache.test.ts` | "treats a loaded table as a miss when its definition changed"; "serves a loaded table whose definition matches"; "compares no definitions when the caller passes none" |
| `src/clients/qetl/QueryMediator/relationLoading/RelationLoading.test.ts` | In "virtual dataset definitions": "records the definition a loaded virtual relation was built from", asserted through `QueryableRelationColumns.isDefinitionCurrent` after `loadRelationBytes` |
| `src/clients/qetl/QueryMediator/__tests__/virtualDefinitionReload.integration.test.ts` (new) | "reloads a loaded virtual dataset once its SQL changes"; "acquires a virtual dataset with its new SQL when the storage tier holds only the old rows"; "keeps serving a loaded virtual dataset whose SQL is unchanged" |
| Explorer save helper test, beside the new helper | "removes cached virtual dataset records after a save"; "marks every data query stale after a save"; "leaves unrelated queries cached" |

Notes:

- The new integration test is the ticket's "relation-loading test". It runs
  `QueryMediatorFactory.create(...).runQuery` with the module mocks
  `projectionKeyReload.test.ts` already uses, an in-memory relation cache from
  `createInMemoryRelationCache`, and a mocked `getVirtualRelationDefinitions`
  plus `VirtualDatasetClient` whose SQL the test switches between runs. It
  asserts on `loadParquet` call counts and on the SQL the virtual wrapper runs.
  It takes the `.integration` label per `docs/rules/testing.md`. Its module
  mocks place it in an isolated pool, as its sibling already is.
- The save helper takes the `QueryClient` as an argument, so its test seeds a
  real `QueryClient` and needs no module mock for the client under test,
  following `refreshPlacesDatasetCaches.test.ts`.
- `DataExplorerOpenDatasetMenuItems.tsx` itself gets no render test: the hook
  captures `update` at creation, so asserting the wiring needs a module mock
  of `VirtualDatasetClient` and would test structure rather than behavior.
- No e2e test is planned (see Open questions).

## Out of scope

- **Dependent virtual datasets.** If `B` reads `A`, editing A's SQL does not
  change B's definition, so B's loaded table and Dexie entry stay. This is the
  parent-refresh problem of AVA-407 (marked Duplicate in Linear), not this
  ticket.
- **Linked and combined copies on Explorer save.** `clearCachedDatasetRows`
  covers them for places and crosswalk saves; the Explorer save does not gain
  them under A (see Open questions).
- **Source versions and freshness telemetry.** AVA-538.
- **Other tabs and teammates' edits.** The persisted record cache keeps the
  old `raw_sql` until it is removed or collected. Candidate C addresses it.
- **Removing the now-redundant parts of `refreshPlacesDatasetCaches` and
  `clearCombinedDatasetCaches`.** Kept; only the inaccurate comment changes.
- **`probeRelationCache` signature.** It gains a fourth optional positional
  parameter mirroring `projectionKeyByDatasetId`, rather than a conversion to
  an options object across its nine test call sites.

## Open questions for Pablo

1. Should the Data Explorer save also clear linked and combined copies of the
   dataset (call `clearCachedDatasetRows`), as places and crosswalk saves do?
   Recommendation: no. It is a manual clear, and the dependents problem is
   better solved once in the parent-refresh work.
2. Should a follow-up ticket adopt candidate C (`withFetchQuery` for virtual
   records) so another tab's or a teammate's edit shows within six minutes?
   Recommendation: yes, as a separate ticket, since it changes a read policy
   and costs network reads.
3. Is editing the stale parenthetical in `clearCombinedDatasetCaches.ts` an
   acceptable out-of-scope file change? Recommendation: yes; it is a comment
   that becomes false the moment this lands.
4. Is an e2e test (Explorer: save over a virtual dataset, re-run, see new
   rows) wanted on top of the integration test? Recommendation: no; the
   integration and helper tests cover each layer, and no existing e2e spec
   under `tests/e2e/` saves over a dataset, so it would be a new flow.
5. Keep the fourth positional parameter on `probeRelationCache`, or convert it
   to an options object now? Recommendation: positional, to keep the diff
   inside the ask.
