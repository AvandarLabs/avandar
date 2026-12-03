import { makeIdLookupRecord, promiseMap } from "@avandar/utils";
import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createRegistryForFetch } from "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { probeStorageRelationCache } from "@/clients/qetl/QueryMediator/relationLoading/probeStorageRelationCache";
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
  relationSource: RelationSource;
  datasetDuckDbLease: DatasetDuckDbLease;
  runQuery: QetlRunQuery;
  relationRegistry: RelationRegistry;
  neededByDatasetId: NeededColumnsByDatasetId;
  growFromColumnsByDatasetId: NeededColumnsByDatasetId;
};

/** Input to {@link RelationLoading.fetchRelationBytes}. */
type FetchRelationBytesOptions = {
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

/**
 * Keeps a replacement from naming a column the loaded Parquet does not hold.
 *
 * The replacement clauses become `SELECT * EXCLUDE (…) , … AS …`, and DuckDB
 * binds `EXCLUDE` against the file's real header, so an excluded column that
 * was projected away fails the view's creation outright. Every relation was
 * `"all"` when these clauses were written, so the mismatch could not arise;
 * now that a query can load a subset, the replacements have to be narrowed to
 * that subset too.
 */
function _isReplacementInLoadedRelation(
  loadedColumns: readonly string[] | "all",
  replacement: Readonly<ColumnReplacement>,
): boolean {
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

/**
 * Fetches one relation's bytes, through the wrapper the registry resolves.
 *
 * The storage cache is **not** consulted here:
 * `RelationLoading.probeStorageRelationCache` ran before dispatch, so
 * everything reaching this function is already known to be a miss. A
 * wrapper must never consult a cache either, which is why the probe belongs
 * to the mediator rather than to either side of this call.
 *
 * `workspaceId` comes from the dataset record rather than from session state,
 * which is why no workspace has to be threaded down from the query runner. The
 * public session has no workspace of its own, so deriving it per relation is
 * what lets both sessions share one path.
 */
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
 * reports each dataset as its bytes arrive.
 *
 * A virtual dataset's source runs its own QETL query under the same dataset
 * lease, which loads further tables into the shared queryable relation cache.
 * So these fetches must stay sequential rather than racing each other on that
 * shared cache.
 */
async function _fetchRelationBytes(
  options: Readonly<FetchRelationBytesOptions>,
): Promise<AcquiredRelationBytes[]> {
  const relationRegistry = createRegistryForFetch(options);

  return options.relationSources.reduce<Promise<AcquiredRelationBytes[]>>(
    async (priorBytesPromise, relationSource) => {
      // Chaining on the prior promise is what keeps the fetches sequential:
      // one source's nested query can load tables the next one reads.
      // react-doctor-disable-next-line
      const priorBytes = await priorBytesPromise;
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

async function _writeStoredRelationBytes(
  options: Readonly<{
    principalKey: PrincipalKey;
    relationCache: RelationCachePort;
    relationsToStore: readonly AcquiredRelationBytes[];
  }>,
): Promise<void> {
  await promiseMap(options.relationsToStore, async (relation) => {
    try {
      await options.relationCache.write({
        identity: {
          principal: options.principalKey,
          relation: { kind: "dataset", id: relation.datasetId },
          definition: relation.definition,
          sourceVersion: undefined,
        },
        columns: relation.columns,
        payload: relation.parquetBlob,
        staleAt: relation.staleAt,
      });
    } catch (error) {
      _relationLogger.error(
        `Failed to cache relation ${relation.datasetId}; the query continues`,
        { error },
      );
    }
  });
}

/**
 * The projection key to record with a loaded view: none for a `stored`
 * session, which has no projection, the catalog's key when it was read, and
 * {@link UNREAD_PROJECTION_KEY} when the catalog could not be read, so the
 * next query that reads it rebuilds the view.
 */
function _getRecordedProjectionKey(
  columnReplacements: LoadedColumnReplacements | undefined,
  datasetId: Dataset.Id,
): string | undefined {
  if (columnReplacements === undefined) {
    return undefined;
  }
  return (
    columnReplacements.projectionKeyByDatasetId[datasetId] ??
    UNREAD_PROJECTION_KEY
  );
}

/**
 * Writes newly acquired relations to the storage tier and loads every relation
 * into the queryable tier, each with its own replacements, narrowed to the
 * columns it holds, and records the projection key its view was built with
 * and the definition its rows were built from.
 *
 * `relationsToStore` is passed separately rather than derived, because the
 * caller already knows which relations came out of the cache and which were
 * just acquired.
 *
 * A write failure does not fail the query. The bytes are in hand and the
 * queryable tier is about to receive them, so a full disk costs the next
 * query a re-fetch rather than costing this one its result.
 *
 * Nothing here reads the dataset catalog. The runner reads it once per query,
 * and never in a `stored` session, whose visitor may hold no grant on
 * `dataset_columns`.
 */
async function _loadRelationBytes(
  options: Readonly<LoadRelationBytesOptions>,
): Promise<void> {
  await _writeStoredRelationBytes(options);
  await promiseMap(options.relations, async (relation) => {
    const replacements =
      options.columnReplacements?.replacementsByDatasetId[relation.datasetId] ??
      [];
    await DuckDbClient.loadParquet({
      tableName: relation.datasetId,
      blob: relation.parquetBlob,
      datasetDuckDbLease: options.datasetDuckDbLease,
      // Narrowed here, after the replacements were built from every column
      // of the dataset, so a conversion still knows its keep-original copy.
      columnReplacements: makeIdLookupRecord(
        replacements.filter((replacement) => {
          return _isReplacementInLoadedRelation(relation.columns, replacement);
        }),
        { key: "originalName" },
      ),
    });
    QueryableRelationColumns.remember({
      datasetId: relation.datasetId,
      columns: relation.columns,
      staleAt: relation.staleAt,
      projectionKey: _getRecordedProjectionKey(
        options.columnReplacements,
        relation.datasetId,
      ),
      definition: relation.definition,
    });
  });
}

/** Probes the storage cache, fetches misses, then loads bytes for a query. */
export const RelationLoading = {
  probeStorageRelationCache,
  fetchRelationBytes: _fetchRelationBytes,
  loadRelationBytes: _loadRelationBytes,
};
