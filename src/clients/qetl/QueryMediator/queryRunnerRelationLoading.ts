import { getIsOnline } from "@avandar/browser-utils";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { FreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import {
  makeBucketRecord,
  makeIdLookupMap,
  makeObject,
  prop,
  propEq,
  where,
} from "@avandar/utils";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import {
  getRelationSources,
  probeRelationCache,
} from "@/clients/qetl/QueryMediator/getRelationSources";
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
import { notifyRelationFetched } from "@/clients/qetl/QueryMediator/notifyRelationFetched/notifyRelationFetched";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { AvaQueryClient } from "@/config/AvaQueryClient";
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

/** What a query reads from the dataset catalog before it loads relations. */
type QueryCatalog = {
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /** Each virtual dataset's definition, its storage entries' key. */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
};

function _hasFiniteColumnSet({
  neededByDatasetId,
  datasetIds,
}: {
  neededByDatasetId: NeededColumnsByDatasetId;
  datasetIds: readonly Dataset.Id[];
}): boolean {
  return datasetIds.some((datasetId) => {
    return (neededByDatasetId[datasetId] ?? "all") !== "all";
  });
}

/**
 * Maps query-facing names to Parquet headers. Skips the column catalog when
 * every dataset already needs `"all"` or when the session's relations are
 * `stored`.
 */
async function _getParquetNeededByDatasetId(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    datasetIds: readonly Dataset.Id[];
    neededByDatasetId: NeededColumnsByDatasetId;
    freshColumnCatalog?: FreshColumnCatalog;
  }>,
): Promise<NeededColumnsByDatasetId> {
  if (
    options.datasetColumnSource === "stored" ||
    !_hasFiniteColumnSet({
      neededByDatasetId: options.neededByDatasetId,
      datasetIds: options.datasetIds,
    })
  ) {
    return options.neededByDatasetId;
  }
  const { freshColumnCatalog } = options;
  let columns: DatasetColumn.T[];
  if (freshColumnCatalog) {
    const missingIds = options.datasetIds.filter((id) => {
      return !freshColumnCatalog.columnsByDatasetId.has(id);
    });
    if (missingIds.length > 0) {
      const fetched = await DatasetColumnClient.getAll(where("dataset_id", "in", missingIds));
      const buckets = makeBucketRecord(fetched, { key: "datasetId" });
      missingIds.forEach((id) => {
        const rows = buckets[id] ?? [];
        freshColumnCatalog.columnsByDatasetId.set(id, rows);
        if (options.datasetIds.length > 1 && DatasetColumnClient.QueryKeys?.getAll) {
          AvaQueryClient.setQueryData(DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "in", [id])), rows);
        }
      });
    }
    columns = options.datasetIds.flatMap((id) => {
      return freshColumnCatalog.columnsByDatasetId.get(id) ?? [];
    });
    if (DatasetColumnClient.QueryKeys?.getAll) {
      AvaQueryClient.setQueryData(DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "in", options.datasetIds)), columns);
    }
  } else {
    const cached = DatasetColumnClient.withCache(AvaQueryClient);
    const reader = getIsOnline() === false
      ? cached.withEnsureQueryData()
      : cached.withFetchQuery();
    columns = await reader.getAll(where("dataset_id", "in", options.datasetIds));
  }
  const columnsByDatasetId = makeBucketRecord(columns, { key: "datasetId" });
  return Object.fromEntries(
    options.datasetIds.map((datasetId) => {
      return [
        datasetId,
        getParquetColumnNamesFromNeeded({
          datasetColumns: columnsByDatasetId[datasetId] ?? [],
          needed: options.neededByDatasetId[datasetId] ?? "all",
        }),
      ];
    }),
  );
}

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
  return _getParquetNeededByDatasetId({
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
    loadColumnReplacements(options.queryDependencies, { freshCatalog: options.freshColumnCatalog }),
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

/**
 * Serves the relations the storage tier holds and acquires the rest from
 * their sources. An empty uncached list skips `getRelationSources`, which
 * does not short-circuit on its own.
 */
async function _acquireRelations(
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
    });
  _reportRelationsInHand({
    datasetIds: cachedRelations.map(prop("datasetId")),
    onRelationFetched: options.queryOptions.onRelationFetched,
  });
  const relationSources = await _getUncachedRelationSources({
    queryOptions: options.queryOptions,
    uncachedDatasetIds,
    prefetchedSourcesByDatasetId: options.prefetchedSourcesByDatasetId,
  });
  const fetchedRelationBytes = await RelationLoading.fetchRelationBytes({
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
  await RelationLoading.loadRelationBytes({
    columnReplacements: catalog.columnReplacements,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
    principalKey: runnerOptions.principalKey,
    relationCache: runnerOptions.relationCache,
    relations: acquired.cachedRelations.concat(acquired.fetchedRelationBytes),
    relationsToStore: acquired.fetchedRelationBytes,
  });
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
  const datasetColumnSource = runnerOptions.datasetColumnSource ?? "catalog";
  const neededByDatasetId = await _getNeededParquetColumnsForQuery({
    datasetColumnSource,
    queryOptions,
  });
  const catalog = await _readQueryCatalog({
    skipsVirtualDefinitions: isRebuildingVirtualDatasets(queryOptions),
    freshColumnCatalog: queryOptions.freshColumnCatalog,
    datasetColumnSource,
    queryDependencies: queryOptions.queryDependencies,
  });
  const { guardedVirtualSources, prefetchedSourcesByDatasetId } =
    await _getGuardedRelationSources(queryOptions);
  const notInQueryableTier = await _getDatasetIdsMissingFromQueryableTier({
    queryDependencies: queryOptions.queryDependencies,
    guardedVirtualSources,
    neededByDatasetId,
    projectionKeyByDatasetId:
      catalog.columnReplacements?.projectionKeyByDatasetId,
  });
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
