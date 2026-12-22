import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { mergeWorkbookColumnSnapshots } from "./mergeWorkbookColumnSnapshots";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Query } from "@tanstack/react-query";

type Columns = readonly DatasetColumn.T[];
type Snapshots = Map<Dataset.Id, Columns>;
type Restart = { snapshots: Snapshots; edited?: Columns };
type PendingRefresh = Restart & { stop: () => void };

const pendingRefreshes = new WeakMap<Query, PendingRefresh>();

function _filterIds({
  params,
  field,
}: {
  params: unknown;
  field: "dataset_id" | "workspace_id";
}): readonly unknown[] {
  if (!params || typeof params !== "object") {
    return [];
  }
  const filters = Reflect.get(params, "where");
  if (
    !filters ||
    typeof filters !== "object" ||
    Object.keys(filters).length !== 1
  ) {
    return [];
  }
  const filter = Reflect.get(filters, field);
  if (
    !filter ||
    typeof filter !== "object" ||
    Object.keys(filter).length !== 1
  ) {
    return [];
  }
  const ids = Reflect.get(filter, "in");
  return Array.isArray(ids) ? ids : [Reflect.get(filter, "eq")];
}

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
    _filterIds({ params, field: "dataset_id" }).includes(datasetId) ||
    (workspaceId !== undefined &&
      _filterIds({ params, field: "workspace_id" }).includes(workspaceId))
  );
}

function _datasetColumns({
  rows,
  datasetId,
}: {
  rows: Columns;
  datasetId: Dataset.Id;
}): Columns {
  return rows.filter((column) => {
    return column.datasetId === datasetId;
  });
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
  return [
    ...rows.filter((column) => {
      return column.datasetId !== datasetId;
    }),
    ...columns,
  ];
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
    const rows = AvaQueryClient.getQueryData<DatasetColumn.T[]>(
      query.queryKey,
    );
    return rows === undefined ? [] : [_datasetColumns({ rows, datasetId })];
  });
}

function _relatedDatasetSnapshots({
  query,
  datasetId,
  refreshed,
}: {
  query: Query;
  datasetId: Dataset.Id;
  refreshed: Columns;
}): Columns[] {
  const catalogs = _matchingCatalogs({
    datasetId,
    workspaceId: refreshed[0]?.workspaceId,
  }).filter((catalog) => {
    return catalog !== query;
  });
  return [
    refreshed,
    ..._cachedDatasetSnapshots({ queries: catalogs, datasetId }),
  ];
}

function _mergeDelayedColumns({
  query,
  rows,
  snapshots,
  edited,
}: Restart & { query: Query; rows: Columns }): {
  columns: Columns;
  ambiguous: boolean;
} {
  let result = [...rows];
  let ambiguous = false;
  const unrefreshed = (edited ? [...edited, ...rows] : []).flatMap(
    (column) => {
      return snapshots.has(column.datasetId) ? [] : [column.datasetId];
    },
  );
  const datasetIds = new Set([...unrefreshed, ...snapshots.keys()]);
  datasetIds.forEach((datasetId) => {
    const fetched = _datasetColumns({ rows, datasetId });
    const refreshed = snapshots.get(datasetId);
    const manual = edited && _datasetColumns({ rows: edited, datasetId });
    const preferred = manual ?? refreshed ?? fetched;
    const merged = mergeWorkbookColumnSnapshots({
      preferred,
      manual: manual !== undefined,
      candidates: [
        fetched,
        ...(refreshed
          ? _relatedDatasetSnapshots({ query, datasetId, refreshed })
          : []),
      ],
    });
    result = _replaceDatasetColumns({
      rows: result,
      datasetId,
      columns: merged.columns,
    });
    ambiguous ||= merged.ambiguous;
  });
  return { columns: result, ambiguous };
}

function _publishDelayedColumns({
  query,
  rows,
  snapshots,
  edited,
}: Restart & { query: Query; rows: Columns }): void {
  const merged = _mergeDelayedColumns({ query, rows, snapshots, edited });
  AvaQueryClient.setQueryData(query.queryKey, merged.columns);
  if (merged.ambiguous) {
    query.invalidate();
  }
}

function _observeRestart({
  query,
  ...restart
}: Restart & { query: Query }): PendingRefresh {
  let fetching = query.state.fetchStatus !== "idle";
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
      const rows = query.state.data as DatasetColumn.T[] | undefined;
      if (event.action.manual) {
        state.edited = rows;
      } else if (rows) {
        state.stop();
        _publishDelayedColumns({
          query,
          rows,
          snapshots: state.snapshots,
          edited: state.edited,
        });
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
  const ids = _filterIds({ params: query.queryKey[2], field: "dataset_id" });
  return (
    ids.length > 0 &&
    ids.every((id) => {
      return id === datasetId;
    })
  );
}

function _refreshQueries({
  queries,
  datasetId,
  columns,
}: {
  queries: Query[];
  datasetId: Dataset.Id;
  columns: Columns;
}): void {
  const restarts = new Map<Query, Restart>();
  queries.forEach((query) => {
    const rows = query.state.data as DatasetColumn.T[] | undefined;
    const pending = pendingRefreshes.get(query);
    const singleDataset = _isSingleDatasetCatalog({ query, datasetId });
    if (
      !singleDataset &&
      (query.state.fetchStatus !== "idle" ||
        (query.state.data === undefined && query.isActive()))
    ) {
      restarts.set(query, {
        snapshots: new Map(pending?.snapshots).set(datasetId, columns),
        edited:
          pending?.edited &&
          _replaceDatasetColumns({
            rows: pending.edited,
            datasetId,
            columns,
          }),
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

/** Seeds fresh saved choices into matching dataset and workspace catalogs. */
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
  const latest = mergeWorkbookColumnSnapshots({
    preferred: columns,
    candidates: _cachedDatasetSnapshots({ queries, datasetId }),
  });
  _refreshQueries({ queries, datasetId, columns: latest.columns });
  AvaQueryClient.setQueryData<DatasetColumn.T[]>(queryKey, [
    ...latest.columns,
  ]);
  await AvaQueryClient.invalidateQueries({
    queryKey,
    exact: true,
    refetchType: "none",
  });
}
