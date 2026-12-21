import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Query } from "@tanstack/react-query";

type Columns = readonly DatasetColumn.T[];
type Snapshots = Map<Dataset.Id, Columns>;
type PendingRefresh = { snapshots: Snapshots; stop: () => void };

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
  if (!filter || typeof filter !== "object") {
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

function _replaceDatasetColumns({
  rows,
  datasetId,
  columns,
}: {
  rows: Columns;
  datasetId: Dataset.Id;
  columns: Columns;
}): DatasetColumn.T[] {
  const prior = new Map(
    rows
      .filter((column) => {
        return column.datasetId === datasetId;
      })
      .map((column) => {
        return [column.id, column];
      }),
  );
  return [
    ...rows.filter((column) => {
      return column.datasetId !== datasetId;
    }),
    ...columns.map((column) => {
      const existing = prior.get(column.id);
      return existing && existing.updatedAt > column.updatedAt
        ? existing
        : column;
    }),
  ];
}

function _singletonKey(datasetId: Dataset.Id) {
  return DatasetColumnClient.QueryKeys.getAll(
    where("dataset_id", "in", [datasetId]),
  );
}

function _latestDatasetColumns({
  datasetId,
  columns,
}: {
  datasetId: Dataset.Id;
  columns: Columns;
}): DatasetColumn.T[] {
  const singleton = AvaQueryClient.getQueryData<DatasetColumn.T[]>(
    _singletonKey(datasetId),
  );
  const current = _replaceDatasetColumns({
    rows: columns,
    datasetId,
    columns: singleton ?? columns,
  });
  const newest = new Map(current.map((column) => {return [column.id, column]}));
  AvaQueryClient.getQueriesData<DatasetColumn.T[]>({
    queryKey: DatasetColumnClient.QueryKeys.getAll(),
    predicate: (query) =>
      {return _catalogIncludes({
        params: query.queryKey[2],
        datasetId,
        workspaceId: columns[0]?.workspaceId,
      })},
  }).forEach(([, rows]) => {
    rows?.forEach((column) => {
      const prior = newest.get(column.id);
      if (
        column.datasetId === datasetId &&
        prior &&
        column.updatedAt > prior.updatedAt
      ) {
        newest.set(column.id, column);
      }
    });
  });
  return [...newest.values()];
}

function _mergeDelayedColumns({
  rows,
  snapshots,
  edited,
}: {
  rows: Columns;
  snapshots: Snapshots;
  edited: Columns | undefined;
}): DatasetColumn.T[] {
  const fetchedById = new Map(
    rows.map((column) => {
      return [`${column.datasetId}/${column.id}`, column];
    }),
  );
  // Manual writes after the restart are complete snapshots and can include
  // additions or removals. Keep them while accepting newer server versions.
  let result = (edited ?? rows).map((column) => {
    const fetched = fetchedById.get(`${column.datasetId}/${column.id}`);
    return fetched && fetched.updatedAt > column.updatedAt ? fetched : column;
  });
  snapshots.forEach((columns, datasetId) => {
    // Another dataset or workspace catalog may have received a newer edit
    // while this joined/workspace fetch was paused. Read it without reseeding.
    const current = _latestDatasetColumns({ datasetId, columns });
    const editedDataset = edited?.filter((column) => {
      return column.datasetId === datasetId;
    });
    const preferred = editedDataset
      ? _replaceDatasetColumns({
          rows: current,
          datasetId,
          columns: editedDataset,
        })
      : current;
    result = _replaceDatasetColumns({
      rows: result,
      datasetId,
      columns: preferred,
    });
  });
  return result;
}

function _observeRestart({
  query,
  snapshots,
}: {
  query: Query;
  snapshots: Snapshots;
}): PendingRefresh {
  let edited: Columns | undefined;
  let fetching = query.state.fetchStatus !== "idle";
  const state: PendingRefresh = {
    snapshots,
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
        edited = rows;
      } else if (rows) {
        state.stop();
        AvaQueryClient.setQueryData(
          query.queryKey,
          _mergeDelayedColumns({ rows, snapshots, edited }),
        );
      }
    }
  });
  pendingRefreshes.set(query, state);
  return state;
}

function _restartIncompleteQuery({
  query,
  snapshots,
}: {
  query: Query;
  snapshots: Snapshots;
}): void {
  const state = _observeRestart({ query, snapshots });
  // A paused retry must never hold the workbook's dataset lease. Observe
  // only this fetch generation and merge its result if it eventually lands.
  void query
    .fetch(undefined, { cancelRefetch: false })
    .catch(() => {})
    .finally(state.stop);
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
  const restarts = new Map<Query, Snapshots>();
  queries.forEach((query) => {
    const pending = pendingRefreshes.get(query);
    if (
      query.state.data === undefined &&
      (query.isActive() || query.state.fetchStatus !== "idle")
    ) {
      restarts.set(query, new Map(pending?.snapshots).set(datasetId, columns));
    }
    pending?.stop();
    // Cancellation reverts synchronously, before rejected readers retry.
    void query.cancel({ revert: true });
  });
  queries.forEach((query) => {
    const rows = AvaQueryClient.getQueryData<DatasetColumn.T[]>(query.queryKey);
    const ids = _filterIds({ params: query.queryKey[2], field: "dataset_id" });
    if (
      rows ||
      (ids.length > 0 &&
        ids.every((id) => {
          return id === datasetId;
        }))
    ) {
      AvaQueryClient.setQueryData(
        query.queryKey,
        _replaceDatasetColumns({ rows: rows ?? [], datasetId, columns }),
      );
    }
    query.invalidate();
  });
  restarts.forEach((snapshots, query) => {
    if (query.state.data === undefined) {
      _restartIncompleteQuery({ query, snapshots });
    }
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
  const queries = AvaQueryClient.getQueryCache().findAll({
    queryKey: DatasetColumnClient.QueryKeys.getAll(),
    predicate: (query) => {
      return _catalogIncludes({
        params: query.queryKey[2],
        datasetId,
        workspaceId,
      });
    },
  });
  _refreshQueries({ queries, datasetId, columns });
  AvaQueryClient.setQueryData<DatasetColumn.T[]>(queryKey, (rows) => {
    return _replaceDatasetColumns({ rows: rows ?? [], datasetId, columns });
  });
  await AvaQueryClient.invalidateQueries({
    queryKey,
    exact: true,
    refetchType: "none",
  });
}
