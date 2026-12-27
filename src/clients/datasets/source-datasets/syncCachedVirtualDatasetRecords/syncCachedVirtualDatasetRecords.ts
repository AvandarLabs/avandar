import { where } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { QueryClient } from "@tanstack/react-query";

function _getReplacement(options: {
  data: unknown;
  recordsByDatasetId: ReadonlyMap<Dataset.Id, VirtualDataset.T>;
}): VirtualDataset.T | undefined {
  const { data, recordsByDatasetId } = options;
  if (data !== null && typeof data === "object" && "datasetId" in data) {
    return recordsByDatasetId.get(data.datasetId as Dataset.Id);
  }
  return undefined;
}

function _syncCachedQueryData(options: {
  queryClient: QueryClient;
  queryKey: readonly unknown[];
  data: unknown;
  recordsByDatasetId: ReadonlyMap<Dataset.Id, VirtualDataset.T>;
}): void {
  const { queryClient, queryKey, data, recordsByDatasetId } = options;
  if (Array.isArray(data)) {
    if (
      data.some((record) => {
        return _getReplacement({ data: record, recordsByDatasetId });
      })
    ) {
      queryClient.setQueryData(
        queryKey,
        data.map((record) => {
          return (
            _getReplacement({ data: record, recordsByDatasetId }) ?? record
          );
        }),
      );
    }
    return;
  }
  const replacement = _getReplacement({ data, recordsByDatasetId });
  if (replacement !== undefined) {
    queryClient.setQueryData(queryKey, replacement);
  }
}

/** Updates cached virtual SQL records read by queries and snapshot uploads. */
export function syncCachedVirtualDatasetRecords(
  queryClient: QueryClient,
  records: readonly VirtualDataset.T[],
): void {
  const recordsByDatasetId = new Map(
    records.map((record) => {
      return [record.datasetId, record] as const;
    }),
  );
  records.forEach((record) => {
    queryClient.setQueryData(
      VirtualDatasetClient.QueryKeys.getAll(
        where("dataset_id", "in", [record.datasetId]),
      ),
      [record],
    );
  });
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [VirtualDatasetClient.getClientName()] })
    .forEach((query) => {
      _syncCachedQueryData({
        queryClient,
        queryKey: query.queryKey,
        data: query.state.data,
        recordsByDatasetId,
      });
    });
}
