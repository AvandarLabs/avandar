import { makeBucketRecord, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetColumnSource,
  NeededColumnsByDatasetId,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

function _hasFiniteColumnSet(
  neededByDatasetId: NeededColumnsByDatasetId,
  datasetIds: readonly Dataset.Id[],
): boolean {
  return datasetIds.some((datasetId) => {
    return (neededByDatasetId[datasetId] ?? "all") !== "all";
  });
}

/**
 * Maps query-facing names to Parquet headers. Skips the column catalog when
 * every dataset already needs `"all"`, so an `"all"` cache hit still costs
 * no extra dataset-column read, and when the session's relations are
 * `stored`, whose Parquet headers already are the query-facing names.
 */
async function _getParquetNeededByDatasetId(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
  }>,
): Promise<NeededColumnsByDatasetId> {
  if (
    options.datasetColumnSource === "stored" ||
    !_hasFiniteColumnSet(options.neededByDatasetId, options.datasetIds)
  ) {
    return options.neededByDatasetId;
  }
  const columns = await DatasetColumnClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", options.datasetIds));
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

/**
 * The Parquet columns each of the query's datasets must hold: the columns
 * its SQL and concept relations read, overridden by any set the caller
 * states, mapped to Parquet headers.
 *
 * Called by `_loadQueryRelations` before it probes either relation tier.
 */
export async function getNeededParquetColumnsForQuery(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
  }>,
): Promise<NeededColumnsByDatasetId> {
  const { queryOptions } = options;
  const inferred = getNeededColumnsFromQuery({
    conceptRelations: queryOptions.conceptRelations,
    datasetIds: queryOptions.queryDependencies,
    rawSql: queryOptions.rawSql,
  });
  return _getParquetNeededByDatasetId({
    datasetColumnSource: options.datasetColumnSource,
    datasetIds: queryOptions.queryDependencies,
    // A caller-stated set replaces inference for the datasets it names, and
    // only those. Inference reads a select list, which a `CREATE TABLE AS
    // SELECT` does not expose, so without an override that shape always
    // acquires `"all"`.
    neededByDatasetId: {
      ...inferred,
      ...queryOptions.neededColumnsByDatasetId,
    },
  });
}
