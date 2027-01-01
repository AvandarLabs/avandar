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
    freshVirtualRecordsByDatasetId: includeNestedConceptLeases && !snapshot
      ? new Map()
      : undefined,
    rebuiltBlobs: new Map(),
    includeNestedConceptLeases,
    canRetryWithConceptLeases:
      !includeNestedConceptLeases &&
      options.queryOptions.datasetDuckDbLease === undefined &&
      options.runnerOptions.getDuckDbLeaseConceptIds !== undefined,
  };
}
