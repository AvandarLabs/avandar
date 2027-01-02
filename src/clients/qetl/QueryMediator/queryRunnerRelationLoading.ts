import { makeIdLookupMap, makeObject, prop, propEq } from "@avandar/utils";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import {
  getRelationSources,
  probeRelationCache,
} from "@/clients/qetl/QueryMediator/getRelationSources";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { getParquetNeededByDatasetId } from "@/clients/qetl/QueryMediator/relationLoading/getParquetNeededByDatasetId";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  AcquiredRelationBytes,
  DatasetColumnSource,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  QetlRunQuery,
  RelationFetchedListener,
  RelationSource,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";

/** What a query reads from the dataset catalog before it loads relations. */
type QueryCatalog = {
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /** Each virtual dataset's definition, its storage entries' key. */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
};

async function _getNeededParquetColumnsForQuery(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
  }>,
): Promise<NeededColumnsByDatasetId> {
  const { queryOptions } = options;
  const inferred = getNeededColumnsFromQuery({
    conceptRelations: queryOptions.conceptRelations,
    datasetIds: queryOptions.queryDependencies,
    rawSql: queryOptions.rawSql,
  });
  return getParquetNeededByDatasetId({
    datasetColumnSource: options.datasetColumnSource,
    datasetIds: queryOptions.queryDependencies,
    freshColumnCatalog: queryOptions.freshColumnCatalog,
    neededByDatasetId: {
      ...inferred,
      ...queryOptions.neededColumnsByDatasetId,
    },
  });
}

/**
 * Reads each dataset's renames, casts, and conversions, with the projection
 * key its loaded view is checked against, and each virtual dataset's
 * definition.
 */
async function _readQueryCatalog(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryDependencies: readonly Dataset.Id[];
    skipsVirtualDefinitions: boolean;
    freshColumnCatalog?: FreshColumnCatalog;
  }>,
): Promise<QueryCatalog> {
  if (
    options.datasetColumnSource === "stored" ||
    options.queryDependencies.length === 0
  ) {
    return { columnReplacements: undefined, definitionByDatasetId: {} };
  }
  const [columnReplacements, definitionByDatasetId] = await Promise.all([
    loadColumnReplacements(options.queryDependencies, {
      freshCatalog: options.freshColumnCatalog,
    }),
    options.skipsVirtualDefinitions
      ? {}
      : getVirtualRelationDefinitions(options.queryDependencies),
  ]);
  return { columnReplacements, definitionByDatasetId };
}

/**
 * Tells the caller each of these datasets is in hand, leaving out
 * `exceptIds`. A query without a callback reports nothing.
 */
function _reportRelationsInHand(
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

/** Resolves rebuilt sources once before cached relations can be served. */
async function _getGuardedRelationSources(
  queryOptions: Readonly<RunLeasedQueryOptions>,
): Promise<{
  guardedVirtualSources: RelationSource[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
}> {
  if (
    !isRebuildingVirtualDatasets(queryOptions) ||
    queryOptions.queryDependencies.length === 0
  ) {
    return {
      guardedVirtualSources: [],
      prefetchedSourcesByDatasetId: new Map(),
    };
  }
  const sources = await getRelationSources(queryOptions.queryDependencies, {
    freshVirtualRecordsByDatasetId: queryOptions.freshVirtualRecordsByDatasetId,
    virtualDatasetSnapshot: queryOptions.virtualDatasetSnapshot,
  });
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

type AcquireRelationsOptions = {
  guardedVirtualSources: readonly RelationSource[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
  datasetIds: readonly Dataset.Id[];
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  neededByDatasetId: NeededColumnsByDatasetId;
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
};

async function _getUncachedRelationSources({
  uncachedDatasetIds,
  prefetchedSourcesByDatasetId,
  queryOptions,
}: Readonly<{
  uncachedDatasetIds: readonly Dataset.Id[];
  queryOptions: RunLeasedQueryOptions;
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
}>): Promise<RelationSource[]> {
  const missingSourceIds = uncachedDatasetIds.filter((id) => {
    return !prefetchedSourcesByDatasetId.has(id);
  });
  const additionalSources =
    missingSourceIds.length > 0
      ? await getRelationSources(missingSourceIds, {
          virtualDatasetSnapshot: queryOptions.virtualDatasetSnapshot,
          freshVirtualRecordsByDatasetId:
            queryOptions.freshVirtualRecordsByDatasetId,
        })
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

type AcquiredRelations = {
  cachedRelations: AcquiredRelationBytes[];
  fetchedRelationBytes: AcquiredRelationBytes[];
};

/**
 * Serves the relations the storage tier holds and acquires the rest from
 * their sources. An empty uncached list skips `getRelationSources`, which
 * does not short-circuit on its own.
 */
async function _acquireRelations(
  options: Readonly<AcquireRelationsOptions>,
): Promise<AcquiredRelations> {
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
    });
  const readerSignal = options.queryOptions.virtualDatasetSnapshot
    ? options.queryOptions.signal
    : undefined;
  readerSignal?.throwIfAborted();
  _reportRelationsInHand({
    datasetIds: cachedRelations.map(prop("datasetId")),
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  const relationSources = await _getUncachedRelationSources({
    queryOptions: options.queryOptions,
    uncachedDatasetIds,
    prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
  });
  readerSignal?.throwIfAborted();
  const fetchedRelationBytes = await RelationLoading.fetchRelationBytes({
    ...(readerSignal ? { signal: readerSignal } : {}),
    datasetDuckDbLease: options.queryOptions.datasetDuckDbLease,
    growFromColumnsByDatasetId,
    // Rebuilt virtual datasets keep every column from their defining SQL.
    neededByDatasetId: {
      ...options.neededByDatasetId,
      ...makeObject([...guardedIds], { defaultValue: "all" as const }),
    },
    relationSources: relationSources.concat(options.guardedVirtualSources),
    runQuery: options.runQuery,
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  return { cachedRelations, fetchedRelationBytes };
}

async function _getDatasetIdsMissingFromQueryableTier(
  options: Readonly<{
    queryDependencies: readonly Dataset.Id[];
    guardedVirtualSources: readonly RelationSource[];
    neededByDatasetId: NeededColumnsByDatasetId;
    projectionKeyByDatasetId?: Readonly<Record<string, string>>;
  }>,
): Promise<Dataset.Id[]> {
  const guardedIds = new Set(
    options.guardedVirtualSources.map(prop("dataset.id")),
  );
  // Rows loaded for a virtual dataset are not keyed by the SQL under it.
  return [
    ...guardedIds,
    ...(await probeRelationCache(
      options.queryDependencies.filter((id) => {
        return !guardedIds.has(id);
      }),
      options.neededByDatasetId,
      options.projectionKeyByDatasetId,
    )),
  ];
}

type AcquireAndLoadRelationsOptions = {
  queryOptions: RunLeasedQueryOptions;
  runQuery: QetlRunQuery;
  runnerOptions: QetlRunnerOptions;
  notInQueryableTier: readonly Dataset.Id[];
  guardedVirtualSources: readonly RelationSource[];
  prefetchedSourcesByDatasetId: ReadonlyMap<Dataset.Id, RelationSource>;
  catalog: Awaited<ReturnType<typeof _readQueryCatalog>>;
  neededByDatasetId: NeededColumnsByDatasetId;
};

async function _acquireAndLoadRelations(
  options: Readonly<AcquireAndLoadRelationsOptions>,
): Promise<void> {
  const { queryOptions, runnerOptions, catalog } = options;
  const acquired = await _acquireRelations({
    queryOptions,
    runQuery: options.runQuery,
    runnerOptions,
    datasetIds: options.notInQueryableTier,
    guardedVirtualSources: options.guardedVirtualSources,
    prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
    definitionByDatasetId: catalog.definitionByDatasetId,
    neededByDatasetId: options.neededByDatasetId,
  });
  // The shared storage key includes only the immediate SQL. A descendant
  // can change underneath that key. Keep reader rebuilds out of storage
  // and mark their loaded tables stale for the next lease, even offline.
  const fetched = queryOptions.virtualDatasetSnapshot
    ? acquired.fetchedRelationBytes.map((relation) => {
        return relation.definition
          ? { ...relation, staleAt: Number.NEGATIVE_INFINITY }
          : relation;
      })
    : acquired.fetchedRelationBytes;
  const readerSignal = queryOptions.virtualDatasetSnapshot
    ? queryOptions.signal
    : undefined;
  readerSignal?.throwIfAborted();
  await RelationLoading.loadRelationBytes({
    ...(readerSignal ? { signal: readerSignal } : {}),
    columnReplacements: catalog.columnReplacements,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    principalKey: runnerOptions.principalKey,
    relationCache: runnerOptions.relationCache,
    relations: acquired.cachedRelations.concat(fetched),
    relationsToStore: queryOptions.virtualDatasetSnapshot
      ? fetched.filter((relation) => {
          return !relation.definition;
        })
      : fetched,
  });
}

async function _prepareQueryCatalog({
  queryOptions,
  readerSignal,
  runnerOptions,
}: Readonly<{
  queryOptions: RunLeasedQueryOptions;
  readerSignal: AbortSignal | undefined;
  runnerOptions: QetlRunnerOptions;
}>) {
  const datasetColumnSource = runnerOptions.datasetColumnSource ?? "catalog";
  const neededByDatasetId = await _getNeededParquetColumnsForQuery({
    datasetColumnSource,
    queryOptions,
  });
  readerSignal?.throwIfAborted();
  const catalog = await _readQueryCatalog({
    skipsVirtualDefinitions: isRebuildingVirtualDatasets(queryOptions),
    freshColumnCatalog: queryOptions.freshColumnCatalog,
    datasetColumnSource,
    queryDependencies: queryOptions.queryDependencies,
  });
  readerSignal?.throwIfAborted();
  return { catalog, neededByDatasetId };
}

/**
 * Loads each query dataset into DuckDB from the queryable tier, the storage
 * tier, or a source acquire, using the columns the query needs.
 */
export async function loadQueryRelations(
  options: Readonly<{
    queryOptions: RunLeasedQueryOptions;
    runQuery: QetlRunQuery;
    runnerOptions: QetlRunnerOptions;
  }>,
): Promise<void> {
  const { queryOptions, runnerOptions } = options;
  const readerSignal = queryOptions.virtualDatasetSnapshot
    ? queryOptions.signal
    : undefined;
  const { catalog, neededByDatasetId } = await _prepareQueryCatalog({
    queryOptions,
    readerSignal,
    runnerOptions,
  });
  readerSignal?.throwIfAborted();
  const { guardedVirtualSources, prefetchedSourcesByDatasetId } =
    await _getGuardedRelationSources(queryOptions);
  readerSignal?.throwIfAborted();
  const notInQueryableTier = await _getDatasetIdsMissingFromQueryableTier({
    queryDependencies: queryOptions.queryDependencies,
    guardedVirtualSources,
    neededByDatasetId,
    projectionKeyByDatasetId:
      catalog.columnReplacements?.projectionKeyByDatasetId,
  });
  readerSignal?.throwIfAborted();
  _reportRelationsInHand({
    datasetIds: queryOptions.queryDependencies,
    exceptIds: notInQueryableTier,
    onRelationFetched: queryOptions.onRelationFetched,
  });
  await _acquireAndLoadRelations({
    ...options,
    notInQueryableTier,
    guardedVirtualSources,
    prefetchedSourcesByDatasetId,
    catalog,
    neededByDatasetId,
  });
}
