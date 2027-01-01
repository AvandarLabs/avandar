import { makeIdLookupMap, prop, propEq } from "@avandar/utils";
import { unionColumnSets } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { getRelationSources } from "@/clients/qetl/QueryMediator/getRelationSources";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  AcquiredRelationBytes,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { VirtualHitCheck } from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";

/** Sources resolved up front for a query that validates its relations. */
export type GuardedRelationSources = {
  guardedVirtualSources: readonly RelationSource[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
};

type AcquireRelationsOptions = GuardedRelationSources & {
  attempt: QueryAttempt;
  datasetIds: readonly Dataset.Id[];
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
  virtualHitCheck: VirtualHitCheck | undefined;
};

/**
 * Tells the caller each of these datasets is in hand, leaving out
 * `exceptIds`. A query without a callback reports nothing.
 */
export function reportRelationsInHand(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    exceptIds?: readonly Dataset.Id[];
    onRelationFetched: RelationFetchedListener | undefined;
  }>,
): void {
  const { onRelationFetched } = options;
  if (!onRelationFetched) {
    return;
  }
  const exceptIds = new Set<string>(options.exceptIds ?? []);
  options.datasetIds.forEach((datasetId) => {
    if (!exceptIds.has(datasetId)) {
      notifyRelationFetched(onRelationFetched, datasetId);
    }
  });
}

/**
 * Resolves guarded sources once before cached relations can be served. A
 * guarded virtual source is never served from cache, even when its locations
 * are current: its nested SQL must run so the query's policy is checked.
 */
export async function getGuardedRelationSources(
  queryOptions: Readonly<RunLeasedQueryOptions>,
): Promise<GuardedRelationSources> {
  const isGuarded =
    queryOptions.assertQueryRelations !== undefined ||
    queryOptions.requireCompleteLocationSources === true;
  if (!isGuarded || queryOptions.queryDependencies.length === 0) {
    return {
      guardedVirtualSources: [],
      prefetchedSourcesByDatasetId: new Map(),
    };
  }
  const sources = await getRelationSources(queryOptions.queryDependencies);
  const sourceIds = new Set(sources.map(prop("dataset.id")));
  const hasUnavailableSource = queryOptions.queryDependencies.some((id) => {
    return !sourceIds.has(id);
  });
  if (hasUnavailableSource) {
    throw new Error("Cannot validate sources for every query dataset");
  }
  return {
    guardedVirtualSources: sources.filter(propEq("sourceType", "virtual")),
    prefetchedSourcesByDatasetId: makeIdLookupMap(sources, {
      key: "dataset.id",
    }),
  };
}

async function _getUncachedRelationSources({
  uncachedDatasetIds,
  prefetchedSourcesByDatasetId,
}: Readonly<{
  uncachedDatasetIds: readonly Dataset.Id[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
}>): Promise<RelationSource[]> {
  const missingSourceIds = uncachedDatasetIds.filter((id) => {
    return !prefetchedSourcesByDatasetId.has(id);
  });
  const additionalSources =
    missingSourceIds.length > 0
      ? await getRelationSources(missingSourceIds)
      : [];
  const sourcesById = new Map(prefetchedSourcesByDatasetId);
  additionalSources.forEach((source) => {
    sourcesById.set(source.dataset.id, source);
  });
  return uncachedDatasetIds.flatMap((id) => {
    const source = sourcesById.get(id);
    return source ? [source] : [];
  });
}

/**
 * Columns each dataset should also cover beyond what the query needs: the ones
 * its stored entry holds, and the ones acquired but not stored yet.
 */
function _getGrowFromColumns(
  options: Readonly<{
    attempt: QueryAttempt;
    datasetIds: readonly Dataset.Id[];
    storedColumnsByDatasetId: NeededColumnsByDatasetId;
  }>,
): NeededColumnsByDatasetId {
  return Object.fromEntries(
    options.datasetIds.map((datasetId) => {
      return [
        datasetId,
        unionColumnSets(
          options.storedColumnsByDatasetId[datasetId] ?? [],
          QueryAttempt.getPendingColumns({
            attempt: options.attempt,
            datasetId,
          }),
        ),
      ];
    }),
  );
}

/** Names the verified sources a virtual relation's new rows were read from. */
function _withLocationSources(
  options: Readonly<{ attempt: QueryAttempt; relation: AcquiredRelationBytes }>,
): AcquiredRelationBytes {
  const { attempt, relation } = options;
  const locationSources = attempt.sourcesByVirtualDatasetId.get(
    relation.datasetId,
  );
  return locationSources === undefined
    ? relation
    : { ...relation, locationSources };
}

/**
 * Serves the relations the storage tier holds and acquires the rest from
 * their sources. An empty uncached list skips `getRelationSources`, which
 * does not short-circuit on its own.
 */
export async function acquireRelations(
  options: Readonly<AcquireRelationsOptions>,
): Promise<{
  cachedRelations: AcquiredRelationBytes[];
  fetchedRelationBytes: AcquiredRelationBytes[];
}> {
  const guardedIds = new Set(
    options.guardedVirtualSources.map(prop("dataset.id")),
  );
  const { cachedRelations, growFromColumnsByDatasetId, uncachedDatasetIds } =
    await RelationLoading.probeStorageRelationCache({
      datasetIds: options.datasetIds.filter((id) => {
        return !guardedIds.has(id);
      }),
      definitionByDatasetId: options.definitionByDatasetId,
      neededByDatasetId: options.neededByDatasetId,
      principalKey: options.runnerOptions.principalKey,
      relationCache: options.runnerOptions.relationCache,
      virtualHitCheck: options.virtualHitCheck,
    });
  reportRelationsInHand({
    datasetIds: cachedRelations.map(prop("datasetId")),
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  const relationSources = await _getUncachedRelationSources({
    uncachedDatasetIds,
    prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
  });
  const fetchedRelationBytes = await RelationLoading.fetchRelationBytes({
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    growFromColumnsByDatasetId: _getGrowFromColumns({
      attempt: options.attempt,
      datasetIds: uncachedDatasetIds,
      storedColumnsByDatasetId: growFromColumnsByDatasetId,
    }),
    neededByDatasetId: options.neededByDatasetId,
    relationSources: relationSources.concat(options.guardedVirtualSources),
    runQuery: options.runQuery,
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  return {
    cachedRelations,
    fetchedRelationBytes: fetchedRelationBytes.map((relation) => {
      return _withLocationSources({ attempt: options.attempt, relation });
    }),
  };
}
