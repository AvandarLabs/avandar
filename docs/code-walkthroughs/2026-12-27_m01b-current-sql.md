# Derived datasets are built from their current SQL

A derived dataset defines its rows with SQL that can read other datasets,
including other derived datasets. Publishing builds the derived datasets it
reads from their current SQL. Saving a derived dataset refreshes the rows for
that dataset and the derived datasets built from it.

## Dataset rows and SQL

The query engine keeps rows in DuckDB tables for the open tab and in Parquet
files in IndexedDB. The IndexedDB key for a derived dataset includes its own
SQL. The query cache holds the virtual dataset record separately.

## Publishing

[`WorkspaceQuerySession.runQuery`](../../src/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession.ts)
accepts `rebuildVirtualDatasets`. With this option, the query evaluates the
defining SQL of every derived dataset it reads, including nested sources, and
stores the rebuilt rows. Dashboard publishing sets the option when building
[chart snapshots](../../src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots.ts)
and compiling
[public map snapshots](../../src/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId.ts).

[`forgetVirtualDatasetRecords`](../../src/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords.ts)
waits for in-flight reads and removes cached virtual dataset records online.
The next read of an evicted record fetches its SQL from the server. Offline,
the helper retains cached records. A failed chart dataset build or public map
compilation aborts publication before it commits a snapshot revision.

## Saving

[`clearVirtualDatasetCaches`](../../src/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches.ts)
runs after saving edits in Data Explorer, saving map places, or saving a
combined dataset. It clears cached rows for the saved dataset and its derived
dependents in the saving browser. It invalidates queries for chart data,
dataset previews, and map layers.

[`getDatasetIdsBuiltFrom`](../../src/lib/datasets/getDatasetIdsBuiltFrom/getDatasetIdsBuiltFrom.ts)
finds dependents by following the SQL of the workspace's derived datasets.
It includes definitions that reference a case type because the case type's
source datasets are resolved separately.

## Returning to the dashboard editor

A save can still be running when the author leaves the editor. The app queues
saves for each dashboard in
[`dashboardSaveHelpers.ts`](../../src/views/DashboardApp/DashboardEditorView/dashboardSaveHelpers.ts).
When the editor opens, its
[route](../../src/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId.tsx)
waits up to ten seconds for queued saves, then reads the dashboard. Later
saves remain queued until the preceding save settles. The editor route
disables hover preloading.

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
