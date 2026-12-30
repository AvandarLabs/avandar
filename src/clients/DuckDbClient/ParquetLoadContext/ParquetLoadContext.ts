import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

/**
 * Per-load physical header check directives scoped to one awaited
 * `DuckDbClient.loadParquet` call without changing its four base option keys.
 */
export type ParquetLoadCheckContext = Readonly<{
  /** Reads stored Parquet headers even when no `locationJoin` is attached. */
  checkStoredHeaders?: boolean;
  /** Ordered stored input columns that must physically exist for a join. */
  requiredLocationInputColumns?: readonly string[];
}>;

const contextByLease = new WeakMap<
  DatasetDuckDbLease,
  Map<string, ParquetLoadCheckContext>
>();

function _getOrCreateLeaseMap(
  datasetDuckDbLease: DatasetDuckDbLease,
): Map<string, ParquetLoadCheckContext> {
  const existing = contextByLease.get(datasetDuckDbLease);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Map<string, ParquetLoadCheckContext>();
  contextByLease.set(datasetDuckDbLease, created);
  return created;
}

function _restoreLeaseEntry(
  options: Readonly<{
    datasetDuckDbLease: DatasetDuckDbLease;
    leaseMap: Map<string, ParquetLoadCheckContext>;
    previous: ParquetLoadCheckContext | undefined;
    tableName: string;
  }>,
): void {
  const { datasetDuckDbLease, leaseMap, previous, tableName } = options;
  if (previous !== undefined) {
    leaseMap.set(tableName, previous);
    return;
  }
  leaseMap.delete(tableName);
  if (leaseMap.size === 0) {
    contextByLease.delete(datasetDuckDbLease);
  }
}

/**
 * Scoped internal load context keyed by lease object and dataset name.
 *
 * Installed by `RelationLoading` around one awaited `DuckDbClient.loadParquet`
 * call and read by `loadParquetIntoDuckDb` to verify physical headers on cold
 * unknown settings or joined loads without altering public `loadParquet` keys.
 */
export const ParquetLoadContext = {
  /**
   * Installs `context` for `(datasetDuckDbLease, tableName)` around
   * `operation`.
   */
  runWithContext: async <Result>(
    options: Readonly<{
      datasetDuckDbLease: DatasetDuckDbLease;
      tableName: string;
      context: ParquetLoadCheckContext;
    }>,
    operation: () => Promise<Result>,
  ): Promise<Result> => {
    const leaseMap = _getOrCreateLeaseMap(options.datasetDuckDbLease);
    const previous = leaseMap.get(options.tableName);
    leaseMap.set(options.tableName, options.context);
    try {
      return await operation();
    } finally {
      _restoreLeaseEntry({
        datasetDuckDbLease: options.datasetDuckDbLease,
        leaseMap,
        previous,
        tableName: options.tableName,
      });
    }
  },

  /** Returns the active context for `(datasetDuckDbLease, tableName)`. */
  get: (
    options: Readonly<{
      datasetDuckDbLease: DatasetDuckDbLease;
      tableName: string;
    }>,
  ): ParquetLoadCheckContext | undefined => {
    return contextByLease
      .get(options.datasetDuckDbLease)
      ?.get(options.tableName);
  },
};
