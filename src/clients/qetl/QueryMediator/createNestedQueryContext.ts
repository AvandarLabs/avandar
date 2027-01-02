import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { createFreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/createFreshColumnCatalog";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  QetlRunnerOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

/**
 * Per-query state threaded through `createQueryRunner` so nested virtual
 * dataset rebuilds reuse fresh catalog reads, fresh SQL definitions, and
 * rebuilt Parquet blobs without repeating work.
 */
export type NestedQueryContext = {
  freshColumnCatalog?: FreshColumnCatalog;
  freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
  rebuiltBlobs: Map<string, Promise<Blob | QueryResult.T<UnknownRow>>>;
  includeNestedConceptLeases: boolean;
  canRetryWithConceptLeases: boolean;
};

/**
 * Creates the per-query nested state for `createQueryRunner` so nested virtual
 * dataset rebuilds deduplicate work and share fresh catalog and virtual SQL
 * reads within one top-level query.
 */
export function createNestedQueryContext(options: {
  runnerOptions: Readonly<QetlRunnerOptions>;
  queryOptions: Readonly<RunQetlQueryOptions>;
}): NestedQueryContext {
  const includeNestedConceptLeases = isRebuildingVirtualDatasets(
    options.queryOptions,
  );
  const snapshot = options.queryOptions.virtualDatasetSnapshot;
  const freshColumnCatalog = includeNestedConceptLeases
    ? createFreshColumnCatalog()
    : undefined;
  if (freshColumnCatalog && snapshot) {
    freshColumnCatalog.isPrivate = true;
  }
  return {
    freshColumnCatalog,
    freshVirtualRecordsByDatasetId:
      includeNestedConceptLeases && !snapshot ? new Map() : undefined,
    rebuiltBlobs: new Map(),
    includeNestedConceptLeases,
    canRetryWithConceptLeases:
      !includeNestedConceptLeases &&
      options.queryOptions.datasetDuckDbLease === undefined &&
      options.runnerOptions.getDuckDbLeaseConceptIds !== undefined,
  };
}

/** Identifies a cached rebuild for a nested parquet query. */
export function getNestedRebuildKey(options: {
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

/** Carries parent authorization and rebuild scope into nested queries. */
export function toNestedQueryOptions(options: {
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
