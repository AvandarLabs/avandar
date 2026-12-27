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
stores the rebuilt rows. Dashboard publishing sets the option for
[chart data](../../src/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardPublishSnapshots/dashboardPublishSnapshots.ts)
and [map layers](../../src/clients/maps/MapSnapshot/createMapSnapshotFromMapId/createMapSnapshotFromMapId.ts).

[`forgetVirtualDatasetRecords`](../../src/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords.ts)
waits for in-flight reads and removes cached virtual dataset records online.
The next read fetches the SQL from the server. Offline, the helper retains
cached records.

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
saves remain queued until the preceding save settles. Dashboard links load the
dashboard when opened, so hovering first cannot give the route an earlier copy.

## Try it locally

1. Import a small CSV. In Data Explorer save a query of the CSV as **One**,
   then save a query of **One** as **Two**. Add a table chart of **Two** to a
   dashboard.
2. Open **One** in Data Explorer, add a filter, and save. Return to the
   dashboard through the app's links and inspect the chart.
3. Open the dashboard in a second browser. Edit **One** again in the first
   browser and publish from the second. Open the published link to inspect the
   snapshot.
4. On a slow connection, add a dashboard block, save, select **View**, and go
   back to the editor while the save is still running.
