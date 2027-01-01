/**
 * Shared dataset-column catalog reader supporting ordinary cache fallback on
 * transient failure or strict fail-closed reads when callers require current
 * catalog validation. Kept strictly separate from location settings and
 * found-location reads so permissive fallback never applies to location
 * snapshots.
 */

import { isDefined, propEq, where } from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getRefusedReadStatusFromError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getDatasetIdsFromQueryKey } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

type FetchOrdinaryColumnsOptions<Row> = Readonly<{
  queryClient: QueryClient;
  queryKey: QueryKey;
  datasetIds: readonly Dataset.Id[];
  allowStaleFallback: boolean;
  fetch: () => Promise<Row[]>;
  getOtherCachedRows: () => Row[] | undefined;
}>;

/**
 * These datasets' columns from the newest cached read that named each one, or
 * `undefined` unless every dataset is covered. Lets a virtual dataset's sources
 * be read together offline when they were only ever read apart.
 */
function _getColumnsFromOtherReads(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    queryClient: QueryClient;
    queryKey: QueryKey;
  }>,
): DatasetColumn.T[] | undefined {
  const reads = options.queryClient
    .getQueryCache()
    .findAll({ queryKey: options.queryKey.slice(0, 2) })
    .filter((query) => {
      return Array.isArray(query.state.data);
    })
    .toSorted((first, second) => {
      return second.state.dataUpdatedAt - first.state.dataUpdatedAt;
    });
  const columnsPerDataset = options.datasetIds.map((datasetId) => {
    const columns = reads.find((query) => {
      return getDatasetIdsFromQueryKey(query.queryKey).includes(datasetId);
    })?.state.data as DatasetColumn.T[] | undefined;
    return columns?.filter(propEq("datasetId", datasetId));
  });
  return columnsPerDataset.every(isDefined)
    ? columnsPerDataset.flat()
    : undefined;
}

async function _fetchOrCachedOrdinary<Row>(
  options: FetchOrdinaryColumnsOptions<Row>,
): Promise<Row[] | undefined> {
  const isScopeCurrent = LocationReadScope.captureCurrentCheck(
    options.datasetIds,
  );
  try {
    const rows = await options.fetch();
    return isScopeCurrent() ? rows : undefined;
  } catch (error) {
    LocationReadScope.revokeAfterRefusedRead({
      error,
      datasetIds: options.datasetIds,
      isScopeCurrent,
    });
    if (
      !options.allowStaleFallback ||
      !isScopeCurrent() ||
      getRefusedReadStatusFromError(error) !== undefined
    ) {
      throw error;
    }
    const cachedRows =
      options.queryClient.getQueryData<Row[]>(options.queryKey) ??
      options.getOtherCachedRows();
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
 * transient failure when `allowStaleFallback` is enabled (the default). A read
 * the server refuses never falls back and ends access to the datasets.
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
  const params = where("dataset_id", "in", datasetIds);
  const queryKey = DatasetColumnClient.QueryKeys.getAll(params);
  try {
    return await _fetchOrCachedOrdinary({
      queryClient,
      queryKey,
      datasetIds,
      allowStaleFallback,
      fetch: () => {
        return _fetchDatasetColumns({
          datasetIds,
          queryClient,
          queryKey,
          readOverride,
        });
      },
      getOtherCachedRows: () => {
        return _getColumnsFromOtherReads({ datasetIds, queryClient, queryKey });
      },
    });
  } catch (error) {
    _logColumnReadFailure({ allowStaleFallback, error });
    return undefined;
  }
}
