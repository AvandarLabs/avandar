import { makeBucketRecord, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

const _syncedBatchKeysByCatalog = new WeakMap<
  FreshColumnCatalog,
  Set<string>
>();

function _getSyncedBatchKeys(freshCatalog: FreshColumnCatalog): Set<string> {
  const existing = _syncedBatchKeysByCatalog.get(freshCatalog);
  if (existing) {
    return existing;
  }
  const keys = new Set<string>();
  _syncedBatchKeysByCatalog.set(freshCatalog, keys);
  return keys;
}

async function _fetchMissingColumns({
  datasetIds,
  freshCatalog,
  missingIds,
  syncedKeys,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  freshCatalog: FreshColumnCatalog;
  missingIds: readonly Dataset.Id[];
  syncedKeys: Set<string>;
}>): Promise<void> {
  const fetched = await DatasetColumnClient.getAll(
    where("dataset_id", "in", missingIds),
  );
  const buckets = makeBucketRecord(fetched, { key: "datasetId" });
  missingIds.forEach((id) => {
    const columns = buckets[id] ?? [];
    freshCatalog.columnsByDatasetId.set(id, columns);
    if (
      !freshCatalog.isPrivate &&
      datasetIds.length > 1 &&
      DatasetColumnClient.QueryKeys?.getAll
    ) {
      AvaQueryClient.setQueryData(
        DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "in", [id])),
        columns,
      );
      syncedKeys.add(id);
    }
  });
}

/**
 * Reads columns for `getParquetNeededByDatasetId` and
 * `loadColumnReplacements` from their shared fresh catalog and syncs their
 * ordered query cache entries.
 */
export async function readFreshDatasetColumns(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    freshCatalog: FreshColumnCatalog;
  }>,
): Promise<DatasetColumn.T[]> {
  const { datasetIds, freshCatalog } = options;
  const missingIds = datasetIds.filter((id) => {
    return !freshCatalog.columnsByDatasetId.has(id);
  });
  const syncedKeys = _getSyncedBatchKeys(freshCatalog);
  if (missingIds.length > 0) {
    await _fetchMissingColumns({
      datasetIds,
      freshCatalog,
      missingIds,
      syncedKeys,
    });
  }
  const columns = datasetIds.flatMap((id) => {
    return freshCatalog.columnsByDatasetId.get(id) ?? [];
  });
  const batchKey = datasetIds.join("\0");
  if (
    !freshCatalog.isPrivate &&
    DatasetColumnClient.QueryKeys?.getAll &&
    (missingIds.length > 0 || !syncedKeys.has(batchKey))
  ) {
    AvaQueryClient.setQueryData(
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", datasetIds),
      ),
      columns,
    );
    syncedKeys.add(batchKey);
  }
  return columns;
}
