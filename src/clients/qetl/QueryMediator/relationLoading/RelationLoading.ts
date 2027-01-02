import { makeIdLookupRecord } from "@avandar/utils";
import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createRegistryForFetch } from "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import {
  probeStorageRelationCache,
  writeStoredRelationBytes,
} from "@/clients/qetl/QueryMediator/relationLoading/storageRelationCacheOps";
import { getWrapperForRef } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LogicalDefinition,
  PrincipalKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  AcquiredRelationBytes,
  ColumnReplacement,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { RelationRegistry } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import type { ILogger } from "@avandar/logger";

type FetchRelationSourceOptions = {
  signal?: AbortSignal;
  relationSource: RelationSource;
  datasetDuckDbLease: DatasetDuckDbLease;
  runQuery: QetlRunQuery;
  relationRegistry: RelationRegistry;
  neededByDatasetId: NeededColumnsByDatasetId;
  growFromColumnsByDatasetId: NeededColumnsByDatasetId;
};

/** Input to {@link RelationLoading.fetchRelationBytes}. */
type FetchRelationBytesOptions = {
  signal?: AbortSignal;
  datasetDuckDbLease: DatasetDuckDbLease;
  growFromColumnsByDatasetId: NeededColumnsByDatasetId;
  neededByDatasetId: NeededColumnsByDatasetId;
  relationSources: readonly RelationSource[];
  runQuery: QetlRunQuery;
  /** Called after each source's bytes arrive, in fetch order. */
  onRelationFetched?: RelationFetchedListener;
};

/** Input to {@link RelationLoading.loadRelationBytes}. */
type LoadRelationBytesOptions = {
  signal?: AbortSignal;
  /**
   * The catalog's replacements and projection keys for the query's datasets,
   * or undefined for a `stored` session, whose relations load as their
   * Parquet holds them.
   */
  columnReplacements: LoadedColumnReplacements | undefined;
  relations: readonly AcquiredRelationBytes[];
  relationsToStore: readonly AcquiredRelationBytes[];
  datasetDuckDbLease: DatasetDuckDbLease;
  relationCache: RelationCachePort;
  principalKey: PrincipalKey;
};

/** Named so wrapper diagnostics are attributable to relation acquisition. */
const _relationLogger: ILogger = Logger.appendName("QetlRelations");

/** Excludes replacements for columns absent from the loaded Parquet. */
function _isReplacementInLoadedRelation({
  loadedColumns,
  replacement,
}: {
  loadedColumns: readonly string[] | "all";
  replacement: Readonly<ColumnReplacement>;
}): boolean {
  return (
    loadedColumns === "all" ||
    loadedColumns.includes(replacement.originalName) ||
    (replacement.alias !== undefined &&
      loadedColumns.includes(replacement.alias))
  );
}

async function _projectAcquiredBlob(
  options: Readonly<{
    columns: readonly string[] | "all";
    datasetDuckDbLease: DatasetDuckDbLease;
    parquetBlob: Blob;
  }>,
): Promise<Blob> {
  if (options.columns === "all") {
    return options.parquetBlob;
  }
  return DuckDbClient.projectParquetBlob({
    columns: options.columns,
    datasetDuckDbLease: options.datasetDuckDbLease,
    parquetBlob: options.parquetBlob,
  });
}

/** The definition a relation source's rows are produced from, if it has one. */
function _getRelationDefinition(
  relationSource: Readonly<RelationSource>,
): LogicalDefinition | undefined {
  return relationSource.sourceType === "virtual"
    ? makeVirtualRelationDefinition(relationSource.sourceDataset.rawSql)
    : undefined;
}

/** Fetches one relation's bytes through the wrapper the registry resolves. */
async function _fetchRelationSource(
  options: Readonly<FetchRelationSourceOptions>,
): Promise<AcquiredRelationBytes> {
  const { dataset } = options.relationSource;
  const ref = { kind: "dataset", id: dataset.id } as const;
  const wrapper = getWrapperForRef(options.relationRegistry, ref);

  if (!wrapper?.acquire) {
    throw new Error(
      `No wrapper can acquire dataset '${dataset.id}' (${dataset.name})`,
    );
  }

  const acquireSet = unionColumnSets(
    options.neededByDatasetId[dataset.id] ?? "all",
    options.growFromColumnsByDatasetId[dataset.id] ?? [],
  );
  const acquired = await wrapper.acquire(
    { ref, columns: acquireSet },
    { workspaceId: dataset.workspaceId, logger: _relationLogger },
  );
  options.signal?.throwIfAborted();
  return {
    columns: acquireSet,
    datasetId: dataset.id,
    definition: _getRelationDefinition(options.relationSource),
    parquetBlob: await _projectAcquiredBlob({
      columns: acquireSet,
      datasetDuckDbLease: options.datasetDuckDbLease,
      parquetBlob: acquired.parquetBlob,
    }),
    staleAt:
      acquired.maxAgeMs === undefined
        ? undefined
        : Date.now() + acquired.maxAgeMs,
  };
}

/**
 * Fetches each relation's parquet bytes, one relation source at a time, and
 * reports each dataset as its bytes arrive. Sequential so nested virtual
 * dataset queries never race on the shared queryable relation cache.
 */
async function _fetchRelationBytes(
  options: Readonly<FetchRelationBytesOptions>,
): Promise<AcquiredRelationBytes[]> {
  const relationRegistry = createRegistryForFetch(options);

  return options.relationSources.reduce<Promise<AcquiredRelationBytes[]>>(
    async (priorBytesPromise, relationSource) => {
      // Chaining on the prior promise keeps fetches sequential.
      // react-doctor-disable-next-line
      const priorBytes = await priorBytesPromise;
      options.signal?.throwIfAborted();
      // react-doctor-disable-next-line
      const relationBytes = await _fetchRelationSource({
        ...options,
        relationSource,
        relationRegistry,
      });
      notifyRelationFetched(
        options.onRelationFetched,
        relationSource.dataset.id,
      );
      return priorBytes.concat(relationBytes);
    },
    Promise.resolve([]),
  );
}

/**
 * The projection key to record with a loaded view: none for a `stored`
 * session, the catalog's key when read, or `UNREAD_PROJECTION_KEY` otherwise.
 */
function _getRecordedProjectionKey({
  columnReplacements,
  datasetId,
}: {
  columnReplacements: LoadedColumnReplacements | undefined;
  datasetId: Dataset.Id;
}): string | undefined {
  if (columnReplacements === undefined) {
    return undefined;
  }
  return (
    columnReplacements.projectionKeyByDatasetId[datasetId] ??
    UNREAD_PROJECTION_KEY
  );
}

async function _loadQueryableRelation({
  options,
  relation,
}: Readonly<{
  options: Readonly<LoadRelationBytesOptions>;
  relation: LoadRelationBytesOptions["relations"][number];
}>): Promise<void> {
  options.signal?.throwIfAborted();
  const replacements =
    options.columnReplacements?.replacementsByDatasetId[relation.datasetId] ??
    [];
  if (options.signal) {
    QueryableRelationColumns.forget(relation.datasetId);
  }
  await DuckDbClient.loadParquet({
    ...(options.signal ? { signal: options.signal } : {}),
    tableName: relation.datasetId,
    blob: relation.parquetBlob,
    datasetDuckDbLease: options.datasetDuckDbLease,
    filtersColumnReplacementsToFile:
      relation.columns === "all" && relation.definition?.kind === "virtual_sql",
    columnReplacements: makeIdLookupRecord(
      replacements.filter((replacement) => {
        return _isReplacementInLoadedRelation({
          loadedColumns: relation.columns,
          replacement,
        });
      }),
      { key: "originalName" },
    ),
  });
  // Cancellation can race a successful load's return to this caller.
  if (options.signal?.aborted) {
    DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(relation.datasetId);
    options.signal.throwIfAborted();
  }
  QueryableRelationColumns.remember({
    datasetId: relation.datasetId,
    columns: relation.columns,
    staleAt: relation.staleAt,
    projectionKey: _getRecordedProjectionKey({
      columnReplacements: options.columnReplacements,
      datasetId: relation.datasetId,
    }),
  });
}

/**
 * Writes newly acquired relations to the storage tier and loads every relation
 * into the queryable tier, each with its own replacements narrowed to the
 * columns it holds.
 */
async function _loadRelationBytes(
  options: Readonly<LoadRelationBytesOptions>,
): Promise<void> {
  await writeStoredRelationBytes({ ...options, logger: _relationLogger });
  const loads = options.relations.map((relation) => {
    return _loadQueryableRelation({ options, relation });
  });
  try {
    await Promise.all(loads);
  } catch (error) {
    if (options.signal) {
      // All started loads must finish cleanup under this lease.
      await Promise.allSettled(loads);
      options.signal.throwIfAborted();
    }
    throw error;
  }
}

/** Probes the storage cache, fetches misses, then loads bytes for a query. */
export const RelationLoading = {
  /** Probe storage relation cache exposed by `RelationLoading`. */
  probeStorageRelationCache,
  /** Fetches relation bytes. */
  fetchRelationBytes: _fetchRelationBytes,
  /** Loads relation bytes. */
  loadRelationBytes: _loadRelationBytes,
};
