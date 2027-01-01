import {
  isDefined,
  MIMEType,
  promiseMap,
  promiseMapSequential,
  prop,
} from "@avandar/utils";
import { isVirtualDefinitionKind } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { validateVirtualLocationSources } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LogicalDefinition,
  PrincipalKey,
  RelationCacheKey,
} from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  RelationCacheEntry,
  RelationCachePort,
  RelationCacheProbeHit,
  RelationCacheProbeMiss,
  RelationCacheWrite,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type {
  AcquiredRelationBytes,
  NeededColumnsByDatasetId,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { VirtualHitCheck } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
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
  /**
   * Serves a virtual dataset only while the location sources behind its stored
   * rows are unchanged. Omitted by a session that loads relations as stored.
   */
  virtualHitCheck?: VirtualHitCheck;
};

/** Whether an entry may be served or grown, as far as its sources go. */
async function _areEntrySourcesCurrent(
  options: Readonly<{
    check: VirtualHitCheck | undefined;
    datasetId: string;
    entry: RelationCacheEntry;
  }>,
): Promise<boolean> {
  const { check, datasetId, entry } = options;
  if (
    check === undefined ||
    (!check.virtualDatasetIds.has(datasetId) &&
      !isVirtualDefinitionKind(entry.definitionKind))
  ) {
    return true;
  }
  const validity = await validateVirtualLocationSources({
    sources: entry.locationSources,
    readCurrent: check.readCurrent,
  });
  return validity === "current";
}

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
    check: VirtualHitCheck | undefined;
    hit: RelationCacheProbeHit;
    relationCache: RelationCachePort;
  }>,
): Promise<AcquiredRelationBytes | undefined> {
  const isCurrent = await _areEntrySourcesCurrent({
    check: options.check,
    datasetId: options.hit.key.relation.id,
    entry: options.hit.entry,
  });
  if (!isCurrent) {
    return undefined;
  }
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
    locationSources: options.hit.entry.locationSources,
    parquetBlob: _asParquetBlob(payload),
    staleAt: options.hit.entry.staleAt,
  };
}

/**
 * The stored columns each miss should also acquire. An obsolete virtual entry
 * is not grown, since its definition may no longer produce those columns.
 */
async function _getGrowFromColumnsByDatasetId(
  options: Readonly<{
    check: VirtualHitCheck | undefined;
    misses: readonly RelationCacheProbeMiss[];
  }>,
): Promise<Record<string, readonly string[] | "all">> {
  const entries = await promiseMap(
    options.misses,
    async ({ growFrom, key }) => {
      const isGrowable =
        growFrom !== undefined &&
        (await _areEntrySourcesCurrent({
          check: options.check,
          datasetId: key.relation.id,
          entry: growFrom,
        }));
      return isGrowable
        ? ([key.relation.id, growFrom.columns] as const)
        : undefined;
    },
  );
  return Object.fromEntries(entries.filter(isDefined));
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
      check: options.virtualHitCheck,
      hit,
      relationCache: options.relationCache,
    });
  });
  const cachedRelations = readHits.filter(isDefined);
  const servedDatasetIds = new Set(cachedRelations.map(prop("datasetId")));

  return {
    cachedRelations,
    growFromColumnsByDatasetId: await _getGrowFromColumnsByDatasetId({
      check: options.virtualHitCheck,
      misses,
    }),
    uncachedDatasetIds: options.datasetIds.filter((datasetId) => {
      return !servedDatasetIds.has(datasetId);
    }),
  };
}

type WriteStoredRelationBytesOptions = Readonly<{
  assertCurrent?: () => void;
  logger: ILogger;
  principalKey: PrincipalKey;
  relationCache: RelationCachePort;
  relationsToStore: readonly AcquiredRelationBytes[];
}>;

function _toCacheWrite(
  options: Readonly<{
    relation: AcquiredRelationBytes;
    writeOptions: WriteStoredRelationBytesOptions;
  }>,
): RelationCacheWrite {
  const { relation, writeOptions } = options;
  return {
    identity: {
      principal: writeOptions.principalKey,
      relation: { kind: "dataset", id: relation.datasetId },
      definition: relation.definition,
      sourceVersion: undefined,
    },
    columns: relation.columns,
    payload: relation.parquetBlob,
    staleAt: relation.staleAt,
    locationSources: relation.locationSources,
    assertCurrent: writeOptions.assertCurrent,
  };
}

function _isVirtual(relation: AcquiredRelationBytes): boolean {
  return isVirtualDefinitionKind(relation.definition?.kind);
}

/** Stores these relations together, logging a failure of the storage itself. */
async function _writeTogether(
  options: WriteStoredRelationBytesOptions,
): Promise<void> {
  const { assertCurrent, logger, relationCache, relationsToStore } = options;
  if (relationsToStore.length === 0) {
    return;
  }
  try {
    await relationCache.write(
      ...relationsToStore.map((relation) => {
        return _toCacheWrite({ relation, writeOptions: options });
      }),
    );
  } catch (error) {
    assertCurrent?.();
    const datasetIds = relationsToStore.map(prop("datasetId")).join(", ");
    logger.error(`Failed to cache ${datasetIds}; the query continues`, {
      error,
    });
  }
}

/**
 * Best-effort writes of a successful query's newly acquired relations to the
 * storage cache. A storage failure is logged and does not fail the query.
 * Throws what `assertCurrent` throws once the relations may no longer be
 * stored, keeping the prior rows of every virtual dataset.
 */
export async function writeStoredRelationBytes(
  options: WriteStoredRelationBytesOptions,
): Promise<void> {
  // Raw bytes hold no locations, so each is worth keeping by itself. They are
  // stored first, so a check that fails among them keeps every virtual entry.
  await promiseMapSequential(
    options.relationsToStore.filter((relation) => {
      return !_isVirtual(relation);
    }),
    (relation) => {
      return _writeTogether({ ...options, relationsToStore: [relation] });
    },
  );
  await _writeTogether({
    ...options,
    relationsToStore: options.relationsToStore.filter(_isVirtual),
  });
}
