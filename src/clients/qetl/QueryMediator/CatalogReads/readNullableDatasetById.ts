import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryClient } from "@tanstack/react-query";

/** Non-persisted query key tuple for nullable `DatasetClient.getById` reads. */
export type NullableDatasetByIdQueryKey = readonly [
  "DatasetClient",
  "getByIdNullable",
  Readonly<{ id: Dataset.Id }>,
];

/**
 * Builds the non-persisted TanStack query key for nullable dataset lookups.
 * Keeps the `DatasetClient` prefix so scope invalidations clear it too.
 */
export function getNullableDatasetByIdQueryKey(
  datasetId: Dataset.Id,
): NullableDatasetByIdQueryKey {
  return ["DatasetClient", "getByIdNullable", { id: datasetId }] as const;
}

async function _fetchDatasetRow(
  options: Readonly<{ datasetId: Dataset.Id; queryClient: QueryClient }>,
): Promise<Dataset.T | null> {
  const { datasetId, queryClient } = options;
  const isScopeCurrent = LocationReadScope.captureCurrentCheck([datasetId]);
  try {
    return await queryClient.fetchQuery<Dataset.T | null>({
      queryKey: getNullableDatasetByIdQueryKey(datasetId),
      meta: { persist: false },
      queryFn: async () => {
        return (await DatasetClient.getById({ id: datasetId })) ?? null;
      },
    });
  } catch (error) {
    LocationReadScope.revokeAfterRefusedRead({
      error,
      datasetIds: [datasetId],
      isScopeCurrent,
    });
    throw error;
  }
}

/**
 * Reads a single dataset through TanStack Query without throwing when
 * `DatasetClient.getById` resolves to `undefined`. Uses a dedicated
 * non-persisted `DatasetClient` query key, removes `null` absence entries so
 * denial is never sticky across restored access, and lets transport errors
 * propagate untouched. A read the server refuses also ends location access.
 */
export async function readNullableDatasetById(
  options: Readonly<{
    datasetId: Dataset.Id;
    queryClient: QueryClient;
  }>,
): Promise<Dataset.T | undefined> {
  const queryKey = getNullableDatasetByIdQueryKey(options.datasetId);
  const result = await _fetchDatasetRow(options);
  if (result === null) {
    const liveQuery = options.queryClient.getQueryCache().find({
      queryKey,
      exact: true,
    });
    if (
      liveQuery?.state.data === null &&
      liveQuery.state.fetchStatus !== "fetching"
    ) {
      options.queryClient.removeQueries({ queryKey, exact: true });
    }
    return undefined;
  }
  return result;
}
