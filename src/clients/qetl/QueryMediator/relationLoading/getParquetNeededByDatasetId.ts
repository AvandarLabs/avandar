import { getIsOnline } from "@avandar/browser-utils";
import { makeBucketRecord, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { readFreshDatasetColumns } from "@/lib/dataDictionaries/loadColumnReplacements/readFreshDatasetColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetColumnSource,
  NeededColumnsByDatasetId,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

function _hasFiniteColumnSet({
  neededByDatasetId,
  datasetIds,
}: {
  neededByDatasetId: NeededColumnsByDatasetId;
  datasetIds: readonly Dataset.Id[];
}): boolean {
  return datasetIds.some((datasetId) => {
    return (neededByDatasetId[datasetId] ?? "all") !== "all";
  });
}

/**
 * Maps query-facing names to Parquet headers. Skips the column catalog when
 * every dataset already needs `"all"` or when the session's relations are
 * `stored`.
 */
export async function getParquetNeededByDatasetId(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
    freshColumnCatalog?: FreshColumnCatalog;
  }>,
): Promise<NeededColumnsByDatasetId> {
  if (
    options.datasetColumnSource === "stored" ||
    !_hasFiniteColumnSet({
      neededByDatasetId: options.neededByDatasetId,
      datasetIds: options.datasetIds,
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
    : await (
        getIsOnline() === false
          ? cached.withEnsureQueryData()
          : cached.withFetchQuery()
      ).getAll(where("dataset_id", "in", options.datasetIds));
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  return Object.fromEntries(
    options.datasetIds.map((datasetId) => {
      return [
        datasetId,
        getParquetColumnNamesFromNeeded({
          datasetColumns: columnsByDatasetId[datasetId] ?? [],
          needed: options.neededByDatasetId[datasetId] ?? "all",
        }),
      ];
    }),
  );
}
