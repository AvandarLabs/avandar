import { isRebuildingVirtualDatasets } from "./isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import type { RunQetlQueryOptions } from "./QueryMediator.types";

function _getRebuildKeyFromQueryOptions(options: {
  queryOptions: RunQetlQueryOptions;
  nestedOptions: RunQetlQueryOptions;
}): string | undefined {
  const { queryOptions, nestedOptions } = options;
  const datasetId = nestedOptions.derivedDatasetId;
  if (
    !isRebuildingVirtualDatasets(queryOptions) ||
    nestedOptions.returnType !== "parquet" ||
    datasetId === undefined
  ) {
    return undefined;
  }
  const assertionRootId = queryOptions.derivedDatasetId ?? datasetId;
  return queryOptions.assertQueryRelations === undefined
    ? datasetId
    : `${assertionRootId}:${datasetId}`;
}

function _makeNestedQueryOptionsFromQueryOptions(options: {
  queryOptions: RunQetlQueryOptions;
  nestedOptions: RunQetlQueryOptions;
}): RunQetlQueryOptions {
  const { queryOptions, nestedOptions } = options;
  return {
    ...nestedOptions,
    isNestedQuery: true,
    derivedDatasetId:
      queryOptions.derivedDatasetId ?? nestedOptions.derivedDatasetId,
    rebuildVirtualDatasets: queryOptions.rebuildVirtualDatasets,
    virtualDatasetSnapshot: queryOptions.virtualDatasetSnapshot,
    ...(queryOptions.virtualDatasetSnapshot && queryOptions.signal
      ? {
          signal: nestedOptions.signal
            ? AbortSignal.any([queryOptions.signal, nestedOptions.signal])
            : queryOptions.signal,
        }
      : {}),
    ...(queryOptions.assertQueryRelations
      ? { assertQueryRelations: queryOptions.assertQueryRelations }
      : {}),
  };
}

/** Derives nested query options and the key used to reuse a rebuild. */
export const NestedQueryOptions = {
  /** Identifies a cached rebuild for a nested parquet query. */
  getRebuildKeyFromQueryOptions: _getRebuildKeyFromQueryOptions,
  /** Carries parent authorization and rebuild scope into nested queries. */
  makeFromQueryOptions: _makeNestedQueryOptionsFromQueryOptions,
};
