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
import type { ILogger } from "@avandar/logger";

/** Input to `probeStorageRelationCache`. */
export type ProbeStorageRelationCacheOptions = {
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

type ToDatasetCacheKeyOptions = {
  columns: readonly string[] | "all";
  datasetId: Dataset.Id;
  definition: LogicalDefinition | undefined;
  principalKey: PrincipalKey;
};

function _toDatasetCacheKey(
  options: Readonly<ToDatasetCacheKeyOptions>,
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
 * Re-types untyped cached Parquet blobs so `registerParquetFile` accepts
 * entries written before acquisition typed its blobs.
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
  options: Readonly<ProbeStorageRelationCacheOptions>,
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
 * ones that still have to be acquired. Runs ahead of source dispatch after
 * relation authorization has already completed.
 */
export async function probeStorageRelationCache(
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

  // A hit is only servable once its payload is actually readable.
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

type WriteStoredRelationBytesOptions = {
  logger: ILogger;
  principalKey: PrincipalKey;
  relationCache: RelationCachePort;
  relationsToStore: readonly AcquiredRelationBytes[];
};

/**
 * Best-effort writes of newly acquired relations to the storage cache. A write
 * failure is logged and does not fail the running query.
 */
export async function writeStoredRelationBytes(
  options: Readonly<WriteStoredRelationBytesOptions>,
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
      options.logger.error(
        `Failed to cache relation ${relation.datasetId}; the query continues`,
        { error },
      );
    }
  });
}
