import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryFilters } from "@tanstack/react-query";

function _datasetIds(params: unknown): readonly unknown[] {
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
  const dataset = Reflect.get(filters, "dataset_id");
  if (!dataset || typeof dataset !== "object") {
    return [];
  }
  const ids = Reflect.get(dataset, "in");
  return Array.isArray(ids) ? ids : [Reflect.get(dataset, "eq")];
}

function _seedCachedColumns({
  affected,
  datasetId,
  columns,
}: {
  affected: QueryFilters;
  datasetId: Dataset.Id;
  columns: readonly DatasetColumn.T[];
}): void {
  AvaQueryClient.getQueriesData<DatasetColumn.T[]>(affected).forEach(
    ([key, rows]) => {
      const ids = _datasetIds(key[2]);
      if (
        rows ||
        ids.every((id) => {
          return id === datasetId;
        })
      ) {
        AvaQueryClient.setQueryData(key, [
          ...(rows ?? []).filter((column) => {
            return column.datasetId !== datasetId;
          }),
          ...columns,
        ]);
      }
    },
  );
}

/** Seeds fresh saved choices into query caches before workbook publication. */
export async function refreshWorkbookColumnCache({
  datasetId,
  columns,
}: {
  datasetId: Dataset.Id;
  columns: readonly DatasetColumn.T[];
}): Promise<void> {
  const prefix = DatasetColumnClient.QueryKeys.getAll();
  const affected = {
    queryKey: prefix,
    predicate: (query: { queryKey: readonly unknown[] }) => {
      return _datasetIds(query.queryKey[2]).includes(datasetId);
    },
  };
  const cancelled = AvaQueryClient.cancelQueries(affected);
  _seedCachedColumns({ affected, datasetId, columns });
  AvaQueryClient.setQueryData(
    DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [datasetId]),
    ),
    [...columns],
  );
  await cancelled;
  // A mixed query with no complete snapshot needs its first fetch restarted.
  await AvaQueryClient.refetchQueries({
    ...affected,
    type: "active",
    predicate: (query) => {
      return affected.predicate(query) && query.state.data === undefined;
    },
  });
  _seedCachedColumns({ affected, datasetId, columns });
  await AvaQueryClient.invalidateQueries({
    ...affected,
    refetchType: "none",
  });
}
