/**
 * Shared dataset-column catalog reader supporting ordinary cache fallback on
 * transient failure or strict fail-closed reads when callers require current
 * catalog validation. Kept strictly separate from location settings and
 * found-location reads so permissive fallback never applies to location
 * snapshots.
 */

import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

type FetchOrdinaryColumnsOptions<Row> = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  generationBefore: number;
  allowStaleFallback: boolean;
  fetch: () => Promise<Row[]>;
}>;

function _isSessionGenerationStale(generationBefore: number): boolean {
  return (
    LocationReadScope.isSignedOut() ||
    LocationReadScope.getSessionGeneration() !== generationBefore
  );
}

async function _fetchOrCachedOrdinary<Row>(
  options: FetchOrdinaryColumnsOptions<Row>,
): Promise<Row[] | undefined> {
  try {
    const rows = await options.fetch();
    return _isSessionGenerationStale(options.generationBefore)
      ? undefined
      : rows;
  } catch (error) {
    if (
      !options.allowStaleFallback ||
      _isSessionGenerationStale(options.generationBefore)
    ) {
      throw error;
    }
    const cachedRows = options.queryClient.getQueryData<Row[]>(
      options.queryKey,
    );
    if (cachedRows === undefined) {
      throw error;
    }
    return cachedRows;
  }
}

function _fetchDatasetColumns(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    queryClient: QueryClient;
    queryKey: QueryKey;
    readOverride?: (
      datasetIds: readonly Dataset.Id[],
    ) => Promise<DatasetColumn.T[]>;
  }>,
): Promise<DatasetColumn.T[]> {
  const { datasetIds, queryClient, readOverride } = options;
  if (readOverride !== undefined) {
    return queryClient.fetchQuery({
      queryKey: DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", datasetIds),
      ),
      queryFn: () => {
        return readOverride(datasetIds);
      },
    });
  }
  const params = where("dataset_id", "in", datasetIds);
  return DatasetColumnClient.withCache(queryClient)
    .withFetchQuery()
    .getAll(params);
}

function _logColumnReadFailure(
  options: Readonly<{ allowStaleFallback: boolean; error: unknown }>,
): void {
  if (!options.allowStaleFallback) {
    Logger.error("Could not read dataset columns in strict catalog mode");
    return;
  }
  Logger.error(
    "Could not read dataset columns; the datasets load with no replacements",
    { error: options.error },
  );
}

/**
 * Reads dataset columns, optionally falling back to cached entries on
 * transient failure when `allowStaleFallback` is enabled (the default).
 */
export async function readDatasetColumnsWithFallback(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    queryClient: QueryClient;
    allowStaleFallback?: boolean;
    readOverride?: (
      datasetIds: readonly Dataset.Id[],
    ) => Promise<DatasetColumn.T[]>;
  }>,
): Promise<DatasetColumn.T[] | undefined> {
  const { datasetIds, queryClient, readOverride } = options;
  const allowStaleFallback = options.allowStaleFallback ?? true;
  if (datasetIds.length === 0) {
    return [];
  }
  LocationSnapshots.ensureObserved(queryClient);
  const generationBefore = LocationReadScope.getSessionGeneration();
  const params = where("dataset_id", "in", datasetIds);
  const queryKey = DatasetColumnClient.QueryKeys.getAll(params);
  try {
    return await _fetchOrCachedOrdinary({
      queryClient,
      queryKey,
      generationBefore,
      allowStaleFallback,
      fetch: () => {
        return _fetchDatasetColumns({
          datasetIds,
          queryClient,
          queryKey,
          readOverride,
        });
      },
    });
  } catch (error) {
    _logColumnReadFailure({ allowStaleFallback, error });
    return undefined;
  }
}
