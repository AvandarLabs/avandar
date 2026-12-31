# Derived datasets are built from their current SQL

A derived dataset defines its rows with SQL that can read other datasets,
including other derived datasets. Publishing builds the derived datasets it
reads from their current SQL. Saving a derived dataset refreshes the rows for
that dataset and the derived datasets built from it.

## Dataset rows and SQL

The query engine keeps rows in DuckDB tables for the open tab and in Parquet
files in IndexedDB. The IndexedDB key for a derived dataset includes its own
SQL. The query cache holds the virtual dataset record separately.

When loading Parquet into DuckDB,
[`loadParquetIntoDuckDb`](../../src/clients/DuckDbClient/duckDbParquetLoad.ts)
disables DuckDB's external file cache across relation view creation and
filters column replacements to columns present in the file.

## Publishing

[`WorkspaceQuerySession.runQuery`](../../src/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession.ts)
accepts `rebuildVirtualDatasets`. With this option, the query evaluates the
defining SQL of every derived dataset it reads, including nested sources, and
stores the rebuilt rows. Dashboard publishing sets the option when building
[chart snapshots](../../src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots.ts)
and compiling
[public map snapshots](../../src/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId.ts).

Each rebuilding query reads its required virtual records directly from the
server and updates matching query-cache entries. Unrelated cached SQL remains
available. Shared dependencies reuse a Parquet promise within the execution.
Queries with assertions keep separate promises for each root derived dataset.
Circular derived dependencies throw
[`CircularVirtualDatasetDependencyError`](../../src/clients/qetl/QueryMediator/CircularVirtualDatasetDependencyError.ts),
whose raw dataset IDs are omitted from the publish failure notice.

Each rebuilding query reads the workspace dataset and case-type lists directly.
Nested queries share those readers and a per-execution
[`FreshColumnCatalog`](../../src/lib/dataDictionaries/loadColumnReplacements/createFreshColumnCatalog.ts)
for column mappings, convert bindings, and live code lists through
[`loadColumnReplacements`](../../src/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements.ts).
Successful reads update the query cache. Missing live code lists and other
catalog read errors reject the rebuild; a publish stopped by a missing live
code list surfaces the error diagnostic with its IDs in the publish notice.
Ordinary queries read cached column mappings, convert bindings, code lists,
and virtual definitions through
[`getVirtualRelationDefinitions`](../../src/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions.ts)
when offline.
[`prepareMapSnapshots`](../../src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots.ts)
skips map catalog work on map-free dashboards, and whole physical-file copies
skip snapshot queries. A failed chart build or public map compilation aborts
publication without a snapshot commit.

## Published chart reloads

[`PublicQuerySession`](../../src/clients/qetl/PublicQuerySession/PublicQuerySession.ts)
reloads snapshot tables inside the query's held `DatasetDuckDbLease` before
verifying snapshot ownership on workspace and public pages.
[`LocalPublicDatasetRawDataClient`](../../src/clients/datasets/LocalPublicDatasetRawDataClient/LocalPublicDatasetRawDataClient.ts)
clears live column metadata through
[`QueryableRelationColumns`](../../src/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns.ts),
replaces DuckDB tables owned by live workspace queries or another snapshot,
and settles all parallel dataset loads before releasing the lease.

## Saving

[`clearVirtualDatasetCaches`](../../src/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches.ts)
runs after saving edits in Data Explorer, saving map places, or saving a
combined dataset. It clears cached rows for the saved dataset and its derived
dependents in the saving browser. It invalidates queries for chart data,
dataset previews, and map layers.
[`DataExplorerSaveMenu`](../../src/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerSaveMenu.tsx)
keeps its save action pending until the cache-clearing pass completes.

[`forgetVirtualDatasetRecords`](../../src/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords.ts)
waits for active reads matching the saved dataset or workspace and removes their
cached records. Unrelated and paused records remain cached. Offline calls retain
records unless the caller supplies local records.
[`syncCachedVirtualDatasetRecords`](../../src/clients/datasets/source-datasets/syncCachedVirtualDatasetRecords/syncCachedVirtualDatasetRecords.ts)
writes the saved virtual record into matching single-ID and workspace query
cache entries, including paused queries.

A cold ordinary read over a case type retries once with the required concept
leases when its nested plan names an uncovered spine. The first attempt releases
its lease and Web Locks. Warm ordinary reads skip the extra lease lookup.

[`getDatasetIdsBuiltFrom`](../../src/lib/datasets/getDatasetIdsBuiltFrom/getDatasetIdsBuiltFrom.ts)
finds dependents by following the SQL of the workspace's derived datasets.
It also includes definitions that reference a case type.

## Returning to the dashboard editor

The app stores per-dashboard save order in
[`DashboardSaveOrder`](../../src/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder.ts).
The editor delegates through
[`dashboardSaveHelpers.ts`](../../src/views/DashboardApp/DashboardEditorView/dashboardSaveHelpers.ts).
Newer editor preparations supersede older preparations. Editor commits, Data
Explorer chart appends, and GIS map appends run in the same write order. Each
append reads the current dashboard when its turn starts. Settled entries are
removed from the queue.

When the editor opens, its
[route](../../src/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId.tsx)
waits up to ten seconds for queued writes, then reads the dashboard. An already
settled dashboard starts no wait timer. The editor route keeps its dynamic helper
import and disables hover preloading.

## Try it locally

1. Import a CSV with an `id` column and three rows containing `1`, `2`, and `3`.
   In Data Explorer, save a query that selects `id` from the CSV as **One**.
   Save `SELECT *` from **One** as **Two**. Add a table chart of **Two** to a
   dashboard and confirm that the chart shows all three IDs.
2. In the same browser, open **One** in Data Explorer, add `WHERE id <= 2`,
   and save. Use the app's links to return to the dashboard without reloading.
   Confirm that the chart shows IDs `1` and `2`.
3. Open the dashboard in a separate signed-in browser session. In the first
   session, change the filter on **One** to `WHERE id = 1` and save. In the
   second session, publish for anyone with the link without reloading. Open
   the published link while signed out and confirm that the chart shows ID `1`
   as its only row.
4. Delay the dashboard save request by a few seconds. Add a block, select
   **Save**, then select **View** and immediately choose **Back to editor**.
   If the save succeeds within the editor's ten-second wait, confirm that
   the reopened editor contains the added block.
