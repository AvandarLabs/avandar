import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { createFreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  QetlRunnerOptions,
  RunQetlQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

/** Per-query state shared across nested virtual dataset rebuilds. */
export type NestedQueryContext = {
  freshColumnCatalog?: FreshColumnCatalog;
  freshVirtualRecordsByDatasetId?: Map<Dataset.Id, VirtualDataset.T>;
  rebuiltBlobs: Map<string, Promise<Blob | QueryResult.T<UnknownRow>>>;
  includeNestedConceptLeases: boolean;
  canRetryWithConceptLeases: boolean;
};

/** Creates the nested query context for a top-level query run. */
export function createNestedQueryContext(options: {
  runnerOptions: Readonly<QetlRunnerOptions>;
  queryOptions: Readonly<RunQetlQueryOptions>;
}): NestedQueryContext {
  const includeNestedConceptLeases = isRebuildingVirtualDatasets(
    options.queryOptions,
  );
  return {
    freshColumnCatalog: includeNestedConceptLeases
      ? createFreshColumnCatalog()
      : undefined,
    freshVirtualRecordsByDatasetId: includeNestedConceptLeases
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
