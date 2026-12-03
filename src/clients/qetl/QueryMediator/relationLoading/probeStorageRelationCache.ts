import { isDefined, MIMEType, promiseMap, prop } from "@avandar/utils";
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
import type {
  AcquiredRelationBytes,
  NeededColumnsByDatasetId,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Input to {@link probeStorageRelationCache}. */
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

/**
 * Splits relations into the ones the storage cache can already serve and the
 * ones that still have to be acquired.
 *
 * **This runs ahead of source dispatch.** A cache hit costs no dataset-record
 * read, and a cached relation does not have to be acquirable to be served: a
 * previously imported Google Sheet whose bytes are already in the storage
 * cache is served from there without a Drive round-trip. Uncached Sheets
 * relations are acquired through `GoogleSheetsWrapper`.
 *
 * **Authorization must already have happened.** Nothing here reads a dataset
 * record, so nothing here can check which workspace a relation belongs to. The
 * ids reaching this function are the ones `getQueryDependencies` returned, and
 * for the workspace session that is `assertWorkspaceRelations`, which refuses a
 * relation outside the workspace rather than dropping it. Calling this before
 * that check would serve cached bytes for an unauthorized relation.
 *
 * Called by `_acquireRelations`, through `RelationLoading`, on the datasets
 * DuckDB cannot serve.
 */
export async function probeStorageRelationCache(
  options: Readonly<ProbeStorageRelationCacheOptions>,
): Promise<{
  cachedRelations: AcquiredRelationBytes[];
  growFromColumnsByDatasetId: Record<string, readonly string[] | "all">;
  uncachedDatasetIds: Dataset.Id[];
}> {
  if (options.datasetIds.length === 0) {
    return {
      cachedRelations: [],
      growFromColumnsByDatasetId: {},
      uncachedDatasetIds: [],
    };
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
