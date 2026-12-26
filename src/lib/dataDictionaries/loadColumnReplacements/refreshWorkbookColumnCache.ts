import { propEq, propNotEq, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { MergeWorkbookColumnSnapshots } from "./MergeWorkbookColumnSnapshots";
import { WorkbookColumnCatalogSnapshots } from "./WorkbookColumnCatalogSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { RefreshSnapshot } from "./MergeWorkbookColumnSnapshots";
import type {
  ColumnBuckets,
  Columns,
  Snapshots,
} from "./WorkbookColumnCatalogSnapshots";
import type { Query } from "@tanstack/react-query";

type Restart = {
  snapshots: Snapshots;
  baseline?: ColumnBuckets;
  edited: ColumnBuckets;
};
type PendingRefresh = Restart & { stop: () => void };

const pendingRefreshes = new WeakMap<Query, PendingRefresh>();

function _catalogIncludes({
  params,
  datasetId,
  workspaceId,
}: {
  params: unknown;
  datasetId: Dataset.Id;
  workspaceId?: DatasetColumn.T["workspaceId"];
}): boolean {
  return (
    WorkbookColumnCatalogSnapshots.getWorkbookCatalogFilterIdsFromParams({
      params,
      field: "dataset_id",
    }).includes(datasetId) ||
    (workspaceId !== undefined &&
      WorkbookColumnCatalogSnapshots.getWorkbookCatalogFilterIdsFromParams({
        params,
        field: "workspace_id",
      }).includes(workspaceId))
  );
}

function _datasetColumns({
  rows,
  datasetId,
}: {
  rows: Columns;
  datasetId: Dataset.Id;
}): Columns {
  return rows.filter(propEq("datasetId", datasetId));
}

function _replaceDatasetColumns({
  rows,
  datasetId,
  columns,
}: {
  rows: Columns;
  datasetId: Dataset.Id;
  columns: Columns;
}): DatasetColumn.T[] {
  return [...rows.filter(propNotEq("datasetId", datasetId)), ...columns];
}

function _singletonKey(datasetId: Dataset.Id) {
  return DatasetColumnClient.QueryKeys.getAll(
    where("dataset_id", "in", [datasetId]),
  );
}

function _matchingCatalogs({
  datasetId,
  workspaceId,
}: {
  datasetId: Dataset.Id;
  workspaceId?: DatasetColumn.T["workspaceId"];
}): Query[] {
  return AvaQueryClient.getQueryCache().findAll({
    queryKey: DatasetColumnClient.QueryKeys.getAll(),
    predicate: (query) => {
      return _catalogIncludes({
        params: query.queryKey[2],
        datasetId,
        workspaceId,
      });
    },
  });
}

function _cachedDatasetSnapshots({
  queries,
  datasetId,
}: {
  queries: Query[];
  datasetId: Dataset.Id;
}): Columns[] {
  return queries.flatMap((query) => {
    const rows = AvaQueryClient.getQueryData<DatasetColumn.T[]>(query.queryKey);
    return rows === undefined ? [] : [_datasetColumns({ rows, datasetId })];
  });
}

function _mergeDelayedColumns({
  query,
  rows,
  snapshots,
  baseline,
  edited,
}: Restart & { query: Query; rows: Columns }): {
  columns: Columns;
  ambiguous: boolean;
} {
  const fetched =
    WorkbookColumnCatalogSnapshots.makeColumnBucketsFromWorkbookColumns(rows);
  const related =
    WorkbookColumnCatalogSnapshots.getRelatedWorkbookColumnSnapshotsFromCatalog(
      {
        query,
        snapshots,
      },
    );
  let ambiguous = false;
  const unrefreshed = new Set(
    [...edited.keys(), ...fetched.keys(), ...(baseline?.keys() ?? [])].filter(
      (id) => {
        return !snapshots.has(id);
      },
    ),
  );
  const columns = [...unrefreshed, ...snapshots.keys()].flatMap((datasetId) => {
    const merged =
      MergeWorkbookColumnSnapshots.mergeDelayedWorkbookColumnSnapshot({
        response: fetched.get(datasetId) ?? [],
        refreshed: snapshots.get(datasetId),
        manual: edited.get(datasetId),
        // An absent bucket in a complete catalog confirms empty membership.
        baseline: baseline && (baseline.get(datasetId) ?? []),
        related: related.get(datasetId) ?? [],
      });
    ambiguous ||= merged.ambiguous;
    return merged.columns;
  });
  return { columns, ambiguous };
}

function _recordManualEdit({
  previous,
  rows,
  state,
}: {
  previous: ColumnBuckets;
  rows: Columns;
  state: PendingRefresh;
}): ColumnBuckets {
  const current =
    WorkbookColumnCatalogSnapshots.makeColumnBucketsFromWorkbookColumns(rows);
  const ids = new Set([
    ...previous.keys(),
    ...current.keys(),
    ...state.snapshots.keys(),
  ]);
  ids.forEach((id) => {
    const before = previous.get(id);
    const after = current.get(id) ?? [];
    if (
      !before ||
      before.length !== after.length ||
      after.some((row, index) => {
        return row !== before[index];
      })
    ) {
      state.edited.set(id, after);
    }
  });
  return current;
}

function _publishDelayedColumns(
  options: Restart & { query: Query; rows: Columns },
): void {
  const merged = _mergeDelayedColumns(options);
  AvaQueryClient.setQueryData(options.query.queryKey, merged.columns);
  if (merged.ambiguous) {
    options.query.invalidate();
  }
}

function _observeRestart({
  query,
  ...restart
}: Restart & { query: Query }): PendingRefresh {
  let fetching = query.state.fetchStatus !== "idle";
  let previous =
    WorkbookColumnCatalogSnapshots.makeColumnBucketsFromWorkbookColumns(
      (query.state.data as Columns | undefined) ?? [],
    );
  const state: PendingRefresh = {
    ...restart,
    stop: () => {
      unsubscribe();
      if (pendingRefreshes.get(query) === state) {
        pendingRefreshes.delete(query);
      }
    },
  };
  const unsubscribe = AvaQueryClient.getQueryCache().subscribe((event) => {
    if (event.query !== query || pendingRefreshes.get(query) !== state) {
      return;
    }
    if (event.type === "removed") {
      state.stop();
    } else if (event.type === "updated" && event.action.type === "fetch") {
      if (fetching) {
        state.stop();
      }
      fetching = true;
    } else if (event.type === "updated" && event.action.type === "success") {
      const rows = query.state.data as Columns;
      if (event.action.manual) {
        previous = _recordManualEdit({ previous, rows, state });
      } else {
        state.stop();
        _publishDelayedColumns({ query, rows, ...state });
      }
    }
  });
  pendingRefreshes.set(query, state);
  return state;
}

function _restartQuery(restart: Restart & { query: Query }): void {
  const state = _observeRestart(restart);
  const { query } = restart;
  // A paused retry must never hold the workbook's dataset lease. Observe
  // only this fetch generation and merge its result if it eventually lands.
  void query
    .fetch(undefined, { cancelRefetch: false })
    .catch(() => {})
    .finally(state.stop);
}

function _isSingleDatasetCatalog({
  query,
  datasetId,
}: {
  query: Query;
  datasetId: Dataset.Id;
}): boolean {
  const ids =
    WorkbookColumnCatalogSnapshots.getWorkbookCatalogFilterIdsFromParams({
      params: query.queryKey[2],
      field: "dataset_id",
    });
  return (
    ids.length > 0 &&
    ids.every((id) => {
      return id === datasetId;
    })
  );
}

function _carryRefreshSnapshot({
  pending,
  datasetId,
  snapshot,
}: {
  pending?: PendingRefresh;
  datasetId: Dataset.Id;
  snapshot: RefreshSnapshot;
}): Snapshots {
  const snapshots = new Map(pending?.snapshots);
  // A repeated refresh can see only its own cache patch. Keep unresolved
  // membership evidence until a response confirms it.
  return snapshots.set(datasetId, {
    ...snapshot,
    ambiguous: snapshot.ambiguous || !!snapshots.get(datasetId)?.ambiguous,
  });
}

type QueueBusyCatalogRestartOptions = {
  query: Query;
  datasetId: Dataset.Id;
  snapshot: RefreshSnapshot;
  rows: DatasetColumn.T[] | undefined;
  pending: PendingRefresh | undefined;
  restarts: Map<Query, Restart>;
};

function _queueBusyCatalogRestart({
  query,
  datasetId,
  snapshot,
  rows,
  pending,
  restarts,
}: QueueBusyCatalogRestartOptions): void {
  const edited = new Map(pending?.edited);
  edited.delete(datasetId);
  restarts.set(query, {
    snapshots: _carryRefreshSnapshot({ pending, datasetId, snapshot }),
    baseline:
      rows === undefined
        ? undefined
        : WorkbookColumnCatalogSnapshots.makeColumnBucketsFromWorkbookColumns(
            rows,
          ),
    edited,
  });
}

function _refreshQueries({
  queries,
  datasetId,
  snapshot,
}: {
  queries: Query[];
  datasetId: Dataset.Id;
  snapshot: RefreshSnapshot;
}): void {
  const restarts = new Map<Query, Restart>();
  const columns = snapshot.columns;
  queries.forEach((query) => {
    const rows = query.state.data as DatasetColumn.T[] | undefined;
    const pending = pendingRefreshes.get(query);
    const singleDataset = _isSingleDatasetCatalog({ query, datasetId });
    if (
      !singleDataset &&
      (query.state.fetchStatus !== "idle" ||
        (query.state.data === undefined && query.isActive()))
    ) {
      _queueBusyCatalogRestart({
        query,
        datasetId,
        snapshot,
        rows,
        pending,
        restarts,
      });
    }
    pending?.stop();
    // Cancellation reverts synchronously, before rejected readers retry.
    void query.cancel({ revert: true });
    if (rows || singleDataset) {
      AvaQueryClient.setQueryData(
        query.queryKey,
        _replaceDatasetColumns({ rows: rows ?? [], datasetId, columns }),
      );
    }
    query.invalidate();
  });
  restarts.forEach((restart, query) => {
    _restartQuery({ query, ...restart });
  });
}

/**
 * Seeds fresh saved choices into matching dataset and workspace catalogs.
 *
 * Called by `LoadColumnReplacements.loadColumnReplacements` and
 * `LoadColumnReplacements.loadSavedXlsxProjection`.
 */
export async function refreshWorkbookColumnCache({
  datasetId,
  columns,
}: {
  datasetId: Dataset.Id;
  columns: Columns;
}): Promise<void> {
  const workspaceId = columns[0]?.workspaceId;
  const queryKey = _singletonKey(datasetId);
  const queries = _matchingCatalogs({ datasetId, workspaceId });
  // Collect complete snapshots before patching any of the individual keys.
  const latest = MergeWorkbookColumnSnapshots.mergeWorkbookColumnSnapshots({
    preferred: columns,
    candidates: _cachedDatasetSnapshots({ queries, datasetId }),
  });
  _refreshQueries({
    queries,
    datasetId,
    snapshot: { ...latest, original: columns },
  });
  AvaQueryClient.setQueryData<DatasetColumn.T[]>(queryKey, [...latest.columns]);
  await AvaQueryClient.invalidateQueries({
    queryKey,
    exact: true,
    refetchType: "none",
  });
}
