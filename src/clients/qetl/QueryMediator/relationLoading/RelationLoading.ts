import {
  isDefined,
  MIMEType,
  makeIdLookupRecord,
  promiseMap,
  prop,
} from "@avandar/utils";
import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createRegistryForFetch } from "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch";
import { UNREAD_PROJECTION_KEY } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { getWrapperForRef } from "@/clients/qetl/RelationRegistry/RelationRegistry";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LogicalDefinition,
  PrincipalKey,
  RelationCacheKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  RelationCachePort,
  RelationCacheProbeHit,
  RelationCacheProbeMiss,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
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

/** Input to {@link RelationLoading.probeStorageRelationCache}. */
type ProbeStorageRelationCacheOptions = {
  datasetIds: readonly Dataset.Id[];
  neededByDatasetId: NeededColumnsByDatasetId;
  relationCache: RelationCachePort;
  principalKey: PrincipalKey;
  /**
   * Each virtual dataset's definition, by dataset id. Others probe with
   * none.
   */
  definitionByDatasetId?: Readonly<Record<string, LogicalDefinition>>;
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

/**
 * The cache key for one dataset relation under one principal and column set.
 *
 * `definition` is a virtual dataset's SQL, so an edited definition is a
 * miss, and undefined for every other dataset. `sourceVersion` is undefined:
 * a plain dataset has no freshness token yet.
 */
function _toDatasetCacheKey(
  options: Readonly<{
    columns: readonly string[] | "all";
    datasetId: Dataset.Id;
    definition: LogicalDefinition | undefined;
    principalKey: PrincipalKey;
  }>,
): RelationCacheKey {
  return {
    principal: options.principalKey,
    relation: { kind: "dataset", id: options.datasetId },
    definition: options.definition,
    sourceVersion: undefined,
    columns: options.columns,
  };
}

/**
 * Every cached payload is Parquet, but one written before acquisition typed
 * its blobs carries no type, and `registerParquetFile` refuses an untyped
 * blob. Re-typing it on the way out keeps such an entry loadable instead of
 * failing every query that reads it.
 */
function _asParquetBlob(blob: Blob): Blob {
  return blob.type === MIMEType.APPLICATION_PARQUET
    ? blob
    : new Blob([blob], { type: MIMEType.APPLICATION_PARQUET });
}

async function _readStorageCacheHit(
  options: Readonly<{
    hit: RelationCacheProbeHit;
    relationCache: RelationCachePort;
  }>,
): Promise<AcquiredRelationBytes | undefined> {
  const payload = await options.relationCache.readPayload(options.hit.entry);
  if (payload === undefined) {
    return undefined;
  }
  await options.relationCache.touch(options.hit.entry.identityKey);
  if (options.hit.key.relation.kind !== "dataset") {
    return undefined;
  }
  return {
    columns: options.hit.entry.columns,
    datasetId: options.hit.key.relation.id,
    definition: options.hit.key.definition,
    parquetBlob: _asParquetBlob(payload),
    staleAt: options.hit.entry.staleAt,
  };
}

function _toGrowFromColumnsByDatasetId(
  misses: readonly RelationCacheProbeMiss[],
): Record<string, readonly string[] | "all"> {
  return Object.fromEntries(
    misses.flatMap((miss) => {
      return miss.growFrom === undefined
        ? []
        : [[miss.key.relation.id, miss.growFrom.columns]];
    }),
  );
}

function _toStorageProbeKeys(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
    principalKey: PrincipalKey;
    definitionByDatasetId?: Readonly<Record<string, LogicalDefinition>>;
  }>,
): RelationCacheKey[] {
  return options.datasetIds.map((datasetId) => {
    return _toDatasetCacheKey({
      columns: options.neededByDatasetId[datasetId] ?? "all",
      datasetId,
      definition: options.definitionByDatasetId?.[datasetId],
      principalKey: options.principalKey,
    });
  });
}

function _makeEmptyStorageProbeResult(): {
  cachedRelations: AcquiredRelationBytes[];
  growFromColumnsByDatasetId: Record<string, readonly string[] | "all">;
  uncachedDatasetIds: Dataset.Id[];
} {
  return {
    cachedRelations: [],
    growFromColumnsByDatasetId: {},
    uncachedDatasetIds: [],
  };
}

/**
 * Splits relations into the ones the storage cache can already serve and the
 * ones that still have to be acquired.
 *
 * **This runs ahead of source dispatch.** A cache hit costs no dataset-record
 * read. A cached relation no longer has to be acquirable to be served: a
 * previously imported Google Sheet whose bytes are already in the storage
 * cache is served from there without a Drive round-trip. Uncached Sheets
 * relations are acquired through `GoogleSheetsWrapper`.
 *
 * **Authorization must already have happened.** Nothing here reads a dataset
 * record, so nothing here can check which workspace a relation belongs to. The
 * ids reaching this function are the ones `getQueryDependencies` returned, and
 * for the workspace session that is `assertWorkspaceRelations`, which refuses a
 * relation outside the workspace rather than dropping it. Serving cached bytes
 * for an unauthorized relation would otherwise be exactly the hole that probe
 * reordering is warned about.
 */
async function _probeStorageRelationCache(
  options: Readonly<ProbeStorageRelationCacheOptions>,
): Promise<{
  cachedRelations: AcquiredRelationBytes[];
  growFromColumnsByDatasetId: Record<string, readonly string[] | "all">;
  uncachedDatasetIds: Dataset.Id[];
}> {
  if (options.datasetIds.length === 0) {
    return _makeEmptyStorageProbeResult();
  }

  const { hits, misses } = await options.relationCache.probe(
    _toStorageProbeKeys(options),
  );

  // A hit is only a hit once its payload is actually readable. Metadata and
  // payload are separate rows, so an interrupted write, or an eviction that
  // removed one but not the other, leaves an entry that probes as servable and
  // reads as nothing. Treating that as a miss re-acquires, instead of handing
  // the query an empty relation.
  const readHits = await promiseMap(hits, (hit) => {
    return _readStorageCacheHit({
      hit,
      relationCache: options.relationCache,
    });
  });
  const cachedRelations = readHits.filter(isDefined);
  const servedDatasetIds = new Set(cachedRelations.map(prop("datasetId")));

  return {
    cachedRelations,
    growFromColumnsByDatasetId: _toGrowFromColumnsByDatasetId(misses),
    uncachedDatasetIds: options.datasetIds.filter((datasetId) => {
      return !servedDatasetIds.has(datasetId);
    }),
  };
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
  probeStorageRelationCache: _probeStorageRelationCache,
  fetchRelationBytes: _fetchRelationBytes,
  loadRelationBytes: _loadRelationBytes,
};
