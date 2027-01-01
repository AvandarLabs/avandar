import { getIsOnline } from "@avandar/browser-utils";
import { makeBucketRecord, makeObject, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { OfflineColumnCatalog } from "@/clients/datasets/OfflineColumnCatalog/OfflineColumnCatalog";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { readFreshDatasetColumns } from "@/lib/dataDictionaries/loadColumnReplacements/readFreshDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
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
  const { datasetIds, freshColumnCatalog } = options;
  const params = where("dataset_id", "in", datasetIds);
  const cached = DatasetColumnClient.withCache(AvaQueryClient);
  let columns: DatasetColumn.T[];
  if (freshColumnCatalog) {
    columns = await readFreshDatasetColumns({
      datasetIds,
      freshCatalog: freshColumnCatalog,
    });
  } else if (getIsOnline() === false) {
    columns =
      AvaQueryClient.getQueryData<DatasetColumn.T[]>(
        DatasetColumnClient.QueryKeys.getAll(params),
      ) ??
      (await OfflineColumnCatalog.getDatasetColumns(datasetIds)) ??
      (await cached.withEnsureQueryData().getAll(params));
  } else {
    columns = await cached.withFetchQuery().getAll(params);
  }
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
