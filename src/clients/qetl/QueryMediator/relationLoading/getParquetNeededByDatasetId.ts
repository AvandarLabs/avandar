import { getIsOnline } from "@avandar/browser-utils";
import { makeBucketRecord, makeObject, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getOfflineDatasetColumns } from "@/clients/datasets/offlineColumnCatalog/offlineColumnCatalog";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { readFreshDatasetColumns } from "@/lib/dataDictionaries/loadColumnReplacements/readFreshDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetColumnSource,
  NeededColumnsByDatasetId,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

/**
 * Maps query-facing column names to Parquet headers for relation loading in
 * `RelationLoading`, so Parquet reads project only the required file columns.
 */
export async function getParquetNeededByDatasetId(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
    freshColumnCatalog?: FreshColumnCatalog;
  }>,
): Promise<NeededColumnsByDatasetId> {
  // Skip the column catalog for stored relations or when every dataset needs
  // all columns.
  if (
    options.datasetColumnSource === "stored" ||
    !options.datasetIds.some((datasetId) => {
      return (options.neededByDatasetId[datasetId] ?? "all") !== "all";
    })
  ) {
    return options.neededByDatasetId;
  }
  const cached = DatasetColumnClient.withCache(AvaQueryClient);
  const columns = options.freshColumnCatalog
    ? await readFreshDatasetColumns({
        datasetIds: options.datasetIds,
        freshCatalog: options.freshColumnCatalog,
      })
    : (getIsOnline() === false && await getOfflineDatasetColumns(options.datasetIds)) || await (
        getIsOnline() === false
          ? cached.withEnsureQueryData()
          : cached.withFetchQuery()
      ).getAll(where("dataset_id", "in", options.datasetIds));
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  return makeObject(options.datasetIds, {
    valueFn: (datasetId) => {
      return getParquetColumnNamesFromNeeded({
        datasetColumns: columnsByDatasetId[datasetId] ?? [],
        needed: options.neededByDatasetId[datasetId] ?? "all",
      });
    },
  });
}
