/**
 * Shared ordinary dataset-column catalog reader with cache fallback on read
 * failure. Kept strictly separate from location settings and found-location
 * reads so permissive column fallback never applies to location snapshots.
 */

import { where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

function _isSessionGenerationStale(generationBefore: number): boolean {
  return (
    LocationReadScope.isSignedOut() ||
    LocationReadScope.getSessionGeneration() !== generationBefore
  );
}

async function _fetchOrCachedOrdinary<Row>(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    generationBefore: number;
    fetch: () => Promise<Row[]>;
  }>,
): Promise<Row[] | undefined> {
  try {
    const rows = await options.fetch();
    return _isSessionGenerationStale(options.generationBefore)
      ? undefined
      : rows;
  } catch (error) {
    if (_isSessionGenerationStale(options.generationBefore)) {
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

/** Reads dataset columns with ordinary cache fallback on transient failure. */
export async function readDatasetColumnsWithFallback(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    queryClient: QueryClient;
    readOverride?: (
      datasetIds: readonly Dataset.Id[],
    ) => Promise<DatasetColumn.T[]>;
  }>,
): Promise<DatasetColumn.T[] | undefined> {
  const { datasetIds, queryClient, readOverride } = options;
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
      fetch: () => {
        return readOverride !== undefined
          ? queryClient.fetchQuery({
              queryKey,
              queryFn: () => {
                return readOverride(datasetIds);
              },
            })
          : DatasetColumnClient.withCache(queryClient)
              .withFetchQuery()
              .getAll(params);
      },
    });
  } catch (error) {
    Logger.error(
      "Could not read dataset columns; the datasets load with no replacements",
      { error },
    );
    return undefined;
  }
}
